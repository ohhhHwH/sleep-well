package com.tingmian.sleep;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.util.Log;

import org.tensorflow.lite.DataType;
import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.io.IOException;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.util.Arrays;

/** One instance per recording session. Audio stays in process, with no file or network output. */
public final class SoundEngine implements AutoCloseable {
    public static final int SAMPLE_RATE = 16000;
    public static final int FRAME_SAMPLES = 15600;
    private static final int CLASS_COUNT = 521;
    private static final String MODEL = "models/yamnet.tflite";
    private static final String TAG = "TingmianSound";

    public static final class Result {
        public final String type, label;
        public final double score, db;
        /** True also when speech cannot safely be excluded. Do not retain audio in this case. */
        public final boolean speech;
        /** A non-event cue for aggregate timing only. Never save this frame as audio. */
        public final boolean breathing;

        Result(String type, String label, double score, boolean speech, double db) {
            this(type, label, score, speech, db, false);
        }

        Result(String type, String label, double score, boolean speech, double db, boolean breathing) {
            this.type = type;
            this.label = label;
            this.score = score;
            this.speech = speech || breathing;
            this.db = db;
            this.breathing = breathing;
        }
    }

    // Zero-based indices in the embedded yamnet_label_list.txt for the pinned model.
    // Group overlapping labels by maximum, since the 521 scores are independent.
    private static final class Category {
        final String type, label;
        final double threshold;
        final int[] ids;
        Category(String type, String label, double threshold, int... ids) {
            this.type = type;
            this.label = label;
            this.threshold = threshold;
            this.ids = ids;
        }
    }

    private static final Category[] CATEGORIES = {
        new Category("snore", "疑似鼾声", .22, 38),
        new Category("cough", "疑似咳嗽声", .28, 42),
        new Category("other", "清嗓或喷嚏声", .35, 43,44),
        new Category("noise", "疑似车流声", .30, 300,301,308,310,315,320,321),
        new Category("noise", "疑似鸣笛声", .32, 302,304,312,317,318,319,390),
        new Category("noise", "交通工具声", .42, 294,322,323,328,329,330,333),
        new Category("noise", "门响或敲击声", .31, 348,349,351,352,353),
        new Category("noise", "疑似脚步声", .38, 48),
        new Category("noise", "铃声或提示音", .35, 382,384,385,389,392,475,477),
        new Category("noise", "疑似风扇或空调声", .45, 406,407),
        new Category("noise", "风雨或雷声", .42, 277,280,281,283,284,285),
        new Category("noise", "动物叫声", .40, 69,70,72,76,78,106,107,108),
        new Category("noise", "撞击或碰响", .39, 454,455,460,463,478,483),
        new Category("noise", "疑似音乐声", .50, 132),
        new Category("rustle", "窸窣或揉动声", .32, 47,473,481),
        new Category("rustle", "摩擦声", .32, 468,469,470),
        new Category("other", "疑似咀嚼声", .40, 49,50)
    };

    private final float[] waveform = new float[FRAME_SAMPLES];
    private final float[][] output = new float[1][CLASS_COUNT];
    private Interpreter interpreter;
    private double floor = Double.NaN;
    private int baselineFrames;

    public SoundEngine(Context context) {
        try (AssetFileDescriptor fd = context.getAssets().openFd(MODEL);
             FileInputStream in = new FileInputStream(fd.getFileDescriptor())) {
            MappedByteBuffer mapped = in.getChannel().map(FileChannel.MapMode.READ_ONLY,
                    fd.getStartOffset(), fd.getDeclaredLength());
            interpreter = new Interpreter(mapped, new Interpreter.Options().setNumThreads(1));
            interpreter.allocateTensors();
            if (interpreter.getInputTensor(0).dataType() != DataType.FLOAT32
                    || interpreter.getOutputTensor(0).dataType() != DataType.FLOAT32
                    || !Arrays.equals(interpreter.getInputTensor(0).shape(), new int[]{FRAME_SAMPLES})
                    || !Arrays.equals(interpreter.getOutputTensor(0).shape(), new int[]{1, CLASS_COUNT})) {
                throw new IllegalArgumentException("Unexpected YAMNet tensor layout");
            }
            // Exercise the operator set before capture starts, without sampling the microphone.
            interpreter.run(waveform, output);
            if (output[0][494] < 0.5f) throw new IllegalStateException("Silence check failed");
            Log.i(TAG, "Offline YAMNet ready");
        } catch (IOException | RuntimeException | LinkageError error) {
            disableModel(error);
        }
    }

    public synchronized boolean isModelReady() { return interpreter != null; }

    public synchronized Result analyze(short[] samples) {
        if (samples == null || samples.length != FRAME_SAMPLES) {
            throw new IllegalArgumentException("Expected 15600 mono PCM16 samples");
        }
        long energy = 0;
        for (int i = 0; i < FRAME_SAMPLES; i++) {
            int value = samples[i];
            energy += (long) value * value;
            waveform[i] = value / 32768f;
        }
        // Logarithmic RMS relative to digital full scale, not calibrated sound pressure.
        double db = 10 * Math.log10(Math.max(1e-12, energy / (FRAME_SAMPLES * 32768.0 * 32768.0)));
        try {
            if (interpreter != null) {
                try {
                    interpreter.run(waveform, output);
                    return classify(output[0], db, transientLevel(db));
                } catch (RuntimeException | LinkageError error) {
                    disableModel(error);
                }
            }
            // A level meter cannot recognize speech or infer a cause. Never save these frames.
            return transientLevel(db)
                    ? new Result("noise", "音量突增（仅音量检测）", 0, true, db)
                    : new Result("none", "仅音量检测", 0, true, db);
        } finally {
            Arrays.fill(waveform, 0f);
        }
    }

    // Track the local noise floor slowly upwards, faster downwards. Keep dropouts out of it.
    private boolean transientLevel(double db) {
        if (db <= -90) return false;
        if (Double.isNaN(floor)) floor = db;
        boolean spike = baselineFrames >= 5 && db > -50 && db - floor >= 13;
        floor += (db - floor) * (db < floor ? .18 : .035);
        baselineFrames++;
        return spike;
    }

    static Result classify(float[] score, double db, boolean spike) {
        float voice = 0;
        for (int i = 0; i <= 34; i++) voice = Math.max(voice, score[i]);
        for (int i = 61; i <= 66; i++) voice = Math.max(voice, score[i]);
        // Fail closed on speech, media that may contain conversation, and silent input.
        boolean privateAudio = voice >= .04f || score[132] >= .12f
                || score[383] >= .08f || score[386] >= .08f || score[387] >= .08f
                || score[518] >= .08f || score[519] >= .08f;
        if (db <= -90 || voice >= .12f) return new Result("none", "", 0, true, db);

        Category best = null;
        float bestScore = 0;
        for (Category c : CATEGORIES) {
            for (int index : c.ids) {
                if (score[index] >= c.threshold && score[index] > bestScore) {
                    best = c;
                    bestScore = score[index];
                }
            }
        }
        if (best != null) {
            // No dedicated bruxism class exists. Require two independent types of evidence.
            float friction = Math.max(score[468], Math.max(score[469], score[470]));
            float oral = Math.max(score[49], score[50]);
            if (friction >= .16f && oral >= .16f && (best.type.equals("rustle") || best.type.equals("other"))) {
                // Leave weak coincidences in the event list only. A distinct example
                // can be reviewed, subject to the same speech/media and consent checks.
                float evidence = Math.max(friction, oral);
                boolean block = privateAudio || friction < .32f || oral < .32f || evidence < .55f;
                return new Result("grind", "疑似摩擦声（磨牙待核实）", evidence, block, db);
            }
            return new Result(best.type, best.label, bestScore, privateAudio || bestScore < .5, db);
        }
        if (!privateAudio && score[36] >= .20f) {
            return new Result("none", "", 0, true, db, true);
        }
        if (spike && !privateAudio && score[494] < .5) {
            return new Result("noise", "音量突增（来源不明）", 0, true, db);
        }
        return new Result("none", "", 0, privateAudio || score[494] < .5, db);
    }

    private void disableModel(Throwable error) {
        Log.w(TAG, "Model unavailable, level meter only", error);
        close();
    }

    @Override public synchronized void close() {
        if (interpreter != null) {
            Interpreter current = interpreter;
            interpreter = null;
            current.close();
        }
        Arrays.fill(waveform, 0f);
        Arrays.fill(output[0], 0f);
    }
}

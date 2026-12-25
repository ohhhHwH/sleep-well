package com.tingmian.sleep;

import org.json.JSONObject;
import org.junit.Test;

import java.io.IOException;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

import static org.junit.Assert.*;

/** In-memory PCM markers, never microphone recordings. */
public class HighlightRecorderTest {
    private static final int FRAME = SoundEngine.FRAME_SAMPLES;
    private static final int MS = 975;
    private final short[] input = new short[FRAME];
    private final Map<String, byte[]> saved = new HashMap<>();
    private byte[] directBuffer;
    private boolean failSave;
    private final HighlightRecorder.Sink sink = new HighlightRecorder.Sink() {
        @Override public void save(String id, byte[] pcm) throws Exception {
            directBuffer = pcm;
            if (failSave) throw new IOException("simulated full storage");
            saved.put(id, pcm.clone());
        }
        @Override public void remove(String id) { saved.remove(id); }
    };
    private HighlightRecorder recorder = new HighlightRecorder(sink, false);

    private JSONObject add(int marker, long at, String type, String label, double score, boolean unsafe)
            throws Exception {
        JSONObject event = "none".equals(type) ? null : new JSONObject()
                .put("id", String.valueOf(marker)).put("type", type).put("clip", false);
        Arrays.fill(input, (short)marker);
        recorder.accept(input, new SoundEngine.Result(type, label, score, unsafe, -38), event, at, at+MS);
        Arrays.fill(input, (short)0);
        return event;
    }

    private void quiet(int marker, long at) throws Exception {
        add(marker, at, "none", "", 0, false);
    }

    private JSONObject single(int id, long at, String type, double score) throws Exception {
        JSONObject e = add(id, at, type, type, score, false);
        recorder.reset();
        return e;
    }

    private void assertFrames(String id, int... markers) {
        byte[] clip = saved.get(id);
        assertNotNull(clip);
        assertEquals(markers.length * FRAME * 2, clip.length);
        for (int i = 0; i < markers.length; i++) {
            int offset = i * FRAME * 2;
            assertEquals((byte)markers[i], clip[offset]);
            assertEquals((byte)(markers[i] >> 8), clip[offset+1]);
            assertEquals((byte)markers[i], clip[offset+FRAME*2-2]);
        }
        assertArrayEquals(new byte[directBuffer.length], directBuffer);
    }

    @Test public void rollingWindowRetainsEventAndOrderedContext() throws Exception {
        for (int i = 0; i < 8; i++) quiet(i, i*MS);
        JSONObject e = add(1028, 8*MS, "noise", "门响", .72, false);
        quiet(9, 9*MS);
        quiet(10, 10*MS);
        assertEquals(0, recorder.count());
        quiet(11, 11*MS);
        assertFrames("1028", 6, 7, 1028, 9, 10, 11);
        assertEquals(6*MS, e.getLong("clipStart"));
        assertEquals(12*MS, e.getLong("clipEnd"));
        assertTrue(e.getBoolean("clip"));
    }

    @Test public void isolatedStrongEventIsKeptWithoutAdjacentSpeech() throws Exception {
        add(1, 0, "noise", "电视", .98, true);
        add(2, MS, "cough", "咳嗽", .70, false);
        add(3, 2*MS, "none", "", 0, true);
        assertFrames("2", 2);
        add(4, 3*MS, "rustle", "摩擦", .69, false);
        add(5, 4*MS, "none", "", 0, true);
        assertEquals(1, saved.size());
        assertFalse(saved.containsKey("4"));
    }

    @Test public void shiftToStrongerEventAndFinishAtInterrupt() throws Exception {
        JSONObject a = add(1, 0, "snore", "鼾声", .62, false);
        JSONObject b = add(2, MS, "noise", "门响", .97, false);
        quiet(3, 2*MS);
        add(4, 3*MS, "none", "", 0, true);
        assertFrames("2", 1, 2, 3);
        assertFalse(a.getBoolean("clip"));
        assertTrue(b.getBoolean("clip"));
        add(5, 4*MS, "noise", "铃声", .66, false);
        quiet(6, 5*MS);
        recorder.reset();
        recorder.reset();
        assertFrames("5", 5, 6);
        assertEquals(2, recorder.count());
    }

    @Test public void gapAndBreathCannotEnterTheContext() throws Exception {
        quiet(1, 0);
        add(2, 10*MS, "rustle", "摩擦", .66, false);
        quiet(3, 11*MS);
        Arrays.fill(input,(short)4);
        recorder.accept(input, new SoundEngine.Result("none", "", 0, false, -30, true),
                null, 12*MS, 13*MS);
        assertFrames("2", 2, 3);
        assertFalse(single(5, 13*MS, "noise", .55).getBoolean("clip"));
    }

    @Test public void sameLabelPrefersStrongerWithinSpacing() throws Exception {
        JSONObject old = single(1, 0, "snore", .71);
        assertFalse(single(2, 2500, "snore", .72).getBoolean("clip"));
        assertTrue(single(3, 4600, "snore", .96).getBoolean("clip"));
        assertEquals(1, recorder.count());
        assertFalse(saved.containsKey("1"));
        assertFalse(old.getBoolean("clip"));
        assertFalse(old.has("clipStart"));
        assertFrames("3", 3);
    }

    @Test public void laterRareSoundCanDisplaceDuplicatesInBothModes() throws Exception {
        for (boolean nap : new boolean[]{false, true}) {
            saved.clear();
            recorder = new HighlightRecorder(sink, nap);
            int limit = nap ? 6 : 12;
            for (int i = 0; i < limit; i++) single(i+1, i*(nap ? 16000L : 95000L), "noise", .96);
            assertEquals(limit, recorder.count());
            assertTrue(single(20, 1800000, "cough", .71).getBoolean("clip"));
            assertFrames("20", 20);
            assertEquals(limit, saved.size());
            assertEquals(limit, recorder.count());
        }
    }

    @Test public void failedWriteLeavesLastGoodClipAndClearsTemporaryAudio() throws Exception {
        JSONObject old = single(1, 0, "noise", .72);
        failSave = true;
        assertThrows(IOException.class, () -> single(2, 5000, "noise", .98));
        recorder.reset();
        assertFrames("1", 1);
        assertTrue(old.getBoolean("clip"));
        assertEquals(1, saved.size());
        assertEquals(1, recorder.count());
    }
}

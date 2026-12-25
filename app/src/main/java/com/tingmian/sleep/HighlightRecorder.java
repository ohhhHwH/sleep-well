package com.tingmian.sleep;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * A single capture worker owns this bounded buffer. Only contiguous, privacy-cleared
 * frames enter it. The service controls consent, availability of the model and encryption.
 */
final class HighlightRecorder {
    interface Sink {
        /** Consume synchronously. The caller wipes the PCM array upon return. */
        void save(String eventId, byte[] pcm) throws Exception;
        void remove(String eventId) throws Exception;
    }

    private static final int PRE = 2, POST = 3, WINDOW = PRE + 1 + POST;
    private static final int SAMPLES = SoundEngine.FRAME_SAMPLES;
    private final short[][] frames = new short[WINDOW][SAMPLES];
    private final long[] starts = new long[WINDOW];
    private final List<Pick> kept = new ArrayList<>();
    private final Sink sink;
    private final int limit;
    private final long spacing;
    private int cursor, size, remaining;
    private long lastEnd;
    private Pick pending;

    HighlightRecorder(Sink sink, boolean nap) {
        this.sink = sink;
        limit = nap ? 6 : 12;
        spacing = nap ? 15_000L : 90_000L;
    }

    int count() { return kept.size(); }

    /** One candidate carries a reference to the corresponding event, never another PCM copy. */
    private static final class Pick {
        final JSONObject event;
        final String id, type, label;
        final long time;
        final double score, quality;

        Pick(JSONObject event, SoundEngine.Result result, long time) {
            this.event = event;
            this.time = time;
            id = event.optString("id");
            type = result.type;
            label = result.label;
            score = result.score;
            // Relative input level only breaks close ties. This is not a medical risk score.
            double level = Math.max(0, Math.min(1, (result.db + 70) / 60));
            quality = .80 * result.score + .20 * level;
        }
    }

    void accept(short[] frame, SoundEngine.Result result, JSONObject event,
                long begin, long end) throws Exception {
        if (result == null || result.speech || result.breathing || !Double.isFinite(result.db)
                || !Double.isFinite(result.score) || frame == null || frame.length != SAMPLES
                || end <= begin) {
            reset();
            return;
        }
        if (size > 0 && begin != lastEnd) reset();

        System.arraycopy(frame, 0, frames[cursor], 0, SAMPLES);
        starts[cursor] = begin;
        cursor = (cursor + 1) % WINDOW;
        size = Math.min(size + 1, WINDOW);
        lastEnd = end;

        if (event != null && !event.optBoolean("clip") && result.score >= .5
                && !"none".equals(result.type) && result.type.equals(event.optString("type"))
                && !event.optString("id").isEmpty()) {
            Pick candidate = new Pick(event, result, begin);
            // Within a burst center on a stronger sound, but do not postpone forever.
            if (pending == null || candidate.quality > pending.quality + .10) {
                pending = candidate;
                remaining = POST;
                return;
            }
        }
        if (pending != null && --remaining == 0) reset();
    }

    /** Finalize the safe part of a clip on a boundary. Pauses do not reset the session quota. */
    void reset() throws Exception {
        if (size == 0) return;
        try {
            // An isolated, high-confidence event may be all that remains between
            // two rejected windows. Never pad it with unvetted context.
            if (pending != null && (size >= 2 || pending.score >= .70)) {
                int length = Math.min(size, WINDOW - remaining);
                write(pending, length);
            }
        } finally {
            for (short[] frame : frames) Arrays.fill(frame, (short) 0);
            pending = null;
            cursor = size = remaining = 0;
            lastEnd = 0;
        }
    }

    // Preserve uncommon categories and spread recurring examples over time.
    private double priority(Pick pick, Pick incoming) {
        boolean onlyType = true;
        long nearest = Long.MAX_VALUE;
        for (int i = 0; i <= kept.size(); i++) {
            Pick other = i == kept.size() ? incoming : kept.get(i);
            if (other == pick || !other.type.equals(pick.type)) continue;
            onlyType = false;
            if (other.label.equals(pick.label))
                nearest = Math.min(nearest, Math.abs(other.time - pick.time));
        }
        return pick.quality + (onlyType ? .65 : 0) +
                (nearest == Long.MAX_VALUE ? .50 : Math.min(.35, nearest / (12.0 * spacing)));
    }

    // Incoming itself means discard it, null means use a free slot.
    private Pick replacement(Pick incoming) {
        for (Pick old : kept) {
            if (incoming.id.equals(old.id)) return incoming;
            if (old.type.equals(incoming.type) && old.label.equals(incoming.label)
                    && Math.abs(old.time - incoming.time) < spacing)
                return incoming.quality > old.quality + .06 ? old : incoming;
        }
        if (kept.size() < limit) return null;
        Pick weakest = incoming;
        double threshold = priority(incoming, incoming) - .04;
        for (Pick old : kept) {
            double value = priority(old, incoming);
            if (value < threshold) {
                weakest = old;
                threshold = value;
            }
        }
        return weakest;
    }

    private void write(Pick pick, int length) throws Exception {
        Pick old = replacement(pick);
        if (old == pick) return;
        int first = (cursor + WINDOW - length) % WINDOW;
        byte[] bytes = new byte[length * SAMPLES * 2];
        try {
            int pos = 0;
            for (int i = 0; i < length; i++) {
                for (short sample : frames[(first + i) % WINDOW]) {
                    bytes[pos++] = (byte) sample;
                    bytes[pos++] = (byte) (sample >> 8);
                }
            }
            sink.save(pick.id, bytes);
        } finally {
            Arrays.fill(bytes, (byte) 0);
        }
        if (old != null) {
            try {
                sink.remove(old.id);
            } catch (Exception error) {
                try { sink.remove(pick.id); }
                catch (Exception cleanupError) { error.addSuppressed(cleanupError); }
                throw error;
            }
            old.event.put("clip", false);
            old.event.remove("clipStart");
            old.event.remove("clipEnd");
            old.event.remove("clipReason");
            kept.remove(old);
        }
        pick.event.put("clip", true).put("clipStart", starts[first]).put("clipEnd", lastEnd)
                .put("clipReason", pick.quality >= .72 ? "声音较清晰" : "同类声音代表片段");
        kept.add(pick);
    }
}

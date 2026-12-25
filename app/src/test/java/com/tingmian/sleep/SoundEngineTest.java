package com.tingmian.sleep;

import org.junit.Test;

import static org.junit.Assert.*;

/** Tests the decision layer with score vectors, without using a microphone or generating audio. */
public final class SoundEngineTest {
    @Test public void silenceAndAbsentSignalDoNotCreateEvents() {
        float[] score = new float[521];
        score[494] = .80f;
        assertEquals("none", SoundEngine.classify(score, -65, true).type);
        score[38] = .96f;
        SoundEngine.Result empty = SoundEngine.classify(score, -120, false);
        assertEquals("none", empty.type);
        assertTrue(empty.speech);
    }

    @Test public void voiceSuppressesClassificationEvenWithForegroundNoise() {
        float[] score = new float[521];
        score[0] = .75f;
        score[301] = .9f;
        SoundEngine.Result result = SoundEngine.classify(score, -26, true);
        assertEquals("none", result.type);
        assertTrue(result.speech);
        score[0] = .07f;
        result = SoundEngine.classify(score, -26, true);
        assertEquals("noise", result.type);
        assertTrue(result.speech);
    }

    @Test public void genericFrictionAloneDoesNotIdentifyBruxism() {
        float[] score = new float[521];
        score[469] = .65f;
        assertEquals("rustle", SoundEngine.classify(score, -37, false).type);
        score[49] = .2f;
        SoundEngine.Result candidate = SoundEngine.classify(score, -37, false);
        assertEquals("grind", candidate.type);
        assertTrue(candidate.label.contains("待核实"));
        assertTrue(candidate.speech);
    }

    @Test public void clearCombinedFrictionIsReviewableUnlessPrivate() {
        float[] score = new float[521];
        score[468] = .78f;
        score[50] = .44f;
        SoundEngine.Result result = SoundEngine.classify(score, -30, false);
        assertEquals("grind", result.type);
        assertFalse(result.speech);
        score[0] = .06f;
        assertTrue(SoundEngine.classify(score, -30, false).speech);
        score[0] = 0;
        score[518] = .3f;
        assertTrue(SoundEngine.classify(score, -30, false).speech);
    }

    @Test public void strongestCandidateWinsWithoutAddingClassScores() {
        float[] score = new float[521];
        score[42] = .43f;
        score[301] = .31f;
        score[321] = .31f;
        assertEquals("cough", SoundEngine.classify(score, -27, false).type);
        score[38] = .77f;
        SoundEngine.Result result = SoundEngine.classify(score, -27, false);
        assertEquals("snore", result.type);
        assertEquals(.77, result.score, .001);
        assertEquals(-27, result.db, .001);
        assertFalse(result.speech);
    }

    @Test public void loudUnknownEventCannotBeRetained() {
        float[] score = new float[521];
        SoundEngine.Result spike = SoundEngine.classify(score, -31, true);
        assertEquals("noise", spike.type);
        assertEquals(0, spike.score, 0);
        assertTrue(spike.speech);
        assertEquals("none", SoundEngine.classify(score, -31, false).type);
    }

    @Test public void breathingIsOnlyAnAggregateCueAndNeverAVoiceClip() {
        float[] scores = new float[521];
        scores[36] = .19f;
        assertFalse(SoundEngine.classify(scores, -34, false).breathing);
        scores[36] = .20f;
        SoundEngine.Result result = SoundEngine.classify(scores, -34, true);
        assertTrue(result.breathing);
        assertTrue(result.speech);
        assertEquals("none", result.type);
        assertFalse(SoundEngine.classify(scores, -120, true).breathing);
        scores[38] = .73f;
        result = SoundEngine.classify(scores, -34, false);
        assertFalse(result.breathing);
        assertEquals("snore", result.type);
    }

    @Test public void speechMediaAndTelephoneSuppressCuesAndPlayback() {
        for (int sensitive : new int[]{0, 63, 132, 383, 386, 387, 518, 519}) {
            float[] score = new float[521];
            score[36] = .82f;
            score[sensitive] = .22f;
            assertFalse(SoundEngine.classify(score, -30, false).breathing);
            score[301] = .92f;
            assertTrue(SoundEngine.classify(score, -30, false).speech);
        }
    }
}

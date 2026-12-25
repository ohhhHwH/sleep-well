package com.tingmian.sleep;

import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class NightLogTest {
    static final long START=java.time.Instant.parse("2026-05-17T23:00:00Z").toEpochMilli();
    static final int MINUTE=60000;

    @Test public void eightHoursAcrossMidnight_withPause() throws Exception {
        NightLog night=new NightLog(START,true,true);
        assertFalse(night.data.getBoolean("save"));
        long t=START;
        // Exact session boundary and a 15 min gap; no audio or synthetic waveform is needed.
        for(int min=0;min<480;min++){
            if(min>=255&&min<270){night.missing(t+MINUTE);t+=MINUTE;continue;}
            boolean s=min>=60&&min<102;
            for(int m=0;m<MINUTE;m+=975){
                night.add(t+m,t+Math.min(MINUTE,m+975),s?"snore":"none",s?"鼾声":"",s?.7:0);
            }
            t+=MINUTE;
        }
        JSONObject done=new JSONObject(night.snapshot(t,true,false).toString());
        assertEquals(465L*MINUTE,done.getLong("validMs"));
        assertEquals(1,done.getJSONArray("gaps").length());
        assertEquals(1,done.getJSONArray("events").length());
        JSONObject snore=done.getJSONArray("events").getJSONObject(0);
        assertEquals(42*MINUTE,snore.getLong("end")-snore.getLong("start"));
        assertTrue(done.getBoolean("finished"));
        assertEquals(START+480L*MINUTE,done.getLong("end"));
    }

    @Test public void neverBridgeQuietInputOrDropouts() throws Exception {
        NightLog night=new NightLog(0,false,false);
        night.add(0,975,"snore","鼾声",.75);
        night.add(975,1950,"none","",0);
        night.add(1950,2925,"snore","鼾声",.66);
        night.missing(4000);
        night.add(4000,4975,"snore","鼾声",.73);
        assertEquals(3,night.events.length());
        for(int i=0;i<3;i++){
            JSONObject e=night.events.getJSONObject(i);
            assertEquals(975,e.getLong("end")-e.getLong("start"));
        }
        assertEquals(3900L,night.validMs);
    }

    @Test public void weakSingleSnoreRequiresSecondHit() throws Exception {
        NightLog night=new NightLog(0,false,false);
        assertNull(night.add(0,975,"snore","鼾声",.25));
        JSONObject e=night.add(975,1910,"snore","鼾声",.42);
        assertNotNull(e);
        assertEquals(0,e.getLong("start"));
        assertEquals(1910,e.getLong("end"));
        assertEquals(.42,e.getDouble("score"),.0001);
    }

    @Test public void consecutiveInterruptionsCoalesce() throws Exception {
        NightLog night=new NightLog(0,false,true);
        night.missing(150);
        night.missing(975);
        night.add(975,1950,"noise","鸣笛",.6);
        night.add(1950,2925,"noise","门响",.7);
        night.add(2925,3900,"noise","门响",.8);
        night.snapshot(4200,true,true);
        assertEquals(2,night.gaps.length());
        assertEquals(2,night.events.length());
        assertEquals(3900,night.events.getJSONObject(1).getLong("end"));
        assertEquals(2925,night.validMs);
        assertTrue(night.data.getBoolean("interrupted"));
    }
}

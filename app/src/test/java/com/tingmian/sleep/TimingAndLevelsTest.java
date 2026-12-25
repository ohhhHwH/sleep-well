package com.tingmian.sleep;

import org.json.JSONObject;
import org.junit.Test;
import java.time.Instant;
import java.util.TimeZone;
import static org.junit.Assert.*;

public class TimingAndLevelsTest {
    private final TimeZone utc=TimeZone.getTimeZone("UTC");
    private final long start=Instant.parse("2026-05-17T23:58:25Z").toEpochMilli();

    @Test public void napUsesActualStartIncludingSeconds() {
        for(int minutes:new int[]{5,15,20,30,45,60,90,179,180}){
            assertEquals(start+60_000L*minutes,SessionTiming.end(start,"nap",minutes,"07:00",utc));
        }
        assertEquals(Instant.parse("2026-05-18T07:00:00Z").toEpochMilli(),
                SessionTiming.end(start,"night",15,"07:00",utc));
        assertEquals(start+35000,SessionTiming.end(start,"night",180,"23:59",utc));
    }

    @Test public void badModeAndBadTimesAreRejected(){
        assertThrows(IllegalArgumentException.class,()->SessionTiming.end(start,"nap",4,"07:00",utc));
        assertThrows(IllegalArgumentException.class,()->SessionTiming.end(start,"nap",181,"07:00",utc));
        assertThrows(IllegalArgumentException.class,()->SessionTiming.end(start,"night",5,"25:00",utc));
        assertThrows(IllegalArgumentException.class,()->SessionTiming.end(start,"",30,"07:00",utc));
    }

    @Test public void napMetadataAndCoOccupancyPrivacy() throws Exception{
        NightLog n=new NightLog(start,true,true,"nap",20);
        assertFalse(n.data.getBoolean("save"));
        assertEquals("nap",n.data.getString("mode"));
        assertEquals(20,n.data.getInt("napMinutes"));
        assertFalse(new NightLog(start,false,true).data.has("napMinutes"));
    }

    @Test public void averageUsesPowerAndGapAddsNoEnergy() throws Exception{
        NightLog n=new NightLog(start,false,true);
        n.add(start,start+975,"none","",0,-60,true);
        n.missing(start+21000);
        n.add(start+21000,start+21975,"noise","门响",.75,-40,false);
        JSONObject m=n.levels.getJSONObject(0);
        assertEquals(1950,m.getLong("validMs"));
        assertEquals(-43,m.getDouble("avgDb"),.05);
        assertEquals(-40,m.getDouble("peakDb"),.01);
        assertEquals(975,m.getLong("breathMs"));
        assertEquals(1,n.events.length());
        assertEquals(-40,n.events.getJSONObject(0).getDouble("peakDb"),.01);
    }

    @Test public void splitAtMinuteAndRetainStrongestSnoreWindow() throws Exception{
        NightLog n=new NightLog(start,false,true);
        n.add(start+59500,start+60475,"snore","鼾声",.27,-25,false);
        n.add(start+60475,start+61450,"snore","鼾声",.57,-35,false);
        assertEquals(2,n.levels.length());
        assertEquals(500,n.levels.getJSONObject(0).getLong("validMs"));
        assertEquals(1450,n.levels.getJSONObject(1).getLong("validMs"));
        assertEquals(-25,n.events.getJSONObject(0).getDouble("peakDb"),.01);
        assertEquals(1950,n.validMs);
        assertEquals(1,n.events.length());
    }
}

package com.tingmian.sleep;

import java.util.Calendar;
import java.util.TimeZone;

/** Clock time for the night, elapsed duration from the actual service start for naps. */
final class SessionTiming {
    static int napMinutes(int value) {
        if (value < 5 || value > 180) throw new IllegalArgumentException("Nap duration outside 5–180 minutes");
        return value;
    }
    static String mode(String value) {
        if (!"night".equals(value) && !"nap".equals(value)) throw new IllegalArgumentException("Unknown mode");
        return value;
    }
    static String nightTime(String time) {
        if (time == null || !time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))
            throw new IllegalArgumentException("Invalid night cutoff");
        return time;
    }
    static long end(long from, String mode, int minutes, String time, TimeZone zone) {
        if ("nap".equals(mode(mode))) return from + napMinutes(minutes) * 60_000L;
        nightTime(time);
        Calendar finish = Calendar.getInstance(zone);
        finish.setTimeInMillis(from);
        finish.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.substring(0,2)));
        finish.set(Calendar.MINUTE, Integer.parseInt(time.substring(3)));
        finish.set(Calendar.SECOND, 0);
        finish.set(Calendar.MILLISECOND, 0);
        if (finish.getTimeInMillis() <= from) finish.add(Calendar.DAY_OF_MONTH, 1);
        return finish.getTimeInMillis();
    }
}

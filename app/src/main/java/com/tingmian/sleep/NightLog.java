package com.tingmian.sleep;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.UUID;

/** One writer, owned by the capture worker. Times are epoch milliseconds. */
final class NightLog {
    final String id = UUID.randomUUID().toString();
    final long start;
    final JSONObject data = new JSONObject();
    final JSONArray events = new JSONArray(), gaps = new JSONArray(), levels = new JSONArray();
    long validMs, coveredThrough;
    private JSONObject last;
    private int consecutive;
    private long candidateStart;
    private double candidatePeak;
    private JSONObject minute;
    private double energy;
    private String previous = "";

    NightLog(long start, boolean shared, boolean clips) throws JSONException {
        this(start,shared,clips,"night",30);
    }
    NightLog(long start,boolean shared,boolean clips,String mode,int napMinutes) throws JSONException {
        this.start = coveredThrough = start;
        data.put("id",id).put("start",start).put("shared",shared).put("save",clips && !shared)
            .put("mode",SessionTiming.mode(mode)).put("levels",levels)
            .put("feeling",-1).put("awake","").put("events",events).put("gaps",gaps)
            .put("interrupted",false).put("finished",false);
        if("nap".equals(mode))data.put("napMinutes",SessionTiming.napMinutes(napMinutes));
    }

    private void gap(long until) throws JSONException {
        if (until <= coveredThrough) return;
        JSONObject tail = gaps.optJSONObject(gaps.length()-1);
        if (tail != null && tail.optLong("end")==coveredThrough) tail.put("end",until);
        else gaps.put(new JSONObject().put("start",coveredThrough).put("end",until));
        coveredThrough = until;
        previous = ""; last = null; consecutive = 0;
    }

    void missing(long until) throws JSONException { gap(until); }

    /** Aggregate RMS in linear power space. A frame spanning two minutes contributes to each by duration. */
    private void level(long begin,long end,double db,boolean breathing) throws JSONException {
        if(!Double.isFinite(db))return;
        db=Math.max(-120,Math.min(0,db));
        while(begin<end){
            long bucket=start+(begin-start)/60_000L*60_000L;
            long to=Math.min(end,bucket+60_000L);
            if(minute==null||minute.getLong("start")!=bucket){
                minute=new JSONObject().put("start",bucket);
                levels.put(minute);
                energy=0;
            }
            long valid=minute.optLong("validMs")+to-begin;
            energy+=(to-begin)*Math.pow(10,db/10);
            double mean=10*Math.log10(energy/valid);
            minute.put("end",to).put("validMs",valid)
                .put("avgDb",Math.round(mean*10)/10.0)
                .put("peakDb",Math.max(minute.optDouble("peakDb",-120),Math.round(db*10)/10.0));
            if(breathing)minute.put("breathMs",minute.optLong("breathMs")+to-begin);
            begin=to;
        }
    }

    /** Count only audio actually consumed. Keep pauses separate from normal room silence. */
    JSONObject add(long begin,long end,String type,String label,double score) throws JSONException {
        return add(begin,end,type,label,score,Double.NaN,false);
    }
    JSONObject add(long begin,long end,String type,String label,double score,double db,boolean breathing) throws JSONException {
        if (begin>coveredThrough) gap(begin);
        begin=Math.max(coveredThrough,begin);
        if (end<=begin) return null;
        level(begin,end,db,breathing);
        validMs+=end-begin;
        coveredThrough=end;
        if ("none".equals(type)) { previous="";consecutive=0;return null; }
        consecutive=type.equals(previous)?consecutive+1:1;
        previous=type;
        if (consecutive==1){candidateStart=begin;candidatePeak=db;}
        // A single weak snoring window needs corroboration. Never count the silence
        // between separate detections towards the snoring duration.
        if ("snore".equals(type) && consecutive<2 && score<.5)return null;
        boolean extend=last!=null && type.equals(last.optString("type"))
            && begin==last.optLong("end")
            && label.equals(last.optString("label"));
        if (!extend) {
            long from=("snore".equals(type)&&consecutive==2)?candidateStart:begin;
            last=new JSONObject().put("id",Integer.toString(events.length()+1)).put("type",type)
                .put("label",label).put("start",from).put("clip",false).put("source","");
            events.put(last);
        }
        last.put("end",end).put("score", Math.max(last.optDouble("score",0),Double.isFinite(score)?score:0));
        if(Double.isFinite(db)){
            if("snore".equals(type)&&consecutive==2&&Double.isFinite(candidatePeak))db=Math.max(db,candidatePeak);
            last.put("peakDb",Math.max(last.optDouble("peakDb",-120),Math.round(db*10)/10.0));
        }
        return last;
    }

    JSONObject snapshot(long at,boolean finished,boolean interrupted) throws JSONException {
        if (finished) gap(at);
        return data.put("end",Math.max(start,at)).put("validMs",validMs)
                .put("finished",finished).put("interrupted",interrupted);
    }
}

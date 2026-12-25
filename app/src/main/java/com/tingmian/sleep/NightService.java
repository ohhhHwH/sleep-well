package com.tingmian.sleep;

import android.Manifest;
import android.app.*;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.os.*;
import android.util.Log;
import org.json.JSONObject;
import java.util.Arrays;
import java.util.TimeZone;

/** A visible, user-initiated recording only. Never restart a microphone from the background. */
public final class NightService extends Service {
    static final String BEGIN="begin", STOP="stop", PAUSE="pause", RESUME="resume";
    static final String CHANNEL="night";
    static final int NOTICE=7;
    static volatile NightService current;
    static volatile String lastFinished="", error="";
    static volatile boolean modelAvailable;
    private volatile boolean stop, paused;
    private volatile boolean started;
    private volatile String state="准备中", id="", label="";
    private volatile long from, until, valid;
    private volatile int count;
    private volatile double db=-120;
    private boolean shared, save;
    private volatile AudioRecord input;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable expiry=()->command(STOP);
    private long deadline;
    private String mode="night";
    private int napMinutes=30;
    private String lastNotice="";
    private volatile int clipCount;
    private volatile boolean clipError;
    private HighlightRecorder highlights;

    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onCreate(){
        super.onCreate();
        NotificationChannel c=new NotificationChannel(CHANNEL,"睡眠声音记录",NotificationManager.IMPORTANCE_LOW);
        c.setShowBadge(false);c.setSound(null,null);c.enableVibration(false);
        getSystemService(NotificationManager.class).createNotificationChannel(c);
    }
    private Notification notification(String text){
        int flags=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),flags);
        PendingIntent end=PendingIntent.getService(this,1,new Intent(this,NightService.class).setAction(STOP),flags);
        Notification.Builder b=new Notification.Builder(this,CHANNEL)
                .setSmallIcon(R.drawable.ic_mic).setContentTitle(("nap".equals(mode)?"听眠 · 午休 · ":"听眠 · ")+text)
                .setContentText("点此查看记录状态或提前结束").setOngoing(true).setOnlyAlertOnce(true)
                .setContentIntent(open).setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .addAction(new Notification.Action.Builder(null,"结束记录",end).build());
        if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }
    private void status(String value) {
        state=value;
        if(lastNotice.equals(value)||stop)return;
        lastNotice=value;
        handler.post(()->{
            if(!stop&&started) getSystemService(NotificationManager.class).notify(NOTICE,notification(value));
        });
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null||!BEGIN.equals(intent.getAction())){
            if(started&&intent!=null)command(intent.getAction());
            else stopSelf();
            return START_NOT_STICKY;
        }
        if(started)return START_NOT_STICKY;
        error="";lastFinished="";
        try {
            mode=SessionTiming.mode(intent.getStringExtra("mode"));
            napMinutes=SessionTiming.napMinutes(intent.getIntExtra("napMinutes",30));
            from=System.currentTimeMillis();
            until=SessionTiming.end(from,mode,napMinutes,intent.getStringExtra("until"),TimeZone.getDefault());
            deadline=SystemClock.elapsedRealtime()+until-from;
            shared=intent.getBooleanExtra("shared",false);
            save=!shared&&intent.getBooleanExtra("save",false);
            if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)throw new SecurityException();
            if(Build.VERSION.SDK_INT>=30)
                startForeground(NOTICE,notification("正在准备录音"),ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            else startForeground(NOTICE,notification("正在准备录音"));
            started=true;current=this;
            handler.postDelayed(expiry,until-from);
            new Thread(this::capture,"tingmian-capture").start();
        }catch(Exception ex){
            error="无法开始收音，请保持应用在前台并检查麦克风权限。";
            Log.e("Tingmian","Start failed",ex);stopSelf();
        }
        return START_NOT_STICKY;
    }
    void command(String action){
        if(STOP.equals(action)){ stop=true;state="正在保存"; }
        if(PAUSE.equals(action)){paused=true;state="已暂停";}
        if(RESUME.equals(action)){paused=false;state="恢复收音中";}
        if(stop||paused){
            AudioRecord r=input;
            if(r!=null)try{ r.stop(); }catch(IllegalStateException ignored){}
        }
    }
    static String activeId(){NightService n=current;return n==null?"":n.id;}
    static String statusJson(){
        JSONObject j=new JSONObject();NightService s=current;
        try{
            j.put("running",s!=null).put("ml",modelAvailable).put("error",error).put("finished",lastFinished);
            if(s!=null)j.put("state",s.state).put("id",s.id).put("start",s.from).put("until",s.until)
                    .put("mode",s.mode).put("napMinutes",s.napMinutes)
                    .put("remainingMs",Math.max(0,s.deadline-SystemClock.elapsedRealtime()))
                    .put("clipCount",s.clipCount).put("clipError",s.clipError)
                    .put("label",s.label).put("db",s.db).put("shared",s.shared).put("save",s.save&&modelAvailable)
                    .put("count",s.count).put("valid",s.valid).put("paused",s.paused).put("stopping",s.stop);
        }catch(Exception ignored){}
        return j.toString();
    }
    private AudioRecord openInput(){
        int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
        if(min<=0)throw new IllegalStateException("PCM unsupported");
        AudioRecord r=new AudioRecord(MediaRecorder.AudioSource.MIC,16000,AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,Math.max(4*SoundEngine.FRAME_SAMPLES,min*2));
        try {
            if(r.getState()!=AudioRecord.STATE_INITIALIZED)throw new IllegalStateException();
            r.startRecording();
            if(r.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IllegalStateException();
            return r;
        }catch(RuntimeException ex){r.release();throw ex;}
    }
    private void closeInput(){
        AudioRecord r=input;input=null;
        if(r!=null){try{r.stop();}catch(Exception ignored){}r.release();}
        finishClip();
    }
    private void clipFailure(Exception cause){
        highlights=null;clipError=true;
        Log.w("Tingmian","Highlight storage unavailable",cause);
    }
    private void finishClip(){
        if(highlights==null)return;
        try{highlights.reset();clipCount=highlights.count();}
        catch(Exception error){clipFailure(error);}
    }
    private void collect(short[] frame,SoundEngine.Result result,JSONObject event,long begin,long end){
        if(highlights==null)return;
        if(!modelAvailable){finishClip();highlights=null;return;}
        try{
            highlights.accept(frame,result,event,begin,end);
            clipCount=highlights.count();
        }catch(Exception error){clipFailure(error);}
    }
    private boolean muted(AudioRecord r){
        if(Build.VERSION.SDK_INT>=29){
            AudioRecordingConfiguration config=r.getActiveRecordingConfiguration();
            if(config!=null&&config.isClientSilenced())return true;
        }
        return getSystemService(AudioManager.class).isMicrophoneMute();
    }
    private long now(){return Math.min(until,from+(until-from)-(deadline-SystemClock.elapsedRealtime()));}
    private void capture(){
        NightLog night=null;
        Vault vault=Vault.get(this);
        PowerManager.WakeLock wake=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"tingmian:night");
        short[] frame=new short[SoundEngine.FRAME_SAMPLES];
        boolean failed=false;
        try(SoundEngine engine=new SoundEngine(this)){
            wake.acquire(Math.max(60_000,until-from+60_000));
            modelAvailable=engine.isModelReady();
            night=new NightLog(from,shared,save&&modelAvailable,mode,napMinutes);id=night.id;
            if(save&&!shared&&modelAvailable){
                highlights=new HighlightRecorder(new HighlightRecorder.Sink(){
                    public void save(String eventId,byte[] pcm)throws Exception{vault.storeClip(id,eventId,pcm);}
                    public void remove(String eventId){vault.removeClip(id,eventId);}
                },"nap".equals(mode));
            }
            night.data.put("ml",modelAvailable);
            vault.storeNight(night.snapshot(from,false,false));
            long saved=from, retryAt=0,opened=0;
            int errors=0;
            boolean everOpened=false;
            while(!stop && SystemClock.elapsedRealtime()<deadline){
                if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)
                    throw new SecurityException("Microphone permission lost");
                if(now()-saved>=30000){
                    night.data.put("clipError",clipError).put("ml",modelAvailable);
                    saved=now();vault.storeNight(night.snapshot(saved,false,false));
                }
                if(paused||now()<retryAt){
                    closeInput();db=-120;label="";night.missing(now());
                    status(paused?"已暂停":"收音中断，等待恢复");
                    Thread.sleep(300);continue;
                }
                if(input==null){
                    try{
                        input=openInput();everOpened=true;opened=now();
                        status("检查麦克风");night.missing(opened);
                    }catch(SecurityException ex){throw ex;}
                    catch(RuntimeException ex){
                        errors++;
                        if(!everOpened&&errors>=3)throw ex;
                        retryAt=now()+Math.min(30000,errors*1200L);continue;
                    }
                }
                int got=0;
                try{
                    while(got<frame.length&&!paused&&!stop){
                        int n=input.read(frame,got,frame.length-got,AudioRecord.READ_BLOCKING);
                        if(n<=0)break;
                        got+=n;
                    }
                }catch(IllegalStateException ignored){}
                long at=now();
                if(stop||paused||at>=until){Arrays.fill(frame,(short)0);closeInput();night.missing(at);continue;}
                if(got!=frame.length){
                    closeInput();night.missing(at);retryAt=at+1500;continue;
                }
                errors=0;
                boolean silent=true;
                for(short s:frame)if(s!=0){silent=false;break;}
                if(silent||muted(input)){
                    db=-120;label="";status("麦克风无输入");night.missing(at);
                    finishClip();Arrays.fill(frame,(short)0);continue;
                }
                SoundEngine.Result result=engine.analyze(frame);
                modelAvailable=engine.isModelReady();
                long begin=night.coveredThrough;
                if(at-begin>1500){finishClip();begin=at-975;}
                long end=Math.min(at,begin+975);
                JSONObject event=night.add(begin,end,result.type,result.label,result.score,result.db,result.breathing);
                valid=night.validMs;count=night.events.length();db=result.db;
                label=result.label;
                status(at-opened<5000?"正在检测输入":(db< -85?"输入信号较弱":"正在记录"));
                collect(frame,result,event,begin,end);
                Arrays.fill(frame,(short)0);
            }
        }catch(Exception | LinkageError ex){
            failed=true;Log.e("Tingmian","Capture stopped",ex);
            error=ex instanceof SecurityException?"麦克风权限不可用，已结束记录。":"录音中断，请检查输入设备、可用空间和系统权限。";
        }finally{
            stop=true;closeInput();Arrays.fill(frame,(short)0);
            if(night!=null){
                try{
                    night.data.put("ml",modelAvailable).put("clipError",clipError);
                    if(valid==0&&now()-from<1500){
                        vault.change("deleteNight",new JSONObject().put("id",id));
                    }else{
                        vault.storeNight(night.snapshot(now(),true,failed));
                        lastFinished=id;
                    }
                }catch(Exception ex){error="记录未能完整保存，请检查存储空间。";}
            }
            if(wake.isHeld())wake.release();
            handler.post(()->{
                handler.removeCallbacks(expiry);
                if(current==this)current=null;
                started=false;stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
            });
        }
    }
    @Override public void onDestroy(){
        command(STOP);handler.removeCallbacks(expiry);super.onDestroy();
    }
}

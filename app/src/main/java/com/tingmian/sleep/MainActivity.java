package com.tingmian.sleep;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.util.Log;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.util.Arrays;

public final class MainActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private WebView web;
    private volatile boolean visible;
    private static volatile boolean checked;
    private Intent pending;
    private AudioTrack track;
    private String playing="";
    private final Handler main=new Handler(Looper.getMainLooper());

    @SuppressLint({"SetJavaScriptEnabled","JavascriptInterface"})
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        FrameLayout root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(12,28,50));
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,i)->{
                Insets s=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(s.left,s.top,s.right,s.bottom);return WindowInsets.CONSUMED;
            });
        }
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(12,28,50));
        root.setFocusableInTouchMode(true);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(root);
        root.requestFocus();
        WebSettings w=web.getSettings();
        w.setJavaScriptEnabled(true);
        w.setAllowFileAccess(false);w.setAllowContentAccess(false);
        w.setBlockNetworkLoads(true);w.setDomStorageEnabled(false);
        w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        w.setSupportMultipleWindows(false);
        w.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                String url=req.getUrl().toString();
                if(url.startsWith(ORIGIN)){
                    String name=url.substring(ORIGIN.length());
                    if(name.matches("(index[.]html|theme[.]css|(app|coach|reports|art|sleep|playback)[.]js)")){
                        String mime=name.endsWith(".html")?"text/html":name.endsWith(".css")?"text/css":"text/javascript";
                        try{return new WebResourceResponse(mime,"UTF-8",getAssets().open("ui/"+name));}
                        catch(Exception e){Log.e("Tingmian","Missing asset",e);}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onConsoleMessage(ConsoleMessage m){
                if(m.messageLevel()==ConsoleMessage.MessageLevel.ERROR)Log.e("TingmianUI",m.sourceId()+" line "+m.lineNumber()+": "+m.message());
                return true;
            }
        });
        web.addJavascriptInterface(new MobileBridge(),"Mobile");
        web.loadUrl(ORIGIN+"index.html");
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::handleBack);
        new Thread(()->{
            ClipCleanup.schedule(this);
            if(!checked&&NightService.current==null){
                try(SoundEngine engine=new SoundEngine(this)){
                    if(NightService.current==null)NightService.modelAvailable=engine.isModelReady();
                }catch(Throwable e){Log.w("Tingmian","Model check failed",e);}
                checked=true;
            }
        },"offline-check").start();
    }
    private void handleBack(){
        web.evaluateJavascript("window.handleBack ? handleBack() : false",value->{
            if(!"true".equals(value))moveTaskToBack(true);
        });
    }
    @Override public void onBackPressed(){handleBack();}
    @Override protected void onResume(){
        super.onResume();visible=true;web.onResume();
        web.evaluateJavascript("window.syncLive && syncLive()",null);
    }
    @Override protected void onPause(){
        visible=false;stopPlayback();web.onPause();super.onPause();
    }
    @Override protected void onDestroy(){
        pending=null;stopPlayback();web.removeJavascriptInterface("Mobile");web.destroy();super.onDestroy();
    }
    private void feedback(String text){
        if(!isFinishing()&&!isDestroyed())Toast.makeText(this,text,Toast.LENGTH_SHORT).show();
    }
    private void begin(String json){
        if(!visible||NightService.current!=null||pending!=null)return;
        try{
            JSONObject config=new JSONObject(json);
            pending=new Intent(this,NightService.class).setAction(NightService.BEGIN)
                .putExtra("mode",SessionTiming.mode(config.optString("mode","night")))
                .putExtra("napMinutes",SessionTiming.napMinutes(config.optInt("napMinutes",30)))
                .putExtra("until",SessionTiming.nightTime(config.getString("until")))
                .putExtra("save",config.optBoolean("save")&&!config.optBoolean("shared"))
                .putExtra("shared",config.optBoolean("shared"));
            boolean needMic=checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED;
            boolean needNotify=Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED;
            if(needMic||needNotify&&!getPreferences(MODE_PRIVATE).getBoolean("asked",false)){
                getPreferences(MODE_PRIVATE).edit().putBoolean("asked",true).apply();
                String[] permissions=needMic&&needNotify?new String[]{Manifest.permission.RECORD_AUDIO,Manifest.permission.POST_NOTIFICATIONS}
                    :new String[]{needMic?Manifest.permission.RECORD_AUDIO:Manifest.permission.POST_NOTIFICATIONS};
                requestPermissions(permissions,42);return;
            }
            launch();
        }catch(Exception e){pending=null;feedback("请检查录音权限和结束时间。");}
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);
        if(request!=42||pending==null)return;
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            pending=null;feedback("没有麦克风权限，未开始收音。可在系统应用设置中授权。");return;
        }
        web.post(()->{if(!isFinishing()&&!isDestroyed())launch();});
    }
    private void launch(){
        Intent next=pending;pending=null;
        if(next==null)return;
        stopPlayback();
        try{startForegroundService(next);}
        catch(RuntimeException e){feedback("启动录音失败，请保持应用在前台并检查麦克风权限。");}
    }
    private void stopPlayback(){
        AudioTrack t=track;track=null;playing="";
        if(t!=null){
            try{t.stop();}catch(Exception ignored){}
            t.release();
            playbackState("", "", 0);
        }
    }
    private void playbackState(String id,String event,int durationMs){
        if(!isDestroyed() && web!=null)
            web.evaluateJavascript("window.onClipState && window.onClipState("+
                    JSONObject.quote(id)+","+JSONObject.quote(event)+","+durationMs+")",null);
    }
    private void play(String id,String event){
        if(!visible||NightService.current!=null)return;
        boolean same=(id+"/"+event).equals(playing);
        stopPlayback();
        if(same)return;
        byte[] bytes=null;
        try{
            bytes=Vault.get(this).play(id,event);
            AudioTrack t=new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_UNKNOWN).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(16000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(bytes.length).build();
            track=t;
            if(t.write(bytes,0,bytes.length)!=bytes.length)throw new IllegalStateException();
            playing=id+"/"+event;t.play();playbackState(id,event,bytes.length/32);
            main.postDelayed(()->{if(track==t)stopPlayback();},bytes.length/32+150);
        }catch(Exception ex){stopPlayback();feedback("片段已过期或不可用");}
        finally{if(bytes!=null)Arrays.fill(bytes,(byte)0);}
    }

    private final class MobileBridge {
        @JavascriptInterface public String history(){
            try{return Vault.get(MainActivity.this).history(NightService.activeId()).toString();}
            catch(Exception e){return "{\"unreadable\":true,\"nights\":[]}";}
        }
        @JavascriptInterface public boolean change(String action,String params){
            if(!visible||NightService.current!=null)return false;
            try{
                if(params.length()>8192)return false;
                Vault.get(MainActivity.this).change(action,new JSONObject(params));return true;
            }catch(Exception e){Log.w("Tingmian","Storage operation failed",e);return false;}
        }
        @JavascriptInterface public String status(){return NightService.statusJson();}
        @JavascriptInterface public boolean checked(){return checked;}
        @JavascriptInterface public void beginNight(String params){runOnUiThread(()->begin(params));}
        @JavascriptInterface public void command(String cmd){
            runOnUiThread(()->{if(visible&&NightService.current!=null)NightService.current.command(cmd);});
        }
        @JavascriptInterface public void toast(String text){runOnUiThread(()->feedback(text));}
        @JavascriptInterface public void playClip(String id,String event){runOnUiThread(()->play(id,event));}
        @JavascriptInterface public void stopClip(){runOnUiThread(MainActivity.this::stopPlayback);}
        @JavascriptInterface public void settings(){
            runOnUiThread(()->{
                if(visible)startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:"+getPackageName())));
            });
        }
        @JavascriptInterface public void acknowledged(){NightService.lastFinished="";NightService.error="";}
    }
}

package com.tingmian.sleep;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Local encrypted storage. No file names or paths originate from a WebView request. */
final class Vault {
    static final long CLIP_LIFE = 24*60*60*1000L;
    private static final String ALIAS = "tingmian.private.v1";
    private static Vault instance;
    private final File dir;
    private SecretKey secret;
    private Vault(Context ctx) { dir = ctx.getNoBackupFilesDir(); }
    static synchronized Vault get(Context ctx) {
        if (instance==null) instance=new Vault(ctx.getApplicationContext());
        return instance;
    }

    private SecretKey key() throws Exception {
        if(secret!=null)return secret;
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if(ks.containsAlias(ALIAS)) return secret=(SecretKey)ks.getKey(ALIAS,null);
        KeyGenerator kg=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return secret=kg.generateKey();
    }
    private File file(String name){return new File(dir,name);}
    private void write(String name,byte[] bytes) throws Exception {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key());
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        byte[] encrypted=cipher.doFinal(bytes);
        AtomicFile f=new AtomicFile(file(name));
        FileOutputStream out=f.startWrite();
        try {
            out.write(cipher.getIV()); out.write(encrypted); f.finishWrite(out);
        } catch(Exception e) { f.failWrite(out);throw e; }
    }
    private byte[] read(String name) throws Exception {
        byte[] data=new AtomicFile(file(name)).readFully();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,data,0,12));
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        return cipher.doFinal(data,12,data.length-12);
    }
    private JSONObject load(String name) throws Exception {
        return new JSONObject(new String(read(name),StandardCharsets.UTF_8));
    }
    private void save(String name,JSONObject data) throws Exception {
        write(name,data.toString().getBytes(StandardCharsets.UTF_8));
    }
    private static String checked(String id) {
        if (!id.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) throw new IllegalArgumentException();
        return id;
    }
    // v1.0 files keep their 24-hour consent limit. Never extend the life of an old recording.
    private String eventFile(String id,String event,boolean legacy) {
        if(!event.matches("[0-9]{1,7}"))throw new IllegalArgumentException();
        return checked(id)+"_"+event+(legacy?".clip":".highlight");
    }
    private static final String CONFIG="preferences.bin";
    private JSONObject config() throws Exception {
        return file(CONFIG).exists()?load(CONFIG):new JSONObject();
    }
    synchronized void storeNight(JSONObject night) throws Exception {
        save(checked(night.getString("id"))+".night",night);
    }
    synchronized void storeClip(String id,String ev,byte[] pcm) throws Exception {
        write(eventFile(id,ev,false),pcm);
    }
    synchronized void removeClip(String id,String ev) {
        new AtomicFile(file(eventFile(id,ev,false))).delete();
        new AtomicFile(file(eventFile(id,ev,true))).delete();
    }
    synchronized byte[] play(String id,String ev) throws Exception {
        String name=eventFile(id,ev,false);
        if(!file(name).exists())name=eventFile(id,ev,true);
        if(!validClip(name))throw new IllegalStateException();
        return read(name);
    }
    private boolean validClip(String name){
        File f=file(name);
        if(!f.isFile())return false;
        if(name.endsWith(".clip")&&System.currentTimeMillis()-f.lastModified()>=CLIP_LIFE){
            new AtomicFile(f).delete(); return false;
        }
        return true;
    }
    synchronized long purgeExpired(){
        long earliest=Long.MAX_VALUE;
        File[] files=dir.listFiles((d,name)->name.endsWith(".clip"));
        if(files!=null)for(File f:files)if(validClip(f.getName()))
            earliest=Math.min(earliest,f.lastModified()+CLIP_LIFE);
        return earliest;
    }
    synchronized JSONObject history(String active) throws Exception {
        JSONArray nights=new JSONArray();
        File[] files=dir.listFiles((d,name)->name.endsWith(".night")&&!name.equals(active+".night"));
        boolean unreadable=false;
        if(files!=null){
            java.util.List<JSONObject> list=new java.util.ArrayList<>();
            java.util.Set<String> referenced=new java.util.HashSet<>();
            for(File f:files){
                try {
                    JSONObject n=load(f.getName());
                    if(!n.optBoolean("finished")){
                        n.put("finished",true).put("interrupted",true);
                        storeNight(n);
                    }
                    JSONArray a=n.getJSONArray("events");
                    for(int i=0;i<a.length();i++){
                        JSONObject e=a.getJSONObject(i);
                        if(e.optBoolean("clip")){
                            String name=eventFile(n.getString("id"),e.getString("id"),!e.has("clipStart"));
                            if(validClip(name))referenced.add(name);
                            else e.put("clip",false);
                        }
                    }
                    list.add(n);
                } catch(Exception ex){ unreadable=true; }
            }
            list.sort((a,b)->Long.compare(b.optLong("start"),a.optLong("start")));
            for(JSONObject n:list)nights.put(n);
            // An unexpected process exit can leave audio from after the last saved checkpoint.
            if(!unreadable && active.isEmpty() && NightService.current==null){
                File[] unused=dir.listFiles((d,name)->name.endsWith(".highlight")&&!referenced.contains(name));
                if(unused!=null)for(File clip:unused)new AtomicFile(clip).delete();
            }
        }
        return config().put("nights",nights).put("unreadable",unreadable);
    }
    private void removeNight(String id){
        String prefix=checked(id)+"_";
        File[] clips=dir.listFiles((dir,name)->name.startsWith(prefix)&&(name.endsWith(".clip")||name.endsWith(".highlight")));
        if(clips!=null)for(File f:clips)new AtomicFile(f).delete();
        new AtomicFile(file(id+".night")).delete();
    }
    synchronized void change(String action,JSONObject p) throws Exception {
        JSONObject config=config();
        if("settings".equals(action)){
            String time=SessionTiming.nightTime(p.optString("until",""));
            save(CONFIG,config.put("until",time).put("shared",p.optBoolean("shared"))
                .put("mode",SessionTiming.mode(p.optString("mode","night")))
                .put("napMinutes",SessionTiming.napMinutes(p.optInt("napMinutes",30)))
                .put("keepClips",p.optBoolean("keepClips",false)));return;
        }
        if("plan".equals(action)){
            save(CONFIG,config.put("plan",p.optJSONObject("plan")));return;
        }
        if("deleteAll".equals(action)){
            File[] all=dir.listFiles((dir,name)->name.endsWith(".night")||name.endsWith(".clip")||name.endsWith(".highlight"));
            if(all!=null)for(File f:all)new AtomicFile(f).delete();
            config.remove("plan");save(CONFIG,config);return;
        }
        String id=checked(p.getString("id"));
        if("deleteNight".equals(action)){removeNight(id);return;}
        JSONObject n=load(id+".night");
        if("feedback".equals(action)){
            String awake=p.optString("awake","");
            if(!awake.isEmpty()&&!"none".equals(awake)&&!awake.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))
                throw new IllegalArgumentException();
            n.put("awake",awake).put("feeling",Math.max(-1,Math.min(2,p.optInt("feeling",-1))));
        }else{
            JSONArray a=n.getJSONArray("events");
            for(int i=0;i<a.length();i++){
                JSONObject e=a.getJSONObject(i);
                if(!p.getString("eventId").equals(e.getString("id")))continue;
                if("source".equals(action)){
                    String s=p.getString("source");
                    if(!Arrays.asList("","self","other","unknown","wrong").contains(s))throw new IllegalArgumentException();
                    e.put("source",s);
                }else if("deleteClip".equals(action)){
                    removeClip(id,e.getString("id"));e.put("clip",false);
                }
                break;
            }
        }
        storeNight(n);
    }
}

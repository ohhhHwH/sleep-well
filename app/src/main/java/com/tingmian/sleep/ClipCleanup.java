package com.tingmian.sleep;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Keep playback expiry strict even if Android defers background maintenance. */
public final class ClipCleanup extends JobService {
    private static final int JOB_ID=2411;
    static void schedule(Context ctx) {
        long next=Vault.get(ctx).purgeExpired();
        if(next==Long.MAX_VALUE)return;
        long delay=Math.max(1000,next-System.currentTimeMillis());
        JobInfo job=new JobInfo.Builder(JOB_ID,new ComponentName(ctx,ClipCleanup.class))
                .setMinimumLatency(delay).setOverrideDeadline(delay+60_000).build();
        ctx.getSystemService(JobScheduler.class).schedule(job);
    }
    @Override public boolean onStartJob(JobParameters params){
        new Thread(()->{
            Vault.get(this).purgeExpired();
            jobFinished(params,false); schedule(this);
        },"clip-expiry").start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){return true;}
}

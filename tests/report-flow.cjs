// Run with Node and Playwright. PW_CHROME selects a Chromium executable.
// SCREENSHOTS optionally names a directory for previews using only synthetic data.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const url = pathToFileURL(path.join(__dirname, '../app/src/main/assets/ui/index.html')).href;

function installMockBridge() {
    // This function runs in Chromium. No phone, audio source or actual files are accessed.
    window.fixture = (day,nap=true) => {
        const start = +new Date(2026,11,20-day,nap?12:23,13);
        const end = start+(nap?30:480)*60000;
        const labels = [
            ['noise','疑似车流声'], ['noise','疑似风扇或空调声'], ['snore','疑似鼾声'],
            ['grind','疑似摩擦声（磨牙待核实）'], ['rustle','疑似动作声'],
            ['noise','疑似门响声'], ['noise','风声'], ['noise','疑似车流声'],
            ['noise','疑似雨声'], ['cough','疑似咳嗽声']
        ];
        const events = labels.map(([type,label],i) => {
            const t = start+38500+i*150000;
            return {id:String(i+1),start:t,end:t+(i+1)*1320,type,label,peakDb:-36+i*1.4,
                score:.83,clip:i<5,source:'',clipStart:t-1000,clipEnd:t+4950,clipReason:'声音较清晰'};
        });
        const levels = [];
        for(let t=start;t<end;t+=60000){
            if(t===start+60000*27) continue;
            levels.push({start:t,end:t+60000,validMs:60000,avgDb:-55+Math.cos(t)*20,
                peakDb:-28+Math.cos(t)*15,breathMs:3200});
        }
        return {id:'n-'+day+'-'+(nap?'nap':'night'),mode:nap?'nap':'night',
            start,end,validMs:end-start-60000,shared:false,save:true,ml:true,
            feeling:1,awake:'',levels,events,napMinutes:nap?30:undefined,
            gaps:[{start:start+27*60000,end:start+28*60000}]};
    };
    const previous = Array.from({length:10},(_,i)=>[fixture(i),fixture(i,false)])
        .flat().sort((a,b)=>b.start-a.start);
    window.db = {nights:[fixture(-1,true),...previous]};
    window.Mobile = {
        status:()=>JSON.stringify({running:false,ml:true}),
        checked:()=>true,
        history:()=>JSON.stringify(db),
        toast:()=>{},
        stopClip:()=>window.onClipState?.('','',0),
        playClip:(id,eid)=>window.onClipState(id,eid,6000),
        change:(action,params)=>{
            const o=JSON.parse(params), n=db.nights.find(v=>v.id===o.id);
            if(action==='deleteClip') n.events.find(e=>e.id===o.eventId).clip=false;
            if(action==='source') n.events.find(e=>e.id===o.eventId).source=o.source;
            if(action==='feedback'){n.awake=o.awake;n.feeling=o.feeling;}
            return true;
        }
    };
}

let browser;
test.before(async()=>{
    browser=await chromium.launch({executablePath:process.env.PW_CHROME});
    if(process.env.SCREENSHOTS) fs.mkdirSync(process.env.SCREENSHOTS,{recursive:true});
});
test.after(async()=>browser?.close());

for (const width of [320,360,390,480]) {
    test(`reports, cues, saved clips, environment and trends at ${width} px`,async t=>{
        const p=await browser.newPage({viewport:{width,height:810},reducedMotion:'reduce'});
        t.after(()=>p.close());
        const errors=[];
        p.on('pageerror',err=>errors.push(String(err)));
        p.setDefaultTimeout(4000);
        await p.addInitScript(installMockBridge);
        await p.goto(url);

        const click=s=>p.locator(s).first().click();
        const r=v=>click(`[data-r="${v}"]`);
        const cue=v=>click(`[data-cue="${v}"]`);
        const text=s=>p.locator(s).innerText();
        const nav=tab=>click(`#nav [data-page="${tab}"]`);
        const checkLayout=async()=>assert.deepEqual(await p.evaluate(()=>{
            const targets='.phone,.viewport,.feed,.panel,section.box,.r-cut,.r-detailrow,.r-grid,.chart,'+
                '.r-row,.r-data,.r-modes,.cp-player,.detail,.r-meter,.r-subdir,.r-fold,.hero,.sc-track,.sc-button';
            return [...document.querySelectorAll(targets)]
                .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className);
        }),[]);
        const snap=async label=>{
            if(width===360 && process.env.SCREENSHOTS){
                await p.screenshot({path:path.join(process.env.SCREENSHOTS,`report-${label}.png`)});
            }
        };

        await nav('report');
        await checkLayout();
        await snap('main');
        assert.match(await text('#view'),/午休声音报告/);
        assert.match(await text('.sc-legend'),/熟睡倾向/);
        assert.match(await text('.sc-legend'),/浅睡倾向/);
        const initial=await text('.sc-at');
        await cue('next');
        assert.notEqual(await text('.sc-at'),initial);
        await cue('prev');
        assert.equal(await text('.sc-at'),initial);
        await cue('all');
        await checkLayout();
        const movement=p.locator('[data-cue=jump]').filter({hasText:'浅睡倾向'}).first();
        const start=(await movement.locator('.hint').first().innerText()).slice(0,5);
        await movement.click();
        assert.equal((await text('.sc-at')).slice(0,5),start);
        assert.equal(await text('.sc-slice b'),'浅睡倾向');
        await cue('pick');
        assert.notEqual((await text('.sc-at')).slice(0,5),start);
        await cue('method');
        assert.match(await text('.panel'),/多导睡眠监测/);
        await click('.panel .close');

        assert.equal(await p.locator('.r-cut:visible').count(),3);
        await r('jump-clips');
        await snap('clips');
        await click('[data-list=highlights]');
        assert.equal(await p.locator('.r-cut:visible').count(),5);
        await r('play');
        await checkLayout();
        assert.equal(await p.locator('.cp-player').count(),1);
        await click('.cp-stop');
        await r('deleteclip');
        await r('remove');
        assert.equal(await p.locator('.r-cut').count(),4);

        await r('jump-env');
        await snap('room');
        assert.equal(await p.locator('.r-roomStats b').first().innerText(),'6 次');
        assert.equal(await p.locator('.r-meter .r-miss').count(),1);
        await click('[data-list=noises]');
        await checkLayout();
        await r('noise');
        await checkLayout();
        await click('.panel [data-r=source]');
        await checkLayout();
        await click('.panel [data-r=noise]');
        await click('.panel [data-r=source]');
        await click('.panel [data-src=wrong]');
        assert.equal(await p.locator('.r-roomStats b').first().innerText(),'5 次');
        await r('events');
        await checkLayout();
        await r('dismiss');
        await r('feedback');
        assert.match(await text('#title'),/午休/);
        await r('feel');
        await r('submit');

        await nav('trend');
        await checkLayout();
        await snap('trend');
        assert.equal(await p.locator('[data-mode=nap][aria-pressed=true]').count(),1);
        await click('[data-mode=night]');
        await checkLayout();
        await r('open');
        await checkLayout();
        assert.match(await text('#view'),/夜间声音报告/);
        await r('history');
        await checkLayout();
        await snap('history');
        await click('.panel [data-r=open]');

        // Imported 1.0 data have neither mode nor level statistics.
        await p.evaluate(()=>{
            const n=fixture(1,false);
            delete n.levels;
            delete n.mode;
            n.events[0].label='未知事件 "><h1>invalid label</h1>';
            for(const e of n.events){
                delete e.clipStart;delete e.clipEnd;delete e.peakDb;delete e.clipReason;
            }
            db.nights=[n];loadHistory();to('report');
        });
        await checkLayout();
        assert.equal(await p.locator('h1').count(),0);
        assert.match(await text('#view'),/旧版片段/);
        await nav('trend');
        await checkLayout();
        await click('[data-mode=nap]');
        assert.match(await text('#view'),/还没有午休记录/);

        // Two equal-valid-time windows at -20 and -60 average to about -23 dBFS.
        await p.evaluate(()=>{
            const n=fixture(1);
            n.levels=[-20,-60].map((db,i)=>({start:n.start+i*60000,end:n.start+(i+1)*60000,
                validMs:60000,avgDb:db,peakDb:db+3}));
            n.clipError=true;
            db.nights=[n];loadHistory();to('report');
        });
        assert.match(await text('.r-grid'),/−23 dBFS/);
        assert.match(await text('.r-grid'),/−17 dBFS/);
        assert.match(await text('.r-fault'),/保存失败/);

        for(const ms of [0,9000,120000,240000,300000]){
            await p.evaluate(ms=>{
                const n=fixture(1,true);
                n.events=[];n.end=n.start+ms;n.validMs=ms;
                n.levels=ms?[{start:n.start,end:n.end,validMs:ms,avgDb:-58,peakDb:-21}]:[];
                n.gaps=[];db.nights=[n];loadHistory();to('report');
            },ms);
            await checkLayout();
            await nav('trend');
            await checkLayout();
            assert((await text('#view')).includes(ms>=240000?'1 天有效记录':'0 天有效记录'));
        }
        await p.evaluate(()=>{db.nights=[];loadHistory();to('report');});
        await checkLayout();
        await nav('trend');
        await checkLayout();
        assert.deepEqual(errors,[]);
    });
}

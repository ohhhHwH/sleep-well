const {chromium}=require('playwright'), {pathToFileURL}=require('url'),path=require('path'),assert=require('node:assert/strict');
(async()=>{
 if(process.env.SCREENSHOTS)require('node:fs').mkdirSync(process.env.SCREENSHOTS,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.PW_CHROME});
 try{
 for(const [width,height] of [[360,728],[320,604],[390,844],[480,940]]){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  p.setDefaultTimeout(3800);
  const errors=[];
  p.on('pageerror',error=>errors.push(String(error)));
  await p.addInitScript(()=>{
    window.db={nights:[]};window.session={ml:true};
    window.Mobile={
     history(){return JSON.stringify(db)},status(){return JSON.stringify(session)},
     toast(text){console.log(text)},settings(){},checked(){return true},stopClip(){},playClip(){},
     change(action,json){Object.assign(db,JSON.parse(json));return true},
     beginNight(raw){window.args=JSON.parse(raw);Object.assign(session,args,{running:true,valid:4000,db:-53,until:Date.now()+args.napMinutes*60000,remainingMs:args.napMinutes*60000,count:1,clipCount:1,state:'正在记录'});},
     command(cmd){if(cmd==='pause')session.paused=true;if(cmd==='resume')session.paused=false;if(cmd==='stop')session.running=false;},
     acknowledged(){session.finished='';session.error=''}
    };

  });
  await p.goto(pathToFileURL(path.resolve('app/src/main/assets/ui/index.html')).href);
  const check=async n=>{
   const trunc=await p.evaluate(()=>[...document.querySelectorAll('.phone,.viewport,.feed,.nav,.box,.panel,.nap-options,.mode-choice,.live,.setting')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]));
   assert.deepEqual(trunc,[]);assert.deepEqual(errors,[]);
   if(process.env.SCREENSHOTS)await p.screenshot({path:path.join(process.env.SCREENSHOTS,'nap-'+n+width+'.png')});
  };
  const click=s=>p.locator(s).click(), shell=n=>click('[data-shell="'+n+'"]'),hit=s=>p.locator(s).isChecked();
  await check('bed');
  assert.equal(await hit('#save'),true);
  await click('[data-mode=nap]');
  await check('nap');
  assert.equal(await p.evaluate(()=>db.mode),'nap');
  await click('[data-minutes="45"]');
  assert.equal(await p.evaluate(()=>db.napMinutes),45);
  await shell('custom');
  await p.fill('#minutes','4');
  await click('#napEditor button');
  assert.equal(await p.locator('.nap-error').isVisible(),true);
  await p.fill('#minutes','181');
  await click('#napEditor button');
  assert.equal(await p.locator('.nap-error').isVisible(),true);
  await p.fill('#minutes','127');
  await click('#napEditor button');
  assert.equal(await p.evaluate(()=>db.napMinutes),127);
  await click('[data-mode=night]');
  assert.equal(await p.locator('#cutoff').inputValue(),'07:00');
  await p.fill('#cutoff','08:15');
  await click('[data-mode=nap]');
  assert.equal(await p.evaluate(()=>db.until),'08:15');
  await click('#save');
  assert.equal(await p.evaluate(()=>db.keepClips),false);
  await click('#shared');
  assert.equal(await p.locator('#save').isDisabled(),true);
  await click('#shared');
  assert.equal(await hit('#save'),false);
  await click('#save');await click('#shared');
  assert.equal(await hit('#save'),false);
  await shell('prompt');
  assert.equal(await p.locator('[data-shell=begin]').isDisabled(),true);
  await click('.close');
  await click('#shared');
  assert.equal(await hit('#save'),true);
  await shell('prompt');await check('confirm');
  assert.equal(await p.locator('[data-shell=begin]').isDisabled(),true);
  await click('#approve');
  await shell('begin');
  await p.evaluate(()=>syncLive());
  await check('live');
  assert.deepEqual(await p.evaluate(()=>args),{mode:'nap',shared:false,save:true,until:'08:15',napMinutes:127});
  assert.equal(await p.locator('#now').innerText(),'02:07:00');
  await shell('switch');await p.evaluate(()=>syncLive());
  assert.equal((await p.locator('#inputState').innerText()).includes('暂停'),true);
  await shell('switch');await p.evaluate(()=>syncLive());
  await shell('finish');await shell('end');await p.evaluate(()=>syncLive());
  // A second session stops automatically, without requiring another tap to generate the report.
  await click('[data-minutes="30"]');await click('#save');
  await shell('prompt');await shell('begin');
  await p.evaluate(()=>{session.remainingMs=9700;syncLive()});
  assert.equal(await p.locator('#now').innerText(),'00:10');
  assert.equal(await p.evaluate(()=>args.save),false);
  await p.evaluate(()=>{
    const end=Date.now(),start=end-30*60000;
    db.nights=[{start,end,id:'test-nap',mode:'nap',napMinutes:30,save:false,validMs:29*60000,events:[{id:'1',start:start+30000,end:start+31000,type:'noise',label:'铃声'}],gaps:[],awake:'none',feeling:1}];
    Object.assign(session,{running:false,remainingMs:0,finished:'test-nap'});syncLive();
  });
  assert.match(await p.locator('#title').innerText(),/午休/);
  await click('[data-r=dismiss]');
  assert.match(await p.locator('#view').innerText(),/午休声音报告/);
  assert.match(await p.locator('#r-highlights').innerText(),/未开启/);
  await click('#nav [data-page=advice]');
  await check('coach');
  const adv=await p.locator('#view').innerText();
  assert.equal(adv.includes('午休'),true);
  assert.equal(adv.includes('检查夜间'),false);
  assert.equal(adv.includes('今晚'),false);
  await click('[data-coach=method]');await click('.close');
  await click('[data-coach=nap]');
  assert.equal(await p.evaluate(()=>db.mode),'nap');
  await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});

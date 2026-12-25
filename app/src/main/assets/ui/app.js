"use strict";
const view=$('#view'),phone=$('.phone'),veil=$('.veil'),panel=$('.panel');
const menu=[['bed','moon','睡前'],['report','sun','报告'],['trend','trend','趋势'],['advice','ai','AI 建议']];
const pad=n=>String(n).padStart(2,'0');
const clock=ms=>pad(new Date(ms).getHours())+':'+pad(new Date(ms).getMinutes());
const dateText=ms=>(new Date(ms).getMonth()+1)+' 月 '+new Date(ms).getDate()+' 日';
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
function duration(ms){
 const sec=Math.max(0,Math.floor(ms/1000)),min=Math.floor(sec/60);
 if(!sec&&ms>0)return '不足 1 秒';
 if(sec<60)return sec+' 秒';
 return (min>=60?Math.floor(min/60)+' 时 ':'')+(min%60)+' 分'+(min<60&&sec%60?' '+sec%60+' 秒':'');
}
function heading(text){
 return `<div class="top"><div class="brand">${logo.replace('width="34" height="34"','width="25" height="25"')}听眠</div><span class="date">${escapeHtml(text)}</span></div>`;
}
let page='bed',nights=[],selectedId='',plan=null,until="07:00",shared=false,liveState={},ready=false;
const presetMinutes=[15,20,30,45,60,90];
let mode='night',napMinutes=30,keepClips=true;
const isNap=()=>mode==='nap';
const saving=()=>keepClips&&!shared;
let returned=null;
function currentNight(){return nights.find(n=>n.id===selectedId)||nights[0]||null}
function loadHistory(){
 const db=JSON.parse(Mobile.history());
 nights=db.nights||[];plan=db.plan||null;
 until=db.until||"07:00";shared=!!db.shared;
 mode=db.mode==='nap'?'nap':'night';
 napMinutes=validMinutes(db.napMinutes)?Number(db.napMinutes):30;
 keepClips=db.keepClips!==false;
 selectedId=currentNight()?.id||'';
 if(db.unreadable)Mobile.toast('部分本地记录未能读取，请检查存储空间。');
}
function playClip(id,eventId){Mobile.playClip(id,eventId)}
function stopClip(){Mobile.stopClip()}
function mutate(action,payload){
 const y=view.scrollTop;stopClip();
 if(!Mobile.change(action,JSON.stringify(payload))){Mobile.toast('保存失败，请检查设备存储空间。');return;}
 closeModal();loadHistory();render(action.startsWith('delete')?0:y);
}
function prefs(){
 if(!Mobile.change("settings",JSON.stringify({until,shared,mode,napMinutes,keepClips})))Mobile.toast("本次设置无法保存。");
}
function show(title,content){
 if(veil.hidden)returned=document.activeElement;
 stopClip();
 panel.innerHTML=`<div class="top" style="margin-bottom:12px"><h2 id="title">${escapeHtml(title)}</h2><button class="close" data-shell="close" aria-label="关闭">${icon('close',20)}</button></div>`+content;
 veil.hidden=false;view.inert=true;$('#nav').inert=true;panel.scrollTop=0;
}
function closeModal(){
 stopClip();veil.hidden=true;view.inert=false;$('#nav').inert=false;
 returned?.focus?.({preventScroll:true});returned=null;panel.innerHTML='';
}
function to(name){closeModal();page=liveState.running?'live':name;render()}
window.handleBack=function(){
 if(!veil.hidden){closeModal();return true}
 if(page!=='bed'&&page!=='live'){to('bed');return true}
 return false;
};
function render(y=0){
 const preparing=page==='bed',recording=page==='live';
 const nap=recording?liveState.mode==='nap':preparing&&isNap();
 phone.classList.toggle('night',recording||(preparing&&!nap));
 phone.classList.toggle('midday',nap);
 $('#nav').innerHTML=recording?'':menu.map(([name,ic,title])=>`<button data-page="${name}" ${page===name?'class="now" aria-current="page"':''}><i>${icon(ic,21)}</i>${title}</button>`).join('');
 view.dataset.page=page;
 view.innerHTML=({bed,report,trend,advice,live})[page]();
 bindReports();view.scrollTop=y;
 if(recording)refreshLive();
}
function endDescription(){
 const now=new Date(),d=new Date(now);
 if(isNap()){
  d.setMinutes(d.getMinutes()+napMinutes);
  return '预计 '+(now.getDate()!==d.getDate()?'明天 ':'')+clock(d)+' 结束 · 不响铃';
 }
 const [h,m]=until.split(':').map(Number);
 d.setHours(h,m,0,0);
 const tomorrow=d<=now;
 if(tomorrow)d.setDate(d.getDate()+1);
 const n=Math.ceil((d-now)/60000);
 return (tomorrow?'明天':'今天')+' · 约 '+(n>=60?Math.floor(n/60)+'时':'')+(n%60?(n%60)+'分':'');
}
function validMinutes(value){
 return /^\d{1,3}$/.test(String(value))&&Number(value)>=5&&Number(value)<=180;
}
function napLength(){
 return `<div class="nap-time">
 <div class="setting">${icon('clock')}<div class="grow"><b>午休 ${napMinutes} 分钟</b><div class="hint" id="endText">${endDescription()}</div></div>
 <button class="textlink" data-shell="custom">${icon('pen',15)}自定义</button></div>
 <div class="nap-options" role="group" aria-label="午休分钟数">
 ${presetMinutes.map(m=>`<button data-shell="minutes" data-minutes="${m}" aria-pressed="${m===napMinutes}" aria-label="${m} 分钟">${m}</button>`).join('')}</div></div>`;
}
function chooseMinutes(value){
 if(!validMinutes(value))return;
 napMinutes=Number(value);
 closeModal();prefs();render(view.scrollTop);
}
function napEditor(){
 show('自定义午休时长',`<form id="napEditor" novalidate>
 <label for="minutes" class="hint">输入 5 到 180 之间的整数</label>
 <div class="nap-input"><input id="minutes" type="number" inputmode="numeric" min="5" max="180" step="1" required value="${napMinutes}"><span>分钟</span></div>
 <p role="alert" class="nap-error" hidden>请输入 5 到 180 之间的整数。</p>
 <button type="submit" class="primary">设置时长</button></form>`);
 const field=$('#minutes');
 field.focus();field.select();
 $('#napEditor').addEventListener('submit',event=>{
  event.preventDefault();
  if(!validMinutes(field.value)){
   $('.nap-error').hidden=false;field.setAttribute('aria-invalid','true');field.focus();return;
  }
  chooseMinutes(field.value);
 });
}
function bed(){
 const nap=isNap();
 const intro=nap?'午后，歇一会儿':'晚安，准备好了吗？';
 const description=nap?'放下手机，给自己一点安静。':'把手机放在床头，别遮住麦克风。';
 const privacyText=shared?'开始前请先征得同住者同意。':saving()?'会过滤人声，仍可能误收谈话。':'只保存分析结果，不留原声。';
 return `<header class="hero bed">${scene(!nap)}${heading(dateText(Date.now()))}<h2>${intro}</h2><p>${description}</p></header>
 <div class="feed lift">
 <div class="box bed-controls">
 <div class="mode-choice" role="group" aria-label="选择记录模式">
 <button data-shell="mode" data-mode="night" aria-pressed="${!nap}">${icon('moon',17)}夜眠</button>
 <button data-shell="mode" data-mode="nap" aria-pressed="${nap}">${icon('sun',18)}午休</button>
 </div>
 ${nap?napLength():`<label class="setting" for="cutoff">${icon('clock')}<div class="grow"><b>自动结束</b><div class="hint" id="endText">${endDescription()}</div></div>
 <input type="time" id="cutoff" required aria-label="自动结束时间" value="${until}"></label>`}
 <label class="setting">${icon('people')}<div class="grow"><b>有同住者</b><div class="hint">开启后只统计房间声音</div></div><input class="switch" type="checkbox" id="shared" ${shared?'checked':''}></label>
 <label class="setting">${icon('wave')}<div class="grow"><b>保留关键录音</b><div class="hint">${shared?'同住模式下不保留音频':`本机加密 · 最多 ${nap?6:12} 段 · 可删除`}</div></div><input class="switch" type="checkbox" id="save" ${saving()?'checked':''} ${shared?'disabled':''}></label>
 </div>
 <button class="box row note" data-shell="privacy">${icon('shield',19)}<div class="grow"><b>声音在手机上分析</b><p class="faint">${privacyText}</p></div><span class="textlink">隐私${icon('right',15)}</span></button>
 ${plan&&!nap?`<button class="status row" data-page="advice">${icon('ai',17)}今晚计划 · ${escapeHtml(plan.action)}</button>`:''}
 <button class="primary" data-shell="prompt">${icon('mic')}${nap?'开始午休':'开始夜间记录'}</button>
 <div class="legal"><span id="modelInfo">${modelText()}</span><button data-shell="settings">应用设置</button></div>
 </div>`;
}
function modelText(){return !ready?'检查本地模型中':liveState.ml?'离线声音识别已就绪':'模型不可用 · 仅检测音量'}
function privacy(){
 show('你的声音留在本机',`<h3>每次由你主动开启</h3><p>录音期间有系统麦克风提示。暂停会释放麦克风，结束后不会自动重启。锁屏收音时建议允许通知，以便提前结束。</p>
 <h3>关键录音需单独确认</h3><p>夜间最多保留 12 段，午休最多 6 段。录音加密保存在本机，直至你在报告里删除片段或整次记录。只保留筛选出来的片段，没有合适的片段就不保存。</p>
 <p>应用会尝试过滤人声，仍可能录到谈话。同住时请先征得同意，并开启同住模式。该模式禁用所有片段留存。</p>
 <h3>关闭记录原声</h3><p>关掉“保留关键录音”后，仅保留事件、时段音量和醒后感受。录音在内存中处理，不转写谈话。应用没有联网权限。</p>
 <h3>识别边界</h3><p>使用本地 YAMNet 模型识别常见声音。动作声只能提供睡眠状态线索，无法确认真实睡眠阶段或诊断疾病。</p>
 <button class="primary" data-shell="close">知道了</button>`);
}
function promptSummary(){
 return isNap()?`午休 ${napMinutes} 分钟 · ${endDescription()}`:`${endDescription()} · ${until} 结束`;
}
function promptStart(){
 const nap=isNap(),save=saving();
 show(nap?'开始午休记录？':'开始夜间记录？',`<div class="status" id="promptSummary">${promptSummary()}</div>
 <p>确认后将使用麦克风，锁屏后继续。可随时暂停或结束。${nap?'暂停收音时倒计时继续，到点自动生成报告。如需叫醒请另设闹钟。':'请保持手机通风，避免放在被褥下。'}</p>
 ${save?`<div class="clip-confirm"><b>${icon('lock',17)} 本次会筛选关键录音</b><p>最多 ${nap?6:12} 段，保存在本机，直至你手动删除。即使过滤人声，仍可能录到谈话。有人同住时请返回开启同住模式。</p></div>`:
 `<p>${shared?'本次只统计房间声音，不保留音频。':'本次只保存分析结果，不保留音频。若有人同住，请开启同住模式并征得同意。'}</p>`}
 ${shared||save?`<label class="checkline"><input type="checkbox" id="approve">${shared?'同住者已同意本次收音':'我了解隐私风险，同意本次保留关键录音'}</label>`:''}
 <button class="primary" data-shell="begin" ${shared||save?'disabled':''}>${icon('mic')}确认开始</button>
 <button class="secondary" data-shell="close">返回调整</button>`);
}
function remainingTime(ms){
 const s=Math.max(0,Math.ceil(ms/1000));
 return (s>=3600?pad(Math.floor(s/3600))+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60);
}
function live(){
 const nap=liveState.mode==='nap';
 return `<div class="live">${heading(nap?'午休记录':'夜间记录')}<div class="center grow">
 ${nap?'<p class="hint">剩余时间</p>':''}
 <div class="clock" id="now"></div><span class="tag" id="currentStatus"></span>
 <div class="orb"><div class="bars">${range(22,()=>'<i></i>')}</div></div>
 <h2 id="inputState"></h2><p class="faint" id="volume"></p>
 <div class="summary"><div><span>有效记录</span><strong id="valid"></strong></div><div><span>声音事件</span><strong id="num"></strong></div></div>
 </div><div class="status center" id="livePrivacy"></div>
 <div class="row"><button class="secondary" id="pauseBtn" data-shell="switch"></button><button class="primary" data-shell="finish">结束记录</button></div>
 <p class="barfoot">${nap?'暂停不影响倒计时 · 结束时不响铃':'可锁屏休息 · 保持听眠在后台运行'}</p></div>`;
}
function refreshLive(){
 const s=liveState;if(!s.running||page!=='live')return;
 const nap=s.mode==='nap';
 const mute=s.paused||s.db<=-119||s.stopping;
 $('#now').textContent=nap?remainingTime(s.remainingMs??s.until-Date.now()):clock(Date.now());
 $('#currentStatus').textContent=s.state+' · '+clock(s.until)+' 结束';
 $('#inputState').textContent=s.stopping?'正在生成报告':s.paused?'已暂停，麦克风已释放':mute?'正在等待声音输入':s.label||(nap?'午安，放松一下':'夜深了，安心休息');
 $('#volume').textContent=mute?'该时段不计入有效记录':'相对输入 '+Math.round(s.db)+' dBFS · '+(s.ml?'本机识别':'仅音量检测');
 $('#valid').textContent=duration(s.valid);
 $('#num').textContent=s.count+' 段';
 $('#livePrivacy').textContent=s.clipError?'关键录音保存失败，仍在记录声音事件':s.save?'关键录音 '+(s.clipCount||0)+' 段 · 本机加密保存':(s.shared?'同住模式 · ':'')+'仅保存事件，不保留原声';
 $('#pauseBtn').innerHTML=icon(s.paused?'mic':'pause',17)+(s.paused?'继续':'暂停');
 $('#pauseBtn').disabled=s.stopping;
 view.querySelectorAll('.bars i').forEach((el,i)=>el.style.height=(mute?4:5+Math.max(4,Math.min(67,92+s.db))*(.25+.75*Math.sin(i*7.31+Date.now()/850)**2)*(1-Math.abs(i-10.5)/13))+'px');
}
document.addEventListener('click',ev=>{
 if(ev.target===veil){closeModal();return}
 const b=ev.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.page){to(d.page);return}
 if(d.act==='close'){closeModal();return}
 switch(d.shell){
 case 'close':closeModal();break;
 case 'settings':Mobile.settings();break;
 case 'mode':if(mode!==d.mode){mode=d.mode;prefs();render()}break;
 case 'minutes':chooseMinutes(d.minutes);break;
 case 'custom':napEditor();break;
 case 'prompt':promptStart();break;
 case 'privacy':privacy();break;
 case 'begin':
  if((shared||saving())&&!$('#approve')?.checked)return;
  closeModal();prefs();Mobile.beginNight(JSON.stringify({until,shared,save:saving(),mode,napMinutes}));break;
 case 'switch':Mobile.command(liveState.paused?'resume':'pause');setTimeout(syncLive,200);break;
 case 'finish':show('结束本次记录？','<p>停止麦克风并保存本次声音分析。缺失时段会单独标记。</p><button class="primary" data-shell="end">结束并查看报告</button><button class="secondary" data-shell="close">返回</button>');break;
 case 'end':closeModal();Mobile.command('stop');break;
 }
});
document.addEventListener('change',ev=>{
 const el=ev.target;
 if(el.id==='cutoff'){if(el.value){until=el.value;prefs();}else el.value=until;$('#endText').textContent=endDescription()}
 if(el.id==='shared'){shared=el.checked;prefs();render(view.scrollTop)}
 if(el.id==='save'&&!shared){keepClips=el.checked;prefs();render(view.scrollTop)}
 if(el.id==='approve')$('[data-shell="begin"]').disabled=!el.checked;
});
window.syncLive=function(){
 if(document.hidden)return;
 const was=liveState.running;liveState=JSON.parse(Mobile.status());ready=Mobile.checked();
 if(liveState.running){
   if(page!=='live')to('live');
   else refreshLive();
   return;
 }
 if(was||liveState.finished||liveState.error){
   const id=liveState.finished;
   if(liveState.error)Mobile.toast(liveState.error);
   Mobile.acknowledged();loadHistory();
   if(id&&nights.some(n=>n.id===id)){
     selectedId=id;to('report');feedback(currentNight());
   }else to('bed');
 }
 if($('#modelInfo'))$('#modelInfo').textContent=modelText();
 if($('#endText'))$('#endText').textContent=endDescription();
 if($('#promptSummary'))$('#promptSummary').textContent=promptSummary();
};
loadHistory();render();syncLive();
document.addEventListener('visibilitychange',syncLive);
setInterval(syncLive,900);

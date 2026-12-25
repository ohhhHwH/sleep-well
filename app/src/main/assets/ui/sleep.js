(function sleepHints(){
'use strict';
const MIN=60000;
const names={deep:'熟睡倾向',light:'浅睡倾向',active:'动静频繁',wake:'自报醒过',unknown:'深浅未明',gap:'信号不足'};
const colors={deep:'#6653a4',light:'#45a79d',active:'#d49641',wake:'#b35e42',unknown:'#d4e2e9',gap:'#f1f3f5'};
function wakeAt(n){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.awake))return null;
 const d=new Date(n.start),[h,m]=n.awake.split(':').map(Number);
 d.setHours(h,m,0,0);
 if(+d+MIN<=n.start)d.setDate(d.getDate()+1);
 return +d<n.end?Math.max(n.start,+d):null;
}
function analyze(n){
 const nap=n.mode==='nap',width=MIN*(nap?2:5);
 const reason=n.shared?'同住时无法区分声音来源，本次只展示房间动静。':
   n.ml===false?'这次仅记录了输入音量，缺少动作声分类。':
   !Array.isArray(n.levels)?'这份旧记录缺少分钟级声学数据。':
   n.validMs<(nap?4:10)*MIN?`至少需要 ${nap?4:10} 分钟有效录音，才会尝试对照动作声。`:'';
 const slots=[],steps=Math.ceil((n.end-n.start)/width);
 if(!Number.isFinite(steps)||steps<=0||steps>1500)return {reason:'没有可分析的记录。',slots:[],movement:0};
 for(let i=0;i<steps;i++){
   const start=n.start+i*width;
   slots.push({start,end:Math.min(n.end,start+width),moves:0,moveMs:0,breath:0,levelMs:0,noise:0,snore:0,
     weak:0,gap:0,key:'unknown',why:''});
 }
 const each=(e,fn)=>{
   const hi=Math.min(n.end,e.end);
   for(let i=Math.max(0,Math.floor((e.start-n.start)/width));i<slots.length&&slots[i].start<hi;i++){
     const s=slots[i],ms=Math.min(hi,s.end)-Math.max(e.start,s.start);
     if(ms>0)fn(s,ms);
   }
 };
 for(const x of n.gaps||[])each(x,(s,ms)=>s.gap+=ms);
 for(const x of n.levels||[])each(x,(s,ms)=>{
   const scale=ms/Math.max(1,x.end-x.start);
   s.breath+=Math.min(x.breathMs||0,x.validMs||0)*scale;
   s.levelMs+=Math.max(0,x.validMs)*scale;
   if(x.avgDb< -85 || x.avgDb> -4)s.weak+=x.validMs*scale;
 });
 let movement=0;
 for(const e of n.events||[]){
   if(e.source==='wrong'||e.end<=n.start||e.start>=n.end||e.end<=e.start)continue;
   // Only clothing/bedding rustles are potential body movement. A door or a cough is not a turn.
   const personal=e.source==='self'||(!n.shared&&!e.source);
   const moving=personal&&e.type==='rustle'&&(e.source==='self'||e.score>=.32);
   if(moving)movement++;
   each(e,(s,ms)=>{
     if(moving){s.moves++;s.moveMs+=ms}
     else if(personal&&e.type==='snore')s.snore+=ms;
     else if(e.type==='noise'||!personal)s.noise+=ms;
   });
 }
 const wake=wakeAt(n);
 for(const s of slots){
   const length=s.end-s.start;
   const covered=Math.max(0,Math.min(length-s.gap,s.levelMs));
   s.evidence=s.breath+s.snore;
   if(wake!==null&&wake>=s.start&&wake<s.end){s.key='wake';s.why=`你记得约 ${n.awake} 醒过，只标记所在时段。`;continue}
   if(reason){s.why=reason;continue}
   if(covered<length*.85||s.weak>length*.25||s.gap>15000){
     s.key='gap';s.why='录音缺失或输入信号异常，无法比较动静。';continue
   }
   if(length<width*.7){s.why='末段时间太短，保留声音记录。';continue}
   if(s.noise>=length*.2){s.why='其他声音持续较久，可能掩盖动作声。';continue}
   if(s.moves>=3||s.moveMs>=12000){
     s.key='active';s.why=`发现 ${s.moves} 段疑似动作声，可能在翻动，也可能醒着。`;continue
   }
   if(s.moves>0){
     s.key='light';s.why=`有 ${s.moves} 段疑似被褥或身体摩擦声，也可能是清醒时的动静。`;continue
   }
   s.still=true;
   s.why='没有明显动作声，仅凭安静无法判断深浅。';
 }
 // Look for a transition from movement to stillness, never extrapolate back to
 // the start of the record or carry context across a gap, wake or noisy period.
 const minRun=nap?2:3;
 if(!reason&&movement){
   for(let i=0;i<slots.length;i++){
     if(!slots[i].still)continue;
     let end=i+1;
     while(end<slots.length&&slots[end].still)end++;
     if(!['light','active'].includes(slots[i-1]?.key)){i=end-1;continue}
     for(let j=i;j<end;j++){
       const lo=Math.max(i,j-minRun+1),hi=Math.min(end,j+minRun);
       const nearby=slots.slice(lo,hi);
       if(nearby.length<minRun || nearby.filter(b=>b.evidence>=1800).length<2)continue;
       // Do not extend a tentative estimate through a long soundless section.
       if(!slots[j].evidence&&!(slots[j-1]?.still&&slots[j-1].evidence&&slots[j+1]?.still&&slots[j+1].evidence))continue;
       slots[j].key='deep';
       slots[j].why='一段时间内动作声减少，多个时段有呼吸或鼾声线索。安静清醒时也可能如此。';
     }
     i=end-1;
   }
 }
 return {reason,slots,movement,width};
}
if(typeof module!=='undefined'&&module.exports){module.exports={analyze};return}
const style=document.createElement('style');
style.textContent=`
.sleep-cues .sc-tag{font-size:11px;background:#edf2f6;color:#4f647a;border-radius:8px;padding:3px 7px}
.sleep-cues .sc-legend{display:flex;flex-wrap:wrap;gap:5px 12px;font-size:11px;color:var(--muted);margin:9px 0}
.sc-legend span{display:inline-flex;gap:4px;align-items:center}
.sc-track{display:flex;width:100%;height:44px;align-items:center;margin-top:4px;position:relative;overflow:hidden}
.sc-track i{display:block;height:28px;min-width:0;flex-basis:0;pointer-events:none}
.sc-track i:first-child{border-radius:6px 0 0 6px}
.sc-track i:last-child{border-radius:0 6px 6px 0}
.sc-track i:only-child{border-radius:6px}
.sc-track .sc-pointer{pointer-events:none;position:absolute;top:2px;bottom:2px;border-radius:5px;border:2px solid #1b3444;min-width:5px;box-shadow:0 0 0 1px white}
.sc-ticks{display:flex;justify-content:space-between;color:var(--muted);font-size:11px;margin-top:-4px}
.sc-slice{background:#f0f6f6;border-radius:12px;padding:10px;margin:11px 0}
.sc-slice .top{gap:3px}
.sc-button{padding:9px 4px;max-width:100%;display:flex;gap:8px;align-items:center;justify-content:space-between;width:100%;text-align:left;border-bottom:1px solid var(--line)}
.sc-slice .sc-arr{display:grid;place-items:center;width:34px;height:39px;background:white;color:var(--sea);border-radius:10px;flex-shrink:0}
.sc-slice .sc-arr:disabled{opacity:.35}
.sc-slice b{font-size:13px;color:#28525a;display:block;text-align:center}
.sc-slice p{font-size:12px;color:#466170;margin-top:6px;line-height:1.65}
.sc-slice .sc-at{font-size:12px;color:var(--muted);text-align:center}
.sc-button .spot{flex:none}
.sc-warning{color:#5c6b7c;font-size:12px;line-height:1.65}
.sc-summary{color:#435f70;font-size:13px;line-height:1.7;margin:9px 0 2px}
.sc-rows{display:flex;flex-direction:column;gap:4px}
.sc-modes{display:flex;align-items:center;gap:8px;justify-content:space-between;margin-top:4px}
`;
document.head.appendChild(style);
let session=null;
const dot=key=>`<i class="spot" style="--c:${key==='gap'?'#afbdcc':colors[key]}"></i>`;
function highlights(){
 const {slots,selected}=session,s=slots[selected];
 return `<div class="sc-slice" aria-live="polite">
  <div class="top"><button class="sc-arr" data-cue="prev" aria-label="上一时段" ${!selected?'disabled':''}><span style="transform:rotate(180deg)">${icon('right',16)}</span></button>
  <div><b>${names[s.key]}</b><div class="sc-at">${clock(s.start)} – ${clock(s.end)}</div></div>
  <button class="sc-arr" data-cue="next" aria-label="下一时段" ${selected===slots.length-1?'disabled':''}>${icon('right',16)}</button></div>
  <p>${escapeHtml(s.why)}</p></div>`;
}
function display(){
 const {slots,selected,n}=session;
 const span=n.end-n.start,pct=x=>100*x/span;
 const legend=Object.keys(names).filter(k=>slots.some(s=>s.key===k));
 const sel=slots[selected];
 const mid=clock(n.start+span*.5);
 return `<div class="sc-legend">${legend.map(k=>`<span>${dot(k)}${names[k]}</span>`).join('')}</div>
 <button class="sc-track" data-cue="pick" aria-label="选择动作声时段">
 ${slots.map(s=>`<i style="flex-grow:${s.end-s.start};background:${s.key==='gap'?'repeating-linear-gradient(130deg,#dae2e8 0 3px,#f7fafc 3px 6px)':colors[s.key]}"></i>`).join('')}
 <span class="sc-pointer" style="left:min(${pct(sel.start-n.start)}%,calc(100% - 5px));width:${pct(sel.end-sel.start)}%"></span></button>
 <div class="sc-ticks"><span>${clock(n.start)}</span><span>${mid}</span><span>${clock(n.end)}</span></div>
 ${highlights()}`;
}
window.sleepPanel=function(n){
 const data=analyze(n);
 const title=`<div class="top"><h3>睡眠深浅线索</h3><span class="sc-tag">声音推测 · 实验性</span></div>`;
 const more=`<button class="textlink" data-cue="method">推测依据 ${icon('info',14)}</button>`;
 session={...data,n,selected:0};
 if(data.reason)return `<section class="box sleep-cues">${title}<p class="sc-summary">${data.reason}</p>${more}</section>`;
 const {slots,movement}=data;
 const pick=slots.findIndex(s=>s.key==='deep'||s.key==='active'||s.key==='light'||s.key==='wake');
 session.selected=Math.max(0,pick);
 const nothing=pick<0&&!slots.some(s=>s.key==='gap');
 const intro=nothing?(movement?'动作声所在时段过短或有其他声音干扰，暂无法判断深浅。':'未发现明确的动作声，暂无法区分熟睡和浅睡。'):`有 ${movement} 段疑似动作声，每 ${data.width/MIN} 分钟对照一次。`;
 return `<section class="box sleep-cues">${title}<p class="sc-summary">${intro}</p>
 ${nothing?'':`<div id="sc-data">${display()}</div>`}
 <div class="sc-warning">手机无法确认是否睡着，也无法测定医学睡眠阶段。</div>
 <div class="sc-modes">${more}${nothing?'':'<button class="textlink" data-cue="all">全部时段 '+icon('right',15)+'</button>'}</div></section>`;
};
function jump(index){
 session.selected=Math.max(0,Math.min(session.slots.length-1,index));
 const root=document.getElementById('sc-data');
 if(root)root.innerHTML=display();
}
function listAll(){
 const runs=[];
 for(const [i,s] of session.slots.entries()){
   const r=runs[runs.length-1];
   if(r&&r.key===s.key){r.end=s.end;r.moves+=s.moves}
   else runs.push({...s,index:i});
 }
 show('动作声与时段',`<p>已合并相邻的相同提示。点一行可查看该段开头的声音依据。</p>
 <div class="sc-rows">${runs.map(r=>`<button class="sc-button" data-cue="jump" data-index="${r.index}">
 ${dot(r.key)}<div class="grow"><b>${names[r.key]}</b><div class="hint">${clock(r.start)} – ${clock(r.end)}</div></div>
 <span class="hint">${r.moves} 段动作声</span>${icon('right',16)}</button>`).join('')}</div>`);
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-cue]');
 if(!b||!session)return;
 const {n,selected,slots,width}=session;
 switch(b.dataset.cue){
 case 'method':
   show('声音能说明什么？',`<p>麦克风听到的是房间里的声音。衣物、被褥摩擦只能作为翻动线索，无法确认动作来源。门响、咳嗽和疑似磨牙都不算翻身。</p>
    <h3>浅睡倾向和频繁动静</h3><p>单个时段有少量摩擦声，会提示浅睡倾向，也可能是清醒。动作声达到 3 段或持续共 12 秒时，只提示动静频繁。</p>
    <h3>熟睡倾向</h3><p>从有动作声转为连续多个时段少动，附近至少两个时段反复有呼吸或鼾声线索时才提示。安静本身不代表熟睡。</p>
    <h3>哪些情况不推测？</h3><p>夜间记录不足 10 分钟、午休不足 4 分钟、同住模式或模型不可用时，不推测个人睡眠深浅。遇到收音中断、信号太弱或其他声音遮盖时，单独标明。</p>
    <p>这套经验规则尚未通过多导睡眠监测验证，不能确定深睡、浅睡、快速眼动期或觉醒。可在声音明细中标记误识别或其他人发出的声音，结果会随之更新。</p>
    <button class="primary" data-shell="close">知道了</button>`);
   break;
 case 'next':jump(selected+1);break;
 case 'prev':jump(selected-1);break;
 case 'pick':{
   const rect=b.getBoundingClientRect();
   jump(ev.detail?Math.floor((ev.clientX-rect.left)/rect.width*(n.end-n.start)/width):(selected+1)%slots.length);
   break;
 }
 case 'all':listAll();break;
 case 'jump':closeModal();jump(Number(b.dataset.index));break;
 }
});
})();

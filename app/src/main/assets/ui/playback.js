(function clipPlayer(){
'use strict';
const css=document.createElement('style');
css.textContent=`
.cp-player{background:#173a50;color:#ecf5f9;display:flex;align-items:center;gap:12px;padding:10px 16px;flex:none;box-shadow:0 -6px 20px #122b4220}
.cp-player .cp-title{display:block;font-size:13px;font-weight:600;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cp-player .cp-time{color:#cddeeb;font-size:12px;font-variant-numeric:tabular-nums}
.cp-player .cp-line{display:block;background:#456276;border-radius:5px;height:4px;margin-top:8px;overflow:hidden}
.cp-player .cp-fill{display:block;height:100%;background:#9aead1;transform-origin:left center;transform:scaleX(0)}
.cp-stop{width:42px;height:42px;display:grid;place-items:center;border-radius:50%;background:#abecd9;color:#113447;flex:none}
.cp-stop:before{content:"";width:13px;height:13px;background:currentColor;border-radius:3px}
.panel .cp-player{position:sticky;bottom:0;margin:12px 0 -14px;z-index:2;border-radius:15px}
[data-r=play][aria-pressed=true]{box-shadow:0 0 0 2px #138579}
`;
document.head.appendChild(css);
const bar=document.createElement('div');
bar.className='cp-player';
bar.innerHTML=`<div class="grow"><span class="cp-title"></span><span class="cp-line"><i class="cp-fill"></i></span></div><span class="cp-time"></span><button class="cp-stop" aria-label="停止回听"></button>`;
bar.querySelector('button').addEventListener('click',()=>stopClip());
let raf;
function clear(){
 cancelAnimationFrame(raf);
 bar.remove();
 document.querySelectorAll('[data-r=play][aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'));
}
window.onClipState=function(id,eventId,ms){
 clear();
 if(!(ms>0)||!id||document.hidden)return;
 const n=currentNight();
 if(n?.id!==id)return;
 const e=n.events.find(v=>v.id===eventId);
 if(!e)return;
 const title=bar.querySelector('.cp-title'),time=bar.querySelector('.cp-time'),fill=bar.querySelector('.cp-fill');
 title.textContent=clock(e.start)+' · '+e.label;
 document.querySelectorAll('[data-r=play]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.eid===eventId)));
 if(veil.hidden)phone.insertBefore(bar,document.getElementById('nav'));
 else panel.appendChild(bar);
 const start=performance.now();
 function tick(now){
   const diff=Math.max(0,now-start);
   if(diff>=ms+400){clear();return}
   fill.style.transform=`scaleX(${Math.min(1,diff/ms)})`;
   time.textContent=(Math.max(0,ms-diff)/1000).toFixed(1)+' 秒';
   raf=requestAnimationFrame(tick);
 }
 tick(start);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
})();

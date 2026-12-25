const $=q=>document.querySelector(q);
const paths={
 moon:'<path d="M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z"/><path d="M17 2v6M14 5h6"/>',
 sun:'<path d="M2 18h20M5 21h14M6 15a6 6 0 0 1 12 0M12 3v3M3 7l2 2m14 0 2-2M1 14h2m18 0h2"/>',
 trend:'<path d="M3 19V5m0 14h18M7 14l4-5 3 2 6-7"/><path d="M16 4h4v4"/>',
 ai:'<path d="M10 3c.8 5.8 2 8.2 8 9-6 .8-7.2 3.2-8 9-.8-5.8-2-8.2-8-9 6-.8 7.2-3.2 8-9Z"/><path d="M19 2v6m-3-3h6m-3 11v4m-2-2h4"/>',
 right:'<path d="m9 6 6 6-6 6"/>',next:'<path d="M4 12h16m-6-6 6 6-6 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 people:'<circle cx="9" cy="8" r="3.3"/><path d="M2 20a7 7 0 0 1 14 0m0-15a3.3 3.3 0 0 1 0 6m2 3q4 1 4 6"/>',
 mic:'<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v4m-3 0h6"/>',
 wave:'<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
 smile:'<circle cx="12" cy="12" r="9"/><path d="M9 10h.01m6 0h.01M8 14q4 5 8 0"/>',
 ok:'<path d="m4 13 5 5L20 6"/>',pause:'<path d="M8 5v14m8-14v14" stroke-width="3.5"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
 shield:'<path d="M12 2 3.8 5v6Q4 18 12 22q8-4 8.2-11V5Z"/><path d="m8 12 3 3 5-6"/>',
 pen:'<path d="m16 4 4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15Z"/>'
};
const icon=(n,s=20)=>'<svg class="ico" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[n]+'</svg>';
const logo='<svg width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M18 3a17 17 0 1 0 18 21A16.7 16.7 0 0 1 18 3" fill="#a1e6d6"/><path d="M23 9v5m5-9v13m5-9v5" stroke="#ffe3b7" stroke-width="2.8" stroke-linecap="round"/></svg>';


function range(n,fn){return Array.from({length:n},(_,i)=>fn(i)).join('')}
function scene(night=false){
 const sky=night?['#09192f','#1b3c60','#49778f']:['#17365c','#4b7599','#f3ba98'];
 return `<svg class="scene" viewBox="0 0 400 225" preserveAspectRatio="none" aria-hidden="true">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".52" stop-color="${sky[1]}"/><stop offset=".92" stop-color="${sky[2]}"/></linearGradient>
 <radialGradient id="haze"><stop stop-color="${night?'#97ccee':'#ffc495'}" stop-opacity=".7"/><stop offset="1" stop-color="${night?'#97ccee':'#ffc495'}" stop-opacity="0"/></radialGradient>
 <linearGradient id="left"><stop stop-color="#0a1d39" stop-opacity=".87"/><stop offset=".72" stop-color="#0a1d39" stop-opacity="0"/></linearGradient>
 </defs>
 <rect width="400" height="225" fill="url(#sky)"/>
 ${range(46,i=>`<circle cx="${(i*137.16+23)%400}" cy="${4+(i*21.7+7)%125}" r="${(i%3+1)*.32}" fill="white" opacity="${.25+i%4*.13}"/>`)}
 <g transform="translate(312 ${night?91:126}) scale(1 ${night?.75:1.06})">
 <circle r="${night?76:114}" fill="url(#haze)"/>
 ${night?'<path d="M9-23a25 25 0 1 0 15 33A23 23 0 0 1 9-23" fill="#f9edcc"/>':'<circle r="22" fill="#ffe6bd"/>'}
 </g>
 <g fill="none" stroke="#fff1dc" opacity=".32" stroke-linecap="round"><path d="M232 123h53m-26 5h28m55-22h42m-25-3h16M186 140h60m64-4h55"/></g>
 <path d="M0 90 57 120 92 103 172 151 216 128 239 142 264 132 291 145 326 141 362 119 400 130V225H0Z" fill="#657990"/>
 <path d="M0 116 43 94 93 126 126 112 179 140 201 136 237 148 275 158 338 164 370 137 400 125V225H0Z" fill="#3d607d"/>
 <path d="M0 116Q52 135 86 132T186 143L227 164H400V225H0Z" fill="#294966"/>
 <path d="M98 164H400V225H57Z" fill="${night?'#284766':'#879aa4'}"/>
 <path d="M95 164H400" stroke="#fff1c0" stroke-opacity=".5"/>
 ${range(19,i=>`<path d="M${292+Math.sin(i*71)*14} ${165+i*1.7}h${19+(13*i)%41}" stroke="#ffdfba" opacity="${night?.14:.42}"/>`)}
 <path d="M0 120Q54 106 87 138T239 173L207 177H72L0 209ZM400 125Q367 127 338 155L291 166 400 172Z" fill="#183553"/>
 <g fill="#102b46">${range(32,i=>`<path transform="translate(${330+i*2.5} ${157-i*.79}) scale(${.3+.012*(i*7%23)} ${.35+.03*(i*7%20)})" d="M0-28 5-14H3L8-5H5L10 3H-10L-5-5H-8L-3-14H-5Z"/>`)}</g>
 <path d="M400 132Q377 144 338 151L297 167 400 178ZM0 162Q100 195 211 183L400 174V225H0Z" fill="#102b46"/>
 <rect width="400" height="225" fill="url(#left)"/>
 </svg>`
}

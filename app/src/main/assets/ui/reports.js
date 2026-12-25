(function applicationReports() {
    'use strict';

    const MINUTE = 60000;
    const HOUR = 60 * MINUTE;
    const categories = ['疑似鼾声', '环境音', '摩擦声', '其他'];
    const colors = ['#8872c5', '#208a81', '#e39b48', '#819bb2'];
    const ratings = ['还困', '一般', '有精神'];
    const sourceNames = new Map([
        ['', '未标记'], ['self', '来自我'], ['other', '来自同住者'], ['unknown', '来源不清'], ['wrong', '识别有误']
    ]);
    const pageLength = 20;
    let chartNightId, selectedSlot, weekDate, editId, draftFeeling;
    let metric = 0;

    const styles = document.createElement('style');
    styles.textContent = `
        .r-empty{padding:22px 19px}.r-empty .softicon{width:46px;height:46px;margin-bottom:14px}
        .r-empty .steps p{margin:0}.r-empty .steps{margin-top:14px}
        .r-head .date{color:var(--muted)}
        .r-head .textlink{min-height:40px}
        .r-subdir{display:flex;align-items:center;justify-content:space-between;gap:6px}
        .r-subdir .textlink{min-height:36px;padding-inline:4px;white-space:nowrap}
        .r-small{font-size:12px;color:var(--muted);line-height:1.7}
        .r-data strong{display:inline-block;white-space:nowrap;font-size:clamp(19px,5.6vw,24px)}
        .r-data div{min-width:0;padding-inline:2px;overflow-wrap:anywhere}
        .r-data strong.r-fine{font-size:18px}
        .r-chart .timebox{margin:10px 0 6px}
        .r-chart .track .trackname{font-size:11px}
        .r-chart .rail{overflow:hidden}
        .r-chart .mark,.r-chart .gaps{min-width:2px}
        .r-chart .detail{min-height:68px}
        .r-chart .detail .textlink{flex:none}
        .r-chart .timegrid span{font-size:10.5px;letter-spacing:-.25px}
        .r-chart .timegrid button{overflow:hidden}
        .r-foot{display:flex;gap:16px;align-items:center;justify-content:center}
        .r-foot button{min-height:42px}
        .r-row{padding:10px 0;display:flex;gap:10px;align-items:center;text-align:left;border-bottom:1px solid var(--line);width:100%;font-size:14px}
        .r-row:last-child{border-bottom:0}
        .r-row .textlink{min-height:42px;padding:0 3px}
        .r-row .grow{overflow-wrap:anywhere}
        .r-row b{font-size:14px;font-weight:600}
        .r-row .spot{width:9px;height:9px}
        .r-delete{color:#a23b31!important}
        .r-danger{background:#a23b31!important;color:#fff!important}
        .r-plain{margin-top:14px;display:flex;justify-content:center;align-items:center;gap:10px}
        .r-plain button{min-height:44px;padding:0 8px}
        .r-event{width:100%;text-align:left}
        .r-choice{display:flex;align-items:center;min-height:48px;gap:10px;justify-content:space-between;width:100%;padding:0 10px;border-bottom:1px solid var(--line);font-size:14px}
        .r-choice[aria-pressed=true]{color:var(--sea);background:var(--tint);border-radius:10px;border-color:transparent;font-weight:600}
        .r-choice:last-child{border-bottom:0}
        .r-pager{display:flex;align-items:center;justify-content:space-between}
        .r-pager button{min-height:40px;padding:0 6px}
        .r-pager button:disabled{opacity:.35}
        .r-chip{display:inline-flex;font-size:11px;color:var(--sea);background:var(--tint);padding:2px 7px;border-radius:7px;white-space:nowrap}
        .r-clock{display:flex;align-items:center;gap:9px;margin-top:10px}
        .r-clock select{flex:1;min-width:0}
        .r-clock[hidden]{display:none}
        .r-week .chart button{min-width:0}.r-week .chart b{font-size:11px}
        .r-week .chart i.zero{background:var(--sea);height:2px}
        .r-week .chart i.missing{background:repeating-linear-gradient(135deg,#c3cdd4 0 2px,#e8edef 2px 4px);height:6px}
        .r-week .detail{margin-top:8px}
        .r-week .detail button{white-space:nowrap;min-height:42px}
        .r-blank{padding:16px;border-radius:14px;background:var(--wash);font-size:13px;text-align:center;color:var(--muted)}
        .r-clipbar{display:flex;gap:12px;padding:12px 0;align-items:center}
        .r-clipbar .textlink{min-height:44px}
        .r-clipbar .secondary{flex:1;min-height:44px}

        .r-modes{margin-bottom:12px}
        .r-modes button{display:flex;align-items:center;justify-content:center;gap:6px;min-height:42px}
        .r-mode{display:flex;align-items:center;gap:5px;font-weight:500;color:var(--sea)}
        .r-stickybar{align-items:stretch;gap:0;justify-content:space-between;margin:-4px 0}
        .r-stickybar .textlink{gap:4px;min-height:40px;font-size:12px}
        .r-fold{display:flex;justify-content:center;align-items:center;gap:4px;width:100%;min-height:39px;color:var(--sea);font-size:13px;font-weight:600}
        .r-fold .ico{transform:rotate(90deg)}
        .r-fold[aria-expanded=true] .ico{transform:rotate(-90deg)}
        .r-pin h3,.r-room h3{display:flex;align-items:center;gap:7px}
        .r-pin .r-chip{padding-inline:8px}
        .r-caption{font-size:12px;line-height:1.65;color:var(--muted);margin-top:7px}
        .r-pin[hidden],.r-cut[hidden],.r-detailrow[hidden]{display:none}
        .r-cut{display:flex;align-items:center;gap:11px;margin-top:8px;padding:7px 0;border-bottom:1px solid var(--line)}
        .r-cut .r-event{font-size:13px;font-weight:600;line-height:1.6;overflow-wrap:anywhere}
        .r-cut .r-event .hint{display:block;font-weight:400;font-size:11.5px;line-height:1.65}
        .r-cut .r-event .spot{display:inline-block;vertical-align:middle;margin-right:6px}
        .r-play{border-radius:50%;display:grid;place-items:center;flex:none;width:43px;height:43px;background:var(--tint);color:var(--sea)}
        .r-play svg{margin-left:2px}
        .r-cut .r-play[aria-pressed=true]{background:var(--sea);color:white}
        .r-cut .r-play[aria-pressed=true] svg{margin-left:0}
        .r-soundDelete{display:grid;place-items:center;flex:none;color:#59717d;min-height:40px;min-width:38px}
        .r-reason{color:#8e4f33;font-weight:500}
        .r-fault{padding:8px 10px;background:#fff3e3;color:#774722;border-radius:8px;font-size:12px;margin-top:9px}
        .r-roomStats{display:grid;grid-template-columns:1fr 1.45fr 1fr;gap:5px;margin:12px 0}
        .r-roomStats p,.r-levelLabel{font-size:12px;color:var(--muted)}
        .r-roomStats b{font-size:17px;font-weight:600;line-height:1.65}
        .r-roomStats small{font-size:11px}
        .r-detailrow{display:flex;align-items:center;gap:7px;padding:9px 0;min-height:42px;border-bottom:1px solid var(--line);font-size:13px;line-height:1.6;text-align:left;width:100%}
        .r-detailrow b{font-size:13px;line-height:1.5;font-weight:500;overflow-wrap:anywhere}
        .r-detailrow .hint{font-size:12px}
        .r-detailrow .ico{color:var(--muted)}
        .r-grid{margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:6px;color:var(--ink);background:linear-gradient(120deg,#e4f5ef,#ecf5f7);padding:12px 13px;border-radius:12px}
        .r-grid strong{font-size:19px;color:#16554c;line-height:1.5;font-weight:600}
        .r-grid small{font-weight:500;font-size:11px;color:#446869}
        .r-levelLabel{font-size:11px}
        .r-meter{position:relative;width:100%;grid-column:1/-1;height:52px;display:flex;align-items:flex-end;gap:2px;background:repeating-linear-gradient(#1c636418 0 1px,transparent 1px 50%)}
        .r-meter i{display:block;flex:1;position:relative;background:#99cbc5;border-radius:3px 3px 1px 1px}
        .r-meter i::after{content:"";border-radius:3px 3px 1px 1px;background:#237e72;position:absolute;bottom:0;width:100%;height:var(--mean)}
        .r-meter i.r-miss{height:100%;background:repeating-linear-gradient(135deg,#99acb040 0 2px,transparent 2px 5px);border-radius:1px}
        .r-meter i.r-miss::after{display:none}
        .r-grid .top{grid-column:1/-1;gap:2px;font-size:10.5px;color:#405f6a}
        .r-swatch{display:inline-block;width:6px;height:8px;margin-right:3px;vertical-align:baseline;border-radius:2px;background:#237e72}
        .r-swatch.lighter{margin-left:9px;background:#99cbc5}
        .r-snap{scroll-margin-top:10px}
        .r-short{letter-spacing:-.3px}
        .r-room .r-foot .textlink{min-height:37px}
        @media(max-width:359px){
           .r-pin .r-cut{gap:7px}.r-roomStats b{font-size:16px}
           .r-clipbar .secondary{font-size:13px}.r-grid{padding-inline:10px}
           .r-subdir.r-stickybar .textlink{font-size:11.5px}
           .r-modes button{font-size:12px}
        }
        @media(max-width:359px){
           .r-week .chart{gap:2px}.r-week .chart b{font-size:10px}
           .r-chart .timegrid span{font-size:10px}
           .r-chart .track .trackname{gap:4px}
           .r-chart .detail p{font-size:12px}
           .r-data strong.r-fine{font-size:15px}
           .r-data strong small{margin-inline:1px}
           .r-row .textlink{font-size:12px}
           .r-subdir{gap:3px}
        }`;
    document.head.appendChild(styles);

    function category(e) {
        return e.type === 'snore' ? 0 : e.type === 'noise' ? 1 : e.type === 'grind' ? 2 : 3;
    }

    const labelFor = e => e.label || categories[category(e)];

    const pad = num => String(num).padStart(2, '0');
    const time = (ms, seconds) => clock(ms) + (seconds ? ':' + pad(new Date(ms).getSeconds()) : '');
    const dayKey = ms => new Date(ms).toDateString();

    function timeRange(start, end, seconds = end - start < MINUTE) {
        return time(start, seconds) + ' – ' + (dayKey(start) !== dayKey(end) ? '次日 ' : '') + time(end, seconds);
    }

    function compactValue(ms) {
        const seconds = Math.floor(Math.max(0, ms) / 1000);
        const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60;
        const s = seconds % 60;
        const unit = text => `<small>${text}</small>`;
        if (ms > 0 && seconds === 0) return `&lt;1${unit('秒')}`;
        if (h) return `${h}${unit('时')}${m ? m + unit('分') : ''}`;
        if (m) return `${m}${unit('分')}${s ? s + unit('秒') : ''}`;
        return `${s}${unit('秒')}`;
    }

    function emptyPage(isTrend) {
        const title = isTrend ? '回看七天的变化' : '第一份声音报告';
        return `<header class="hero">${scene()}${heading(isTrend ? '七天趋势' : '声音报告')}
                <h2>${title}</h2><p>从一次午休或夜间记录开始。</p></header>
            <div class="feed lift">
            <section class="box long r-empty">
                <span class="softicon">${icon(isTrend ? 'trend' : 'wave',24)}</span>
                <h3>${isTrend ? '还没有可对照的记录' : '还没有声音记录'}</h3>
                <p>${isTrend ? '每次记录结束后，这里会分别显示午休和夜间的环境音与鼾声变化。' : '睡前把手机放在床头，保持麦克风无遮挡。轻点开始，结束后就能查看分时声音图。'}</p>
                <button class="primary" data-page="bed">${icon('moon',19)}去睡前准备</button>
            </section>
            <section class="box long"><div class="key">${icon('info',16)}${isTrend ? '如何比较' : '报告里有什么'}</div>
                ${isTrend ? '<p>保持手机位置和同住设置一致。积累多个可比夜晚后，再看看声音变化和晨起感受是否相符。</p>' :
                    ['按时段看鼾声、环境音和可能与磨牙有关的摩擦声。','回听保留的关键录音，查看环境音和动静。','结合声音和感受，选一项想尝试的改变。'].map((item,i) => `<div class="steps"><i>${i+1}</i><p>${item}</p></div>`).join('')}
            </section>
            <div class="barfoot">手机听到的是房间里的声音，无法单独判断睡眠阶段。</div></div>`;
    }

    // Overlapping events of the same type contribute only once to duration.
    function unionMs(intervals, start, end) {
        const sorted = intervals.slice().sort((a,b) => a.start - b.start);
        let last = start, ms = 0;
        for (const event of sorted) {
            const hi = Math.min(end, event.end);
            ms += Math.max(0, hi - Math.max(last, event.start));
            last = Math.max(last, hi);
        }
        return ms;
    }

    function total(n) {
        const valid = Math.max(0, Math.min(n.end - n.start, n.validMs));
        const accepted = n.events.filter(e => e.source !== 'wrong');
        const snore = Math.min(valid, unionMs(accepted.filter(e => e.type === 'snore'), n.start, n.end));
        const grind = accepted.filter(e => e.type === 'grind').length;
        const noise = accepted.filter(e => e.type === 'noise').length;
        const clips = n.events.filter(e => e.clip).length;
        return {valid, snore, grind, noise, clips};
    }

    function slotTable(n) {
        const span = Math.max(1, n.end - n.start);
        const step = [10000, MINUTE, 5*MINUTE, 10*MINUTE, 30*MINUTE].find(s => span <= 6*s) || HOUR;
        const slots = [];
        for (let a = n.start; a < n.end; a += step) {
            slots.push({start:a, end:Math.min(n.end, a+step), gaps:[], events:[], step});
        }
        if (!slots.length) slots.push({start:n.start, end:n.start + 1, gaps:[], events:[], step});
        function assign(list, key) {
            for (const item of list) {
                let i = Math.max(0, Math.floor((item.start - n.start) / step));
                while (i < slots.length && item.end > slots[i].start) {
                    if (item.start < slots[i].end) slots[i][key].push(item);
                    i++;
                }
            }
        }
        assign(n.events, 'events');
        assign(n.gaps, 'gaps');
        return slots;
    }

    function describeSlot(n, slot) {
        const events = slot.events.filter(e => e.source !== 'wrong');
        const gapMs = unionMs(slot.gaps, slot.start, slot.end);
        if (!n.validMs || gapMs >= slot.end - slot.start) return '这一段没有可用记录';
        const words = [];
        if (gapMs) words.push('中断 ' + duration(gapMs));
        const snores = events.filter(e => e.type === 'snore');
        if (snores.length) words.push('鼾声 ' + duration(unionMs(snores, slot.start, slot.end)));
        for (const i of [1,2,3]) {
            const count = events.filter(e => category(e) === i && e.start >= slot.start).length;
            if (count) words.push(categories[i] + ' ' + count + (i === 1 ? ' 次' : ' 段'));
        }
        if (!events.length) words.push('未识别到明显声音事件');
        else if (!snores.length && events.some(e => e.start < slot.start)) words.push('上段声音延续');
        return words.join('，');
    }

    // Merge touching marks at the visual resolution of the chart. The event list stays exact.
    function marks(items, slots, gap = false) {
        const ranges = [];
        for (let i = 0; i < slots.length; i++) {
            const slot = slots[i], span = Math.max(1, slot.end-slot.start);
            for (const e of items(slot)) {
                const start = Math.max(0, e.start-slot.start) / span;
                const end = Math.min(1, (e.end-slot.start)/span);
                if (end > start) ranges.push([(i+start)*100/slots.length, (i+end)*100/slots.length]);
            }
        }
        ranges.sort((a,b) => a[0]-b[0]);
        const combined = [];
        for (const [left, right] of ranges) {
            const prev = combined[combined.length-1];
            if (prev && prev[1] + .18 >= left) prev[1] = Math.max(prev[1],right);
            else combined.push([left,right]);
        }
        return combined.map(([left,right]) =>
            `<i class="${gap ? 'gaps' : 'mark'}" style="left:min(${left.toFixed(3)}%,calc(100% - 2px));width:${(right-left).toFixed(3)}%"></i>`
        ).join('');
    }

    function timeline(n, slots) {
        const limit = Math.min(8, Math.max(4, Math.floor((Math.min(window.innerWidth,480)-106) / 33)));
        const maxVisible = Math.ceil(slots.length / Math.ceil(slots.length/limit));
        const page = Math.floor(selectedSlot/maxVisible) * maxVisible;
        const shown = slots.slice(page,page+maxVisible);
        const current = slots[selectedSlot];
        const gaps = marks(s => s.gaps, shown, true);
        const seconds = current.step < MINUTE;
        const unit = seconds ? '10 秒' : current.step === HOUR ? '1 小时' : `${current.step/MINUTE} 分钟`;
        const paging = slots.length > maxVisible ?
            `<div class="r-pager"><button class="textlink" data-rslot="${page-1}" ${page === 0?'disabled':''}>‹ 前一页</button>
              <span class="hint">第 ${1+Math.floor(page/maxVisible)} / ${Math.ceil(slots.length/maxVisible)} 页</span>
              <button class="textlink" data-rslot="${page+maxVisible}" ${page+maxVisible>=slots.length?'disabled':''}>后一页 ›</button></div>` : '';
        const tracks = categories.map((label,i) =>
            `<div class="track" style="--c:${colors[i]}"><span class="trackname">${label}</span>
             <div class="rail">${marks(s => s.events.filter(e => e.source!=='wrong' && category(e)===i), shown)}${gaps}</div></div>`).join('');
        const ticks = shown.map((s,i) => {
            const label = seconds ? time(s.start,true).slice(3) : clock(s.start);
            return `<button data-rslot="${page+i}" aria-label="${timeRange(s.start,s.end,seconds)}" aria-pressed="${selectedSlot===page+i}"><span>${label}</span></button>`;
        }).join('');
        return `<div class="timebox">${tracks}<div class="ticks"></div><div class="timegrid">${ticks}</div></div>
            ${paging}
            <button class="detail" data-r="details"><div aria-live="polite">
              <b>${timeRange(current.start,current.end,seconds || current.end-current.start<MINUTE)}</b>
              <p>${describeSlot(n,current)}</p></div><span class="textlink">明细${icon('right',15)}</span>
            </button>
            <div class="faint top"><span>${n.gaps.length?'<i class="stripe"></i>未采集':'点选时段看明细'}</span>
            <span>${slots.length>1 ? `每列最多 ${unit}` : '本次全程'}${seconds?' · 分秒':''}</span></div>`;
    }

    function wakeSlot(n, slots) {
        const awake = n.awake || '';
        const index = slots.findIndex(s => timeInRange(awake,s.start,s.end) !== null);
        if (index >= 0) return index;
        let leader = 0, best = -1;
        slots.forEach((s,i) => {
            const count = s.events.filter(e => e.source !== 'wrong').length;
            if (count > best) { leader = i; best = count; }
        });
        return leader;
    }

    const isNap = n => n?.mode === 'nap';
    const modeName = n => isNap(n) ? '午休' : '夜间';
    const minValid = nap => nap ? 4*MINUTE : 2*HOUR;
    const threshold = nap => nap ? '4 分钟' : '2 小时';
    const adequate = n => n.validMs >= minValid(isNap(n)) && n.validMs >= .8*(n.end - n.start);
    const hasTimes = e => Number.isFinite(e.clipStart) && Number.isFinite(e.clipEnd) && e.clipEnd > e.clipStart;
    const numericDb = db => Number.isFinite(db) && db >= -150 && db <= 0;
    const dbText = db => numericDb(db) ? String(Math.round(db)).replace('-','−') : '—';
    const peakText = e => numericDb(e.peakDb) ? ` · 事件峰值 ${dbText(e.peakDb)} dBFS` : '';
    const exactDuration = ms => ms >= 60000 ? duration(ms) : ms>0 && ms<100 ? '不足 0.1 秒' : `${(Math.max(0,ms)/1000).toFixed(1).replace(/\.0$/,'')} 秒`;

    function foldButton(which, count, limit) {
        if (count <= limit) return '';
        return `<button class="r-fold" data-r="fold" data-list="${which}" aria-expanded="false">
            <span>展开其余 ${count-limit} 项</span>${icon('right',14)}</button>`;
    }

    function clipNote(n) {
        if (n.shared) return '同住模式只统计房间声音，不保存录音。';
        if (n.clipError) return '部分录音保存失败。请检查本机存储空间。';
        if (!n.save) return n.ml === false ? '识别模型不可用时不保存片段。' : '本次未开启录音留存，只有声音统计。';
        if (n.events.some(e => e.clip)) {
            return n.events.some(e => e.clip && !hasTimes(e))
                ? '这是旧版片段，保存 24 小时后过期。'
                : '录音仅在本机加密保存。删除本次记录也会删除这些片段。';
        }
        return '没有可回听的片段。可能未筛选到合适的声音，或录音已清理。';
    }

    function clipsPanel(n) {
        const clips=n.events.filter(e => e.clip).sort((a,b)=>(a.clipStart || a.start)-(b.clipStart || b.start));
        const count=clips.length;
        const markup=clips.map((e,i)=>{
            const label = escapeHtml(labelFor(e));
            const id=escapeHtml(e.id);
            const stamp=time(hasTimes(e)?e.clipStart:e.start,true);
            const clipLength=hasTimes(e)?exactDuration(e.clipEnd-e.clipStart):'旧版片段';
            const extra=e.source==='wrong'?'<span class="r-reason">已标记为误判</span>':
                [e.source && sourceNames.get(e.source),e.clipReason].filter(Boolean).map(escapeHtml).join(' · ');
            return `<div class="r-cut" ${i>=3?'data-rest="highlights" hidden':''}>
                <button class="r-play" data-r="play" data-eid="${id}" aria-label="回听 ${stamp} 的${label}">
                  <svg width="17" height="17" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 2.8Q5 1.6 6.1 2.2L17 9Q18.5 10 17 11L6.1 17.8Q5 18.4 5 17.2Z"/></svg>
                </button>
                <button class="grow r-event" data-r="source" data-eid="${id}" data-mode="clips">
                    <i class="spot" style="--c:${colors[category(e)]}"></i>${label} ${icon('right',12)}
                    <span class="hint">${stamp} · ${clipLength}${peakText(e)}</span>
                    ${extra?`<span class="hint">${extra}</span>`:''}
                </button>
                <button class="r-soundDelete" data-r="deleteclip" data-eid="${id}" aria-label="删除 ${stamp} 的录音">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3m-9 0 1 14c0 1 1 1 2 1h6q2 0 2-1l1-14m-8 4v7m4-7v7"/></svg>
                </button>
            </div>`;
        }).join('');
        return `<section class="box r-pin r-snap" id="r-highlights">
            <div class="top"><h3>${icon('wave',19)}关键录音</h3>
              <span class="r-chip">${count?`${count} 段可回听`:'未留存'}</span></div>
            ${markup}${foldButton('highlights',count,3)}
            <p class="${n.clipError?'r-fault':'r-caption'}">${clipNote(n)}</p>
        </section>`;
    }

    function levelStats(n){
        // Minute values are mean-square levels in dBFS. Sum energy over valid time,
        // not decibel values. Missing windows contribute no energy or time.
        const values=(n.levels||[]).filter(v=>v.validMs>0 && numericDb(v.avgDb)&&numericDb(v.peakDb)&&v.end>v.start);
        if(!values.length)return null;
        const minutes=Math.max(1,Math.ceil((n.end-n.start)/MINUTE));
        const bars=Array.from({length:Math.min(36,minutes)},()=>({ms:0,energy:0,peak:-Infinity}));
        let ms=0, energy=0, peak=-Infinity;
        for(const v of values) {
            const contribution=v.validMs*Math.pow(10,v.avgDb/10);
            ms+=v.validMs;energy+=contribution;peak=Math.max(peak,v.peakDb);
            const index=Math.min(bars.length-1,Math.max(0,Math.floor((v.start-n.start)/MINUTE*bars.length/minutes)));
            const bar=bars[index];
            bar.ms+=v.validMs;bar.energy+=contribution;bar.peak=Math.max(bar.peak,v.peakDb);
        }
        return {avg:10*Math.log10(energy/ms),peak,bars};
    }

    function levelPanel(n) {
        const stats=levelStats(n);
        if(!stats)return `<p class="r-caption">${n.validMs?'本次没有可用的相对音量数据。':'本次无有效输入，音量与环境音无法统计。'}</p>`;
        const {avg,peak,bars}=stats;
        const height=db=>Math.min(100,Math.max(3,100*(96+db)/96));
        const meter=bars.map(b=>{
            if(!b.ms)return '<i class="r-miss"></i>';
            const top=height(b.peak),mean=height(10*Math.log10(b.energy/b.ms));
            return `<i style="height:${top.toFixed(1)}%;--mean:${Math.min(100,100*mean/top).toFixed(1)}%"></i>`;
        }).join('');
        const seconds=n.end-n.start<MINUTE;
        return `<div class="r-grid">
            <div><p class="r-levelLabel">平均输入</p><strong>${dbText(avg)} <small>dBFS</small></strong></div>
            <div><p class="r-levelLabel">峰值输入</p><strong>${dbText(peak)} <small>dBFS</small></strong></div>
            ${bars.length>1?`<div class="r-meter" aria-hidden="true">${meter}</div>
            <div class="top"><span>${time(n.start,seconds)}</span>
            <span><i class="r-swatch"></i>平均<i class="r-swatch lighter"></i>峰值</span>
            <span>${time(n.end,seconds)}</span></div>`:''}
        </div><p class="r-caption">音量包含房间内的所有声音。dBFS 越接近 0，手机收到的信号越强，不能换算成房间声压级。</p>`;
    }

    function roomPanel(n,t) {
        const events=n.events.filter(e => e.type==='noise'&&e.source!=='wrong');
        const groups=new Map();
        for(const e of events) {
            const key=labelFor(e);
            if(!groups.has(key))groups.set(key,[]);
            groups.get(key).push(e);
        }
        const ranked=Array.from(groups, ([label,items])=>({
            label,items,ms:unionMs(items,n.start,n.end)
        })).sort((a,b)=>b.ms-a.ms||b.items.length-a.items.length);
        const rows=ranked.map(({label,items,ms},i)=>`<button class="r-detailrow" data-r="noise"
            data-label="${escapeHtml(label)}" ${i>=3?'data-rest="noises" hidden':''}>
            <span class="grow"><b>${escapeHtml(label)}</b></span>
            <span class="hint">${items.length} 次 · ${exactDuration(ms)}</span>${icon('right',14)}</button>`).join('');
        const length=unionMs(events,n.start,n.end);
        return `<section class="box r-room r-snap" id="r-room">
            <div class="top"><h3>${icon('trend',18)}环境音与音量</h3><button class="textlink" data-r="volume">统计说明 ${icon('info',14)}</button></div>
            ${t.valid?`<div class="r-roomStats">
               <div><p>环境音次数</p><b>${events.length} <small>次</small></b></div>
               <div><p>累计时长</p><b>${compactValue(length)}</b></div>
               <div><p>时间占比</p><b>${rate(100*Math.min(1,length/t.valid))}<small>%</small></b></div>
            </div>
            ${rows || '<p class="r-caption">未识别到明显环境音，房间里仍可能有其他声音。</p>'}${foldButton('noises',ranked.length,3)}`:''}
            ${levelPanel(n)}
        </section>`;
    }

    function explainVolume() {
        show('环境音如何统计？',`<h3>环境音事件</h3>
            <p>按车流、门响、设备声等分类，累计时间按重叠部分只计一次。占比是环境音时长除以有效记录时长。点类别可查看每次发生的时刻和持续时间。标为误判的声音不进入分类统计。</p>
            <h3>麦克风相对音量</h3>
            <p>输入音量包含鼾声、摩擦声等在内的所有声音。平均值按有效时长加权汇总声音能量，峰值取最强的输入。图上深色为平均、浅色为峰值，斜纹表示该段没有音量数据。</p>
            <p>手机摆放位置、麦克风增益都可能影响相对音量。未采集的时段不按静音计算。</p>
            <button class="secondary" data-r="dismiss">知道了</button>`);
    }

    function noiseSheet(n,label,page) {
        const events=n.events.filter(e=>e.type==='noise'&&e.source!=='wrong'&&labelFor(e)===label);
        const ms=unionMs(events,n.start,n.end);
        const controls=pager('noise',page,events.length,`data-label="${escapeHtml(label)}"`);
        const list=events.slice(page*pageLength,(page+1)*pageLength).map(e=>`
          <div class="r-row"><i class="spot" style="--c:${colors[1]}"></i>
            <button class="grow r-event" data-r="source" data-eid="${escapeHtml(e.id)}" data-mode="noise" data-pg="${page}">
              <b>${timeRange(e.start,e.end,true)}</b>
              <div class="r-small">${exactDuration(e.end-e.start)}${peakText(e)}</div>
              <div class="r-small">${sourceNames.get(e.source)||'标记来源'} ›</div>
            </button>
            ${e.clip?`<button class="textlink" data-r="play" data-eid="${escapeHtml(e.id)}">${icon('wave',15)} 回听</button>`:''}
          </div>`).join('');
        show(label,`<p>${events.length} 次 · 累计 ${exactDuration(ms)}</p>${controls}${list}${controls}
             <button class="secondary" data-r="dismiss">完成</button>`);
    }

    function report() {
        const n=currentNight();
        if(!n)return emptyPage(false);
        const nap=isNap(n), t=total(n), slots=slotTable(n);
        if (chartNightId !== n.id || !slots[selectedSlot]) {
            selectedSlot = wakeSlot(n,slots);
            chartNightId = n.id;
        }
        const self=nap?'午休后':'晨起';
        const feeling=ratings[n.feeling]?self+ratings[n.feeling]:'感受未填';
        const wake=n.awake==='none'?'不记得醒过':n.awake?`约 ${escapeHtml(n.awake)} 醒过`:(nap?'醒来':'夜醒')+'时间未填';
        const advice=adviceFor(n);
        const interrupted=n.interrupted?'记录意外结束，以下仅汇总已收到的数据。':'';
        const quality=!t.valid ? '没有采集到有效声音，建议检查麦克风和录音权限。' :
            n.ml===false?'本次仅检测音量，无法识别具体声音。':
            !adequate(n)?`有效记录${t.valid<minValid(nap)?'不足 '+threshold(nap):'覆盖率低于 80%'}，未计入趋势对比。`:'';
        const gapMs=unionMs(n.gaps,n.start,n.end);
        const question=nap?'午休后感觉怎么样？':'早上好，起床后感觉怎样？';
        const emptyFeedback=!n.awake&&!ratings[n.feeling];
        return `<header class="hero">${scene()}${heading(dateText(n.start)+' · 周'+'日一二三四五六'[new Date(n.start).getDay()])}
            <h2>${modeName(n)}声音报告</h2>
            <p class="r-short">${timeRange(n.start,n.end)}${gapMs?'　·　中断 '+duration(gapMs):nap&&n.napMinutes?'　·　计划 '+n.napMinutes+' 分钟':''}</p></header>
            <div class="feed lift">
            <section class="metrics box r-data">
              <div><strong>${compactValue(t.valid)}</strong><p>有效记录</p></div>
              <div><strong class="${t.snore>=MINUTE?'r-fine':''}">${t.valid&&n.ml!==false?compactValue(t.snore):'—'}</strong><p>疑似鼾声</p></div>
              <div><strong>${t.valid?t.noise+'<small>次</small>':'—'}</strong><p>环境音</p></div>
            </section>
            <div class="r-subdir r-stickybar">
              <button class="textlink" data-r="history">${icon('clock',14)}全部记录 ${nights.length}</button>
              <button class="textlink" data-r="jump-clips">${icon('wave',14)}录音 ${t.clips}</button>
              <button class="textlink" data-r="jump-env">环境音量 ${icon('right',14)}</button>
            </div>
            ${quality||interrupted?`<div class="status">${interrupted}${quality}</div>`:''}
            ${sleepPanel(n)}
            ${clipsPanel(n)}
            ${roomPanel(n,t)}
            <section class="box timeline r-chart">
                <div class="top"><h3>分时声音</h3><button class="textlink" data-r="about">如何解读 ${icon('info',14)}</button></div>
                <div id="r-track">${timeline(n,slots)}</div>
                ${t.grind?`<p class="r-caption">疑似磨牙相关的摩擦声共 ${t.grind} 段，可能来自被褥或床架，请核实。</p>`:''}
                <button class="r-fold" data-r="events">全部声音明细 · ${n.events.length} 段 ${icon('wave',16)}</button>
            </section>
            <button class="box row check" data-r="feedback"><span class="softicon">${icon('smile',20)}</span>
            <div class="grow"><b>${emptyFeedback?question:wake+' · '+feeling}</b><p class="hint">${emptyFeedback?'补充':'我的'}${self}感受</p></div>${icon('pen',16)}</button>
            <button class="box insight" data-page="advice"><h3>${icon('ai',18)}AI 睡眠建议<span class="grow"></span>${icon('next',17)}</h3>
              <b>${escapeHtml(advice.title)}</b><p>${escapeHtml(advice.detail)}</p></button>
            <div class="barfoot">${n.shared?'同住模式 · 房间内声音':'声音来源可能不止一人'} · 记录时长不等于睡眠时长</div>
            <div class="r-foot"><button class="textlink r-delete" data-r="delete">删除本次记录</button></div></div>`;
    }

    function about(n) {
        const t = total(n);
        const pct = t.valid&&n.ml!==false ? (100*t.snore / t.valid).toFixed(1) : '';
        show('声音图怎么看？',
            `<h3>按时段查找</h3><p>从开始记录时刻起分列，列下方标注起点。每列中的色条表示声音出现的位置。最后一列可能较短，极短事件会放大显示，准确时长见明细。</p>
             <h3>房间里的声音</h3>
             <p>${t.valid ? `有效记录 ${duration(t.valid)}，环境音 ${t.noise} 次。${pct?`鼾声占 ${pct}%，疑似摩擦声 ${t.grind} 段。`:'本次仅检测音量。'}` : '本次没有可用的声音记录。'}
             斜纹表示采集中断，不当作安静。跨时段事件按开始时间计一次，鼾声时长按实际覆盖计算。</p>
             <p>声音可能来自同住者，短促摩擦可能与磨牙有关，也可能来自床架或织物。标记为“识别有误”的事件会从房间统计中移除，标记为“来自同住者”的事件只计入房间统计，不用于个人建议。安静程度无法单独判断睡眠阶段。</p>
             <button class="secondary" data-r="dismiss">知道了</button>`);
    }

    function pager(key, page, count, extra='') {
        if (count <= pageLength) return '';
        return `<div class="r-pager">
         <button class="textlink" data-r="${key}" ${extra} data-pg="${page-1}" ${!page?'disabled':''}>‹ 上一页</button>
         <span class="hint">${page+1} / ${Math.ceil(count/pageLength)}</span>
         <button class="textlink" data-r="${key}" ${extra} data-pg="${page+1}" ${(page+1)*pageLength>=count?'disabled':''}>下一页 ›</button></div>`;
    }

    function history(page = 0) {
        const n = currentNight();
        const first = page*pageLength;
        show('全部记录', `<div class="r-subdir"><span class="hint">按开始时间倒序 · ${nights.length} 条</span>
            <button class="textlink r-delete" data-r="clear">清空全部</button></div>
            ${pager('history',page,nights.length)}
            ${nights.slice(first,first+pageLength).map((night,i) => `<button class="r-row" data-r="open" data-id="${escapeHtml(night.id)}">
            <div class="grow"><b class="r-mode">${icon(isNap(night)?'sun':'moon',16)}${modeName(night)} · ${new Date(night.start).getFullYear()}年${dateText(night.start)}</b>
                <div class="r-small">${timeRange(night.start,night.end)} · 有效 ${duration(night.validMs)}${night.interrupted ? ' · 意外结束' : ''}</div></div>
            ${n?.id===night.id ? '<span class="r-chip">当前</span>' : ''}${icon('right',16)}</button>`).join('')}
            ${pager('history',page,nights.length)}`);
    }

    function askDelete(n, event, all) {
        stopClip();
        const action = all ? 'deleteAll' : event ? 'deleteClip' : 'deleteNight';
        const title = all ? '删除全部记录？' : event ? '删除这段录音？' : '删除本次记录？';
        const copy = all ? `本机的 ${nights.length} 条记录、声音片段、感受反馈和计划都会删除。` :
            event ? `${time(hasTimes(event)?event.clipStart:event.start,true)} 的片段会从本机删除，声音事件仍会保留。` :
            `${dateText(n.end)} 结束的这次记录（${timeRange(n.start,n.end)}）、声音片段和感受反馈会一并删除。`;
        show(title, `<p>${copy}删除后无法恢复。</p>
            <button class="primary r-danger" data-r="remove" data-mutation="${action}" data-id="${escapeHtml(n.id)}" data-eid="${event?escapeHtml(event.id):''}">确认删除</button>
            <div class="r-foot"><button class="textlink" data-r="dismiss">取消</button></div>`);
    }

    function eventSheet(n, mode = 'details', page = 0) {
        stopClip();
        const slot = slotTable(n)[selectedSlot];
        const scoped = mode === 'details';
        const clipMode = mode === 'clips';
        const items = scoped ? slot.events : clipMode ? n.events.filter(e => e.clip) : n.events;
        const gaps = scoped ? slot.gaps : clipMode ? [] : n.gaps;
        const records = [
            ...items.map(event => ({event, start:event.start})),
            ...gaps.map(gap => ({gap, start:gap.start}))
        ].sort((a,b) => a.start - b.start);
        const title = scoped ? timeRange(slot.start,slot.end,slot.step<MINUTE) : clipMode ? '可回听片段' : '全部声音明细';
        const controls = `<div class="r-subdir"><span class="hint">${items.length} 段声音${gaps.length?' · '+gaps.length+' 处中断':''}</span>
            ${clipMode || scoped ? '<button class="textlink" data-r="events">全部明细 ›</button>' :
             n.events.some(e => e.clip) ? '<button class="textlink" data-r="clips">只看片段 ›</button>' : ''}</div>`;
        const list = records.slice(page * pageLength,(page+1)*pageLength).map(({event,gap}) => {
            if (gap) {
                return `<div class="r-row"><i class="stripe"></i><div class="grow">
                    <b>未采集</b><div class="r-small">${timeRange(gap.start,gap.end,true)}</div></div>
                    <span class="hint">${duration(Math.max(0,gap.end-gap.start))}</span></div>`;
            }
            return `<div class="r-row"><i class="spot" style="--c:${colors[category(event)]}"></i>
                <button class="grow r-event" data-r="source" data-eid="${escapeHtml(event.id)}" data-mode="${mode}" data-pg="${page}">
                    <b>${escapeHtml(labelFor(event))}</b>
                    <div class="r-small">${time(event.start,true)} · ${exactDuration(event.end-event.start)}${peakText(event)}</div>
                    <div class="r-small">${event.source ? sourceNames.get(event.source) || '未标记' : '标记来源'} ›</div>
                </button>
                ${event.clip ? `<button class="textlink" data-r="play" data-eid="${escapeHtml(event.id)}">${icon('wave',15)} 回听</button>` : ''}
            </div>`;
        }).join('');
        const msg = clipNote(n);
        show(title, `${controls}${pager(mode,page,records.length)}
            ${list || `<div class="r-blank">${clipMode ? '没有可以回听的片段' : n.validMs ? '未识别到明显声音事件' : '没有有效记录'}</div>`}
            ${pager(mode,page,records.length)}
            <p>${msg}${items.length?'点声音名称可标记来源或纠正误识别。':''}
            ${scoped && items.length?'跨时段的事件显示整段起点和时长。':''}</p>
            <button class="secondary" data-r="dismiss">完成</button>`);
    }

    function sourceSheet(n,event,mode,page) {
        stopClip();
        const sources = Array.from(sourceNames.entries()).map(([key, value]) =>
            `<button class="r-choice" data-r="mark" data-src="${key}" data-eid="${escapeHtml(event.id)}" aria-pressed="${(event.source||'')===key}">
            ${value}${(event.source||'')===key ? icon('ok',16) : ''}</button>`).join('');
        show(labelFor(event),
            `<div class="r-subdir"><span class="hint">${timeRange(event.start,event.end,true)}</span>
                <button class="textlink" data-r="${mode}" data-pg="${page}" data-label="${escapeHtml(labelFor(event))}">返回明细</button></div>
                <p>事件持续 ${exactDuration(event.end-event.start)}${peakText(event)}${event.clip && hasTimes(event)?'<br>保留录音 '+timeRange(event.clipStart,event.clipEnd,true):''}</p>
                ${event.clip ? `<div class="r-clipbar"><button class="secondary" data-r="play" data-eid="${escapeHtml(event.id)}">${icon('wave',16)} 回听 / 停止</button>
                <button class="textlink r-delete" data-r="deleteclip" data-eid="${escapeHtml(event.id)}">删除片段</button></div>`:''}
                <h3>这段声音从哪里来？</h3>
                ${sources}
                <p>标记“识别有误”会将这一段从图表和统计中排除。可以回到明细重新标记。</p>`);
    }

    // A diary entry is precise to a minute. Search the local date of the
    // recording first, then the following day for cross-midnight entries.
    function timeInRange(value, start, end) {
        if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
        const [h,m] = value.split(':').map(Number);
        for (const offset of [0,1]) {
            const date = new Date(start);
            date.setDate(date.getDate()+offset);
            date.setHours(h,m,0,0);
            const instant = date.getTime();
            if (instant + MINUTE > start && instant < end && clock(instant) === value) return Math.max(start,instant);
        }
        return null;
    }

    function feedback(n = currentNight()) {
        if (!n) return;
        stopClip();
        editId = n.id;
        draftFeeling = ratings[n.feeling] ? n.feeling : -1;
        const waking = n.awake && n.awake !== 'none';
        const wakeMode = waking ? 'time' : n.awake || '';
        const wake = waking ? n.awake : clock(n.start);
        const options = (count, chosen) => range(count,i =>
            `<option value="${pad(i)}" ${pad(i)===chosen?'selected':''}>${pad(i)}</option>`);
        show(isNap(n)?'午休后感觉怎么样？':'起床后感觉怎么样？',
            `<p>${dateText(n.end)} 结束 · ${timeRange(n.start,n.end)}</p>
            <h3>${isNap(n)?'午休后':'晨起'}感受</h3>
            <div class="terms">${ratings.map((f,i) =>
                `<button data-r="feel" data-i="${i}" aria-pressed="${i===draftFeeling}" class="${i===draftFeeling?'active':''}">${f}</button>`).join('')}</div>
            <h3><label for="r-awake">记得什么时候醒过吗？</label></h3>
            <select id="r-awake">${[['','暂不填写'],['none','不记得 / 没有印象'],['time','记得大概时间']].map(([key,value]) =>
                `<option value="${key}" ${wakeMode===key?'selected':''}>${value}</option>`).join('')}</select>
            <div class="r-clock" id="r-clock" ${waking?'':'hidden'}>
              <select aria-label="小时" id="r-hour">${options(24,wake.slice(0,2))}</select> 时
              <select aria-label="分钟" id="r-minute">${options(60,wake.slice(3))}</select> 分</div>
            <p id="r-message" aria-live="polite">可以只填有印象的部分。再次点选感受可取消。</p>
            <button class="primary" data-r="submit">保存${isNap(n)?'午休':'晨起'}记录</button>
            <div class="r-foot"><button class="textlink" data-r="dismiss">稍后填写</button></div>`);
    }

    function saveFeedback() {
        const n = nights.find(item => item.id === editId);
        if (!n) return closeModal();
        let awake = $('#r-awake').value;
        if (awake === 'time') {
            awake = $('#r-hour').value + ':' + $('#r-minute').value;
            if (timeInRange(awake,n.start,n.end) === null && awake !== clock(n.end)) {
                const message = $('#r-message');
                message.classList.add('r-delete');
                message.textContent = `请填写记录时段内的时间（${timeRange(n.start,n.end)}）。`;
                return;
            }
        }
        if (chartNightId === n.id) chartNightId = null;
        mutate('feedback',{id:n.id,feeling:draftFeeling,awake});
    }


    function recordDate(n) {
        const day = new Date(n.start);
        if (!isNap(n) && day.getHours() < 12) day.setDate(day.getDate()-1);
        day.setHours(12,0,0,0);
        return day;
    }

    function lastWeek(nap) {
        const eligible=nights.filter(n=>isNap(n)===nap);
        if (!eligible.length) return [];
        const newest=recordDate(eligible[0]);
        const dates=Array.from({length:7},(_,i)=>{
            const day=new Date(newest);
            day.setDate(day.getDate()-6+i);
            return {date:day.getTime(), key:day.toDateString(), night:null};
        });
        const byDate=new Map(dates.map(d=>[d.key,d]));
        for(const n of eligible){
            const day=byDate.get(recordDate(n).toDateString());
            if(!day)continue;
            const current=day.night;
            if(!current || (adequate(n)&&!adequate(current)) ||
                (adequate(n)===adequate(current)&&current.validMs<n.validMs))day.night=n;
        }
        for(const d of dates) {
            const n=d.night;
            if(!n)continue;
            d.total=total(n);
            d.usable=adequate(n)&&!(metric===1 && n.ml===false);
            if (d.usable) d.value=metric?100*d.total.snore/d.total.valid:HOUR*d.total.noise/d.total.valid;
        }
        return dates;
    }

    function comparable(day, anchor) {
        if (!day.usable || !anchor.usable || day.date >= anchor.date) return false;
        const a = day.night, b = anchor.night;
        if (a.shared !== b.shared || a.ml !== b.ml || isNap(a)!==isNap(b)) return false;
        const mins = ms => new Date(ms).getHours()*60 + new Date(ms).getMinutes();
        const diff = Math.abs(mins(a.start)-mins(b.start));
        return Math.min(diff,24*60-diff) <= 180;
    }

    const rate = n => n === 0 ? '0' : n < .05 ? '&lt;0.1' : n.toFixed(1).replace(/\.0$/,'');
    let weekNap=false, lastSelection;
    function trend() {
        if(!nights.length)return emptyPage(true);
        const selectedNight=currentNight();
        if(lastSelection!==selectedNight?.id){
            lastSelection=selectedNight?.id;
            weekNap=isNap(selectedNight);weekDate=null;
        }
        const days=lastWeek(weekNap), countUnit=weekNap?'天':'晚';
        const modes=`<div class="terms r-modes">${['夜间','午休'].map((name,i)=>`<button data-r="mode" data-mode="${i?'nap':'night'}"
            aria-pressed="${weekNap===!!i}" class="${weekNap===!!i?'active':''}">${icon(i?'sun':'moon',16)}${name}</button>`).join('')}</div>`;
        const past=`<button class="box check row" data-r="history"><span class="softicon">${icon('clock',18)}</span>
            <div class="grow"><b>查看全部记录</b><p class="hint">本机共保存 ${nights.length} 条</p></div>${icon('right',16)}</button>`;
        const validDays=days.filter(d=>d.usable).length;
        const head=`<header class="pagehead r-head">${heading('声音日记')}<h2>七天趋势</h2>
            ${days.length?`<p class="hint">${dateText(days[0].date)} – ${dateText(days[6].date)} · ${validDays} ${countUnit}有效记录</p>`:''}
             </header><div class="feed">${modes}`;
        if(!days.length)return `${head}<section class="box long r-empty"><span class="softicon">${icon(weekNap?'sun':'moon',23)}</span>
            <h3>还没有${weekNap?'午休':'夜间'}记录</h3><p>夜间睡眠和午休分开统计。开始记录前，先在睡前页选好模式。</p>
            <button class="primary" data-page="bed">去准备</button></section>${past}</div>`;
        const selected=days.find(d=>d.key===weekDate)||days[6];
        const maxValue=Math.max(...days.map(d=>d.value||0))||1;
        const unit=metric?'%':' 次/小时';
        const title=metric?'鼾声占比':'环境音频次';
        const measures=days.map(d=>{
            const active=d.key===selected.key,usable=d.usable;
            const label=usable?rate(d.value):d.night?'缺':'—';
            const bar=!usable?'class="missing"':!d.value?'class="zero"':
                `style="height:${Math.max(4,90*d.value/maxValue)}px"`;
            return `<button class="${active?'active':''}" aria-pressed="${active}"
                    data-r="day" data-date="${escapeHtml(d.key)}" aria-label="${dateText(d.date)} ${usable?label+unit:d.night?'记录不足':'没有记录'}">
                <b>${label}</b><i ${bar}></i><span>${new Date(d.date).getDate()}日</span></button>`;
        }).join('');
        const t=selected.total,n=selected.night;
        const detail=n?`<div class="detail" aria-live="polite"><div class="grow"><b>${dateText(selected.date)}${ratings[n.feeling]?(weekNap?' · 午休后':' · 晨起')+ratings[n.feeling]:''}</b>
                <p>有效记录 ${duration(t.valid)}${selected.usable?'':' · 未计入对比'}</p>
                ${t.valid?`<p>环境音 ${t.noise} 次 · 鼾声 ${n.ml===false?'未识别':duration(t.snore)}</p>`:''}</div>
                <button class="textlink" data-r="open" data-id="${escapeHtml(n.id)}">看报告 ${icon('right',15)}</button></div>`:
            `<div class="detail"><b>${dateText(selected.date)} 没有记录</b></div>`;
        const comparison=days.filter(d=>comparable(d,selected)).map(d=>d.value).sort((a,b)=>a-b);
        const count=comparison.length;
        let summary='先积累可比记录';
        let body=`至少需要此前 3 ${countUnit}的可比记录。尽量保持同住设置和手机位置一致，方便对照。`;
        if(!selected.usable){
            summary=n?'这次记录不足以比较':'这一天没有可用记录';
            body=metric===1&&n?.ml===false?'本次只有基础音量识别，无法对比鼾声占比。':
                `有效记录不足 ${threshold(weekNap)} 或覆盖率低于 80% 时，会标记为“缺”。未记录的日期用横线表示，两种情况都不按零计算。`;
        }else if(count>=3){
            const median=(comparison[Math.floor(count/2)]+comparison[Math.floor((count-1)/2)])/2;
            const delta=selected.value-median;
            summary=`${title}${Math.abs(delta)<.05?'与此前相近':(delta>0?'高出 ':'低了 ')+rate(Math.abs(delta))+(metric?' 个百分点':unit)}`;
            body=`${dateText(selected.date)} 为 ${rate(selected.value)}${unit}，此前 ${count} 次可比记录的中位数为 ${rate(median)}${unit}。单次变化无法判断睡眠质量。`;
        }
        return `${head}
          <section class="box r-week">
            <div class="terms">${['环境音频次','鼾声占比'].map((s,i)=>
              `<button class="${metric===i?'active':''}" data-r="metric" data-i="${i}" aria-pressed="${metric===i}">${s}</button>`).join('')}</div>
            <div class="chart">${measures}</div>
            <div class="r-subdir"><span class="hint">${metric?'占有效记录时间的百分比':'每小时平均次数'}</span>
            <button class="textlink" data-r="rules">统计规则 ${icon('info',14)}</button></div>${detail}
          </section>
          <section class="box long"><div class="key">${icon('trend',18)}${dateText(selected.date)} · 与此前记录对照</div>
            <h3>${summary}</h3><p>${body}</p>
            ${n?`<button data-r="suggest" data-id="${escapeHtml(n.id)}" class="textlink">查看本次建议 ${icon('right',15)}</button>`:''}
          </section>
          ${past}
          <p class="barfoot">${weekNap?'按午休开始日期统计，同一天只选一条记录':'以入夜日期标记，次日中午前开始的记录计入前一晚'}</p></div>`;
    }

    function trendRules() {
        show('七天趋势的统计规则',
           `<h3>日期和缺失值</h3><p>以所选模式最近一次记录为截止日，向前看七天。午休按当地自然日计算。夜间从当天中午到次日中午算同一晚。每天优先选取有效记录最长的达标记录。</p>
            <p>午休有效时长至少 4 分钟，夜间至少 2 小时。两种模式均要求有效时长覆盖率达到 80%。不足或缺少相应识别能力时标为“缺”，横线代表没有记录。</p>
            <h3>按有效时长计算</h3><p>环境音频次以每小时平均次数表示。鼾声占比是鼾声总时长占有效记录时长的百分比。两项均排除误识别的声音，包含房间内不同人的声音。较短的午休换算成每小时次数时可能波动较大。</p>
            <h3>选择可比记录</h3><p>在图中的较早日期里，选取模式、同住设置与识别方式一致，开始时间相差不超过 3 小时的有效记录。至少有 3 次时，才比较中位数。</p>
            <button class="secondary" data-r="dismiss">知道了</button>`);
    }

    document.addEventListener('change', e => {
        if (e.target.id !== 'r-awake') return;
        $('#r-clock').hidden = e.target.value !== 'time';
        $('#r-message').classList.remove('r-delete');
        $('#r-message').textContent = '只填有印象的部分即可。';
    });

    document.addEventListener('click', e => {
        const button = e.target.closest('button[data-r],button[data-rslot]');
        if (!button || button.disabled) return;
        const d = button.dataset;
        const n = currentNight();
        if (d.r === 'submit') return saveFeedback();
        if (d.r === 'dismiss') return closeModal();
        if (!n) return;
        if (d.rslot !== undefined) {
            const slots = slotTable(n);
            if (slots[+d.rslot]) {
                selectedSlot = +d.rslot;
                $('#r-track').innerHTML = timeline(n,slots);
            }
            return;
        }
        const event = d.eid ? n.events.find(x => x.id === d.eid) : null;
        const page = Number(d.pg || 0);
        switch (d.r) {
            case 'history': history(page); break;
            case 'jump-clips': $('#r-highlights')?.scrollIntoView({block:'start'});break;
            case 'jump-env': $('#r-room')?.scrollIntoView({block:'start'});break;
            case 'volume': explainVolume();break;
            case 'noise': noiseSheet(n,d.label,page);break;
            case 'mode': weekNap=d.mode==='nap';weekDate=null;render();break;
            case 'fold': {
                const items=button.parentElement.querySelectorAll('[data-rest="'+d.list+'"]');
                const wasOpen=button.getAttribute('aria-expanded')==='true';
                items.forEach(item=>item.hidden=wasOpen);
                button.setAttribute('aria-expanded',String(!wasOpen));
                button.querySelector('span').textContent=wasOpen?'展开其余 '+items.length+' 项':'收起';
                if(wasOpen)button.parentElement.scrollIntoView({block:'nearest'});
                break;
            }
            case 'open':
            case 'suggest':
                if (!nights.some(item => item.id === d.id)) return;
                selectedId = d.id;
                closeModal();
                to(d.r === 'suggest' ? 'advice' : 'report');
                break;
            case 'events':
            case 'clips':
            case 'details': eventSheet(n,d.r,page); break;
            case 'source': if (event) sourceSheet(n,event,d.mode,page); break;
            case 'mark':
                if (event && sourceNames.has(d.src)) mutate('source',{id:n.id,eventId:event.id,source:d.src});
                break;
            case 'play': if (event && event.clip) playClip(n.id,event.id); break;
            case 'deleteclip': if (event && event.clip) askDelete(n,event,false); break;
            case 'clear': askDelete(n,null,true); break;
            case 'delete': askDelete(n,null,false); break;
            case 'remove':
                if (d.id !== n.id) return;
                if (d.mutation === 'deleteAll') mutate('deleteAll',{});
                else if (d.mutation === 'deleteNight') mutate('deleteNight',{id:n.id});
                else if (d.mutation === 'deleteClip' && event) mutate('deleteClip',{id:n.id,eventId:event.id});
                break;
            case 'about': about(n); break;
            case 'rules': trendRules(); break;
            case 'feedback': feedback(n); break;
            case 'feel':
                draftFeeling = draftFeeling === +d.i ? -1 : +d.i;
                document.querySelectorAll('[data-r="feel"]').forEach((item,i) => {
                    item.setAttribute('aria-pressed',String(draftFeeling === i));
                    item.classList.toggle('active',draftFeeling===i);
                });
                break;
            case 'metric': metric = +d.i; render(view.scrollTop); break;
            case 'day': weekDate = d.date; render(view.scrollTop); break;
        }
    });

    function bindReports() {
        if (!nights.length) {
            chartNightId = null;
            weekDate = null;
            lastSelection=null;
        }
    }

    Object.assign(window,{report,trend,bindReports,feedback});
})();


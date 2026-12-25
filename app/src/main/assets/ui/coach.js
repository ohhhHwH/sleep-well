(() => {
  "use strict";

  const hour = 3600000, minute = 60000;
  const ratings = ['还困', '一般', '有精神'];
  const tasks = {
    first: ['固定手机的摆放位置', '将手机放在稳固的床头柜上，留出麦克风的收音空间。每天早晨先记感受，再看声音记录。'],
    signal: ['先把声音记录完整', '睡前检查麦克风权限和电量，避免遮挡麦克风。开始记录后，确认通知栏仍有收音提示。'],
    room: ['找一找房间里的声音', '睡前坐在床边听一会儿。若有反复响起的声音，选一个能安全调整的声源，例如把会碰撞的物件分开放。'],
    alert: ['检查夜间的提示音', '留意哪些应用会在夜里推送消息。可以将不必要的通知设为静音，保留闹钟、重要来电和安全提醒。'],
    door: ['留意房门和床边的动静', '听听房门、抽屉开合时有没有碰响。若身边有人起夜，可商量轻开轻关，看看突发声是否减少。'],
    fan: ['听听设备有没有振动声', '睡前从床边听听风扇或空调的声音，看看是否有物件跟着振动。只挪动松散物品，保持通风。'],
    street: ['留意窗边的声音', '睡前先确认能否听见街道的声音。如果能，在保证通风的前提下，试着关好临街窗。'],
    snore: ['核对鼾声出现的时段', '固定手机位置。醒来后记下精神如何，有同住者时可请对方帮忙回忆鼾声的来源。'],
    friction: ['排查床边的摩擦声', '睡前轻轻翻身，听听被褥和床架是否发出类似声音。明早记下有没有下颌不适。'],
    routine: ['留一段安静的睡前时间', '试着在入睡前放下手机，调暗卧室灯光，留十分钟做一件让你放松的事。'],
    steady: ['守住适合自己的节奏', '选一个适合自己的起床时间，接下来几天尽量保持一致。每天起床后记下精神如何。']
  };

  // Each noon-to-noon window contributes at most one observation.
  function nightKey(n) {
    const d = new Date(n.start);
    if (d.getHours() < 12) d.setDate(d.getDate() - 1);
    return d.toDateString();
  }
  function sufficient(n) {
    return n.mode !== 'nap' && n.end > n.start && n.validMs >= 2 * hour && n.validMs >= .80 * (n.end - n.start);
  }
  function distinct(records) {
    const byDate = new Map();
    for (const n of records) {
      if (!sufficient(n)) continue;
      const key = nightKey(n), old = byDate.get(key);
      if (!old || old.validMs < n.validMs) byDate.set(key, n);
    }
    return [...byDate.values()].sort((a, b) => a.start - b.start);
  }

  function sounds(n) {
    // Other occupants' sounds must not become evidence about the user.
    const events = (n.events || []).filter(e => e.source !== 'wrong' && e.source !== 'other' &&
      e.end > n.start && e.start < n.end && e.end > e.start).sort((a, b) => a.start - b.start);
    const noise = events.filter(e => e.type === 'noise');
    const friction = events.filter(e => e.type === 'grind');
    const snore = events.filter(e => e.type === 'snore');
    let total = 0, until = n.start;
    for (const e of snore) {
      const end = Math.min(e.end, n.end);
      total += Math.max(0, end - Math.max(e.start, until));
      until = Math.max(until, end);
    }
    return {events, noise, snore, friction, total};
  }

  // Distance-weighted k-nearest neighbours over prior, labelled sessions.
  // Time of day is circular. Log counts limit the influence of outliers.
  function features(n, s) {
    const hours = n.validMs / hour;
    const rate = count => Math.log1p(count / hours) / 3;
    const start = new Date(n.start);
    const angle = (start.getHours() + start.getMinutes() / 60) * Math.PI / 12;
    return [rate(s.noise.length), Math.sqrt(Math.min(1, s.total / n.validMs)),
      rate(s.friction.length), rate(s.events.length - s.snore.length - s.friction.length - s.noise.length),
      hours / 12, Math.sin(angle) * .3, Math.cos(angle) * .3];
  }
  function neighbours(n, s) {
    if (!sufficient(n)) return null;
    const key = nightKey(n);
    const past = distinct(nights.filter(p => p.end <= n.start && nightKey(p) !== key &&
      p.shared === n.shared && ratings[p.feeling])).slice(-28);
    if (past.length < 6) return null;
    const target = features(n, s);
    const closest = past.map(p => {
      const vector = features(p, sounds(p));
      const d2 = vector.reduce((sum, x, i) => sum + (x - target[i]) ** 2, 0);
      return {night:p, d2, weight:1 / (.05 + d2)};
    }).filter(x => x.d2 <= .5).sort((a, b) => a.d2 - b.d2).slice(0, 3);
    if (closest.length < 3) return null;
    const mean = closest.reduce((sum, x) => sum + x.night.feeling * x.weight, 0) /
                 closest.reduce((sum, x) => sum + x.weight, 0);
    return {closest, mean};
  }

  function wakeTime(n) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.awake)) return null;
    const [h, m] = n.awake.split(':').map(Number);
    const d = new Date(n.start);
    d.setHours(h, m, 0, 0);
    if (+d + minute <= n.start) d.setDate(d.getDate() + 1);
    return +d < n.end ? Math.max(n.start, +d) : -1;
  }

  function roomTask(list) {
    const choices = [['street', /车流|汽车|鸣笛|街道/], ['alert', /铃声|提示音/],
      ['door', /门响|敲击|脚步/], ['fan', /风扇|空调/]];
    return choices.find(([, pattern]) => list.filter(e => pattern.test(e.label)).length > list.length / 2)?.[0] || 'room';
  }
  const napTasks = {
    ...tasks,
    alert: ['检查午休时的提示音', '留意哪些应用会在午休时推送消息。可以将不必要的通知设为静音，保留闹钟、重要来电和安全提醒。'],
    door: ['留意房门和床边的动静', '听听房门、抽屉开合时有没有碰响。若午休时有人走动，可以商量轻开轻关，看看突发声是否减少。'],
    room: ['找一找房间里的声音', '午休前坐在房间里听一会儿。如果有反复出现的声音，先把容易碰撞的物件分开放。'],
    street: ['留意窗边的声音', '午休前先确认能否听见街道的声音。如果能，在保证通风的前提下，试着关好临街窗。']
  };
  function napTip(n, s) {
    const valid = n.validMs >= 4 * minute && n.validMs >= .8 * (n.end - n.start);
    const wake = wakeTime(n);
    const feeling = ratings[n.feeling];
    const details = [`有效记录 ${duration(n.validMs)}，有 ${s.noise.length} 段环境音。`];
    if (feeling) details.push(`醒来时你感觉“${feeling}”。`);
    function tip(title, action, follow) {
      return {title, action, follow, key:'nap', detail:details.join('')};
    }
    if (!n.validMs) {
      details[0] = '没有有效的声音记录，无法核对午休期间的动静。';
      return tip('先检查麦克风', '确认有声音输入', '确保已允许使用麦克风。开始后查看输入状态，检查麦克风有没有被遮住。');
    }
    if (!valid) {
      return tip('本次可用记录较少', '下次多留一段完整记录', '留意麦克风输入，避开通话时段。记录不足 4 分钟或覆盖不到八成时，暂不推测整次午休的情况。');
    }
    if (wake === -1) {
      return tip('醒来时间在记录范围外', '核对本次午休的时间', '如果记不清，可以在醒后记录里选择“不记得”。');
    }
    if (wake !== null && (n.gaps || []).some(g => g.start < wake + minute && g.end > wake)) {
      details.push(`你填写的 ${n.awake} 附近收音不完整。`);
      return tip('醒来时的录音有缺口', '留意收音有没有中断', '下次确认麦克风无遮挡，保持应用在后台运行。未采集的时段无法判断环境是否安静。');
    }
    const nearby = wake === null ? [] : s.noise.filter(e => e.end > wake - 5 * minute && e.start < wake + 5 * minute);
    if (nearby.length || (s.noise.length && n.feeling !== 2)) {
      const relevant = nearby.length ? nearby : s.noise;
      const [action, follow] = napTasks[roomTask(relevant)];
      details.push(nearby.length ? `约 ${n.awake} 醒来前后 5 分钟内有 ${nearby.length} 段环境音，时间接近，原因还不能确定。` :
        `第一段出现在 ${clock(s.noise[0].start)}，可以对照声音明细。`);
      return tip(nearby.length ? '醒来前后有环境音' : '先留意周围的声音', action, follow);
    }
    if (n.feeling === 0) {
      return tip('这次午休后仍然困', '对照不同的午休时长', '下次可在同一地点稍作调整，比如改变 5 分钟。记录醒来后的感受，看看哪种安排更适合你。');
    }
    if (n.feeling === 2) {
      return tip('这次醒来感觉不错', '下次试试相同的安排', '在相近时段、相同位置再试一次，保持这次的午休时长，比较醒来后的感受。');
    }
    return tip('回顾这次午休', '记下醒来的感受', '保持手机摆放位置一致，观察几次午休后的感受。单凭声音多少不能确定实际睡了多久。');
  }
  function napCard(tip) {
    return `<section class="box long"><div class="key">${icon('sun',17)}下次午休</div>
      <h3>${escapeHtml(tip.action)}</h3><p>${escapeHtml(tip.follow)}</p>
      <button class="primary" data-coach="nap">设置午休时长</button>
      <p class="faint">午休单独记录，不计入夜间计划。</p></section>`;
  }
  function recommend(n, s, peers) {
    const make = (key, title, detail) => {
      const [action, follow] = tasks[key];
      return {key, title, detail, action, follow};
    };
    if (!n) return make('first', '从第一晚开始', '记录结束后，这里会把声音时间和你的晨起感受放在一起，帮你选一件今晚可以尝试的小事。');
    if (n.mode === 'nap') return napTip(n, s);
    if (!n.validMs) return make('signal', '没有可供分析的录音', '这次没有有效的声音记录，无法还原房间里的情况。');
    const at = wakeTime(n), valid = sufficient(n);
    const gaps = n.gaps || [];
    if (at === -1) return make('first', '夜醒时间在记录范围外', '你填写的 ' + n.awake + ' 没有对应的记录。可以修改晨起记录，或保留自己的回忆。');
    if (at !== null && gaps.some(g => g.start < at + minute && g.end > at)) {
      return make('signal', '夜醒时的录音有缺口', '约 ' + n.awake + ' 的记录不完整，无法核对当时的声音。缺失时段不会算作安静。');
    }
    const around = at !== null ? s.noise.filter(e => e.end > at - 5 * minute && e.start < at + 5 * minute) : [];
    if (around.length > 0) {
      const time = clock(Math.max(n.start, around[0].start, at - 5 * minute));
      return make(valid ? roomTask(around) : 'first', '夜醒前后有环境音',
        '你记得约 ' + n.awake + ' 醒过，前后 5 分钟内的有效记录有 ' + around.length + ' 段环境音，' +
        time + ' 就有一段。时间接近，原因还不能确定。');
    }
    if (!valid) {
      if (n.validMs < 2 * hour) {
        return make('first', '只记录了 ' + duration(n.validMs), '这段时间内有 ' + s.events.length +
          ' 个声音事件。记录较短，暂不判断整晚的情况。');
      }
      return make('signal', '这次记录有较长的缺口', '有效记录覆盖不到本次时段的八成，暂不与其他夜晚比较。');
    }
    const fit = n.feeling === 2 || (n.feeling < 0 && peers && peers.mean > 1.5);
    const tired = n.feeling === 0 || (n.feeling < 0 && peers && peers.mean < .5);
    const noLink = at !== null ? '在 ' + n.awake + ' 前后 5 分钟的有效时段内，未记录到环境音。' : '';
    if (n.feeling === 2) return make('steady', '你记下了“有精神”', noLink +
      '这次有效记录 ' + duration(n.validMs) + '。即使录到一些声音，也可以先保持让自己感到舒服的作息。');
    if (s.noise.length && (!fit || s.noise.length >= 3)) {
      const first = clock(s.noise[0].start);
      return make(roomTask(s.noise), '记录到 ' + s.noise.length + ' 段环境音', noLink +
        '第一段出现在 ' + first + '。可以先找找声源，再看接下来几晚的变化。');
    }
    if (s.snore.length) return make('snore', '房间里有疑似鼾声', noLink +
      '第一段出现在 ' + clock(s.snore[0].start) + '，共记录 ' + duration(s.total) + '。手机无法确认是谁发出的声音。');
    if (s.friction.length) return make('friction', '有 ' + s.friction.length + ' 段疑似摩擦声', noLink +
      '第一段出现在 ' + clock(s.friction[0].start) + '。被褥、床架和磨牙的声音可能相似，仅凭声音无法分辨。');
    if (n.feeling === 0) return make('routine', '你记下了“还困”', noLink +
      '手机记录到的声音不足以解释疲惫感。可以从睡前的安静时间开始观察。');
    return make(tired ? 'routine' : 'steady', '有效记录 ' + duration(n.validMs), noLink +
      '这段时间有 ' + s.events.length + ' 个声音事件。声音多少不能直接说明睡得好不好。');
  }
  function insight(n) {
    const data = n && sounds(n);
    const peers = n && neighbours(n, data);
    return {peers, tip:recommend(n, data, peers)};
  }

  function historyCard(peers) {
    if (!peers) return '';
    const summary = peers.mean < .5 ? '相近夜晚的感受偏向“还困”' :
                    peers.mean > 1.5 ? '相近夜晚的感受偏向“有精神”' : '相近夜晚的感受居中或有差异';
    return `<section class="box long">
      <div class="key">${icon('trend', 17)}声音和时段相近的 3 晚</div>
      <h3>${summary}</h3>
      <div class="coach-days">${peers.closest.map(x => dayBadge(x.night)).join('')}</div>
      <p>依据过往晨起记录加权比较。相似的夜晚也可能有不同感受，优先参考这次的自评。</p>
    </section>`;
  }

  function dayBadge(n, i) {
    if (!n) return `<div>第 ${i + 1} 晚<b>待记录</b></div>`;
    return `<div class="coach-recorded">${escapeHtml(dateText(n.end))}<b>${ratings[n.feeling] || '未自评'}</b></div>`;
  }

  function planCard(tip) {
    const p = plan || tip;
    const progress = plan ? distinct(nights.filter(n => n.start >= plan.started)).slice(0, 3) : [];
    const count = progress.length;
    const review = count === 3;
    const label = !plan ? '试试这件事' : review ? '三晚回顾' : '正在进行 · 已记录 ' + count + ' / 3 晚';
    const copy = review ? '回想这几晚，你有没有做这件事？对照晨起感受，决定是否值得继续。记录次数不代表执行次数。'
      : '试 3 晚，每天记下起床后的感受。每晚有效记录至少 2 小时且覆盖八成，才计入进度。';
    return `<section class="box long">
      <div class="key">${icon('ai',17)}${label}</div>
      <h3>${escapeHtml(p.action)}</h3>
      <p>${escapeHtml(p.follow)}</p>
      ${plan ? `<div class="coach-days">${[0,1,2].map(i => dayBadge(progress[i], i)).join('')}</div>` : ''}
      <p>${copy}</p>
      ${!plan ? '<button class="primary" data-coach="add">加入今晚计划</button>' : `
      <div class="coach-buttons">
        <button class="secondary" data-coach="end">结束计划</button>
        <button class="primary" data-page="${review?'trend':'bed'}">${review?'对照趋势':'去睡前准备'}</button>
      </div>`}
    </section>`;
  }

  function coachView() {
    const n = currentNight();
    const {tip, peers} = insight(n);
    const nap = n ? n.mode === 'nap' : isNap();
    if (nap && !n) {
      tip.title = '从第一次午休开始';
      tip.detail = '午休结束后，记下醒来的感受。听眠会结合实际记录时长和环境音，给出下次午休的建议。';
    }
    const title = nap ? '午休后，感觉怎样？' : plan ? '给改变留一点时间' : '今晚，先试一件事';
    const sub = nap ? '结合醒后感受，看看下次怎么调整。' : !n ? '记录声音，也记下自己的感受。' : '结合声音和晨起记录，看看能做什么。';
    return `<style>
      .coach-feed .top{flex-wrap:wrap}
      .coach-feed .textlink{min-height:38px;font-size:13px}
      .coach-feed .coach-days,.coach-feed .coach-buttons{display:flex;gap:7px}
      .coach-feed .coach-days{margin:14px 0 9px}
      .coach-feed .coach-days div{flex:1;min-width:0;text-align:center;border-radius:13px;background:var(--wash);padding:10px 0;font-size:11px;color:var(--muted)}
      .coach-feed .coach-days b{display:block;font-size:13px;line-height:1.8}
      .coach-feed .coach-days .coach-recorded{background:var(--tint);color:var(--sea)}
      .coach-feed .coach-buttons button{flex:1}
      .coach-feed .coach-line{display:flex;width:100%;align-items:center;justify-content:space-between;text-align:left;gap:5px;min-height:44px;font-weight:500;font-size:13px}
      .coach-feed .coach-line+.coach-line{border-top:1px solid var(--line)}
      .coach-feed .coach-links{padding-block:7px}
    </style>
    <header class="hero guidehero">${scene()}${heading('AI 建议')}<h2>${title}</h2><p>${sub}</p></header>
    <div class="feed guide coach-feed">
      <section class="box long">
        <div class="key">${icon('wave',18)}${n ? escapeHtml(dateText(n.end)) + ' · 声音与感受' : nap ? '午休声音日记' : '夜间声音日记'}</div>
        <h3>${escapeHtml(tip.title)}</h3><p>${escapeHtml(tip.detail)}</p>
        ${n && n.shared ? '<div class="faint">同住模式 · 声音只按房间汇总</div>' : ''}
        ${n ? `<div class="top"><button class="textlink" data-page="report">查看报告 ${icon('right',15)}</button>
        <button class="textlink" data-coach="feedback">编辑${nap?'醒后':'晨起'}记录 ${icon('pen',14)}</button></div>` :
        `<button class="primary" data-page="bed">${nap?'设置午休时长':'去睡前准备'}</button>`}
      </section>
      ${nap ? (n ? napCard(tip) : '') : n || plan ? planCard(tip) : ''}
      ${historyCard(peers)}
      <section class="box coach-links">
        <button class="coach-line" data-coach="method">建议是怎么得出的？${icon('right',16)}</button>
        <button class="coach-line" data-coach="health">鼾声或疑似磨牙声，何时需要关注？${icon('right',16)}</button>
      </section>
      <div class="barfoot">本机分析 · 仅供生活习惯参考</div>
    </div>`;
  }

  document.addEventListener('click', e => {
    const button = e.target.closest('[data-coach]');
    if (!button) return;
    const n = currentNight();
    const done = '<button class="primary" data-coach="close">知道了</button>';
    switch (button.dataset.coach) {
      case 'nap': mode='nap';prefs();to('bed');break;
      case 'feedback': if (n) feedback(n); break;
      case 'add':
        if (!plan && n && n.mode !== 'nap') {
          const {key, action, follow} = insight(n).tip;
          mutate('plan', {plan:{key, action, follow, started:Date.now()}});
        }
        break;
      case 'end':
        show('结束当前计划？', '<p>结束后可重新选择一项计划，已有晨报和自评会保留。</p><button class="primary" data-coach="confirm-end">结束计划</button>');
        break;
      case 'confirm-end': mutate('plan', {plan:null}); break;
      case 'close': closeModal(); break;
      case 'method':
        if (n ? n.mode === 'nap' : isNap()) {
          show('午休建议是怎么得出的？', `<h3>先看记录够不够完整</h3><p>有效记录至少 4 分钟，且覆盖本次午休时段的八成，才结合时长、环境音和醒后感受给建议。</p>
            <h3>时间相近不代表有因果关系</h3><p>若记得醒来时间，应用会对照前后 5 分钟内的环境音。已标记为误判或来自同住者的事件不参与建议。</p>
            <h3>午休单独分析</h3><p>本机根据声音识别结果和预设规则选择建议。午休不用于夜间相似记录比较或三晚计划。</p>` + done);
          break;
        }
        show('建议是怎么得出的？', `<h3>本机声音分析</h3><p>先看录音有没有缺口，再查你记得的夜醒时间前后 5 分钟内有没有环境音。已标成误判或来自他人的事件不参与分析。时间接近不能证明声音让你醒来。</p>
          <h3>从自己的记录学习</h3><p>有至少 6 个同住设置一致、填写过感受的历史夜晚后，使用近邻算法，在最近 28 个符合条件的夜晚中寻找 3 个相似的夜晚。</p>
          <p>按每小时各类声音次数、鼾声占比、开始时刻和记录时长比较，越接近的记录权重越高。若这次没有自评，会参考相似夜晚的感受选择建议。数据不足时使用本机规则和固定文案。</p>
          <h3>怎样算一晚</h3><p>午休单独分析。夜眠从当地中午到次日中午算一晚，取有效记录最长的一次。有效时长至少 2 小时且覆盖本次记录的 80%，才参与多晚对照。计划只统计加入之后新开始的记录。</p>` + done);
        break;
      case 'health':
        show('何时值得咨询专业人士？', `<h3>频繁响鼾、憋醒或白天明显困倦</h3>
          <p>如果你有这些情况，或同住者留意到你睡觉时呼吸停顿，建议咨询医生。手机录音无法确诊或排除睡眠呼吸暂停。</p>
          <h3>下颌酸痛或牙齿磨损</h3>
          <p>如果经常出现这些情况，建议咨询牙医。被褥摩擦有时会被误认，安静的咬紧动作也可能漏掉。</p>` + done);
        break;
    }
  });

  window.advice = coachView;
  window.adviceFor = n => insight(n).tip;
})();

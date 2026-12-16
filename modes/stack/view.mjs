// P04 叠卡大挑战视图：三张桌共用 P01 瞄点 + 蓄力输入，逐拍结算与归属明细
import { chargeBand, chargePosition } from '../../game-state.mjs';
import { availableCopies, newRunId } from '../core.mjs';
import {
  createWinTable, createTimedChallenge, createHundred, playerShot, botShot,
  winTableResult, timedResult, hundredResult, betterTimed, clockAngle, HUNDRED_SHOTS,
} from './rules.mjs';
import { completeTask } from '../mini/bingo.mjs';

const TABLE_INFO = {
  win: { title: '赢卡桌', desc: '带 5 张可用副本上场。每拍拍走自己的卡算收回，拍走电脑的卡才入册；被电脑拍走会真的失去。' },
  timed: { title: '限次挑战', desc: '10 张借卡，独自拍 3 次或清空；最高翻卡数 4 / 7 / 10 张得 1 / 2 / 3 星，同数取用拍少的。' },
  hundred: { title: '百卡挑战', desc: '十堆共 100 张，25 拍。清一堆才换下一堆，累计 60 / 85 / 100 张得 1 / 2 / 3 星。' },
};
const BAND_LABEL = { weak: '偏轻', good: '有效', perfect: '金区' };

export async function mount(ctx) {
  ctx.title('叠卡大挑战');
  ctx._openHelp = () => ctx.help.open(`<h2>叠卡大挑战</h2>
    <p>一摞卡沿厚度错开，顶卡上有亮色缺口（±15°）。在后拖再松手？不用——这里沿用拍卡场的输入：在卡面上点选落点，开始蓄力，等指针进金区再锁定。</p>
    <p><b>判定：</b>和借卡练习同一套公式（同档、不算稀有度）：落点 r 越接近 0.86 越好，来向朝卡心，力度越接近 0.625 越好。成功后再按 S 分档：S≥.99 且力度偏差 ≤.012 并命中缺口＝极限神拍，整堆翻起；S≥.95 翻 5 张（≥.97 再 +1）；S≥.84 翻 3 张；其他成功翻 1 张。命中缺口再 +1。</p>
    <p><b>三张桌：</b>赢卡桌（真实副本，拍走电脑的卡入册、自己的卡被拍走会失去）；限次挑战（借卡）；百卡挑战（借卡）。</p>
    <p>键盘：方向键移动落点，空格开始/锁定蓄力；触屏直接点。电脑每拍按 P03 第三关命中率（30% 金区翻 5 张 / 25% 普通翻 3 张）。</p>`);
  const card = id => ctx.card(id);
  const save = () => ctx.save;
  const view = { screen: 'pick', pick: {}, aim: { x: 0.86, y: 0 }, charging: false, chargeStart: 0, timing: 0, raf: 0, busy: false, last: null, botPending: false };
  let run = null; // campus.runs.p04.payload
  let runId = null;
  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(view.raf); };

  const records = () => save().campus.records.stack ?? {};
  const top = () => run?.stack?.[0] ?? null;

  function bestLine() {
    const r = records();
    return `${r.timedBest ? `限次最佳 ${r.timedBest.flipped} 张 / ${r.timedBest.shots} 拍` : '限次 未玩'} · ${r.hundredBest ? `百卡最佳 ${r.hundredBest.flipped} 张 / ${r.hundredBest.shots} 拍` : '百卡 未玩'}`;
  }

  /* ---------- pick screen ---------- */
  function pickView() {
    const s = save();
    const saved = s.campus.runs.p04;
    const resume = saved && saved.phase === 'playing' && saved.payload ? `<div class="banner gold row between"><span>上次的「${TABLE_INFO[saved.payload.table].title}」还没打完（第 ${saved.payload.shots.player} 拍）。</span><span class="row"><button class="arc-btn primary" data-act="resume">继续上局</button><button class="arc-btn ghost" data-act="give-up">认输并重开</button></span></div>` : '';
    const picksTotal = Object.values(view.pick).reduce((a, b) => a + b, 0);
    const usable = ctx.pool.map(c => card(c.id)).filter(c => availableCopies(s, c.id) > 0);
    return `<div class="head"><div><h2>叠卡大挑战</h2><p>看准顶卡上的亮色缺口，蓄力一拍——让玩家看清「我这一下翻了几张」。</p></div>
      <div class="record">${bestLine()}</div></div>
      ${resume}
      <div class="tiles" style="margin-bottom:16px">
        ${Object.entries(TABLE_INFO).map(([key, info]) => `<div class="tile" style="cursor:default"><h3>${info.title}</h3><p>${info.desc}</p>
          ${key === 'win' ? '' : `<button class="arc-btn primary" data-start="${key}">开始${info.title}</button>`}</div>`).join('')}
      </div>
      <section class="panel rows">
        <h3>赢卡桌 · 选 5 张可用副本 <small class="soft">已选 ${picksTotal} / 5</small></h3>
        <p class="muted">可用副本＝持有 − 出战中占用 − 1 张保护。赛中这些副本会占用，直到被拍回或结算。</p>
        ${usable.length ? `<div class="cardgrid">${usable.map(c => {
          const avail = availableCopies(s, c.id), cur = view.pick[c.id] ?? 0;
          return `<button class="mini-card ${cur ? 'sel' : ''} tier-${c.tier}" data-pick="${c.id}" ${(cur === 0 && picksTotal >= 5) || avail === 0 ? 'disabled' : ''}>
            <img src="${c.src}" alt="" draggable="false"><b>${c.name}</b><small>可用 ${avail}${cur ? ' · 已选 ' + cur : ''}</small></button>`;
        }).join('')}</div>` : '<p class="soft">没有可用副本，先去拆包或打一局练习。</p>'}
        <div class="row"><button class="arc-btn primary" data-act="start-win" ${picksTotal === 5 ? '' : 'disabled'}>以这 5 张开始赢卡桌</button><button class="arc-btn ghost" data-act="clear-pick" ${picksTotal ? '' : 'disabled'}>清空</button></div>
      </section>`;
  }

  /* ---------- table screen ---------- */
  function stackHTML() {
    if (!run) return '';
    const list = run.stack.slice(0, 4);
    const gap = clockAngle(run.gapClock);
    const rad = gap * Math.PI / 180;
    const topCard = top();
    return `<div class="stack-area">
      ${list.map((entry, i) => {
        const c = card(entry.cardId);
        const off = i * 5;
        const who = entry.owner === 'player' ? 'mine' : entry.owner === 'bot' ? 'theirs' : 'borrow';
        return `<span class="pcard ring tier-${c.tier} stack-card ${who}" style="--sz:clamp(96px,16vw,138px);--tier:${entry.owner === 'player' ? '#f7c464' : entry.owner === 'bot' ? '#ff9987' : '#9fd8ff'};position:absolute;transform:translate(${off}px,${off}px) rotate(${i * 3 - 3}deg);z-index:${10 - i}">
          <img src="${c.src}" alt="" draggable="false">
          <i class="owner-line ${who}" aria-hidden="true"></i>
        </span>`;
      }).join('')}
      ${topCard ? `<svg class="gap-wedge" viewBox="0 0 200 200" aria-hidden="true" style="position:absolute;z-index:12;width:clamp(96px,16vw,138px);height:clamp(96px,16vw,138px)">
        <g transform="rotate(${gap} 100 100)"><path d="M100 100 L86 6 A95 95 0 0 1 114 6 Z" fill="#ffd166" stroke="#fff3c4" stroke-width="2" opacity=".92"/></g></svg>` : ''}
      ${topCard ? `<span class="muted" style="position:absolute;bottom:2px">顶卡：${card(topCard.cardId).name} · ${topCard.owner === 'player' ? '你的卡' : topCard.owner === 'bot' ? '电脑的卡' : '借卡'} · 缺口在 ${run.gapClock} 点方向</span>` : ''}
    </div>`;
  }
  function meterHTML() {
    const t = view.timing;
    const p = Math.round(t * 1000) / 10;
    const band = chargeBand(t);
    return `<div class="panel rows">
      <div class="row between"><b>力度条</b><span class="tag ${view.charging ? (band === 'perfect' ? 'gold' : band === 'good' ? 'good' : 'bad') : ''}">${view.charging ? BAND_LABEL[band] + ' · ' + p.toFixed(1) + '%' : '等待开始'}</span></div>
      <div class="progressbar" style="position:relative"><i style="width:${(t * 100).toFixed(1)}%"></i>
        <span style="position:absolute;top:0;bottom:0;left:57.5%;width:10%;background:#ffe9a855;border-left:1px solid #ffe9a8;border-right:1px solid #ffe9a8"></span></div>
      <div class="row between muted"><span>偏轻 44%</span><span class="gold">金区 57.5%–67.5%</span><span>过猛 80%</span></div>
    </div>`;
  }
  function padHTML() {
    const canShoot = run.phase === 'playing' && run.turn === 'player' && !view.busy;
    const r = Math.hypot(view.aim.x, view.aim.y);
    return `<section class="panel rows">
      <h3>出手 <small class="soft">${canShoot ? '点卡面定落点，再蓄力锁定' : run.turn === 'bot' ? '电脑正在出手…' : run.phase === 'done' ? '本桌结束' : ''}</small></h3>
      <div class="aim-pad" id="aim-pad" tabindex="0" role="application" aria-label="拍卡落点，当前落点 ${view.aim.x.toFixed(2)}, ${view.aim.y.toFixed(2)}">
        <svg viewBox="-1.3 -1.3 2.6 2.6" aria-hidden="true">
          <circle cx="0" cy="0" r="1.2" fill="none" stroke="#ffffff22" stroke-width=".03"/>
          <circle cx="0" cy="0" r="1.10" fill="none" stroke="#ffffff33" stroke-width=".025"/>
          <circle cx="0" cy="0" r="0.86" fill="none" stroke="#ffd16688" stroke-width=".035" stroke-dasharray=".12 .08"/>
          <circle cx="0" cy="0" r="0.52" fill="none" stroke="#ff998766" stroke-width=".025"/>
          <circle cx="0" cy="0" r=".98" fill="none" stroke="#7a8f72" stroke-width=".18" opacity=".38"/>
        </svg>
        <span class="aim-dot" style="left:${50 + view.aim.x / 2.6 * 100}%;top:${50 + view.aim.y / 2.6 * 100}%"></span>
        <span class="aim-hand" style="left:${50 + view.aim.x / 2.6 * 100}%;top:${50 + view.aim.y / 2.6 * 100}%">✋</span>
      </div>
      <p class="muted">落点半径 r=${r.toFixed(2)}——0.86 附近最稳；r&lt;0.52 砸中间，r&gt;1.20 拍偏。方向默认朝卡心。</p>
      ${meterHTML()}
      <button class="arc-btn primary" data-act="charge" ${canShoot ? '' : 'disabled'}>${view.charging ? '锁定力度（空格）' : '开始蓄力（空格）'}</button>
    </section>`;
  }

  function tableView() {
    const info = TABLE_INFO[run.table];
    const resultPanel = resultHTML();
    return `<div class="head"><div><h2>${info.title}</h2><p>${info.desc}</p></div>
      <div class="record">堆中 <b>${run.stack.length}</b> · 你拍了 <b>${run.taken.player}</b> 张 · 电脑拍了 <b>${run.taken.bot}</b> 张 · 出手 ${run.shots.player}${run.table !== 'win' ? ' / ' + run.maxShots.player : ''}${run.table === 'hundred' ? ` · 第 ${run.stackIndex + 1}/10 堆` : ''}</div></div>
      <div class="cols">
        <div class="rows">
          <section class="concrete boardwrap">${stackHTML()}</section>
          <section class="panel" id="shot-log">${shotLogHTML()}</section>
        </div>
        <aside class="rows">${run.phase === 'done' ? resultPanel : padHTML() + resultPanel}</aside>
      </div>`;
  }
  function shotLogHTML() {
    const last = view.last;
    if (!last) return `<h3>逐拍记录</h3><p class="soft">${run.rounds.length ? '看右侧结算，或继续出手。' : '还没出手。顶卡上的亮色缺口就是高分来向。'}</p>`;
    const entries = last.entries.map(e => `<span class="tag ${e.owner === 'player' ? 'gold' : e.owner === 'bot' ? 'bad' : ''}">${card(e.cardId).name}${last.by === 'player' ? (e.owner === 'bot' ? ' · 入册' : e.owner === 'player' ? ' · 收回' : '') : (e.owner === 'player' ? ' · 被拿走' : '')}</span>`).join(' ');
    return `<h3>${last.by === 'player' ? '你这一拍' : '电脑这一拍'}翻了 ${last.flips} 张 <small class="soft">${last.by === 'player' ? last.label + (last.gap && last.flips ? ' · 命中缺口' : '') : ''}</small></h3>
      <div class="row">${entries || '<span class="soft">没翻起来，卡堆没动。</span>'}</div>`;
  }
  function resultHTML() {
    if (run.phase !== 'done') return '';
    if (run.table === 'win') {
      const res = winTableResult(run);
      const title = res.winner > 0 ? '赢下赢卡桌！' : res.winner < 0 ? '这桌输了' : '平局';
      return `<section class="panel rows"><h3>${title}</h3>
        <div class="stat-row"><div class="stat"><b class="gold">${res.taken.player}</b><small>你拍走</small></div><div class="stat"><b class="gold">${res.taken.bot}</b><small>电脑拍走</small></div><div class="stat"><b class="gold">${res.stackLeft}</b><small>余卡回原主</small></div></div>
        <p class="muted">拍走的电脑卡已入册；被电脑拍走的你的卡已从卡册扣除；余卡回到各自手里。</p>
        <div class="row"><button class="arc-btn primary" data-act="leave">回到三张桌</button></div></section>`;
    }
    if (run.table === 'timed') {
      const res = timedResult(run);
      return `<section class="panel rows"><h3>限次挑战结束</h3>
        <div class="stat"><b class="gold">${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)}</b><small>翻了 ${res.flipped} 张 · 用了 ${res.shots} 拍（4/7/10 张得 1/2/3 星）</small></div>
        <div class="row"><button class="arc-btn primary" data-act="again-timed">再挑战一次</button><button class="arc-btn ghost" data-act="leave">回三张桌</button></div></section>`;
    }
    const res = hundredResult(run);
    return `<section class="panel rows"><h3>百卡挑战结束</h3>
      <div class="stat"><b class="gold">${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)}</b><small>累计翻了 ${res.flipped} / 100 张 · 用了 ${res.shots} / ${HUNDRED_SHOTS} 拍（60/85/100 得 1/2/3 星）</small></div>
      <div class="row"><button class="arc-btn primary" data-act="again-hundred">再来一次</button><button class="arc-btn ghost" data-act="leave">回三张桌</button></div></section>`;
  }

  function render() {
    cancelAnimationFrame(view.raf);
    if (!run || view.screen === 'pick') { ctx.root.innerHTML = pickView(); return; }
    ctx.root.innerHTML = tableView();
    if (view.charging) view.raf = requestAnimationFrame(updateMeter);
  }

  /* ---------- charging ---------- */
  function updateMeter() {
    if (!view.charging || !run || run.phase !== 'playing') return;
    view.raf = 0;
    view.timing = chargePosition(performance.now() - view.chargeStart);
    const bar = ctx.root.querySelector('.progressbar');
    if (bar) {
      const i = bar.querySelector('i'); if (i) i.style.width = (view.timing * 100).toFixed(1) + '%';
      const tag = bar.parentElement.querySelector('.tag');
      if (tag) { const b = chargeBand(view.timing); tag.className = 'tag ' + (b === 'perfect' ? 'gold' : b === 'good' ? 'good' : 'bad'); tag.textContent = BAND_LABEL[b] + ' · ' + (view.timing * 100).toFixed(1) + '%'; }
    }
    view.raf = requestAnimationFrame(updateMeter);
  }
  function startCharge() {
    if (!run || run.phase !== 'playing' || run.turn !== 'player' || view.busy) return;
    view.charging = true;
    view.chargeStart = performance.now();
    ctx.sfx('flip');
    render();
  }
  async function lockCharge() {
    if (!view.charging) return;
    const timing = chargePosition(performance.now() - view.chargeStart);
    cancelAnimationFrame(view.raf);
    view.charging = false; view.timing = timing; view.busy = true;
    const shot = { x: view.aim.x, y: view.aim.y, dx: -view.aim.x, dy: -view.aim.y, timing };
    await doPlayerShot(shot);
  }
  async function doPlayerShot(shot) {
    const table = run.table;
    let res;
    await ctx.tx(s => {
      run = s.campus.runs.p04.payload;
      res = playerShot(run, shot, { save: s, cards: ctx.cards, rng: Math.random });
      if (run.table === 'win' && run.phase === 'done') winTableResult(run);
      if (run.table === 'timed' && run.phase === 'done') applyTimed(s, run);
      if (run.table === 'hundred' && run.phase === 'done') applyHundred(s, run);
      s.campus.runs.p04 = { runId, rulesVersion: 1, phase: run.phase, step: run.shots.player, updatedAt: Date.now(), payload: structuredClone(run) };
      return true;
    });
    if (!res?.ok) { view.busy = false; view.timing = 0; ctx.toast(res?.reason || '出手失败'); render(); return; }
    view.last = res;
    ctx.sfx(res.flips ? 'hit' : 'land');
    view.busy = false; view.timing = 0;
    render();
    shakeIf(res.flips >= 5);
    if (run.phase === 'playing' && run.table === 'win' && run.turn === 'bot') {
      later(botTurn, 900);
    } else if (run.phase === 'done') finishRun();
  }
  async function botTurn() {
    if (!run || run.phase !== 'playing' || run.turn !== 'bot') return;
    let res;
    await ctx.tx(s => {
      run = s.campus.runs.p04.payload;
      res = botShot(run, { save: s, rng: Math.random, cards: ctx.cards });
      if (res.ok) {
        if (run.phase === 'done') winTableResult(run);
        s.campus.runs.p04 = { runId, rulesVersion: 1, phase: run.phase, step: run.shots.player, updatedAt: Date.now(), payload: structuredClone(run) };
      }
      return Boolean(res?.ok);
    });
    if (!res?.ok) return;
    view.last = res;
    ctx.sfx(res.flips ? 'hit' : 'land');
    render();
    if (run.phase === 'playing' && run.turn === 'bot') later(botTurn, 800);
    else if (run.phase === 'done') finishRun();
    else ctx.toast(res.flips ? `电脑拍了 ${res.flips} 张：${Object.entries(res.lost).map(([id, n]) => card(id).name + '×' + n).join('、') || '收回自己的卡'}` : '电脑空了拍，没翻起来');
  }
  function applyTimed(s, state) {
    const r = timedResult(state);
    const rec = s.campus.records.stack ?? {};
    if (betterTimed(rec.timedBest, r)) rec.timedBest = { flipped: r.flipped, shots: r.shots, stars: r.stars };
    s.campus.records.stack = rec;
  }
  function applyHundred(s, state) {
    const r = hundredResult(state);
    const rec = s.campus.records.stack ?? {};
    const prev = rec.hundredBest;
    if (!prev || r.flipped > prev.flipped || (r.flipped === prev.flipped && r.shots < prev.shots)) rec.hundredBest = { flipped: r.flipped, shots: r.shots, stars: r.stars };
    s.campus.records.stack = rec;
  }
  async function finishRun() {
    // one-time task stamps (P04 限次桌翻至少 4 张)
    if (run.table === 'timed') {
      const res = timedResult(run);
      if (res.flipped >= 4) {
        await ctx.tx(s => { completeTask(s, 'p04'); return true; });
      }
    }
    render();
  }
  function shakeIf(big) {
    const el = ctx.root.querySelector('.boardwrap');
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  }

  /* ---------- starting runs ---------- */
  async function startTable(kind) {
    let created;
    await ctx.tx(s => {
      let state;
      if (kind === 'win') {
        const r = createWinTable(s, ctx.cards, view.pick, Math.random);
        if (!r.ok) { ctx.toast(r.reason); return false; }
        state = r.state;
      } else if (kind === 'timed') state = createTimedChallenge(ctx.cards, Math.random);
      else state = createHundred(ctx.cards, Math.random);
      runId = newRunId(s.campus, 'p04');
      s.campus.runs.p04 = { runId, rulesVersion: 1, phase: 'playing', step: 0, table: kind, updatedAt: Date.now(), payload: structuredClone(state) };
      created = state;
      return true;
    });
    if (!created) return;
    run = created; runId = ctx.save.campus.runs.p04.runId;
    view.pick = {}; view.last = null; view.screen = 'table'; view.aim = { x: 0.86, y: 0 }; view.charging = false; view.busy = false; view.timing = 0;
    render();
  }
  async function resumeRun() {
    const saved = save().campus.runs.p04;
    if (!saved?.payload) return;
    run = saved.payload; runId = saved.runId; view.screen = 'table'; view.last = null; view.charging = false; view.busy = false; view.timing = 0; view.aim = { x: 0.86, y: 0 };
    render();
    if (run.phase === 'playing' && run.turn === 'bot') later(botTurn, 600);
  }
  async function giveUp() {
    ctx.sheet.open(`<button class="close" data-close-sheet aria-label="关闭">×</button><h2 id="arc-sheet-title">认输上一局？</h2>
      <p>确认后电脑拿走余堆；你尚在堆中的副本会计为损失，已入册的保留。已结算节点不会重发。</p>
      <div class="actions"><button class="arc-btn ghost" data-close-sheet>再想想</button><button class="arc-btn danger" data-act="confirm-giveup">确认认输</button></div>`);
  }
  async function confirmGiveUp() {
    ctx.sheet.close();
    await ctx.tx(s => {
      const saved = s.campus.runs.p04;
      if (!saved?.payload) return false;
      const state = saved.payload;
      if (state.table === 'win') {
        for (const entry of state.stack) if (entry.owner === 'player' && (s.owned[entry.cardId] ?? 0) > 0) s.owned[entry.cardId] -= 1;
        state.stack = [];
        state.phase = 'done'; state.result = -1;
        winTableResult(state);
        if (state.phase === 'done' && !state._recorded) { /* 认输记一次负场到决斗式记录里不强制 */ }
      }
      saved.phase = 'done'; saved.payload = structuredClone(state); saved.updatedAt = Date.now();
      return true;
    });
    run = null; view.screen = 'pick'; render();
    ctx.toast('已认输，余堆归电脑');
  }

  /* ---------- input ---------- */
  function aimFromEvent(event, pad) {
    const rect = pad.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width - .5) * 2.6;
    const ny = ((event.clientY - rect.top) / rect.height - .5) * 2.6;
    const r = Math.hypot(nx, ny);
    const k = r > 1.2 ? 1.2 / r : 1;
    view.aim = { x: nx * k, y: ny * k };
  }
  let dragging = false;
  ctx.root.addEventListener('pointerdown', event => {
    const pad = event.target.closest('#aim-pad');
    if (!pad) return;
    if (view.charging) return;
    dragging = true; pad.setPointerCapture?.(event.pointerId);
    aimFromEvent(event, pad); render();
  });
  ctx.root.addEventListener('pointermove', event => {
    if (!dragging) return;
    const pad = ctx.root.querySelector('#aim-pad');
    if (!pad || view.charging) return;
    aimFromEvent(event, pad);
    const dot = pad.querySelector('.aim-dot'), hand = pad.querySelector('.aim-hand');
    const l = 50 + view.aim.x / 2.6 * 100, t = 50 + view.aim.y / 2.6 * 100;
    if (dot) { dot.style.left = l + '%'; dot.style.top = t + '%'; }
    if (hand) { hand.style.left = l + '%'; hand.style.top = t + '%'; }
  });
  ctx.root.addEventListener('pointerup', () => { dragging = false; });
  ctx.root.addEventListener('pointercancel', () => { dragging = false; });

  const onKey = event => {
    if (!run || view.screen !== 'table' || run.phase !== 'playing') return;
    if (event.key === ' ' || event.key === 'Enter') {
      if (event.target.closest?.('button')) return; // let buttons work
      event.preventDefault();
      view.charging ? lockCharge() : startCharge();
    } else if (event.key.startsWith('Arrow') && !view.charging) {
      if (event.target.closest?.('input,button,a')) return;
      event.preventDefault();
      const step = .06;
      const a = { ...view.aim };
      if (event.key === 'ArrowLeft') a.x -= step;
      if (event.key === 'ArrowRight') a.x += step;
      if (event.key === 'ArrowUp') a.y -= step;
      if (event.key === 'ArrowDown') a.y += step;
      const r = Math.hypot(a.x, a.y), k = r > 1.2 ? 1.2 / r : 1;
      view.aim = { x: a.x * k, y: a.y * k };
      render();
    }
  };
  document.addEventListener('keydown', onKey);
  ctx.onInput((type, payload) => {
    if (view.screen !== 'table' || !run || run.phase !== 'playing') return;
    if (type === 'press' && payload === 'a') { view.charging ? lockCharge() : startCharge(); }
    else if (type === 'press' && payload === 'b') { if (view.charging) { view.charging = false; cancelAnimationFrame(view.raf); render(); } }
    else if (type === 'direction' && !view.charging) {
      const step = .06; const a = { ...view.aim };
      if (payload === 'left') a.x -= step; if (payload === 'right') a.x += step;
      if (payload === 'up') a.y -= step; if (payload === 'down') a.y += step;
      const r = Math.hypot(a.x, a.y), k = r > 1.2 ? 1.2 / r : 1;
      view.aim = { x: a.x * k, y: a.y * k }; render();
    }
  });
  ctx.captureInput(true);

  ctx.root.addEventListener('click', async event => {
    const pickBtn = event.target.closest('[data-pick]');
    if (pickBtn && !pickBtn.disabled) {
      const id = pickBtn.dataset.pick, s = save();
      const have = availableCopies(s, id), cur = view.pick[id] ?? 0, total = Object.values(view.pick).reduce((a, b) => a + b, 0);
      if (cur > 0) { if (cur <= 1) delete view.pick[id]; else view.pick[id] = cur - 1; }
      else if (cur < have && total < 5) view.pick[id] = 1;
      render(); return;
    }
    const startBtn = event.target.closest('[data-start]');
    if (startBtn) { startTable(startBtn.dataset.start); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'clear-pick') { view.pick = {}; render(); }
    else if (act === 'start-win') startTable('win');
    else if (act === 'resume') resumeRun();
    else if (act === 'give-up') giveUp();
    else if (act === 'confirm-giveup') confirmGiveUp();
    else if (act === 'charge') { view.charging ? lockCharge() : startCharge(); }
    else if (act === 'again-timed') startTable('timed');
    else if (act === 'again-hundred') startTable('hundred');
    else if (act === 'leave') { run = null; view.screen = 'pick'; view.last = null; render(); }
  });

  ctx.onSheetClick(event => {
    if (event.target.closest('[data-act=confirm-giveup]')) confirmGiveUp();
  });

  // resume unfinished run directly into the table
  const savedRun = save().campus.runs.p04;
  if (savedRun && savedRun.phase === 'playing' && savedRun.payload) {
    run = savedRun.payload; runId = savedRun.runId; view.screen = 'table';
    render();
    if (run.phase === 'playing' && run.turn === 'bot') later(botTurn, 700);
  } else render();

  return () => { clearTimers(); document.removeEventListener('keydown', onKey); };
}

// P05 同桌双人视图：同屏交接、轮流拍卡记分
import { chargeBand, chargePosition } from '../../game-state.mjs';
import { createMatch, currentShooter, judgeShot, shoot, roundOf, recordMatch, NAMES, isDone } from './rules.mjs';

const COLOR = { A: '蓝方', B: '橙方' };
const BAND_LABEL = { weak: '偏轻', good: '有效', perfect: '金区' };

export async function mount(ctx) {
  ctx.title('同桌双人');
  ctx._openHelp = () => ctx.help.open(`<h2>同桌双人</h2>
    <p>一块设备，借卡，不读写真实库存。选「同侧传递」或「面对面」，蓝方（同桌甲）和橙方（同桌乙）轮流用同一套拍卡输入。</p>
    <p>共 3 轮，每轮双方各拍一次，首发依次甲、乙、甲（六拍顺序：甲、乙｜乙、甲｜甲、乙）。普通翻面 1 分，金区翻面 2 分，未翻 0 分。总分相同各加拍一次，仍同分就并列（8:8 平局）。</p>
    <p>每拍结束要交接：按住准备 400ms 接手（也可点两次确认）。交接时清空上一位的指针与蓄力。结果只存本机对战纪录。</p>`);
  const state = { mode: null, match: null, stage: 'pick', aim: { x: 0.86, y: 0 }, charging: false, start: 0, timing: 0, raf: 0, last: null, hold: 0, holdTimer: null, confirm1: 0, recorded: false };

  function pickView() {
    const rec = ctx.save.campus.records.twop;
    return `<div class="head"><div><h2>同桌双人</h2><p>借卡记分，一台设备轮流拍。选个坐法：</p></div>
      <div class="record">${rec ? `已打 ${rec.played} 局 · 甲胜 ${rec.aWins} / 乙胜 ${rec.bWins} / 平 ${rec.draws}` : '还没有对战纪录'}</div></div>
      <div class="tiles">
        <button class="tile" data-mode="pass"><h3>同侧传递</h3><p>同一侧坐着，拍完把设备递给同桌。操作区保持正向。</p><span class="note">推荐两个人挨着坐</span></button>
        <button class="tile" data-mode="face"><h3>面对面</h3><p>两人对坐，轮到谁时操作区就转到谁那边（旋转 180°）。</p><span class="note">注意把设备放平</span></button>
      </div>`;
  }
  const shooter = () => (state.match ? currentShooter(state.match) : null);

  function handoffView() {
    const m = state.match;
    const who = shooter();
    const last = m.shots.at(-1);
    return `<div class="head"><div><h2>第 ${roundOf(m)} 轮${m.extra ? ' · 加赛' : ''}</h2><p>${m.extra ? '六拍打完平分，双方各加拍一次：甲先、乙后。' : '每轮双方各拍一次，首发依次甲、乙、甲。'}</p></div>
      <div class="record">蓝方 ${NAMES.A} <b>${m.scores.A}</b> ∶ <b>${m.scores.B}</b> ${NAMES.B} 橙方</div></div>
      ${last ? `<div class="banner ${last.points ? '' : 'bad'}">${COLOR[last.by]} ${NAMES[last.by]} 上一拍：${last.label} · ${last.points ? '+' + last.points + ' 分' : '0 分'}</div>` : ''}
      <section class="panel center rows" style="align-items:center">
        <span class="tag ${who === 'A' ? '' : 'gold'}" style="font-size:14px;padding:4px 14px">${COLOR[who]} · ${NAMES[who]} 接手</span>
        <p class="soft">请把设备交给 ${NAMES[who]}。清空手指、蓄力和按键后，长按下面的按钮 400ms 接手。</p>
        <button class="arc-btn primary hold-btn" data-hold
          style="min-width:min(320px,80vw);min-height:64px;touch-action:none;user-select:none;-webkit-user-select:none">
          ${state.hold ? '按住别松手… ' + Math.min(100, Math.round(state.hold / 4)) + '%' : '按住准备（' + NAMES[who] + '）'}
        </button>
        <button class="arc-btn ghost" data-act="double">不方便长按？点两次确认</button>
      </section>`;
  }

  function meter() {
    const t = state.timing, band = chargeBand(t);
    return `<div class="panel rows">
      <div class="row between"><b>蓄力时机</b><span class="tag ${state.charging ? (band === 'perfect' ? 'gold' : band === 'good' ? 'good' : 'bad') : ''}">${state.charging ? BAND_LABEL[band] + ' · ' + (t * 100).toFixed(1) + '%' : state.last ? '上一拍 ' + (state.last.points ? '+' + state.last.points + ' 分' : '0 分') : '等待开始'}</span></div>
      <div class="progressbar" style="position:relative"><i style="width:${(t * 100).toFixed(1)}%"></i>
        <span style="position:absolute;top:0;bottom:0;left:57.5%;width:10%;background:#ffe9a855;border-left:1px solid #ffe9a8;border-right:1px solid #ffe9a8"></span></div>
      <div class="row between muted"><span>偏轻 44%</span><span class="gold">金区 57.5%–67.5%</span><span>过猛 80%</span></div>
    </div>`;
  }
  function aimView() {
    const m = state.match, who = shooter();
    const r = Math.hypot(state.aim.x, state.aim.y);
    return `<div class="head"><div><h2>第 ${roundOf(m)} 轮${m.extra ? ' · 加赛' : ''}</h2><p>${COLOR[who]} ${NAMES[who]} 出手：点卡面定落点，开始蓄力，指针进金区时锁定。</p></div>
      <div class="record">蓝方 ${NAMES.A} <b>${m.scores.A}</b> ∶ <b>${m.scores.B}</b> ${NAMES.B} 橙方 · 上一拍 ${m.shots.length}/6</div></div>
      ${state.last ? `<div class="banner ${state.last.points ? '' : 'bad'}">${COLOR[state.last.by]} ${NAMES[state.last.by]}：${state.last.label} · ${state.last.points ? '+' + state.last.points + ' 分' : '0 分'}</div>` : ''}
      <div class="cols">
        <section class="concrete boardwrap center">
          <div class="aim-pad" id="aim-pad" tabindex="0" role="application" aria-label="拍卡落点 ${state.aim.x.toFixed(2)}, ${state.aim.y.toFixed(2)}">
            <svg viewBox="-1.3 -1.3 2.6 2.6" aria-hidden="true">
              <circle cx="0" cy="0" r="1.2" fill="none" stroke="#ffffff22" stroke-width=".03"/>
              <circle cx="0" cy="0" r="1.10" fill="none" stroke="#ffffff33" stroke-width=".025"/>
              <circle cx="0" cy="0" r="0.86" fill="none" stroke="#ffd16688" stroke-width=".035" stroke-dasharray=".12 .08"/>
              <circle cx="0" cy="0" r="0.52" fill="none" stroke="#ff998766" stroke-width=".025"/>
              <circle cx="0" cy="0" r=".98" fill="none" stroke="#7a8f72" stroke-width=".18" opacity=".38"/>
            </svg>
            <span class="aim-dot" style="left:${50 + state.aim.x / 2.6 * 100}%;top:${50 + state.aim.y / 2.6 * 100}%"></span>
          </div>
          <p class="muted">落点半径 r=${r.toFixed(2)}，越接近 0.86 越好；方向朝卡心。金区 57.5%–67.5%。</p>
        </section>
        <aside class="rows">
          ${meter()}
          <button class="arc-btn primary" data-act="charge" ${state.charging ? '' : ''}>${state.charging ? '锁定力度（空格）' : '开始蓄力（空格）'}</button>
          <button class="arc-btn ghost" data-act="hand-back" ${state.charging ? 'disabled' : ''}>交还给 ${NAMES[who]} 重拍？</button>
          <section class="panel"><h3>六拍记录</h3>${m.shots.length ? `<ol class="duel-log">${m.shots.map((s, i) => `<li><b>${i + 1}. ${NAMES[s.by]}</b>（${COLOR[s.by]}）· ${s.label} · ${s.points} 分</li>`).join('')}</ol>` : '<p class="soft">还没有出拍。</p>'}</section>
        </aside>
      </div>`;
  }
  function doneView() {
    const m = state.match;
    const title = m.result > 0 ? `${NAMES.A}（蓝方）胜` : m.result < 0 ? `${NAMES.B}（橙方）胜` : '并列平局';
    const rec = ctx.save.campus.records.twop;
    return `<div class="head"><div><h2>${title} · ${m.scores.A} ∶ ${m.scores.B}</h2><p>${m.shots.length} 拍${m.extra ? '（含加赛）' : ''}。只记本机对战纪录，卡册不变。</p></div>
      <div class="record">${rec ? `已打 ${rec.played} 局 · 甲胜 ${rec.aWins} / 乙胜 ${rec.bWins} / 平 ${rec.draws}` : ''}</div></div>
      <section class="panel">
        <div class="scorebars"><div class="row"><span>蓝方 ${NAMES.A}</span><div class="progressbar grow"><i style="width:${Math.min(100, m.scores.A / 12 * 100)}%"></i></div><b>${m.scores.A}</b></div>
        <div class="row"><span>橙方 ${NAMES.B}</span><div class="progressbar grow"><i style="width:${Math.min(100, m.scores.B / 12 * 100)}%;background:linear-gradient(90deg,#ffb27a,#e98a4a)"></i></div><b>${m.scores.B}</b></div></div>
        <ol class="duel-log full" style="margin-top:12px">${m.shots.map((s, i) => `<li><b>第 ${i + 1} 拍 · ${NAMES[s.by]}（${COLOR[s.by]}）</b> ${s.label}${s.perfect ? ' · 金区' : ''} · <b class="gold">${s.points} 分</b></li>`).join('')}</ol>
        <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">交换先手再来</button><button class="arc-btn ghost" data-act="pick-mode">重选坐法</button><a class="arc-btn" href="#home">回课间玩法</a></div>
      </section>`;
  }
  const turned = () => state.mode === 'face' && state.match && (state.stage === 'handoff' || state.stage === 'aim') && shooter() === 'B';
  function render() {
    let html;
    if (state.stage === 'pick') html = pickView();
    else if (state.stage === 'handoff') html = handoffView();
    else if (state.stage === 'aim') html = aimView();
    else html = doneView();
    // Face-to-face: the whole play area turns toward the player holding the device.
    ctx.root.innerHTML = `<div class="turn-wrap ${turned() ? 'flip180' : ''}">${html}</div>`;
  }

  function begin(mode) {
    state.mode = mode; state.match = createMatch(); state.stage = 'handoff'; state.last = null; state.recorded = false;
    render();
  }
  function toAim() {
    state.stage = 'aim'; state.charging = false; state.timing = 0; state.aim = { x: 0.86, y: 0 }; state.last = null;
    render();
  }
  async function finish() {
    const m = state.match;
    if (!state.recorded) {
      state.recorded = true;
      await ctx.tx(save => { recordMatch(save.campus, structuredClone(m)); return true; });
    }
    state.stage = 'done'; render();
  }
  /* charging */
  function tick() {
    if (!state.charging) return;
    state.timing = chargePosition(performance.now() - state.start);
    const bar = ctx.root.querySelector('.progressbar');
    if (bar) {
      const i = bar.querySelector('i'); if (i) i.style.width = (state.timing * 100).toFixed(1) + '%';
      const tag = bar.parentElement?.querySelector('.tag');
      if (tag) { const b = chargeBand(state.timing); tag.className = 'tag ' + (b === 'perfect' ? 'gold' : b === 'good' ? 'good' : 'bad'); tag.textContent = BAND_LABEL[b] + ' · ' + (state.timing * 100).toFixed(1) + '%'; }
    }
    state.raf = requestAnimationFrame(tick);
  }
  function startCharge() {
    if (state.stage !== 'aim') return;
    state.charging = true; state.start = performance.now(); ctx.sfx('flip');
    cancelAnimationFrame(state.raf); state.raf = requestAnimationFrame(tick);
    const btn = ctx.root.querySelector('[data-act=charge]'); if (btn) btn.textContent = '锁定力度（空格）';
  }
  function lock() {
    if (!state.charging) return;
    cancelAnimationFrame(state.raf); state.charging = false;
    const shot = { x: state.aim.x, y: state.aim.y, dx: -state.aim.x, dy: -state.aim.y, timing: state.timing };
    const res = shoot(state.match, shot);
    if (!res.ok) { ctx.toast(res.reason || '这一拍无效'); render(); return; }
    ctx.sfx(res.flip ? 'hit' : 'land');
    state.last = res;
    if (state.match.phase === 'done') finish();
    else { state.stage = 'handoff'; render(); }
  }
  /* handoff hold */
  function cancelHold() { clearTimeout(state.holdTimer); state.hold = 0; const b = ctx.root.querySelector('[data-hold]'); if (b) b.textContent = '按住准备（' + NAMES[shooter()] + '）'; }
  function startHold() {
    if (state.stage !== 'handoff' || state.hold) return;
    const started = performance.now();
    state.hold = 1;
    const upd = () => {
      if (!state.hold) return;
      state.hold = performance.now() - started + 1;
      const b = ctx.root.querySelector('[data-hold]');
      if (b) b.textContent = '按住别松手… ' + Math.min(100, Math.round(state.hold / 4)) + '%';
      if (state.hold >= 400) { state.hold = 0; clearInterval(state.holdTimer); toAim(); }
    };
    state.holdTimer = setInterval(upd, 40);
  }
  ctx.root.addEventListener('pointerdown', e => { if (e.target.closest('[data-hold]')) { e.preventDefault(); startHold(); } });
  ctx.root.addEventListener('pointerup', () => { if (state.hold) { clearInterval(state.holdTimer); cancelHold(); } });
  ctx.root.addEventListener('pointercancel', () => { if (state.hold) { clearInterval(state.holdTimer); cancelHold(); } });
  ctx.root.addEventListener('keydown', e => { if (e.target.closest?.('[data-hold]')) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); startHold(); } } });
  ctx.root.addEventListener('keyup', e => { if (e.target.closest?.('[data-hold]') && state.hold) { clearInterval(state.holdTimer); cancelHold(); } });

  let dragging = false;
  function aimAt(event, pad) {
    const rect = pad.getBoundingClientRect();
    let nx = ((event.clientX - rect.left) / rect.width - .5) * 2.6;
    let ny = ((event.clientY - rect.top) / rect.height - .5) * 2.6;
    if (turned()) { nx = -nx; ny = -ny; } // the pad is rotated 180° with the play area
    const r = Math.hypot(nx, ny), k = r > 1.2 ? 1.2 / r : 1;
    state.aim = { x: nx * k, y: ny * k };
  }
  ctx.root.addEventListener('pointerdown', event => {
    const pad = event.target.closest('#aim-pad');
    if (!pad || state.charging) return;
    dragging = true; aimAt(event, pad); render();
  });
  ctx.root.addEventListener('pointermove', event => {
    if (!dragging || state.charging) return;
    const pad = ctx.root.querySelector('#aim-pad'); if (!pad) return;
    aimAt(event, pad);
    const dot = pad.querySelector('.aim-dot');
    const l = 50 + state.aim.x / 2.6 * 100, t = 50 + state.aim.y / 2.6 * 100;
    if (dot) { dot.style.left = l + '%'; dot.style.top = t + '%'; }
  });
  ctx.root.addEventListener('pointerup', () => { dragging = false; });
  ctx.root.addEventListener('pointercancel', () => { dragging = false; });

  const keyboard = true;
  ctx.onInput((type, payload) => {
    if (state.stage !== 'aim') return;
    if (type === 'press' && payload === 'a') { state.charging ? lock() : startCharge(); }
    else if (type === 'press' && payload === 'b') { if (state.charging) { cancelAnimationFrame(state.raf); state.charging = false; render(); } }
  });
  const onKey = event => {
    if (state.stage !== 'aim') return;
    if (event.key === ' ' || event.key === 'Enter') {
      if (event.target.closest?.('button')) return;
      event.preventDefault(); state.charging ? lock() : startCharge();
    } else if (event.key.startsWith('Arrow') && !state.charging) {
      if (event.target.closest?.('input,button,a')) return;
      event.preventDefault();
      const s = .06, a = { ...state.aim };
      if (event.key === 'ArrowLeft') a.x -= s; if (event.key === 'ArrowRight') a.x += s;
      if (event.key === 'ArrowUp') a.y -= s; if (event.key === 'ArrowDown') a.y += s;
      const r = Math.hypot(a.x, a.y), k = r > 1.2 ? 1.2 / r : 1;
      state.aim = { x: a.x * k, y: a.y * k }; render();
    }
  };
  document.addEventListener('keydown', onKey);

  ctx.root.addEventListener('click', event => {
    const modeBtn = event.target.closest('[data-mode]');
    if (modeBtn) { begin(modeBtn.dataset.mode); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'charge') { state.charging ? lock() : startCharge(); }
    else if (act === 'double') {
      const now = performance.now();
      if (now - state.confirm1 < 5000) { state.confirm1 = 0; toAim(); }
      else { state.confirm1 = now; event.target.textContent = '再点一次确认（' + NAMES[shooter()] + '）'; ctx.toast('再点一次确认接手'); }
    } else if (act === 'hand-back') { render(); }
    else if (act === 'again') begin(state.mode);
    else if (act === 'pick-mode') { cancelAnimationFrame(state.raf); state.stage = 'pick'; state.match = null; render(); }
  });
  render();
  return () => { clearInterval(state.holdTimer); cancelAnimationFrame(state.raf); document.removeEventListener('keydown', onKey); };
}

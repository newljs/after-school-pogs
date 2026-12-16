// M04 圆卡保龄球视图
import { FIELD, START, MAX_DRAG, MAX_ANGLE, MIN_DRAG } from '../slingshot.mjs';
import { PINS, HIT_RADIUS, createBowling, roll, rackScore, RACKS, SHOTS_PER_RACK } from '../bowling.mjs';
import { completeTask } from '../bingo.mjs';

const pct = (v, total) => (v / total * 100).toFixed(2) + '%';
const PIN_CARDS = ['table-07', 'peashooter', 'small-classic-01', 'z-1', 'z-3', 'z-2'];

export async function mount(ctx) {
  ctx.title('圆卡保龄球');
  ctx._openHelp = () => ctx.help.open(`<h2>圆卡保龄球</h2>
    <p>沿用圆卡弹射的场地、拖拽发射和减速。远端竖起六张借卡，三排；每局 3 架，每架最多 2 发。第一发没倒的留原位，倒下的一律移出，清空提前换架。</p>
    <p><b>判定：</b>圆卡沿轨迹滑行，卡心到线段距离 ≤30 算直接命中；整条路径先算完，再按经过顺序处理连带：每个直接命中的支架会带倒它前方一排（y 小 38）且横向差 ≤30 的最近一个未倒支架（等距取发射偏向那侧，正上先左）。连带倒下的不再扩散。</p>
    <p><b>计分：</b>每个 1 分，一发全倒另 +2 分（二发清空无额外分），最高 24 分。单局 ≥10 分点亮九宫格 M04 格。</p>`);
  const state = createBowling();
  const view = { dragging: false, drag: { x: 0, y: 0 }, anim: false, ball: START, msg: '', pinsOverride: null };
  const pinCards = PIN_CARDS.map(id => ctx.card(id));

  const currentRack = () => state.rack < RACKS ? state.racks[state.rack] : null;
  function pinsState() {
    if (view.pinsOverride) return view.pinsOverride;
    const rack = currentRack();
    return rack ? rack.down : Array(6).fill(false);
  }
  function fieldHTML() {
    const down = pinsState();
    return `<div class="sling-field" id="bowl-field" style="touch-action:none">
      <svg class="band" viewBox="0 0 360 480" aria-hidden="true">
        <line x1="44" y1="0" x2="30" y2="480" stroke="#f3ead244" stroke-width="2" stroke-dasharray="10 8"/>
        <line x1="316" y1="0" x2="330" y2="480" stroke="#f3ead244" stroke-width="2" stroke-dasharray="10 8"/>
      </svg>
      <span class="ringmark" style="left:${pct(START.x, FIELD.w)};top:${pct(START.y, FIELD.h)};width:${pct(FIELD.radius * 2, FIELD.w)};height:${pct(FIELD.radius * 2, FIELD.h)};border-color:#ffffff44"></span>
      ${PINS.map((pin, i) => `<img class="pin ${down[i] ? 'down' : ''}" src="${pinCards[i].src}" alt="竖卡 ${i + 1}" draggable="false" style="left:${pct(pin.x, FIELD.w)};top:${pct(pin.y, FIELD.h)};width:${pct(HIT_RADIUS * 1.15, FIELD.w)}">`).join('')}
      ${view.dragging ? `<svg class="band" viewBox="0 0 360 480" aria-hidden="true"><line x1="${START.x}" y1="${START.y}" x2="${START.x + view.drag.x}" y2="${START.y + view.drag.y}" stroke="#ffb27a" stroke-width="3" stroke-linecap="round"/></svg>` : ''}
      <img class="fcard" id="bowl-ball" src="${ctx.card('small-classic-01').src}" alt="圆卡" draggable="false" style="left:${pct(view.ball.x, FIELD.w)};top:${pct(view.ball.y, FIELD.h)};width:${pct(FIELD.radius * 2, FIELD.w)}">
    </div>`;
  }
  function racksHTML() {
    return state.racks.map((rack, i) => `<div class="row between"><span>第 ${i + 1} 架 ${i === state.rack ? '<span class="tag gold">当前</span>' : ''}</span><b class="${rack.score ? 'gold' : 'soft'}">${i < state.rack || (i === state.rack && rack.shots) ? rackScore(rack) + ' 分' : '—'}</b>
      <span class="muted">直接 ${rack.direct} · 连带 ${rack.chained}${rack.bonus ? ' · 全倒 +2' : ''}</span></div>`).join('');
  }
  function render() {
    if (state.phase === 'done' && !view.anim) {
      const rec = ctx.save.campus.records.bowling;
      ctx.root.innerHTML = `<div class="head"><div><h2>圆卡保龄球 · 总分 ${state.total} / 24</h2><p>${state.total >= 18 ? '好球！' : state.total >= 10 ? '不错，再练练手感。' : '试试正上方 d≈95：能穿过三排。'}</p></div>
        <div class="record">${rec ? `最高 ${rec.score} / 24` : '还没有纪录'}</div></div>
        <section class="panel">
          <ol class="duel-log full">${state.racks.map((rack, i) => `<li><div class="row between"><b class="gold">第 ${i + 1} 架 · ${rackScore(rack)} 分</b><span class="muted">直接 ${rack.direct} · 连带 ${rack.chained} · 奖励 ${rack.bonus}</span></div></li>`).join('')}</ol>
          <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">再玩一次</button><a class="arc-btn" href="#m07">看九宫格</a></div>
        </section>`;
      return;
    }
    ctx.root.innerHTML = `<div class="head"><div><h2>圆卡保龄球</h2><p>在圆卡上向后拖再松手：撞倒远端竖着的六张借卡，一发全倒 +2。</p></div>
      <div class="record">第 <b>${Math.min(state.rack + 1, RACKS)}</b> / ${RACKS} 架 · 已得 <b>${state.total}</b> 分</div></div>
      <div class="cols">
        <section class="concrete boardwrap center">${fieldHTML()}
          <p class="muted" style="margin-top:8px">${view.msg || '六张竖卡：第 1 排 1 张、第 2 排 2 张、第 3 排 3 张。'}</p>
        </section>
        <aside class="rows"><section class="panel rows">
          <h3>三架计分</h3>${racksHTML()}
          <hr class="divider"><p class="muted">每个 1 分，一发全倒另 +2；二发清空没有额外分。</p>
        </section></aside>
      </div>`;
  }
  function animateRoll(res, angle, d) {
    const rad = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angle)) * Math.PI / 180;
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
    const travel = res.path.travel;
    const v = 8 * Math.min(MAX_DRAG, d), a = 800;
    const T = travel >= v * v / (2 * a) ? v / a : (v - Math.sqrt(Math.max(0, v * v - 2 * a * travel))) / a;
    const t0 = performance.now();
    view.anim = true;
    view.pinsOverride = state.racks[res.rack].down;
    render();
    const loop = now => {
      const t = Math.min(T, (now - t0) / 1000);
      const s = Math.min(travel, v * t - .5 * a * t * t);
      view.ball = { x: START.x + dir.x * s, y: START.y + dir.y * s };
      const el = ctx.root.querySelector('#bowl-ball');
      if (el) { el.style.left = pct(view.ball.x, FIELD.w); el.style.top = pct(view.ball.y, FIELD.h); }
      if (t < T) requestAnimationFrame(loop);
      else {
        view.anim = false;
        ctx.sfx(res.newPins ? 'hit' : 'land');
        if (state.phase === 'done') { finish(res); }
        else {
          setTimeout(() => { view.pinsOverride = null; view.ball = START; view.dragging = false; render(); }, 700);
        }
      }
    };
    requestAnimationFrame(loop);
  }
  async function finish(res) {
    const rec = ctx.save.campus.records.bowling;
    await ctx.tx(save => {
      if (!rec || state.total > rec.score) save.campus.records.bowling = { score: state.total };
      if (state.total >= 10) completeTask(save, 'm04');
      return true;
    });
    ctx.sfx(state.total >= 10 ? 'perfect' : 'land');
    view.msg = ''; view.pinsOverride = null; view.ball = START;
    render();
  }
  function launch(angle, d) {
    const res = roll(state, angle, d);
    if (!res.ok) return;
    view.msg = `上一发：撞倒 ${res.newPins} 张${res.bonus ? '（一发全倒 +2）' : ''}，得 ${res.shotScore} 分`;
    view.dragging = false; view.drag = { x: 0, y: 0 };
    animateRoll(res, angle, d);
  }
  let startPt = null, rect = null;
  ctx.root.addEventListener('pointerdown', event => {
    const field = event.target.closest('#bowl-field');
    if (!field || view.anim || state.phase !== 'aim') return;
    rect = field.getBoundingClientRect();
    startPt = { x: event.clientX, y: event.clientY };
    field.setPointerCapture?.(event.pointerId);
    view.dragging = true; view.drag = { x: 0, y: 0 };
  });
  ctx.root.addEventListener('pointermove', event => {
    if (!view.dragging || !rect) return;
    const scale = FIELD.w / rect.width;
    let dx = (event.clientX - startPt.x) * scale, dy = (event.clientY - startPt.y) * scale;
    const d = Math.hypot(dx, dy);
    if (d > MAX_DRAG) { dx = dx / d * MAX_DRAG; dy = dy / d * MAX_DRAG; }
    view.drag = { x: dx, y: dy };
    render();
  });
  const release = () => {
    if (!view.dragging) return;
    view.dragging = false;
    const dx = view.drag.x, dy = view.drag.y, d = Math.hypot(dx, dy);
    view.drag = { x: 0, y: 0 };
    if (d < MIN_DRAG) { render(); return; }
    let deg = Math.atan2(-dx, dy) * 180 / Math.PI;
    if (deg === 0) deg = 0;
    deg = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, deg));
    launch(deg, Math.min(MAX_DRAG, d));
  };
  ctx.root.addEventListener('pointerup', release);
  ctx.root.addEventListener('pointercancel', () => { view.dragging = false; view.drag = { x: 0, y: 0 }; view.anim = false; view.ball = START; render(); });
  let kAngle = 0, kD = 65;
  const onKey = event => {
    if (state.phase !== 'aim' || view.anim || view.dragging) return;
    if (event.key === 'ArrowLeft') { kAngle = Math.max(-MAX_ANGLE, kAngle - 1); event.preventDefault(); ctx.toast(`角度 ${kAngle}° · 力度 ${kD}`); }
    else if (event.key === 'ArrowRight') { kAngle = Math.min(MAX_ANGLE, kAngle + 1); event.preventDefault(); ctx.toast(`角度 ${kAngle}° · 力度 ${kD}`); }
    else if (event.key === 'ArrowUp') { kD = Math.min(100, kD + 1); event.preventDefault(); ctx.toast(`角度 ${kAngle}° · 力度 ${kD}`); }
    else if (event.key === 'ArrowDown') { kD = Math.max(0, kD - 1); event.preventDefault(); ctx.toast(`角度 ${kAngle}° · 力度 ${kD}`); }
    else if (event.key === ' ' || event.key === 'Enter') { if (event.target.closest?.('button,a')) return; event.preventDefault(); launch(kAngle, kD); }
  };
  document.addEventListener('keydown', onKey);
  ctx.onInput((type, payload) => {
    if (state.phase !== 'aim' || view.anim) return;
    if (type === 'press' && payload === 'a') launch(kAngle, kD);
    if (type === 'direction') {
      if (payload === 'left') kAngle = Math.max(-MAX_ANGLE, kAngle - 1);
      if (payload === 'right') kAngle = Math.min(MAX_ANGLE, kAngle + 1);
      if (payload === 'up') kD = Math.min(100, kD + 1);
      if (payload === 'down') kD = Math.max(0, kD - 1);
    }
  });
  ctx.root.addEventListener('click', event => {
    if (event.target.closest('[data-act=again]')) {
      Object.assign(state, createBowling());
      view.msg = ''; view.pinsOverride = null; view.ball = START; view.anim = false; kAngle = 0; kD = 65; render();
    }
  });
  render();
  return () => document.removeEventListener('keydown', onKey);
}

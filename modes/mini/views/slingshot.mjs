// M03 圆卡弹射视图
import { FIELD, START, TARGETS, createSling, fire, aimFromDrag, MAX_ANGLE, MAX_DRAG } from '../slingshot.mjs';
import { completeTask } from '../bingo.mjs';

const pct = (v, total) => (v / total * 100).toFixed(2) + '%';

export async function mount(ctx) {
  ctx.title('圆卡弹射');
  ctx._openHelp = () => ctx.help.open(`<h2>圆卡弹射</h2>
    <p>纵向水泥地，底端一张圆卡，远处白、黄、红三层同心粉笔圈，左侧挂五枚拍数签。在圆卡上<b>向后拖</b>，松手弹出：拖的方向反过来就是弹出方向，方向限制在正上方左右 35°。</p>
    <p>拖距 d 限制 0～100，初速 v＝8d，匀减速 a＝800，滑行距离 v²/(2a)。碰边停在内缩 16 的边界，不反弹。拖距小于 5 取消。</p>
    <p>卡心距靶心 ≤12 得 10 分，≤30 得 5 分，≤54 得 2 分，其他 0 分。五发最高 50 分，单局 ≥20 分点亮九宫格 M03 格。</p>
    <p>键盘也能玩：方向键左右调角度（每次 1°）、上下调力度（每次 1），空格弹出。</p>`);
  const state = createSling();
  const view = { dragging: false, drag: { x: 0, y: 0 }, anim: null, last: null, pos: null };
  const cardId = 'table-07';
  const c = () => ctx.card(cardId);

  function fieldHTML() {
    const target = TARGETS[state.shot] ?? TARGETS[TARGETS.length - 1];
    const rings = [[54, '#f3ead2aa', 'dashed'], [30, '#ffd166cc', 'dashed'], [12, '#ff8f7acc', 'solid']];
    const pos = view.pos ?? START;
    const dragAngle = view.dragging ? Math.atan2(-view.drag.x, view.drag.y) * 180 / Math.PI : 0;
    const dragD = view.dragging ? Math.hypot(view.drag.x, view.drag.y) : 0;
    return `<div class="sling-field" id="sling-field" style="touch-action:none">
      ${TARGETS.map((t, i) => `<span class="ringmark" style="left:${pct(t.x, FIELD.w)};top:${pct(t.y, FIELD.h)};width:${pct(100, FIELD.w)};height:${pct(100, FIELD.h)};border-color:${i === state.shot ? '#ffd166cc' : '#f3ead244'}" data-ring="${i}"></span>`).join('')}
      ${rings.map(([r, col, dash]) => `<span class="ringmark ${state.shot === 0 && r === 54 ? 'in' : ''}" style="left:${pct(target.x, FIELD.w)};top:${pct(target.y, FIELD.h)};width:${pct(r * 2, FIELD.w)};height:${pct(r * 2, FIELD.h)};border-color:${col};border-style:${dash}"></span>`).join('')}
      ${view.dragging ? `<svg class="band" viewBox="0 0 360 480" aria-hidden="true"><line x1="${START.x}" y1="${START.y}" x2="${START.x + view.drag.x}" y2="${START.y + view.drag.y}" stroke="#ffb27a" stroke-width="3" stroke-linecap="round"/><circle cx="${START.x + view.drag.x}" cy="${START.y + view.drag.y}" r="5" fill="#ffb27a"/></svg>` : ''}
      <img class="fcard" id="sling-card" src="${c().src}" alt="圆卡" draggable="false" style="left:${pct(pos.x, FIELD.w)};top:${pct(pos.y, FIELD.h)};width:${pct(FIELD.radius * 2, FIELD.w)}">
      ${view.dragging && dragD > 0 ? `<span class="muted" style="position:absolute;left:8px;top:8px;font-size:12px">角度 ${dragAngle.toFixed(0)}° · 力度 ${Math.min(100, Math.round(dragD)).toString()}</span>` : ''}
    </div>`;
  }
  function render() {
    if (state.phase === 'done' && !view.anim) {
      const rec = ctx.save.campus.records.sling;
      const r0 = state.results.slice(-5);
      ctx.root.innerHTML = `<div class="head"><div><h2>圆卡弹射 · 总分 ${state.total} / 50</h2><p>${state.total >= 40 ? '手感很稳！' : state.total >= 20 ? '还不错，再试试更准的力度。' : '记住：正上方拖 d≈87 会落在第一环心（2.76）。'}</p></div>
        <div class="record">${rec ? `最高 ${rec.score} / 50` : '还没有纪录'}</div></div>
        <section class="panel">
          <ol class="duel-log full">${r0.map(r => `<li><div class="row between"><b class="gold">第 ${r.shot + 1} 发</b><span class="tag ${r.points ? 'good' : ''}">${r.points} 分</span></div><div>落点 (${r.outcome.x.toFixed(1)}, ${r.outcome.y.toFixed(1)}) · 距靶心 ${r.dist.toFixed(1)}</div></li>`).join('')}</ol>
          <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">再玩一次</button><a class="arc-btn" href="#m07">看九宫格</a></div>
        </section>`;
      return;
    }
    ctx.root.innerHTML = `<div class="head"><div><h2>圆卡弹射</h2><p>在圆卡上向后拖，松手弹出；方向限制在正上方左右 35°，拖距 0～100。</p></div>
      <div class="record">第 <b>${Math.min(state.shot + 1, 5)}</b> / 5 发 · 已得 <b>${state.total}</b> 分</div></div>
      <div class="cols">
        <section class="concrete boardwrap center">${fieldHTML()}
          <p class="muted" style="margin-top:8px">${view.last ? `上一发：${view.last.points ? '+' + view.last.points + ' 分' : '0 分'}（距靶心 ${view.last.dist.toFixed(1)}）` : '靶心在亮色白圈中央；五发的靶心位置各不相同。'}</p>
        </section>
        <aside class="rows">
          <section class="panel rows">
            <h3>五枚拍数签</h3>
            ${TARGETS.map((t, i) => { const r = state.results[i]; return `<div class="row between"><span>第 ${i + 1} 发 ${i === state.shot ? '<span class="tag gold">当前</span>' : ''}</span><b class="${r ? (r.points ? 'gold' : 'soft') : 'soft'}">${r ? r.points + ' 分' : '—'}</b></div>`; }).join('')}
            <hr class="divider">
            <p class="muted">键盘：←→ 调角度（±35°），↑↓ 调力度（0～100），空格弹出。</p>
            ${view.dragging ? `<p class="gold">向后拖 ${Math.hypot(view.drag.x, view.drag.y).toFixed(0)} · 方向角 ${(Math.atan2(-view.drag.x, view.drag.y) * 180 / Math.PI).toFixed(0)}°</p>` : ''}
          </section>
        </aside>
      </div>`;
  }
  function launch(angle, d) {
    const res = fire(state, angle, d);
    if (!res.ok) return;
    ctx.sfx('hit');
    view.last = res; view.dragging = false; view.drag = { x: 0, y: 0 };
    const rad = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angle)) * Math.PI / 180;
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
    const v = 8 * Math.min(MAX_DRAG, d), a = 800, travel = res.outcome.travel;
    const disc = Math.min(v * v / (2 * a), travel);
    const T = disc >= v * v / (2 * a) ? v / a : (v - Math.sqrt(Math.max(0, v * v - 2 * a * travel))) / a;
    const t0 = performance.now();
    view.anim = true;
    render();
    const loop = now => {
      const t = Math.min(T, (now - t0) / 1000);
      const s = Math.min(travel, v * t - .5 * a * t * t);
      view.pos = { x: START.x + dir.x * s, y: START.y + dir.y * s };
      const el = ctx.root.querySelector('#sling-card');
      if (el) { el.style.left = pct(view.pos.x, FIELD.w); el.style.top = pct(view.pos.y, FIELD.h); }
      if (t < T) requestAnimationFrame(loop);
      else {
        view.anim = false; view.pos = res.outcome;
        if (state.phase === 'done') finish();
        else render();
      }
    };
    requestAnimationFrame(loop);
  }
  async function finish() {
    const rec = ctx.save.campus.records.sling;
    await ctx.tx(save => {
      if (!rec || state.total > rec.score) save.campus.records.sling = { score: state.total };
      if (state.total >= 20) completeTask(save, 'm03');
      return true;
    });
    ctx.sfx(state.total >= 20 ? 'perfect' : 'land');
    render();
  }
  // drag input
  let startPt = null, fieldRect = null;
  ctx.root.addEventListener('pointerdown', event => {
    const field = event.target.closest('#sling-field');
    if (!field || view.anim || state.phase !== 'aim') return;
    fieldRect = field.getBoundingClientRect();
    startPt = { x: event.clientX, y: event.clientY };
    field.setPointerCapture?.(event.pointerId);
    view.dragging = true;
    view.drag = { x: 0, y: 0 };
  });
  ctx.root.addEventListener('pointermove', event => {
    if (!view.dragging || !fieldRect) return;
    const scale = FIELD.w / fieldRect.width;
    let dx = (event.clientX - startPt.x) * scale, dy = (event.clientY - startPt.y) * scale;
    const d = Math.hypot(dx, dy);
    if (d > MAX_DRAG) { dx = dx / d * MAX_DRAG; dy = dy / d * MAX_DRAG; }
    view.drag = { x: dx, y: dy };
    render();
  });
  const release = event => {
    if (!view.dragging) return;
    view.dragging = false;
    const aim = aimFromDrag(view.drag.x, view.drag.y);
    view.drag = { x: 0, y: 0 };
    if (aim.cancel) { render(); return; }
    launch(aim.angle, aim.d);
  };
  ctx.root.addEventListener('pointerup', release);
  ctx.root.addEventListener('pointercancel', () => { view.dragging = false; view.drag = { x: 0, y: 0 }; view.anim = false; view.pos = START; render(); });

  // keyboard fine tuning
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
      state.shot = 0; state.results = []; state.total = 0; state.phase = 'aim';
      view.last = null; view.pos = null; kAngle = 0; kD = 65; render();
    }
  });
  render();
  return () => document.removeEventListener('keydown', onKey);
}

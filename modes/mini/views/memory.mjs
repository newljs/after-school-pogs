// M01 翻翻乐视图
import { createMemory, beginMemory, flipCard, closeMismatch, tick, memoryResult, betterMemory, LIMIT_MS, PREVIEW_MS, PAIRS } from '../memory.mjs';
import { completeTask } from '../bingo.mjs';

export async function mount(ctx) {
  ctx.title('翻翻乐');
  ctx._openHelp = () => ctx.help.open(`<h2>翻翻乐</h2>
    <p>课桌中央一张 4×4 的作业纸，16 张银背圆卡。先明牌 2 秒，再统一盖下开始计时。</p>
    <p>一次翻两张不同的未配对卡，第二张翻开才算 1 次。相同锁定保留，不同 650ms 后盖回，期间不能翻第三张。点同一张不耗次数。</p>
    <p>找到 8 对获胜，满 90 秒未完成则结束。纪录先比次数少，再比耗时短。单局 90 秒内找齐 8 对点亮九宫格的 M01 格。</p>`);
  let game = createMemory(ctx.cards, Math.random);
  let previewTimer = 0, mismatchTimer = 0, raf = 0, phase = 'preview', started = 0, finished = null;
  const card = id => ctx.card(id);

  function stopTimers() { clearTimeout(previewTimer); clearTimeout(mismatchTimer); cancelAnimationFrame(raf); }
  function startPreview() {
    stopTimers();
    game = createMemory(ctx.cards, Math.random);
    previewTimer = setTimeout(() => {
      beginMemory(game, performance.now());
      render();
      const loop = () => {
        if (game.phase === 'playing') {
          tick(game, performance.now());
          updateTimer();
          if (game.phase === 'playing') raf = requestAnimationFrame(loop);
          else finish();
        }
      };
      raf = requestAnimationFrame(loop);
    }, PREVIEW_MS);
  }
  function updateTimer() {
    const el = ctx.root.querySelector('#mem-bar'); if (!el) return;
    const left = game.startedAt == null ? LIMIT_MS : Math.max(0, LIMIT_MS - (performance.now() - game.startedAt));
    el.style.width = (left / LIMIT_MS * 100).toFixed(1) + '%';
    const t = ctx.root.querySelector('#mem-time'); if (t) t.textContent = (left / 1000).toFixed(1) + ' 秒';
  }
  async function finish() {
    cancelAnimationFrame(raf); clearTimeout(mismatchTimer);
    const res = memoryResult(game);
    if (res.win) {
      const rec = ctx.save.campus.records.memory;
      const next = { moves: res.moves, ms: res.ms, win: true };
      const better = betterMemory(rec, next);
      await ctx.tx(save => {
        if (better) save.campus.records.memory = next;
        if (res.moves <= 90 && res.ms <= LIMIT_MS) completeTask(save, 'm01');
        return true;
      });
      ctx.sfx('perfect');
    } else {
      ctx.sfx('land');
    }
    phase = 'done'; render();
  }
  function clickCard(index) {
    if (game.phase !== 'playing' || mismatchTimer) return;
    const res = flipCard(game, index, performance.now());
    if (!res.ok) return;
    ctx.sfx('flip');
    render();
    if (res.match === false) {
      mismatchTimer = setTimeout(() => { closeMismatch(game); mismatchTimer = 0; render(); }, 650);
    } else if (res.done) {
      finish();
    }
  }
  function gridView() {
    return `<div class="mem-grid ${game.phase === 'preview' ? 'show-all' : ''}">${game.deck.map((c, i) => {
      const face = game.phase === 'preview' ? true : (game.up.includes(i) || game.matched[i]);
      const cd = card(c.cardId);
      return `<button class="mem-card ${face ? 'face' : ''} ${game.matched[i] ? 'matched' : ''}" data-index="${i}" ${game.matched[i] || game.phase !== 'playing' ? 'disabled' : ''} aria-label="${face ? cd.name : '银背圆卡 第 ' + (i + 1) + ' 张'}${game.matched[i] ? ' 已配对' : ''}">
        <img src="${face ? cd.src : ctx.backSrc}" alt="" draggable="false">
        ${game.matched[i] ? '<i class="mem-check">✓</i>' : ''}
      </button>`;
    }).join('')}</div>`;
  }
  function render() {
    const res = memoryResult(game);
    if (phase === 'done' || game.phase === 'done') {
      const rec = ctx.save.campus.records.memory;
      ctx.root.innerHTML = `<div class="head"><div><h2>翻翻乐 · ${res.win ? '全部配对成功！' : '时间到'}</h2><p>${res.win ? `用 ${res.moves} 次翻牌找到 8 对，耗时 ${(res.ms / 1000).toFixed(1)} 秒。` : `90 秒到了，找到 ${game.matched.filter(Boolean).length / 2} / 8 对。没找到的对子已经翻开给你看。`}</p></div>
        <div class="record">${rec?.win ? `最佳 ${rec.moves} 次 · ${(rec.ms / 1000).toFixed(1)} 秒` : '还没有通关纪录'}</div></div>
        <section class="panel rows">
          <div class="stat-row center" style="justify-content:center"><div class="stat"><b>${game.moves}</b><small>翻牌次数</small></div><div class="stat"><b>${game.matched.filter(Boolean).length / 2} / 8</b><small>已配对</small></div></div>
          ${gridView()}
          <div class="row" style="justify-content:center"><button class="arc-btn primary" data-act="again">再玩一次</button><a class="arc-btn" href="#m07">看九宫格</a></div>
        </section>`;
      return;
    }
    ctx.root.innerHTML = `<div class="head"><div><h2>翻翻乐</h2><p>两秒明牌后统一盖下：记住位置，用最少的次数找齐 8 对。</p></div>
      <div class="record">找到 <b>${game.matched.filter(Boolean).length / 2}</b> / ${PAIRS} 对 · 已翻 <b>${game.moves}</b> 次</div></div>
      <section class="panel">
        <div class="row between" style="margin-bottom:10px"><span class="muted">${game.phase === 'preview' ? '明牌中，记住每张卡的位置…' : '点两张不同的卡翻面'}</span>
          <span class="row"><span class="timer" id="mem-time">90.0 秒</span></span></div>
        <div class="progressbar" style="margin-bottom:12px"><i id="mem-bar" style="width:100%"></i></div>
        ${gridView()}
      </section>`;
    updateTimer();
  }
  ctx.root.addEventListener('click', event => {
    const btn = event.target.closest('[data-index]');
    if (btn && !btn.disabled) { clickCard(Number(btn.dataset.index)); return; }
    if (event.target.closest('[data-act=again]')) { phase = 'preview'; startPreview(); render(); }
  });
  startPreview();
  render();
  return () => stopTimers();
}

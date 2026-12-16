// M05 抢拍大战视图
import { createReaction, startRound, judgeRound, judgeVersus, validMedian, rerollRound, ROUNDS, MAX_REACTION } from '../reaction.mjs';
import { completeTask } from '../bingo.mjs';

export async function mount(ctx) {
  ctx.title('抢拍大战');
  ctx._openHelp = () => ctx.help.open(`<h2>抢拍大战</h2>
    <p>课桌中央一枚大圆卡，上方是一只校铃。等「等一等」变成绿色和铃声、屏幕上出现「拍！」时再出手。</p>
    <p>五轮。每轮等待 1200～3600 毫秒（随机），电脑每轮预先取 280～520 毫秒。你更快得 1 分，等时各不得分，电脑更快电脑得 1 分。抢跑或超过 1200 毫秒算本轮败。</p>
    <p>双人选项：左右两个触区（键盘 F / J），双方互相独立，先抢跑的人判负。</p>
    <p>切到后台本轮作废：回来重新准备并重抽延迟，不计纪录。全部抢跑显示「暂无有效成绩」。对电脑单局赢至少 3 轮点亮九宫格 M05 格。</p>`);
  const state = { mode: 'cpu', game: null, stage: 'ready', signalAt: 0, waitAt: 0, waitTimer: 0, timeoutTimer: 0, lastMsg: '', pressed: {} };
  let round = 0;
  const clearTimers = () => { clearTimeout(state.waitTimer); clearTimeout(state.timeoutTimer); };
  function pickView() {
    const rec = ctx.save.campus.records.reaction;
    return `<div class="head"><div><h2>抢拍大战</h2><p>看到「拍！」再出手，比电脑快才得分。抢跑算输。</p></div>
      <div class="record">${rec ? `对电脑已赢 ${rec.wins} 局 · 获胜轮数 ${rec.roundWins ?? 0} · 有效反应中位 ${rec.median ?? '—'} ms` : '还没有纪录'}</div></div>
      <div class="tiles">
        <button class="tile" data-mode="cpu"><h3>单人 · 对电脑</h3><p>五轮，和电脑比谁先拍到信号。</p><span class="note">空格 / 回车 / 点触区 拍</span></button>
        <button class="tile" data-mode="two"><h3>双人 · 同桌抢拍</h3><p>左边 F、右边 J（或点左右触区），互相独立。</p><span class="note">先抢跑的人判负</span></button>
      </div>`;
  }
  function gameView() {
    const g = state.game;
    const two = state.mode === 'two';
    const signal = state.stage === 'signal';
    const waiting = state.stage === 'waiting';
    return `<div class="head"><div><h2>第 ${Math.min(g.index + 1, ROUNDS)} / ${ROUNDS} 轮</h2><p>${two ? '左边是蓝方（F），右边是橙方（J）。' : '等「等一等」变成「拍！」再出手。'}</p></div>
      <div class="record">${two ? `蓝方 <b>${g.points.player ?? 0}</b> ∶ <b>${g.points.cpu ?? 0}</b> 橙方` : `你 <b>${g.points.player}</b> ∶ <b>${g.points.cpu}</b> 电脑`}</div></div>
      <section class="panel rows center" style="align-items:center">
        <div class="react-pad ${signal ? 'go' : waiting ? 'wait' : ''} ${two ? 'two' : ''}" id="react-pad" role="button" tabindex="0" aria-label="${signal ? '拍！' : waiting ? '等一等' : '准备'}">
          ${two ? `<div class="react-zone left"><b>蓝方</b><span>${signal ? '拍！' : waiting ? '等…' : '准备'}</span><small>F 键 / 点这里</small></div>
            <div class="react-zone right"><b>橙方</b><span>${signal ? '拍！' : waiting ? '等…' : '准备'}</span><small>J 键 / 点这里</small></div>`
            : `<span class="react-bell" aria-hidden="true">🔔</span>
               <b class="react-word">${signal ? '拍！' : waiting ? '等一等' : state.stage === 'ready' ? '准备好了吗？' : '…'}</b>
               <small>${signal ? '现在！' : waiting ? '还没到，别抢跑' : '点下面的按钮开始本轮'}</small>`}
        </div>
        ${state.lastMsg ? `<div class="banner ${state.lastMsg.tone || ''}">${state.lastMsg.text}</div>` : ''}
        ${state.stage === 'ready' ? `<button class="arc-btn primary" data-act="start-round">${two ? '双方准备好，开始本轮' : '我准备好了 · 开始本轮'}</button>` : ''}
        ${state.stage === 'signal' && two ? '<p class="muted">谁先拍到「拍！」谁得分。</p>' : ''}
        ${state.stage === 'done' ? '' : `<p class="muted">五轮已进行 ${g.log.length} 轮</p>`}
      </section>
      ${g.log.length ? `<section class="panel" style="margin-top:12px"><h3>本轮结果</h3><ol class="duel-log full">${g.log.map(r => `<li><b>第 ${r.round} 轮</b> · ${r.outcome === 'early' ? '抢跑' : r.outcome === 'timeout' ? '超时' : r.outcome === 'win' ? '你更快' : r.outcome === 'lose' ? '电脑更快' : '同时'} · ${r.player != null ? '你 ' + Math.max(0, r.player) + ' ms' : '你 —'} / 电脑 ${r.cpu} ms</li>`).join('')}</ol></section>` : ''}`;
  }
  function render() {
    if (state.stage === 'pick') { ctx.root.innerHTML = pickView(); return; }
    if (state.stage === 'done') {
      const g = state.game;
      const rec = ctx.save.campus.records.reaction;
      const median = validMedian(g.log);
      const title = state.mode === 'two' ? (g.points.player > g.points.cpu ? '蓝方胜' : g.points.cpu > g.points.player ? '橙方胜' : '平局') : g.result > 0 ? '你赢了！' : g.result < 0 ? '电脑赢了' : '平局';
      ctx.root.innerHTML = `<div class="head"><div><h2>${title} · ${g.points.player} ∶ ${g.points.cpu}</h2><p>${median == null ? '暂无有效成绩（全部抢跑或超时）。' : '有效反应中位数：' + median + ' ms。'}</p></div>
        <div class="record">${rec ? `对电脑已赢 ${rec.wins} 局 · 获胜轮数 ${rec.roundWins ?? 0} · 中位 ${rec.median ?? '—'} ms` : ''}</div></div>
        <section class="panel">
          <ol class="duel-log full">${g.log.map(r => `<li><b>第 ${r.round} 轮</b> · ${r.outcome === 'early' ? '抢跑' : r.outcome === 'timeout' ? '超时' : r.outcome === 'win' ? (state.mode === 'two' ? '蓝方更快' : '你更快') : r.outcome === 'lose' ? (state.mode === 'two' ? '橙方更快' : '电脑更快') : '同时'} · ${r.player != null ? '蓝/你 ' + Math.max(0, r.player) + ' ms' : '蓝/你 —'} / 橙/电脑 ${r.cpu} ms</li>`).join('')}</ol>
          <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">再抢五轮</button><button class="arc-btn ghost" data-act="pick">换模式</button><a class="arc-btn" href="#m07">看九宫格</a></div>
        </section>`;
      return;
    }
    ctx.root.innerHTML = gameView();
  }
  function chooseMode(mode) {
    state.mode = mode;
    state.game = createReaction(Math.random, mode);
    if (mode === 'two') state.game.points = { player: 0, cpu: 0 };
    state.stage = 'ready'; state.lastMsg = ''; state.pressed = {};
    render();
  }
  function beginRound() {
    const g = state.game;
    if (g.index >= ROUNDS) { finish(); return; }
    state.stage = 'waiting'; state.lastMsg = ''; state.pressed = {};
    ctx.captureInput(false);
    const delay = startRound(g, Math.random);
    render();
    state.waitAt = performance.now();
    clearTimers();
    state.waitTimer = setTimeout(() => {
      state.stage = 'signal';
      state.signalAt = performance.now();
      ctx.sfx('flip');
      render();
      state.timeoutTimer = setTimeout(() => {
        if (state.stage !== 'signal') return;
        if (state.mode === 'two') finishVersus(null, null);
        else recordJudge(null);
      }, MAX_REACTION + 60);
    }, delay);
  }
  function press(zone = null) {
    const g = state.game;
    if (state.stage === 'waiting') {
      // 抢跑
      clearTimers();
      if (state.mode === 'two') {
        const who = zone ?? 'a';
        state.lastMsg = { text: (who === 'a' ? '蓝方' : '橙方') + '抢跑了，本轮判负！', tone: 'bad' };
        g.points[who === 'a' ? 'cpu' : 'player'] += 1; // 蓝方 = player, 橙方 = cpu 槽
        finishVersus({ [who]: true });
      } else {
        recordJudge(-(performance.now() - state.waitAt) / 1000 - 1);
      }
      return;
    }
    if (state.stage !== 'signal') return;
    const reaction = Math.round(performance.now() - state.signalAt);
    if (state.mode === 'two') {
      clearTimers();
      const who = zone ?? 'a';
      g.points.player += who === 'a' ? 1 : 0;
      g.points.cpu += who === 'b' ? 1 : 0;
      state.lastMsg = { text: (who === 'a' ? '蓝方' : '橙方') + '先拍到！' + reaction + ' ms', tone: '' };
      g.log.push({ round: g.index + 1, outcome: who === 'a' ? 'win' : 'lose', player: who === 'a' ? reaction : null, cpu: who === 'b' ? reaction : null });
      g.index += 1;
      nextOrDone();
    } else recordJudge(reaction);
  }
  function recordJudge(reaction) {
    const g = state.game;
    const res = judgeRound(g, reaction);
    if (!res.ok) return;
    const tone = res.outcome === 'win' ? '' : 'bad';
    const text = res.outcome === 'win' ? `你更快：${res.player} ms 对 ${res.cpu} ms，+1 分` :
      res.outcome === 'lose' ? `电脑更快：你 ${res.player} ms 对 ${res.cpu} ms` :
      res.outcome === 'tie' ? `同时按下：都是 ${res.player} ms，各不得分` :
      res.outcome === 'early' ? '抢跑了，本轮判负！看清「拍！」再出手' :
      `超过 ${MAX_REACTION} ms，本轮判负`;
    state.lastMsg = { text, tone };
    if (res.done) finish(); else nextOrDone();
  }
  function finishVersus() {
    const g = state.game;
    g.index += 1;
    if (g.index >= ROUNDS) { g.phase = 'done'; g.result = Math.sign(g.points.player - g.points.cpu); finish(); return; }
    nextOrDone();
  }
  function nextOrDone() {
    const g = state.game;
    if (g.index >= ROUNDS) { finish(); return; }
    state.stage = 'ready';
    render();
  }
  async function finish() {
    const g = state.game;
    g.phase = 'done';
    state.stage = 'done';
    if (state.mode === 'cpu') {
      const median = validMedian(g.log);
      const won = g.result > 0;
      const rec = ctx.save.campus.records.reaction ?? { wins: 0, roundWins: 0, median: null };
      await ctx.tx(save => {
        rec.wins = (rec.wins ?? 0) + (won ? 1 : 0);
        rec.roundWins = (rec.roundWins ?? 0) + g.points.player;
        if (median != null) rec.median = median;
        save.campus.records.reaction = rec;
        if (g.points.player >= 3) completeTask(save, 'm05');
        return true;
      });
      ctx.sfx(won ? 'perfect' : 'land');
    }
    render();
  }
  /* input */
  const onKey = event => {
    if (state.stage === 'ready') {
      if (event.key === ' ' || event.key === 'Enter') { if (event.target.closest?.('button,a')) return; event.preventDefault(); beginRound(); }
      return;
    }
    if (state.stage === 'waiting' || state.stage === 'signal') {
      if (state.mode === 'two') {
        if (event.key === 'f' || event.key === 'F') { event.preventDefault(); press('a'); }
        if (event.key === 'j' || event.key === 'J') { event.preventDefault(); press('b'); }
      } else if (event.key === ' ' || event.key === 'Enter') {
        if (event.target.closest?.('button')) return;
        event.preventDefault();
        if (!event.repeat) press();
      }
    }
  };
  const onDown = event => {
    const pad = event.target.closest('#react-pad');
    const btn = event.target.closest('[data-act=start-round]');
    if (btn) return;
    if (!pad) return;
    if (state.stage === 'waiting' || state.stage === 'signal') {
      event.preventDefault();
      if (state.mode === 'two') {
        const rect = pad.getBoundingClientRect();
        press(event.clientX < rect.left + rect.width / 2 ? 'a' : 'b');
      } else press();
    } else if (state.stage === 'ready') {
      event.preventDefault(); beginRound();
    }
  };
  document.addEventListener('keydown', onKey);
  ctx.root.addEventListener('pointerdown', onDown);
  const onHide = () => {
    if (document.hidden && state.stage === 'waiting') {
      clearTimers(); state.stage = 'ready'; state.game && rerollRound(state.game, Math.random);
      state.lastMsg = { text: '切到后台了，本轮作废：回来重新准备并重抽延迟。', tone: '' };
      render();
    }
  };
  document.addEventListener('visibilitychange', onHide);
  ctx.root.addEventListener('click', event => {
    const modeBtn = event.target.closest('[data-mode]');
    if (modeBtn) { chooseMode(modeBtn.dataset.mode); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'start-round') beginRound();
    else if (act === 'again') chooseMode(state.mode);
    else if (act === 'pick') { clearTimers(); state.stage = 'pick'; state.game = null; render(); }
  });
  state.stage = 'pick';
  render();
  return () => { clearTimers(); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide); };
}

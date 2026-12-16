// B05 一包定胜负视图
import { createPackDuel, applySide, playRound, bestRoundOf, recordPackDuel } from './rules.mjs';
import { ACTIONS, ACTION_LABEL, ACTION_HINT, CHARGE_BONUS, legalActions, baseScore, STAR_BUDGET } from '../duel/rules.mjs';
import { newRunId } from '../core.mjs';

export async function mount(ctx) {
  ctx.title('一包定胜负');
  ctx._openHelp = () => ctx.help.open(`<h2>一包定胜负</h2>
    <p>「两包都由摊主借出，拆完就用这五张打。」开局两只带「试玩」纸条的包装放在同一张桌上，你选左或右，另一包归电脑。</p>
    <p>入场免费，不占当日商店库存，也不碰你的未拆包、零花钱和卡册。沿用决斗的五轮规则、电脑行为、连携和结算，但<b>不设星级预算、不去重</b>：同一包里两张同名卡可以分别出一次。</p>
    <p>一局结束会告诉你「本局最值的一手」；只记独立战绩，可再拆新局。看到喜欢的缺卡可以回卡册许愿。</p>`);
  const card = id => ctx.card(id);
  const state = { runId: null, duel: null, view: 'choose', reveal: false, slot: null, action: null, last: null };

  function packArt() {
    // 用现有包装正面图 + 试玩纸条，不新增美术
    return `<div class="pack-trial"><img src="./美术素材/packaging/pack-front.png" alt="试玩包装"><span class="trial-tag">试玩</span></div>`;
  }
  function chooseView() {
    const rec = ctx.save.campus.records.packDuel;
    return `<div class="head"><div><h2>两只试玩包，你选哪一包？</h2><p>两包都由摊主借出，拆完就用这五张打。没选的那包归电脑。</p></div>
      <div class="record">${rec ? `已拆打 ${rec.played} 局 · 胜 ${rec.wins} 平 ${rec.draws} 负 ${rec.losses}` : '还没试过手气'}</div></div>
      <section class="wood boardwrap rows">
        <div class="row" style="justify-content:center;gap:clamp(20px,6vw,70px);flex-wrap:wrap">
          <div class="rows center">${packArt()}<button class="arc-btn primary" data-side="0">选左边这包</button></div>
          <div class="rows center">${packArt()}<button class="arc-btn primary" data-side="1">选右边这包</button></div>
        </div>
        <p class="muted center">两包内容在开局时就已固定（独立种子），刷新或退出再进不会换包。</p>
      </section>`;
  }
  function handRow(duel, usedSlots, who) {
    const hand = duel[who + 'Hand'];
    return `<div class="row pz-hand">${hand.map((id, slot) => {
      const c = card(id), used = usedSlots.has(slot);
      const pickable = who === 'player' && duel.phase === 'playing' && !used && !state.reveal;
      const inner = `<img src="${c.src}" alt="${c.name}" style="--sz:72px"><span class="cap">${c.name}</span><small class="soft">${c.attack}/${c.defense}${used ? ' · 已出' : ''}</small>`;
      if (who === 'player') return `<button class="piece ${used ? 'used' : ''} ${state.slot === slot ? 'sel' : ''}" data-hand="${slot}" ${pickable ? '' : 'disabled'} aria-label="${c.name}">${inner}</button>`;
      return `<div class="piece ${used ? 'used' : ''}"><img src="${used ? ctx.backSrc : c.src}" alt="" style="--sz:72px"><span class="cap">${used ? c.name : '第 ' + (slot + 1) + ' 张'}</span></div>`;
    }).join('')}</div>`;
  }
  function breakdown(side) {
    const rows = [`基础 ${side.base}`];
    if (side.counter) rows.push(`${side.counter > 0 ? '克制 +' : '被克 '}${Math.abs(side.counter)}`);
    if (side.charge) rows.push('蓄能 +' + side.charge);
    if (side.bond) rows.push('连携 +' + side.bond);
    return rows.join(' · ') + ` = ${side.total}`;
  }
  function playView() {
    const duel = state.duel;
    const round = duel.round;
    const usedP = new Set(duel.history.map(h => h.player.slot));
    const usedB = new Set(duel.history.map(h => h.bot.slot));
    const legal = legalActions(round);
    const chosen = state.slot !== null ? card(duel.playerHand[state.slot]) : null;
    const preview = chosen && state.action ? baseScore(chosen, state.action) : null;
    return `<div class="head"><div><h2>第 ${round} / 5 轮</h2><p>同一包里两张同名卡可以各出一次——按「包号 + 卡位」区分。</p></div>
      <div class="record">你 <b>${duel.score.player}</b> ∶ <b>${duel.score.bot}</b> 电脑</div></div>
      <div class="cols">
        <section class="panel rows">
          <h3>电脑的手牌</h3>${handRow(duel, usedB, 'bot')}
          <hr class="divider"><h3>我的手牌</h3>${handRow(duel, usedP, 'player')}
          ${state.reveal ? revealPanel() : `<hr class="divider">
            <div class="row">${ACTIONS.map(a => `<button class="arc-btn ${state.action === a ? 'sel' : ''}" data-action="${a}" ${legal.includes(a) ? '' : 'disabled'} title="${ACTION_HINT[a]}">${ACTION_LABEL[a]}<small class="muted" style="display:block;font-weight:500">${ACTION_HINT[a]}</small></button>`).join('')}</div>
            <div class="stat-row">
              <div class="stat"><b class="gold">${preview != null ? preview.toLocaleString('en-US') : '—'}</b><small>本轮基础分</small></div>
              <div class="stat"><b class="gold">${state.action === 'charge' ? '+' + CHARGE_BONUS.toLocaleString('en-US') : '—'}</b><small>下一轮蓄能</small></div>
            </div>
            <button class="arc-btn primary" data-act="play-round" ${state.slot !== null && state.action ? '' : 'disabled'}>确认出牌 · 同时翻开</button>`}
        </section>
        <aside class="panel rows"><h3>本局记录</h3>
          ${duel.history.length ? `<ol class="duel-log">${duel.history.map(h => `<li><b class="gold">第 ${h.round} 轮 · ${h.point > 0 ? '你得 1 分' : h.point < 0 ? '电脑得 1 分' : '同分'}</b>
            <div>你：${card(h.player.cardId).name} · ${ACTION_LABEL[h.player.action]}</div><div>电脑：${card(h.bot.cardId).name} · ${ACTION_LABEL[h.bot.action]}</div></li>`).join('')}</ol>` : '<p class="soft">第一轮还没出牌。</p>'}
        </aside>
      </div>`;
  }
  function revealPanel() {
    const r = state.last;
    const tag = r.point > 0 ? '<span class="tag good">你得 1 分</span>' : r.point < 0 ? '<span class="tag bad">电脑得 1 分</span>' : '<span class="tag">同分</span>';
    const done = state.duel.phase === 'done';
    return `<hr class="divider"><div class="banner ${r.point > 0 ? '' : r.point < 0 ? 'bad' : ''}"><div class="row between"><b>第 ${r.round} 轮翻开</b>${tag}</div>
      <p>你：<b>${card(r.player.cardId).name}</b> · ${ACTION_LABEL[r.player.action]} · ${breakdown(r.player)}</p>
      <p>电脑：<b>${card(r.bot.cardId).name}</b> · ${ACTION_LABEL[r.bot.action]} · ${breakdown(r.bot)}</p></div>
      <button class="arc-btn primary" data-act="${done ? 'show-done' : 'next-round'}">${done ? '看本局总结' : '下一轮 ›'}</button>`;
  }
  function doneView() {
    const duel = state.duel;
    const best = duel.bestRound ?? bestRoundOf(duel.history);
    const rec = ctx.save.campus.records.packDuel;
    const title = duel.result > 0 ? '一包定胜负：你赢了！' : duel.result < 0 ? '这包没打过' : '平局';
    return `<div class="head"><div><h2>${title} · ${duel.score.player} ∶ ${duel.score.bot}</h2><p>两包都是借来的，卡册一张没动。</p></div>
      <div class="record">${rec ? `已拆打 ${rec.played} 局 · 胜 ${rec.wins} 平 ${rec.draws} 负 ${rec.losses}` : ''}</div></div>
      <div class="cols">
        <section class="panel">
          <h3>五轮算式</h3>
          <ol class="duel-log full">${duel.history.map(h => `<li><div class="row between"><b class="gold">第 ${h.round} 轮</b><span class="tag ${h.point > 0 ? 'good' : h.point < 0 ? 'bad' : ''}">${h.point > 0 ? '你 +1' : h.point < 0 ? '电脑 +1' : '同分'}</span></div>
            <div>你：<b>${card(h.player.cardId).name}</b>（${ACTION_LABEL[h.player.action]}）· ${breakdown(h.player)}</div>
            <div>电脑：<b>${card(h.bot.cardId).name}</b>（${ACTION_LABEL[h.bot.action]}）· ${breakdown(h.bot)}</div></li>`).join('')}</ol>
          <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">再拆两包</button><a class="arc-btn" href="#home">回课间玩法</a></div>
        </section>
        <aside class="panel rows">
          <h3>本局最值的一手</h3>
          ${best ? `<div class="banner gold"><b>第 ${best.round} 轮</b> · ${best.won ? '赢下 ' : '最接近 '}${Math.abs(best.margin).toLocaleString('en-US')} 分
            <p>你：${card(best.player.cardId).name}（${ACTION_LABEL[best.player.action]}）${best.player.total.toLocaleString('en-US')}</p>
            <p>电脑：${card(best.bot.cardId).name}（${ACTION_LABEL[best.bot.action]}）${best.bot.total.toLocaleString('en-US')}</p></div>` : ''}
          <p class="muted">试玩包不计入成就与收藏。想要其中某张卡，可以去卡册把缺卡加进心愿单。</p>
        </aside>
      </div>`;
  }
  function render() {
    if (state.view === 'done') ctx.root.innerHTML = doneView();
    else if (state.view === 'choose') ctx.root.innerHTML = chooseView();
    else ctx.root.innerHTML = playView();
  }

  async function saveRun(duel, phase) {
    await ctx.tx(save => {
      const runId = state.runId ?? (save.campus.runs.b05?.runId ?? newRunId(save.campus, 'b05'));
      state.runId = runId;
      save.campus.runs.b05 = { runId, rulesVersion: 1, phase: phase ?? duel.phase, step: duel.history.length, seed: duel.seed, payload: structuredClone(duel), updatedAt: Date.now() };
      return true;
    });
  }
  async function newPack() {
    const seed = Math.floor(Math.random() * 2 ** 32);
    state.duel = createPackDuel({ seed, cards: ctx.cards });
    state.runId = null; state.view = 'choose'; state.reveal = false; state.slot = null; state.action = null; state.last = null;
    await saveRun(state.duel, 'choose');
    render();
  }
  async function pickSide(side) {
    const duel = state.duel;
    if (!applySide(duel, side)) return;
    ctx.sfx('flip');
    state.view = 'playing'; state.reveal = false; state.last = null;
    await saveRun(duel, 'playing');
    render();
    // short reveal cue for both hands
    state.revealHands = true; render();
    setTimeout(() => { state.revealHands = false; if (state.view === 'playing') render(); }, 900);
  }
  async function confirm() {
    const duel = state.duel;
    const res = playRound(duel, { slot: state.slot, action: state.action }, ctx.cards);
    if (!res.ok) return ctx.toast(res.reason);
    ctx.sfx(res.point > 0 ? 'perfect' : res.point < 0 ? 'land' : 'flip');
    state.last = { round: res.round, player: res.player, bot: res.bot, point: res.point };
    state.slot = null; state.action = null; state.reveal = true;
    if (duel.phase === 'done') {
      const key = 'b05:' + state.runId;
      await ctx.tx(save => {
        if (!save.campus.cleared.includes(key)) { save.campus.cleared.push(key); recordPackDuel(save.campus, structuredClone(duel)); }
        save.campus.runs.b05 = { runId: state.runId, rulesVersion: 1, phase: 'done', step: 5, seed: duel.seed, payload: structuredClone(duel), updatedAt: Date.now() };
        return true;
      });
    } else await saveRun(duel, 'playing');
    render();
  }

  const saved = ctx.save.campus.runs.b05;
  if (saved && saved.payload && saved.payload.version === 1 && saved.phase !== 'done') {
    state.duel = saved.payload; state.runId = saved.runId; state.view = 'play-hook';
  }
  if (state.view === 'play-hook') { state.view = state.duel.phase === 'choose' ? 'choose' : 'playing'; }

  ctx.root.addEventListener('click', async event => {
    const sideBtn = event.target.closest('[data-side]');
    if (sideBtn) { pickSide(Number(sideBtn.dataset.side)); return; }
    const handBtn = event.target.closest('[data-hand]');
    if (handBtn && !handBtn.disabled) { state.slot = state.slot === Number(handBtn.dataset.hand) ? null : Number(handBtn.dataset.hand); ctx.sfx('land'); render(); return; }
    const actionBtn = event.target.closest('[data-action]');
    if (actionBtn && !actionBtn.disabled) { state.action = state.action === actionBtn.dataset.action ? null : actionBtn.dataset.action; ctx.sfx('land'); render(); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'play-round') confirm();
    else if (act === 'next-round') { state.reveal = false; render(); }
    else if (act === 'show-done') { state.reveal = false; state.view = 'done'; render(); }
    else if (act === 'again') newPack();
  });
  if (state.view === 'choose' && state.duel) {
    // keep existing saved packs; only render
    render();
  } else if (state.duel) render();
  else await newPack();
  return () => {};
}

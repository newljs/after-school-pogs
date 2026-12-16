// B04 圆卡攻防决斗视图
import { ACTIONS, ACTION_LABEL, ACTION_HINT, CHARGE_BONUS, deckPool, deckStars, validDeck, legalActions, createDuel, playRound, recordResult, isBorrow, STAR_BUDGET, DECK_SIZE, baseScore, counterBonus } from './rules.mjs';
import { newRunId } from '../core.mjs';

export async function mount(ctx) {
  ctx.title('圆卡攻防决斗');
  ctx._openHelp = () => ctx.help.open(`<h2>圆卡攻防决斗</h2>
    <p>每张卡只能用一次，五轮比得分。用的不是乱斗数值，而是卡面印刷的攻击力与防御力；117 种卡都能上。</p>
    <p><b>组牌：</b>自己持有的不同 ID 加 7 张公共借卡（豌豆射手、向日葵、农夫僵尸、坚果、玉米投手、普通僵尸、铁桶僵尸）去重，选 5 张不同卡，总星级 ≤ 25。零库存也能开局。</p>
    <p><b>动作：</b>进攻＝攻击；防守＝防御；反击＝((攻+防)/2 向下取整)；蓄能＝防御×0.6 向下取整，且无论输赢下一轮 +25000，第五轮禁用。</p>
    <p><b>克制：</b>进攻遇蓄能 +10000；防守遇进攻 +12000；反击遇进攻 +22000、遇防守 −12000。连携：与自己上一轮卡同世界 +5000，同阵营 +3000（取高）。</p>
    <p>电脑先秘密锁定本轮卡与动作，你确认后同时翻开；高分者得 1 分，同分各 0。五轮总分高者胜。记录胜负与最佳连胜，平局中断连胜。</p>`);
  const card = id => ctx.card(id);
  const allowed = () => deckPool(ctx.save.owned, ctx.cards);
  const state = { view: 'pick', selected: [], duel: null, cardIndex: null, action: null, reveal: null, runId: null };

  const currentRun = () => ctx.save.campus.runs.b04;

  function pickView() {
    const pool = allowed();
    const sel = state.selected;
    const stars = deckStars(sel, ctx.cards);
    const check = validDeck(sel, pool, ctx.cards);
    const rec = ctx.save.campus.records.duel;
    const own = ctx.save.owned;
    return `<div class="head"><div><h2>组一套五张牌</h2><p>先用印刷攻防打一场五轮对决。零库存也能用公共借卡开局。</p></div>
      <div class="record">${rec ? `战绩 ${rec.wins} 胜 ${rec.draws} 平 ${rec.losses} 负 · 最佳连胜 ${rec.bestStreak ?? 0}` : '还没有战绩'}</div></div>
      <div class="cols">
        <section class="panel">
          <h3>可选卡池 · 借卡不消耗库存</h3>
          <div class="cardgrid">${pool.map(id => {
            const c = card(id), at = sel.indexOf(id);
            return `<button class="mini-card ${at >= 0 ? 'sel' : ''} tier-${c.tier}" data-deck="${id}" title="${c.name} · ${c.tier} · ${c.stars}星 · 攻 ${c.attack} / 防 ${c.defense}">
              <img src="${c.src}" alt="" draggable="false"><b>${c.name}</b>
              <small>${c.stars}星 · ${c.attack}/${c.defense}</small>
              <small>${at >= 0 ? '第 ' + (at + 1) + ' 张' : (isBorrow(id) && !(own[id] > 0) ? '借卡' : '持有')}</small></button>`;
          }).join('')}</div>
        </section>
        <aside class="rows">
          <section class="panel rows">
            <h3>我的牌组 <small class="soft">${sel.length} / ${DECK_SIZE} · 总星 ${stars} / ${STAR_BUDGET}</small></h3>
            <div class="row">${Array.from({ length: DECK_SIZE }, (_, i) => sel[i]
              ? `<button class="piece" data-unpick="${sel[i]}" aria-label="移除 ${card(sel[i]).name}"><img src="${card(sel[i]).src}" alt="" style="--sz:58px"><span class="cap">${card(sel[i]).name}</span></button>`
              : '<span class="slot-empty" style="--sz:58px">空</span>').join('')}</div>
            <p class="muted">${check.ok ? '五张有效，可以开战。' : check.reason}</p>
            <button class="arc-btn primary" data-act="start-duel" ${check.ok ? '' : 'disabled'}>确认牌组 · 开始决斗</button>
            <button class="arc-btn ghost" data-act="clear-deck" ${sel.length ? '' : 'disabled'}>清空</button>
          </section>
          <section class="panel">
            <h3>动作签</h3>
            ${ACTIONS.map(a => `<p class="muted"><b class="gold">${ACTION_LABEL[a]}</b>：基础 ${a === 'attack' ? '攻击' : a === 'defend' ? '防御' : a === 'counter' ? '⌊(攻+防)/2⌋' : '⌊防×0.6⌋'}；${ACTION_HINT[a]}</p>`).join('')}
          </section>
        </aside>
      </div>`;
  }

  function handRow(duel, usedIds, who) {
    return `<div class="row pz-hand">${duel[who + 'Deck'].map((id, index) => {
      const c = card(id), used = usedIds.has(id);
      const pickable = who === 'player' && duel.phase === 'playing' && !used && !state.reveal;
      const inner = `<img src="${c.src}" alt="${c.name}" style="--sz:72px"><span class="cap">${c.name}</span><small class="soft">${c.attack}/${c.defense}${used ? ' · 已出' : ''}</small>`;
      if (who === 'player') return `<button class="piece ${used ? 'used' : ''} ${state.cardIndex === index ? 'sel' : ''}" data-hand="${index}" ${pickable ? '' : 'disabled'} aria-label="${c.name}${used ? ' 已出' : ''}">${inner}</button>`;
      return `<div class="piece ${used ? 'used' : ''}"><img src="${used ? ctx.backSrc : c.src}" alt="" style="--sz:72px"><span class="cap">${used ? c.name : '第 ' + (index + 1) + ' 张'}</span><small class="soft">${used ? '' : '未出'}</small></div>`;
    }).join('')}</div>`;
  }

  function roundBreakdown(side, name) {
    const rows = [];
    if (side.base != null) rows.push(`基础 ${side.base}`);
    if (side.counter) rows.push(`${side.counter > 0 ? '克制 +' : '被克 '}${Math.abs(side.counter)}`);
    if (side.charge) rows.push('蓄能 +' + side.charge);
    if (side.bond) rows.push('连携 +' + side.bond);
    return rows.join(' · ') + ` = ${side.total}`;
  }

  function playView() {
    const duel = state.duel;
    const rec = ctx.save.campus.records.duel;
    const round = duel.round;
    const usedPlayer = new Set(duel.history.map(h => h.player.cardId));
    const usedBot = new Set(duel.history.map(h => h.bot.cardId));
    const legal = legalActions(round);
    const chosenCard = state.cardIndex !== null ? card(duel.playerDeck[state.cardIndex]) : null;
    const preview = chosenCard && state.action ? baseScore(chosenCard, state.action) : null;
    const last = duel.history.at(-1);
    return `<div class="head"><div><h2>第 ${round} / 5 轮</h2><p>每张卡只能用一次。电脑已经先锁定本轮出牌，你确认后同时翻开。</p></div>
      <div class="record">你 <b>${duel.score.player}</b> ∶ <b>${duel.score.bot}</b> 电脑${rec ? ` · 战绩 ${rec.wins} 胜 ${rec.losses} 负` : ''}</div></div>
      <div class="cols">
        <section class="panel rows">
          <h3>电脑的牌组 <small class="soft">已出 ${usedBot.size} / 5 · 卡背朝上</small></h3>
          ${handRow(duel, usedBot, 'bot')}
          <hr class="divider">
          <h3>我的牌组 <small class="soft">已出 ${usedPlayer.size} / 5</small></h3>
          ${handRow(duel, usedPlayer, 'player')}
          ${state.reveal ? '' : `<hr class="divider"><h3>选一张卡 + 一个动作签</h3>
          <div class="row">${ACTIONS.map(a => `<button class="arc-btn ${state.action === a ? 'sel' : ''}" data-action="${a}" ${legal.includes(a) ? '' : 'disabled'} title="${ACTION_HINT[a]}">${ACTION_LABEL[a]}<small class="muted" style="display:block;font-weight:500">${ACTION_HINT[a]}</small></button>`).join('')}</div>
          <div class="stat-row">
            <div class="stat"><b class="gold">${preview != null ? preview.toLocaleString('en-US') : '—'}</b><small>本轮基础分${chosenCard ? '（' + chosenCard.name + '）' : ''}</small></div>
            <div class="stat"><b class="gold">${state.action === 'charge' ? '+' + CHARGE_BONUS.toLocaleString('en-US') : '—'}</b><small>下一轮蓄能加成</small></div>
            <div class="stat"><b class="gold">${state.action ? counterHint(state.action) : '—'}</b><small>可能克制</small></div>
          </div>
          ${duel.charge.player || duel.charge.bot ? `<p class="good">上一轮蓄能生效中：${duel.charge.player ? '你 +' + CHARGE_BONUS : ''}${duel.charge.player && duel.charge.bot ? '、' : ''}${duel.charge.bot ? '电脑 +' + CHARGE_BONUS : ''}</p>` : ''}
          <button class="arc-btn primary" data-act="play-round" ${state.cardIndex !== null && state.action ? '' : 'disabled'}>确认出牌 · 同时翻开</button>`}
          ${state.reveal ? revealPanel() : ''}
        </section>
        <aside class="panel rows">
          <h3>已打出的轮次</h3>
          ${duel.history.length ? `<ol class="duel-log">${duel.history.map(h => `<li><b class="gold">第 ${h.round} 轮 · ${h.point > 0 ? '你得 1 分' : h.point < 0 ? '电脑得 1 分' : '同分'}</b>
            <div>你：${card(h.player.cardId).name} · ${ACTION_LABEL[h.player.action]} · ${roundBreakdown(h.player)}</div>
            <div>电脑：${card(h.bot.cardId).name} · ${ACTION_LABEL[h.bot.action]} · ${roundBreakdown(h.bot)}</div></li>`).join('')}</ol>` : '<p class="soft">第一轮还没出牌。四种动作里，猜错对手就会吃克制。</p>'}
        </aside>
      </div>`;
  }

  function counterHint(action) {
    if (action === 'attack') return '克 蓄能 +10000';
    if (action === 'defend') return '克 进攻 +12000';
    if (action === 'counter') return '克 进攻 +22000 / 被 防守 −12000';
    return '不直接克制 · 下轮 +25000';
  }

  function revealPanel() {
    const r = state.reveal;
    const tag = r.point > 0 ? '<span class="tag good">你得 1 分</span>' : r.point < 0 ? '<span class="tag bad">电脑得 1 分</span>' : '<span class="tag">同分，各 0 分</span>';
    const done = state.duel.phase === 'done';
    return `<hr class="divider">
      <div class="banner ${r.point > 0 ? '' : r.point < 0 ? 'bad' : ''}"><div class="row between"><b>第 ${r.round} 轮翻开</b>${tag}</div>
        <p>你：<b>${card(r.player.cardId).name}</b> · ${ACTION_LABEL[r.player.action]} · ${roundBreakdown(r.player)}</p>
        <p>电脑：<b>${card(r.bot.cardId).name}</b> · ${ACTION_LABEL[r.bot.action]} · ${roundBreakdown(r.bot)}</p></div>
      <button class="arc-btn primary" data-act="${done ? 'duel-done' : 'next-round'}">${done ? '查看五轮总结' : '下一轮 ›'}</button>`;
  }

  function doneView() {
    const duel = state.duel;
    const rec = ctx.save.campus.records.duel;
    const title = duel.result > 0 ? '决斗胜利！' : duel.result < 0 ? '惜败' : '平局';
    return `<div class="head"><div><h2>${title} · ${duel.score.player} ∶ ${duel.score.bot}</h2><p>五轮全部出完。翻一翻算式，看看哪一手判断错了。</p></div>
      <div class="record">${rec ? `战绩 ${rec.wins} 胜 ${rec.draws} 平 ${rec.losses} 负 · 最佳连胜 ${rec.bestStreak ?? 0}` : ''}</div></div>
      <section class="panel">
        <ol class="duel-log full">${duel.history.map(h => `<li><div class="row between"><b class="gold">第 ${h.round} 轮</b><span class="tag ${h.point > 0 ? 'good' : h.point < 0 ? 'bad' : ''}">${h.point > 0 ? '你 +1' : h.point < 0 ? '电脑 +1' : '同分'}</span></div>
          <div>你：<b>${card(h.player.cardId).name}</b>（${ACTION_LABEL[h.player.action]}）· ${roundBreakdown(h.player)}</div>
          <div>电脑：<b>${card(h.bot.cardId).name}</b>（${ACTION_LABEL[h.bot.action]}）· ${roundBreakdown(h.bot)}</div></li>`).join('')}</ol>
        <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">再来一局</button><a class="arc-btn" href="#home">回课间玩法</a></div>
      </section>`;
  }

  function render() {
    if (state.duel && state.duel.phase === 'done' && !state.reveal && state.view === 'play') state.view = 'done';
    ctx.root.innerHTML = state.view === 'pick' ? pickView() : state.view === 'done' ? doneView() : playView();
  }

  async function persistRun(duel, phase) {
    await ctx.tx(save => {
      const runId = state.runId ?? (save.campus.runs.b04?.runId ?? newRunId(save.campus, 'b04'));
      state.runId = runId;
      save.campus.runs.b04 = { runId, rulesVersion: 1, phase: phase ?? duel.phase, step: duel.history.length, seed: duel.seed, payload: structuredClone(duel), updatedAt: Date.now() };
      return true;
    });
  }

  async function startDuel() {
    const pool = allowed();
    const check = validDeck(state.selected, pool, ctx.cards);
    if (!check.ok) return ctx.toast(check.reason);
    const seed = Math.floor(Math.random() * 2 ** 32);
    state.duel = createDuel({ playerDeck: state.selected, seed, cards: ctx.cards });
    state.runId = null;
    state.cardIndex = null; state.action = null; state.reveal = null; state.view = 'play';
    await persistRun(state.duel, 'playing');
    render();
  }

  async function confirmPlay() {
    const duel = state.duel;
    if (state.cardIndex === null || !state.action) return;
    const res = playRound(duel, { cardIndex: state.cardIndex, action: state.action }, ctx.cards);
    if (!res.ok) return ctx.toast(res.reason);
    ctx.sfx(res.point > 0 ? 'perfect' : res.point < 0 ? 'land' : 'flip');
    state.reveal = { round: res.round, player: res.player, bot: res.bot, point: res.point };
    state.cardIndex = null; state.action = null;
    if (duel.phase === 'done') {
      let first = false;
      const key = 'b04:' + state.runId;
      await ctx.tx(save => {
        if (!save.campus.cleared.includes(key)) {
          save.campus.cleared.push(key);
          recordResult(save.campus, structuredClone(duel));
          first = true;
        }
        save.campus.runs.b04 = { runId: state.runId, rulesVersion: 1, phase: 'done', step: 5, seed: duel.seed, payload: structuredClone(duel), updatedAt: Date.now() };
        return true;
      });
      if (first) ctx.syncChrome();
    } else await persistRun(duel, 'playing');
    render();
  }

  // Resume an unfinished duel (same locked bot rolls and bot deck).
  const run = currentRun();
  if (run && run.phase === 'playing' && run.payload && run.payload.version === 1 && run.payload.phase === 'playing') {
    state.duel = run.payload; state.runId = run.runId; state.view = 'play';
  }

  ctx.root.addEventListener('click', async event => {
    const deckBtn = event.target.closest('[data-deck]');
    if (deckBtn) {
      const id = deckBtn.dataset.deck;
      const at = state.selected.indexOf(id);
      if (at >= 0) state.selected.splice(at, 1);
      else if (state.selected.length >= DECK_SIZE) return ctx.toast('已选满 5 张，先去掉一张');
      else state.selected.push(id);
      ctx.sfx('land'); render(); return;
    }
    const unpick = event.target.closest('[data-unpick]');
    if (unpick) { state.selected.splice(state.selected.indexOf(unpick.dataset.unpick), 1); render(); return; }
    const handBtn = event.target.closest('[data-hand]');
    if (handBtn && !handBtn.disabled) { state.cardIndex = state.cardIndex === Number(handBtn.dataset.hand) ? null : Number(handBtn.dataset.hand); ctx.sfx('land'); render(); return; }
    const actionBtn = event.target.closest('[data-action]');
    if (actionBtn && !actionBtn.disabled) { state.action = state.action === actionBtn.dataset.action ? null : actionBtn.dataset.action; ctx.sfx('land'); render(); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'clear-deck') { state.selected = []; render(); }
    else if (act === 'start-duel') startDuel();
    else if (act === 'play-round') confirmPlay();
    else if (act === 'next-round') { state.reveal = null; state.view = 'play'; render(); }
    else if (act === 'duel-done') { state.reveal = null; state.view = 'done'; render(); }
    else if (act === 'again') { state.duel = null; state.runId = null; state.selected = []; state.reveal = null; state.view = 'pick'; render(); }
  });
  render();
  return () => {};
}

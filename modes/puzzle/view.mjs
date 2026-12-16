// B03 每日残局视图
import { prepare } from '../../battle/engine.mjs';
import { shopDay } from '../../game-state.mjs';
import { puzzleDay, puzzleForDay, CELL_LABELS, LANE_LABELS } from './puzzles.mjs';
import { buildState, applyAction, play, actionLabel } from './rules.mjs';
import { completeTask } from '../mini/bingo.mjs';

const TRAP_DESC = {
  'p-6': '首次受击，取消最强一击', 'p-4': '前排首次受击，反伤最强攻击者 7 点',
  'p-10': '后排首次受击，加 8 点护盾', 'p-11': '同拍被集火，反伤每个攻击者 4 点',
  'p-15': '首次受击，攻击者下拍攻击 −4', 'table-09': '开场移除对面同路每人最多 6 点护盾',
};

export async function mount(ctx) {
  const today = puzzleDay();
  const puzzle = puzzleForDay(today);
  const trapCard = puzzle.action.type === 'trap' ? ctx.card(puzzle.action.trap) : null;
  ctx.title('每日残局 · ' + puzzle.title);
  ctx._openHelp = () => ctx.help.open(`<h2>每日残局</h2>
    <p>每天一道题（周一至周日依次 1～7 题）：${puzzle.question}</p>
    <p>全部一阶，右路空，敌人不设伏击。${trapCard ? '你只能把「' + trapCard.name + '」盖在左、中、右其中一路。' : '你只能互换两个不同的格位（可以把空地换上来）。'}</p>
    <p>点「开战验证」后由真实引擎逐拍结算，胜利才过关，平局不算解出。失败可原题重试；两次失败给观察提示；三次后可以主动点「看解法」看演示，演示不计通过也不发奖。</p>
    <p>今天首次亲自解出得 <b>1 碎片</b>，并点亮九宫格的 B03 格。</p>`);
  const state = {
    action: null, swapPick: null, swapPreview: null,
    phase: 'edit', attempts: 0, frame: 1, run: null, demo: false, showHint: false, result: null,
  };
  const card = id => ctx.card(id);
  const save = () => ctx.save;
  const solvedToday = () => save().campus.daily.day === shopDay() && save().campus.daily.claimed.includes('b03');

  function unitsForBoard() {
    if (state.phase === 'result' || state.phase === 'demo') {
      const f = state.run.frames[state.frame - 1];
      return f ? f.units : state.run.start;
    }
    if (state.swapPreview) {
      const st = applyAction(puzzle, { type: 'swap', a: state.swapPreview[0], b: state.swapPreview[1] });
      if (st) return prepare(st, ctx.cards).units;
    }
    return prepare(buildState(puzzle), ctx.cards).units;
  }
  function coverAt(lane) {
    if (puzzle.action.type !== 'trap') return null;
    // Keep showing the covered lane during review, not only from the beat it flips.
    return state.action?.type === 'trap' && state.action.lane === lane ? state.action.trap : null;
  }
  const canPickCell = i => puzzle.action.type === 'swap' && state.phase === 'edit' && [0, 1, 3, 4].includes(i);

  function board() {
    const units = unitsForBoard();
    const cell = i => {
      const u = units[i];
      if (!u || u.hp <= 0) return `<div class="pz-cell"><span class="pz-hole">${[2, 5, 8, 11].includes(i) ? '' : '—'}</span></div>`;
      const c = card(u.id);
      const inner = `<div class="pz-piece"><span class="pcard ring tier-${c.tier}" style="--sz:74px"><img src="${c.src}" alt="${c.name}" draggable="false"></span>
        <b class="cap">${c.name}</b><small class="pz-stats">${u.attack}攻 · <i>${u.hp}</i>/${u.max}命${u.shield ? ' · 盾' + u.shield : ''}</small></div>`;
      return `<div class="pz-cell">${canPickCell(i) ? `<button class="pz-pick ${state.swapPick === i ? 'sel' : ''}" data-pick="${i}" aria-label="${CELL_LABELS[i]} ${c.name}" aria-pressed="${state.swapPick === i}">${inner}</button>` : inner}</div>`;
    };
    const line = row => `<div class="pz-row">${row.map(i => cell(i)).join('')}</div>`;
    const lanes = LANE_LABELS.map((label, lane) => {
      const coverId = coverAt(lane);
      const content = `<b>${label}</b>${coverId ? `<img src="${card(coverId).src}" alt=""><span>${card(coverId).name}</span>` : '<span>—</span>'}`;
      return puzzle.action.type === 'trap' && state.phase === 'edit'
        ? `<button class="pz-lane ${state.action?.lane === lane ? 'sel' : ''}" data-lane="${lane}" aria-pressed="${state.action?.lane === lane}">${content}<small>${state.action?.lane === lane ? '已盖在这里' : '点这里盖卡'}</small></button>`
        : `<div class="pz-lane static">${content}</div>`;
    }).join('');
    return `<section class="wood boardwrap pz-board" aria-label="三路棋盘">
      <div class="pz-side">对手</div>
      ${line([9, 10, 11])}
      ${line([6, 7, 8])}
      <div class="pz-lanes">${lanes}</div>
      ${line([0, 1, 2])}
      ${line([3, 4, 5])}
      <div class="pz-side">我方</div>
    </section>`;
  }

  function beatText() {
    const f = state.run.frames[state.frame - 1];
    if (!f) return '开战前：双方摆好阵型。';
    const parts = [];
    for (const h of f.hits) parts.push(`${card(state.run.start[h.from].id).name}→${card(state.run.start[h.to].id).name} ${h.cancel ? '被挡下' : '−' + h.amount}`);
    for (const fl of f.flips) parts.push(`伏击 ${card(fl.id).name}：${fl.effect}`);
    for (const l of f.log) parts.push(l);
    return parts.join('；') || '双方都没能出手';
  }
  function resultPanel() {
    const run = state.run;
    let banner;
    if (state.phase === 'demo') banner = '<div class="banner gold">演示：这是正确解法的战报，不计通过，也不发奖。</div>';
    else if (state.result?.win) {
      banner = `<div class="banner">解出来了！<b>${actionLabel(state.action)}</b> · ${run.frames.length} 拍 · 我方存活 <span class="nowrap">${run.teams[0].map(u => card(u.id).name + ' ' + u.hp).join('、')}</span></div>
        <div class="banner gold">${state.result.coin ? '今日首解 · 碎片 +1' : '今日首解奖励已领过 · 复盘不重复发奖'}</div>`;
    } else {
      banner = `<div class="banner bad">没守住：「${actionLabel(state.action)}」打满 ${run.frames.length} 拍，我方存活 ${run.teams[0].length} 张、对手 ${run.teams[1].length} 张。改一步再试。</div>`;
    }
    return `${banner}
      <div class="row between">
        <div class="row">
          <button class="arc-btn small" data-act="beat-prev" ${state.frame <= 1 ? 'disabled' : ''}>‹ 上一拍</button>
          <b>第 ${state.frame} / ${run.frames.length} 拍</b>
          <button class="arc-btn small" data-act="beat-next" ${state.frame >= run.frames.length ? 'disabled' : ''}>下一拍 ›</button>
        </div>
      </div>
      <p class="soft">${beatText()}</p>`;
  }

  function actionsPanel() {
    if (state.phase !== 'edit') {
      return `<div class="rows">${resultPanel()}
        <div class="row"><button class="arc-btn primary" data-act="retry">${state.phase === 'demo' ? '自己再试一次' : '原题重试'}</button>
        ${state.phase === 'result' && state.result?.win ? '<span class="muted">明天会换下一题（按本地星期）。</span>' : ''}</div></div>`;
    }
    const label = state.action ? actionLabel(state.action) : puzzle.action.type === 'trap' ? '还没选守哪路' : state.swapPick !== null ? `已选 ${CELL_LABELS[state.swapPick]}，再点另一格` : '点两张自己的卡互换';
    const ready = puzzle.action.type === 'trap' ? state.action?.lane !== undefined : Boolean(state.swapPreview);
    return `<div class="panel rows">
      <h3>你的决定</h3>
      <p class="soft">${puzzle.action.type === 'trap' ? '选一张伏击卡，再点它要保护的那一路。' : '点自己的一张卡，再点另一格（可以是空位）完成互换。'}</p>
      <div class="stat"><b class="gold">${label}</b></div>
      <div class="row">
        <button class="arc-btn primary" data-act="verify" ${ready ? '' : 'disabled'}>开战验证</button>
        ${puzzle.action.type === 'swap' && state.swapPreview ? '<button class="arc-btn ghost" data-act="clear-swap">重选</button>' : ''}
        ${state.attempts >= 3 ? '<button class="arc-btn ghost" data-act="demo">看解法（演示）</button>' : ''}
      </div>
      <p class="muted">${state.attempts ? `已试 ${state.attempts} 次` : '今天第一次解出可得 1 碎片。'}</p>
      ${state.attempts >= 2 ? `<p class="soft">观察提示：${puzzle.hint}</p>` : ''}
      ${solvedToday() ? '<div class="banner">今天已经解出来了，改一改还可以继续复盘。</div>' : ''}
    </div>`;
  }

  function render() {
    ctx.root.innerHTML = `
      <div class="head"><div><h2>每日残局 · ${puzzle.title}</h2><p>${puzzle.question}</p></div>
        <div class="record">${trapCard ? '伏击：' + trapCard.name : '只能互换两格'} · 按本地星期出题</div></div>
      <div class="cols">
        <div class="rows">
          ${board()}
          ${state.phase === 'edit' && trapCard ? `<div class="panel row"><span class="pcard ring tier-${trapCard.tier}" style="--sz:56px;--tier:var(--gold)"><img src="${trapCard.src}" alt=""></span><div class="grow"><b class="gold">${trapCard.name}</b><p class="muted">伏击：${TRAP_DESC[puzzle.action.trap]}</p></div></div>` : ''}
        </div>
        <aside class="rows">${actionsPanel()}</aside>
      </div>`;
  }

  async function verify(demo = false) {
    const action = demo ? puzzle.answer : puzzle.action.type === 'trap' ? state.action : state.swapPreview ? { type: 'swap', a: state.swapPreview[0], b: state.swapPreview[1] } : null;
    if (!action) return;
    const res = play(puzzle, action, ctx.cards);
    if (!res) return ctx.toast('这个动作不合法');
    state.action = action; state.run = res.run; state.frame = 1; state.demo = demo;
    if (demo) { state.phase = 'demo'; render(); return; }
    state.attempts += 1;
    state.phase = 'result';
    state.result = { win: res.win, coin: false };
    if (res.win) {
      ctx.sfx('perfect');
      let reward = 0;
      await ctx.tx(save => {
        const day = shopDay();
        const d = save.campus.daily;
        if (!d.claimed.includes('b03')) {
          d.claimed.push('b03');
          save.campus.wallet.shards += 1;
          save.campus.records.puzzle = { solvedDays: (save.campus.records.puzzle?.solvedDays ?? 0) + 1 };
          save.campus.cleared.push('b03-' + day);
          reward = 1;
        }
        completeTask(save, 'b03', day);
        return true;
      });
      state.result.coin = reward === 1;
    } else {
      ctx.sfx('land');
      if (state.attempts >= 2) state.showHint = true;
    }
    render();
  }

  ctx.root.addEventListener('click', event => {
    const laneBtn = event.target.closest('[data-lane]');
    if (laneBtn && puzzle.action.type === 'trap' && state.phase === 'edit') {
      const lane = Number(laneBtn.dataset.lane);
      state.action = state.action?.lane === lane ? null : { type: 'trap', trap: puzzle.action.trap, lane };
      render(); return;
    }
    const pickBtn = event.target.closest('[data-pick]');
    if (pickBtn) {
      const i = Number(pickBtn.dataset.pick);
      if (state.swapPick === i) state.swapPick = null;
      else if (state.swapPick === null) state.swapPick = i;
      else {
        const other = state.swapPick;
        if (!applyAction(puzzle, { type: 'swap', a: other, b: i })) { ctx.toast('这样换位不合法'); return; }
        state.swapPreview = [other, i];
        state.action = { type: 'swap', a: other, b: i };
        state.swapPick = null;
      }
      render(); return;
    }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'verify') verify(false);
    else if (act === 'demo') verify(true);
    else if (act === 'clear-swap') { state.swapPreview = null; state.action = null; state.swapPick = null; render(); }
    else if (act === 'retry') {
      state.phase = 'edit'; state.run = null; state.result = null; state.demo = false;
      if (puzzle.action.type === 'swap') { state.swapPreview = null; state.action = null; state.swapPick = null; }
      render();
    } else if (act === 'beat-prev') { state.frame = Math.max(1, state.frame - 1); render(); }
    else if (act === 'beat-next') { state.frame = Math.min(state.run.frames.length, state.frame + 1); render(); }
  });
  render();
  return () => {};
}

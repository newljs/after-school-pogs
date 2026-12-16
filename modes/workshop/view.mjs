// C05 重复卡工坊视图
import { availableCopies, reservedMap, SHARD_VALUE, TIERS } from '../core.mjs';
import {
  RARE_COST, FOIL_COST, FOIL_HOLD, MELT_MAX, CRAFT_COST,
  classicAvailable, exchangeRare, foilReady, makeFoil, hasFoil, validateMelt, meltShards, meltPreview,
  craftReady, craftCost, craftMissing, validateClassicPicks,
} from './rules.mjs';

const TABS = [
  ['rare', '换稀有', '5 张经典副本 → 稀有池均匀抽 1 张'],
  ['foil', '做闪卡', '同 ID 持有 ≥3 且可用副本 ≥2，消耗 2 张解锁永久箔光'],
  ['melt', '拆碎片', '1～20 张可用副本换成碎片'],
  ['craft', '补缺卡', '用碎片兑换当前缺失的指定卡'],
];

export async function mount(ctx) {
  ctx.title('重复卡工坊');
  ctx._openHelp = () => ctx.help.open(`<h2>重复卡工坊</h2>
    <p><b>可用副本</b>＝持有 − 出战中占用 − 1 张保护。任何配方都不会把最后一张交出去。</p>
    <p>换稀有：正好 5 张经典副本（可混搭），从稀有池均匀抽 1 张，可能重复。</p>
    <p>做闪卡：同 ID 持有至少 3 张、可用副本至少 2 张，消耗 2 张，第三张保留并永久解锁该 ID 的箔光（每 ID 一次，纯外观，不改数值）。</p>
    <p>拆碎片：每次 1～20 张。经典 1 / 稀有 3 / 究极 8 / 黑金 20 / 勇士 40 碎片。</p>
    <p>补缺卡：经典 6 / 稀有 15 / 究极 40 / 黑金 100 / 勇士 200 碎片，只能换当前没有的卡，一次一张。</p>`);
  const state = { tab: 'rare', picks: {} };
  const $ = sel => ctx.root.querySelector(sel);
  const card = id => ctx.card(id);
  const save = () => ctx.save;
  const reset = () => { state.picks = {}; };

  function gridCards(kind) {
    const s = save();
    const reserved = reservedMap(s);
    const all = ctx.pool.map(c => c.id);
    if (kind === 'rare') {
      return all.filter(id => card(id).tier === '经典' && availableCopies(s, id) > 0);
    }
    if (kind === 'foil') {
      return all.filter(id => (s.owned[id] ?? 0) >= 1);
    }
    if (kind === 'melt') {
      return all.filter(id => availableCopies(s, id) > 0);
    }
    return all.filter(id => (s.owned[id] ?? 0) === 0);
  }
  function cardTile(id, reserved) {
    const s = save();
    const c = card(id);
    const owned = s.owned[id] ?? 0;
    const avail = availableCopies(s, id);
    const picked = state.picks[id] ?? 0;
    const cls = c.tier;
    let sub = '';
    let dis = false;
    let sel = picked > 0;
    if (state.tab === 'rare') {
      sub = `可用 ${avail}`;
      dis = !sel && (picked >= avail || picked >= RARE_COST);
    } else if (state.tab === 'foil') {
      const ready = foilReady(s, id, ctx.cards);
      sub = hasFoil(s, id) ? '已制闪' : `持有 ${owned} · 可用 ${avail}`;
      sel = state.picks.foil === id;
      dis = !ready.ok || sel;
    } else if (state.tab === 'melt') {
      sub = `可用 ${avail} · 每张 ${SHARD_VALUE[c.tier]}◆`;
      dis = !sel && picked >= avail;
    } else {
      const ready = craftReady(s, id, ctx.cards);
      sub = `${craftCost(id, ctx.cards)} ◆`;
      dis = !ready.ok;
    }
    return `<button class="mini-card ${sel ? 'sel' : ''} tier-${cls}" data-card="${id}" ${dis ? 'disabled' : ''}
      title="${c.name} · ${c.tier} · 持有 ${owned} · 出战中 ${reserved[id] ?? 0}${picked ? ' · 已选 ' + picked : ''}">
      <img src="${c.src}" alt="" draggable="false"><b>${c.name}</b><small>${sub}${picked ? ` · 已选 ${picked}` : ''}</small></button>`;
  }

  function summary() {
    if (state.tab === 'rare') {
      const total = Object.values(state.picks).reduce((a, b) => a + b, 0);
      return { text: `已选 ${total} / ${RARE_COST} 张经典副本`, ok: total === RARE_COST, out: '稀有 × 1' };
    }
    if (state.tab === 'foil') {
      const id = state.picks.foil;
      if (!id) return { text: '点一张卡查看能否制作闪卡', ok: false, out: '' };
      const c = card(id), s = save();
      const ready = foilReady(s, id, ctx.cards);
      return { text: ready.ok ? `${c.name}：消耗 2 张，保留 ${(s.owned[id] ?? 0) - 2} 张，永久解锁箔光` : `${c.name}：${ready.reason}`, ok: ready.ok, out: ready.ok ? '闪卡外观（永久）' : '' };
    }
    if (state.tab === 'melt') {
      const check = validateMelt(save(), state.picks, ctx.cards);
      const count = Object.values(state.picks).reduce((a, b) => a + b, 0);
      if (!count) return { text: `选 1～${MELT_MAX} 张副本`, ok: false, out: '' };
      return { text: check.ok ? `拆 ${count} 张，可得 ${check.shards} 碎片` : check.reason, ok: check.ok, out: check.ok ? `碎片 +${check.shards}` : '' };
    }
    const id = state.picks.craft;
    if (!id) return { text: '点一张缺卡，用碎片换它', ok: false, out: '' };
    const ready = craftReady(save(), id, ctx.cards);
    return { text: ready.ok ? `用 ${ready.cost} 碎片换「${card(id).name}」` : `${card(id).name}：${ready.reason}`, ok: ready.ok, out: ready.ok ? card(id).name + ' ×1' : '' };
  }
  function actionLabel() {
    return { rare: '压成稀有', foil: '制作闪卡', melt: '拆成碎片', craft: '兑换这张卡' }[state.tab];
  }
  function canAfford() {
    const sum = summary();
    return sum.ok;
  }

  function render() {
    const s = save();
    const reserved = reservedMap(s);
    const ids = gridCards(state.tab);
    const sum = summary();
    const shards = s.campus.wallet.shards;
    const checkRare = state.tab === 'rare' ? validateClassicPicks(s, state.picks, ctx.cards) : null;
    ctx.root.innerHTML = `
      <div class="head"><div><h2>重复卡工坊</h2><p>木桌边的小铁盒装着碎片，中间是纸质压卡器。只动副本，永远留一张。</p></div>
        <div class="record">碎片 <b class="blue">◆ ${shards}</b> · 已制闪 ${s.campus.foil.length} 张</div></div>
      <div class="row" style="margin-bottom:12px" role="tablist">
        ${TABS.map(([key, label]) => `<button class="arc-btn ${state.tab === key ? 'sel' : ''}" data-tab="${key}" role="tab" aria-selected="${state.tab === key}">${label}</button>`).join('')}
      </div>
      <div class="cols">
        <section class="panel">
          <h3>${TABS.find(t => t[0] === state.tab)[2]}</h3>
          <div class="muted" style="margin-bottom:8px">${state.tab === 'rare' ? '点卡加入，可点多次叠加；再点已选卡可减一张。' : state.tab === 'melt' ? '再次点已选卡可减一张。' : state.tab === 'foil' ? '只列出持有过的卡；灰掉的是暂时做不了的。' : '只列出缺卡，灰掉的是碎片不够或暂时不能换的。'}</div>
          ${ids.length ? `<div class="cardgrid">${ids.map(id => cardTile(id, reserved)).join('')}</div>` : '<p class="soft">这里暂时没有可用的卡。</p>'}
        </section>
        <aside class="rows">
          <section class="panel rows">
            <h3>压卡器</h3>
            <p class="soft">${state.tab === 'rare' ? '稀有池均匀抽取，允许重复；确认前只显示品质与概率。产出：1 / 34。' : state.tab === 'foil' ? '外观只改变卡面箔光，不增加种类、攻防或乱斗阶级。失卡后外观暂不显示，再得到时恢复。' : state.tab === 'melt' ? '碎片只进工坊：兑换缺卡或以后的新配方。' : '只能兑换当前缺失的卡，一次一张。'}</p>
            <div class="stat"><b class="gold">${sum.text}</b>${sum.out ? `<small>产出：${sum.out}</small>` : ''}</div>
            ${state.tab === 'rare' && checkRare && !checkRare.ok ? `<p class="bad">${checkRare.reason}</p>` : ''}
            <button class="arc-btn primary" data-act="run" ${canAfford() ? '' : 'disabled'}>${actionLabel()}</button>
            ${!canAfford() ? `<p class="muted">还差一步：${sum.text}</p>` : ''}
            <button class="arc-btn ghost" data-act="reset" ${Object.keys(state.picks).length ? '' : 'disabled'}>清空选择</button>
          </section>
          <section class="panel">
            <h3>配方表</h3>
            <p class="muted">拆碎片：经典 1 / 稀有 3 / 究极 8 / 黑金 20 / 勇士 40</p>
            <p class="muted">补缺卡：经典 6 / 稀有 15 / 究极 40 / 黑金 100 / 勇士 200</p>
            <hr class="divider">
            <p class="muted">${ctx.save.campus.wish.length ? '心愿单里还有：' + ctx.save.campus.wish.map(id => card(id).name).join('、') : '心愿单是空的，可以去卡册点缺卡许愿。'}</p>
          </section>
        </aside>
      </div>`;
  }
  function receipt(title, rows, extra = '') {
    ctx.sheet.open(`<button class="close" data-close-sheet aria-label="关闭">×</button><h2 id="arc-sheet-title">${title}</h2>
      <div class="sheet-list">${rows.map(r => `<div class="row between"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('')}</div>
      ${extra}<div class="actions"><button class="arc-btn primary" data-close-sheet>知道了</button></div>`);
  }

  async function run() {
    const s = save();
    const picks = structuredClone(state.picks);
    let out;
    if (state.tab === 'rare') {
      const res = await ctx.tx(save => { out = exchangeRare(save, picks, ctx.cards, Math.random); return out.ok || false; });
      if (!out.ok) return ctx.toast(out.reason);
      ctx.sfx('perfect');
      reset(); render();
      receipt('压出了稀有卡', [['消耗 经典副本', Object.values(picks).reduce((a, b) => a + b, 0) + ' 张'], ['获得', card(out.output).name + ' ×1'], ['剩余碎片', '◆ ' + ctx.save.campus.wallet.shards]],
        `<div class="row" style="justify-content:center;margin:10px 0"><span class="pcard ring tier-${card(out.output).tier}" style="--sz:120px;--tier:var(--gold)"><img src="${card(out.output).src}" alt="${card(out.output).name}"></span></div>` + (res.wishDone?.includes(out.output) ? '<p class="good center">心愿达成：' + card(out.output).name + '</p>' : ''));
      return;
    }
    if (state.tab === 'foil') {
      const id = picks.foil;
      const res = await ctx.tx(save => { out = makeFoil(save, id, ctx.cards); return out.ok || false; });
      if (!out.ok) return ctx.toast(out.reason);
      ctx.sfx('perfect');
      reset(); render();
      receipt('闪卡做好了', [['消耗', card(id).name + ' ×' + FOIL_COST], ['保留', card(id).name + ' ×' + ((ctx.save.owned[id] ?? 0))], ['解锁外观', '永久箔光（每 ID 一次）']],
        `<p class="muted">去卡册看这张卡，卡面会有流动箔光。</p>`);
      return;
    }
    if (state.tab === 'melt') {
      const check = validateMelt(s, picks, ctx.cards);
      if (!check.ok) return ctx.toast(check.reason);
      // 二次确认，清单不可隐藏
      ctx.sheet.open(`<button class="close" data-close-sheet aria-label="关闭">×</button><h2 id="arc-sheet-title">确认拆成碎片？</h2>
        <div class="sheet-list">${Object.entries(picks).filter(([, n]) => n > 0).map(([id, n]) => `<div class="row between"><span>${card(id).name} ×${n}</span><span class="soft">+${SHARD_VALUE[card(id).tier] * n} ◆</span></div>`).join('')}</div>
        <p>共拆 ${check.count} 张，得到 <b class="gold">${check.shards}</b> 碎片。拆掉后卡片不会再回来。</p>
        <div class="actions"><button class="arc-btn ghost" data-close-sheet>再想想</button><button class="arc-btn primary" data-act="confirm-melt">确认拆掉</button></div>`);
      return;
    }
    if (state.tab === 'craft') {
      const id = picks.craft;
      const ready = craftReady(s, id, ctx.cards);
      if (!ready.ok) return ctx.toast(ready.reason);
      ctx.sheet.open(`<button class="close" data-close-sheet aria-label="关闭">×</button><h2 id="arc-sheet-title">用碎片换这张卡？</h2>
        <div class="row" style="justify-content:center;margin:8px 0"><span class="pcard ring tier-${card(id).tier}" style="--sz:110px;--tier:var(--gold)"><img src="${card(id).src}" alt=""></span></div>
        <div class="sheet-list"><div class="row between"><span>消耗碎片</span><b class="blue">◆ ${ready.cost}</b></div><div class="row between"><span>获得</span><b>${card(id).name} ×1</b></div><div class="row between"><span>兑换后碎片</span><b>◆ ${s.campus.wallet.shards - ready.cost}</b></div></div>
        <div class="actions"><button class="arc-btn ghost" data-close-sheet>再想想</button><button class="arc-btn primary" data-act="confirm-craft">确认兑换</button></div>`);
    }
  }
  async function confirmMelt() {
    const picks = structuredClone(state.picks);
    let out;
    await ctx.tx(save => { out = meltShards(save, picks, ctx.cards); return out.ok || false; });
    if (!out.ok) return ctx.toast(out.reason);
    ctx.sfx('flip'); reset(); render();
    receipt('碎片入盒', [['拆掉', Object.values(picks).reduce((a, b) => a + b, 0) + ' 张副本'], ['碎片', '+' + out.shards], ['碎片余额', '◆ ' + ctx.save.campus.wallet.shards]]);
  }
  async function confirmCraft() {
    const id = state.picks.craft;
    let out;
    const res = await ctx.tx(save => { out = craftMissing(save, id, ctx.cards); return out.ok || false; });
    if (!out.ok) return ctx.toast(out.reason);
    ctx.sfx('perfect'); reset(); render();
    const w = res.wishDone?.includes(id);
    receipt('缺卡换回来了', [['消耗碎片', '◆ ' + out.spent], ['获得', card(id).name + ' ×1'], ['碎片余额', '◆ ' + ctx.save.campus.wallet.shards]], w ? `<p class="good">心愿达成：${card(id).name}</p>` : '');
  }

  ctx.root.addEventListener('click', event => {
    const tabBtn = event.target.closest('[data-tab]');
    if (tabBtn) { state.tab = tabBtn.dataset.tab; reset(); render(); return; }
    const cardBtn = event.target.closest('[data-card]');
    if (cardBtn && !cardBtn.disabled) {
      const id = cardBtn.dataset.card;
      const s = save();
      if (state.tab === 'rare') {
        const have = availableCopies(s, id);
        const total = Object.values(state.picks).reduce((a, b) => a + b, 0);
        const cur = state.picks[id] ?? 0;
        if (cur < have && total < RARE_COST) state.picks[id] = cur + 1;
        render();
      } else if (state.tab === 'melt') {
        const have = availableCopies(s, id);
        const total = Object.values(state.picks).reduce((a, b) => a + b, 0);
        const cur = state.picks[id] ?? 0;
        if (cur < have && total < MELT_MAX) state.picks[id] = cur + 1;
        render();
      } else if (state.tab === 'foil') {
        state.picks.foil = state.picks.foil === id ? null : id;
        render();
      } else {
        state.picks.craft = id;
        render();
      }
      return;
    }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'run') run();
    else if (act === 'reset') { reset(); render(); }
    else if (act === 'confirm-melt') { ctx.sheet.close(); confirmMelt(); }
    else if (act === 'confirm-craft') { ctx.sheet.close(); confirmCraft(); }
  });
  ctx.onSheetClick(event => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'confirm-melt') { ctx.sheet.close(); confirmMelt(); }
    else if (act === 'confirm-craft') { ctx.sheet.close(); confirmCraft(); }
  });
  render();
  return () => {};
}

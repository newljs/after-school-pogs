// C06 卡册成就馆视图
import { SEALS, SEAL_BY_ID, sealProgress, sealMet, equipSeal, unequipSlot, resetEquipped, activeSeal } from './rules.mjs';

const SLOT_LABEL = { cover: '卡册封面', arena: '场地', back: '卡背', entry: '入场', title: '称号', nameplate: '扉页' };

export async function mount(ctx) {
  ctx.title('卡册成就馆');
  ctx._openHelp = () => ctx.help.open(`<h2>卡册成就馆</h2>
    <p>条件按当前库存实时计算，达成即自动解锁；<b>收藏数回落也不会收回已得的纪念章</b>。</p>
    <p>纪念章解锁的是外观：封面、场地、卡背、入场、称号。外观要在这里手动装备，每个槽位单选，随时可以恢复默认。</p>
    <p>场地只改画面，不改摩擦、命中区或战斗属性；隐藏信息场景一律用同款中性背面。</p>`);

  const s = () => ctx.save;
  const card = id => ctx.card(id);
  const fresh = [];

  async function markSeen(list) {
    if (!list.length) return;
    await ctx.tx(save => {
      const rec = save.campus.records;
      rec.seenSeals = [...new Set([...(rec.seenSeals ?? []), ...list])];
      return true;
    });
  }

  function sealArt(seal, unlocked, extra = '') {
    return `<svg class="seal-art" viewBox="0 0 64 64" aria-hidden="true" class="${unlocked ? 'on' : 'off'} ${extra}">
      <circle cx="32" cy="32" r="27" fill="${unlocked ? '#8f3226' : '#1d2d31'}" stroke="${unlocked ? '#f0b07a' : '#3a5155'}" stroke-width="2.5"/>
      <circle cx="32" cy="32" r="21" fill="none" stroke="${unlocked ? '#f6d3a8' : '#33484c'}" stroke-width="1.4" stroke-dasharray="3 3"/>
      ${sealMark(seal.id, unlocked)}
    </svg>`;
  }
  function sealMark(id, on) {
    const c = on ? '#ffe9c8' : '#516a6e';
    switch (id) {
      case 'enroll': return `<path d="M20 36h24M24 29h16M24 43h12" stroke="${c}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
      case 'leaf': return `<path d="M32 46c-11-2-14-12-14-20 9 0 18 4 14 20Zm0 0c10-2 13-11 13-18-8 0-14 4-13 18Z" fill="${c}"/>`;
      case 'violet': return `<path d="M32 18l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z" fill="${c}"/>`;
      case 'egypt': return `<path d="M18 44h28l-5-14-9-8-9 8Z" fill="${c}"/><circle cx="32" cy="26" r="3" fill="#8f3226"/>`;
      case 'pirate': return `<circle cx="32" cy="28" r="9" fill="${c}"/><path d="M23 40l18 8M41 40l-18 8" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
      case 'blackgold': return `<circle cx="32" cy="32" r="10" fill="none" stroke="${c}" stroke-width="3"/><circle cx="32" cy="32" r="3" fill="${c}"/>`;
      case 'warrior': return `<path d="M22 20l10 24 10-24M27 38h10" stroke="${c}" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      default: return `<path d="M32 17l4.6 9.3 10.3 1.5-7.4 7.3 1.7 10.2L32 40.5l-9.2 4.8 1.7-10.2-7.4-7.3 10.3-1.5Z" fill="${c}"/>`;
    }
  }

  function sealCard(seal) {
    const save = s();
    const unlocked = save.campus.unlocks.includes(seal.id);
    const prog = sealProgress(save.owned, ctx.cards)[seal.id];
    const equipped = save.campus.equipped?.[seal.slot] === seal.id;
    const isFresh = fresh.includes(seal.id);
    const met = sealMet(seal.id, save.owned, ctx.cards);
    const pct = Math.min(100, Math.round(prog.got / prog.total * 100));
    return `<button class="seal-card ${unlocked ? 'unlocked' : ''} ${equipped ? 'equipped' : ''}" data-seal="${seal.id}" aria-label="${seal.name} ${unlocked ? '已解锁' : '未解锁'} ${prog.got}/${prog.total}">
      ${sealArt(seal, unlocked, isFresh ? 'pulse' : '')}
      <h3>${seal.name}</h3>
      <p>${seal.desc}</p>
      <div class="progressbar"><i style="width:${pct}%"></i></div>
      <small>${met ? '已达成' : prog.got + ' / ' + prog.total}${equipped ? ' · 已装备' : ''}</small>
    </button>`;
  }

  function preview() {
    const save = s();
    const eq = id => save.campus.equipped?.[id] ?? null;
    const cover = eq('cover'), arena = eq('arena'), back = eq('back'), title = eq('title'), nameplate = eq('nameplate'), entry = eq('entry');
    const coverCls = { leaf: 'pv-leaf', violet: 'pv-violet', gold: 'pv-gold' }[cover] ?? '';
    const arenaCls = { egypt: 'pv-egypt', pirate: 'pv-pirate' }[arena] ?? '';
    const titleSeal = title ? SEAL_BY_ID[title] : null;
    return `<section class="panel rows">
      <h3>已装备外观 <button class="arc-btn small" data-act="reset-equip" ${Object.keys(save.campus.equipped || {}).length ? '' : 'disabled'}>恢复默认</button></h3>
      <div class="preview-book ${coverCls}">
        ${nameplate ? `<div class="pv-plate">放学后圆卡摊 · 2026 · 入学纪念</div>` : '<div class="pv-plate dim">姓名贴未解锁</div>'}
        <div class="pv-title">${titleSeal ? titleSeal.name.split(' · ')[0] : '—'}</div>
        <div class="pv-coverline">${cover ? (cover === 'leaf' ? '绿叶封面' : cover === 'violet' ? '紫纹封面' : '黄金卡册') : '默认封面'}</div>
      </div>
      <div class="row">
        <div class="pv-arena ${arenaCls}"><span>${arena ? (arena === 'egypt' ? '埃及场地' : '船板场地') : '默认木桌'}</span></div>
        <div class="pv-back ${back ? 'pv-bg' : ''}"><img src="${ctx.backSrc}" alt="卡背预览"></div>
        <div class="pv-entry ${entry ? 'pv-warrior' : ''}"><span>${entry ? '勇士入场彩箔' : '默认入场'}</span></div>
      </div>
      <p class="muted">${Object.keys(save.campus.equipped || {}).length ? Object.entries(save.campus.equipped).map(([slot, id]) => SLOT_LABEL[slot] + '：' + SEAL_BY_ID[id].name).join(' · ') : '还没有装备任何外观，集齐条件后点纪念章装备。'}</p>
    </section>`;
  }

  function render() {
    const save = s();
    const unlocked = save.campus.unlocks.length;
    ctx.root.innerHTML = `
      <div class="head"><div><h2>卡册成就馆</h2><p>软木板、白边照片和盖章收集册：达成自动盖章，外观要自己挑。</p></div>
        <div class="record">已解锁 <b>${unlocked} / ${SEALS.length}</b> · 收藏 <b>${Object.keys(save.owned).filter(id => save.owned[id] > 0).length} / ${ctx.pool.length}</b> 种</div></div>
      <div class="cols">
        <section><div class="seal-wall">${SEALS.map(sealCard).join('')}</div></section>
        ${preview()}
      </div>`;
  }

  function openSeal(id) {
    const seal = SEAL_BY_ID[id];
    const save = s();
    const unlocked = save.campus.unlocks.includes(id);
    const prog = sealProgress(save.owned, ctx.cards)[id];
    const equipped = save.campus.equipped?.[seal.slot] === id;
    let missing = '';
    if (['egypt', 'pirate', 'blackgold', 'warrior', 'legend'].includes(id)) {
      const world = { egypt: '神秘埃及', pirate: '海盗港湾' }[id];
      const tier = { blackgold: '黑金', warrior: '勇士' }[id];
      const list = ctx.pool.filter(c => (world && c.world === world) || (tier && c.tier === tier) || id === 'legend');
      const lack = list.filter(c => (save.owned[c.id] ?? 0) === 0);
      missing = lack.length ? `<p class="muted">还缺：${lack.slice(0, 10).map(c => c.name).join('、')}${lack.length > 10 ? ` 等 ${lack.length} 种` : ''}</p>` : '';
    } else if (id === 'leaf' || id === 'violet') {
      const pool = ctx.pool.filter(c => c.faction === (id === 'leaf' ? '植物' : '僵尸'));
      const lack = Math.max(0, 10 - prog.got);
      missing = `<p class="muted">再收 ${lack} 种${id === 'leaf' ? '植物' : '僵尸'}即可（当前 ${prog.got} / 10）。</p>`;
    }
    ctx.sheet.open(`<button class="close" data-close-sheet aria-label="关闭">×</button>
      <div class="row" style="align-items:center;gap:14px">${sealArt(seal, unlocked)}<div><h2 id="arc-sheet-title">${seal.name}</h2><p class="soft">${seal.desc} · ${prog.got} / ${prog.total}</p></div></div>
      <p><b>装备后：</b>${seal.effect}</p>${missing}
      ${unlocked ? `<div class="actions">${equipped ? `<button class="arc-btn" data-act="unequip" data-slot="${seal.slot}">卸下</button>` : ''}<button class="arc-btn primary" data-act="equip" data-seal="${id}" ${equipped ? 'disabled' : ''}>${equipped ? '已装备' : '装备这个外观'}</button></div>` : '<p class="bad">尚未达成。' + (seal.slot === 'cover' || seal.slot === 'arena' || seal.slot === 'back' || seal.slot === 'entry' || seal.slot === 'title' ? '达成后自动解锁，可随时回来装备。' : '') + '</p>'}`);
  }

  async function handleAct(act, el) {
    if (act === 'equip') {
      const id = el.dataset.seal;
      await ctx.tx(save => { const r = equipSeal(save.campus, id); return r.ok || false; });
      ctx.sfx('land'); ctx.sheet.close(); render();
    } else if (act === 'unequip') {
      const slot = el.dataset.slot;
      await ctx.tx(save => { const r = unequipSlot(save.campus, slot); return r.ok || false; });
      ctx.sheet.close(); render();
    } else if (act === 'reset-equip') {
      await ctx.tx(save => { resetEquipped(save.campus); return true; });
      ctx.toast('外观已恢复默认'); render();
    }
  }
  ctx.onSheetClick(event => {
    const el = event.target.closest('[data-act]');
    if (el) handleAct(el.dataset.act, el);
  });
  ctx.root.addEventListener('click', async event => {
    const sealBtn = event.target.closest('[data-seal]');
    if (sealBtn && !sealBtn.dataset.act) {
      openSeal(sealBtn.dataset.seal);
      return;
    }
    const el = event.target.closest('[data-act]');
    if (el) handleAct(el.dataset.act, el);
  });

  // First look at newly unlocked seals plays the stamp pulse once.
  const save = s();
  const seen = save.campus.records?.seenSeals ?? [];
  const newly = save.campus.unlocks.filter(id => !seen.includes(id));
  if (newly.length) { fresh.push(...newly); render(); await markSeen(newly); ctx.sfx('land'); }
  render();
  return () => {};
}

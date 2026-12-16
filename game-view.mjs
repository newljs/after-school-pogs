import { BOX_SIZE, PACK_SIZE, STARTER_CARDS, STRIKE_TIMING, wagerCopies } from './game-state.mjs?v=arena-all-cards-1';
import { roles, traps } from './battle/engine.mjs';

const effectsRoot = './美术素材/effects/';
export const tearEffect = effectsRoot + 'fx-pack-tear.png';
export const impactEffect = effectsRoot + 'fx-chalk-impact.png';
export const tierStyles = {
  经典: { color: '#b7c795', name: 'classic' },
  稀有: { color: '#80cdff', name: 'rare', effect: effectsRoot + 'fx-silver-edge.png' },
  究极: { color: '#6cf8d8', name: 'ultimate', effect: effectsRoot + 'fx-aqua-burst.png' },
  黑金: { color: '#ffcc68', name: 'black', effect: effectsRoot + 'fx-gold-shockwave.png' },
  勇士: { color: '#ffa7e6', name: 'champion', effect: effectsRoot + 'fx-champion-ribbon.png' },
};

export const slotNumber = slot => String(slot + 1).padStart(2, '0');
const image = (src, alt = '', classes = '') => `<img src="${src}" alt="${alt}" class="${classes}" draggable="false">`;
const action = (text, attrs, style = '') => `<button class="action ${style}" ${attrs}>${text}</button>`;
const heading = (title, description, right = '', css = '') =>
  `<div class="heading ${css}"><div><h1>${title}</h1><p>${description}</p></div>${right}</div>`;

function pitchIllustration(media, front) {
  return `<div class="pitch-mini" aria-hidden="true">${image(front)}${image(media.back)}</div>`;
}

export function shopView({ save, cards, media, page, selected, getCard }) {
  const remaining = save.box.filter(pack => !pack.bought).length;
  const owned = cards.filter(card => save.owned[card.id] > 0);
  const displayed = [...owned].reverse().slice(0, 3);
  const picked = save.box[selected];
  const nextPage = page < BOX_SIZE / 8 - 1;
  const buy = save.pending
    ? action('继续拆包', 'data-nav="open"')
    : remaining === 0
      ? action('今日售罄', 'disabled')
      : save.coins === 0
        ? action('零花钱不足', 'disabled')
        : action('买下这包 <span class="buy-price"><i class="coin" aria-hidden="true"></i>1</span>',
          `data-action="buy" data-box-day="${save.boxDay}" ${!picked || picked.bought ? 'disabled' : ''}`);
  const status = save.pending
    ? `第 ${slotNumber(save.pending.slot)} 包等你拆`
    : picked && !picked.bought
      ? `已选第 ${slotNumber(selected)} 包${selected === 0 && save.boxNumber === 1 ? ' · 新手包' : ''}`
      : remaining === 0 ? '明天再来，新的一盒零点上架。' : '从下方卡盒挑一包';
  const slots = save.box.slice(page * 8, (page + 1) * 8).map((pack, index) => {
    const slot = page * 8 + index;
    const label = slotNumber(slot);
    return `<button class="slot" data-slot="${slot}" aria-pressed="${slot === selected}" ${pack.bought ? 'disabled' : ''}
      aria-label="第 ${label} 包${pack.bought ? ' 已售' : ''}">${image(media.bag)}<span>${pack.bought ? '已售' : label}</span></button>`;
  }).join('');
  return heading('小卖部', '每天只卖一盒，卖完明天再来。',
    '<button class="small-link text-button" data-action="odds">卡池与规则</button>') + `
    <div class="shop-layout">
      <div class="shop-stock">
        <section class="hero" aria-label="时空圆卡">
          <div class="hero-copy">
            <span class="series">时空圆卡</span>
            <h2>今天拆<br>哪一包？</h2>
            <p class="hero-meta"><b>40</b> 包/盒 <i class="sep"></i><b>5</b> 张/包</p>
            ${buy}
            <p class="hero-note" id="selected-note">${status}</p>
          </div>
          <div class="hero-art" aria-hidden="true">
            ${image(media.openBox, '', 'box-art')}${image(media.bag, '', 'bag-art')}
            ${image(getCard('small-classic-01').src, '', 'desk-pog')}
            ${image(media.back, '', 'desk-pog pog-two')}
          </div>
        </section>
        <section class="panel shelf" aria-label="可选卡包">
          <div class="section-top">
            <div><h2>卡盒 <small>第 ${save.boxNumber} 盒 · 剩 ${remaining} / ${BOX_SIZE} 包</small></h2></div>
            <div class="shelf-pagers">
              <button class="pager" data-action="page-prev" aria-label="上一组卡包" ${page === 0 ? 'disabled' : ''}>‹</button>
              <button class="pager" data-action="page-next" aria-label="下一组卡包" ${!nextPage ? 'disabled' : ''}>›</button>
            </div>
          </div>
          <div class="slots">${slots}</div>
        </section>
      </div>
      <aside class="aside">
        <section class="panel side-card">
          <div class="side-title"><h2>我的卡册</h2><small>${owned.length} / ${cards.length} 种</small></div>
          <div class="side-art" aria-hidden="true">${displayed.map(card => image(card.src)).join('')}</div>
          <span class="progress" aria-hidden="true"><i style="width:${owned.length / cards.length * 100}%"></i></span>
          <p class="side-caption">${save.packsOpened === 0 ? '已赠送 3 张入门圆卡' : `共 ${Object.values(save.owned).reduce((total, count) => total + count, 0)} 张圆卡`}</p>
          ${action('翻开卡册', 'data-nav="album"', 'secondary')}
        </section>
        <section class="panel side-card">
          <div class="side-title"><h2>水泥拍卡场</h2></div>
          ${pitchIllustration(media, getCard('table-07').src)}
          <p class="side-caption">借卡练习，或挑三张已收集的卡比一局。</p>
          ${action('去拍卡', 'data-nav="arena"', 'secondary')}
        </section>
      </aside>
    </div>`;
}

function packCard(item, slot, pack, media, deal) {
  const { color, effect, name } = tierStyles[item.tier];
  const shown = pack.revealed.includes(slot);
  const count = pack.receipt[slot];
  return `<button class="reveal-card tier-${name} ${item.displayScale > 1 ? 'champion' : ''} ${shown ? 'revealed' : ''} ${deal ? 'deal' : ''}"
      data-reveal="${slot}" style="--r:${color};--fall:${slot * 65}ms"
      aria-label="${shown ? item.name : `翻开第 ${slot + 1} 张卡`}">
    <span class="aura"></span>
    <span class="disc-wrap" aria-hidden="true">
      ${effect ? '<span class="reveal-wave"></span>' : ''}
      <span class="disc-visual">${image(media.back, '', 'disc-face disc-back')}${image(item.src, '', 'disc-face disc-front')}<span class="foil-surface disc-foil"></span></span>
      ${effect ? image(effect, '', 'reveal-fx') : ''}
    </span>
    <span class="reveal-text"><span class="reveal-name">${shown ? item.name : ''}</span>
      <small>${shown ? `${item.tier} · ${count === 1 ? '首次收集' : `第 ${count} 张`}` : '<span class="hidden-default">点击翻开</span><span class="hidden-hint">发现箔光</span>'}</small>
    </span>
  </button>`;
}

export function packView({ save, media, getCard, deal }) {
  const pack = save.pending;
  const opened = pack.opened;
  const all = pack.revealed.length === PACK_SIZE;
  const body = opened
    ? `<div class="reveal-grid" aria-label="五张圆卡">${pack.cards.map((id, slot) => packCard(getCard(id), slot, pack, media, deal)).join('')}</div>`
    : `<div class="tear-area">
        <div class="tear-prop" aria-hidden="true">${image(media.bag, '', 'foil-bag bag-body')}<span class="tear-edge"></span>${image(media.bag, '', 'foil-bag bag-strip')}${image(tearEffect, '', 'seal-light')}</div>
        <button class="seam" data-action="tear" aria-label="沿封口横向拖动，或点击撕开"></button>
      </div>
      <div class="tear-helper"><span>沿封口横向划开</span>${action('帮我撕开', 'data-action="tear"', 'ghost')}</div>`;
  return heading('拆卡包', `第 ${slotNumber(pack.slot)} 包 · ${opened ? '任选一张，看看背面透出的箔光。' : '按住袋口横向拖动，撕开封条。'}`,
    '<button class="small-link text-button" data-nav="shop">回到小卖部</button>') + `
    <section class="open-stage ${opened ? 'has-cards' : ''}" aria-label="${opened ? '翻卡桌' : '撕包桌'}">${body}</section>
    <div class="scene-controls" ${!opened ? 'hidden' : ''}>
      <p id="reveal-count" aria-live="polite">已翻开 ${pack.revealed.length} / ${PACK_SIZE} 张</p>
      <div class="controls-group">
        ${action('全部翻开', `data-action="reveal-all" ${all ? 'disabled' : ''}`, 'secondary')}
        ${action('放进卡册', `data-action="collect" ${all ? '' : 'disabled'}`)}
      </div>
    </div>`;
}

function albumCard(card, count, { attrs = `data-detail="${card.id}"`, picked = false,
  subtitle = `${card.tier}${count ? '' : ' · 未收集'}` } = {}) {
  const { color, name } = tierStyles[card.tier];
  return `<button class="album-card tier-${name} ${count ? '' : 'locked'} ${picked ? 'picked' : ''}" style="--r:${color}"
    ${attrs} ${count ? '' : 'disabled'}>
    ${count ? `<span class="qty">×${count}</span>` : ''}
    <span class="card-thumb"><img src="${card.src}" alt="" loading="lazy" decoding="async" draggable="false">${count ? '<span class="foil-surface" aria-hidden="true"></span>' : ''}</span>
    <b title="${card.name}">${card.name}</b>
    <small>${subtitle}</small>
  </button>`;
}

const albumWorlds = ['神秘埃及', '海盗港湾', '狂野西部', '功夫世界', '未来世界',
  '黑暗时代', '巨浪沙滩', '冰河世界', '摩登世界', '神秘遗迹', '其他主题'];
const albumFactions = [['all', '全部'], ['植物', '植物'], ['僵尸', '僵尸']];
const hasCard = (save, card) => (save.owned[card.id] ?? 0) > 0;

export function groupAlbum(cards, save, { faction, tier, status, query }) {
  const worlds = new Map(albumWorlds.map(world => [world, []]));
  for (const card of cards) {
    if (faction !== 'all' && card.faction !== faction) continue;
    const world = card.world || '其他主题';
    if (!worlds.has(world)) worlds.set(world, []);
    worlds.get(world).push(card);
  }
  const groups = [];
  for (const [world, roster] of worlds) {
    const missing = roster.filter(card => !hasCard(save, card));
    const results = roster.filter(card =>
      (tier === 'all' || card.tier === tier) &&
      (status === 'all' || hasCard(save, card) === (status === 'owned')) &&
      (!query || card.name.includes(query)));
    if (results.length) groups.push({ world, total: roster.length, collected: roster.length - missing.length, missing, results });
  }
  return groups;
}

function cardPager(page, pages, actionPrefix) {
  if (pages <= 1) return '';
  return `<div class="album-pager">
    ${action('上一页', `data-action="${actionPrefix}-prev" ${page === 0 ? 'disabled' : ''}`, 'secondary')}
    <span>第 ${page + 1} / ${pages} 页</span>
    ${action('下一页', `data-action="${actionPrefix}-next" ${page + 1 >= pages ? 'disabled' : ''}`, 'secondary')}
  </div>`;
}

function albumFactionButtons(cards, save, selected) {
  return albumFactions.map(([value, label]) => {
    const roster = value === 'all' ? cards : cards.filter(card => card.faction === value);
    const collected = roster.filter(card => hasCard(save, card)).length;
    return `<button type="button" data-album-faction="${value}" aria-pressed="${value === selected}" class="album-faction">
      <b>${label}</b><span>${collected} / ${roster.length} 种</span>
    </button>`;
  }).join('');
}

function worldAlbum(group, groups, page, pageSize, save) {
  const pages = Math.max(1, Math.ceil(group.results.length / pageSize));
  const visible = group.results.slice(page * pageSize, (page + 1) * pageSize);
  return `<section class="panel album-layout" aria-label="世界卡册">
    <div class="album-world-heading">
      <select id="album-world" aria-label="世界主题">
        ${groups.map(item => `<option value="${item.world}" ${item === group ? 'selected' : ''}>${item.world} · ${item.collected}/${item.total} · ${item.missing.length ? `缺 ${item.missing.length}` : '已集齐'}</option>`).join('')}
      </select>
      ${group.missing.length
        ? `<button class="small-link text-button" data-action="missing-cards">查看缺卡（${group.missing.length}）</button>`
        : '<span>已集齐</span>'}
    </div>
    <div class="album-grid">${visible.map(card => albumCard(card, save.owned[card.id] ?? 0)).join('')}</div>
    ${cardPager(page, pages, 'album')}
  </section>`;
}

export function albumView({ save, cards, groups, current, faction, tier, status, page, pageSize }) {
  const count = cards.filter(card => hasCard(save, card)).length;
  const levels = [['all', '全部等级'], ...Object.keys(tierStyles).map(level => [level, level])];
  const statuses = [['all', '全部状态'], ['owned', '已收集'], ['missing', '未收集']];
  const options = (items, selected) => items.map(([value, label]) =>
    `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`).join('');
  return heading('我的卡册', `已收集 <strong class="summary-count">${count} / ${cards.length}</strong> 种圆卡。`, `
    <div class="album-controls">
      <form class="filter-group" id="album-search">
        <input type="search" name="search" placeholder="搜卡名" aria-label="搜卡名" maxlength="35">
        ${action('搜索', 'type="submit"', 'secondary')}
      </form>
      <div class="filter-group album-selects">
        <select id="album-filter" aria-label="按等级筛选">${options(levels, tier)}</select>
        <select id="album-status" aria-label="按收集状态筛选">${options(statuses, status)}</select>
      </div>
    </div>`, 'album-heading') + `
    <div class="album-factions" role="group" aria-label="选择阵营">${albumFactionButtons(cards, save, faction)}</div>
    ${current ? worldAlbum(current, groups, page, pageSize, save)
      : '<div class="panel"><p class="empty" role="status">没有符合条件的圆卡。</p></div>'}`;
}

export function missingCardDetail(group, page, pageSize, wish = []) {
  const visible = group.missing.slice(page * pageSize, (page + 1) * pageSize);
  const wished = id => wish.some(item => item.id === id);
  return `<div class="dialog-head">
      <div><h2 id="dialog-title">${group.world}缺卡名单</h2><p>已收集 ${group.collected} / ${group.total} 种 · 缺 ${group.missing.length} 种 · 心愿单 ${wish.length} / 5</p></div>
      <button class="dialog-close" data-action="close-dialog" aria-label="关闭">×</button>
    </div>
    <ul class="missing-card-names with-wish">${visible.map(card => `<li><b>${card.name}</b><span>${card.tier}</span>
      <button class="wish-toggle ${wished(card.id) ? 'on' : ''}" data-action="wish" data-card-id="${card.id}" aria-pressed="${wished(card.id)}" aria-label="${wished(card.id) ? '取消许愿' : '加入心愿单'} ${card.name}">${wished(card.id) ? '★ 已许愿' : '☆ 许愿'}</button></li>`).join('')}</ul>
    ${wish.length ? `<p class="wish-list">心愿单：${wish.map(item => item.name).join('、')}</p>` : '<p class="wish-list">点「☆ 许愿」把缺卡加入心愿单（最多 5 张），下次换卡或拆包时会优先提醒。</p>'}
    ${cardPager(page, Math.ceil(group.missing.length / pageSize), 'missing')}`;
}

function strikeMeter(isPlayer, showBack) {
  const percent = value => (value * 100).toFixed(1) + '%';
  const zones = [
    '--good-start:' + percent(STRIKE_TIMING.goodStart),
    '--perfect-start:' + percent(STRIKE_TIMING.perfectStart),
    '--perfect-end:' + percent(STRIKE_TIMING.perfectEnd),
    '--good-end:' + percent(STRIKE_TIMING.goodEnd),
  ].join(';');
  return `<section class="panel strike-meter" data-phase="${isPlayer ? 'idle' : 'waiting'}" style="${zones}" aria-label="拍卡蓄力条">
    <div class="timing-meter-body">
      <div class="timing-meter-title"><b>蓄力时机</b><span class="timing-feedback" aria-live="polite">${isPlayer ? '瞄准后开始' : '轮到电脑'}</span></div>
      <div class="timing-scale" aria-hidden="true">
        <div class="timing-track"><span class="timing-sweet"></span><i class="timing-needle"></i></div>
        <div class="timing-labels"><span>偏轻</span><span>最佳区</span><span>过猛</span></div>
      </div>
    </div>
    ${action(isPlayer ? '开始蓄力' : '电脑回合', `data-action="charge-strike" ${!isPlayer || showBack ? 'disabled' : ''}`)}
  </section>`;
}

function arenaLineup(cards, { editing = false } = {}) {
  return `<ol class="arena-lineup" aria-label="${editing ? '已选出战卡' : '本局三张出战卡'}">
    ${cards.map(({ card, label, status }, index) => {
      if (!card) return `<li class="lineup-slot empty-slot"><span>第 ${index + 1} 张待选</span></li>`;
      const face = `${image(card.src)}<span><b title="${card.name}">${card.name}</b><small>${label}</small></span>`;
      return `<li class="lineup-slot ${status || ''}">${editing
        ? `<button class="lineup-entry" data-action="remove-wager" data-wager-slot="${index}" aria-label="移除第 ${index + 1} 张出战卡 ${card.name}">${face}<i aria-hidden="true">×</i></button>`
        : `<div class="lineup-entry">${face}</div>`}</li>`;
    }).join('')}
  </ol>`;
}

function matchLineup(match, getCard) {
  const defenses = match.records.filter(record => !record.isPlayer);
  return arenaLineup(match.player.map((id, round) => {
    const defense = defenses[round];
    const status = defense ? (defense.flipped ? 'lost' : 'kept') : round === Math.floor(match.turn / 2) ? 'current' : '';
    const label = { lost: '对手赢走', kept: '已保留', current: '本轮出战' }[status] ?? '待出战';
    return { card: getCard(id), label, status };
  }));
}

export function arenaView({ save, media, mode, selected, getCard, practice, message, page, pageSize, owned }) {
  const title = (text, description, right = '') => heading(text, description, right);
  const menu = '<button class="small-link text-button" data-action="arena-menu">场地选择</button>';
  if (mode === 'menu') {
    const resume = save.match && save.match.turn < 6;
    return title('拍卡场', '把对手的卡拍到背面朝上，就能赢下那张卡。') + `
      <div class="arena-choices">
        <section class="panel arena-choice">
          ${pitchIllustration(media, getCard('table-07').src)}<h2>练习场</h2>
          <p>用借来的卡练手。瞄准边缘，在金色区锁定力度。</p>
          ${action('借卡练习', 'data-action="practice"')}
        </section>
        <section class="panel arena-choice">
          ${pitchIllustration(media, getCard('small-rare-01').src)}<h2>赢卡场</h2>
          <p>带 3 张已收集的圆卡与电脑轮流拍。被对手拍翻的卡会输给对手。</p>
          <div class="controls-group">
            ${action(resume ? '继续本局' : '挑卡开局', `data-action="${resume ? 'resume-match' : 'choose'}"`, 'secondary')}
            ${!resume && save.match ? '<button class="small-link text-button" data-action="resume-match">查看上局结果</button>' : ''}
          </div>
        </section>
      </div>`;
  }
  if (mode === 'choose') {
    const copies = owned.reduce((total, card) => total + wagerCopies(save, card), 0);
    const lineup = Array.from({ length: 3 }, (_, index) => ({
      card: selected[index] && getCard(selected[index]), label: `第 ${index + 1} 张`,
    }));
    return title('挑选拍卡', '被拍翻会失去这张卡。出手卡等级较高时，擦边更容易拍翻。', menu) + `
      <section class="panel choose-panel">
        <div class="wager-summary"><b>已选 ${selected.length} / 3</b><span>持有 ${owned.length} 种 · 可出战 ${copies} 张</span></div>
        ${arenaLineup(lineup, { editing: true })}
        ${owned.length ? `<div class="album-grid" aria-label="所有已持有圆卡">${owned.slice(page * pageSize, (page + 1) * pageSize).map(card => {
          const count = wagerCopies(save, card);
          const used = selected.filter(id => id === card.id).length;
          return albumCard(card, count, {
            picked: used > 0,
            subtitle: used===count ? '已选完 · 有失卡风险' : used ? `已选 ${used} / ${count}` :
              count===1 ? '仅此一张' : card.displayScale > 1 ? '勇士大卡' : card.tier,
            attrs: `data-wager="${card.id}" aria-pressed="${used > 0}" aria-label="${card.name}，持有 ${count} 张，已选 ${used} 张"`,
          });
        }).join('')}</div>` : ''}
        ${cardPager(page, Math.ceil(owned.length / pageSize), 'wager')}
        ${copies < 3 ? '<p class="side-caption">持有 3 张圆卡就能开局，也可以先借卡练习。</p>' : ''}
        <div class="controls-group">
          ${action('开局拍卡', `data-action="start-match" ${selected.length === 3 ? '' : 'disabled'}`)}
          ${action('清空选择', 'data-action="clear-wager"', 'secondary')}
          ${action('去小卖部', 'data-nav="shop"', 'secondary')}
        </div>
      </section>`;
  }
  const match = save.match;
  if (mode === 'match' && match.turn >= 6) {
    const wins = match.records.filter(record => record.isPlayer && record.flipped);
    const losses = match.records.filter(record => !record.isPlayer && record.flipped);
    return title('本局结束', '赢下的卡已进卡册，本局奖励已到账。', menu) + `
      <section class="panel result-box">
        <h2>赢 ${wins.length} 张 · 输 ${losses.length} 张</h2>
        <p>获得 1 枚零花钱</p>
        ${matchLineup(match, getCard)}
        <ul class="result-items">${match.records.map(record => `<li>${record.isPlayer ? '你' : '电脑'}${record.flipped ? '拍翻' : '没拍翻'}「${getCard(record.target).name}」</li>`).join('')}</ul>
        <div class="controls-group">${action('回小卖部', 'data-nav="shop"')}${action('翻卡册', 'data-nav="album"', 'secondary')}${action('再来一局', 'data-action="choose"', 'secondary')}</div>
      </section>`;
  }
  const isPractice = mode === 'practice';
  const isPlayer = isPractice || match.turn % 2 === 0;
  const round = isPractice ? 0 : Math.floor(match.turn / 2);
  const target = getCard(isPractice ? practice.card : (isPlayer ? match.enemy : match.player)[round]);
  const attacker = getCard(isPractice ? STARTER_CARDS[0] : (isPlayer ? match.player : match.enemy)[round]);
  const showBack = isPractice && practice.turned;
  return title(isPractice ? '练习场' : '赢卡场', '瞄准边缘，等指针走进金色区，再锁定力度出手。', menu) + `
    <div class="panel arena-header"><b>${isPractice ? '借卡练手' : `第 ${round + 1} / 3 轮 · ${isPlayer ? '轮到你拍' : '轮到电脑拍'}`}</b>
      <span>${isPractice ? '练习用卡会自动摆回' : `你赢 ${match.records.filter(x => x.isPlayer && x.flipped).length} 张 · 对手赢 ${match.records.filter(x => !x.isPlayer && x.flipped).length} 张`}</span>
      ${isPractice ? '' : matchLineup(match, getCard)}
    </div>
    ${strikeMeter(isPlayer, showBack)}
    <div class="arena-field" tabindex="0" aria-label="拍卡区域。用手持圆卡的前沿对准目标卡边缘。点击落点或拖动决定来向。方向键或左摇杆瞄准，空格键或手柄 A 键开始蓄力，再按一次锁定力度。">
      <div class="arena-info"><span id="arena-feedback" aria-live="polite">${message || (isPlayer ? `目标卡 · ${target.name}` : `电脑正瞄准你的 ${target.name}`)}</span></div>
      <div class="arena-target ${showBack ? 'turned' : ''}" data-target="${target.id}">${image(showBack ? media.back : target.src, target.name)}</div>
      <div class="arena-grip" data-attacker="${attacker.id}" data-side="${isPlayer ? 'player' : 'cpu'}" ${!isPlayer || showBack ? 'hidden' : ''} aria-hidden="true">
        <div class="arena-grip-motion"><div class="arena-grip-pose">
          ${image(attacker.src, '', 'arena-held-card')}
          ${image(effectsRoot + 'arena-holding-hand.webp', '', 'arena-grip-hand')}
        </div></div>
      </div>
    </div>
    <div class="scene-controls">
      <p>${isPractice ? '用手里圆卡的前沿瞄准，点场地开始蓄力，再点一次出手。' : '卡片停稳后，以正反面结算。'}</p>
      ${isPractice ? `<div class="controls-group">${action('示范一拍', 'data-action="demo"', 'secondary')}${action('重新摆卡', 'data-action="reset-practice"', 'secondary')}</div>` : ''}
    </div>`;
}

export function cardDetail(card, count, rounds = 0, extra = {}) {
  const { color, name } = tierStyles[card.tier];
  const unit = roles[card.id];
  const brawl = unit ? `${unit[1]} · ${unit[2]} 攻 / ${unit[3]} 命 · ${unit[4]}` :
    traps[card.id] ? '伏击 · ' + traps[card.id] : '';
  const copy = extra.held != null ? `<p class="copy-summary">持有 ${extra.held} · 出战 ${extra.reserved ?? 0} · 可交换 ${extra.tradable ?? 0}${extra.foil ? ' · <b class="foil-mark">已制闪 ✦</b>' : ''}</p>` : '';
  return `<div class="dialog-head"><div><h2 id="dialog-title">${card.name}</h2><p>${card.tier}${card.displayScale > 1 ? '大卡' : ''} · 已有 ${count} 张</p></div>
      <button class="dialog-close" data-action="close-dialog" aria-label="关闭">×</button></div>
    <div class="tilt-card tier-${name} ${extra.foil ? 'foil-on' : ''}" style="--r:${color}"><div class="tilt-art">${image(card.src, card.name)}<span class="foil-surface" aria-hidden="true"></span></div></div>
    <div class="stats"><div><small>星级</small><b>${card.stars} 星</b></div><div><small>攻击力</small><b>${card.attack}</b></div><div><small>防御力</small><b>${card.defense}</b></div></div>
    ${copy}
    <div class="scene-controls"><p>${brawl ? `<b>圆卡乱斗 · 出战 ${Number(rounds)||0} 轮</b><br>${brawl}` : '拖动卡面，看看箔纹的反光。'}</p>${action('看卡背', 'data-action="detail-flip"', 'secondary')}</div>`;
}

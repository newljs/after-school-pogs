// 课间玩法外壳：加载卡池与存档，按 hash 挂载各模式视图，提供焦点导航、弹层与音效。
import { createStore } from './modes/store.mjs?v=1';
import { createGameAudio } from './game-audio.mjs';
import { createGamepad } from './gamepad.mjs';

const assetRoot = './实物圆卡重绘/';
const ROUTES = {
  c05: './modes/workshop/view.mjs',
  c06: './modes/achievements/view.mjs',
  p04: './modes/stack/view.mjs',
  p05: './modes/twop/view.mjs',
  m01: './modes/mini/views/memory.mjs',
  m02: './modes/mini/views/guess.mjs',
  m03: './modes/mini/views/slingshot.mjs',
  m04: './modes/mini/views/bowling.mjs',
  m05: './modes/mini/views/reaction.mjs',
  m06: './modes/mini/views/fakecard.mjs',
  m07: './modes/mini/views/bingo.mjs',
  b03: './modes/puzzle/view.mjs',
  b04: './modes/duel/view.mjs',
  b05: './modes/packduel/view.mjs',
};
const B_MODES = new Set(['b03', 'b04', 'b05']);
const root = document.querySelector('#arc-root');
const sheetEl = document.querySelector('#arc-sheet');
const rulesEl = document.querySelector('#arc-rules');
const toastEl = document.querySelector('#arc-toast');
const titleEl = document.querySelector('#arc-title');
const backEl = document.querySelector('#arc-back');
const audio = createGameAudio();
let cards, pool, backSrc, store, sound = false;
let cleanup = null, toastTimer, mountedKey = '', viewRoot = null;
const input = { captured: false, handler: null };
let escapeHandler = null, sheetHandler = null;

function toast(message, ms = 2600) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}
function openSheet(html) {
  sheetEl.innerHTML = html;
  if (!sheetEl.open) sheetEl.showModal();
}
function closeSheet() { if (sheetEl.open) sheetEl.close(); }
function openHelp(html) {
  rulesEl.innerHTML = '<button class="close" data-close-rules aria-label="关闭">×</button>' + html;
  if (!rulesEl.open) rulesEl.showModal();
}
function closeHelp() { if (rulesEl.open) rulesEl.close(); }
function syncChrome() {
  if (!store) return;
  document.querySelector('#arc-coins').textContent = store.save.coins;
  document.querySelector('#arc-shards').textContent = store.save.campus?.wallet?.shards ?? 0;
  const btn = document.querySelector('#arc-sound');
  btn.textContent = sound ? '♪ 有声' : '♪ 静音';
  btn.setAttribute('aria-pressed', String(sound));
  audio.update('shop', sound && !document.hidden);
  backEl.href = B_MODES.has(currentRoute()) ? './brawl.html' : './index.html';
  backEl.innerHTML = B_MODES.has(currentRoute()) ? '<span aria-hidden="true">‹</span> 圆卡乱斗' : '<span aria-hidden="true">‹</span> 圆卡摊';
}
const currentRoute = () => (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home').toLowerCase();

const ctx = {
  get root() { return viewRoot || root; },
  audio,
  input,
  get cards() { return cards; },
  get pool() { return pool; },
  get backSrc() { return backSrc; },
  get store() { return store; },
  get save() { return store.save; },
  tx: async fn => { const res = await store.tx(fn); syncChrome(); return res; },
  toast, syncChrome,
  sheet: { open: openSheet, close: closeSheet, get el() { return sheetEl; } },
  help: { open: openHelp, close: closeHelp },
  title(text) { titleEl.textContent = text; document.title = text + ' · 放学后圆卡摊'; },
  onEscape(fn) { escapeHandler = fn; },
  onInput(handler) { input.handler = handler; },
  onSheetClick(handler) { sheetHandler = handler; },
  captureInput(flag) { input.captured = Boolean(flag); },
  go(hash) { location.hash = hash; },
  card(id) { return cards[id]; },
  img(id) { return id && cards[id] ? cards[id].src : backSrc; },
  sfx: kind => audio.effect(kind),
};

/* ---------- focus navigation for keyboard + gamepad ---------- */
function visibleControls() {
  const scope = document.querySelector('dialog[open]') || document;
  return [...scope.querySelectorAll('button, a[href]')].filter(el => !el.disabled && (el.getClientRects ? el.getClientRects().length : 1));
}
function moveFocus(direction) {
  const els = visibleControls();
  if (!els.length) return;
  const active = document.activeElement;
  let next = els.find(el => el.classList.contains('primary')) || els[0];
  if (els.includes(active)) {
    const horizontal = direction === 'right' || direction === 'left';
    const sign = ['down', 'right'].includes(direction) ? 1 : -1;
    const center = el => { const r = el.getBoundingClientRect(); return horizontal ? [r.left + r.width / 2, r.top + r.height / 2] : [r.top + r.height / 2, r.left + r.width / 2]; };
    const [x, y] = center(active);
    let best = Infinity;
    next = active;
    for (const el of els) {
      const [u, v] = center(el);
      const delta = (u - x) * sign;
      if (delta <= 3) continue;
      const score = delta + Math.abs(v - y) * 2;
      if (score < best) { best = score; next = el; }
    }
  }
  next?.focus({ preventScroll: true });
  next?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || input.captured) return;
  if (!event.key.startsWith('Arrow')) return;
  event.preventDefault();
  moveFocus(event.key.slice(5).toLowerCase());
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) escapeHandler?.();
  if (!sound) return;
  audio.unlock();
}, true);
document.addEventListener('pointerdown', () => { if (sound) audio.unlock(); }, { passive: true });

createGamepad({
  getMode: () => document.hidden ? 'off' : 'nav',
  onDirection(dir) { if (input.captured) input.handler?.('direction', dir); else moveFocus(dir); },
  onPress(key) {
    if (input.captured) { input.handler?.('press', key); return; }
    const scope = document.querySelector('dialog[open]');
    if (key === 'b') { if (scope) scope.close(); else escapeHandler?.(); return; }
    if (key === 'a') { const a = document.activeElement; if (a?.matches?.('button,a[href]')) a.click(); else moveFocus('down'); return; }
    if (key === 'start') { openHelp('<h2>操作说明</h2><p>方向键或手柄十字键移动焦点，回车或 A 确认，Esc 或 B 取消返回。</p>'); return; }
    if (key === 'y') { (scope || root).querySelector('.arc-btn.primary')?.click(); }
  },
});
document.querySelector('#arc-sound').addEventListener('click', () => {
  sound = !sound;
  if (sound) audio.unlock();
  syncChrome();
});
document.querySelector('#arc-help').addEventListener('click', () => {
  ctx._openHelp?.();
});
sheetEl.addEventListener('click', e => {
  if (e.target === sheetEl) closeSheet();
  else if (e.target.closest('[data-close-sheet]')) closeSheet();
  else sheetHandler?.(e);
});
rulesEl.addEventListener('click', e => {
  if (e.target === rulesEl || e.target.closest('[data-close-rules]')) closeHelp();
});

window.addEventListener('storage', () => syncChrome());

/* ---------- router ---------- */
async function route() {
  const key = currentRoute();
  if (key === mountedKey) return;
  mountedKey = key;
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  escapeHandler = null;
  sheetHandler = null;
  input.captured = false;
  input.handler = null;
  ctx._openHelp = null;
  closeSheet(); closeHelp();
  titleEl.textContent = '课间玩法';
  backEl.href = './index.html';
  backEl.innerHTML = '<span aria-hidden="true">‹</span> 圆卡摊';
  root.innerHTML = '<div class="splash" role="status"><p>正在铺开圆卡…</p></div>';
  window.scrollTo(0, 0);
  try {
    const isHome = key === 'home' || key === '';
    const path = isHome ? './modes/menu.mjs' : ROUTES[key];
    if (!path) {
      root.innerHTML = '<div class="panel rows"><h3>没有这个玩法</h3><p class="soft">地址里的编号不存在。</p><a class="arc-btn primary" href="#home">回课间玩法</a></div>';
      titleEl.textContent = '课间玩法';
      return;
    }
    const mod = await import(path + '?v=1');
    root.innerHTML = '';
    viewRoot = document.createElement('div');
    viewRoot.className = 'arc-view';
    root.append(viewRoot);
    cleanup = await mod.mount(ctx, { route: key });
    syncChrome();
  } catch (err) {
    console.error(err);
    root.innerHTML = '<div class="panel rows"><h3>加载失败</h3><p class="soft">' + String(err.message || err) + '</p><p><button class="arc-btn primary" onclick="location.reload()">重新打开</button> <a class="arc-btn" href="#home" data-soft>回玩法列表</a></p></div>';
  }
}

async function boot() {
  const response = await fetch(assetRoot + 'manifest.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('无法读取卡池 ' + response.status);
  const manifest = await response.json();
  pool = manifest.cards;
  cards = Object.fromEntries(pool.map(c => [c.id, { ...c, src: assetRoot + c.file }]));
  backSrc = assetRoot + manifest.back.file;
  store = createStore(cards);
  store.init();
  sound = !store.save.muted;
  store.listen(extra => {
    syncChrome();
    if (extra?.external) ctx.toast('已同步其他页面的进度');
  });
  syncChrome();
  window.addEventListener('hashchange', route);
  await route();
}
boot().catch(err => {
  console.error(err);
  root.innerHTML = '<div class="panel rows"><h3>打不开课间玩法</h3><p class="soft">' + String(err.message || err) + '</p><button class="arc-btn primary" onclick="location.reload()">重新打开</button></div>';
});

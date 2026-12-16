import {
  BOX_SIZE, PACK_SIZE, SAVE_KEY, STRIKE_TIMING, buyPack, chargeBand, chargePosition, collectPack, evaluateStrike,
  newGame, recordStrike, refreshDailyBox, refreshPool, revealCard, shopDay, startMatch, tearPack,
  timedShot, wagerCopies,
} from './game-state.mjs';
import {readStored, recoverStored, writeStored} from './save-storage.mjs';
import { albumView, arenaView, cardDetail, groupAlbum, impactEffect, missingCardDetail, packView, shopView, tierStyles } from './game-view.mjs?v=wish-1';
import { availableCopies, reservedMap, ensureCampus } from './modes/core.mjs?v=1';
import { toggleWish, replaceWish } from './modes/wish.mjs?v=1';
import { activeSeal, evaluateSeals } from './modes/achievements/rules.mjs?v=1';
import { completeTask } from './modes/mini/bingo.mjs?v=1';
import { createGameAudio } from './game-audio.mjs?v=music-foil-1';
import { createGamepad } from './gamepad.mjs?v=gamepad-2';

const main = document.querySelector('#main');
const dialog = document.querySelector('#detail');
const toast = document.querySelector('#toast');
const fullscreenButton = document.querySelector('[data-action="fullscreen"]');
const gamepadButton = document.querySelector('[data-action="gamepad"]');
const padHud = document.querySelector('#pad-hud');
const padHints = document.querySelector('#pad-hints');
const padNameEl = document.querySelector('#pad-name');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const audio = createGameAudio();
const assetRoot = './实物圆卡重绘/';
const wait = time => new Promise(resolve => setTimeout(resolve, reduceMotion.matches ? 0 : time));
const state = {
  screen: 'shop',
  page: 0,
  slot: 0,
  albumFaction: 'all',
  albumTier: 'all',
  albumStatus: 'all',
  albumWorld: null,
  albumPage: 0,
  missingPage: 0,
  wagerPage: 0,
  query: '',
  deal: false,
  tearing: false,
  arena: 'menu',
  wager: [],
  practice: { card: 'table-07', turned: false },
  message: '',
  detail: null,
  strike: false,
};

let cards, cardsById, cardMap, media, save, toastTimer, cpuTimer, resetTimer;
let persistent = true;
let blockedSave = '';
const getCard = id => cardsById.get(id) ?? cards[0];
const feedback = message => {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
};

let padOn = true;
let padConnected = false;
let padName = '手柄';
let lastInput = 'gamepad';
let padTarget = null;
let arenaController = null;
const padReady = () => padOn && padConnected && Boolean(save);

const gamepad = createGamepad({
  onPress(name) { padPress(name); },
  onDirection(direction) { padDirection(direction); },
  onAim(lx, ly, dt) { padAim(lx, ly, dt); },
  onConnect(pad) {
    padConnected = true;
    padName = /xbox|xinput/i.test(pad.id) ? 'Xbox 手柄' : '手柄';
    lastInput = 'gamepad';
    syncPad();
    if (padOn) feedback('已连接 ' + padName + '，按 A 开始');
  },
  onDisconnect() {
    padConnected = false;
    syncPad();
    if (padOn) feedback('手柄已断开');
  },
  getMode() {
    if (!padOn) return 'off';
    return padMode();
  },
});

function readSave(recover=false) {
  if (!persistent) return null;
  let entry;
  try {
    entry = readStored(localStorage,cards);
  } catch {
    persistent = false;
    feedback('存储不可用，本次进度只保留在当前页。');
    return null;
  }
  blockedSave = '';
  if (entry.status==='empty' || entry.status==='valid') return entry.save ?? null;
  if (recover && entry.raw!==undefined) {
    try {
      if (recoverStored(localStorage,entry,cards)) {
        feedback(entry.status==='repaired'?'已修复卡盒并备份原存档。':'已恢复最近有效存档，并保留损坏的原件。');
        return entry.save;
      }
    } catch { /* Keep the original untouched if it cannot be archived. */ }
  }
  blockedSave=entry.status==='incompatible'?'存档使用了其他版本的卡池。原档已保留，请更新游戏后重试。':
    '存档异常，已暂停写入并保留原件。请检查浏览器存储空间后重试。';
  return null;
}

function writeSave(next) {
  if (!persistent) return;
  try {
    if (!writeStored(localStorage,next,cards)) feedback('进度已保存，但备份空间不足。');
  } catch {
    persistent = false;
    feedback('当前浏览器无法写入存档，这次进度只保留在当前页。');
  }
}

async function change(mutator) {
  const write = () => {
    const stored = readSave();
    if (blockedSave) {
      feedback(blockedSave);
      return false;
    }
    const latest = stored ?? JSON.parse(JSON.stringify(save));
    const refreshed = refreshDailyBox(latest, cards);
    const dayChanged = save.boxDay !== latest.boxDay;
    const changed = mutator(latest);
    save = latest;
    if (changed || refreshed) writeSave(latest);
    if (dayChanged && state.screen === 'shop') render();
    else updateHeader();
    return changed;
  };
  return persistent && navigator.locks
    ? navigator.locks.request(SAVE_KEY, write)
    : write();
}

let restockTimer;
function scheduleRestock() {
  if (!save) return;
  const now = new Date();
  if (save.boxDay < shopDay(now)) void change(() => false);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  clearTimeout(restockTimer);
  restockTimer = setTimeout(scheduleRestock, midnight - now);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) arenaController?.cancel();
  else scheduleRestock();
  syncAudio();
});
window.addEventListener('pageshow', scheduleRestock);

function updateHeader() {
  syncAudio();
  document.querySelector('#coins').textContent = save.coins;
  const sound = document.querySelector('[data-action="sound"]');
  sound.setAttribute('aria-pressed', String(save.muted));
  sound.setAttribute('aria-label', save.muted ? '开启声音' : '关闭声音');
  sound.title = save.muted ? '开启声音' : '关闭声音';
  for (const tab of document.querySelectorAll('.tab')) {
    const active = tab.dataset.nav === (state.screen === 'open' ? 'shop' : state.screen);
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
}

const nativeFullscreen = () => document.fullscreenElement || document.webkitFullscreenElement;
const root = document.documentElement;
let enteringFullscreen = false;
let fullscreenTimer;

function syncFullscreenButton() {
  const expanded = root.classList.contains('expanded-game');
  const active = Boolean(nativeFullscreen() || expanded);
  const label = expanded ? '退出铺满模式' : active ? '退出全屏' : '进入全屏';
  fullscreenButton.classList.toggle('active', active);
  fullscreenButton.setAttribute('aria-label', label);
  fullscreenButton.title = label;
}

function finishFullscreenRequest() {
  clearTimeout(fullscreenTimer);
  enteringFullscreen = false;
  if (nativeFullscreen()) root.classList.remove('expanded-game');
  syncFullscreenButton();
}

function expandGame() {
  if (!enteringFullscreen) return;
  if (!nativeFullscreen()) {
    root.classList.add('expanded-game');
    feedback('已铺满浏览器窗口，再点右上角可退出。');
  }
  finishFullscreenRequest();
}

async function toggleFullscreen() {
  if (root.classList.contains('expanded-game')) {
    root.classList.remove('expanded-game');
    syncFullscreenButton();
    return;
  }
  if (enteringFullscreen) return;
  try {
    if (nativeFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      await exit.call(document);
    } else {
      enteringFullscreen = true;
      const enter = (document.fullscreenEnabled !== false && root.requestFullscreen)
        || (document.webkitFullscreenEnabled !== false && root.webkitRequestFullscreen);
      if (!enter) return expandGame();
      const result = enter.call(root);
      if (result && typeof result.then === 'function') {
        await result;
        if (enteringFullscreen) expandGame();
      } else if (enteringFullscreen) {
        // Older WebKit implementations may return without a promise or an event.
        fullscreenTimer = setTimeout(expandGame, 1000);
      }
    }
  } catch {
    if (enteringFullscreen) expandGame();
    else if (nativeFullscreen()) feedback('请使用浏览器的退出全屏按钮。');
  }
}

document.addEventListener('fullscreenchange', finishFullscreenRequest);
document.addEventListener('webkitfullscreenchange', finishFullscreenRequest);
document.addEventListener('fullscreenerror', expandGame);
document.addEventListener('webkitfullscreenerror', expandGame);
fullscreenButton.addEventListener('click', toggleFullscreen);
syncFullscreenButton();

function cardsPerPage() {
  const style = getComputedStyle(main);
  return Number(style.getPropertyValue('--card-columns')) * Number(style.getPropertyValue('--card-rows')) || 6;
}

let lastPageSize = 0;
function updateCardPagination() {
  const nextPageSize = cardsPerPage();
  if (nextPageSize === lastPageSize) return;
  if (lastPageSize) {
    state.albumPage = Math.floor(state.albumPage * lastPageSize / nextPageSize);
    state.wagerPage = Math.floor(state.wagerPage * lastPageSize / nextPageSize);
  }
  lastPageSize = nextPageSize;
}

window.addEventListener('resize', () => {
  if (!save || cardsPerPage() === lastPageSize) return;
  if (state.screen === 'album' || (state.screen === 'arena' && state.arena === 'choose')) {
    const search = main.querySelector('#album-search input');
    const draft = search?.value;
    const wasTyping = search === document.activeElement;
    render();
    if (search) {
      const input = main.querySelector('#album-search input');
      input.value = draft;
      if (wasTyping) input.focus({ preventScroll: true });
    }
  } else {
    updateCardPagination();
  }
});

function render() {
  const restoreArenaFocus = lastInput === 'keyboard' && document.activeElement?.matches('.arena-field, [data-action="charge-strike"]');
  clearTimeout(cpuTimer);
  arenaController?.dispose();
  arenaController = null;
  if (state.screen === 'open' && !save.pending) state.screen = 'shop';
  if (state.screen === 'arena' && state.arena === 'match' && !save.match) state.arena = 'menu';
  if (state.screen === 'arena' && state.arena === 'choose' && save.match?.turn < 6) {
    state.arena = 'match';
    state.wager = [];
  }
  updateCardPagination();
  const context = { save, cards, media, getCard, pageSize: lastPageSize };
  switch (state.screen) {
    case 'open':
      main.innerHTML = packView({ ...context, deal: state.deal });
      if (save.pending.opened) {
        attachProbe();
        if (state.deal) {
          const stage = main.querySelector('.open-stage');
          const grid = stage.querySelector('.reveal-grid');
          for (const card of grid.children) {
            const x = stage.clientWidth / 2 - grid.offsetLeft - card.offsetLeft - card.offsetWidth / 2;
            const y = stage.clientHeight * .28 - grid.offsetTop - card.offsetTop - card.offsetHeight / 2;
            card.style.setProperty('--deal-x', x + 'px');
            card.style.setProperty('--deal-y', y + 'px');
          }
          for (let i = 0; i < PACK_SIZE; i += 1) {
            setTimeout(() => { if (stage.isConnected) playSound('land'); }, 290 + i * 65);
          }
        }
      } else {
        attachTear();
      }
      state.deal = false;
      break;
    case 'album':
      {
        const filters = { faction: state.albumFaction, tier: state.albumTier, status: state.albumStatus, query: state.query };
        const groups = groupAlbum(cards, save, filters);
        const current = groups.find(group => group.world === state.albumWorld) ?? groups[0];
        if (current) state.albumWorld = current.world;
        state.albumPage = Math.min(state.albumPage, Math.max(0, Math.ceil((current?.results.length ?? 0) / lastPageSize) - 1));
        main.innerHTML = albumView({ ...context, ...filters, groups, current, page: state.albumPage });
        main.querySelector('#album-search [name="search"]').value = state.query;
        applyAlbumSeals();
      }
      break;
    case 'arena': {
      const owned = state.arena === 'choose' ? cards.filter(card => save.owned[card.id] > 0) : [];
      if (state.arena === 'choose') {
        const remaining = new Map(owned.map(card => [card.id, wagerCopies(save, card)]));
        state.wager = state.wager.filter(id => {
          const copies = remaining.get(id) ?? 0;
          remaining.set(id, copies - 1);
          return copies > 0;
        });
      }
      state.wagerPage = Math.min(state.wagerPage, Math.max(0, Math.ceil(owned.length / lastPageSize) - 1));
      main.innerHTML = arenaView({ ...context, mode: state.arena, selected: state.wager,
        practice: state.practice, message: state.message, page: state.wagerPage, owned });
      const field = main.querySelector('.arena-field');
      if (field) {
        attachArena();
        if (restoreArenaFocus) field.focus({ preventScroll: true });
      }
      if (state.arena === 'match' && save.match.turn < 6 && save.match.turn % 2 === 1) {
        const expected = save.match.turn;
        cpuTimer = setTimeout(() => {
          if (state.screen !== 'arena' || state.arena !== 'match' || save.match.turn !== expected) return;
          const edge = Math.random() < .78;
          const precision = Math.random();
          const timing = precision < .30 ? .625 : precision < .78 ? .43 + Math.random() * .32 : .22;
          arenaController?.simulate({ x: edge ? -.85 : -.25, y: Math.random() * .18 - .09 }, timing, true);
        }, 520);
      }
      break;
    }
    default:
      if (state.slot < 0 || save.box[state.slot]?.bought) {
        const available = save.box.findIndex(pack => !pack.bought);
        if (available !== state.slot) {
          state.slot = available;
          state.page = available >= 0 ? Math.floor(available / 8) : 0;
        }
      }
      main.innerHTML = shopView({ ...context, page: state.page, selected: state.slot });
  }
  updateHeader();
  syncPad();
}

function navigate(screen, options = {}) {
  if (dialog.open) dialog.close();
  clearTimeout(resetTimer);
  state.screen = screen;
  if (screen === 'arena') {
    const selectionOpen = state.arena === 'choose';
    state.arena = options.arena ?? (save.match?.turn < 6 ? 'match' : selectionOpen ? 'choose' : 'menu');
    state.message = '';
    if (state.arena === 'practice') state.practice.turned = false;
  }
  history.replaceState(null, '', '#' + screen);
  window.scrollTo(0, 0);
  render();
}

function syncAudio() {
  audio.update(state.screen, Boolean(save && !save.muted && !document.hidden));
}

function armSound(force = false) {
  if (save && (!save.muted || force)) audio.unlock();
}

const playSound = audio.effect;

function scatter(stage, from, colors, amount, size = 3) {
  if (reduceMotion.matches || !stage?.isConnected) return;
  const rect = stage.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.ceil(rect.width * ratio);
  canvas.height = Math.ceil(rect.height * ratio);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(ratio, ratio);
  stage.append(canvas);
  const particles = Array.from({ length: amount }, (_, index) => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 45 + Math.random() * 170;
    return { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed,
      color: colors[index % colors.length], spin: (Math.random() - .5) * 16, w: size + Math.random() * 4 };
  });
  const started = performance.now();
  function frame(now) {
    const time = (now - started) / 1000;
    if (time >= .8 || !canvas.isConnected) { canvas.remove(); return; }
    context.clearRect(0, 0, rect.width, rect.height);
    context.globalAlpha = 1 - time / .8;
    for (const particle of particles) {
      context.save();
      context.translate(from.x + particle.x * time, from.y + particle.y * time + time * time * 115);
      context.rotate(particle.spin * time);
      context.fillStyle = particle.color;
      context.fillRect(-particle.w / 2, -1, particle.w, particle.w * .45);
      context.restore();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

const tabOrder = ['shop', 'album', 'arena', 'brawl'];
const focusableSelector = 'a[href], button:not(:disabled), select:not(:disabled), input:not([type="hidden"]), [tabindex]:not([tabindex="-1"])';

function padMode() {
  if (dialog.open || !save) return 'nav';
  if (state.screen !== 'arena') return 'nav';
  if (state.arena === 'menu' || state.arena === 'choose') return 'nav';
  if (state.arena === 'match' && save.match?.turn >= 6) return 'nav';
  return 'aim';
}

function primarySelector() {
  if (!save) return null;
  if (state.screen === 'shop') return '.hero [data-action="buy"]:not(:disabled), .hero [data-nav="open"]';
  if (state.screen === 'open') {
    return save.pending?.opened
      ? '.reveal-grid [data-reveal]:not(.revealed), .scene-controls [data-action="collect"]:not(:disabled)'
      : '[data-action="tear"]';
  }
  if (state.screen === 'album') return '.album-grid .album-card:not(:disabled), .album-faction';
  if (state.screen === 'arena') {
    if (state.arena === 'menu') return '.arena-choice [data-action="practice"]';
    if (state.arena === 'choose') return '.choose-panel [data-wager], .choose-panel [data-action="start-match"]:not(:disabled)';
    if (save.match?.turn >= 6) return '.result-box [data-nav="shop"]';
  }
  return null;
}

function focusables(scope) {
  return [...scope.querySelectorAll(focusableSelector)]
    .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
}

function padFocus(el) {
  if (padTarget !== el) {
    padTarget?.classList.remove('pad-focus');
    padTarget = el;
    el.classList.add('pad-focus');
  }
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function clearPadFocus() {
  padTarget?.classList.remove('pad-focus');
  padTarget = null;
}

function moveFocus(direction) {
  const scope = dialog.open ? dialog : main;
  const list = focusables(scope);
  if (!list.length) return;
  const current = list.includes(document.activeElement) ? document.activeElement : null;
  if (!current) {
    const preferred = !dialog.open && primarySelector() ? main.querySelector(primarySelector()) : null;
    padFocus(preferred || list[0]);
    return;
  }
  const box = current.getBoundingClientRect();
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  let best = null;
  let bestScore = Infinity;
  for (const el of list) {
    if (el === current) continue;
    const rect = el.getBoundingClientRect();
    if (!rect.width && !rect.height) continue;
    const dx = (rect.left + rect.right) / 2 - cx;
    const dy = (rect.top + rect.bottom) / 2 - cy;
    let primary;
    let cross;
    let overlap;
    if (direction === 'left' || direction === 'right') {
      primary = direction === 'right' ? dx : -dx;
      cross = Math.abs(dy);
      overlap = Math.min(box.bottom, rect.bottom) - Math.max(box.top, rect.top);
    } else {
      primary = direction === 'down' ? dy : -dy;
      cross = Math.abs(dx);
      overlap = Math.min(box.right, rect.right) - Math.max(box.left, rect.left);
    }
    if (primary < 3) continue;
    const score = primary + cross * 2.4 - (overlap > 0 ? Math.min(overlap, 240) : 0);
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) padFocus(best);
}

function activate(el) {
  if (el.tagName === 'SELECT') {
    if (typeof el.showPicker === 'function') {
      try { el.showPicker(); return; } catch { /* Fall back to plain focus. */ }
    }
    el.focus();
    return;
  }
  el.click();
}

// Labels and dispatch share the same bindings, scoped to the current dialog or screen.
const actionKeys = {
  buy: 'X', odds: 'Y', tear: 'X', 'reveal-all': 'X', collect: 'Y',
  'missing-cards': 'Y', 'detail-flip': 'X', 'close-dialog': 'B',
  practice: 'X', choose: 'Y', 'resume-match': 'Y', 'arena-menu': 'B',
  'start-match': 'Y', 'clear-wager': 'X', 'charge-strike': 'A',
  demo: 'X', 'reset-practice': 'Y', sound: 'LS', fullscreen: 'RS', gamepad: 'View',
};

function syncShortcuts() {
  for (const button of document.querySelectorAll('[data-xbox]')) delete button.dataset.xbox;
  if (!save) return;
  if (!dialog.open) gamepadButton.dataset.xbox = 'View';
  if (!padOn) return;
  const current = state.screen === 'open' ? 'shop' : state.screen;
  const next = tabOrder[(tabOrder.indexOf(current) + 1) % tabOrder.length];
  const prev = tabOrder[(tabOrder.indexOf(current) + tabOrder.length - 1) % tabOrder.length];
  const scope = dialog.open ? dialog : document;
  for (const button of scope.querySelectorAll('button, .brawl-link')) {
    if (button.closest('dialog:not([open]), [hidden], .seam')) continue;
    const { action, nav = button.classList.contains('brawl-link') ? 'brawl' : undefined } = button.dataset;
    let key = actionKeys[action];
    if (nav === 'open') key = 'X';
    else if (nav === 'shop' && state.screen === 'open') key = 'B';
    else if (nav === next || nav === prev) key = nav === next ? 'RB' : 'LB';
    if (action?.endsWith('-prev')) key = 'LT';
    if (action?.endsWith('-next')) key = 'RT';
    if (action === 'resume-match' && button.matches('.small-link')) key = 'RT';
    if (button.matches('[type="submit"]')) key = 'X';
    if (padMode() === 'aim' && (action === 'sound' ||
        (action === 'arena-menu' && arenaController?.charging()))) key = null;
    if (key) button.dataset.xbox = key;
  }
}

function padPress(name) {
  if (name === 'back' && save && !dialog.open) return gamepadButton.click();
  if (!padReady()) return;
  lastInput = 'gamepad';
  if (name === 'a') padConfirm();
  else if (name === 'b') padBack();
  else if (name === 'start') openHelp();
  else if (name === 'ls' && padMode() === 'aim') arenaController?.recenter();
  else {
    const scope = dialog.open ? dialog : document;
    const button = scope.querySelector('[data-xbox="' + name.toUpperCase() + '"]');
    if (button && !button.disabled) button.click();
    else if (name === 'y' && button?.dataset.action === 'collect') feedback('先翻开全部 5 张卡');
    else if (name === 'y' && button?.dataset.action === 'start-match') feedback('先选满 3 张出战卡');
  }
}

function padConfirm() {
  if (dialog.open) {
    const active = dialog.contains(document.activeElement) ? document.activeElement : null;
    if (active?.tagName === 'BUTTON' && !active.disabled) active.click();
    else {
      const first = dialog.querySelector('button:not(:disabled)');
      if (first) padFocus(first);
    }
    return;
  }
  if (padMode() === 'aim' && arenaController) {
    arenaController.confirm();
    return;
  }
  if (state.screen === 'open' && !save.pending?.opened) {
    void animateTear();
    return;
  }
  const active = document.activeElement;
  if (active && (main.contains(active) || active.closest('.tabs')) && !active.disabled) {
    activate(active);
    return;
  }
  const selector = primarySelector();
  const primary = selector ? main.querySelector(selector) : null;
  if (primary) padFocus(primary);
}

function padBack() {
  if (dialog.open) {
    dialog.close();
    clearPadFocus();
    return;
  }
  if (state.screen === 'open' || state.screen === 'album') {
    navigate('shop');
    return;
  }
  if (state.screen === 'arena') {
    if (arenaController?.cancel()) return;
    if (state.arena === 'menu') navigate('shop');
    else navigate('arena', { arena: 'menu' });
    return;
  }
}

function padDirection(direction) {
  if (!padReady()) return;
  lastInput = 'gamepad';
  if (padMode() === 'aim' && arenaController) {
    const step = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[direction];
    arenaController.nudge(step[0] * .14, step[1] * .14);
    return;
  }
  moveFocus(direction);
}

function padAim(lx, ly, dt) {
  if (!padReady()) return;
  if (!lx && !ly) return;
  lastInput = 'gamepad';
  if (padMode() === 'aim' && arenaController) arenaController.drift(lx * dt * 1.7, ly * dt * 1.7);
}

function padHintMarkup() {
  const key = (name, label) =>
    `<span class="pad-hint"><i class="pad-key pad-${name}">${name === 'start' ? 'Start' : name.toUpperCase()}</i>${label}</span>`;
  const text = label => `<span class="pad-hint">${label}</span>`;
  const parts = [];
  if (dialog.open) {
    parts.push(key('a', '选择'), key('b', '关闭'), key('start', '说明'));
  } else if (padMode() === 'aim') {
    const charging = arenaController?.charging();
    if (charging) parts.push(key('a', '锁定力度'));
    else if (canStrike()) parts.push(text('左摇杆 瞄准'), key('a', '开始蓄力'));
    else parts.push(text(state.arena === 'match' && save.match.turn % 2 === 1 && !state.strike ? '等待电脑' : '等待结算'));
    parts.push(key('b', charging ? '取消蓄力' : '返回'));
    if (state.arena === 'practice') parts.push(key('x', '示范'), key('y', '摆卡'));
    parts.push(key('start', '说明'));
  } else if (state.screen === 'open') {
    if (!save?.pending?.opened) parts.push(key('a', '撕开'), key('b', '返回'), key('start', '说明'));
    else parts.push(text('摇杆 选卡'), key('a', '翻卡'), key('x', '全翻'), key('y', '收卡'), key('b', '返回'));
  } else if (state.screen === 'album') {
    parts.push(text('摇杆 浏览'), key('a', '查看'), key('b', '返回'), key('lb', ''), key('rb', '换场'), key('start', '说明'));
  } else if (state.screen === 'arena') {
    if (state.arena === 'choose') parts.push(text('摇杆 选卡'), key('a', '加入'), key('y', '开局'), key('b', '返回'), key('start', '说明'));
    else parts.push(text('摇杆 选择'), key('a', '确认'), key('b', '返回'), key('start', '说明'));
  } else {
    parts.push(text('摇杆 选择'), key('a', '确认'), key('lb', ''), key('rb', '换场'), key('start', '说明'));
  }
  return parts.join('<span class="pad-sep"></span>');
}

function syncPad() {
  syncShortcuts();
  if (!padReady()) clearPadFocus();
  if (!padHud) return;
  padHud.hidden = !padReady();
  gamepadButton?.setAttribute('aria-pressed', String(padOn));
  if (!padReady()) return;
  padNameEl.textContent = padName;
  const hints = padHintMarkup();
  if (padHints.innerHTML !== hints) padHints.innerHTML = hints;
  if (lastInput !== 'gamepad' || dialog.open) return;
  const selector = primarySelector();
  const el = selector ? main.querySelector(selector) : null;
  if (el && el !== padTarget) padFocus(el);
}

let dialogSource = null;

function showDialog() {
  if (!dialog.open) dialogSource = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dialog.showModal();
  if (lastInput === 'gamepad' && padReady()) {
    const first = dialog.querySelector('button:not(:disabled)');
    if (first) padFocus(first);
  }
  syncPad();
}

function openHelp() {
  arenaController?.cancel();
  dialog.innerHTML = `<div class="dialog-head"><div><h2 id="dialog-title">手柄操作</h2><p>Xbox / XInput 标准布局</p></div>
      <button class="dialog-close" data-action="close-dialog" aria-label="关闭">×</button></div>
    <ul class="pad-help">
      <li><b>左摇杆 / 十字键</b>移动光标；拍卡场里用来瞄准</li>
      <li><b>A</b>确认、翻卡。拍卡场先按 A 开始蓄力，再按 A 锁定力度</li>
      <li><b>B</b>取消蓄力、返回上一步或关闭弹窗</li>
      <li><b>X</b>买包、撕包、全翻、搜索或借卡练习</li>
      <li><b>Y</b>查看规则、收卡、开局或重新摆卡</li>
      <li><b>LB / RB</b>切换小卖部、卡册、拍卡场和圆卡乱斗</li>
      <li><b>Start</b>打开这份说明</li>
    </ul>
    <p class="rule">按按钮角标可直接执行。LT / RT 翻页，View 开关手柄，RS 切换全屏，LS 切换声音（瞄准时回中）。</p>`;
  showDialog();
}

document.addEventListener('pointerdown', () => { lastInput = 'pointer'; clearPadFocus(); armSound(); }, true);
document.addEventListener('keydown', () => { lastInput = 'keyboard'; clearPadFocus(); armSound(); }, true);
document.addEventListener('focusin', event => {
  if (lastInput !== 'gamepad' || !padTarget || padTarget === event.target) return;
  padTarget.classList.remove('pad-focus');
  padTarget = event.target;
  padTarget.classList.add('pad-focus');
});

dialog.addEventListener('close', () => {
  const source = dialogSource;
  dialogSource = null;
  syncPad();
  if (!padReady() || lastInput !== 'gamepad') return;
  if (source?.isConnected) padFocus(source);
});

function attachTear() {
  const seam = main.querySelector('.seam');
  const area = main.querySelector('.tear-area');
  let drag, ignoreClick = false;
  seam.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || state.tearing) return;
    ignoreClick = false;
    armSound();
    drag = { id: event.pointerId, x: event.clientX, progress: 0 };
    seam.setPointerCapture(event.pointerId);
    seam.classList.add('dragging');
  });
  seam.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const moved = Math.abs(event.clientX - drag.x);
    ignoreClick = ignoreClick || moved > 8;
    drag.progress = Math.min(1, moved / (seam.clientWidth * .80));
    area.dataset.direction = event.clientX < drag.x ? 'left' : 'right';
    area.style.setProperty('--tear', drag.progress);
  });
  function clear(event, released) {
    if (drag?.id !== event.pointerId) return;
    const enough = drag.progress >= .74;
    seam.classList.remove('dragging');
    drag = null;
    if (released && enough) animateTear();
    else area.style.setProperty('--tear', 0);
  }
  seam.addEventListener('pointerup', event => clear(event, true));
  seam.addEventListener('pointercancel', event => clear(event, false));
  seam.addEventListener('click', event => {
    if (ignoreClick) event.stopPropagation();
  });
}

async function animateTear() {
  if (state.tearing || save.pending?.opened || state.screen !== 'open') return;
  const area = main.querySelector('.tear-area');
  if (!area) return;
  armSound();
  state.tearing = true;
  const changed = await change(tearPack);
  if (changed && area.isConnected) {
    area.style.setProperty('--tear', 1);
    area.classList.add('torn');
    const stage = area.closest('.open-stage');
    const bounds = stage.getBoundingClientRect();
    const seam = area.querySelector('.seam');
    const seamBounds = area.getBoundingClientRect();
    if (seam) seam.disabled = true;
    playSound('tear');
    scatter(stage, { x: seamBounds.left - bounds.left + seamBounds.width / 2,
      y: seamBounds.top - bounds.top + seamBounds.height * .17 }, ['#ffe399', '#ffc14e', '#f9ffe8', '#f79b40'], 40);
    await wait(680);
  }
  state.tearing = false;
  if (state.screen === 'open' && area.isConnected) {
    state.deal = changed;
    render();
  }
}

function attachProbe() {
  for (const card of main.querySelectorAll('.reveal-card')) {
    card.addEventListener('pointerdown', () => {
      delete card.dataset.cancelTap;
      if (!card.classList.contains('revealed')) card.classList.add('probing');
    });
    const stop = event => {
      if (event.pointerType === 'touch') {
        const r = card.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
          card.dataset.cancelTap = 'true';
        }
      }
      card.classList.remove('probing');
    };
    card.addEventListener('pointerup', stop);
    card.addEventListener('pointerleave', stop);
    card.addEventListener('pointercancel', stop);
  }
}

function showRevealed(button, { delay = 0, featured = true } = {}) {
  const index = Number(button.dataset.reveal);
  const item = getCard(save.pending.cards[index]);
  const count = save.pending.receipt[index];
  if (button.classList.contains('revealed')) return;
  button.classList.add('revealed');
  button.querySelector('.reveal-name').textContent = item.name;
  button.querySelector('small').textContent = item.tier + ' · ' + (count === 1 ? '首次收集' : '第 ' + count + ' 张');
  button.setAttribute('aria-label', item.name + '，' + item.tier + '，查看卡片');
  button.style.setProperty('--reveal-delay', delay + 'ms');
  button.classList.add('playing');
  button.classList.toggle('batch-minor', !featured);
  setTimeout(() => button.classList.remove('playing', 'batch-minor'), (reduceMotion.matches ? 0 : delay) + 1800);
  if (!featured) return;
  const stage = button.closest('.open-stage');
  const bounds = stage.getBoundingClientRect();
  const disc = button.querySelector('.disc-wrap').getBoundingClientRect();
  const high = item.tier === '黑金' || item.tier === '勇士';
  const color = tierStyles[item.tier].color;
  setTimeout(() => {
    if (!button.isConnected) return;
    playSound('reveal', item.tier);
    scatter(stage, { x: disc.left - bounds.left + disc.width / 2, y: disc.top - bounds.top + disc.height / 2 },
      [color, '#fff5c3', '#ffffff'], high ? 31 : item.tier === '经典' ? 6 : 14, high ? 3 : 2);
  }, reduceMotion.matches ? 0 : delay + (high ? 530 : 285));
}

function refreshRevealCount() {
  const count = save.pending.revealed.length;
  const all = count === PACK_SIZE;
  main.querySelector('#reveal-count').textContent = '已翻开 ' + count + ' / 5 张';
  main.querySelector('[data-action="reveal-all"]').disabled = all;
  main.querySelector('[data-action="collect"]').disabled = !all;
}

async function flipOne(button) {
  if (button.dataset.cancelTap || !save.pending?.opened) return;
  const index = Number(button.dataset.reveal);
  if (save.pending.revealed.includes(index)) {
    const card = getCard(save.pending.cards[index]);
    openDetail(card, save.pending.receipt[index]);
    return;
  }
  armSound();
  const changed = await change(latest => revealCard(latest, index));
  if (changed && button.isConnected && save.pending) {
    playSound('flip');
    showRevealed(button);
    refreshRevealCount();
  }
}

async function flipAll() {
  armSound();
  const pack = save.pending;
  await change(latest => {
    if (!latest.pending?.opened) return false;
    for (let slot = 0; slot < PACK_SIZE; slot += 1) revealCard(latest, slot);
    return true;
  });
  if (state.screen !== 'open' || !save.pending || save.pending.slot !== pack?.slot) return;
  const unopened = [...main.querySelectorAll('[data-reveal]:not(.revealed)')];
  if (unopened.length) {
    const tiers = Object.keys(tierStyles);
    const rank = button => tiers.indexOf(getCard(save.pending.cards[Number(button.dataset.reveal)]).tier);
    const strongest = unopened.reduce((best, card) => rank(card) > rank(best) ? card : best);
    playSound('flip');
    unopened.forEach((card, index) => showRevealed(card, { delay: index * 52, featured: card === strongest }));
  }
  refreshRevealCount();
}

function applyAlbumSeals() {
  const heading = main.querySelector('.album-heading');
  if (!heading || !save) return;
  const campus = ensureCampus(save);
  const cover = activeSeal(campus, 'cover');
  const title = activeSeal(campus, 'title');
  const plate = activeSeal(campus, 'nameplate');
  heading.dataset.cover = cover?.style ?? '';
  if (title || plate) {
    const line = document.createElement('p');
    line.className = 'seal-line';
    line.textContent = [plate ? '入学纪念 · 姓名贴' : '', title ? '称号：' + title.name.split(' · ')[0] + ' · 黄金卡册' : ''].filter(Boolean).join(' · ');
    heading.append(line);
  }
}
function wishPairs() {
  const campus = ensureCampus(save);
  return campus.wish.map(id => ({ id, name: getCard(id).name }));
}
function refreshMissingDialog() {
  const group = groupAlbum(cards, save, { faction: state.albumFaction, tier: 'all', status: 'all', query: '' })
    .find(item => item.world === state.albumWorld);
  if (!group?.missing.length) { dialog.close(); return; }
  dialog.innerHTML = missingCardDetail(group, state.missingPage, 6, wishPairs());
  syncShortcuts();
  if (!dialog.open) showDialog();
}
function openDetail(card, count) {
  state.detail = { card, back: false };
  const campus = ensureCampus(save);
  dialog.innerHTML = cardDetail(card, count, save.brawl?.appearances?.[card.id], {
    held: count, reserved: reservedMap(save)[card.id] ?? 0, tradable: availableCopies(save, card.id),
    foil: campus.foil.includes(card.id) && count > 0,
  });
  const target = dialog.querySelector('.tilt-card');
  const art = target.querySelector('.tilt-art');
  target.addEventListener('pointermove', event => {
    const rect = target.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    art.style.setProperty('--gx', (x * 100) + '%');
    art.style.setProperty('--gy', (y * 100) + '%');
    art.style.setProperty('--foil-x', (15 + x * 70) + '%');
    art.style.setProperty('--foil-amount', '.88');
    if (!reduceMotion.matches) {
      art.style.setProperty('--ry', ((x - .5) * 28) + 'deg');
      art.style.setProperty('--rx', ((.5 - y) * 27) + 'deg');
    }
  });
  const reset = () => { art.removeAttribute('style'); };
  target.addEventListener('pointerleave', reset);
  target.addEventListener('pointerup', reset);
  target.addEventListener('pointercancel', reset);
  showDialog();
}

function openOdds() {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">卡池与规则</h2>
    <button class="dialog-close" data-action="close-dialog" aria-label="关闭">×</button></div>
    <p class="rule">每天零点上架一盒，共 40 包，售完即止。每包 5 张，售价 1 枚游戏零花钱。当前有 ${cards.length} 种圆卡。</p>
    <ul><li>普通卡包包含 2 张经典、1 张稀有和 2 个随机位。</li>
    <li>每个随机位的等级概率为经典 60%、稀有 25%、究极 10%、黑金 4%、勇士 1%。普通包至少一张勇士的概率为 1.99%，至少一张黑金或勇士的概率为 9.75%。</li>
    <li>第一盒第 01 包含开局赠卡各一张、1 张稀有和 1 张黑金。重复卡会累计，赢卡场可以选用多张同名卡。</li>
    <li>卡包内容在新盒上架时确定。付过的卡包可以回来继续拆。</li></ul>`;
  showDialog();
}

function arenaGeometry(field) {
  const rect = field.getBoundingClientRect();
  const target = field.querySelector('.arena-target');
  return { rect, cx: target.offsetLeft, cy: target.offsetTop, r: target.offsetWidth * .46 };
}

function canStrike() {
  return !state.strike && (state.arena === 'practice' ? !state.practice.turned : save.match?.turn % 2 === 0);
}

function attachArena() {
  const field = main.querySelector('.arena-field');
  const target = getCard(field.querySelector('.arena-target').dataset.target);
  const grip = field.querySelector('.arena-grip');
  const meter = main.querySelector('.strike-meter');
  const timingText = meter.querySelector('.timing-feedback');
  const chargeButton = meter.querySelector('[data-action="charge-strike"]');
  const aim = state.arena==='practice' ? {x:.86,y:0} :
    [{x:.86,y:0},{x:-.68,y:.12},{x:.09,y:-1.02}][Math.floor(save.match.turn/2)];
  let drag, charge, frameId, autoTimer;
  let displayedPosition = 0;
  const lockLabels = { weak: '力度偏轻', good: '时机良好', perfect: '完美时机', over: '力度过猛' };
  const limitAim = value => Math.max(-1.4, Math.min(1.4, value));
  const point = event => {
    const { rect, cx, cy, r } = arenaGeometry(field);
    return { x: (event.clientX - rect.left - field.clientLeft - cx) / r, y: (event.clientY - rect.top - field.clientTop - cy) / r };
  };
  const setAim = (x, y) => {
    aim.x = limitAim(x);
    aim.y = limitAim(y);
    drawGrip(aim);
  };

  function drawGrip(at, { dx = 0, dy = 0 } = at) {
    const pull = value => Math.max(-.24, Math.min(.24, -value * .28));
    grip.hidden = false;
    grip.style.setProperty('--aim-x', at.x);
    grip.style.setProperty('--aim-y', at.y);
    grip.style.setProperty('--pull-x', pull(dx));
    grip.style.setProperty('--pull-y', pull(dy));
  }

  function showPosition(value) {
    displayedPosition = value;
    meter.style.setProperty('--timing-position', (value * 100).toFixed(2) + '%');
    const band = chargeBand(value);
    if (meter.dataset.band !== band) meter.dataset.band = band;
  }

  function dispose() {
    cancelAnimationFrame(frameId);
    clearTimeout(autoTimer);
    charge = null;
  }

  function lockTiming(autoPosition) {
    if (!charge || !field.isConnected) return;
    const attempt = charge;
    const timing = autoPosition ?? displayedPosition;
    dispose();
    showPosition(timing);
    meter.dataset.phase = 'locked';
    timingText.textContent = lockLabels[chargeBand(timing)];
    chargeButton.textContent = attempt.mode === 'cpu' ? '电脑出手' : '已出手';
    if (lastInput === 'keyboard' && document.activeElement === chargeButton) field.focus({ preventScroll: true });
    chargeButton.disabled = true;
    if (attempt.mode !== 'cpu' && chargeBand(timing) === 'perfect') playSound('perfect');
    void strike(timedShot(attempt.shot, timing), attempt.mode === 'cpu', attempt.mode === 'demo');
    syncPad();
  }

  function startTiming(shot, mode = 'player', autoPosition) {
    if (charge || state.strike || (mode !== 'cpu' && !canStrike())) return;
    armSound();
    charge = { shot, mode, started: performance.now() };
    drawGrip(shot);
    meter.dataset.phase = 'charging';
    timingText.textContent = mode === 'cpu' ? '电脑正在蓄力' :
      mode === 'demo' ? '示范：在金色区锁定' : '进金色区时锁定';
    chargeButton.textContent = mode === 'player' ? '锁定力度' : mode === 'demo' ? '示范中' : '电脑回合';
    chargeButton.disabled = mode !== 'player';
    if (mode !== 'cpu') field.querySelector('#arena-feedback').textContent = `目标卡 · ${target.name}`;
    showPosition(0);
    const step = now => {
      if (!charge || !field.isConnected) return;
      showPosition(chargePosition(now - charge.started));
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    if (autoPosition !== undefined) {
      autoTimer = setTimeout(() => lockTiming(autoPosition), autoPosition * STRIKE_TIMING.sweepMs);
    }
    syncPad();
  }

  function confirm() {
    if (!canStrike()) return;
    if (!charge) startTiming({ ...aim });
    else if (charge.mode === 'player') lockTiming();
  }

  function cancel() {
    if (!charge || charge.mode === 'cpu') return false;
    dispose();
    meter.dataset.phase = 'idle';
    showPosition(0);
    timingText.textContent = '瞄准后开始';
    chargeButton.disabled = false;
    chargeButton.textContent = '开始蓄力';
    drawGrip(aim);
    syncPad();
    return true;
  }

  arenaController = {
    nudge(dx, dy) { if (!charge && canStrike()) setAim(aim.x + dx, aim.y + dy); },
    drift(dx, dy) { if (!charge && canStrike()) setAim(aim.x + dx, aim.y + dy); },
    recenter() { if (!charge && canStrike()) setAim(.86, 0); },
    confirm,
    cancel,
    dispose,
    charging: () => charge?.mode === 'player',
    simulate(shot, timing, byCpu = false) {
      startTiming(shot, byCpu ? 'cpu' : 'demo', timing);
    },
    finish() {
      if (!canStrike() || !field.isConnected) return;
      drawGrip(aim);
      chargeButton.disabled = false;
      chargeButton.textContent = '再次蓄力';
    },
  };
  field.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !canStrike()) return;
    if (charge && charge.mode !== 'player') return;
    armSound();
    if (!charge) {
      const at = point(event);
      setAim(at.x, at.y);
    }
    drag = { pointer: event.pointerId, start: charge ? null : { ...aim } };
    field.setPointerCapture(event.pointerId);
  });
  field.addEventListener('pointermove', event => {
    if (!event.isPrimary || charge || !canStrike()) return;
    const at = point(event);
    if (drag?.pointer === event.pointerId && drag.start) {
      drawGrip(drag.start, { dx: drag.start.x - at.x, dy: drag.start.y - at.y });
    } else if (!drag && event.pointerType === 'mouse') setAim(at.x, at.y);
  });
  field.addEventListener('pointerup', event => {
    if (drag?.pointer !== event.pointerId) return;
    const { start } = drag;
    drag = null;
    if (!start) {
      if (charge?.mode === 'player') lockTiming();
      return;
    }
    const at = point(event);
    const direction = { dx: start.x - at.x, dy: start.y - at.y };
    startTiming(Math.hypot(direction.dx, direction.dy) >= .08 ? { ...start, ...direction } : start);
  });
  field.addEventListener('pointercancel', event => {
    if (drag?.pointer !== event.pointerId) return;
    drag = null;
    if (!charge && canStrike()) drawGrip(aim);
  });
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape' && cancel()) {
      event.preventDefault();
      return;
    }
    if (!canStrike()) return;
    const step = {
      ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15],
    }[event.key];
    if (step) {
      event.preventDefault();
      if (!charge) setAim(aim.x + step[0], aim.y + step[1]);
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) confirm();
    }
  });
  chargeButton.addEventListener('keydown', event => {
    if (event.key === 'Escape' && cancel()) event.preventDefault();
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  if (!grip.hidden) drawGrip(aim);
}

async function strike(shot, byCpu = false, demo = false) {
  const field = main.querySelector('.arena-field');
  if (!field || state.strike || (byCpu ? state.arena !== 'match' : !canStrike())) return;
  const practice = state.arena === 'practice';
  const target = field.querySelector('.arena-target');
  const grip = field.querySelector('.arena-grip');
  const item = getCard(target.dataset.target);
  const turn = save.match?.turn;
  const attacker = getCard(grip.dataset.attacker);
  const outcome = evaluateStrike(shot, attacker.tier, item.tier);
  const perfect = chargeBand(shot.timing) === 'perfect' && outcome.flip;
  const controller = arenaController;
  state.strike = true;
  let earned = false;
  try {
    if (practice && outcome.flip && !demo) {
      let granted = false;
      await change(latest => {
        ensureCampus(latest);
        completeTask(latest, 'p01');
        if (latest.practiceReward) return true;
        latest.practiceReward = true;
        latest.coins += 1;
        granted = true;
        return true;
      });
      earned = granted;
    } else if (!practice) {
      const valid = await change(latest => recordStrike(latest, turn, outcome.flip));
      if (!valid) { render(); return; }
    }
    if (!field.isConnected) return;
    const { rect, cx, cy, r } = arenaGeometry(field);
    const hitX = cx + Math.max(-2, Math.min(2, shot.x)) * r;
    const hitY = cy + Math.max(-2, Math.min(2, shot.y)) * r;
    const heldCard = grip.querySelector('.arena-held-card');
    const heldRect = heldCard.getBoundingClientRect();
    const dx = heldRect.left + heldRect.width / 2 - rect.left - field.clientLeft - hitX;
    const dy = heldRect.top + heldRect.height / 2 - rect.top - field.clientTop - hitY;
    const motion = grip.querySelector('.arena-grip-motion');
    const duration = reduceMotion.matches ? 1 : 310;
    const followThrough = motion.animate([
      { transform: 'translate(0,0)', opacity: 1 },
      { transform: `translate(${-dx * .85}px,${-dy * .85}px)`, opacity: 1, offset: .63 },
      { transform: `translate(${dx * .45}px,${dy * .45 + r * .28}px)`, opacity: 0 },
    ], { duration, easing: 'ease-in-out', fill: 'forwards' });
    const card = document.createElement('img');
    card.src = heldCard.src;
    card.alt = '';
    card.className = 'toss-card';
    card.style.left = hitX + 'px';
    card.style.top = hitY + 'px';
    field.append(card);
    heldCard.style.visibility = 'hidden';
    card.animate([
      { transform: `translate(${dx}px,${dy}px) rotate(${byCpu ? 11 : -11}deg)` },
      { transform: 'translate(0,0) rotate(22deg) scale(.88)' },
    ], { duration, easing: 'cubic-bezier(.28,.14,.65,.98)', fill: 'both' });
    await wait(308);
    if (!field.isConnected) return;
    grip.hidden = true;
    followThrough.cancel();
    heldCard.style.visibility = '';
    playSound('hit');
    if (padReady()) gamepad.rumble(perfect ? 1 : outcome.flip ? .75 : .4, perfect ? 200 : 140);
    const impact = document.createElement('img');
    impact.src = impactEffect;
    impact.alt = '';
    impact.className = perfect ? 'impact perfect' : 'impact';
    impact.style.left = hitX + 'px';
    impact.style.top = hitY + 'px';
    if (outcome.hit) {
      field.append(impact);
      impact.addEventListener('animationend', () => impact.remove(), { once: true });
    }
    card.animate([
      { transform: 'translate(0,0) rotate(22deg) scale(.88)', opacity: 1 },
      { transform: 'translate(63px,63px) scale(.79) rotate(79deg)', opacity: .08 },
    ], { duration: reduceMotion.matches ? 1 : 260, fill: 'both' });
    if (outcome.hit) {
      target.animate(outcome.flip ? [
        { transform: 'translate(-50%,-50%) rotate(-11deg)' },
        { transform: 'translate(-52%,-78%) rotateX(86deg) rotate(-4deg)' },
        { transform: 'translate(-50%,-50%) rotate(19deg)' },
      ] : [
        { transform: 'translate(-50%,-50%) rotate(-11deg)' },
        { transform: 'translate(-48%,-51%) rotate(5deg) scale(.97)' },
        { transform: 'translate(-50%,-50%) rotate(-11deg)' },
      ], { duration: reduceMotion.matches ? 1 : 445, easing: 'ease-out' });
    }
    await wait(outcome.flip ? 245 : 170);
    if (!field.isConnected) return;
    card.remove();
    if (outcome.flip) {
      target.querySelector('img').src = media.back;
      target.classList.add('turned');
      scatter(field, { x: hitX, y: hitY },
        perfect ? ['#ffd773', '#fff3ae', '#f6ae45'] : ['#ffedbe', '#f5e7b9', '#f9fbde'],
        perfect ? 28 : 14, 2);
    }
    field.querySelector('#arena-feedback').textContent = practice ? outcome.label :
      (byCpu ? '电脑' : '你') + (outcome.flip ? '赢走了' : '没有拍翻') + '「' + item.name + '」';
    if (practice && outcome.flip) {
      state.practice.turned = true;
      if (earned) feedback('第一次拍翻，获得 1 枚零花钱');
      if (demo && !save.practiceReward) feedback('现在轮到你了，自己拍翻可得 1 枚零花钱。');
      resetTimer = setTimeout(() => {
        if (!field.isConnected) return;
        state.practice.turned = false;
        state.message = '已摆回正面，再试一拍';
        render();
      }, 1200);
    } else if (!practice) {
      await wait(820);
      if (field.isConnected) {
        state.message = '';
        render();
      }
    }
  } finally {
    state.strike = false;
    if (controller === arenaController) controller?.finish();
    syncPad();
  }
}

function toggleWager(id) {
  const available = wagerCopies(save, getCard(id));
  const chosen = state.wager.filter(card => card === id).length;
  if (chosen > 0 && (chosen >= available || state.wager.length === 3)) {
    state.wager.splice(state.wager.lastIndexOf(id), 1);
  } else if (chosen < available && state.wager.length < 3) {
    state.wager.push(id);
  }
  render();
  main.querySelector('[data-wager="' + id + '"]')?.focus({ preventScroll: true });
}

async function act(name, button) {
  switch (name) {
    case 'sound':
      armSound(true);
      await change(latest => { latest.muted = !latest.muted; return true; });
      break;
    case 'buy':
      armSound();
      if (await change(latest => latest.boxDay === Number(button.dataset.boxDay) && buyPack(latest, state.slot))) navigate('open');
      else render();
      break;
    case 'page-prev':
    case 'page-next':
      state.page = Math.max(0, Math.min(BOX_SIZE / 8 - 1, state.page + (name === 'page-next' ? 1 : -1)));
      render();
      main.querySelector('[data-action="' + name + '"]:not(:disabled)')?.focus({ preventScroll: true });
      break;
    case 'album-prev':
    case 'album-next':
      state.albumPage = Math.max(0, state.albumPage + (name === 'album-next' ? 1 : -1));
      render();
      (main.querySelector('[data-action="' + name + '"]:not(:disabled)') ??
        main.querySelector('.album-pager button:not(:disabled)'))?.focus({ preventScroll: true });
      break;
    case 'wager-prev':
    case 'wager-next':
      state.wagerPage = Math.max(0, state.wagerPage + (name === 'wager-next' ? 1 : -1));
      render();
      (main.querySelector('[data-action="' + name + '"]:not(:disabled)') ??
        main.querySelector('.album-pager button:not(:disabled)'))?.focus({ preventScroll: true });
      break;
    case 'missing-cards':
    case 'missing-prev':
    case 'missing-next': {
      const group = groupAlbum(cards, save, { faction: state.albumFaction, tier: 'all', status: 'all', query: '' })
        .find(item => item.world === state.albumWorld);
      if (group?.missing.length) {
        const pageSize = 6;
        const nextPage = name === 'missing-cards' ? 0 : state.missingPage + (name === 'missing-next' ? 1 : -1);
        state.missingPage = Math.max(0, Math.min(nextPage, Math.ceil(group.missing.length / pageSize) - 1));
        dialog.innerHTML = missingCardDetail(group, state.missingPage, pageSize, wishPairs());
        syncShortcuts();
        if (!dialog.open) showDialog();
        else (dialog.querySelector('[data-action="' + name + '"]:not(:disabled)') ??
          dialog.querySelector('.album-pager button:not(:disabled)'))?.focus({ preventScroll: true });
      }
      break;
    }
    case 'wish': {
      const id = button.dataset.cardId;
      let result;
      await change(latest => {
        ensureCampus(latest);
        result = toggleWish(latest.campus, id, latest.owned);
        return result.ok;
      });
      if (result?.full) {
        const campus = ensureCampus(save);
        dialog.innerHTML = `<div class="dialog-head"><div><h2 id="dialog-title">心愿单已满 5 个</h2><p>选一个位置换成「${getCard(id).name}」</p></div><button class="dialog-close" data-action="close-dialog" aria-label="关闭">×</button></div>
          <ul class="missing-card-names">${campus.wish.map((wid, i) => `<li><b>${getCard(wid).name}</b><button class="wish-toggle" data-action="wish-replace" data-card-id="${id}" data-index="${i}">换成它</button></li>`).join('')}</ul>`;
        syncShortcuts();
        if (!dialog.open) showDialog();
        return;
      }
      if (result?.ok) feedback(result.added ? '已加入心愿单：' + getCard(id).name : '已从心愿单移除');
      refreshMissingDialog();
      break;
    }
    case 'wish-replace': {
      const id = button.dataset.cardId, index = Number(button.dataset.index);
      await change(latest => { ensureCampus(latest); return replaceWish(latest.campus, index, id, latest.owned).ok; });
      feedback('心愿单已换成：' + getCard(id).name);
      refreshMissingDialog();
      break;
    }
    case 'odds': openOdds(); break;
    case 'tear': await animateTear(); break;
    case 'reveal-all': await flipAll(); break;
    case 'collect': {
      let done = [], freshSeals = [];
      if (await change(latest => {
        if (!collectPack(latest)) return false;
        ensureCampus(latest);
        const wish = latest.campus.wish;
        done = wish.filter(id => (latest.owned[id] ?? 0) > 0);
        if (done.length) latest.campus.wish = wish.filter(id => !done.includes(id));
        freshSeals = evaluateSeals(latest.campus, latest.owned, cardMap);
        return true;
      })) {
        navigate('album');
        const notes = [];
        if (done.length) notes.push('心愿达成：' + done.map(id => getCard(id).name).join('、'));
        if (freshSeals.length) notes.push('解锁纪念章：' + freshSeals.map(id => ({ enroll: '入学纪念章', leaf: '绿叶封面', violet: '紫纹封面', egypt: '埃及场地', pirate: '船板场地', blackgold: '黑金卡背', warrior: '勇士入场', legend: '传奇收藏家' }[id] ?? id)).join('、'));
        feedback(notes.length ? '五张圆卡已放进卡册 · ' + notes.join(' · ') : '五张圆卡已放进卡册');
      }
      break;
    }
    case 'close-dialog': dialog.close(); break;
    case 'detail-flip':
      state.detail.back = !state.detail.back;
      dialog.querySelector('.tilt-art').classList.toggle('showing-back', state.detail.back);
      dialog.querySelector('.tilt-art img').src = state.detail.back ? media.back : state.detail.card.src;
      button.textContent = state.detail.back ? '看卡面' : '看卡背';
      playSound('flip');
      break;
    case 'arena-menu': navigate('arena', { arena: 'menu' }); break;
    case 'practice': navigate('arena', { arena: 'practice' }); break;
    case 'resume-match': navigate('arena', { arena: 'match' }); break;
    case 'choose':
      navigate('arena', { arena: save.match?.turn < 6 ? 'match' : 'choose' });
      break;
    case 'clear-wager': state.wager = []; render(); break;
    case 'remove-wager': {
      const index = Number(button.dataset.wagerSlot);
      const [removed] = state.wager.splice(index, 1);
      render();
      (main.querySelector(`[data-action="remove-wager"][data-wager-slot="${index}"]`) ??
        main.querySelector(`[data-wager="${removed}"]`) ??
        main.querySelector('.choose-panel [data-wager]'))?.focus({ preventScroll: true });
      break;
    }
    case 'start-match': {
      const selected = [...state.wager];
      if (await change(latest => startMatch(latest, selected, cards))) {
        state.wager = [];
        navigate('arena', { arena: 'match' });
      } else {
        render();
        feedback('选卡或对局已更新，请确认后再开局。');
      }
      break;
    }
    case 'reset-practice':
      if (!state.strike) navigate('arena', { arena: 'practice' });
      break;
    case 'charge-strike':
      arenaController?.confirm();
      break;
    case 'demo':
      arenaController?.simulate({ x: .86, y: 0 }, (STRIKE_TIMING.perfectStart + STRIKE_TIMING.perfectEnd) / 2);
      break;
    case 'gamepad':
      padOn = !padOn;
      syncPad();
      if (padOn) {
        gamepad.refresh();
        feedback(padConnected ? '手柄模式已开启' : '手柄模式已开启，按一下手柄上的任意键唤醒。');
      } else {
        feedback('手柄模式已关闭');
      }
      break;
  }
}

document.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button || button === fullscreenButton || button.disabled || !save) return;
  const data = button.dataset;
  armSound();
  if (data.nav) { navigate(data.nav); return; }
  if (data.slot !== undefined) {
    state.slot = Number(data.slot);
    render();
    main.querySelector('[data-slot="' + data.slot + '"]')?.focus({ preventScroll: true });
    return;
  }
  if (data.reveal !== undefined) { await flipOne(button); return; }
  if (data.detail) { openDetail(getCard(data.detail), save.owned[data.detail]); return; }
  if (data.wager) { toggleWager(data.wager); return; }
  if (data.albumFaction) {
    state.albumFaction = data.albumFaction;
    state.albumPage = 0;
    render();
    main.querySelector('[data-album-faction][aria-pressed="true"]')?.focus({ preventScroll: true });
    return;
  }
  if (data.action) await act(data.action, button);
});

main.addEventListener('change', event => {
  const id = event.target.id;
  if (id === 'album-filter') state.albumTier = event.target.value;
  else if (id === 'album-status') state.albumStatus = event.target.value;
  else if (id === 'album-world') state.albumWorld = event.target.value;
  else return;
  state.albumPage = 0;
  render();
  document.getElementById(id)?.focus({ preventScroll: true });
});

main.addEventListener('submit', event => {
  if (event.target.id !== 'album-search') return;
  event.preventDefault();
  state.query = String(new FormData(event.target).get('search') ?? '').trim();
  state.albumPage = 0;
  render();
  main.querySelector('#album-search [name="search"]')?.focus({ preventScroll: true });
});

dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

window.addEventListener('storage', event => {
  if (event.key !== SAVE_KEY || !save) return;
  const latest = readSave();
  if (!latest) return;
  // A sibling brawl may award coins during a shot. Keep the live aiming surface.
  const shopState = ({brawl,coins,...rest}) => JSON.stringify(rest);
  const unchanged = shopState(save) === shopState(latest);
  save = latest;
  if (unchanged) updateHeader();
  else render();
});

async function init() {
  const response = await fetch(assetRoot + 'manifest.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('无法读取卡池 ' + response.status);
  const manifest = await response.json();
  cards = manifest.cards.map(card => ({ ...card, src: assetRoot + card.file,
    faction: card.faction ?? (card.name.includes('僵尸') ? '僵尸' : '植物') }));
  cardsById = new Map(cards.map(card => [card.id, card]));
  cardMap = Object.fromEntries(cards.map(card => [card.id, card]));
  const packagePath = id => assetRoot + manifest.packaging.find(pack => pack.id === id).file;
  media = { bag: packagePath('pack-front'), openBox: packagePath('box-open'), back: assetRoot + manifest.back.file };
  const initialize = () => {
    const stored = readSave(true);
    if (blockedSave) throw Object.assign(new Error(blockedSave),{saveMessage:blockedSave});
    save = stored ?? newGame(cards);
    const refreshed = refreshDailyBox(save, cards);
    if (refreshPool(save, cards) || refreshed || !stored) writeSave(save);
  };
  if (persistent && navigator.locks) await navigator.locks.request(SAVE_KEY, initialize);
  else initialize();
  scheduleRestock();
  const previous = location.hash.slice(1);
  navigate(save.pending && !['shop', 'album', 'arena'].includes(previous) ? 'open' :
    (['shop', 'album', 'arena'].includes(previous) ? previous : 'shop'));
}

export const ready = init();

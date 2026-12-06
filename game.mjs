import {
  BOX_SIZE, PACK_SIZE, SAVE_KEY, STARTER_CARDS, buyPack, collectPack, evaluateStrike,
  newGame, parseSave, recordStrike, refreshDailyBox, refreshPool, revealCard, shopDay, spareCards, startMatch, tearPack,
} from './game-state.mjs?v=one-screen-4';
import { albumView, arenaView, cardDetail, groupAlbum, impactEffect, missingCardDetail, packView, shopView, tierStyles } from './game-view.mjs?v=gamepad-1';
import { createGamepad } from './gamepad.mjs?v=gamepad-1';

const main = document.querySelector('#main');
const dialog = document.querySelector('#detail');
const toast = document.querySelector('#toast');
const fullscreenButton = document.querySelector('[data-action="fullscreen"]');
const gamepadButton = document.querySelector('[data-action="gamepad"]');
const padHud = document.querySelector('#pad-hud');
const padHints = document.querySelector('#pad-hints');
const padNameEl = document.querySelector('#pad-name');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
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

let cards, cardsById, media, save, toastTimer, cpuTimer, resetTimer, currentAudio;
let persistent = true;
let newerSave = false;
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

function readSave() {
  if (!persistent) return null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    let version;
    try { version = JSON.parse(raw)?.poolVersion; } catch { /* Validation handles malformed saves below. */ }
    newerSave = typeof version === 'string' && version.split('|').some(id => !cardsById.has(id));
    return newerSave ? null : parseSave(raw, cards);
  } catch {
    persistent = false;
    return null;
  }
}

function writeSave(next) {
  if (!persistent) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(next));
  } catch {
    persistent = false;
    feedback('当前浏览器无法写入存档，这次进度只保留在当前页。');
  }
}

async function change(mutator) {
  const write = () => {
    const stored = readSave();
    if (newerSave) {
      feedback('卡池已更新，刷新网页后继续。');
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
  if (!document.hidden) scheduleRestock();
});
window.addEventListener('pageshow', scheduleRestock);

function updateHeader() {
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
  clearTimeout(cpuTimer);
  arenaController = null;
  if (state.screen === 'open' && !save.pending) state.screen = 'shop';
  if (state.screen === 'arena' && state.arena === 'match' && !save.match) state.arena = 'menu';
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
      }
      break;
    case 'arena': {
      const available = state.arena === 'choose'
        ? cards.filter(card => card.displayScale <= 1 && save.owned[card.id] > 1)
        : [];
      state.wagerPage = Math.min(state.wagerPage, Math.max(0, Math.ceil(available.length / lastPageSize) - 1));
      main.innerHTML = arenaView({ ...context, mode: state.arena, selected: state.wager,
        practice: state.practice, message: state.message, page: state.wagerPage, available });
      if (main.querySelector('.arena-field')) attachArena();
      if (state.arena === 'match' && save.match.turn < 6 && save.match.turn % 2 === 1) {
        const expected = save.match.turn;
        cpuTimer = setTimeout(() => {
          if (state.screen !== 'arena' || state.arena !== 'match' || save.match.turn !== expected) return;
          const edge = Math.random() < 0.58;
          strike({ x: edge ? -0.85 : -0.25, y: Math.random() * .18 - .09, dx: .93, dy: -.09 }, true);
        }, 900);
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
    state.arena = options.arena ?? (save.match?.turn < 6 ? 'match' : 'menu');
    state.message = '';
    if (state.arena === 'practice') state.practice.turned = false;
  }
  history.replaceState(null, '', '#' + screen);
  window.scrollTo(0, 0);
  render();
}

function armSound() {
  if (save.muted) return;
  try {
    if (!currentAudio) currentAudio = new (window.AudioContext || window.webkitAudioContext)();
    if (currentAudio.state === 'suspended') currentAudio.resume().catch(() => {});
  } catch { /* Audio is optional. */ }
}

function playSound(kind, tier = '') {
  if (save.muted || currentAudio?.state !== 'running') return;
  const ctx = currentAudio;
  const now = ctx.currentTime;
  if (kind === 'tear' || kind === 'land' || kind === 'hit') {
    const duration = kind === 'tear' ? .20 : .09;
    const buffer = ctx.createBuffer(1, Math.ceil(duration * ctx.sampleRate), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 2;
    }
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const volume = ctx.createGain();
    filter.type = kind === 'tear' ? 'bandpass' : 'lowpass';
    filter.frequency.value = kind === 'tear' ? 2070 : kind === 'hit' ? 630 : 1750;
    volume.gain.value = kind === 'land' ? .095 : .21;
    source.buffer = buffer;
    source.connect(filter).connect(volume).connect(ctx.destination);
    source.start(now);
    return;
  }
  const notes = tier === '黑金' ? [118, 348, 518] : tier === '勇士' ? [310, 465, 620]
    : tier === '究极' ? [330, 554, 659] : tier === '稀有' ? [493, 680] : [440];
  for (const [index, pitch] of notes.entries()) {
    const at = now + .04 * index;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = pitch < 150 ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(pitch, at);
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(.13 - index * .025, at + .025);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + .25);
    oscillator.connect(envelope).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + .275);
  }
}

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

const tabOrder = ['shop', 'album', 'arena'];
const focusableSelector = 'button:not(:disabled), select:not(:disabled), input:not([type="hidden"]), [tabindex]:not([tabindex="-1"])';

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

function engagePad() {
  if (lastInput === 'gamepad') return false;
  lastInput = 'gamepad';
  if (padTarget) return false;
  const scope = dialog.open ? dialog : main;
  const preferred = !dialog.open && primarySelector() ? main.querySelector(primarySelector()) : null;
  const el = preferred || scope.querySelector('button:not(:disabled)');
  if (!el) return false;
  padFocus(el);
  return true;
}

function padPress(name) {
  if (!padReady()) return;
  if (engagePad() && name !== 'start' && name !== 'b' && name !== 'lb' && name !== 'rb') return;
  if (name === 'a') padConfirm();
  else if (name === 'b') padBack();
  else if (name === 'x' || name === 'y') padExtra(name);
  else if (name === 'lb') cycleTab(-1);
  else if (name === 'rb') cycleTab(1);
  else if (name === 'start') openHelp();
  else if (name === 'ls') arenaController?.recenter();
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
    arenaController.strike();
    return;
  }
  if (state.screen === 'open' && !save.pending?.opened) {
    void animateTear();
    return;
  }
  const active = document.activeElement;
  if (active && main.contains(active) && !active.disabled) {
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
    if (state.arena === 'menu') navigate('shop');
    else navigate('arena', { arena: 'menu' });
    return;
  }
}

function padExtra(key) {
  if (dialog.open) return;
  if (state.screen === 'open' && save.pending) {
    if (!save.pending.opened) {
      if (key === 'x') void animateTear();
      return;
    }
    const button = main.querySelector(key === 'x'
      ? '[data-action="reveal-all"]:not(:disabled)'
      : '[data-action="collect"]:not(:disabled)');
    if (button) button.click();
    else if (key === 'y') feedback('先翻开全部 5 张卡');
    return;
  }
  if (state.screen !== 'arena') return;
  if (state.arena === 'practice') {
    void act(key === 'x' ? 'demo' : 'reset-practice');
  } else if (state.arena === 'choose' && key === 'y') {
    const start = main.querySelector('[data-action="start-match"]:not(:disabled)');
    if (start) start.click();
    else feedback('先选满 3 张重复小卡');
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

function cycleTab(step) {
  if (!save) return;
  const current = state.screen === 'open' ? 'shop' : state.screen;
  const index = Math.max(0, tabOrder.indexOf(current));
  navigate(tabOrder[(index + step + tabOrder.length) % tabOrder.length]);
}

function padHintMarkup() {
  const key = (name, label) =>
    `<span class="pad-hint"><i class="pad-key pad-${name}">${name === 'start' ? 'Start' : name.toUpperCase()}</i>${label}</span>`;
  const text = label => `<span class="pad-hint">${label}</span>`;
  const parts = [];
  if (dialog.open) {
    parts.push(key('a', '选择'), key('b', '关闭'), key('lb', ''), key('rb', '切换'), key('start', '说明'));
  } else if (padMode() === 'aim') {
    parts.push(text('左摇杆 瞄准'), key('a', '出手'), key('b', '返回'));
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
  dialog.innerHTML = `<div class="dialog-head"><div><h2 id="dialog-title">手柄操作</h2><p>Xbox / XInput 标准布局</p></div>
      <button class="dialog-close" data-action="close-dialog" aria-label="关闭">×</button></div>
    <ul class="pad-help">
      <li><b>左摇杆 / 十字键</b>移动光标；拍卡场里用来瞄准</li>
      <li><b>A</b>确认、翻卡；拍卡场里直接出手</li>
      <li><b>B</b>返回上一步，关闭弹窗</li>
      <li><b>X</b>拆包时全部翻开；练习场示范一拍</li>
      <li><b>Y</b>拆包后收进卡册；练习场重新摆卡</li>
      <li><b>LB / RB</b>切换小卖部、卡册和拍卡场</li>
      <li><b>Start</b>打开这份说明</li>
    </ul>
    <p class="rule">用鼠标或键盘操作后，第一次按手柄只会选中目标，再按 A 才会执行。</p>`;
  showDialog();
}

document.addEventListener('pointerdown', () => { lastInput = 'pointer'; clearPadFocus(); }, true);
document.addEventListener('keydown', () => { lastInput = 'keyboard'; clearPadFocus(); }, true);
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

function showRevealed(button, animate) {
  const index = Number(button.dataset.reveal);
  const item = getCard(save.pending.cards[index]);
  const count = save.pending.receipt[index];
  if (button.classList.contains('revealed')) return;
  button.classList.add('revealed');
  button.querySelector('.reveal-name').textContent = item.name;
  button.querySelector('small').textContent = item.tier + ' · ' + (count === 1 ? '首次收集' : '第 ' + count + ' 张');
  button.setAttribute('aria-label', item.name + '，' + item.tier + '，查看卡片');
  if (!animate) return;
  button.classList.add('playing');
  const stage = button.closest('.open-stage');
  const bounds = stage.getBoundingClientRect();
  const disc = button.querySelector('.disc-visual').getBoundingClientRect();
  const high = item.tier === '黑金' || item.tier === '勇士';
  const color = tierStyles[item.tier].color;
  setTimeout(() => {
    if (!button.isConnected) return;
    playSound('reveal', item.tier);
    scatter(stage, { x: disc.left - bounds.left + disc.width / 2, y: disc.top - bounds.top + disc.height / 2 },
      [color, '#fff5c3', '#ffffff'], high ? 38 : item.tier === '经典' ? 7 : 18, high ? 4 : 2);
  }, reduceMotion.matches ? 0 : high ? 380 : 205);
  setTimeout(() => button.classList.remove('playing'), 1800);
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
    showRevealed(button, true);
    refreshRevealCount();
  }
}

async function flipAll() {
  armSound();
  await change(latest => {
    if (!latest.pending?.opened) return false;
    for (let slot = 0; slot < PACK_SIZE; slot += 1) revealCard(latest, slot);
    return true;
  });
  if (state.screen !== 'open' || !save.pending) return;
  for (const card of main.querySelectorAll('[data-reveal]')) showRevealed(card, false);
  refreshRevealCount();
  playSound('reveal', '稀有');
}

function openDetail(card, count) {
  state.detail = { card, back: false };
  dialog.innerHTML = cardDetail(card, count);
  const target = dialog.querySelector('.tilt-card');
  const art = target.querySelector('.tilt-art');
  target.addEventListener('pointermove', event => {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    art.style.setProperty('--gx', (x * 100) + '%');
    art.style.setProperty('--gy', (y * 100) + '%');
    art.style.setProperty('--glare', '.85');
    if (!reduceMotion.matches) {
      art.style.setProperty('--ry', ((x - .5) * 28) + 'deg');
      art.style.setProperty('--rx', ((.5 - y) * 27) + 'deg');
    }
  });
  const reset = () => { art.removeAttribute('style'); };
  target.addEventListener('pointerleave', reset);
  target.addEventListener('pointerup', reset);
  showDialog();
}

function openOdds() {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">卡池与规则</h2>
    <button class="dialog-close" data-action="close-dialog" aria-label="关闭">×</button></div>
    <p class="rule">每天零点上架一盒，共 40 包，售完即止。每包 5 张，售价 1 枚游戏零花钱。当前有 ${cards.length} 种圆卡。</p>
    <ul><li>普通卡包包含 2 张经典、1 张稀有和 2 个随机位。</li>
    <li>每个随机位的等级概率为经典 60%、稀有 25%、究极 10%、黑金 4%、勇士 1%。</li>
    <li>第一盒第 01 包是新手体验包，含 3 张经典、1 张稀有和 1 张黑金。</li>
    <li>卡包内容在新盒上架时确定。付过的卡包可以回来继续拆。</li></ul>`;
  showDialog();
}

function arenaGeometry(field) {
  const rect = field.getBoundingClientRect();
  const target = field.querySelector('.arena-target');
  return { rect, cx: target.offsetLeft, cy: target.offsetTop, r: target.offsetWidth * .46 };
}

function drawAim(field, point, dragPoint) {
  const marker = field.querySelector('.arena-aim');
  const line = field.querySelector('.arena-line');
  const { cx, cy, r } = arenaGeometry(field);
  const x = cx + point.x * r;
  const y = cy + point.y * r;
  marker.hidden = false;
  marker.style.left = x + 'px';
  marker.style.top = y + 'px';
  if (!dragPoint) return;
  const dx = (dragPoint.x - point.x) * r;
  const dy = (dragPoint.y - point.y) * r;
  const distance = Math.hypot(dx, dy);
  line.hidden = false;
  line.style.left = x + 'px';
  line.style.top = y + 'px';
  line.style.width = distance + 'px';
  line.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
  field.style.setProperty('--force', Math.min(100, distance / (r * 1.9) * 100) + '%');
}

function canStrike() {
  return !state.strike && (state.arena === 'practice' ? !state.practice.turned : save.match?.turn % 2 === 0);
}

function attachArena() {
  const field = main.querySelector('.arena-field');
  const aim = { x: .86, y: 0 };
  let drag;
  const point = event => {
    const { rect, cx, cy, r } = arenaGeometry(field);
    return { x: (event.clientX - rect.left - cx) / r, y: (event.clientY - rect.top - cy) / r };
  };
  const setAim = (x, y) => {
    aim.x = Math.max(-1.4, Math.min(1.4, x));
    aim.y = Math.max(-1.4, Math.min(1.4, y));
    drawAim(field, aim);
  };
  const strikeAtAim = () => {
    if (!canStrike()) return;
    armSound();
    const reach = Math.hypot(aim.x, aim.y) || 1;
    strike({ ...aim, dx: -aim.x / reach * .92, dy: -aim.y / reach * .92 });
  };
  arenaController = {
    nudge(dx, dy) { if (canStrike()) setAim(aim.x + dx, aim.y + dy); },
    drift(dx, dy) { if (canStrike()) setAim(aim.x + dx, aim.y + dy); },
    strike: strikeAtAim,
    recenter() { if (canStrike()) setAim(.86, 0); },
  };
  field.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !canStrike()) return;
    armSound();
    drag = { pointer: event.pointerId, start: point(event) };
    field.setPointerCapture(event.pointerId);
    drawAim(field, drag.start);
  });
  field.addEventListener('pointermove', event => {
    if (drag?.pointer === event.pointerId) drawAim(field, drag.start, point(event));
  });
  field.addEventListener('pointerup', event => {
    if (drag?.pointer !== event.pointerId) return;
    const at = point(event);
    const shot = { ...drag.start, dx: drag.start.x - at.x, dy: drag.start.y - at.y };
    drag = null;
    if (Math.hypot(shot.dx, shot.dy) < .08) {
      field.querySelector('#arena-feedback').textContent = '按住落点，再拖动出手';
      return;
    }
    strike(shot);
  });
  field.addEventListener('pointercancel', () => {
    drag = null;
    field.querySelector('.arena-line').hidden = true;
    field.style.removeProperty('--force');
  });
  field.addEventListener('keydown', event => {
    if (!canStrike()) return;
    const step = {
      ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15],
    }[event.key];
    if (step) {
      event.preventDefault();
      setAim(aim.x + step[0], aim.y + step[1]);
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      strikeAtAim();
    }
  });
  if (padReady()) setAim(aim.x, aim.y);
}

async function strike(shot, byCpu = false) {
  const field = main.querySelector('.arena-field');
  if (!field || state.strike || (byCpu ? state.arena !== 'match' : !canStrike())) return;
  const practice = state.arena === 'practice';
  const target = field.querySelector('.arena-target');
  const item = getCard(target.dataset.target);
  const turn = save.match?.turn;
  const attackerId = practice ? STARTER_CARDS[0] : (byCpu ? save.match.enemy : save.match.player)[Math.floor(turn / 2)];
  const attacker = getCard(attackerId);
  const outcome = evaluateStrike(shot, attacker.tier, item.tier);
  state.strike = true;
  let earned = false;
  try {
    if (practice && outcome.flip) {
      earned = await change(latest => {
        if (latest.practiceReward) return false;
        latest.practiceReward = true;
        latest.coins += 1;
        return true;
      });
    } else if (!practice) {
      const valid = await change(latest => recordStrike(latest, turn, outcome.flip));
      if (!valid) { render(); return; }
    }
    if (!field.isConnected) return;
    const { cx, cy, r } = arenaGeometry(field);
    const hitX = cx + Math.max(-2, Math.min(2, shot.x)) * r;
    const hitY = cy + Math.max(-2, Math.min(2, shot.y)) * r;
    const card = document.createElement('img');
    card.src = attacker.src;
    card.alt = '';
    card.className = 'toss-card';
    card.style.left = hitX + 'px';
    card.style.top = hitY + 'px';
    field.append(card);
    field.querySelector('.arena-line').hidden = true;
    card.animate([
      { transform: 'translate(' + -shot.dx * r * 2.3 + 'px,' + (-shot.dy * r * 1.5 + 95) + 'px) scale(1.35) rotate(-39deg)' },
      { transform: 'translate(0,0) scale(.78) rotate(27deg)' },
    ], { duration: reduceMotion.matches ? 1 : 310, easing: 'cubic-bezier(.28,.14,.65,.98)', fill: 'both' });
    await wait(308);
    if (!field.isConnected) return;
    playSound('hit');
    if (padReady()) gamepad.rumble(outcome.flip ? 1 : .4, 140);
    const impact = document.createElement('img');
    impact.src = impactEffect;
    impact.alt = '';
    impact.className = 'impact';
    impact.style.left = hitX + 'px';
    impact.style.top = hitY + 'px';
    if (outcome.hit) {
      field.append(impact);
      impact.addEventListener('animationend', () => impact.remove(), { once: true });
    }
    card.animate([
      { transform: 'translate(0,0) scale(.78) rotate(27deg)', opacity: 1 },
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
      scatter(field, { x: hitX, y: hitY }, ['#ffedbe', '#f5e7b9', '#f9fbde'], 14, 2);
    }
    field.querySelector('#arena-feedback').textContent = practice ? outcome.label :
      (byCpu ? '电脑' : '你') + (outcome.flip ? '赢走了' : '没有拍翻') + '「' + item.name + '」';
    if (practice && outcome.flip) {
      state.practice.turned = true;
      if (earned) feedback('第一次拍翻，获得 1 枚零花钱');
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
  }
}

function toggleWager(id) {
  const available = spareCards(save, cards).filter(card => card === id).length;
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
      await change(latest => { latest.muted = !latest.muted; return true; });
      armSound();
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
      main.querySelector('.album-pager button:not(:disabled)')?.focus({ preventScroll: true });
      break;
    case 'wager-prev':
    case 'wager-next':
      state.wagerPage = Math.max(0, state.wagerPage + (name === 'wager-next' ? 1 : -1));
      render();
      main.querySelector('.album-pager button:not(:disabled)')?.focus({ preventScroll: true });
      break;
    case 'missing-cards': {
      const group = groupAlbum(cards, save, { faction: state.albumFaction, tier: 'all', status: 'all', query: '' })
        .find(item => item.world === state.albumWorld);
      if (group?.missing.length) {
        dialog.innerHTML = missingCardDetail(group);
        showDialog();
      }
      break;
    }
    case 'odds': openOdds(); break;
    case 'tear': await animateTear(); break;
    case 'reveal-all': await flipAll(); break;
    case 'collect':
      if (await change(collectPack)) {
        navigate('album');
        feedback('五张圆卡已放进卡册');
      }
      break;
    case 'close-dialog': dialog.close(); break;
    case 'detail-flip':
      state.detail.back = !state.detail.back;
      dialog.querySelector('.tilt-art img').src = state.detail.back ? media.back : state.detail.card.src;
      button.textContent = state.detail.back ? '看卡面' : '看卡背';
      playSound('land');
      break;
    case 'arena-menu': navigate('arena', { arena: 'menu' }); break;
    case 'practice': navigate('arena', { arena: 'practice' }); break;
    case 'resume-match': navigate('arena', { arena: 'match' }); break;
    case 'choose':
      state.wager = [];
      state.wagerPage = 0;
      navigate('arena', { arena: save.match?.turn < 6 ? 'match' : 'choose' });
      break;
    case 'clear-wager': state.wager = []; render(); break;
    case 'start-match':
      if (await change(latest => startMatch(latest, state.wager, cards))) {
        state.wager = [];
        navigate('arena', { arena: 'match' });
      } else {
        state.wager = [];
        render();
        feedback('可用的重复卡有变化，请重新选择。');
      }
      break;
    case 'reset-practice':
      if (!state.strike) navigate('arena', { arena: 'practice' });
      break;
    case 'demo':
      armSound();
      await strike({ x: .86, y: 0, dx: -.93, dy: 0 });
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
  save = latest;
  render();
});

async function init() {
  const response = await fetch(assetRoot + 'manifest.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('无法读取卡池 ' + response.status);
  const manifest = await response.json();
  cards = manifest.cards.map(card => ({ ...card, src: assetRoot + card.file,
    faction: card.faction ?? (card.name.includes('僵尸') ? '僵尸' : '植物') }));
  cardsById = new Map(cards.map(card => [card.id, card]));
  const packagePath = id => assetRoot + manifest.packaging.find(pack => pack.id === id).file;
  media = { bag: packagePath('pack-front'), openBox: packagePath('box-open'), back: assetRoot + manifest.back.file };
  const initialize = () => {
    const stored = readSave();
    if (newerSave) throw new Error('请刷新网页以加载新版卡池');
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

const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs'];
const DPAD = [['up', 12], ['down', 13], ['left', 14], ['right', 15]];
const ENTER = 0.55;
const EXIT = 0.30;
const HOLD = 420;
const RATE = 135;

const activePad = () => {
  const pads = navigator.getGamepads?.() ?? [];
  for (const pad of pads) if (pad?.connected) return pad;
  return null;
};

const shape = value => {
  const size = Math.abs(value);
  if (size < 0.16) return 0;
  return Math.sign(value) * Math.min(1, (size - 0.16) / 0.84);
};

const pressed = button => Boolean(button && (button.pressed || button.value > 0.5));

export function createGamepad({ onPress, onDirection, onAim, onConnect, onDisconnect, getMode }) {
  const held = new Array(16).fill(false);
  let frame = 0;
  let index = null;
  let direction = null;
  let since = 0;
  let repeatAt = 0;
  let stickDirection = null;
  let last = 0;

  function rumble(strength = 0.6, duration = 130) {
    const pad = activePad();
    try {
      const done = pad?.vibrationActuator?.playEffect?.('dual-rumble',
        { startDelay: 0, duration, strongMagnitude: strength, weakMagnitude: strength });
      done?.catch?.(() => {});
    } catch { /* Vibration is optional. */ }
  }

  function tick(now) {
    const pad = activePad();
    if (!pad) { frame = 0; return; }
    const dt = Math.min(0.05, (now - last) / 1000) || 0.016;
    last = now;
    const mode = getMode();
    const live = mode !== 'off';

    for (let i = 0; i < NAMES.length; i += 1) {
      const down = pressed(pad.buttons[i]);
      if (down && !held[i] && (live || NAMES[i] === 'back')) onPress?.(NAMES[i]);
      held[i] = down;
    }

    let dpad = null;
    for (const [name, at] of DPAD) {
      if (pressed(pad.buttons[at])) { dpad = name; break; }
    }

    let lx = 0;
    let ly = 0;
    if (pad.axes.length >= 2) {
      lx = shape(pad.axes[0]);
      ly = shape(pad.axes[1]);
    }

    if (mode !== 'nav') {
      stickDirection = null;
    } else if (!stickDirection) {
      if (Math.hypot(lx, ly) > ENTER) {
        stickDirection = Math.abs(lx) > Math.abs(ly)
          ? (lx > 0 ? 'right' : 'left')
          : (ly > 0 ? 'down' : 'up');
      }
    } else {
      const keep = stickDirection === 'left' ? -lx : stickDirection === 'right' ? lx
        : stickDirection === 'up' ? -ly : ly;
      if (keep < EXIT) stickDirection = null;
    }

    const active = live ? (dpad ?? stickDirection) : null;
    if (active !== direction) {
      if (active) onDirection?.(active, false);
      direction = active;
      since = now;
      repeatAt = now;
    } else if (active && now - since > HOLD && now - repeatAt > RATE) {
      onDirection?.(active, true);
      repeatAt = now;
    }

    if (live && mode === 'aim') onAim?.(lx, ly, dt);
    frame = requestAnimationFrame(tick);
  }

  function wake(pad) {
    if (index === pad.index) return;
    index = pad.index;
    last = performance.now();
    onConnect?.(pad);
    if (!frame) frame = requestAnimationFrame(tick);
  }

  window.addEventListener('gamepadconnected', event => wake(event.gamepad));
  window.addEventListener('gamepaddisconnected', event => {
    if (index !== event.gamepad.index) return;
    index = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    direction = null;
    stickDirection = null;
    onDisconnect?.(event.gamepad);
  });

  const existing = activePad();
  if (existing) wake(existing);

  return {
    rumble,
    refresh() {
      const pad = activePad();
      if (pad && index === null) wake(pad);
    },
  };
}

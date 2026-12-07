const trackRoot = './美术素材/audio/';
const musicVolume = .29;
const revealNotes = {
  经典: [76],
  稀有: [74, 81],
  究极: [72, 79, 84, 88],
  黑金: [48, 60, 67, 76, 84],
  勇士: [55, 67, 71, 76, 79],
};

function hold(parameter, at) {
  if (parameter.cancelAndHoldAtTime) parameter.cancelAndHoldAtTime(at);
  else parameter.cancelScheduledValues(at);
}

export function createGameAudio() {
  let context, output, music, effects, noise, sleep, current, loading;
  let scene = 'shop';
  let enabled = false;
  const buffers = new Map();

  function load(name) {
    if (!buffers.has(name)) {
      const pending = fetch(trackRoot + name + '.mp3').then(response => {
        if (!response.ok) throw new Error('Music track unavailable');
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).catch(() => {
        buffers.delete(name);
        return null;
      });
      buffers.set(name, pending);
    }
    return buffers.get(name);
  }

  async function playTrack() {
    const name = scene;
    if (!enabled || context.state !== 'running' || current?.name === name || loading === name) return;
    loading = name;
    const buffer = await load(name);
    if (loading === name) loading = null;
    if (!buffer || !enabled || scene !== name || context.state !== 'running' || current?.name === name) return;

    const at = context.currentTime;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + .46);
    source.connect(gain).connect(music);
    source.start(at);
    if (current) {
      hold(current.gain.gain, at);
      current.gain.gain.linearRampToValueAtTime(0, at + .46);
      current.source.stop(at + .47);
    }
    current = { name, source, gain };
  }

  function sync() {
    if (!context) return;
    clearTimeout(sleep);
    output.gain.setTargetAtTime(enabled ? 1 : 0, context.currentTime, .041);
    if (enabled) {
      if (context.state === 'running') void playTrack();
      else void context.resume().then(playTrack).catch(() => {});
    } else {
      sleep = setTimeout(() => {
        if (!enabled && context.state === 'running') {
          void context.suspend().then(() => { if (enabled) sync(); }).catch(() => {});
        }
      }, 230);
    }
  }

  function unlock() {
    try {
      if (context?.state === 'running') return;
      if (!context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = enabled ? 1 : 0;
        output.connect(context.destination);
        music = context.createGain();
        music.gain.value = musicVolume;
        music.connect(output);
        effects = context.createGain();
        effects.gain.value = .74;
        effects.connect(output);
      }
      if (!enabled && context.state === 'suspended') void context.resume().catch(() => {});
      sync();
    } catch { /* The game also works without Web Audio. */ }
  }

  function update(screen, audible) {
    const next = screen === 'open' || screen === 'arena' ? screen : 'shop';
    if (scene === next && enabled === audible) return;
    scene = next;
    enabled = audible;
    sync();
  }

  function tone(pitch, length, level, at, type = 'sine', endPitch = pitch) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(pitch, at);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch, at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    oscillator.connect(gain).connect(effects);
    oscillator.start(at);
    oscillator.stop(at + length);
  }

  function rustle(pitch, length, level, at, type = 'bandpass') {
    if (!noise) {
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = type;
    filter.frequency.setValueAtTime(pitch, at);
    filter.frequency.exponentialRampToValueAtTime(pitch * .73, at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + .005);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    source.connect(filter).connect(gain).connect(effects);
    source.start(at, Math.random() * .6, length);
  }

  function effect(kind, tier) {
    if (!enabled || context?.state !== 'running') return;
    const at = context.currentTime;
    if (kind === 'land' || kind === 'flip') {
      rustle(kind === 'land' ? 1180 : 2400, .065, .16, at);
      if (kind === 'land') tone(152, .065, .047, at, 'triangle', 99);
      return;
    }
    if (kind === 'hit' || kind === 'tear') {
      const tear = kind === 'tear';
      rustle(tear ? 2450 : 850, tear ? .24 : .10, tear ? .35 : .26, at, tear ? 'bandpass' : 'lowpass');
      if (tear) rustle(3900, .105, .24, at + .062);
      else tone(129, .16, .16, at, 'triangle', 53);
      return;
    }
    const perfect = kind === 'perfect';
    const notes = perfect ? [67, 74, 79, 84] : revealNotes[tier] ?? revealNotes.经典;
    if (notes.length > 2) {
      hold(music.gain, at);
      music.gain.setTargetAtTime(musicVolume * .56, at, .07);
      music.gain.setTargetAtTime(musicVolume, at + .34, .23);
    }
    for (const [step, note] of notes.entries()) {
      const frequency = 440 * 2 ** ((note - 69) / 12);
      const start = at + step * (perfect ? .051 : .063);
      tone(frequency, notes.length > 2 ? .47 : .26, .14 - step * .013, start, note < 63 ? 'triangle' : 'sine');
      if (note >= 67 && notes.length > 1) tone(frequency * 2, .17, .035, start);
    }
  }

  return { unlock, update, effect };
}

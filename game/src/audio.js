// Synthesised sound effects: no audio files, nothing fetched. Everything
// is a WebAudio oscillator or filtered noise, built on the first gesture.
let audioCtx = null;
let muted = false;
let thrustLoop = null;

export function isMuted() { return muted; }

export function toggleMute() {
  muted = !muted;
  if (muted) stopThrust();
  return muted;
}

function ensureContext() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  return audioCtx;
}

/** Call from any user gesture so later sounds are allowed to play. */
export function unlockAudio() { ensureContext(); }

// One short oscillator note, sliding down to `slideTo` when given.
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function blip() { tone(660, 0.09, 'square', 0.06); }
export function scanTick() { tone(880, 0.05, 'sine', 0.05); }
export function surveyDone() {
  tone(523, 0.12, 'sine', 0.1);
  setTimeout(() => tone(784, 0.18, 'sine', 0.1), 90);
}
export function mineClink() { tone(1200, 0.06, 'triangle', 0.08, 700); }
export function dockClunk() { tone(180, 0.18, 'sine', 0.14, 90); }
export function hitThud() { tone(120, 0.2, 'sawtooth', 0.14, 60); }
export function alarm() { tone(440, 0.16, 'square', 0.07, 620); }
export function winFanfare() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sine', 0.1), i * 120));
}
export function loseDrone() { tone(220, 0.9, 'sawtooth', 0.08, 110); }

// Looping filtered noise for the engine; started/stopped by the main loop.
export function startThrust() {
  if (muted || thrustLoop) return;
  const ac = ensureContext();
  if (!ac) return;
  const src = ac.createBufferSource();
  const len = ac.sampleRate * 1;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  src.buffer = buf;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const g = ac.createGain();
  g.gain.value = 0.05;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
  thrustLoop = { src, g };
}

export function stopThrust() {
  if (!thrustLoop) return;
  try { thrustLoop.src.stop(); } catch { /* already stopped */ }
  thrustLoop = null;
}

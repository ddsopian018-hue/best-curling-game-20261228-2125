// audio.js — every sound is synthesized with WebAudio: granite clicks,
// the rumble of a sliding stone, broom swishes, crowd-free rink ambience
// and little UI chimes. No audio files, works offline.

let ctx = null;
let rumbleGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Looping filtered noise = stone rumble, gain driven by stone speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.04 * white) / 1.04; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 320;
    rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
    src.connect(filter).connect(rumbleGain).connect(ctx.destination);
    src.start();
  } catch { ctx = null; }
}

export function setMuted(value) { muted = value; if (rumbleGain) rumbleGain.gain.value = 0; }
export function isMuted() { return muted; }

// Call every frame with the fastest stone speed (px/s) and sweep effort.
export function updateRumble(speed, sweep) {
  if (!ctx || !rumbleGain || muted) return;
  const target = Math.min(0.16, speed / 4200) + sweep * 0.05;
  rumbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(); osc.stop(ctx.currentTime + dur + 0.02);
}

export function graniteClick(impact) {
  // Short bright knock; harder hits ring higher and louder.
  const strength = Math.min(1, impact / 320);
  tone(1450 + strength * 900, 0.09, 'triangle', 0.05 + strength * 0.16, 700);
  tone(2900 + strength * 1200, 0.05, 'sine', 0.03 + strength * 0.08);
}

export function broomSwish() {
  if (!ctx || muted) return;
  const dur = 0.16;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 2600; filter.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = 0.10;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start();
}

export function releaseWhoosh() { tone(240, 0.35, 'sine', 0.05, 90); }
export function uiClick() { tone(660, 0.07, 'sine', 0.06, 880); }
export function scoreChime(points) {
  for (let i = 0; i < Math.min(points, 4); i++) {
    setTimeout(() => tone(523 * Math.pow(1.335, i), 0.4, 'triangle', 0.09), i * 110);
  }
}
export function medalFanfare() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.1), i * 130));
}
export function sadSlide() { tone(392, 0.5, 'sine', 0.07, 262); }
export function hogBuzz() { tone(196, 0.28, 'square', 0.045, 185); }

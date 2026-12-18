// fx.js — synthesized sound and table effects. No audio files, no libraries:
// every blip is a WebAudio oscillator, every particle a styled div.

let audioCtx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ctx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, { dur = 0.15, type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, { dur: 0.07, type: 'triangle', gain: 0.06 }),
  play: () => { tone(392, { dur: 0.12, type: 'triangle' }); tone(587, { dur: 0.16, type: 'triangle', delay: 0.06 }); },
  spell: () => tone(880, { dur: 0.3, type: 'sine', slide: -520, gain: 0.1 }),
  hit: () => tone(140, { dur: 0.16, type: 'square', slide: -70, gain: 0.09 }),
  heroHit: () => { tone(110, { dur: 0.25, type: 'sawtooth', slide: -50, gain: 0.1 }); tone(220, { dur: 0.2, delay: 0.05 }); },
  heal: () => { tone(523, { dur: 0.18 }); tone(784, { dur: 0.24, delay: 0.09 }); },
  draw: () => tone(740, { dur: 0.08, type: 'triangle', gain: 0.05, slide: 160 }),
  death: () => tone(320, { dur: 0.35, type: 'triangle', slide: -240, gain: 0.09 }),
  resonance: () => { tone(659, { dur: 0.14 }); tone(988, { dur: 0.2, delay: 0.07 }); tone(1319, { dur: 0.26, delay: 0.14 }); },
  turn: () => tone(440, { dur: 0.1, type: 'triangle', gain: 0.07 }),
  error: () => tone(196, { dur: 0.14, type: 'square', gain: 0.06 }),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { dur: 0.34, delay: i * 0.13, gain: 0.12 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, { dur: 0.4, delay: i * 0.18, type: 'triangle', gain: 0.11 })),
};

const reducedMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Floating combat text anchored to an element (damage, healing, resonance).
export function floatText(el, text, cls = '') {
  if (!el) return;
  const layer = document.getElementById('fx-layer');
  const rect = el.getBoundingClientRect();
  const node = document.createElement('div');
  node.className = `float-text ${cls}`;
  node.textContent = text;
  node.style.left = `${rect.left + rect.width / 2}px`;
  node.style.top = `${rect.top + rect.height * 0.25}px`;
  layer.appendChild(node);
  setTimeout(() => node.remove(), reducedMotion() ? 500 : 1150);
}

export function shake(el, cls = 'shake') {
  if (!el || reducedMotion()) return;
  el.classList.remove(cls);
  void el.offsetWidth; // restart the animation
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 480);
}

export function flash(el, cls = 'flash-hit') {
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 420);
}

// Lantern-spark burst for the victory screen (and small bursts on resonance).
export function sparkBurst(x, y, count = 42, colours = ['#ffb703', '#ff7a3c', '#38b6e3', '#58c96b', '#b07fe8']) {
  if (reducedMotion()) count = Math.min(count, 10);
  const layer = document.getElementById('fx-layer');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'spark';
    const angle = Math.random() * Math.PI * 2;
    const dist = 70 + Math.random() * 260;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = colours[i % colours.length];
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist - 90}px`);
    p.style.animationDelay = `${Math.random() * 0.25}s`;
    layer.appendChild(p);
    setTimeout(() => p.remove(), 1900);
  }
}

export function victoryRain() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  sparkBurst(w * 0.5, h * 0.38, 70);
  setTimeout(() => sparkBurst(w * 0.28, h * 0.5, 40), 350);
  setTimeout(() => sparkBurst(w * 0.72, h * 0.5, 40), 650);
}

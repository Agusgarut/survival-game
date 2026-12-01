// PULAU SENJA — audio: semua suara disintesis WebAudio, tanpa file suara.
// Dipanggil dari game; diam total kalau AudioContext belum diizinkan (klik pertama).
let ctx = null;
let master = null;
let ambientTimer = null;
let crackleTimer = null;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch {
    return null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

function tone(freq, dur, type, vol, slideTo) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(vol || 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, vol, filterFreq) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filterFreq || 1200;
  const g = c.createGain();
  g.gain.value = vol || 0.15;
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t);
}

// --- SFX satu kali ---
export function sfxChop() { noise(0.09, 0.35, 900); tone(140, 0.08, 'triangle', 0.25, 70); }
export function sfxMine() { tone(420, 0.07, 'square', 0.12, 180); noise(0.06, 0.2, 2400); }
export function sfxPickup() { tone(660, 0.09, 'sine', 0.2, 990); }
export function sfxEat() { tone(300, 0.12, 'sine', 0.22, 520); tone(420, 0.1, 'sine', 0.15, 640); }
export function sfxBuild() { tone(220, 0.08, 'square', 0.18, 160); tone(330, 0.08, 'square', 0.14, 240); noise(0.08, 0.18, 1400); }
export function sfxFire() { noise(0.5, 0.2, 700); tone(180, 0.3, 'sawtooth', 0.08, 320); }
export function sfxSwing() { noise(0.12, 0.12, 2600); }
export function sfxHitWolf() { tone(200, 0.12, 'sawtooth', 0.22, 90); noise(0.1, 0.25, 800); }
export function sfxHurt() { tone(160, 0.25, 'sawtooth', 0.25, 60); }
export function sfxHowl() {
  // lolongan: naik-tahan-turun, dua nada
  tone(620, 0.9, 'sine', 0.12, 780);
  setTimeout(() => tone(780, 0.7, 'sine', 0.1, 540), 500);
}
export function sfxTrap() { tone(900, 0.06, 'square', 0.2, 300); noise(0.12, 0.25, 1800); }
export function sfxCook() { tone(520, 0.1, 'sine', 0.18, 780); tone(780, 0.12, 'sine', 0.14, 1040); }
export function sfxWin() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 160));
}
export function sfxLose() {
  [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.18), i * 200));
}

// --- Ambiens: burung siang, jangkrik malam, gemerisik api ---
export function startAmbient() {
  if (ambientTimer) return;
  ambientTimer = setInterval(() => {
    const c = ensure();
    if (!c) return;
    const hour = window.__pulauTimeOfDay ?? 0.3;
    if (hour < 0.55) {
      // kicau burung: 2-3 cuit acak
      const base = 1800 + Math.random() * 1200;
      tone(base, 0.08, 'sine', 0.05);
      setTimeout(() => tone(base * 1.2, 0.07, 'sine', 0.04), 120);
    } else if (hour >= 0.68) {
      // jangkrik: derik pendek berulang
      tone(4200, 0.05, 'sine', 0.03);
      setTimeout(() => tone(4200, 0.05, 'sine', 0.03), 90);
    }
  }, 2600);
}

export function startFireCrackle() {
  if (crackleTimer) return;
  crackleTimer = setInterval(() => {
    if (window.__pulauFireLit) noise(0.05, 0.05 + Math.random() * 0.06, 500 + Math.random() * 900);
  }, 320);
}

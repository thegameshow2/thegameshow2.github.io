// Synthesized sound effects for the big screen (Web Audio, no files needed).
export const SFX = { on: localStorage.getItem("sfx") !== "0", vol: 0.6 };   // vol: 0 (silent) to 1 (loud)
// To use your own file for any effect, upload it to the repo and list it here, e.g. { correct: "sounds/correct.mp3" }
const CUSTOM = {};

let ac = null;
export const ctx = () => ac || (ac = new (window.AudioContext || window.webkitAudioContext)());

function tone(freq, start, dur, type = "sine", vol = 0.25, endFreq) {
  const c = ctx(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * SFX.vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
const arp = (notes, step, dur, type = "triangle", vol = 0.3) => notes.forEach((f, i) => tone(f, i * step, dur, type, vol));

// ----- building blocks for the reaction sounds -----
// a voice-like sound: a buzzy tone through two "mouth" filters. f0 -> f1: pitch; m = [first, second] mouth shape
function voice(f0, f1, start, dur, m = [700, 1150], vol = 0.5, wobble = 0) {
  const c = ctx(), t = c.currentTime + start, o = c.createOscillator(), g = c.createGain();
  o.type = "sawtooth"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  if (wobble) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 7; lg.gain.value = wobble; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * SFX.vol, t + 0.02); g.gain.setValueAtTime(vol * SFX.vol, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  m.forEach(f => { const b = c.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = 5; o.connect(b).connect(g); });
  g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
// one blast of an air horn: a stack of slightly detuned reeds that keeps its volume, then drops
function blast(start, dur) {
  const c = ctx(), t = c.currentTime + start, g = c.createGain(), v = 0.09 * SFX.vol;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  [466, 470, 587, 591, 698].forEach(f => { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04); o.frequency.setValueAtTime(f, t + dur * 0.8); o.frequency.exponentialRampToValueAtTime(f * 0.86, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.05); });
  g.connect(c.destination);
}
// a tone chopped on and off very fast (raspberry, snore)
function flutter(f0, f1, start, dur, rate, cut, vol) {
  const c = ctx(), t = c.currentTime + start, o = c.createOscillator(), chop = c.createGain(), l = c.createOscillator(), lg = c.createGain(), b = c.createBiquadFilter(), g = c.createGain();
  o.type = "sawtooth"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  chop.gain.value = 0.5; l.type = "square"; l.frequency.value = rate; lg.gain.value = 0.5; l.connect(lg).connect(chop.gain);
  b.type = "lowpass"; b.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * SFX.vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(chop).connect(b).connect(g).connect(c.destination); [o, l].forEach(x => { x.start(t); x.stop(t + dur + 0.05); });
}

const SOUND = {
  round:   () => { [0, 0.42].forEach(s => { tone(784, s, 0.2, "triangle", 0.4); tone(1175, s + 0.13, 0.3, "triangle", 0.4); }); tone(1568, 0.84, 0.8, "sine", 0.3); },   // Guess Who: next round
  // reactions (reactions.js)
  laugh:   () => [0, 0.15, 0.3, 0.45, 0.62].forEach((s, i) => voice(330 - i * 18, 235 - i * 14, s, i === 4 ? 0.3 : 0.12, [850, 1300], 0.7)),
  tongue:  () => flutter(130, 85, 0, 0.6, 32, 1500, 0.4),
  oof:     () => { voice(300, 140, 0, 0.24, [480, 850], 1.1); tone(160, 0, 0.1, "sine", 0.35, 70); },
  airhorn: () => { blast(0, 0.16); blast(0.2, 0.16); blast(0.4, 0.95); },
  cry:     () => { voice(470, 380, 0, 0.5, [800, 1250], 0.7, 22); voice(450, 300, 0.58, 0.75, [800, 1200], 0.7, 28); },
  snore:   () => { flutter(75, 95, 0, 0.75, 24, 600, 0.6); tone(950, 0.85, 0.6, "sine", 0.12, 520); },
  start:   () => { arp([523, 659, 784, 1047], 0.13, 0.4); tone(1047, 0.55, 0.9, "sawtooth", 0.1); tone(1319, 0.55, 0.9, "sine", 0.25); },
  count:   () => tone(660, 0, 0.2, "square", 0.14),
  reveal:  () => { tone(880, 0, 0.14, "triangle", 0.3); tone(1320, 0.09, 0.4, "triangle", 0.3); tone(1760, 0.18, 0.5, "sine", 0.15); },
  open:    () => tone(988, 0, 0.14, "sine", 0.2),
  buzz:    () => { tone(300, 0, 0.4, "sawtooth", 0.22, 560); tone(600, 0.02, 0.35, "square", 0.08, 1000); },
  correct: () => { arp([523, 659, 784, 1047], 0.09, 0.42); tone(1319, 0.4, 0.8, "sine", 0.25); },
  wrong:   () => { tone(220, 0, 0.6, "sawtooth", 0.28, 110); tone(165, 0, 0.6, "square", 0.14, 80); },
  tick:    (up, p) => tone(up ? 500 + 900 * p : 1400 - 900 * p, 0, 0.06, "square", 0.09),
  swoosh:  () => tone(200, 0, 0.6, "sine", 0.18, 1400),
  whoosh:  () => tone(1000, 0, 0.45, "sawtooth", 0.07, 200),
  timer:   n => tone(n <= 3 ? 880 : 520, 0, 0.12, "square", n <= 3 ? 0.2 : 0.1),
  timeout: () => { tone(180, 0, 1, "sawtooth", 0.33, 90); tone(130, 0, 1, "square", 0.2, 70); tone(900, 0, 0.25, "square", 0.12); },
  win:     () => { arp([523, 659, 784, 1047, 1319, 1568], 0.14, 0.5); tone(1568, 0.9, 1.4, "sine", 0.25); tone(784, 0.9, 1.4, "sawtooth", 0.08); },
};

export function sfx(name, ...args) {
  if (!SFX.on) return;
  try {
    ctx().resume();
    if (CUSTOM[name]) { const a = new Audio(CUSTOM[name]); a.volume = SFX.vol; a.play().catch(() => {}); return; }
    SOUND[name]?.(...args);
  } catch {}
}

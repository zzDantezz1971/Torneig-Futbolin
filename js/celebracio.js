// Celebració del campió: música de victòria feta amb el so del navegador (Web Audio, sense fitxers ni veus)
// i els elements de la festa (confeti, serpentines, llums i focs artificials).

let context = null;
let sortida = null;

const NOTES = { G2: 98, C3: 130.81, E3: 164.81, G3: 196, C4: 261.63, E4: 329.63, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, C6: 1046.5 };

/** Instrument de metall: dues ones de serra una mica desafinades, amb un filtre que s'obre en atacar. */
function metall(t, freq, durada, volum = 0.22) {
  const g = context.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volum, t + 0.03);
  g.gain.setTargetAtTime(volum * 0.7, t + 0.06, 0.08);
  g.gain.setTargetAtTime(0, t + durada - 0.04, 0.06);
  const filtre = context.createBiquadFilter();
  filtre.type = 'lowpass';
  filtre.frequency.setValueAtTime(700, t);
  filtre.frequency.linearRampToValueAtTime(3200, t + 0.06);
  filtre.frequency.setTargetAtTime(1800, t + 0.1, 0.2);
  filtre.connect(g).connect(sortida);
  for (const desafinat of [-6, 6]) {
    const o = context.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    o.detune.value = desafinat;
    o.connect(filtre);
    o.start(t);
    o.stop(t + durada + 0.4);
  }
}

/** Timbal: una nota greu que baixa ràpid. */
function timbal(t, volum = 0.5) {
  const o = context.createOscillator();
  const g = context.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(55, t + 0.35);
  g.gain.setValueAtTime(volum, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  o.connect(g).connect(sortida);
  o.start(t);
  o.stop(t + 0.7);
}

/** Plat: soroll blanc filtrat que s'apaga a poc a poc. */
function plat(t, durada = 2.2, volum = 0.18) {
  const mostres = Math.floor(context.sampleRate * durada);
  const buffer = context.createBuffer(1, mostres, context.sampleRate);
  const dades = buffer.getChannelData(0);
  for (let i = 0; i < mostres; i++) dades[i] = Math.random() * 2 - 1;
  const font = context.createBufferSource();
  font.buffer = buffer;
  const filtre = context.createBiquadFilter();
  filtre.type = 'highpass';
  filtre.frequency.value = 5000;
  const g = context.createGain();
  g.gain.setValueAtTime(volum, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + durada);
  font.connect(filtre).connect(g).connect(sortida);
  font.start(t);
}

/** Redoble: molts cops de timbal fluixos i ràpids que pugen de volum. */
function redoble(t, durada) {
  for (let x = 0; x < durada; x += 0.06) timbal(t + x, 0.08 + (0.25 * x) / durada);
}

/**
 * Toca la fanfara de victòria (uns 7 segons). Retorna false si el navegador no deixa sonar
 * (cal haver tocat la pantalla abans); llavors es mostra un botó per fer-la sonar.
 */
export async function tocarFanfara() {
  try {
    context ??= new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === 'suspended') await Promise.race([context.resume(), new Promise((r) => setTimeout(r, 300))]);
    if (context.state !== 'running') return false;
  } catch {
    return false;
  }
  aturarFanfara();
  sortida = context.createGain();
  sortida.gain.value = 0.9;
  // Una mica d'eco perquè soni com en un pavelló.
  const eco = context.createDelay();
  eco.delayTime.value = 0.18;
  const retorn = context.createGain();
  retorn.gain.value = 0.25;
  sortida.connect(context.destination);
  sortida.connect(eco).connect(retorn).connect(context.destination);
  retorn.connect(eco);

  const t = context.currentTime + 0.05;
  const n = NOTES;
  redoble(t, 1.0);
  // Ta-ta-ta-taaa!
  const frase = [
    [1.0, 'G4', 0.14], [1.16, 'G4', 0.14], [1.32, 'G4', 0.14], [1.48, 'C5', 0.62],
    [2.15, 'G4', 0.2], [2.38, 'C5', 0.2], [2.61, 'E5', 0.2], [2.84, 'G5', 0.7],
    [3.6, 'E5', 0.16], [3.78, 'F5', 0.16], [3.96, 'G5', 0.16],
  ];
  for (const [d, nota, dur] of frase) metall(t + d, n[nota], dur);
  for (const [d, nota, dur] of [[1.48, 'C3', 0.6], [2.15, 'G2', 0.6], [2.84, 'C3', 0.7], [3.6, 'G2', 0.5]]) metall(t + d, n[nota], dur, 0.16);
  for (const d of [1.48, 2.15, 2.84, 3.6]) timbal(t + d);
  redoble(t + 4.1, 0.5);
  // Acord final, llarg, amb plat.
  for (const nota of ['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6']) metall(t + 4.6, n[nota], 2.4, 0.12);
  metall(t + 4.6, n.C3, 2.4, 0.18);
  timbal(t + 4.6, 0.7);
  plat(t + 4.6, 2.6);
  plat(t + 1.48, 1.2, 0.08);
  plat(t + 2.84, 1.2, 0.08);
  return true;
}

export function aturarFanfara() {
  if (!sortida || !context) return;
  const vella = sortida;
  vella.gain.setTargetAtTime(0, context.currentTime, 0.05);
  setTimeout(() => vella.disconnect(), 400);
  sortida = null;
}

/** HTML de la festa: llums, focs artificials, confeti i serpentines (tot amb CSS). */
export function festa() {
  const colors = ['#f2a900', '#ff4d6d', '#4cc9f0', '#80ed99', '#c77dff', '#ffd166', '#ffffff'];
  const atzar = (min, max) => min + Math.random() * (max - min);
  const tria = () => colors[Math.floor(Math.random() * colors.length)];
  let confeti = '';
  for (let i = 0; i < 90; i++) {
    confeti += `<i class="cf" style="left:${atzar(0, 100)}%;background:${tria()};width:${atzar(6, 11)}px;height:${atzar(10, 18)}px;animation-delay:${atzar(-6, 0)}s;animation-duration:${atzar(3.5, 7)}s;--gir:${atzar(360, 1080)}deg;--deriva:${atzar(-60, 60)}px"></i>`;
  }
  let serpentines = '';
  for (let i = 0; i < 16; i++) {
    serpentines += `<i class="serp" style="left:${atzar(2, 98)}%;--c:${tria()};animation-delay:${atzar(-8, 0)}s;animation-duration:${atzar(5, 9)}s"></i>`;
  }
  let bombetes = '';
  for (let i = 0; i < 24; i++) bombetes += `<i style="--c:${colors[i % colors.length]};animation-delay:${(i % 3) * 0.25}s"></i>`;
  let focs = '';
  for (let i = 0; i < 6; i++) {
    focs += `<i class="foc" style="left:${atzar(10, 90)}%;top:${atzar(8, 45)}%;--c:${tria()};animation-delay:${atzar(0, 3)}s"></i>`;
  }
  return `<div class="festa" aria-hidden="true">
    <div class="focus focus-1"></div><div class="focus focus-2"></div>
    <div class="bombetes">${bombetes}</div>
    ${focs}${serpentines}${confeti}
  </div>`;
}

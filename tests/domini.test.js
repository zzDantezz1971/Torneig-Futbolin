import { test } from 'node:test';
import assert from 'node:assert/strict';

import { llegirEquips, nomsRepetits, escapar, formatDurada, barrejar } from '../js/domini/util.js';
import { CONFIG_PER_DEFECTE, minutsEnfrontament, durada, estatTemps } from '../js/domini/temps.js';
import { generarFormats, opcions, partitsPerFase, midesGrups, descriure } from '../js/domini/formats.js';
import { rondesLliga, ordenarPerUnaTaula } from '../js/domini/calendari.js';
import { validarPartida, resumEnfrontament } from '../js/domini/partides.js';
import { classificar, classificats } from '../js/domini/classificacio.js';
import { ordreCapsDeSerie, primeraRonda } from '../js/domini/eliminatoria.js';
import { crearTorneig, calcular, desarResultat, quadreEliminatoria, jugarAra, ordenarCua, zonaClassificacio, progresFases, liniaTemps, fitxaEquip } from '../js/domini/torneig.js';
import { estadistiques } from '../js/domini/estadistiques.js';

const UN = { grups: 1, vuitens: 1, quarts: 1, semis: 1, final: 1 };
const cfg = CONFIG_PER_DEFECTE;

// Generador aleatori previsible per a les proves.
function llavor(n = 1) {
  return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
}

test('llegir equips: ignora línies buides i espais', () => {
  assert.deepEqual(llegirEquips(' Pep i Joan \n\n  L\'Hospitalet  \nA   B\n'), ['Pep i Joan', "L'Hospitalet", 'A B']);
  assert.deepEqual(nomsRepetits(['Gats', 'gats', 'Llops']), ['gats']);
  assert.equal(escapar(`L'H "x" <b>`), 'L&#39;H &quot;x&quot; &lt;b&gt;');
});

test('barrejar no perd ni repeteix equips', () => {
  const r = barrejar([1, 2, 3, 4, 5], llavor(7));
  assert.deepEqual([...r].sort(), [1, 2, 3, 4, 5]);
});

test('durades: 8 min a 1 partida, 17 de mitjana i 20 al pitjor cas al millor de 3', () => {
  assert.equal(minutsEnfrontament(1, cfg), 8);
  assert.equal(minutsEnfrontament(3, cfg), 17);
  assert.equal(minutsEnfrontament(3, cfg, true), 20);
  assert.equal(formatDurada(265), '4 h 25 min');
});

test('12 equips en 2 grups de 6 amb semis i final: 33 partits, 4 h 24', () => {
  const f = generarFormats(12).find((x) => x.id === 'g6.6-k4');
  assert.ok(f);
  assert.deepEqual(partitsPerFase(f, false), { grups: 30, semis: 2, final: 1 });
  const t = durada(partitsPerFase(f, false), UN, cfg);
  assert.equal(t.esperat, 264);
  assert.equal(estatTemps(t, 300), 'ok');
  // Amb semis i final al millor de 3 ja va just.
  const t3 = durada(partitsPerFase(f, false), { ...UN, semis: 3, final: 3 }, cfg);
  assert.equal(estatTemps(t3, 300), 'just');
});

test('formats de 8 a 15 equips: sempre n\'hi ha que caben en 5 h', () => {
  for (let n = 8; n <= 15; n++) {
    const llista = opcions(n, UN, false, cfg);
    assert.ok(llista.some((o) => o.estat === 'ok'), `${n} equips`);
    assert.ok(llista.some((o) => o.format.tipus === 'directa'));
    for (const o of llista) {
      if (o.format.tipus !== 'grups') continue;
      assert.equal(o.format.grups.reduce((s, k) => s + k, 0), n);
      assert.ok(Math.min(...o.format.grups) >= 3 || o.format.grups.length === 1);
      assert.ok(o.format.classificats < n);
    }
  }
});

test('les opcions van de més llarga a més curta, i les que no hi caben al final', () => {
  for (const md of [UN, { ...UN, semis: 3, final: 3 }]) {
    const llista = opcions(12, md, false, cfg);
    const possibles = llista.filter((o) => o.estat !== 'no');
    const primeraNo = llista.findIndex((o) => o.estat === 'no');
    assert.ok(primeraNo === -1 || llista.slice(primeraNo).every((o) => o.estat === 'no'));
    for (let i = 1; i < possibles.length; i++) assert.ok(possibles[i - 1].temps.esperat >= possibles[i].temps.esperat);
  }
});

test('la lliga completa de 12 no hi cap', () => {
  const o = opcions(12, UN, false, cfg).find((x) => x.format.id === 'g12-k0');
  assert.equal(o.total, 66);
  assert.equal(o.estat, 'no');
});

test('formats raros que no s\'ofereixen', () => {
  // 9 equips en 5+4 amb quarts: passarien tots els del grup de 4.
  assert.ok(!generarFormats(9).some((f) => f.id === 'g5.4-k8'));
  // 8 equips: la lliga amb quarts no té sentit (passen tots).
  assert.ok(!generarFormats(8).some((f) => f.id === 'g8-k8'));
});

test('descripcions en català', () => {
  const f12 = generarFormats(12);
  assert.deepEqual(descriure(f12.find((f) => f.id === 'g4.4.4-k8')), {
    titol: '3 grups de 4 → Quarts de final, semifinals i final',
    detall: 'Passen els 2 primers de cada grup i els 2 millors tercers.',
  });
  assert.equal(descriure(f12.find((f) => f.id === 'g6.6-k4')).titol, '2 grups de 6 → Semifinals i final');
  assert.equal(descriure(generarFormats(13).find((f) => f.id === 'g5.4.4-k8')).titol, '3 grups (5, 4, 4) → Quarts de final, semifinals i final');
  assert.deepEqual(midesGrups(14, 4), [4, 4, 3, 3]);
});

test('eliminatòria directa amb 12 equips: 4 partits de vuitens i 11 en total', () => {
  const f = generarFormats(12).find((x) => x.tipus === 'directa');
  assert.deepEqual(partitsPerFase(f, true), { vuitens: 4, quarts: 4, semis: 2, final: 1, tercer: 1 });
});

test('lliga: tothom juga contra tothom una vegada', () => {
  for (const n of [3, 4, 5, 6]) {
    const ids = Array.from({ length: n }, (_, i) => i);
    const parelles = rondesLliga(ids).flat().map(([a, b]) => [a, b].sort().join('-'));
    assert.equal(parelles.length, (n * (n - 1)) / 2);
    assert.equal(new Set(parelles).size, parelles.length);
  }
});

test('una sola taula: cap equip no juga dos partits seguits', () => {
  for (const mides of [[4, 4], [5, 5], [6, 5], [4, 4, 4], [5, 4, 4], [4, 4, 3, 3], [8]]) {
    const partits = [];
    let id = 0;
    mides.forEach((k, g) => {
      const ids = Array.from({ length: k }, () => `x${id++}`);
      const rondes = rondesLliga(ids);
      rondes.forEach((ronda, r) => ronda.forEach(([a, b]) => partits.push({ a, b, grup: g, progres: r / (rondes.length - 1) })));
    });
    const cua = ordenarPerUnaTaula(partits);
    assert.equal(cua.length, partits.length);
    for (let i = 1; i < cua.length; i++) {
      const abans = [cua[i - 1].a, cua[i - 1].b];
      assert.ok(!abans.includes(cua[i].a) && !abans.includes(cua[i].b), `${mides} pas ${i}`);
    }
  }
});

test('partides a 11 gols', () => {
  assert.equal(validarPartida(6, 5), null);
  assert.equal(validarPartida('11', '0'), null);
  assert.match(validarPartida(6, 4), /sumar 11/);
  assert.match(validarPartida(12, 0), /més de 11/);
  assert.match(validarPartida('', 5), /números/);
  const r = resumEnfrontament([[6, 5], [3, 8], [11, 0]], 3);
  assert.equal(r.guanyador, 'a');
  assert.equal(r.guanyadesA, 2);
  // Al millor de 3, un 2-0 acaba l'enfrontament i la tercera partida no compta.
  assert.equal(resumEnfrontament([[6, 5], [7, 4], [0, 11]], 3).partides.length, 2);
  assert.equal(resumEnfrontament([[6, 5]], 3).guanyador, null);
});

const e = (a, b, ga, gb) => ({ a, b, guanyador: ga > gb ? 'a' : 'b', guanyadesA: ga > gb ? 1 : 0, guanyadesB: ga > gb ? 0 : 1, golsA: ga, golsB: gb });

test('classificació: el desempat és primer l\'enfrontament directe', () => {
  // A i B guanyen 2 cadascun; B té millor diferència de gols, però A va guanyar B.
  const c = classificar(['A', 'B', 'C', 'D'], [
    e('A', 'B', 6, 5),
    e('C', 'A', 6, 5),
    e('A', 'D', 6, 5),
    e('B', 'C', 11, 0),
    e('B', 'D', 11, 0),
    e('C', 'D', 4, 7),
  ]);
  assert.deepEqual(c.map((f) => f.id), ['A', 'B', 'D', 'C']);
  assert.equal(c[0].punts, 2);
});

test('classificació: triple empat es resol per diferència de partides i gols', () => {
  const c = classificar(['A', 'B', 'C'], [e('A', 'B', 11, 0), e('B', 'C', 11, 0), e('C', 'A', 6, 5)]);
  assert.deepEqual(c.map((f) => f.id), ['A', 'B', 'C']);
});

test('millors tercers: es compara per partit jugat (grups de mides diferents)', () => {
  const fila = (id, jugats, punts) => ({ id, jugats, punts, partidesFavor: punts, partidesContra: jugats - punts, golsFavor: 0, golsContra: 0, ordre: 0 });
  const grups = [
    [fila('A1', 4, 4), fila('A2', 4, 3), fila('A3', 4, 2)], // tercer amb 2 de 4 (50 %)
    [fila('B1', 3, 3), fila('B2', 3, 2), fila('B3', 3, 1)], // tercer amb 1 de 3 (33 %)
    [fila('C1', 3, 3), fila('C2', 3, 2), fila('C3', 3, 2)], // tercer amb 2 de 3 (67 %)
  ];
  const c = classificats(grups, 2, 2);
  assert.deepEqual(c.slice(6).map((x) => x.id), ['C3', 'A3']);
});

test('quadre: el 1 i el 2 només es poden trobar a la final', () => {
  assert.deepEqual(ordreCapsDeSerie(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  // Semis de 2 grups: 1r A contra 2n B i 1r B contra 2n A.
  const parelles = primeraRonda([{ id: 'A1', grup: 0 }, { id: 'B1', grup: 1 }, { id: 'B2', grup: 1 }, { id: 'A2', grup: 0 }], 4);
  assert.deepEqual(parelles, [['A1', 'B2'], ['B1', 'A2']]);
  const ambPas = primeraRonda([{ id: 'x' }, { id: 'y' }, { id: 'z' }], 4);
  assert.deepEqual(ambPas, [['x', null], ['y', 'z']]);
});

// Juga tots els partits jugables: guanya sempre l'equip amb el número més petit.
function jugarTot(estat) {
  for (let i = 0; i < 200; i++) {
    const c = calcular(estat);
    if (!c.ara) return { estat, c };
    const p = c.ara;
    const guanyaA = Number(p.a.slice(1)) < Number(p.b.slice(1));
    const partida = guanyaA ? [6, 5] : [5, 6];
    estat = desarResultat(estat, p, Array.from({ length: p.millorDe === 3 ? 2 : 1 }, () => partida), i * 60000);
  }
  throw new Error('no acaba');
}

test('torneig complet de 12 equips en 3 grups de 4 i quarts', () => {
  const format = generarFormats(12).find((f) => f.id === 'g4.4.4-k8');
  let estat = crearTorneig({ noms: Array.from({ length: 12 }, (_, i) => `Equip ${i + 1}`), format, millorDe: { ...UN, semis: 3, final: 3 }, tercerLloc: true, aleatori: llavor(3) });
  assert.deepEqual(estat.grups.map((g) => g.length), [4, 4, 4]);
  const inici = calcular(estat);
  assert.equal(inici.partits.length, 18 + 4 + 2 + 1 + 1);
  assert.equal(inici.partits.at(-1).fase, 'final');
  assert.equal(inici.partits.at(-2).fase, 'tercer');
  const { c } = jugarTot(estat);
  assert.equal(c.campio, 'e1');
  assert.equal(c.pendents, 0);
  // Cap partit de quarts entre equips del mateix grup.
  const grupDe = new Map(estat.grups.flatMap((ids, g) => ids.map((id) => [id, g])));
  for (const p of c.partits.filter((x) => x.fase === 'quarts')) assert.notEqual(grupDe.get(p.a), grupDe.get(p.b));
});

test('eliminatòria directa amb 12 equips: els 4 primers caps de sèrie passen directament', () => {
  const format = generarFormats(12).find((f) => f.tipus === 'directa');
  const estat = crearTorneig({ noms: Array.from({ length: 12 }, (_, i) => `Equip ${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(5) });
  const c0 = calcular(estat);
  assert.equal(c0.partits.filter((p) => p.fase === 'vuitens').length, 4);
  assert.equal(c0.partits.filter((p) => p.fase === 'quarts' && p.a && p.b).length, 0);
  const { c } = jugarTot(estat);
  assert.equal(c.campio, 'e1');
  assert.equal(c.partits.length, 11);
});

test('lliga sense eliminatòria: guanya el primer', () => {
  const format = generarFormats(5).find((f) => f.id === 'g5-k0');
  const { c } = jugarTot(crearTorneig({ noms: ['a', 'b', 'c', 'd', 'e'], format, millorDe: UN, tercerLloc: false, aleatori: llavor(9) }));
  assert.equal(c.campio, 'e1');
});

test('si es corregeix un resultat de grups, el quadre es recalcula i els resultats que ja no valen s\'ignoren', () => {
  const format = generarFormats(8).find((f) => f.id === 'g4.4-k4');
  let { estat, c } = jugarTot(crearTorneig({ noms: Array.from({ length: 8 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(11) }));
  assert.equal(c.campio, 'e1');
  // Ara e1 perd tots els seus partits de grup: ja no es classifica.
  for (const p of c.partits.filter((x) => x.fase === 'grups' && (x.a === 'e1' || x.b === 'e1'))) {
    estat = desarResultat(estat, p, [p.a === 'e1' ? [0, 11] : [11, 0]]);
  }
  c = calcular(estat);
  assert.ok(!c.llavors.some((l) => l.id === 'e1'));
  assert.notEqual(c.campio, 'e1');
});

test('podi: amb final i 3r lloc, i amb lliga', async () => {
  const { podi } = await import('../js/domini/torneig.js');
  const format = generarFormats(8).find((f) => f.id === 'g4.4-k4');
  const { c } = jugarTot(crearTorneig({ noms: Array.from({ length: 8 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: true, aleatori: llavor(4) }));
  const p = podi(c);
  assert.equal(p.campio, 'e1');
  assert.ok(p.segon && p.tercer && new Set([p.campio, p.segon, p.tercer]).size === 3);
  const lliga = generarFormats(4).find((f) => f.id === 'g4-k0');
  const r = jugarTot(crearTorneig({ noms: ['a', 'b', 'c', 'd'], format: lliga, millorDe: UN, tercerLloc: false, aleatori: llavor(2) }));
  assert.deepEqual(podi(r.c), { campio: 'e1', segon: 'e2', tercer: 'e3' });
});

test('llegir les caselles d\'un enfrontament', async () => {
  const { llegirPartides } = await import('../js/domini/partides.js');
  assert.deepEqual(llegirPartides([['6', '5']], 1), { partides: [[6, 5]] });
  assert.match(llegirPartides([['', '']], 1).error, /Apunta/);
  assert.match(llegirPartides([['6', '']], 1).error, /Falten gols/);
  assert.match(llegirPartides([['6', '4']], 1).error, /sumar 11/);
  // Al millor de 3: a mitges es pot desar; una tercera partida sobrant, no; un forat, tampoc.
  assert.deepEqual(llegirPartides([['6', '5'], ['', ''], ['', '']], 3), { partides: [[6, 5]] });
  assert.deepEqual(llegirPartides([['6', '5'], ['3', '8'], ['7', '4']], 3).partides.length, 3);
  assert.match(llegirPartides([['6', '5'], ['7', '4'], ['0', '11']], 3).error, /no cal/);
  assert.equal(llegirPartides([['6', '5'], ['', ''], ['7', '4']], 3).fila, 1);
});

test('2 grups de 5 i quarts: 1r A – 4t B, 2n B – 3r A, 1r B – 4t A, 2n A – 3r B', () => {
  const format = generarFormats(10).find((f) => f.id === 'g5.5-k8');
  const estat = crearTorneig({ noms: Array.from({ length: 10 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(6) });
  const abans = calcular(estat);
  assert.deepEqual(abans.partits.filter((p) => p.fase === 'quarts').map((p) => [p.etiquetaA, p.etiquetaB]), [
    ['1r Grup A', '4t Grup B'],
    ['2n Grup B', '3r Grup A'],
    ['1r Grup B', '4t Grup A'],
    ['2n Grup A', '3r Grup B'],
  ]);
  const { c } = jugarTot(estat);
  const pos = (g, n) => c.classificacions[g][n - 1].id;
  assert.deepEqual(c.partits.filter((p) => p.fase === 'quarts').map((p) => [p.a, p.b]), [
    [pos(0, 1), pos(1, 4)],
    [pos(1, 2), pos(0, 3)],
    [pos(1, 1), pos(0, 4)],
    [pos(0, 2), pos(1, 3)],
  ]);
});

test('quadre en arbre: cada ronda és la meitat de l\'anterior i els guanyadors avancen', () => {
  const format = generarFormats(10).find((f) => f.id === 'g5.5-k8');
  const estat = crearTorneig({ noms: Array.from({ length: 10 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: true, aleatori: llavor(6) });
  const buit = quadreEliminatoria(calcular(estat));
  assert.deepEqual(buit.rondes.map((r) => [r.fase, r.partits.length]), [['quarts', 4], ['semis', 2], ['final', 1]]);
  assert.equal(buit.campio, null);
  const { c } = jugarTot(estat);
  const q = quadreEliminatoria(c);
  for (let r = 1; r < q.rondes.length; r++) {
    q.rondes[r].partits.forEach((p, i) => {
      assert.equal(p.a, q.rondes[r - 1].partits[2 * i].guanyador);
      assert.equal(p.b, q.rondes[r - 1].partits[2 * i + 1].guanyador);
    });
  }
  assert.equal(q.campio, q.rondes.at(-1).partits[0].guanyador);
  assert.ok(q.tercer.acabat);
});

test('quadre en arbre amb equips que passen directament', () => {
  const format = generarFormats(12).find((f) => f.tipus === 'directa');
  const estat = crearTorneig({ noms: Array.from({ length: 12 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(3) });
  const q = quadreEliminatoria(calcular(estat));
  assert.equal(q.rondes[0].partits.length, 8);
  assert.equal(q.rondes[0].partits.filter((p) => p.passaDirecte).length, 4);
});

test('"Jugar ara": el partit avançat passa a ser el que es juga', () => {
  const format = generarFormats(10).find((f) => f.id === 'g5.5-k8');
  const estat = crearTorneig({ noms: Array.from({ length: 10 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(2) });
  const abans = calcular(estat);
  const cinque = abans.cua[4];
  const despres = calcular(jugarAra(estat, cinque.id));
  assert.equal(despres.ara.id, cinque.id);
  assert.equal(despres.seguent.id, abans.cua[0].id);
  assert.equal(despres.cua.length, abans.cua.length);
  // Un cop jugat, el següent torna a ser el de l'ordre normal.
  const jugat = desarResultat(jugarAra(estat, cinque.id), despres.ara, [[6, 5]]);
  assert.equal(calcular(jugat).ara.id, abans.cua[0].id);
});

test('arrossegar partits: la cua queda en l\'ordre triat i l\'actual no canvia', () => {
  const format = generarFormats(10).find((f) => f.id === 'g5.5-k8');
  const estat = crearTorneig({ noms: Array.from({ length: 10 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(2) });
  const abans = calcular(estat);
  const [ara, x1, x2, x3, ...resta] = abans.cua.map((p) => p.id);
  const despres = calcular(ordenarCua(estat, [ara, x3, x1, x2, ...resta]));
  assert.equal(despres.ara.id, ara);
  assert.deepEqual(despres.cua.slice(0, 4).map((p) => p.id), [ara, x3, x1, x2]);
  assert.equal(despres.seguent.id, x3);
  assert.equal(despres.cua.length, abans.cua.length);
  // Un cop jugat l'actual, es juga el que s'ha posat primer.
  const jugat = desarResultat(ordenarCua(estat, [ara, x3, x1, x2, ...resta]), despres.ara, [[6, 5]]);
  assert.equal(calcular(jugat).ara.id, x3);
});

test('zona de classificació: 3 grups de 4 amb 8 a quarts marca els 2 primers i els 2 millors tercers', () => {
  const format = generarFormats(12).find((f) => f.tipus === 'grups' && f.grups.length === 3 && f.classificats === 8);
  assert.ok(format, 'hi ha el format 3 grups -> quarts');
  assert.equal(format.perGrup, 2);
  assert.equal(format.millors, 2);
  const estat = crearTorneig({ noms: Array.from({ length: 12 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(4) });
  const c = calcular(estat);
  const zona = zonaClassificacio(estat, c);
  assert.equal(zona.size, 8);
  const tercers = c.classificacions.map((files) => files[2].id).filter((id) => zona.has(id));
  assert.equal(tercers.length, 2);
  for (const files of c.classificacions) assert.ok(zona.has(files[0].id) && zona.has(files[1].id) && !zona.has(files[3].id));
});

test('quarts amb millors tercers: creuaments fixos i regla fixa per als tercers', () => {
  const format = generarFormats(12).find((f) => f.tipus === 'grups' && f.grups.length === 3 && f.classificats === 8);
  const estat = crearTorneig({ noms: Array.from({ length: 12 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(4) });
  const quarts = calcular(estat).partits.filter((p) => p.fase === 'quarts');
  assert.deepEqual(quarts.map((p) => `${p.etiquetaA} – ${p.etiquetaB}`), [
    '1r Grup A – 2n Grup C',
    '2n Grup A – 2n Grup B',
    '1r Grup B – 3r Grup A/C',
    '1r Grup C – 3r Grup A/B',
  ]);
  // Acabats els grups, cada plaça té l'equip que diu l'etiqueta i cap tercer no es troba amb el primer del seu grup.
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let e = crearTorneig({ noms: Array.from({ length: 12 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: false, aleatori: llavor(seed) });
    let n = 0;
    for (let c = calcular(e); c.ara && c.ara.fase === 'grups'; c = calcular(e)) e = desarResultat(e, c.ara, [n++ % 3 ? [6, 5] : [5, 6]]);
    const c = calcular(e);
    for (const p of c.partits.filter((x) => x.fase === 'quarts')) {
      const grups = [];
      for (const [id, et] of [[p.a, p.etiquetaA], [p.b, p.etiquetaB]]) {
        const m = /^(\d)\D+ Grup ([ABC])$/.exec(et);
        assert.ok(m, et);
        assert.equal(c.classificacions['ABC'.indexOf(m[2])][Number(m[1]) - 1].id, id);
        grups.push(m[2]);
      }
      assert.notEqual(grups[0], grups[1]);
    }
  }
});

test('progrés per fases i línia de temps amb pauses', () => {
  const format = generarFormats(12).find((f) => f.tipus === 'grups' && f.grups.length === 3 && f.classificats === 8);
  let e = crearTorneig({ noms: Array.from({ length: 12 }, (_, i) => `E${i + 1}`), format, millorDe: UN, tercerLloc: true, aleatori: llavor(4) });
  let pr = progresFases(calcular(e));
  assert.deepEqual(pr.fases.map((f) => f.fase), ['grups', 'quarts', 'semis', 'final']);
  assert.equal(pr.fases[0].total, 18);
  assert.equal(pr.fases[3].total, 2); // final i 3r lloc
  assert.equal(pr.ara, 0);
  // Tres partits: el tercer, 30 minuts després del segon (pausa d'uns 30 - durada prevista).
  const hores = [0, 10, 40].map((m) => Date.UTC(2026, 0, 1, 20, m));
  hores.forEach((h) => (e = desarResultat(e, calcular(e).ara, [[6, 5]], h)));
  const lt = liniaTemps(calcular(e), e.config);
  assert.equal(lt.length, 3);
  assert.equal(lt[0].partit.hora, hores[2]);
  assert.ok(lt[0].pausa >= 15, `pausa ${lt[0].pausa}`);
  assert.equal(lt[2].pausa, 0);
  pr = progresFases(calcular(e));
  assert.equal(pr.fases[0].jugats, 3);
});

test('estadístiques de diversos torneigs per nom d\'equip', () => {
  const format = generarFormats(4).find((f) => f.tipus === 'directa');
  const noms = ['Alfa', 'Beta', 'Gamma', 'Delta'];
  const t1 = jugarTot(crearTorneig({ noms, format, millorDe: UN, tercerLloc: false, aleatori: llavor(1), ara: 1000 })).estat;
  const t2 = jugarTot(crearTorneig({ noms: noms.map((n) => ` ${n.toUpperCase()} `), format, millorDe: UN, tercerLloc: false, aleatori: llavor(5), ara: 2000 })).estat;
  const est = estadistiques([t1, t2, t1]);
  assert.equal(est.length, 4);
  assert.ok(est.every((e) => e.torneigs === 2 && e.palmares.length === 2));
  assert.equal(est.reduce((s, e) => s + e.titols, 0), 2);
  assert.equal(est.reduce((s, e) => s + e.jugats, 0), 2 * 3 * 2);
  assert.ok(est[0].titols >= est[1].titols);
  const campio = est.find((e) => e.titols > 0);
  assert.ok(campio.palmares.some((p) => p.resultat === 'Campió'));
});

test("fitxa d'un equip: estadístiques de tot el torneig i estat", () => {
  const format = generarFormats(6).find((f) => f.id === 'g6-k2'); // lliga de 6 i final
  let e = crearTorneig({ noms: ['A', 'B', 'C', 'D', 'E', 'F'], format, millorDe: { ...UN, final: 3 }, tercerLloc: false, aleatori: llavor(2) });
  // Juga tota la lliga: guanya sempre l'equip de la casella A, 6-5.
  for (let i = 0; i < 100 && !calcular(e).grupsAcabats; i++) e = desarResultat(e, calcular(e).ara, [[6, 5]], Date.UTC(2026, 0, 1, 20, i));
  let c = calcular(e);
  const id = c.classificacions[0][0].id;
  let f = fitxaEquip(c, id);
  assert.equal(f.jugats, 5);
  assert.equal(f.guanyats + f.perduts, 5);
  assert.equal(f.golsFavor + f.golsContra, 55);
  assert.equal(f.golsFavor, f.guanyats * 6 + f.perduts * 5);
  assert.equal(f.grup.posicio, 1);
  assert.equal(f.estat, 'en-joc');
  assert.ok(f.proper && (f.proper.a === id || f.proper.b === id));
  // L'últim de la lliga queda eliminat.
  const ultim = c.classificacions[0].at(-1).id;
  assert.equal(fitxaEquip(c, ultim).estat, 'eliminat');
  // Final al millor de 3.
  const fin = c.ara;
  e = desarResultat(e, fin, [[6, 5], [5, 6], [6, 5]], Date.UTC(2026, 0, 1, 23, 0));
  c = calcular(e);
  f = fitxaEquip(c, fin.a);
  assert.equal(f.estat, 'campio');
  assert.equal(f.partidesGuanyades, f.guanyats + 1); // a la final, 2 partides guanyades i 1 de perduda
  assert.equal(fitxaEquip(c, fin.b).estat, 'eliminat');
  assert.equal(f.partits.at(-1).fase, 'final');
});

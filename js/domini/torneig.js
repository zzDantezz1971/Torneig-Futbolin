// Estat del torneig. Només es guarda el mínim (equips, format, sorteig i resultats);
// tota la resta (calendari, classificacions, quadre, campió) es calcula a partir d'aquí.
// Així, si es corregeix un resultat, tot el que en depèn s'actualitza sol.

import { barrejar } from './util.js';
import { CONFIG_PER_DEFECTE, millorDeFase, minutsEnfrontament } from './temps.js';
import { faseSegonsEquips, midesGrups, potenciaDe2 } from './formats.js';
import { rondesLliga, ordenarPerUnaTaula } from './calendari.js';
import { resumEnfrontament } from './partides.js';
import { classificar, classificats } from './classificacio.js';
import { primeraRonda, creuamentsFixos, repartirMillors, rivalsDelsMillors } from './eliminatoria.js';

export const VERSIO = 2;
export const LLETRES_GRUP = 'ABCDEFGH';
const ORDINALS = ['', '1r', '2n', '3r', '4t', '5è', '6è', '7è', '8è'];

/** Crea un torneig nou. El sorteig dels equips es fa aquí. */
export function crearTorneig({ nom = '', noms, format, millorDe, tercerLloc, config = CONFIG_PER_DEFECTE, aleatori = Math.random, ara = Date.now() }) {
  const equips = noms.map((nom, i) => ({ id: `e${i + 1}`, nom }));
  const sorteig = barrejar(equips.map((e) => e.id), aleatori);
  const estat = {
    versio: VERSIO,
    creat: ara,
    nom: String(nom).trim().slice(0, 60),
    inici: null,
    config: { ...config },
    format,
    millorDe: { ...millorDe },
    tercerLloc: !!tercerLloc,
    equips,
    grups: [],
    sorteig,
    resultats: {},
  };
  if (format.tipus === 'grups') {
    // Repartiment en grups després del sorteig.
    let i = 0;
    estat.grups = midesGrups(equips.length, format.grups.length).map((mida) => sorteig.slice(i, (i += mida)));
  }
  return estat;
}

/** Desa (o esborra, si `partides` és buit) el resultat d'un enfrontament. Retorna un estat nou. */
export function desarResultat(estat, partit, partides, ara = Date.now()) {
  const resultats = { ...estat.resultats };
  if (!partides.length) delete resultats[partit.id];
  else resultats[partit.id] = { a: partit.a, b: partit.b, partides, hora: ara };
  return { ...estat, inici: estat.inici ?? ara, resultats };
}

/**
 * Calcula tot el que es veu a la pantalla.
 * Partit: { id, fase, grup, ronda, a, b, millorDe, partides, guanyador, perdedor, acabat, passaDirecte }
 */
export function calcular(estat) {
  const nom = new Map(estat.equips.map((e) => [e.id, e.nom]));
  const partits = [];
  const perId = new Map();
  const afegir = (p) => {
    const r = estat.resultats[p.id];
    // Un resultat només val si encara és entre els mateixos equips (si un resultat anterior canvia, s'invalida).
    const valid = r && p.a && p.b && r.a === p.a && r.b === p.b;
    const resum = resumEnfrontament(valid ? r.partides : [], p.millorDe);
    Object.assign(p, {
      resum,
      partides: resum.partides,
      guanyador: resum.guanyador ? (resum.guanyador === 'a' ? p.a : p.b) : null,
      perdedor: resum.guanyador ? (resum.guanyador === 'a' ? p.b : p.a) : null,
      hora: valid ? r.hora : null,
    });
    if (p.passaDirecte) {
      p.guanyador = p.a ?? p.b;
    }
    p.acabat = !!p.guanyador;
    partits.push(p);
    perId.set(p.id, p);
    return p;
  };

  // Fase de grups.
  const classificacions = [];
  let grupsAcabats = true;
  if (estat.format.tipus === 'grups') {
    const md = millorDeFase('grups', estat.millorDe);
    const delsGrups = [];
    estat.grups.forEach((ids, g) => {
      const rondes = rondesLliga(ids);
      rondes.forEach((ronda, r) =>
        ronda.forEach(([a, b], i) => {
          delsGrups.push({ id: `G${g}-${r}-${i}`, fase: 'grups', grup: g, ronda: r, a, b, millorDe: md, progres: rondes.length > 1 ? r / (rondes.length - 1) : 0 });
        }),
      );
    });
    ordenarPerUnaTaula(delsGrups).forEach(afegir);
    estat.grups.forEach((ids, g) => {
      const acabats = partits.filter((p) => p.grup === g && p.acabat).map((p) => ({ ...p.resum, a: p.a, b: p.b }));
      classificacions.push(classificar(ids, acabats));
    });
    grupsAcabats = partits.every((p) => p.acabat);
  }

  // Eliminatòria.
  let campio = null;
  let midaQuadre = 0;
  let llavors = null;
  if (estat.format.tipus === 'grups' && estat.format.classificats > 0) {
    midaQuadre = estat.format.classificats;
    if (grupsAcabats) {
      llavors = classificats(classificacions, estat.format.perGrup, estat.format.millors).map((c) => ({
        id: c.id,
        grup: estat.grups.length > 1 ? c.grup : undefined,
      }));
    }
  } else if (estat.format.tipus === 'directa') {
    midaQuadre = potenciaDe2(estat.equips.length);
    llavors = estat.sorteig.map((id) => ({ id }));
  }

  const semis = [];
  if (midaQuadre >= 2) {
    let ronda = [];
    // Amb diversos grups, creuaments fixos (1r A – 2n B..., i els millors tercers amb una regla fixa).
    // Amb lliga única o eliminatòria directa, per caps de sèrie.
    const nGrups = estat.grups?.length ?? 0;
    const fixos = estat.format.tipus === 'grups' && nGrups > 1 ? creuamentsFixos(nGrups, estat.format.perGrup, estat.format.millors) : null;
    let parelles;
    let etiquetes = null;
    if (fixos) {
      const lloc = (posicio, grups) => `${ORDINALS[posicio] ?? posicio + 'è'} Grup ${grups}`;
      const millorsReals =
        grupsAcabats && estat.format.millors
          ? repartirMillors(fixos, classificats(classificacions, estat.format.perGrup, estat.format.millors).slice(estat.format.perGrup * nGrups))
          : [];
      const rivals = rivalsDelsMillors(fixos);
      const equip = (pl) => {
        if (!grupsAcabats || !pl) return null;
        if (pl.millor !== undefined) return millorsReals[pl.millor]?.id ?? null;
        return classificacions[pl.grup][pl.posicio - 1]?.id ?? null;
      };
      const etiqueta = (pl) => {
        if (!pl) return null;
        if (pl.millor === undefined) return lloc(pl.posicio, LLETRES_GRUP[pl.grup]);
        const real = millorsReals[pl.millor];
        if (real) return lloc(pl.posicio, LLETRES_GRUP[real.grup]);
        const possibles = [...LLETRES_GRUP.slice(0, nGrups)].filter((_, g) => g !== rivals[pl.millor]);
        return lloc(pl.posicio, possibles.join('/'));
      };
      parelles = fixos.map((parella) => parella.map(equip));
      etiquetes = fixos.map((parella) => parella.map(etiqueta));
    } else {
      parelles = llavors ? primeraRonda(llavors, midaQuadre) : Array.from({ length: midaQuadre / 2 }, () => [null, null]);
      if (estat.format.tipus === 'grups') etiquetes = etiquetesPerCapsDeSerie(estat, classificacions, grupsAcabats, parelles, midaQuadre);
    }
    let r = 0;
    for (let mida = midaQuadre; mida >= 2; mida /= 2, r++) {
      const fase = faseSegonsEquips(mida);
      const md = millorDeFase(fase, estat.millorDe);
      const nova = [];
      for (let i = 0; i < mida / 2; i++) {
        let a;
        let b;
        let passaDirecte = false;
        if (r === 0) {
          [a, b] = parelles[i];
          passaDirecte = !!llavors && (a === null) !== (b === null);
        } else {
          a = ronda[2 * i].guanyador;
          b = ronda[2 * i + 1].guanyador;
        }
        const p = afegir({ id: `E${r}-${i}`, fase, ronda: r, a, b, millorDe: md, passaDirecte });
        if (r === 0 && etiquetes) [p.etiquetaA, p.etiquetaB] = etiquetes[i];
        nova.push(p);
      }
      if (fase === 'semis') semis.push(...nova);
      if (fase === 'final' && estat.tercerLloc && semis.length === 2) {
        // El 3r lloc es juga abans de la final.
        const final = partits.pop();
        perId.delete(final.id);
        afegir({ id: 'T', fase: 'tercer', ronda: r, a: semis[0].perdedor, b: semis[1].perdedor, millorDe: millorDeFase('tercer', estat.millorDe) });
        partits.push(final);
        perId.set(final.id, final);
      }
      ronda = nova;
    }
    campio = ronda[0]?.guanyador ?? null;
  } else if (estat.format.tipus === 'grups' && grupsAcabats) {
    campio = classificacions[0][0]?.id ?? null;
  }

  // Partits que es poden jugar ara, en ordre. Els que el màster ha avançat ("Jugar ara") van primer.
  const prioritat = new Map((estat.prioritat ?? []).map((id, i) => [id, i]));
  const rang = (p) => (p.a && p.b && prioritat.has(p.id) ? prioritat.get(p.id) : Infinity);
  const perJugar = partits
    .filter((p) => !p.acabat && !p.passaDirecte)
    .map((p, i) => [p, i])
    .sort(([x, i], [y, j]) => (rang(x) === rang(y) ? i - j : rang(x) < rang(y) ? -1 : 1))
    .map(([p]) => p);
  const jugables = perJugar.filter((p) => p.a && p.b);
  const durades = tempsRestant(estat, partits);

  return {
    nom: (id) => (id ? nom.get(id) ?? '?' : null),
    partits: partits.filter((p) => !p.passaDirecte),
    perId,
    classificacions,
    grupsAcabats,
    llavors,
    campio,
    ara: jugables[0] ?? null,
    seguent: perJugar.find((p) => p !== jugables[0]) ?? null,
    pendents: perJugar.length,
    cua: perJugar,
    ...durades,
  };
}

/** El màster avança un partit perquè es jugui ara (els que ja havia avançat queden darrere). */
export function jugarAra(estat, id) {
  return { ...estat, prioritat: [id, ...(estat.prioritat ?? []).filter((x) => x !== id && !estat.resultats[x])] };
}

/** Etiquetes de la primera ronda d'una lliga única amb eliminatòria («1r classificat – 4t classificat»). */
function etiquetesPerCapsDeSerie(estat, classificacions, grupsAcabats, parelles, mida) {
  const ord = (n) => ORDINALS[n] ?? `${n}è`;
  const caps = Array.from({ length: estat.format.classificats }, (_, i) => ({ id: i + 1 }));
  return primeraRonda(caps, mida).map((parella) => parella.map((n) => (n ? `${ord(n)} classificat` : null)));
}

/**
 * Progrés del torneig per fases, per a la barra de dalt: [{ fase, total, jugats }] en ordre de joc.
 * El 3r i 4t lloc compta dins la final. `ara` és la posició de la fase que s'està jugant (-1 si s'ha acabat).
 */
export function progresFases(calcul) {
  const fases = [];
  for (const p of calcul.partits) {
    const fase = p.fase === 'tercer' ? 'final' : p.fase;
    let f = fases.find((x) => x.fase === fase);
    if (!f) fases.push((f = { fase, total: 0, jugats: 0 }));
    f.total++;
    if (p.acabat) f.jugats++;
  }
  return { fases, ara: fases.findIndex((f) => f.jugats < f.total) };
}

/**
 * Partits jugats per a la línia de temps, del més recent al més antic. Cada un porta `pausa`: els minuts
 * que van passar abans de començar-lo (des del final de l'anterior), comptant la durada prevista del partit.
 */
export function liniaTemps(calcul, config) {
  const jugats = calcul.partits.filter((p) => p.acabat && p.hora).sort((x, y) => x.hora - y.hora);
  return jugats
    .map((p, i) => {
      const anterior = jugats[i - 1];
      const pausa = anterior ? Math.round((p.hora - anterior.hora) / 60000 - minutsEnfrontament(p.millorDe, config)) : 0;
      return { partit: p, pausa: Math.max(0, pausa) };
    })
    .reverse();
}

/** El màster reordena la cua arrossegant partits: ids en l'ordre nou (els ja jugats no compten). */
export function ordenarCua(estat, ids) {
  return { ...estat, prioritat: [...new Set(ids)].filter((x) => !estat.resultats[x]) };
}

/**
 * Equips que ara mateix passarien a l'eliminatòria: els primers de cada grup i, si n'hi ha, els millors
 * de la posició següent («millors tercers»). Mentre es juga la fase de grups és provisional.
 */
export function zonaClassificacio(estat, calcul) {
  if (calcul.grupsAcabats) return idsClassificats(calcul);
  const { perGrup = 0, millors = 0 } = estat.format;
  return new Set(classificats(calcul.classificacions ?? [], perGrup, millors).map((x) => x.id));
}

/** Classificats de cada grup que passen a l'eliminatòria (per marcar-los a la taula). */
export function idsClassificats(calcul) {
  return new Set((calcul.llavors ?? []).map((l) => l.id));
}

/**
 * Temps que falta. Si ja s'han jugat uns quants partits, s'ajusta al ritme real.
 * Retorna { minutsRestants, ritme }.
 */
function tempsRestant(estat, partits) {
  const cfg = estat.config;
  const reals = partits.filter((p) => !p.passaDirecte);
  const acabats = reals.filter((p) => p.acabat && p.hora);
  const restants = reals.filter((p) => !p.acabat);
  let ritme = 1;
  if (estat.inici && acabats.length >= 3) {
    const previst = acabats.reduce((s, p) => s + minutsEnfrontament(p.millorDe, cfg), 0);
    const ultim = Math.max(...acabats.map((p) => p.hora));
    const real = (ultim - estat.inici) / 60000 + minutsEnfrontament(acabats[0].millorDe, cfg);
    ritme = Math.min(1.8, Math.max(0.6, real / previst));
  }
  const minutsRestants = restants.reduce((s, p) => s + minutsEnfrontament(p.millorDe, cfg), 0) * ritme;
  return { minutsRestants, ritme };
}

/** Historial d'un equip: enfrontaments acabats. */
export function historial(calcul, id) {
  return calcul.partits.filter((p) => p.acabat && (p.a === id || p.b === id));
}

/** Partits que ha jugat el campió, en ordre (per compartir el resultat). */
export function camiDelCampio(calcul) {
  if (!calcul.campio) return [];
  return calcul.partits.filter((p) => p.acabat && p.fase !== 'grups' && (p.a === calcul.campio || p.b === calcul.campio));
}

/** Podi: { campio, segon, tercer } (ids o null). Amb lliga sense final, són els tres primers. */
export function podi(calcul) {
  const final = calcul.partits.find((p) => p.fase === 'final');
  const tercer = calcul.partits.find((p) => p.fase === 'tercer');
  if (final) return { campio: calcul.campio, segon: final.perdedor ?? null, tercer: tercer?.guanyador ?? null };
  const files = calcul.classificacions[0] ?? [];
  return { campio: calcul.campio, segon: calcul.campio ? files[1]?.id ?? null : null, tercer: calcul.campio ? files[2]?.id ?? null : null };
}

/**
 * Quadre de l'eliminatòria en forma d'arbre: { rondes: [{ fase, partits }], tercer, campio }.
 * Cada ronda té la meitat de partits que l'anterior; el partit i d'una ronda surt dels partits 2i i 2i+1 de l'anterior.
 * Inclou els partits en què un equip passa directament (passaDirecte).
 */
export function quadreEliminatoria(calcul) {
  const rondes = [];
  for (let r = 0; calcul.perId.has(`E${r}-0`); r++) {
    const partits = [];
    for (let i = 0; calcul.perId.has(`E${r}-${i}`); i++) partits.push(calcul.perId.get(`E${r}-${i}`));
    rondes.push({ fase: partits[0].fase, partits });
  }
  return { rondes, tercer: calcul.perId.get('T') ?? null, campio: calcul.campio };
}

/**
 * Fitxa d'un equip: partits jugats (en ordre), estadístiques de tot el torneig i com està ara.
 * estat: 'campio' | 'eliminat' | 'en-joc' | 'acabat'; proper: el pròxim partit que té a la cua (o null).
 */
export function fitxaEquip(calcul, id) {
  const partits = historial(calcul, id).sort((x, y) => (x.hora ?? 0) - (y.hora ?? 0));
  const f = { partits, jugats: partits.length, guanyats: 0, perduts: 0, partidesGuanyades: 0, partidesPerdudes: 0, golsFavor: 0, golsContra: 0 };
  for (const p of partits) {
    const esA = p.a === id;
    if (p.guanyador === id) f.guanyats++;
    else f.perduts++;
    for (const [ga, gb] of p.partides) {
      const [meus, seus] = esA ? [ga, gb] : [gb, ga];
      f.golsFavor += meus;
      f.golsContra += seus;
      if (meus > seus) f.partidesGuanyades++;
      else f.partidesPerdudes++;
    }
  }
  f.proper = calcul.cua.find((p) => p.a === id || p.b === id) ?? null;
  const perdutEliminatoria = partits.some((p) => p.fase !== 'grups' && p.fase !== 'tercer' && p.guanyador !== id);
  if (calcul.campio === id) f.estat = 'campio';
  else if (perdutEliminatoria || (calcul.grupsAcabats && !f.proper && !calcul.campio && !partits.some((p) => p.fase !== 'grups'))) f.estat = 'eliminat';
  else if (calcul.campio || (!f.proper && calcul.pendents === 0)) f.estat = 'acabat';
  else f.estat = 'en-joc';
  f.grup = null;
  (calcul.classificacions ?? []).forEach((files, g) => {
    const fila = files.find((x) => x.id === id);
    if (fila) f.grup = { grup: g, posicio: fila.posicio, punts: fila.punts };
  });
  return f;
}

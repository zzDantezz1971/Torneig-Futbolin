// Formats possibles de torneig segons el nombre d'equips.

import { durada, estatTemps } from './temps.js';

export const NOM_FASE = {
  grups: 'Grups',
  vuitens: 'Vuitens de final',
  quarts: 'Quarts de final',
  semis: 'Semifinals',
  final: 'Final',
  tercer: '3r i 4t lloc',
};

/** Fase eliminatòria segons quants equips hi juguen. */
export function faseSegonsEquips(equips) {
  return { 2: 'final', 4: 'semis', 8: 'quarts', 16: 'vuitens' }[equips] ?? `ronda${equips}`;
}

export function potenciaDe2(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** Mides dels grups, el més repartides possible (els grans primer). */
export function midesGrups(equips, grups) {
  const base = Math.floor(equips / grups);
  const sobrants = equips % grups;
  return Array.from({ length: grups }, (_, i) => base + (i < sobrants ? 1 : 0));
}

export function partitsLliga(equips) {
  return (equips * (equips - 1)) / 2;
}

/** Quants enfrontaments hi ha a cada fase. */
export function partitsPerFase(format, tercerLloc) {
  const fases = {};
  if (format.tipus === 'grups') {
    fases.grups = format.grups.reduce((s, k) => s + partitsLliga(k), 0);
    for (let mida = format.classificats; mida >= 2; mida /= 2) {
      fases[faseSegonsEquips(mida)] = mida / 2;
    }
  } else {
    const p = potenciaDe2(format.equips);
    // A la primera ronda, qui no té rival passa directament.
    fases[faseSegonsEquips(p)] = format.equips - p / 2;
    for (let mida = p / 2; mida >= 2; mida /= 2) {
      fases[faseSegonsEquips(mida)] = mida / 2;
    }
  }
  if (tercerLloc && teTercerLloc(format)) fases.tercer = 1;
  return fases;
}

/** Hi ha semifinals (i, per tant, pot haver-hi partit pel 3r lloc)? */
export function teTercerLloc(format) {
  if (format.tipus === 'grups') return format.classificats >= 4;
  return format.equips >= 4;
}

/** Fases on té sentit triar entre 1 partida o al millor de 3. */
export function fasesDelFormat(format) {
  return Object.keys(partitsPerFase(format, false));
}

/** Texts per a la llista d'opcions. */
export function descriure(format) {
  if (format.tipus === 'directa') {
    return { titol: 'Eliminatòria directa', detall: 'Qui perd, queda eliminat.' };
  }
  const g = format.grups;
  const fasesKO = [];
  for (let mida = format.classificats; mida >= 2; mida /= 2) fasesKO.push(NOM_FASE[faseSegonsEquips(mida)].toLowerCase());
  const ko = fasesKO.length ? ` → ${capitalitzar(fasesKO.join(', ').replace(/, ([^,]*)$/, ' i $1'))}` : '';

  let grups;
  if (g.length === 1) grups = `Lliga de ${g[0]}`;
  else if (g.every((k) => k === g[0])) grups = `${g.length} grups de ${g[0]}`;
  else grups = `${g.length} grups (${g.join(', ')})`;

  let detall;
  if (format.classificats === 0) detall = 'Tots contra tots. Guanya el primer de la classificació.';
  else if (g.length === 1) detall = `Tots contra tots. Passen els ${format.classificats} primers.`;
  else {
    const ordinals = ['', 'primer', '2 primers', '3 primers', '4 primers', '5 primers'];
    detall = format.perGrup === 1 ? 'Passa el primer de cada grup' : `Passen els ${ordinals[format.perGrup]} de cada grup`;
    if (format.millors > 0) {
      const posicio = ['', 'primers', 'segons', 'tercers', 'quarts', 'cinquens'][format.perGrup + 1];
      detall += format.millors === 1 ? ` i el millor dels ${posicio}` : ` i els ${format.millors} millors ${posicio}`;
    }
    detall += '.';
  }
  return { titol: grups + ko, detall };
}

function capitalitzar(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Partits que juga segur cada equip (el que menys). */
export function minimPartitsPerEquip(format) {
  if (format.tipus === 'directa') return 1;
  return Math.min(...format.grups) - 1;
}

/** Totes les maneres raonables de muntar el torneig amb `equips` equips. */
export function generarFormats(equips) {
  const formats = [];
  if (equips < 3) return formats;

  // Lliga única, amb o sense eliminatòria després.
  formats.push({ tipus: 'grups', grups: [equips], classificats: 0, perGrup: 0, millors: 0 });
  for (const k of [2, 4, 8]) {
    if (k < equips) formats.push({ tipus: 'grups', grups: [equips], classificats: k, perGrup: k, millors: 0 });
  }

  // Diversos grups (de 3 equips com a mínim) i eliminatòria.
  for (let g = 2; g <= 8 && equips / g >= 3; g++) {
    const mides = midesGrups(equips, g);
    const minim = Math.min(...mides);
    for (const k of [2, 4, 8, 16]) {
      if (k >= equips) continue;
      const perGrup = Math.floor(k / g);
      const millors = k - perGrup * g;
      if (perGrup < 1) continue; // ha de passar com a mínim el primer de cada grup
      if (perGrup >= minim) continue; // a cada grup n'ha de quedar algun d'eliminat
      formats.push({ tipus: 'grups', grups: mides, classificats: k, perGrup, millors });
    }
  }

  formats.push({ tipus: 'directa', equips });
  return formats.map((f) => ({ ...f, id: idFormat(f) }));
}

export function idFormat(f) {
  return f.tipus === 'directa' ? `directa-${f.equips}` : `g${f.grups.join('.')}-k${f.classificats}`;
}

/** Formats amb la seva durada i si hi caben, ordenats de més llarg a més curt (els que no hi caben, al final). */
export function opcions(equips, millorDe, tercerLloc, config) {
  return generarFormats(equips)
    .map((format) => {
      const partits = partitsPerFase(format, tercerLloc);
      const temps = durada(partits, millorDe, config);
      const total = Object.values(partits).reduce((s, n) => s + n, 0);
      return {
        format,
        partits,
        total,
        temps,
        estat: estatTemps(temps, config.tempsDisponible),
        minimPerEquip: minimPartitsPerEquip(format),
        ...descriure(format),
      };
    })
    .sort((a, b) => (a.estat === 'no') - (b.estat === 'no') || b.temps.esperat - a.temps.esperat || b.temps.pitjor - a.temps.pitjor);
}

// Quadre d'eliminatòria.

/**
 * Ordre dels caps de sèrie al quadre perquè els millors es trobin com més tard millor.
 * 4 → [1, 4, 2, 3]; 8 → [1, 8, 4, 5, 2, 7, 3, 6].
 */
export function ordreCapsDeSerie(mida) {
  let ordre = [1];
  while (ordre.length < mida) {
    const suma = ordre.length * 2 + 1;
    ordre = ordre.flatMap((s) => [s, suma - s]);
  }
  return ordre;
}

/**
 * Parelles de la primera ronda.
 * llavors: llista ordenada de { id, grup? } (cap de sèrie 1 primer). Si n'hi ha menys que `mida`,
 * els millors caps de sèrie passen directament (rival null).
 * Si es pot, s'evita que dos equips del mateix grup es trobin a la primera ronda.
 */
export function primeraRonda(llavors, mida) {
  const ordre = ordreCapsDeSerie(mida);
  const parelles = [];
  for (let i = 0; i < mida; i += 2) {
    parelles.push([llavors[ordre[i] - 1] ?? null, llavors[ordre[i + 1] - 1] ?? null]);
  }
  evitarMateixGrup(parelles);
  return parelles.map(([a, b]) => [a?.id ?? null, b?.id ?? null]);
}

function mateixGrup([a, b]) {
  return a && b && a.grup !== undefined && a.grup === b.grup;
}

function evitarMateixGrup(parelles) {
  for (let i = 0; i < parelles.length; i++) {
    if (!mateixGrup(parelles[i])) continue;
    for (let j = 0; j < parelles.length; j++) {
      if (j === i || !parelles[j][1]) continue;
      const pi = [parelles[i][0], parelles[j][1]];
      const pj = [parelles[j][0], parelles[i][1]];
      if (!mateixGrup(pi) && !mateixGrup(pj)) {
        parelles[i] = pi;
        parelles[j] = pj;
        break;
      }
    }
  }
}

/**
 * Creuaments clàssics quan de cada grup passen els mateixos equips i cap "millor tercer":
 * - 2 grups, semis:  1r A – 2n B | 1r B – 2n A
 * - 2 grups, quarts: 1r A – 4t B, 2n B – 3r A | 1r B – 4t A, 2n A – 3r B
 * - 4 grups, quarts: 1r A – 2n B, 1r C – 2n D | 1r B – 2n A, 1r D – 2n C
 * Els dos primers de grup només es poden trobar a la final.
 * Retorna parelles [[grup, posicio], [grup, posicio]] (grup des de 0, posició des de 1), o null si no s'aplica.
 */
export function creuamentsClassics(grups, perGrup) {
  if (grups === 2 && perGrup === 2) return [[[0, 1], [1, 2]], [[1, 1], [0, 2]]];
  if (grups === 2 && perGrup === 4) {
    return [
      [[0, 1], [1, 4]],
      [[1, 2], [0, 3]],
      [[1, 1], [0, 4]],
      [[0, 2], [1, 3]],
    ];
  }
  if (grups === 4 && perGrup === 2) {
    return [
      [[0, 1], [1, 2]],
      [[2, 1], [3, 2]],
      [[1, 1], [0, 2]],
      [[3, 1], [2, 2]],
    ];
  }
  return null;
}

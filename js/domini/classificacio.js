// Classificació d'un grup i comparació entre grups.

/**
 * enfrontaments: [{ a, b, guanyador: 'a' | 'b', guanyadesA, guanyadesB, golsA, golsB }] (només els acabats).
 * Guanyar un enfrontament dona 1 punt (no hi ha empats).
 * Desempat: 1) enfrontament directe entre els empatats, 2) diferència de partides,
 * 3) diferència de gols, 4) gols a favor, 5) ordre del sorteig.
 */
export function classificar(equips, enfrontaments) {
  const files = new Map(equips.map((id, ordre) => [id, filaBuida(id, ordre)]));
  for (const e of enfrontaments) sumar(files, e);

  const llista = [...files.values()];
  llista.sort((x, y) => y.punts - x.punts);

  // Desempat per enfrontament directe dins de cada bloc empatat a punts.
  const resultat = [];
  for (let i = 0; i < llista.length; ) {
    let j = i;
    while (j < llista.length && llista[j].punts === llista[i].punts) j++;
    const bloc = llista.slice(i, j);
    if (bloc.length > 1) {
      const ids = new Set(bloc.map((f) => f.id));
      const directes = new Map(bloc.map((f) => [f.id, filaBuida(f.id, f.ordre)]));
      for (const e of enfrontaments) if (ids.has(e.a) && ids.has(e.b)) sumar(directes, e);
      bloc.sort((x, y) => directes.get(y.id).punts - directes.get(x.id).punts || compararGeneral(x, y));
    }
    resultat.push(...bloc);
    i = j;
  }
  resultat.forEach((f, i) => (f.posicio = i + 1));
  return resultat;
}

function filaBuida(id, ordre) {
  return { id, ordre, jugats: 0, guanyats: 0, perduts: 0, punts: 0, partidesFavor: 0, partidesContra: 0, golsFavor: 0, golsContra: 0 };
}

function sumar(files, e) {
  const a = files.get(e.a);
  const b = files.get(e.b);
  if (!a || !b || !e.guanyador) return;
  a.jugats++;
  b.jugats++;
  const [g, p] = e.guanyador === 'a' ? [a, b] : [b, a];
  g.guanyats++;
  g.punts++;
  p.perduts++;
  a.partidesFavor += e.guanyadesA;
  a.partidesContra += e.guanyadesB;
  b.partidesFavor += e.guanyadesB;
  b.partidesContra += e.guanyadesA;
  a.golsFavor += e.golsA;
  a.golsContra += e.golsB;
  b.golsFavor += e.golsB;
  b.golsContra += e.golsA;
}

function compararGeneral(x, y) {
  return (
    y.partidesFavor - y.partidesContra - (x.partidesFavor - x.partidesContra) ||
    y.golsFavor - y.golsContra - (x.golsFavor - x.golsContra) ||
    y.golsFavor - x.golsFavor ||
    x.ordre - y.ordre
  );
}

/**
 * Compara equips de grups diferents (per triar els millors tercers o ordenar els caps de sèrie).
 * Com que els grups poden tenir mides diferents, es mira tot per partit jugat.
 */
export function compararEntreGrups(x, y) {
  const r = (f, v) => (f.jugats ? v / f.jugats : 0);
  return (
    r(y, y.punts) - r(x, x.punts) ||
    r(y, y.partidesFavor - y.partidesContra) - r(x, x.partidesFavor - x.partidesContra) ||
    r(y, y.golsFavor - y.golsContra) - r(x, x.golsFavor - x.golsContra) ||
    r(y, y.golsFavor) - r(x, x.golsFavor) ||
    x.ordre - y.ordre
  );
}

/**
 * Llista ordenada de classificats (cap de sèrie 1, 2, ...) a partir de les classificacions de cada grup.
 * Primer tots els primers, després tots els segons..., i al final els millors de la posició següent.
 * Cada element: { id, grup, posicio }.
 */
export function classificats(classificacions, perGrup, millors) {
  const llista = [];
  for (let pos = 1; pos <= perGrup; pos++) {
    llista.push(...deLaPosicio(classificacions, pos));
  }
  if (millors > 0) llista.push(...deLaPosicio(classificacions, perGrup + 1).slice(0, millors));
  return llista;
}

function deLaPosicio(classificacions, pos) {
  return classificacions
    .map((files, grup) => ({ fila: files[pos - 1], grup }))
    .filter((x) => x.fila)
    .sort((x, y) => compararEntreGrups(x.fila, y.fila) || x.grup - y.grup)
    .map(({ fila, grup }) => ({ id: fila.id, grup, posicio: pos }));
}

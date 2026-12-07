// Calendari de la fase de grups i ordre de joc en una sola taula.

/** Lliga tots contra tots (mètode del cercle): llista de rondes, cada una amb parelles [a, b]. */
export function rondesLliga(ids) {
  const t = [...ids];
  if (t.length % 2) t.push(null);
  const n = t.length;
  const rondes = [];
  for (let r = 0; r < n - 1; r++) {
    const ronda = [];
    for (let i = 0; i < n / 2; i++) {
      const a = t[i];
      const b = t[n - 1 - i];
      if (a !== null && b !== null) ronda.push(r % 2 ? [b, a] : [a, b]);
    }
    rondes.push(ronda);
    t.splice(1, 0, t.pop());
  }
  return rondes;
}

/**
 * Ordena els partits per jugar-los en una sola taula.
 * Cada partit porta `progres` (0 = primera ronda del seu grup, 1 = última),
 * perquè els grups avancin alhora encara que siguin de mides diferents.
 * Es tria sempre el partit que deixa descansar més els equips, sense avançar-se massa de ronda,
 * de manera que ningú no jugui dos partits seguits si es pot evitar.
 */
export function ordenarPerUnaTaula(partits) {
  const pendents = [...partits];
  const darrerPas = new Map();
  const cua = [];
  for (let pas = 0; pendents.length; pas++) {
    let millor = 0;
    let millorPunts = -Infinity;
    pendents.forEach((p, i) => {
      const descans = Math.min(
        darrerPas.has(p.a) ? pas - darrerPas.get(p.a) : 99,
        darrerPas.has(p.b) ? pas - darrerPas.get(p.b) : 99,
      );
      const punts = Math.min(descans, 3) * 100 - p.progres * 150 - i * 0.01;
      if (punts > millorPunts) {
        millorPunts = punts;
        millor = i;
      }
    });
    const [p] = pendents.splice(millor, 1);
    darrerPas.set(p.a, pas);
    darrerPas.set(p.b, pas);
    cua.push(p);
  }
  return cua;
}

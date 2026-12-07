// Càlcul de durades del torneig.

export const CONFIG_PER_DEFECTE = {
  tempsDisponible: 300, // minuts (5 h)
  minutsPartida: 6,
  minutsCanvi: 2, // canvi d'equips i apuntar el resultat
};

/**
 * Minuts d'un enfrontament.
 * - A 1 partida: una partida + el canvi.
 * - Al millor de 3: de mitjana 2,5 partides (amb equips igualats, la meitat de vegades cal la tercera);
 *   en el pitjor cas, 3.
 */
export function minutsEnfrontament(millorDe, config, pitjor = false) {
  const partides = millorDe === 3 ? (pitjor ? 3 : 2.5) : 1;
  return partides * config.minutsPartida + config.minutsCanvi;
}

/** Durada esperada i en el pitjor cas d'uns partits per fase: { grups: 12, semis: 2, ... }. */
export function durada(partitsPerFase, millorDe, config) {
  let esperat = 0;
  let pitjor = 0;
  for (const [fase, quants] of Object.entries(partitsPerFase)) {
    const md = millorDeFase(fase, millorDe);
    esperat += quants * minutsEnfrontament(md, config);
    pitjor += quants * minutsEnfrontament(md, config, true);
  }
  return { esperat, pitjor };
}

/** El partit pel 3r lloc es juga com les semifinals. */
export function millorDeFase(fase, millorDe) {
  if (fase === 'tercer') return millorDe.semis ?? 1;
  return millorDe[fase] ?? 1;
}

/**
 * 'ok'   → hi cap amb marge.
 * 'just' → hi cap de mitjana, però en el pitjor cas o per poc no.
 * 'no'   → no hi cap.
 */
export function estatTemps({ esperat, pitjor }, limit) {
  if (esperat > limit) return 'no';
  if (pitjor > limit || esperat > limit - 15) return 'just';
  return 'ok';
}

// Resultats de partides i enfrontaments. Cada partida es juga a 11 gols entre els dos equips.

export const GOLS_PARTIDA = 11;

/**
 * Valida una partida. Retorna el text de l'error o null si és correcta.
 * Accepta números o textos (el que ve dels camps de la pantalla).
 */
export function validarPartida(golsA, golsB) {
  if (String(golsA).trim() === '' || String(golsB).trim() === '') return 'Els gols han de ser números enters.';
  const a = Number(golsA);
  const b = Number(golsB);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return 'Els gols han de ser números enters.';
  if (a > GOLS_PARTIDA || b > GOLS_PARTIDA) return `Un equip no pot fer més de ${GOLS_PARTIDA} gols.`;
  if (a + b !== GOLS_PARTIDA) return `Entre els dos equips han de sumar ${GOLS_PARTIDA} gols.`;
  return null;
}

/** Partides que cal guanyar: 1 si és a una partida, 2 si és al millor de 3. */
export function partidesPerGuanyar(millorDe) {
  return Math.floor(millorDe / 2) + 1;
}

/**
 * Resum d'un enfrontament a partir de les partides jugades [[golsA, golsB], ...].
 * Només compten les partides fins que algú arriba a les que calen.
 */
export function resumEnfrontament(partides, millorDe) {
  const cal = partidesPerGuanyar(millorDe);
  const r = { guanyadesA: 0, guanyadesB: 0, golsA: 0, golsB: 0, partides: [], guanyador: null };
  for (const [a, b] of partides) {
    if (r.guanyador) break;
    if (validarPartida(a, b)) break;
    r.partides.push([a, b]);
    r.golsA += a;
    r.golsB += b;
    if (a > b) r.guanyadesA++;
    else r.guanyadesB++;
    if (r.guanyadesA === cal) r.guanyador = 'a';
    else if (r.guanyadesB === cal) r.guanyador = 'b';
  }
  return r;
}

/**
 * Llegeix el que s'ha escrit a les caselles d'un enfrontament: files = [[golsA, golsB], ...] (textos).
 * Retorna { partides } si és correcte, o { error, fila } si no.
 * Al millor de 3 es pot desar a mitges (per exemple, només la primera partida).
 */
export function llegirPartides(files, millorDe) {
  const buit = (v) => String(v ?? '').trim() === '';
  const partides = [];
  for (let i = 0; i < files.length; i++) {
    const [a, b] = files[i];
    if (buit(a) && buit(b)) {
      const despres = files.slice(i + 1).findIndex(([x, y]) => !buit(x) || !buit(y));
      if (despres >= 0) return { error: `Falta el resultat de la partida ${i + 1}.`, fila: i };
      break;
    }
    if (buit(a) || buit(b)) return { error: 'Falten gols per apuntar.', fila: i };
    const error = validarPartida(a, b);
    if (error) return { error, fila: i };
    if (resumEnfrontament(partides, millorDe).guanyador) {
      return { error: `La partida ${i + 1} no cal: l'enfrontament ja té guanyador.`, fila: i };
    }
    partides.push([Number(a), Number(b)]);
  }
  if (!partides.length) return { error: 'Apunta el resultat abans de desar.', fila: 0 };
  return { partides };
}

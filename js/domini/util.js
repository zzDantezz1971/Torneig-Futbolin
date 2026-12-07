// Utilitats generals, sense dependències de la pantalla.

/** Barreja una llista (Fisher-Yates). No modifica l'original. */
export function barrejar(llista, aleatori = Math.random) {
  const a = [...llista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatori() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Escapa un text per posar-lo dins d'HTML (noms d'equips amb apòstrofs, cometes...). */
export function escapar(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Llegeix la llista d'equips del text d'inscripcions: una línia per equip. */
export function llegirEquips(text) {
  return text
    .split('\n')
    .map((nom) => nom.trim().replace(/\s+/g, ' '))
    .filter((nom) => nom !== '');
}

/** Noms repetits (sense distingir majúscules), per avisar abans de començar. */
export function nomsRepetits(noms) {
  const vistos = new Set();
  const repetits = new Set();
  for (const nom of noms) {
    const clau = nom.toLocaleLowerCase('ca');
    if (vistos.has(clau)) repetits.add(nom);
    vistos.add(clau);
  }
  return [...repetits];
}

/** Minuts → "3 h 25 min". */
export function formatDurada(minuts) {
  const total = Math.round(minuts / 5) * 5;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')} min`;
}

/** Data → "21:35". */
export function formatHora(data) {
  return `${String(data.getHours()).padStart(2, '0')}:${String(data.getMinutes()).padStart(2, '0')}`;
}

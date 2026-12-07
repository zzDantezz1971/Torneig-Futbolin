// Estadístiques de tots els torneigs acabats. Els equips s'identifiquen pel nom (sense majúscules ni espais
// de més), perquè cada torneig crea els seus propis identificadors.

import { calcular, podi } from './torneig.js';

export function clauEquip(nom) {
  return String(nom ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Ronda més alta a què ha arribat un equip en un torneig (per al palmarès). */
function resultatEquip(c, p, id) {
  if (p.campio === id) return 'Campió';
  if (p.segon === id) return 'Finalista';
  if (p.tercer === id) return '3r lloc';
  const fases = c.partits.filter((x) => x.a === id || x.b === id).map((x) => x.fase);
  if (fases.includes('tercer')) return '4t lloc';
  for (const [fase, text] of [['semis', 'Semifinals'], ['quarts', 'Quarts'], ['vuitens', 'Vuitens']]) {
    if (fases.includes(fase)) return text;
  }
  return 'Fase de grups';
}

/**
 * estats: estats complets de torneigs (amb campió). Retorna una llista d'equips ordenada:
 * { nom, torneigs, titols, finals, podis, jugats, guanyats, perduts, golsFavor, golsContra, percentatge, palmares: [{ torneig, creat, resultat }] }
 */
export function estadistiques(estats) {
  const equips = new Map();
  const fitxa = (nom) => {
    const clau = clauEquip(nom);
    if (!equips.has(clau)) {
      equips.set(clau, { nom: String(nom).trim(), torneigs: 0, titols: 0, finals: 0, podis: 0, jugats: 0, guanyats: 0, perduts: 0, golsFavor: 0, golsContra: 0, palmares: [] });
    }
    return equips.get(clau);
  };
  const vistos = new Set();
  for (const estat of estats) {
    if (!estat || vistos.has(estat.creat)) continue;
    vistos.add(estat.creat);
    const c = calcular(estat);
    if (!c.campio) continue;
    const p = podi(c);
    for (const e of estat.equips) {
      const f = fitxa(e.nom);
      f.torneigs++;
      if (p.campio === e.id) f.titols++;
      if (p.campio === e.id || p.segon === e.id) f.finals++;
      if ([p.campio, p.segon, p.tercer].includes(e.id)) f.podis++;
      f.palmares.push({ torneig: estat.nom || 'Torneig de futbolí', creat: estat.creat, resultat: resultatEquip(c, p, e.id) });
    }
    for (const partit of c.partits.filter((x) => x.acabat)) {
      for (const [id, propis, contraris] of [[partit.a, partit.resum.golsA, partit.resum.golsB], [partit.b, partit.resum.golsB, partit.resum.golsA]]) {
        const f = fitxa(c.nom(id));
        f.jugats++;
        if (partit.guanyador === id) f.guanyats++;
        else f.perduts++;
        f.golsFavor += propis;
        f.golsContra += contraris;
      }
    }
  }
  return [...equips.values()]
    .map((f) => ({ ...f, percentatge: f.jugats ? Math.round((100 * f.guanyats) / f.jugats) : 0, palmares: f.palmares.sort((a, b) => b.creat - a.creat) }))
    .sort((a, b) => b.titols - a.titols || b.finals - a.finals || b.podis - a.podis || b.percentatge - a.percentatge || b.guanyats - a.guanyats || a.nom.localeCompare(b.nom));
}

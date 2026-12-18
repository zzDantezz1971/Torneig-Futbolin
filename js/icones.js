// Icones de línia (estil únic de l'app). Substitueixen els emojis dels botons, títols i pestanyes.

const D = {
  'fletxa-esq': '<path d="M15 18l-6-6 6-6"/>',
  'fletxa-dreta': '<path d="M9 6l6 6-6 6"/>',
  bandera: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>',
  festa: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  ampliar: '<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/>',
  creu: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
  altaveu: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/>',
  amunt: '<path d="M6 15l6-6 6 6"/>',
  mobil: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
  paperera: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
  clau: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9"/><path d="M16 7l3 3"/>',
  actualitzar: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
  llapis: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  compartir: '<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 14v6h14v-6"/>',
  grafic: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  sorteig: '<path d="M3 7h3l11 10h4"/><path d="M3 17h3L17 7h4"/><path d="M18 4l3 3-3 3"/><path d="M18 14l3 3-3 3"/>',
  play: '<path d="M7 4.5l12 7.5-12 7.5z" class="ple"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  ull: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  trofeu: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3.5 4"/><path d="M16 6h3a3 3 0 0 1-3.5 4"/><path d="M12 13v4"/><path d="M8.5 20h7"/><path d="M10 17h4v3h-4z"/>',
  pilota: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4 2.9-1.5 4.6h-5L8 10.4z"/><path d="M12 3v4.5M16 10.4l4.5-1.4M14.5 15l2.7 3.8M9.5 15l-2.7 3.8M8 10.4L3.5 9"/>',
  llista: '<path d="M9 3.5h6v3H9z"/><path d="M7 5H5v16h14V5h-2"/><path d="M8.5 11h7M8.5 15h5"/>',
  seguent: '<path d="M5 5l9 7-9 7z"/><path d="M18 5v14"/>',
  historial: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 7v5l3 2"/>',
  mes: '<path d="M12 5v14M5 12h14"/>',
  inici: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  avis: '<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  pregunta: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5h.01"/>',
  creu_cercle: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  check_cercle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
};

/** SVG d'una icona. */
export function ic(nom) {
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${D[nom] ?? ''}</svg>`;
}

const EMOJI = {
  '←': 'fletxa-esq', '🏁': 'bandera', '🎉': 'festa', '⛶': 'ampliar', '✕': 'creu', '🔊': 'altaveu', '▲': 'amunt',
  '📲': 'mobil', '🗑': 'paperera', '🔑': 'clau', '🔄': 'actualitzar', '✏': 'llapis', '☰': 'menu', '📤': 'compartir',
  '📊': 'grafic', '🎲': 'sorteig', '▶': 'play', '✔': 'check', '👀': 'ull', '🏆': 'trofeu', '⚽': 'pilota', '📋': 'llista',
  '⏭': 'seguent', '📜': 'historial', '➕': 'mes', '🏠': 'inici',
  '⚠': 'avis', '❓': 'pregunta', 'ℹ': 'info', '✅': 'check_cercle', '❌': 'creu_cercle',
};
const alt = Object.keys(EMOJI).map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const reBoto = new RegExp(`(<button\\b[^>]*>\\s*(?:<b>)?)(${alt})\\uFE0F?\\s*`, 'gu');
const reTitol = new RegExp(`(<h1 class="titol">)(${alt})\\uFE0F?\\s*`, 'gu');
const reSufix = /\s*→(\s*<\/button>)/g;

/** Canvia els emojis del començament dels botons (i dels títols) per icones de línia. */
export function iconitzar(html) {
  return html
    .replace(reBoto, (_, obre, e) => obre + ic(EMOJI[e]))
    .replace(reTitol, (_, obre, e) => `${obre}<span class="titol-ic">${ic(EMOJI[e])}</span>`)
    .replace(reSufix, (_, tanca) => ic('fletxa-dreta') + tanca);
}

/** Icona a partir d'un emoji (si no en té, torna l'emoji tal qual). */
export function icEmoji(e) {
  const nom = EMOJI[(e || '').replace(/\uFE0F/g, '')];
  return nom ? ic(nom) : e;
}

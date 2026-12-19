// Imatge del resultat final (podi i camí del campió) per compartir per WhatsApp o xarxes.

import { esNatiu, compartirFitxer } from './natiu.js';

const AMPLE = 1080;
const ALT = 1350;
const OR = '#f2a900';
const LLETRA = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/** Escriu un text centrat; si no hi cap, fa la lletra més petita. */
function textCentrat(ctx, text, y, mida, { color = '#fff', pes = 800, maxAmple = AMPLE - 120 } = {}) {
  let m = mida;
  do {
    ctx.font = `${pes} ${m}px ${LLETRA}`;
    if (ctx.measureText(text).width <= maxAmple) break;
    m -= 2;
  } while (m > 14);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, AMPLE / 2, y);
}

function rectangleArrodonit(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * dades: { nom, data, equips, campio, segon, tercer, cami: [{ fase, rival, resultat }] }
 * Retorna una promesa amb la imatge (Blob PNG).
 */
export function imatgeResultat(dades) {
  const canvas = document.createElement('canvas');
  canvas.width = AMPLE;
  canvas.height = ALT;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';

  // Fons
  const fons = ctx.createLinearGradient(0, 0, 0, ALT);
  fons.addColorStop(0, '#16171a');
  fons.addColorStop(1, '#000');
  ctx.fillStyle = fons;
  ctx.fillRect(0, 0, AMPLE, ALT);
  ctx.strokeStyle = OR;
  ctx.lineWidth = 8;
  rectangleArrodonit(ctx, 28, 28, AMPLE - 56, ALT - 56, 36);
  ctx.stroke();

  textCentrat(ctx, dades.nom, 140, 58, { color: OR, pes: 900 });
  textCentrat(ctx, `${dades.data} · ${dades.equips} equips`, 196, 32, { color: '#a9adb5', pes: 500 });

  textCentrat(ctx, '🏆', 360, 150, { pes: 400 });
  textCentrat(ctx, 'CAMPIONS', 450, 44, { color: OR, pes: 900 });
  textCentrat(ctx, dades.campio, 545, 84, { pes: 900 });

  let y = 640;
  if (dades.segon) {
    textCentrat(ctx, `🥈 ${dades.segon}`, y, 44, { pes: 700 });
    y += 66;
  }
  if (dades.tercer) {
    textCentrat(ctx, `🥉 ${dades.tercer}`, y, 44, { pes: 700 });
    y += 66;
  }

  if (dades.cami.length) {
    y += 40;
    ctx.fillStyle = OR;
    ctx.fillRect(AMPLE / 2 - 140, y - 12, 280, 4);
    y += 50;
    textCentrat(ctx, 'EL CAMÍ DEL CAMPIÓ', y, 30, { color: OR, pes: 900 });
    y += 30;
    const alt = Math.min(92, (ALT - 110 - y) / dades.cami.length);
    for (const pas of dades.cami) {
      const caixaY = y + 8;
      ctx.fillStyle = '#22252a';
      rectangleArrodonit(ctx, 120, caixaY, AMPLE - 240, alt - 14, 16);
      ctx.fill();
      const mig = caixaY + (alt - 14) / 2 + 12;
      ctx.textAlign = 'left';
      ctx.fillStyle = OR;
      ctx.font = `800 28px ${LLETRA}`;
      ctx.fillText(pas.fase.toUpperCase(), 150, mig);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff';
      ctx.font = `900 34px ${LLETRA}`;
      ctx.fillText(pas.resultat, AMPLE - 150, mig);
      const ampleRival = AMPLE - 240 - 60 - ctx.measureText(pas.resultat).width - 40;
      ctx.font = `600 30px ${LLETRA}`;
      const xFase = 150 + ctx.measureText(pas.fase.toUpperCase()).width + 30;
      let rival = `vs ${pas.rival}`;
      while (ctx.measureText(rival).width > ampleRival - (xFase - 150) && rival.length > 6) rival = rival.slice(0, -2) + '…';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d9dbe0';
      ctx.fillText(rival, xFase, mig);
      y += alt;
    }
  }

  textCentrat(ctx, '⚽ Torneig de Futbolí', ALT - 70, 28, { color: '#6d7179', pes: 700 });
  return new Promise((resol) => canvas.toBlob(resol, 'image/png'));
}

/** Comparteix la imatge (WhatsApp, etc.) o, si el navegador no ho permet, la descarrega. */
export async function compartirImatge(blob, nomFitxer, titol) {
  if (esNatiu) return compartirFitxer(blob, nomFitxer, titol);
  const fitxer = new File([blob], nomFitxer, { type: 'image/png' });
  if (navigator.canShare?.({ files: [fitxer] })) {
    try {
      await navigator.share({ files: [fitxer], title: titol });
      return 'compartit';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancel·lat';
    }
  }
  const enllac = document.createElement('a');
  enllac.href = URL.createObjectURL(blob);
  enllac.download = nomFitxer;
  document.body.appendChild(enllac);
  enllac.click();
  enllac.remove();
  setTimeout(() => URL.revokeObjectURL(enllac.href), 10000);
  return 'descarregat';
}

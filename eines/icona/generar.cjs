/* Genera les icones de l'app a partir de eines/icona/dibuix.svg.txt, amb el mateix format que Kasa Fit:
   fons negre degradat, teulada daurada, la K i a sota el logo del futbolí (dos ninots a la barra i la pilota).
   Ús: node eines/icona/generar.cjs */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const arrel = path.join(__dirname, '..', '..');
const dibuix = fs.readFileSync(path.join(__dirname, 'dibuix.svg.txt'), 'utf8');
const FONS = '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1A1A1A"/><stop offset="1" stop-color="#000000"/></linearGradient></defs>';
// k: mida del dibuix (1 = icona normal)
const svg = (k) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${FONS}<rect width="512" height="512" fill="url(#g)"/>` +
  `<g transform="translate(256 256) scale(${k}) translate(-256 -256)">${dibuix}</g></svg>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const foto = async (mida, k) => {
    const dades = 'data:image/svg+xml;base64,' + Buffer.from(svg(k)).toString('base64');
    await p.setViewportSize({ width: mida, height: mida });
    await p.setContent(`<body style="margin:0"><img src="${dades}" style="width:${mida}px;height:${mida}px;display:block"></body>`);
    await p.waitForTimeout(80);
    return p.screenshot();
  };
  const desa = async (fitxer, mida, k = 1) => fs.writeFileSync(path.join(arrel, fitxer), await foto(mida, k));
  await desa('icon-192.png', 192);
  await desa('icon-512.png', 512);
  await desa('apple-touch-icon.png', 180);
  // Màscara d'Android: el dibuix dins la zona segura (el cercle del 80 %).
  await desa('icon-maskable-192.png', 192, 0.8);
  await desa('icon-maskable-512.png', 512, 0.8);
  // favicon.ico amb tres mides (16, 32 i 48) en PNG.
  const pngs = [16, 32, 48].map((m) => [m, null]);
  for (const e of pngs) e[1] = await foto(e[0], 1);
  const cap = Buffer.alloc(6 + 16 * pngs.length);
  cap.writeUInt16LE(0, 0);
  cap.writeUInt16LE(1, 2);
  cap.writeUInt16LE(pngs.length, 4);
  let despl = cap.length;
  pngs.forEach(([m, dades], i) => {
    const o = 6 + 16 * i;
    cap.writeUInt8(m, o);
    cap.writeUInt8(m, o + 1);
    cap.writeUInt16LE(1, o + 4);
    cap.writeUInt16LE(32, o + 6);
    cap.writeUInt32LE(dades.length, o + 8);
    cap.writeUInt32LE(despl, o + 12);
    despl += dades.length;
  });
  fs.writeFileSync(path.join(arrel, 'favicon.ico'), Buffer.concat([cap, ...pngs.map(([, d]) => d)]));
  await b.close();
  console.log('Icones generades');
})();

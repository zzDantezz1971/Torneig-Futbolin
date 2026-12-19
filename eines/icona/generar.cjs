/* Genera les icones de l'app a partir de eines/icona/dibuix.svg.txt, amb el mateix format que Kasa Fit:
   fons negre degradat, teulada daurada, la K i a sota el logo del futbolí (dos ninots a la barra i la pilota).
   Ús: node eines/icona/generar.cjs */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const arrel = path.join(__dirname, '..', '..');
const dibuix = fs.readFileSync(path.join(__dirname, 'dibuix.svg.txt'), 'utf8');
const FONS = '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1A1A1A"/><stop offset="1" stop-color="#000000"/></linearGradient></defs>';
// k: mida del dibuix (1 = icona normal); fons: false per a la capa de davant de la icona adaptable d'Android
const svg = (k, fons = true) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${FONS}${fons ? '<rect width="512" height="512" fill="url(#g)"/>' : ''}` +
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

  // App Android: icones de l'escriptori (normal, rodona i adaptable) i la pantalla d'arrencada.
  const RES = path.join(arrel, 'android/app/src/main/res');
  const dades = (k, fons) => 'data:image/svg+xml;base64,' + Buffer.from(svg(k, fons)).toString('base64');
  // forma: 'quadrat' | 'arrodonit' (amb marge, com les icones d'Android) | 'rodona'
  const fotoForma = async (fitxer, mida, k, forma, fons = true) => {
    const dins = forma === 'arrodonit' ? mida * 0.917 : mida;
    const radi = forma === 'rodona' ? '50%' : forma === 'arrodonit' ? `${dins * 0.18}px` : '0';
    await p.setViewportSize({ width: mida, height: mida });
    await p.setContent(`<body style="margin:0;background:transparent;display:grid;place-items:center;width:${mida}px;height:${mida}px">
      <img src="${dades(k, fons)}" style="width:${dins}px;height:${dins}px;border-radius:${radi};display:block"></body>`);
    await p.waitForTimeout(50);
    await p.screenshot({ path: fitxer, omitBackground: true });
  };
  const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, x] of Object.entries(DENS)) {
    await fotoForma(`${RES}/mipmap-${d}/ic_launcher.png`, 48 * x, 1, 'arrodonit');
    await fotoForma(`${RES}/mipmap-${d}/ic_launcher_round.png`, 48 * x, 0.9, 'rodona');
    // icona adaptable (108 dp): el dibuix dins la zona segura del centre; el fons és el color ic_launcher_background
    await fotoForma(`${RES}/mipmap-${d}/ic_launcher_foreground.png`, 108 * x, 0.8, 'quadrat', false);
  }
  // pantalla d'arrencada (Android 11 i anteriors): fons fosc i la icona al mig, a cada mida que porta el projecte
  for (const carpeta of fs.readdirSync(RES).filter((c) => c.startsWith('drawable'))) {
    const fitxer = path.join(RES, carpeta, 'splash.png');
    if (!fs.existsSync(fitxer)) continue;
    const cap = fs.readFileSync(fitxer);
    const [w, h] = [cap.readUInt32BE(16), cap.readUInt32BE(20)];
    const m = Math.round(Math.min(w, h) * 0.32);
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<body style="margin:0;background:#111111;display:grid;place-items:center;width:${w}px;height:${h}px">
      <img src="${dades(1, true)}" style="width:${m}px;height:${m}px;border-radius:${m * 0.18}px;display:block"></body>`);
    await p.waitForTimeout(50);
    await p.screenshot({ path: fitxer });
  }
  await b.close();
  console.log('Icones generades');
})();

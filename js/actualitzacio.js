// Actualització: les pantalles que es queden obertes molta estona (tauletes, mòbils de consulta)
// no tornen a carregar l'app i es quedarien amb la versió vella. Es mira versio.txt en obrir l'app i
// quan es torna a ella (no cada pocs minuts); si ha canviat, es baixen de nou els fitxers i es recarrega.
// Des del menú també es pot forçar amb «Actualitzar ara».
//
// IMPORTANT: a cada canvi publicat cal pujar VERSIO_APP i posar el mateix text a versio.txt
// (tests/versio.test.js comprova que coincideixen).

export const VERSIO_APP = '2026-12-19.55';

const FITXERS = [
  './',
  'index.html',
  'css/estil.css',
  'js/app.js',
  'js/actualitzacio.js',
  'js/compartir.js',
  'js/domini/estadistiques.js',
  'js/sincro.js',
  'js/domini/util.js',
  'js/domini/temps.js',
  'js/domini/formats.js',
  'js/domini/calendari.js',
  'js/domini/partides.js',
  'js/domini/classificacio.js',
  'js/domini/eliminatoria.js',
  'js/celebracio.js',
  'js/icones.js',
  'js/natiu.js',
  'js/vendor/capacitor.js',
  'js/domini/torneig.js',
  'js/vendor/firebase.js',
  'js/vendor/qrcode.js',
  'manifest.json',
  'icon-192.png?v=2',
  'icon-512.png?v=2',
  'icon-maskable-192.png?v=2',
  'icon-maskable-512.png?v=2',
  'apple-touch-icon.png?v=2',
  'favicon.ico?v=2',
];

export async function versioPublicada() {
  const resposta = await fetch(`versio.txt?t=${Date.now()}`, { cache: 'no-store' });
  if (!resposta.ok) return null;
  return (await resposta.text()).trim();
}

/** Es baixen de nou tots els fitxers perquè la recàrrega no agafi els vells de la memòria cau. */
export async function recarregarNet() {
  await Promise.all(FITXERS.map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
  location.reload();
}

/**
 * Comença a vigilar. potRecarregar() diu si ara es pot recarregar sense perdre res
 * (per exemple, que el màster no estigui escrivint un resultat).
 */
export function vigilarActualitzacions(potRecarregar) {
  let ocupat = false;
  const comprovar = async () => {
    if (ocupat || !navigator.onLine) return;
    ocupat = true;
    try {
      const nova = await versioPublicada();
      if (!nova || nova === VERSIO_APP || !potRecarregar()) return;
      // No insistir si ja s'ha provat dues vegades amb aquesta versió (per si el servidor encara dóna la vella).
      const clau = `actualitzacio-${nova}`;
      const intents = Number(sessionStorage.getItem(clau) ?? 0);
      if (intents >= 2) return;
      sessionStorage.setItem(clau, String(intents + 1));
      await recarregarNet();
    } catch {
      // sense connexió: ja es provarà més tard
    } finally {
      ocupat = false;
    }
  };
  setTimeout(comprovar, 5000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && comprovar());
}

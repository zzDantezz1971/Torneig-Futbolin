// App Android (Capacitor): el que el navegador del mòbil no fa dins d'una app i cal demanar a Android.
// A la web esNatiu és fals i aquestes funcions no s'utilitzen.
import { Capacitor, registerPlugin, SystemBars } from './vendor/capacitor.js';

export const esNatiu = Capacitor.isNativePlatform();

const App = registerPlugin('App');
const KeepAwake = registerPlugin('KeepAwake');
const Share = registerPlugin('Share');
const Filesystem = registerPlugin('Filesystem');

/** Pantalla sempre encesa (el WebView d'Android no té navigator.wakeLock). */
export async function pantallaEncesa(encesa) {
  try {
    await (encesa ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
  } catch {}
}

/** Pantalla completa: s'amaguen la barra d'estat i la de navegació d'Android. */
export async function pantallaCompleta(completa) {
  try {
    await (completa ? SystemBars.hide() : SystemBars.show());
  } catch {}
}

/** Botó enrere d'Android. */
export function enBotoEnrere(fer) {
  App.addListener('backButton', fer);
}

export function minimitzar() {
  App.minimizeApp().catch(() => {});
}

export async function compartirEnllac({ title, text, url }) {
  try {
    await Share.share({ title, text, url, dialogTitle: title });
  } catch {}
}

/** Comparteix una imatge (WhatsApp, etc.): es desa a la memòria cau de l'app i s'obre el menú de compartir. */
export async function compartirFitxer(blob, nomFitxer, titol) {
  const base64 = await new Promise((resol, falla) => {
    const lector = new FileReader();
    lector.onload = () => resol(String(lector.result).split(',')[1]);
    lector.onerror = falla;
    lector.readAsDataURL(blob);
  });
  const { uri } = await Filesystem.writeFile({ path: nomFitxer, data: base64, directory: 'CACHE' });
  try {
    await Share.share({ title: titol, files: [uri], dialogTitle: titol });
    return 'compartit';
  } catch {
    return 'cancel·lat';
  }
}

// Connexió entre dispositius amb Firebase Realtime Database.
// - El màster publica l'estat del torneig a torneigs/{codi}/estat.
// - Els altres dispositius només el llegeixen.
// - Per passar a ser màster des d'un altre dispositiu cal el PIN (les regles de la base de dades ho comproven).

import { initializeApp, getAuth, signInAnonymously, getDatabase, ref, get, set, update, onValue } from './vendor/firebase.js';

const CONFIG = {
  apiKey: 'AIzaSyDU9PWYBBRMYbLIH0i9tHQL0baGe2NNoFc',
  authDomain: 'torneig-futboli.firebaseapp.com',
  databaseURL: 'https://torneig-futboli-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'torneig-futboli',
  storageBucket: 'torneig-futboli.firebasestorage.app',
  messagingSenderId: '559934531146',
  appId: '1:559934531146:web:80b19b6328ec6e05d3e8b3',
};

// Sense lletres ni números que es puguin confondre (O/0, I/1...).
const LLETRES_CODI = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let connexio = null;

/** Inicia Firebase i l'usuari anònim (un per dispositiu, es recorda entre visites). */
function connectar() {
  connexio ??= (async () => {
    const app = initializeApp(CONFIG);
    const auth = getAuth(app);
    await auth.authStateReady();
    if (!auth.currentUser) await signInAnonymously(auth);
    return { db: getDatabase(app), uid: auth.currentUser.uid };
  })().catch((error) => {
    connexio = null; // es tornarà a provar la propera vegada
    throw error;
  });
  return connexio;
}

export function codiNou(aleatori = Math.random) {
  return Array.from({ length: 5 }, () => LLETRES_CODI[Math.floor(aleatori() * LLETRES_CODI.length)]).join('');
}

export function pinNou(aleatori = Math.random) {
  return String(Math.floor(aleatori() * 10000)).padStart(4, '0');
}

export function normalitzarCodi(text) {
  return String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Firebase no desa valors undefined ni llistes buides: es netegen en enviar i es refan en rebre. */
function perEnviar(estat) {
  return JSON.parse(JSON.stringify(estat));
}

export function normalitzarEstat(estat) {
  if (!estat) return null;
  return { ...estat, grups: estat.grups ?? [], resultats: estat.resultats ?? {}, sorteig: estat.sorteig ?? [] };
}

/** Registra un torneig nou a la xarxa. Retorna { codi, pin }. */
export async function registrar(estat) {
  const { db, uid } = await connectar();
  for (let intent = 0; intent < 5; intent++) {
    const codi = codiNou();
    const pin = pinNou();
    try {
      await update(ref(db), {
        [`torneigs/${codi}/mestre`]: uid,
        [`torneigs/${codi}/estat`]: perEnviar(estat),
        [`pins/${codi}`]: pin,
      });
      return { codi, pin };
    } catch (error) {
      // Codi ja agafat per un altre torneig: se'n prova un altre.
      if (!String(error?.message ?? error).toUpperCase().includes('PERMISSION')) throw error;
    }
  }
  throw new Error("No s'ha pogut crear el codi del torneig.");
}

/** El màster envia l'estat. Si no hi ha connexió, Firebase l'envia quan torni. */
export async function publicar(codi, estat) {
  const { db } = await connectar();
  await set(ref(db, `torneigs/${codi}/estat`), perEnviar(estat));
}

/**
 * Escolta un torneig. Crida onEstat(estat | null) cada vegada que canvia
 * i onMestre(esAquestDispositiu) quan canvia qui és el màster. Retorna una funció per deixar d'escoltar.
 */
export function seguir(codi, { onEstat, onMestre, onError }) {
  const aturar = [];
  let actiu = true;
  connectar()
    .then(({ db, uid }) => {
      if (!actiu) return;
      aturar.push(onValue(ref(db, `torneigs/${codi}/estat`), (snap) => onEstat(normalitzarEstat(snap.val())), onError));
      if (onMestre) aturar.push(onValue(ref(db, `torneigs/${codi}/mestre`), (snap) => onMestre(snap.exists() ? snap.val() === uid : null), onError));
    })
    .catch(onError);
  return () => {
    actiu = false;
    aturar.forEach((f) => f());
  };
}

/** Estat de la connexió: crida cb(true | false) quan canvia. */
export function vigilarConnexio(cb) {
  connectar()
    .then(({ db }) => onValue(ref(db, '.info/connected'), (snap) => cb(snap.val() === true)))
    .catch(() => cb(false));
}

/** Passa a ser el màster d'un torneig amb el PIN. Retorna l'estat actual. Llança un error si el PIN no és correcte. */
export async function ferMeMestre(codi, pin) {
  const { db, uid } = await connectar();
  try {
    await update(ref(db, `torneigs/${codi}`), { [`intents/${uid}`]: String(pin), mestre: uid });
  } catch (error) {
    if (String(error?.message ?? error).toUpperCase().includes('PERMISSION')) throw new Error('El PIN no és correcte.');
    throw error;
  }
  const snap = await get(ref(db, `torneigs/${codi}/estat`));
  return normalitzarEstat(snap.val());
}

// ---------- Historial compartit ----------
// historial/{codi} = resum d'un torneig acabat { nom, creat, equips, campio, segon, tercer }.
// Mentre es juga, historial/{codi} = { nom, creat, equips, enCurs: true, actualitzat }: així els altres
// dispositius saben quins torneigs estan en joc (sense haver de canviar les regles de la base de dades).
// L'estat complet continua a torneigs/{codi}/estat i es pot obrir en mode consulta.

function ambTempsMaxim(promesa, ms = 8000) {
  return Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(new Error('Sense connexió')), ms))]);
}

export async function publicarResum(codi, resum) {
  const { db } = await connectar();
  await set(ref(db, `historial/${codi}`), perEnviar(resum));
}

/** Un torneig en joc que fa més d'aquestes hores que no s'actualitza es considera abandonat. */
const HORES_EN_JOC = 6;

async function llegirTot() {
  const { db } = await ambTempsMaxim(connectar());
  const snap = await ambTempsMaxim(get(ref(db, 'historial')));
  return Object.entries(snap.val() ?? {})
    .map(([codi, r]) => ({ ...r, codi }))
    .sort((a, b) => b.creat - a.creat);
}

/** Torneigs acabats. */
export async function llegirHistorial() {
  return (await llegirTot()).filter((r) => !r.enCurs);
}

/** Torneigs que s'estan jugant ara. */
export async function llegirEnJoc(ara = Date.now()) {
  return (await llegirTot()).filter((r) => r.enCurs && ara - (r.actualitzat ?? r.creat) < HORES_EN_JOC * 3600000);
}

/** El màster avisa que el torneig està en joc. */
export async function publicarEnJoc(codi, dades) {
  const { db } = await connectar();
  await set(ref(db, `historial/${codi}`), perEnviar({ ...dades, enCurs: true, actualitzat: Date.now() }));
}

/** Estat complet d'un torneig (per a les estadístiques). */
export async function llegirEstat(codi) {
  const { db } = await ambTempsMaxim(connectar());
  const snap = await ambTempsMaxim(get(ref(db, `torneigs/${codi}/estat`)));
  return normalitzarEstat(snap.val());
}

export async function socMestre(codi) {
  const { db, uid } = await connectar();
  const snap = await ambTempsMaxim(get(ref(db, `torneigs/${codi}/mestre`)));
  return snap.val() === uid;
}

export async function esborrarResum(codi) {
  const { db } = await connectar();
  await ambTempsMaxim(set(ref(db, `historial/${codi}`), null));
}

// Pantalles del torneig. La lògica és a js/domini; aquí només es pinta i es respon als tocs.

import { escapar, llegirEquips, nomsRepetits, formatDurada, formatHora } from './domini/util.js';
import { CONFIG_PER_DEFECTE } from './domini/temps.js';
import { opcions, generarFormats, fasesDelFormat, teTercerLloc, NOM_FASE } from './domini/formats.js';
import { llegirPartides } from './domini/partides.js';
import { VERSIO_APP, recarregarNet, versioPublicada, vigilarActualitzacions } from './actualitzacio.js';
import { crearTorneig, calcular, desarResultat, historial, podi, quadreEliminatoria, ordenarCua, zonaClassificacio, progresFases, liniaTemps, camiDelCampio, fitxaEquip, VERSIO, LLETRES_GRUP } from './domini/torneig.js';
import { estadistiques } from './domini/estadistiques.js';
import { tocarFanfara, aturarFanfara, festa } from './celebracio.js';
import { iconitzar, icEmoji, ic } from './icones.js';
import { esNatiu, pantallaEncesa, pantallaCompleta, enBotoEnrere, minimitzar, compartirEnllac } from './natiu.js';
import { resumEnfrontament, GOLS_PARTIDA } from './domini/partides.js';

const CLAU_TORNEIG = 'torneig-futboli';
const CLAU_ESBORRANY = 'torneig-futboli-esborrany';
const CLAU_HISTORIAL = 'torneig-futboli-historial'; // torneigs acabats
const CLAU_XARXA = 'torneig-futboli-xarxa'; // { codi, pin } del torneig que porta aquest dispositiu
const FASES_CONFIGURABLES = ['grups', 'vuitens', 'quarts', 'semis', 'final'];

const app = document.getElementById('app');
const modal = document.getElementById('modal');
const modalCos = document.getElementById('modal-cos');

// La connexió entre dispositius es carrega a part: si falla, el torneig funciona igual en aquest dispositiu.
let sincroPromesa = null;
function sincro() {
  sincroPromesa ??= import('./sincro.js');
  return sincroPromesa;
}

let torneig = carregarTorneigLocal();
let xarxa = torneig ? carregar(CLAU_XARXA) ?? null : null;

// mestre: aquest dispositiu porta el torneig que es veu. Si no, és un dispositiu de consulta.
let mestre = true;
// Mode consulta: { codi, estat: 'connectant' | 'ok' | 'no-trobat' | 'error', aturar }
let consulta = null;
// Torneig de l'historial que s'està mirant (només lectura): { id }
let vistaHistorial = null;

function nomTorneig(t) {
  return t?.nom || 'Torneig de futbolí';
}

function carregarTorneigLocal() {
  const t = carregar(CLAU_TORNEIG);
  return t?.versio === VERSIO ? t : null;
}

let esborrany = {
  nom: '',
  text: '',
  config: { ...CONFIG_PER_DEFECTE },
  millorDe: Object.fromEntries(FASES_CONFIGURABLES.map((f) => [f, 1])),
  tercerLloc: false,
  ...carregar(CLAU_ESBORRANY),
};

const ui = {
  pantalla: torneig ? 'joc' : 'inici',
  pestanya: 'partits',
  formatTriat: null,
  enLinia: null,
  editant: new Set(), // partits jugats que s'estan modificant
  equipMarcat: null, // equip del qual es ressegueix el camí al quadre
  quadreComplet: false,
  quadreDes: null, // ronda des de la qual es veu l'arbre (null: tot)
  campioMostrat: undefined,
};

// ---------- Desar i carregar ----------

function carregar(clau) {
  try {
    return JSON.parse(localStorage.getItem(clau)) ?? undefined;
  } catch {
    return undefined;
  }
}

function desar(clau, valor) {
  try {
    if (valor === null) localStorage.removeItem(clau);
    else localStorage.setItem(clau, JSON.stringify(valor));
  } catch {
    // Sense espai o en mode privat: el torneig continua, però no es desa.
  }
}

function desarTorneig() {
  if (!mestre) return;
  desar(CLAU_TORNEIG, torneig);
  arxivar(torneig);
  publicar();
}

// ---------- Historial ----------

// Rol del dispositiu: 'organitzador' (ha creat o portat un torneig) o 'consulta' (només n'ha seguit).
// Els dispositius de consulta no veuen el botó de crear torneig.
const CLAU_ROL = 'torneig-futboli-rol';

// Partit que s'està arrossegant per canviar l'ordre de la cua (vegeu més avall).
let arrossegament = null;

// Per a les animacions: partits que ja s'han vist (els nous entren lliscant) i l'últim marcador en directe.
const elementsVistos = new Set();
const darrersGols = new Map();

function rolDispositiu() {
  const rol = carregar(CLAU_ROL);
  if (rol) return rol;
  // Dispositius d'abans d'existir el rol: si ja tenen torneigs propis, són d'organitzador.
  if (carregar(CLAU_TORNEIG) || carregarHistorial().length) {
    desar(CLAU_ROL, 'organitzador');
    return 'organitzador';
  }
  return null;
}

function marcarRol(rol) {
  if (rol === 'consulta' && rolDispositiu() === 'organitzador') return;
  desar(CLAU_ROL, rol);
}

function potCrear() {
  return rolDispositiu() !== 'consulta';
}

function carregarHistorial() {
  const h = carregar(CLAU_HISTORIAL);
  return Array.isArray(h) ? h.filter((t) => t?.versio === VERSIO) : [];
}

/** Desa (o actualitza) a l'historial un torneig acabat. */
function arxivar(t) {
  if (!t || !calcular(t).campio) return;
  const h = carregarHistorial().filter((x) => x.creat !== t.creat);
  h.unshift({ ...t, codi: t.codi ?? (mestre ? xarxa?.codi : null) ?? null, acabat: t.acabat ?? Date.now() });
  h.sort((a, b) => b.creat - a.creat);
  desar(CLAU_HISTORIAL, h.slice(0, 100));
}

function dataCurta(ms) {
  return new Date(ms).toLocaleDateString('ca-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Resum d'un torneig acabat per a la llista de l'historial. */
function resumTorneig(t) {
  const c = calcular(t);
  const p = podi(c);
  return { nom: nomTorneig(t), creat: t.creat, equips: t.equips.length, campio: c.nom(p.campio), segon: c.nom(p.segon), tercer: c.nom(p.tercer) };
}

/** Llegeix l'historial compartit de Firebase (en segon pla) i torna a pintar. */
function carregarHistorialXarxa() {
  ui.historial = { estat: 'carregant', llista: ui.historial?.llista ?? [] };
  sincro()
    .then((s) => s.llegirHistorial())
    .then((llista) => (ui.historial = { estat: 'ok', llista }))
    .catch(() => (ui.historial = { estat: 'error', llista: [] }))
    .finally(() => {
      if (ui.pantalla === 'historial' || ui.pantalla === 'inici') pintar();
    });
}

function pantallaHistorial() {
  const estat = ui.historial?.estat ?? 'carregant';
  const deXarxa = estat === 'ok' ? ui.historial.llista : [];
  const codis = new Set(deXarxa.map((r) => r.codi));
  // Torneigs acabats en aquest dispositiu que no són a l'historial compartit (per exemple, jugats sense internet).
  const locals = carregarHistorial()
    .filter((t) => !t.codi || !codis.has(t.codi) || estat !== 'ok')
    .map((t) => ({ ...resumTorneig(t), local: t.creat }));
  const llista = [...deXarxa, ...locals].sort((x, y) => y.creat - x.creat);

  const targeta = (r) => `
    <button class="opcio" data-accio="obrir-historial" ${r.local ? `data-id="${r.local}"` : `data-codi="${escapar(r.codi)}"`}>
      <div class="opcio-titol"><span>${escapar(r.nom)}</span><span class="suau" style="font-size:14px;font-weight:normal">${dataCurta(r.creat)}</span></div>
      <div class="opcio-detall">${r.equips} equips${r.local && estat === 'ok' ? ' · només en aquest dispositiu' : ''}</div>
      <div class="podi-curt">
        ${r.campio ? `<div>🏆 <b>${escapar(r.campio)}</b></div>` : ''}
        ${r.segon ? `<div>🥈 ${escapar(r.segon)}</div>` : ''}
        ${r.tercer ? `<div>🥉 ${escapar(r.tercer)}</div>` : ''}
      </div>
    </button>`;

  let avis = '';
  if (estat === 'carregant') avis = '<p class="suau centre">Carregant…</p>';
  else if (estat === 'error') avis = '<p class="avis centre">Sense connexió: només es mostren els torneigs acabats en aquest dispositiu.</p>';

  return `
    <h1 class="titol">Historial</h1>
    ${avis}
    ${llista.map(targeta).join('')}
    ${estat !== 'carregant' && !llista.length ? '<div class="caixa centre suau">Encara no hi ha cap torneig acabat.</div>' : ''}
    <div class="barra-inferior">
      <button class="btn btn-secundari" data-accio="anar-inici">← Inici</button>
      ${llista.length ? '<button class="btn btn-principal" data-accio="anar-estadistiques">📊 Estadístiques</button>' : ''}
    </div>`;
}

// ---------- Estadístiques ----------

/** Llegeix tots els torneigs acabats (complets) i en calcula les estadístiques. */
async function carregarEstadistiques() {
  ui.estadistiques = { estat: 'carregant', llista: ui.estadistiques?.llista ?? [] };
  const estats = [...carregarHistorial()];
  let parcial = false;
  try {
    const s = await sincro();
    const resums = await s.llegirHistorial();
    const locals = new Set(estats.map((t) => t.codi).filter(Boolean));
    const remots = await Promise.all(
      resums.filter((r) => !locals.has(r.codi)).map((r) => s.llegirEstat(r.codi).catch(() => ((parcial = true), null))),
    );
    estats.push(...remots.filter(Boolean));
  } catch {
    parcial = true;
  }
  ui.estadistiques = { estat: parcial ? 'parcial' : 'ok', llista: estadistiques(estats) };
  if (ui.pantalla === 'estadistiques') pintar();
}

function pantallaEstadistiques() {
  const e = ui.estadistiques ?? { estat: 'carregant', llista: [] };
  let avis = '';
  if (e.estat === 'carregant') avis = '<p class="suau centre">Carregant tots els torneigs…</p>';
  else if (e.estat === 'parcial') avis = '<p class="avis centre">Sense connexió: només es compten els torneigs guardats en aquest dispositiu.</p>';
  const files = e.llista
    .map(
      (f, i) => `
      <tr data-accio="fitxa-equip" data-i="${i}">
        <td>${i + 1}</td>
        <td class="equip">${escapar(f.nom)}</td>
        <td>${f.titols ? `<b class="or">${f.titols}</b>` : '0'}</td>
        <td>${f.finals}</td>
        <td>${f.torneigs}</td>
        <td>${f.jugats}</td>
        <td>${f.percentatge}%</td>
      </tr>`,
    )
    .join('');
  return `
    <h1 class="titol">📊 Estadístiques</h1>
    ${avis}
    ${
      e.llista.length
        ? `<div class="taula-grup taula-estadistiques">
            <table>
              <thead><tr><th>#</th><th style="text-align:left">Equip</th><th title="Títols">🏆</th><th>Finals</th><th>Torn.</th><th>PJ</th><th>% vict.</th></tr></thead>
              <tbody>${files}</tbody>
            </table>
          </div>
          <p class="suau" style="font-size:13px">Toca un equip per veure'n el palmarès. Els equips es reconeixen pel nom: cal escriure'l igual a cada torneig.</p>`
        : e.estat === 'carregant'
          ? ''
          : '<div class="caixa centre suau">Encara no hi ha cap torneig acabat.</div>'
    }
    <div class="barra-inferior">
      <button class="btn btn-secundari" data-accio="anar-inici">← Inici</button>
    </div>`;
}

function modalFitxaEquip(f) {
  const icona = { Campió: '🏆', Finalista: '🥈', '3r lloc': '🥉' };
  obrirModal(`
    <h2>${escapar(f.nom)}</h2>
    <div class="fitxa-xifres">
      <div><b>${f.titols}</b>títols</div>
      <div><b>${f.finals}</b>finals</div>
      <div><b>${f.podis}</b>podis</div>
      <div><b>${f.torneigs}</b>torneigs</div>
    </div>
    <p class="suau centre" style="margin:6px 0 12px">${f.guanyats} guanyats · ${f.perduts} perduts (${f.percentatge}%) · gols ${f.golsFavor}-${f.golsContra}</p>
    <ul class="llista-historial">
      ${f.palmares.map((p) => `<li><span>${escapar(p.torneig)}<br><small class="suau">${dataCurta(p.creat)}</small></span><span>${icona[p.resultat] ?? ''} ${escapar(p.resultat)}</span></li>`).join('')}
    </ul>`);
}

function obrirHistorial(id) {
  const t = carregarHistorial().find((x) => String(x.creat) === String(id));
  if (!t) return;
  vistaHistorial = { id: t.creat };
  mestre = false;
  torneig = t;
  ui.pantalla = 'joc';
  ui.pestanya = 'partits';
  window.scrollTo(0, 0);
}

/** Esborra de l'historial el torneig que s'està mirant (el compartit demana ser-ne el màster o el PIN). */
async function esborrarDeLHistorial() {
  if (!potCrear()) return;
  const codi = consulta?.origen === 'historial' ? consulta.codi : torneig?.codi ?? null;
  const creat = torneig?.creat;
  if (!(await confirmar("Vols esborrar aquest torneig de l'historial? Deixarà de sortir a tots els dispositius.", { icona: '🗑', titol: "Esborrar de l'historial", acceptar: 'Esborrar', perill: true }))) return;
  if (codi) {
    try {
      const s = await sincro();
      if (!(await s.socMestre(codi))) {
        const pin = await demanarPin('Per esborrar-lo cal el PIN de màster del torneig.');
        if (!pin) return;
        await s.ferMeMestre(codi, pin.trim());
      }
      await s.esborrarResum(codi);
    } catch (error) {
      avisar(error?.message === 'El PIN no és correcte.' ? error.message : "No s'ha pogut esborrar. Comprova la connexió.", { icona: '⚠️' });
      return;
    }
  }
  desar(CLAU_HISTORIAL, carregarHistorial().filter((t) => t.creat !== creat && (!codi || t.codi !== codi)));
  tancarModal();
  sortirModeLectura();
  ui.pantalla = 'historial';
  carregarHistorialXarxa();
  pintar();
}

function sortirHistorial() {
  vistaHistorial = null;
  mestre = true;
  torneig = carregarTorneigLocal();
  xarxa = torneig ? carregar(CLAU_XARXA) ?? null : null;
}

/** Torna al torneig propi des del mode consulta o des de l'historial. */
function sortirModeLectura() {
  if (consulta) sortirConsulta();
  if (vistaHistorial) sortirHistorial();
}

// ---------- Xarxa ----------

/** El màster envia l'estat als altres dispositius (si encara no té codi, el demana). */
async function publicar() {
  if (!mestre || !torneig) return;
  try {
    const s = await sincro();
    if (!xarxa) {
      const creat = torneig.creat;
      registrant ??= s
        .registrar(torneig)
        .then((r) => {
          if (torneig?.creat !== creat || !mestre) return; // s'ha canviat de torneig mentrestant
          xarxa = r;
          desar(CLAU_XARXA, xarxa);
          vigilarMestre();
          actualitzarIndicadorXarxa();
        })
        .finally(() => (registrant = null));
      await registrant;
    }
    if (xarxa && mestre && torneig) {
      await s.publicar(xarxa.codi, torneig);
      if (!calcular(torneig).campio) {
        await s.publicarEnJoc(xarxa.codi, { nom: nomTorneig(torneig), creat: torneig.creat, equips: torneig.equips.length });
      } else {
        const resum = resumTorneig(torneig);
        const clau = xarxa.codi + JSON.stringify(resum);
        if (clau !== ultimResum) {
          await s.publicarResum(xarxa.codi, resum);
          ultimResum = clau;
          arxivar(torneig); // per guardar-hi el codi
        }
      }
    }
  } catch (error) {
    console.warn('No s\'ha pogut enviar el torneig:', error);
  }
}

let registrant = null;
let ultimResum = null;
let deixarDeVigilar = null;

/** Si un altre dispositiu passa a ser el màster (amb el PIN), aquest passa a mode consulta. */
async function vigilarMestre() {
  deixarDeVigilar?.();
  deixarDeVigilar = null;
  if (!xarxa) return;
  const codi = xarxa.codi;
  const s = await sincro();
  deixarDeVigilar = s.seguir(codi, {
    onEstat: () => {},
    onMestre: (soc) => {
      if (soc === false && mestre && xarxa?.codi === codi) {
        deixarDeVigilar?.();
        deixarDeVigilar = null;
        torneig = null;
        xarxa = null;
        desar(CLAU_TORNEIG, null);
        desar(CLAU_XARXA, null);
        entrarConsulta(codi);
        avisar('Un altre dispositiu ara és el màster del torneig. Aquest passa a mode consulta.', { icona: '🔑' });
      }
    },
    onError: (e) => console.warn(e),
  });
}

function entrarConsulta(codi, origen = null) {
  consulta?.aturar?.();
  tancarModal();
  mestre = false;
  torneig = null;
  consulta = { codi, estat: 'connectant', origen };
  if (origen !== 'historial') marcarRol('consulta');
  ui.pantalla = 'joc';
  ui.campioMostrat = undefined;
  pintar();
  sincro()
    .then((s) => {
      if (consulta?.codi !== codi) return;
      consulta.aturar = s.seguir(codi, {
        onEstat: (estat) => {
          if (consulta?.codi !== codi) return;
          consulta.estat = estat ? 'ok' : 'no-trobat';
          torneig = estat;
          if (estat) {
            const campio = calcular(estat).campio;
            if (ui.campioMostrat !== undefined && campio && campio !== ui.campioMostrat) {
              ui.pantalla = 'campio';
            }
            ui.campioMostrat = campio;
          }
          if (!estat && ui.pantalla === 'campio') ui.pantalla = 'joc';
          if (modal.hidden) pintar();
        },
        onError: () => {
          if (consulta?.codi !== codi) return;
          consulta.estat = 'error';
          pintar();
        },
      });
    })
    .catch(() => {
      if (consulta?.codi !== codi) return;
      consulta.estat = 'error';
      pintar();
    });
}

function sortirConsulta() {
  consulta?.aturar?.();
  consulta = null;
  mestre = true;
  torneig = carregarTorneigLocal();
  xarxa = torneig ? carregar(CLAU_XARXA) ?? null : null;
  history.replaceState(null, '', location.pathname);
}

function enllacConsulta(codi) {
  return `${location.origin}${location.pathname}?t=${codi}`;
}

function actualitzarIndicadorXarxa() {
  const el = document.getElementById('estat-xarxa');
  if (el) el.outerHTML = indicadorXarxa();
}

function indicadorXarxa() {
  if (vistaHistorial) return `<span id="estat-xarxa" class="xarxa">📜 Historial · ${dataCurta(torneig.creat)}</span>`;
  if (consulta?.origen === 'historial') return `<span id="estat-xarxa" class="xarxa">📜 Historial · ${dataCurta(torneig.creat)} · Codi <b>${consulta.codi}</b></span>`;
  if (mestre && !xarxa) return `<span id="estat-xarxa" class="xarxa off">Només en aquest dispositiu</span>`;
  const codi = mestre ? xarxa.codi : consulta?.codi;
  const estat = ui.enLinia === false ? '<span class="off">● Sense connexió</span>' : '<span class="on">● En línia</span>';
  return `<span id="estat-xarxa" class="xarxa">${mestre ? 'Màster' : '👀 Consulta'} · Codi <b>${codi}</b> · ${estat}</span>`;
}

function desarEsborrany() {
  desar(CLAU_ESBORRANY, esborrany);
}

// ---------- Pintar ----------

function tancarQuadreComplet() {
  ui.quadreComplet = false;
  document.body.classList.remove('sense-scroll');
  try {
    screen.orientation?.unlock?.();
  } catch {}
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  if (esNatiu) pantallaCompleta(false);
}

/** A pantalla completa el quadre s'amplia perquè ompli tota la pantalla. */
function ajustarQuadreComplet() {
  const complet = app.querySelector('.quadre-complet');
  const tot = complet?.querySelector('.qd-tot');
  const scroll = complet?.querySelector('.quadre-scroll');
  if (!tot || !scroll) return;
  tot.style.zoom = '';
  scroll.style.removeProperty('--col');
  tot.querySelector('.quadre-arbre')?.style.removeProperty('min-height');
  const ampleDisponible = complet.clientWidth - 24;
  const mida = () => tot.getBoundingClientRect();
  const dalt = mida().top - complet.getBoundingClientRect().top + complet.scrollTop;
  const altDisponible = complet.clientHeight - dalt - 16;
  const n = Number(scroll.style.getPropertyValue('--n')) || 3;
  const g = Number(scroll.style.getPropertyValue('--g')) || 0;
  let col = 196;
  let factor = 1;
  // A les pantalles grans els noms van en una sola línia: les columnes s'eixamplen el que calgui.
  complet.classList.toggle('una-linia', ampleDisponible >= 900);
  if (ampleDisponible >= 900) {
    let falta = 0;
    for (const fila of tot.querySelectorAll('.qd-fila')) {
      const f = fila.scrollWidth - fila.clientWidth;
      falta = Math.max(falta, fila.closest('.qd-col-grups') ? f / 1.1 : f);
    }
    if (falta > 0) {
      col += Math.ceil(falta) + 2;
      scroll.style.setProperty('--col', `${col}px`);
    }
  }
  // S'amplia fins a omplir l'alçada; si encara sobra amplada, les columnes s'eixamplen
  // (els noms ja no han de fer dues línies) i es torna a calcular.
  for (let i = 0; i < 3; i++) {
    const caixa = mida();
    if (!caixa.width || !caixa.height) return;
    factor = Math.max(1, Math.min(3, ampleDisponible / caixa.width, altDisponible / caixa.height));
    const sobra = ampleDisponible / factor - caixa.width;
    if (sobra < 4) break;
    col = Math.min(420, col + sobra / (n + g * 1.1));
    scroll.style.setProperty('--col', `${col.toFixed(1)}px`);
  }
  const caixa = mida();
  factor = Math.max(1, Math.min(3, ampleDisponible / caixa.width, altDisponible / caixa.height));
  // Si sobra alçada, l'arbre s'estira perquè ocupi tota la pantalla.
  const arbreEl = tot.querySelector('.quadre-arbre');
  const sobraAlt = altDisponible / factor - caixa.height;
  if (arbreEl && sobraAlt > 8) arbreEl.style.minHeight = `${arbreEl.getBoundingClientRect().height + sobraAlt - 4}px`;
  tot.style.zoom = factor.toFixed(3);
}
addEventListener('resize', () => {
  ajustarQuadreComplet();
  ajustarTV();
});
// Quan acaben de carregar les lletres, les mides canvien: es torna a ajustar.
document.fonts?.ready.then(() => {
  ajustarQuadreComplet();
  ajustarTV();
});

// Si es surt de la pantalla completa amb el botó enrere del mòbil, es tanca el quadre.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && ui.quadreComplet) {
    tancarQuadreComplet();
    pintar();
  }
});

// ---------- Pantalla sempre encesa (mentre es veu un torneig en joc) ----------

let bloqueigPantalla = null;
let encesaNatiu = false;

async function mantenirPantallaEncesa() {
  const cal = ui.pantalla === 'joc' && torneig && document.visibilityState === 'visible' && !calcular(torneig).campio;
  if (esNatiu) {
    if (cal !== encesaNatiu) pantallaEncesa((encesaNatiu = cal));
    return;
  }
  try {
    if (cal && !bloqueigPantalla && navigator.wakeLock) {
      bloqueigPantalla = await navigator.wakeLock.request('screen');
      bloqueigPantalla.addEventListener('release', () => (bloqueigPantalla = null));
    } else if (!cal && bloqueigPantalla) {
      await bloqueigPantalla.release();
      bloqueigPantalla = null;
    }
  } catch {
    bloqueigPantalla = null; // el navegador no ho permet ara (per exemple, sense bateria)
  }
}
// En tornar a l'app el navegador allibera el bloqueig: es torna a demanar.
document.addEventListener('visibilitychange', () => mantenirPantallaEncesa());

// ---------- Instal·lar com a app ----------

let promptInstallacio = null;
const esApp = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();
  promptInstallacio = ev;
  if (ui.pantalla === 'inici') pintar();
});
window.addEventListener('appinstalled', () => {
  promptInstallacio = null;
  if (ui.pantalla === 'inici') pintar();
});

function botoInstallar() {
  if (esApp() || esNatiu) return '';
  if (promptInstallacio || esIOS()) return '<button class="btn-text boto-installar" data-accio="installar">📲 Instal·lar l\'app en aquest dispositiu</button>';
  return '';
}

function pintar() {
  if (arrossegament) return; // es torna a pintar en deixar anar el partit
  // Es manté on s'havia desplaçat el quadre (es torna a pintar quan arriben resultats).
  const scrolls = [...app.querySelectorAll('.quadre-scroll')].map((e) => [e.scrollLeft, e.scrollTop]);
  const complet = app.querySelector('.quadre-complet');
  const scrollComplet = complet ? [complet.scrollLeft, complet.scrollTop] : null;
  // Es conserva el que s'ha escrit a les caselles de gols i encara no s'ha desat.
  const escrits = new Map(
    [...app.querySelectorAll('.gols')]
      .filter((e) => e.value !== '')
      .map((e) => [`${e.closest('.partit')?.dataset.partit}|${e.dataset.i}|${e.dataset.costat}`, e.value]),
  );
  if (!potCrear() && ['inscripcions', 'opcions'].includes(ui.pantalla)) ui.pantalla = 'inici';
  document.body.classList.toggle('en-joc', ui.pantalla === 'joc' || ui.pantalla === 'campio');
  document.body.classList.toggle('ample', ['joc', 'campio'].includes(ui.pantalla) && !!torneig && esPantallaAmple());
  document.body.classList.toggle('mode-tv', ['joc', 'campio'].includes(ui.pantalla) && !!torneig && esModeTV());
  const pantalles = { inici: pantallaInici, seguir: pantallaSeguir, historial: pantallaHistorial, estadistiques: pantallaEstadistiques, inscripcions: pantallaInscripcions, opcions: pantallaOpcions, joc: pantallaJoc, campio: pantallaCampio };
  app.innerHTML = iconitzar(pantalles[ui.pantalla]());
  app.querySelectorAll('.quadre-scroll').forEach((e, i) => scrolls[i] && ([e.scrollLeft, e.scrollTop] = scrolls[i]));
  if (!ui.oblidarEscrits) {
    for (const e of app.querySelectorAll('.gols')) {
      const valor = escrits.get(`${e.closest('.partit')?.dataset.partit}|${e.dataset.i}|${e.dataset.costat}`);
      if (valor !== undefined && e.value === '' && !e.readOnly) e.value = valor;
    }
  }
  ui.oblidarEscrits = false;
  mantenirPantallaEncesa();
  const nouComplet = app.querySelector('.quadre-complet');
  if (nouComplet && scrollComplet) [nouComplet.scrollLeft, nouComplet.scrollTop] = scrollComplet;
  if (!nouComplet && ui.quadreComplet && ui.pantalla !== 'joc') tancarQuadreComplet();
  ajustarQuadreComplet();
  ajustarTV();
  if (ui.pantalla === 'inscripcions') actualitzarComptador();
  actualitzarCelebracio();
}

// Torneigs en joc ara mateix (per seguir-los des de l'inici): { estat, llista, quan }
let enJoc = null;

function carregarEnJoc() {
  if (enJoc?.estat === 'carregant' || (enJoc && Date.now() - enJoc.quan < 20000)) return;
  enJoc = { estat: 'carregant', llista: enJoc?.llista ?? [], quan: Date.now() };
  sincro()
    .then((s) => s.llegirEnJoc())
    .then((llista) => (enJoc = { estat: 'ok', llista, quan: Date.now() }))
    .catch(() => (enJoc = { estat: 'error', llista: [], quan: Date.now() }))
    .finally(() => ui.pantalla === 'inici' && pintar());
}

function botonsSeguir(principal) {
  const classe = `btn ${principal ? 'btn-principal' : 'btn-secundari'}`;
  if (!enJoc || enJoc.estat === 'carregant') return '<p class="suau centre buscant">Buscant torneigs en joc…</p>';
  // Sense connexió no se sap: es deixa entrar el codi a mà.
  if (enJoc.estat === 'error') return `<button class="${classe}" data-accio="anar-seguir">👀 Seguir un torneig</button>`;
  const altres = enJoc.llista.filter((r) => r.codi !== xarxa?.codi || !torneig);
  if (!altres.length) return '';
  return altres
    .map((r) => `<button class="${classe} btn-seguir" data-accio="seguir-codi" data-codi="${escapar(r.codi)}">👀 Seguir en directe<small>${escapar(r.nom)}</small></button>`)
    .join('');
}

function pantallaInici() {
  carregarEnJoc();
  if (!ui.historial) carregarHistorialXarxa();
  let enJocAqui = '';
  if (torneig) {
    const c = calcular(torneig);
    const { fases, ara } = progresFases(c);
    const estat = c.campio ? `🏆 ${escapar(c.nom(c.campio))}` : ara >= 0 ? nomFaseCurt(fases[ara].fase) : '';
    enJocAqui = `
      <div class="caixa ara inici-torneig">
        <div class="etiqueta-ara">${c.campio ? 'Acabat' : '● En joc'}</div>
        <div class="inici-torneig-nom">${escapar(nomTorneig(torneig))}</div>
        <div class="suau">${torneig.equips.length} equips${estat ? ` · ${estat}` : ''}</div>
        ${barraProgres(c, { text: false })}
        <button class="btn btn-principal" data-accio="continuar">▶ Continuar</button>
      </div>`;
  }
  const seguir = botonsSeguir(!potCrear() && !torneig);
  return `
    <div class="inici inici-nou">
      <div class="inici-cap">
        <img src="icon-192.png?v=5" alt="" width="104" height="104">
        <h1>Torneig de Futbolí</h1>
        <div class="inici-lloc">La Sitgetana</div>
      </div>
      ${enJocAqui}
      ${seguir}
      ${
        potCrear()
          ? `<button class="boto-crear ${torneig ? 'secundari' : ''}" data-accio="crear">
              <span class="bc-icona"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>
              <span class="bc-text"><b>Crear torneig</b><small>Inscriu els equips i tria el format</small></span>
              <svg class="bc-fletxa" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>
            </button>`
          : ''
      }
      <nav class="inici-menu">
        <button data-accio="anar-historial">
          <span class="im-icona"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 7v5l3 2"/></svg></span>
          <span class="im-text"><b>Historial</b><small>Torneigs jugats</small></span>
        </button>
        <button data-accio="anar-estadistiques">
          <span class="im-icona"><svg viewBox="0 0 24 24"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg></span>
          <span class="im-text"><b>Estadístiques</b><small>Rànquing d'equips</small></span>
        </button>
      </nav>
      ${botoInstallar()}
      ${potCrear() ? '' : `<p class="suau nota-consulta">${enJoc?.estat === 'ok' && !seguir ? 'Ara no hi ha cap torneig en joc.<br>' : ''}📱 Aquest dispositiu és de consulta: els torneigs es creen des del dispositiu màster.</p>`}
    </div>`;
}

function pantallaSeguir() {
  return `
    <div class="inici">
      <div class="caixa">
        <h1>👀 Seguir un torneig</h1>
        <p class="suau">Escriu el codi que surt al dispositiu màster (o escaneja el seu codi QR amb la càmera).</p>
        <input id="codi-seguir" class="camp-codi" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODI">
        <div class="error" id="error-seguir"></div>
        <button class="btn btn-principal" data-accio="seguir">Seguir</button>
        <button class="btn btn-secundari" data-accio="anar-inici">← Inici</button>
      </div>
    </div>`;
}

function pantallaEsperaConsulta() {
  const textos = {
    connectant: 'Connectant…',
    'no-trobat': `No s'ha trobat cap torneig amb el codi <b>${escapar(consulta.codi)}</b>.`,
    error: "No s'ha pogut connectar. Comprova la connexió a internet.",
  };
  return `
    <div class="inici">
      <div class="caixa">
        <h1>👀 Torneig ${escapar(consulta.codi)}</h1>
        <p>${textos[consulta.estat] ?? textos.connectant}</p>
        <button class="btn btn-secundari" data-accio="anar-inici">← Inici</button>
      </div>
    </div>`;
}

function pantallaInscripcions() {
  return `
    <h1 class="titol">Inscripcions</h1>
    <div class="caixa">
      <label class="etiqueta-camp" for="nom-torneig">Nom del torneig</label>
      <input id="nom-torneig" class="camp-text" maxlength="60" autocomplete="off" autocapitalize="sentences" placeholder="Per exemple: Torneig de Nadal" value="${escapar(esborrany.nom)}">
      <label class="etiqueta-camp" for="equips">Equips</label>
      <textarea id="equips" placeholder="Escriu un equip per línia…" autocomplete="off" autocapitalize="words">${escapar(esborrany.text)}</textarea>
      <div class="comptador" id="comptador"></div>
      <div class="avis" id="avis-equips"></div>
    </div>
    <div class="barra-inferior">
      <button class="btn btn-secundari" data-accio="anar-inici">← Inici</button>
      <button class="btn btn-principal" data-accio="veure-opcions" id="btn-opcions">Veure opcions →</button>
    </div>`;
}

function actualitzarComptador() {
  const noms = llegirEquips(esborrany.text);
  const repetits = nomsRepetits(noms);
  document.getElementById('comptador').textContent = `Equips: ${noms.length}`;
  let avis = '';
  if (repetits.length) avis = `Hi ha noms repetits: ${repetits.join(', ')}. Cada equip ha de tenir un nom diferent.`;
  else if (noms.length > 0 && noms.length < 3) avis = 'Calen com a mínim 3 equips.';
  document.getElementById('avis-equips').textContent = avis;
  if (!avis && noms.length >= 3 && !esborrany.nom.trim()) avis = 'Escriu el nom del torneig.';
  document.getElementById('avis-equips').textContent = avis;
  document.getElementById('btn-opcions').disabled = noms.length < 3 || repetits.length > 0 || !esborrany.nom.trim();
}

function llistaOpcions() {
  const noms = llegirEquips(esborrany.text);
  return opcions(noms.length, esborrany.millorDe, esborrany.tercerLloc, esborrany.config);
}

const ETIQUETA_ESTAT = { ok: `${icEmoji('✅')} Hi cap`, just: `${icEmoji('⚠️')} Just`, no: `${icEmoji('❌')} No hi cap` };

function pantallaOpcions() {
  const noms = llegirEquips(esborrany.text);
  const llista = llistaOpcions();
  const fases = new Set(generarFormats(noms.length).flatMap(fasesDelFormat));
  const triada = llista.find((o) => o.format.id === ui.formatTriat);
  const cfg = esborrany.config;
  const horesOpcions = [];
  for (let m = 120; m <= 480; m += 30) horesOpcions.push(m);
  if (!horesOpcions.includes(cfg.tempsDisponible)) horesOpcions.push(cfg.tempsDisponible);

  // Durada curta per a les caselles: «3h45», «50 min».
  const duradaCurta = (min) => {
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    return h ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`;
  };
  const NOM_CURT = { grups: 'Grups', vuitens: 'Vuitens', quarts: 'Quarts', semis: 'Semis', final: 'Final' };
  const targeta = (o) => {
    const fi = formatHora(new Date(Date.now() + o.temps.esperat * 60000));
    const triada = o.format.id === ui.formatTriat;
    const nom = o.titol.split(' → ')[0];
    const fasesFormat = fasesDelFormat(o.format);
    const pastilles = fasesFormat
      .map((f, i) => {
        const text = f === 'grups' && o.format.grups?.length === 1 ? 'Lliga' : NOM_CURT[f] ?? (i === 0 ? 'Ronda prèvia' : f);
        const md3 = esborrany.millorDe[f] === 3;
        return `<span class="of-fase ${f === 'final' ? 'final' : ''} ${md3 ? 'md3' : ''}">${text}${md3 ? '<i class="of-md3" title="Al millor de 3 partides">×3</i>' : ''}</span>`;
      })
      .join('<span class="of-uneix"></span>');
    const fasesMd3 = fasesFormat.filter((f) => esborrany.millorDe[f] === 3).map((f) => NOM_FASE[f].toLowerCase());
    const liniaMd3 = fasesMd3.length
      ? `<div class="of-md3-linia"><i class="of-md3">×3</i>Al millor de 3 partides: <b>${fasesMd3.length === fasesFormat.length ? 'tot el torneig' : escapar(fasesMd3.join(', ').replace(/, ([^,]*)$/, ' i $1'))}</b></div>`
      : '';
    const pitjor = o.temps.pitjor > o.temps.esperat ? `fins a ${duradaCurta(o.temps.pitjor)}` : 'durada';
    return `
      <button class="opcio of ${triada ? 'triada' : ''} ${o.estat === 'no' ? 'no' : ''}" data-accio="triar-format" data-id="${o.format.id}" ${o.estat === 'no' ? 'disabled' : ''}>
        <div class="of-cap">
          <span class="of-nom">${escapar(nom)}</span>
          <span class="estat ${o.estat}">${ETIQUETA_ESTAT[o.estat]}</span>
        </div>
        <div class="of-fases">${pastilles}</div>
        ${liniaMd3}
        <div class="of-detall">${escapar(o.detall)}</div>
        <div class="of-xifres">
          <span><b>${o.total}</b><small>partits</small></span>
          <span><b>${o.minimPerEquip}</b><small>mín./equip</small></span>
          <span><b>${duradaCurta(o.temps.esperat)}</b><small>${pitjor}</small></span>
          <span><b>${fi}</b><small>hora de fi</small></span>
        </div>
        ${
          o.estat === 'no'
            ? ''
            : `<div class="of-peu">
          <span class="opcio-veure" role="button" tabindex="0" data-accio="previsualitzar" data-id="${o.format.id}">${ic('ull')}Veure el quadre</span>
          <span class="of-tria">${triada ? `${ic('check')}Triat` : '<i class="of-radio"></i>Triar'}</span>
        </div>`
        }
      </button>`;
  };
  const possibles = llista.filter((o) => o.estat !== 'no');
  const impossibles = llista.filter((o) => o.estat === 'no');

  return `
    <h1 class="titol">Format</h1>
    <div class="caixa">
      <div class="config">
        <div class="camp">
          <label for="cfg-temps">Temps disponible</label>
          <select id="cfg-temps" data-camp="tempsDisponible">
            ${horesOpcions.sort((a, b) => a - b).map((m) => `<option value="${m}" ${m === cfg.tempsDisponible ? 'selected' : ''}>${formatDurada(m)}</option>`).join('')}
          </select>
        </div>
        <div class="camp">
          <label for="cfg-partida">Minuts per partida</label>
          <input id="cfg-partida" type="number" inputmode="numeric" min="2" max="20" data-camp="minutsPartida" value="${cfg.minutsPartida}">
        </div>
        <div class="camp">
          <label for="cfg-canvi">Minuts entre partits</label>
          <input id="cfg-canvi" type="number" inputmode="numeric" min="0" max="10" data-camp="minutsCanvi" value="${cfg.minutsCanvi}">
        </div>
      </div>
      <div class="subtitol">Partides per enfrontament</div>
      <div class="xips">
        ${FASES_CONFIGURABLES.filter((f) => fases.has(f))
          .map((f) => `<button class="xip ${esborrany.millorDe[f] === 3 ? 'actiu' : ''}" data-accio="millor-de" data-fase="${f}">${NOM_FASE[f]}: <span class="xip-valor">${esborrany.millorDe[f] === 3 ? 'al millor de 3' : '1 partida'}</span></button>`)
          .join('')}
      </div>
      <label class="check"><input type="checkbox" data-camp="tercerLloc" ${esborrany.tercerLloc ? 'checked' : ''}> Partit pel 3r i 4t lloc (quan hi ha semifinals)</label>
    </div>

    <div class="subtitol">${noms.length} equips · tria com jugar</div>
    ${possibles.map(targeta).join('')}
    ${impossibles.length ? `<details class="no-caben"><summary>No hi caben (${impossibles.length})</summary>${impossibles.map(targeta).join('')}</details>` : ''}

    <div class="barra-inferior">
      <button class="btn btn-secundari" data-accio="anar-inscripcions">← Equips</button>
      <button class="btn btn-principal" data-accio="comencar" ${triada && triada.estat !== 'no' ? '' : 'disabled'}>🎲 Sortejar i començar</button>
    </div>`;
}

// ---------- Joc ----------

function nomFase(p) {
  if (p.fase === 'grups') return `Grup ${LLETRES_GRUP[p.grup]}`;
  return NOM_FASE[p.fase] ?? p.fase;
}

function enllacEquip(c, id, classe = '') {
  return `<button class="enllac-equip ${classe}" data-accio="historial" data-equip="${id}">${escapar(c.nom(id))}</button>`;
}

function marcador(p) {
  if (!p.partides.length) return 'vs';
  if (p.millorDe === 1) return `${p.partides[0][0]}-${p.partides[0][1]}`;
  return `${p.resum.guanyadesA}-${p.resum.guanyadesB}`;
}

// ---------- Marcador en directe ----------
// torneig.enDirecte = { id, partides: [[a, b], ...] acabades, a, b }: gols de la partida que s'està jugant.

function directeDe(p) {
  const d = torneig?.enDirecte;
  return d && d.id === p.id && !p.acabat ? { partides: d.partides ?? [], a: d.a ?? 0, b: d.b ?? 0 } : null;
}

function blocDirecte(c, p) {
  const d = directeDe(p) ?? { partides: [], a: 0, b: 0 };
  const resum = resumEnfrontament(d.partides, p.millorDe);
  const acabat = !!resum.guanyador;
  const numPartida = d.partides.length + 1;
  const titol = acabat
    ? `Enfrontament acabat${mestre ? ': prem Desar' : ''}`
    : p.millorDe > 1
      ? `Partida ${numPartida} · partides ${resum.guanyadesA}-${resum.guanyadesB}`
      : '';
  // Animació quan puja un gol (també als dispositius de consulta).
  const anim = (costat, valor) => {
    const clau = `${p.id}|${d.partides.length}|${costat}`;
    const abans = darrersGols.get(clau);
    darrersGols.set(clau, valor);
    return abans !== undefined && valor > abans ? 'gol' : '';
  };
  const gols = (costat, valor) =>
    mestre
      ? `<div class="dir-equip">
          <span class="dir-gols ${anim(costat, valor)}">${valor}</span>
          <div class="dir-botons">
            <button class="dir-boto" data-accio="gol" data-costat="${costat}" data-dir="-1" ${acabat ? 'disabled' : ''} aria-label="Treure gol">−</button>
            <button class="dir-boto mes" data-accio="gol" data-costat="${costat}" data-dir="1" ${acabat || d.a + d.b >= GOLS_PARTIDA ? 'disabled' : ''} aria-label="Gol">+</button>
          </div>
        </div>`
      : `<div class="dir-equip"><span class="dir-gols ${anim(costat, valor)}">${valor}</span></div>`;
  // Al millor de 3: totes les partides, les jugades amb el resultat i la que es juga ara.
  // El màster ja veu el resultat de cada partida a les caselles P1, P2, P3: només surt als de consulta.
  let anteriors = '';
  if (p.millorDe > 1 && !mestre) {
    const caselles = d.partides.map(
      ([a, b], i) => `
        <div class="dir-partida">
          <span class="dir-partida-num">Partida ${i + 1}</span>
          <span class="dir-partida-res"><b class="${a > b ? 'guanya' : ''}">${a}</b> – <b class="${b > a ? 'guanya' : ''}">${b}</b></span>
          <span class="dir-partida-guanyador">${escapar(c.nom(a > b ? p.a : p.b))}</span>
        </div>`,
    );
    if (!acabat) caselles.push(`<div class="dir-partida ara"><span class="dir-partida-num">Partida ${numPartida}</span><span class="dir-partida-res">${d.a} – ${d.b}</span><span class="dir-partida-guanyador">en joc</span></div>`);
    anteriors = `<div class="dir-partides">${caselles.join('')}</div>`;
  }
  const enMarxa = d.a + d.b > 0 || d.partides.length;
  if (!mestre && !enMarxa) return '';
  return `
    <div class="directe ${enMarxa ? 'en-marxa' : ''}">
      <div class="dir-titol">${enMarxa ? '<span class="dir-viu"><span class="punt-viu"></span> En directe</span>' : '⚽ Marcador'}${titol ? ` · ${titol}` : ''}</div>
      ${acabat ? '' : `<div class="dir-marcador">${gols('a', d.a)}<span class="dir-sep">–</span>${gols('b', d.b)}</div>`}
      ${anteriors}
      ${acabat ? `<div class="dir-guanyador"><span class="dir-guanyador-etiqueta">🏆 Guanya l'enfrontament</span><span class="dir-guanyador-nom">${escapar(c.nom(resum.guanyador === 'a' ? p.a : p.b))}</span><span class="dir-guanyador-res">${resum.guanyador === 'a' ? `${resum.guanyadesA}-${resum.guanyadesB}` : `${resum.guanyadesB}-${resum.guanyadesA}`} en partides</span></div>` : ''}
    </div>`;
}

function targetaPartit(c, p, { movible = false } = {}) {
  const costat = (id, etiqueta) =>
    id
      ? `<span class="nom ${p.guanyador === id ? 'guanyador' : ''}">${enllacEquip(c, id)}</span>`
      : `<span class="nom pendent">${escapar(etiqueta ?? 'Per decidir')}</span>`;
  const editable = mestre && p.a && p.b && (!p.acabat || ui.editant.has(p.id));
  let cos = '';
  if (editable) {
    let files = '';
    const directe = c.ara === p ? directeDe(p) : null;
    // Al partit que es juga, les caselles només informen: s'omplen amb el marcador en directe (+ i −).
    // Per corregir un resultat ja desat hi ha «Modificar».
    const nomesLectura = c.ara === p && !ui.editant.has(p.id);
    for (let i = 0; i < p.millorDe; i++) {
      const [ga, gb] = p.partides[i] ?? directe?.partides[i] ?? ['', ''];
      const camp = (valor, costat) =>
        `<input class="gols ${nomesLectura ? 'nomes-lectura' : ''}" type="number" inputmode="numeric" min="0" max="11" data-i="${i}" data-costat="${costat}" value="${valor}" aria-label="Gols" ${nomesLectura ? 'readonly tabindex="-1"' : ''}>`;
      files += `
        <div class="fila-partida" data-fila="${i}">
          <span class="num">${p.millorDe > 1 ? `P${i + 1}${i === 2 ? '<br><small>si cal</small>' : ''}` : ''}</span>
          ${camp(ga, 0)}<span class="separador">–</span>${camp(gb, 1)}<span></span>
        </div>`;
    }
    cos = `
      ${c.ara === p && !ui.editant.has(p.id) ? blocDirecte(c, p) : ''}
      <div class="files-partides">${files}</div>
      <div class="error"></div>
      <div class="partit-botons">
        ${ui.editant.has(p.id) ? '<button class="btn btn-secundari btn-petit" data-accio="cancellar">Cancel·lar</button>' : ''}
        <button class="btn btn-principal btn-petit" data-accio="desar-partit">✔ Desar</button>
      </div>
      ${p.partides.length ? '<div class="partit-accions"><button class="btn-text" data-accio="esborrar">Esborrar resultat</button></div>' : ''}`;
  } else {
    if (c.ara === p) cos += blocDirecte(c, p);
    if (p.millorDe > 1 && p.partides.length) {
      cos += `<div class="detall-partides">${p.partides.map(([a, b]) => `${a}-${b}`).join(' · ')}</div>`;
    }
    if (mestre && p.acabat) {
      cos += `
        <div class="partit-botons">
          <button class="btn btn-secundari btn-petit" data-accio="modificar">✏️ Modificar</button>
          <button class="btn btn-secundari btn-petit btn-perill" data-accio="esborrar">🗑 Eliminar</button>
        </div>`;
    }
  }
  const nou = !elementsVistos.has(p.id);
  elementsVistos.add(p.id);
  return `
    <div class="partit ${p.acabat ? 'acabat' : ''} ${movible ? 'movible' : ''} ${nou ? 'entra' : ''}" data-partit="${p.id}">
      <div class="partit-cap"><span>${movible ? '<span class="nansa" title="Arrossega per canviar l\'ordre" aria-label="Arrossega per canviar l\'ordre">⠿</span>' : ''}<span class="fase-nom">${nomFase(p)}</span>${p.millorDe > 1 ? '<span class="fase-millor">al millor de 3</span>' : ''}</span><span>${p.acabat ? '✔ Jugat' : ''}</span></div>
      <div class="partit-equips">${costat(p.a, p.etiquetaA)}<span class="marcador">${marcador(p)}</span>${costat(p.b, p.etiquetaB)}</div>
      ${cos}
    </div>`;
}

function horaFi(c) {
  return formatHora(new Date(Date.now() + c.minutsRestants * 60000));
}

function pantallaJoc() {
  if (!torneig) return consulta ? pantallaEsperaConsulta() : pantallaInici();
  const c = calcular(torneig);
  const teGrups = torneig.format.tipus === 'grups';
  if (ui.pestanya === 'grups' && !teGrups) ui.pestanya = 'partits';
  const teQuadre = c.partits.some((p) => p.fase !== 'grups');
  if (!['partits', 'jugats', 'grups', 'quadre'].includes(ui.pestanya)) ui.pestanya = 'partits';
  if (ui.pestanya === 'quadre' && !teQuadre) ui.pestanya = 'partits';
  if (!teQuadre) ui.quadreComplet = false;
  if (esModeTV()) return pantallaTV(c, teGrups, teQuadre);

  let destacat;
  if (c.ara) {
    const s = c.seguent;
    destacat = `
      <div class="caixa ara">
        <div class="etiqueta-ara">Ara juguen</div>
        ${targetaPartit(c, c.ara)}
        ${s ? `<div class="seguent">Següent: ${s.a && s.b ? `<b>${escapar(c.nom(s.a))}</b> – <b>${escapar(c.nom(s.b))}</b>` : `${escapar(nomFase(s))} (per decidir)`}</div>` : ''}
      </div>`;
  } else if (c.campio) {
    destacat = `
      <div class="caixa ara centre">
        <div class="etiqueta-ara">🏆 Campió</div>
        <h2>${escapar(c.nom(c.campio))}</h2>
        <button class="btn btn-principal" data-accio="veure-campio">🎉 Veure la celebració</button>
        ${mestre && !vistaHistorial && !consulta ? '<div class="separa-finalitzar"><button class="btn btn-secundari btn-petit" data-accio="finalitzar">🏁 Finalitzar torneig</button></div>' : ''}
      </div>`;
  } else {
    destacat = '';
  }

  // Tauleta apaïsada: dues columnes. A la dreta, sempre els grups i el quadre.
  const ample = esPantallaAmple();
  if (ample && (ui.pestanya === 'grups' || ui.pestanya === 'quadre')) ui.pestanya = 'partits';

  let contingut = '';
  if (ui.pestanya === 'partits') {
    const pendents = c.cua.filter((p) => p !== c.ara);
    const movible = (p) => mestre && !!(p.a && p.b);
    const ajuda = pendents.filter(movible).length > 1 ? '<p class="suau ajuda-arrossegar">Arrossega ⠿ un partit amunt o avall per canviar l\'ordre.</p>' : '';
    contingut = destacat + (pendents.length
      ? `<div class="titol-fase">Propers partits</div>${ajuda}<div class="llista-cua">${pendents.map((p) => targetaPartit(c, p, { movible: movible(p) })).join('')}</div>`
      : '<p class="suau centre">No queda cap altre partit per jugar.</p>');
  } else if (ui.pestanya === 'jugats') {
    contingut = liniaJugats(c);
  } else if (ui.pestanya === 'grups') {
    contingut = taulesGrups(c);
  } else {
    contingut = blocQuadre(c);
  }

  const capcalera = `
    <div class="capcalera">
      <div class="format">${escapar(nomTorneig(torneig))}</div>
      <div class="linia-xarxa">${indicadorXarxa()}</div>
      ${barraProgres(c)}
    </div>`;

  const cos = ample
    ? `<div class="joc-ample">
        <div class="col-esquerra">${capcalera}${contingut}</div>
        <div class="col-dreta panells-ample">${blocPanells(c, teGrups, teQuadre, { botoQuadreComplet: true })}</div>
      </div>`
    : capcalera + contingut;

  return `
    ${cos}
    ${navInferior(teGrups, teQuadre, ample)}
    ${
      ui.quadreComplet
        ? `<div class="quadre-complet">
            <div class="quadre-complet-cap">
              <span>${escapar(nomTorneig(torneig))}</span>
              <button class="btn btn-secundari btn-petit" data-accio="tancar-quadre">✕ Tancar</button>
            </div>
            ${arbre(c)}
          </div>`
        : ''
    }`;
}

// ---------- Mode TV: tauleta de consulta en horitzontal ----------
// A dalt, el partit que es juga en gran; a sota, un panell que canvia sol (classificacions, propers
// partits, últims resultats i quadre).

const SEGONS_PANELL_TV = 10;

/** Nom d'equip que es pot tocar per obrir-ne la fitxa. */
function nomTV(c, id, classe = '') {
  return `<span class="tv-equip ${classe}" data-accio="marcar-equip" data-equip="${id}">${escapar(c.nom(id))}</span>`;
}
let rellotgeTV = null;
let iniciPanellTV = Date.now(); // quan s'ha mostrat el panell actual (per a la barra que es va omplint)

function esModeTV() {
  return !mestre && !!consulta && consulta.origen !== 'historial' && esPantallaAmple();
}

function nomFaseTV(p) {
  return p.fase === 'grups' && (torneig.grups?.length ?? 1) <= 1 ? 'Lliga' : nomFase(p);
}

function heroTV(c) {
  if (c.campio) {
    return `<div class="tv-hero tv-campio"><div class="tv-etq">🏆 Campions</div><div class="tv-campio-nom">${nomTV(c, c.campio)}</div>
      <button class="btn btn-principal" data-accio="veure-campio">🎉 Veure la celebració</button></div>`;
  }
  const p = c.ara;
  if (!p) return `<div class="tv-hero"><div class="tv-etq">Esperant el pròxim partit</div></div>`;
  const d = directeDe(p);
  const resum = d ? resumEnfrontament(d.partides, p.millorDe) : null;
  const enMarxa = d && (d.a + d.b > 0 || d.partides.length);
  const anim = (costat, valor) => {
    const clau = `tv|${p.id}|${d?.partides.length ?? 0}|${costat}`;
    const abans = darrersGols.get(clau);
    darrersGols.set(clau, valor);
    return abans !== undefined && valor > abans ? 'gol' : '';
  };
  let centre = '<div class="tv-vs">vs</div>';
  if (enMarxa && !resum?.guanyador) centre = `<div class="tv-marcador"><span class="dir-gols ${anim('a', d.a)}">${d.a}</span>–<span class="dir-gols ${anim('b', d.b)}">${d.b}</span></div>`;
  else if (resum?.guanyador) {
    // Partit acabat però encara no desat: a partida única, els gols; al millor de 3, les partides guanyades.
    const [ra, rb] = p.millorDe === 1 ? d.partides[0] : [resum.guanyadesA, resum.guanyadesB];
    centre = `<div class="tv-marcador"><span>${ra}</span>–<span>${rb}</span></div>`;
  }
  let sota = '';
  if (resum?.guanyador) sota = `<div class="tv-sub">🏆 Guanya <b>${escapar(c.nom(resum.guanyador === 'a' ? p.a : p.b))}</b>${p.millorDe > 1 ? ` · ${d.partides.map(([a, b]) => `${a}-${b}`).join(' · ')}` : ''}</div>`;
  else if (p.millorDe > 1 && d?.partides.length) sota = `<div class="tv-sub">Partida ${d.partides.length + 1} · partides <b>${resum.guanyadesA}-${resum.guanyadesB}</b></div>`;
  else if (p.millorDe > 1) sota = '<div class="tv-sub">Al millor de 3 partides</div>';
  const s = c.seguent;
  const seguent = s ? `<div class="tv-seguent">Següent: ${s.a && s.b ? `<b>${escapar(c.nom(s.a))} – ${escapar(c.nom(s.b))}</b>` : `${escapar(nomFaseTV(s))} (per decidir)`}</div>` : '';
  const etiqueta = resum?.guanyador ? 'Partit acabat' : enMarxa ? '<span class="punt-viu"></span> En directe' : 'Ara juguen';
  return `<div class="tv-hero ${enMarxa && !resum?.guanyador ? 'viu' : ''}">
    <div class="tv-etq">${etiqueta} · ${escapar(nomFaseTV(p))}</div>
    <div class="tv-partit"><div class="tv-eq">${nomTV(c, p.a)}</div>${centre}<div class="tv-eq">${nomTV(c, p.b)}</div></div>
    ${sota}${seguent}
  </div>`;
}

function panellsTV(c, teGrups, teQuadre) {
  const panells = [];
  const zona = zonaClassificacio(torneig, c);
  const arrencaEliminatoria = teQuadre && c.grupsAcabats;
  if (c.classificacions.length && !arrencaEliminatoria) {
    c.classificacions.forEach((files, g) => {
      const titol = c.classificacions.length > 1 ? `Classificació · Grup ${LLETRES_GRUP[g]}` : 'Classificació';
      const curt = c.classificacions.length > 1 ? `📊 Grup ${LLETRES_GRUP[g]}` : '📊 Classificació';
      const linies = files
        .map((f) => {
          const dg = f.golsFavor - f.golsContra;
          return `<tr class="${zona.has(f.id) ? (c.grupsAcabats ? 'passa' : 'zona') : ''}" data-accio="marcar-equip" data-equip="${f.id}"><td>${f.posicio}</td><td>${escapar(c.nom(f.id))}</td><td>${f.jugats}</td><td>${f.guanyats}</td><td>${f.perduts}</td><td>${f.golsFavor}</td><td>${f.golsContra}</td><td>${dg > 0 ? '+' : ''}${dg}</td><td><b>${f.punts}</b></td></tr>`;
        })
        .join('');
      panells.push([titol, `<table class="tv-taula"><thead><tr><th>#</th><th>Equip</th><th>PJ</th><th>G</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th></tr></thead><tbody>${linies}</tbody></table>`, curt]);
    });
  }
  // El quadre només surt quan s'hi arriba (acabada la fase de grups o la lliga).
  if (teQuadre && (arrencaEliminatoria || !c.classificacions.length)) panells.push(['Quadre', `<div class="tv-quadre">${arbre(c, { senseGrups: !arrencaEliminatoria, grupsComplets: true, tercerSotaFinal: true })}</div>`, '🏆 Quadre']);
  const propers = c.cua.filter((p) => p !== c.ara).slice(0, 7);
  if (propers.length) {
    panells.push([
      'Propers partits',
      `<div class="tv-llista">${propers
        .map((p) => `<div class="tv-fila"><span class="tv-fase">${escapar(nomFaseTV(p))}</span><span>${p.a ? nomTV(c, p.a) : `<i class="suau">${escapar(p.etiquetaA ?? 'Per decidir')}</i>`}</span><span class="suau">vs</span><span>${p.b ? nomTV(c, p.b) : `<i class="suau">${escapar(p.etiquetaB ?? 'Per decidir')}</i>`}</span></div>`)
        .join('')}</div>`,
      '⏭️ Propers partits',
    ]);
  }
  const jugats = liniaTemps(c, torneig.config).slice(0, 7);
  if (jugats.length) {
    panells.push([
      'Últims resultats',
      `<div class="tv-llista">${jugats
        .map(({ partit: p }) => {
          const [ga, gb] = p.millorDe === 1 ? p.partides[0] : [p.resum.guanyadesA, p.resum.guanyadesB];
          return `<div class="tv-fila"><span class="tv-fase">${escapar(nomFaseTV(p))}</span><span>${nomTV(c, p.a, p.guanyador === p.a ? 'tv-guanya' : '')}</span><b class="tv-res">${ga} – ${gb}</b><span>${nomTV(c, p.b, p.guanyador === p.b ? 'tv-guanya' : '')}</span></div>`;
        })
        .join('')}</div>`,
      '📋 Últims resultats',
    ]);
  }
  return panells;
}

/** Panells amb els botons per triar-los (mode TV i columna dreta del màster a la tauleta). */
function blocPanells(c, teGrups, teQuadre, { botoQuadreComplet = false } = {}) {
  const panells = panellsTV(c, teGrups, teQuadre);
  if (!panells.length) return '';
  // Quan hi ha quadre, es queda fix al quadre (la primera vegada que apareix es mostra sol).
  const iQuadre = panells.findIndex(([titol]) => titol === 'Quadre');
  const clauQuadre = `${torneig.creat}|${iQuadre >= 0}`;
  if (iQuadre >= 0 && ui.quadreTriatTV !== clauQuadre) {
    ui.quadreTriatTV = clauQuadre;
    ui.panellTV = iQuadre;
  }
  ui.panellTV = (ui.panellTV ?? 0) % panells.length;
  const giraSol = iQuadre < 0;
  const retard = Math.min(SEGONS_PANELL_TV, (Date.now() - iniciPanellTV) / 1000).toFixed(2);
  const botons = panells
    .map(([, , curt], i) => `<button class="${i === ui.panellTV ? 'on' : ''}" data-accio="panell-tv" data-i="${i}" style="--retard:-${retard}s">${escapar(curt)}</button>`)
    .join('');
  const complet = botoQuadreComplet && teQuadre ? '<button class="tv-boto-complet" data-accio="quadre-complet">⛶ Quadre a pantalla completa</button>' : '';
  return `<div class="tv-panells">${panells
    .map(([titol, cos], i) => `<section class="tv-panell ${i === ui.panellTV ? 'on' : ''}"><div class="tv-titol"><span>${escapar(titol)}</span><span class="tv-pista">👆 Toca un equip per veure els seus partits</span></div><div class="tv-cos">${cos}</div></section>`)
    .join('')}</div>
    ${panells.length > 1 || complet ? `<div class="tv-punts ${giraSol ? 'gira' : ''}" style="--temps:${SEGONS_PANELL_TV}s">${panells.length > 1 ? botons : ''}${complet}</div>` : ''}`;
}

function pantallaTV(c, teGrups, teQuadre) {
  const { fases, ara } = progresFases(c);
  const info = ara >= 0 ? `${nomFaseCurt(fases[ara].fase)} ${fases[ara].jugats} de ${fases[ara].total} · fi cap a les <b id="hora-fi">${horaFi(c)}</b>` : '<b>Torneig acabat</b>';
  return `
    <div class="tv">
      <div class="tv-cap">
        <h1>${escapar(nomTorneig(torneig))}</h1>
        <span class="tv-info">${info}</span>
        <button class="btn btn-secundari btn-petit" data-accio="menu">☰ Menú</button>
      </div>
      ${heroTV(c)}
      ${blocPanells(c, teGrups, teQuadre)}
    </div>`;
}

/** Mostra el panell i (sense tornar a pintar tota la pantalla). */
function mostrarPanellTV(i) {
  const panells = [...app.querySelectorAll('.tv-panell')];
  if (!panells.length) return;
  ui.panellTV = ((i % panells.length) + panells.length) % panells.length;
  iniciPanellTV = Date.now();
  panells.forEach((e, j) => e.classList.toggle('on', j === ui.panellTV));
  app.querySelectorAll('.tv-punts button').forEach((e, j) => {
    e.style.setProperty('--retard', '0s');
    e.classList.remove('on');
    if (j === ui.panellTV) {
      void e.offsetWidth; // perquè la barra torni a començar
      e.classList.add('on');
    }
  });
}

/** Cada panell s'amplia o s'encongeix perquè ompli el seu espai sense sobresortir. */
function ajustarTV() {
  const contenidor = app.querySelector('.tv-panells');
  if (!contenidor) {
    clearInterval(rellotgeTV);
    rellotgeTV = null;
    return;
  }
  for (const cos of contenidor.querySelectorAll('.tv-cos')) {
    const dins = cos.firstElementChild;
    if (!dins) continue;
    dins.style.zoom = '';
    // Quadre: les columnes s'eixamplen perquè cap nom no se surti de la seva casella.
    const scroll = dins.querySelector('.quadre-scroll');
    const arbreEl = dins.querySelector('.quadre-arbre');
    arbreEl?.style.removeProperty('min-height');
    if (scroll) {
      scroll.style.removeProperty('--col');
      scroll.style.removeProperty('--colg');
      let falta = 0;
      let faltaGrups = 0;
      for (const fila of scroll.querySelectorAll('.qd-fila, .qd-grup-titol')) {
        const f = fila.scrollWidth - fila.clientWidth;
        if (fila.closest('.qd-col-grups')) faltaGrups = Math.max(faltaGrups, f);
        else falta = Math.max(falta, f);
      }
      const estil = getComputedStyle(scroll);
      if (falta > 0) scroll.style.setProperty('--col', `${parseFloat(estil.getPropertyValue('--col')) + falta + 10}px`);
      if (faltaGrups > 0) scroll.style.setProperty('--colg', `${parseFloat(estil.getPropertyValue('--colg')) + faltaGrups + 10}px`);
    }
    const ample = cos.clientWidth;
    const alt = cos.clientHeight;
    const w = dins.scrollWidth;
    const h = dins.scrollHeight;
    if (!w || !h) continue;
    const factor = Math.max(0.5, Math.min(2.4, ample / w, alt / h));
    // Si al quadre li sobra alçada, l'arbre s'estira perquè ocupi tot el panell.
    const sobraAlt = alt / factor - h;
    if (arbreEl && sobraAlt > 8) arbreEl.style.minHeight = `${arbreEl.getBoundingClientRect().height + sobraAlt - 4}px`;
    dins.style.zoom = factor.toFixed(3);
  }
  if (!esModeTV() || !app.querySelector('.tv-punts.gira')) {
    clearInterval(rellotgeTV);
    rellotgeTV = null;
    return;
  }
  if (!rellotgeTV) rellotgeTV = setInterval(() => Date.now() - iniciPanellTV >= SEGONS_PANELL_TV * 1000 && mostrarPanellTV((ui.panellTV ?? 0) + 1), 250);
}

/** Tauleta o pantalla gran en horitzontal: es fa servir la disposició a dues columnes. */
function esPantallaAmple() {
  return matchMedia('(min-width: 1000px) and (orientation: landscape)').matches;
}

function nomFaseCurt(fase) {
  if (fase === 'grups') return torneig.grups?.length > 1 ? 'Grups' : 'Lliga';
  return NOM_CURT_FASE[fase] ?? NOM_FASE[fase] ?? fase;
}

/** Barra de progrés del torneig per fases, amb la fase que es juga i l'hora prevista de final. */
function barraProgres(c, { text = true } = {}) {
  const { fases, ara } = progresFases(c);
  if (!fases.length) return '';
  const trams = fases
    .map((f, i) => `<div class="pr-fase ${i === ara ? 'actual' : ''}"><div class="pr-barra"><i style="width:${Math.round((100 * f.jugats) / f.total)}%"></i></div>${nomFaseCurt(f.fase)}</div>`)
    .join('');
  let linia = '';
  if (text) {
    linia =
      ara >= 0
        ? `<div class="pr-text">${nomFaseCurt(fases[ara].fase)}: ${fases[ara].jugats} de ${fases[ara].total} jugats · falten ${c.pendents} · fi cap a les <b id="hora-fi">${horaFi(c)}</b></div>`
        : '<div class="pr-text"><b>Torneig acabat</b></div>';
  }
  return `<div class="progres">${trams}</div>${linia}`;
}

/** Barra de navegació de baix (al mòbil, totes les pestanyes; a la tauleta, grups i quadre ja es veuen). */
function navInferior(teGrups, teQuadre, ample) {
  const items = [['partits', '⚽', 'Partits'], ['jugats', '📋', 'Jugats']];
  if (!ample && teGrups) items.push(['grups', '📊', torneig.grups.length > 1 ? 'Grups' : 'Lliga']);
  if (!ample && teQuadre) items.push(['quadre', '🏆', 'Quadre']);
  const botons = items
    .map(([id, icona, text]) => `<button class="${ui.pestanya === id ? 'activa' : ''}" data-accio="pestanya" data-pestanya="${id}"><b>${icona}</b>${text}</button>`)
    .join('');
  return `<nav class="nav-inferior">${botons}<button data-accio="menu"><b>☰</b>Menú</button></nav>`;
}

/** Quadre amb el botó de pantalla completa. */
function blocQuadre(c, opcions = {}) {
  return `
    <div class="bloc-quadre">
      <button class="btn btn-secundari btn-petit btn-ampliar" data-accio="quadre-complet">⛶ Veure en pantalla completa</button>
      <p class="suau ajuda-quadre">Toca un equip per veure el seu camí.</p>
      ${arbre(c, opcions)}
    </div>`;
}

/** Grups l'un al costat de l'altre (tauleta). */
function grupsDeCostat(c) {
  const zona = zonaClassificacio(torneig, c);
  const grups = c.classificacions
    .map((files, g) => {
      const titol = c.classificacions.length > 1 ? `Grup ${LLETRES_GRUP[g]}` : 'Classificació';
      const linies = files
        .map((f) => {
          const classes = ['gc-fila'];
          if (zona.has(f.id)) classes.push(c.grupsAcabats ? 'passa' : 'zona');
          if (f.id === ui.equipMarcat) classes.push('marcat');
          return `<div class="${classes.join(' ')}" data-accio="marcar-equip" data-equip="${f.id}"><span class="gc-pos">${f.posicio}</span><span class="gc-nom">${escapar(c.nom(f.id))}</span><span class="gc-pj">${f.jugats}</span><span class="gc-pts">${f.punts}</span></div>`;
        })
        .join('');
      return `<div class="gc-grup"><div class="gc-titol"><span>${titol}</span><span class="gc-pj">PJ</span><span class="gc-pts">Pts</span></div>${linies}</div>`;
    })
    .join('');
  return `<div class="grups-costat" style="--n:${Math.min(4, c.classificacions.length)}">${grups}</div>`;
}

/** Partits jugats com una línia de temps, amb l'hora i les pauses. El màster en pot obrir un per modificar-lo. */
function liniaJugats(c) {
  const llista = liniaTemps(c, torneig.config);
  if (!llista.length) return '<p class="suau centre">Encara no s\'ha jugat cap partit.</p>';
  const resultat = (p) => {
    const [ga, gb] = p.millorDe === 1 ? p.partides[0] : [p.resum.guanyadesA, p.resum.guanyadesB];
    const fila = (id, g) => `<div class="lt-equip ${p.guanyador === id ? 'guanya' : ''}"><span>${escapar(c.nom(id))}</span><b>${g}</b></div>`;
    const detall = p.millorDe > 1 ? `<div class="lt-detall">${p.partides.map(([a, b]) => `${a}-${b}`).join(' · ')}</div>` : '';
    const nou = !elementsVistos.has(`j${p.id}`);
    elementsVistos.add(`j${p.id}`);
    const etiqueta = mestre ? 'button' : 'div';
    return `<${etiqueta} class="lt-res ${nou ? 'entra' : ''}" ${mestre ? `data-accio="obrir-jugat" data-partit="${p.id}"` : ''}><span class="lt-fase">${escapar(nomFase(p))}</span>${fila(p.a, ga)}${fila(p.b, gb)}${detall}</${etiqueta}>`;
  };
  const items = llista
    .map(({ partit: p, pausa }) => {
      const obert = mestre && (ui.jugatObert === p.id || ui.editant.has(p.id));
      const cos = obert
        ? `${targetaPartit(c, p)}<button class="btn-text lt-amagar" data-accio="obrir-jugat" data-partit="${p.id}">▲ Amagar</button>`
        : resultat(p);
      return `<div class="lt-item"><span class="lt-hora">${formatHora(new Date(p.hora))}</span>${cos}</div>${pausa >= 10 ? `<div class="lt-pausa">☕ pausa de ${pausa < 60 ? `${pausa} min` : formatDurada(pausa)}</div>` : ''}`;
    })
    .join('');
  return `<div class="titol-fase">Partits jugats</div><div class="linia-temps">${items}</div>`;
}

function origenCurt(etiqueta) {
  const m = /^(\d+)\D*Grup (\w)$/.exec(etiqueta ?? '');
  return m ? `${m[1]}${m[2]}` : '';
}

function filaArbre(c, p, costat) {
  const id = costat === 'a' ? p.a : p.b;
  const etiqueta = costat === 'a' ? p.etiquetaA : p.etiquetaB;
  const origen = origenCurt(etiqueta);
  let punts = '';
  if (p.partides.length) {
    punts = p.millorDe === 1 ? p.partides[0][costat === 'a' ? 0 : 1] : p.resum[costat === 'a' ? 'guanyadesA' : 'guanyadesB'];
  }
  const classes = ['qd-fila'];
  if (p.guanyador && id === p.guanyador && !p.passaDirecte) classes.push('guanya');
  if (p.perdedor && id === p.perdedor) classes.push('perd');
  if (id && id === ui.equipMarcat) classes.push('marcat');
  if (!id) {
    const text = p.passaDirecte ? '—' : etiqueta ?? '';
    return `<div class="${classes.join(' ')} buida"><span class="qd-nom">${escapar(text)}</span><span class="qd-punts"></span></div>`;
  }
  return `
    <div class="${classes.join(' ')}" data-accio="marcar-equip" data-equip="${id}">
      ${origen ? `<span class="qd-origen">${origen}</span>` : ''}
      <span class="qd-nom">${escapar(c.nom(id))}</span>
      <span class="qd-punts">${punts}</span>
    </div>`;
}

function caixaArbre(c, p) {
  const marcat = ui.equipMarcat && (p.a === ui.equipMarcat || p.b === ui.equipMarcat);
  const ara = c.ara === p;
  const detall = p.millorDe > 1 && p.partides.length ? `<div class="qd-detall">${p.partides.map(([a, b]) => `${a}-${b}`).join(' · ')}</div>` : '';
  return `
    <div class="qd-partit ${marcat ? 'marcat' : ''} ${ara ? 'ara-juga' : ''} ${p.passaDirecte ? 'directe' : ''}">
      ${ara ? '<div class="qd-ara">Ara juguen</div>' : ''}
      ${filaArbre(c, p, 'a')}${filaArbre(c, p, 'b')}${detall}
    </div>`;
}

const NOM_CURT_FASE = { vuitens: 'Vuitens', quarts: 'Quarts', semis: 'Semis', final: 'Final' };

/** Botons per triar des de quina ronda es veu l'arbre (per defecte, tot). */
function triaRondes(totes, des, ambGrups) {
  // "Tot" ja inclou la primera ronda (i els grups, si n'hi ha).
  const opcions = ambGrups ? totes : totes.slice(1);
  if (!opcions.length) return '';
  const boto = (fase, text) =>
    `<button class="xip ${des === fase ? 'activa' : ''}" data-accio="quadre-des" data-fase="${fase ?? ''}">${text}</button>`;
  return `<div class="xips">${boto(null, ambGrups ? 'Tot (amb grups)' : 'Tot')}${opcions
    .map((r) => boto(r.fase, `${r.fase === 'final' ? '' : 'Des de '}${NOM_CURT_FASE[r.fase] ?? r.fase}`))
    .join('')}</div>`;
}

/** Columna dels grups a l'arbre: classificació de cada grup, marcant els que passen. */
/** Columnes de xifres d'un equip a la taula de grup completa (mode TV). */
function xifresGrup(f) {
  const dg = f.golsFavor - f.golsContra;
  return [f.jugats, f.guanyats, f.perduts, f.golsFavor, f.golsContra, `${dg > 0 ? '+' : ''}${dg}`].map((x) => `<span class="qd-xifra">${x}</span>`).join('');
}

function columnaGrups(c, { complet = false } = {}) {
  const zona = zonaClassificacio(torneig, c);
  const grups = c.classificacions
    .map((files, g) => {
      const titol = c.classificacions.length > 1 ? `Grup ${LLETRES_GRUP[g]}` : 'Lliga';
      const linies = files
        .map((f) => {
          const passa = zona.has(f.id);
          const classes = ['qd-fila', 'qd-fila-grup'];
          if (passa) classes.push(c.grupsAcabats ? 'passa' : 'zona');
          if (f.id === ui.equipMarcat) classes.push('marcat');
          return `<div class="${classes.join(' ')}" data-accio="marcar-equip" data-equip="${f.id}">
            <span class="qd-pos">${f.posicio}</span><span class="qd-nom">${escapar(c.nom(f.id))}</span>${complet ? xifresGrup(f) : ''}<span class="qd-punts">${f.punts}</span></div>`;
        })
        .join('');
      return `<div class="qd-casella qd-casella-grup"><div class="qd-partit qd-grup"><div class="qd-grup-titol"><span class="qd-nom">${titol}</span>${complet ? '<span class="qd-xifra">PJ</span><span class="qd-xifra">G</span><span class="qd-xifra">P</span><span class="qd-xifra">GF</span><span class="qd-xifra">GC</span><span class="qd-xifra">DG</span>' : ''}<span class="qd-punts">Pts</span></div>${linies}</div></div>`;
    })
    .join('');
  return `<div class="qd-ronda qd-col-grups"><div class="qd-titol">${c.classificacions.length > 1 ? 'Fase de grups' : 'Classificació'}<small>${c.grupsAcabats ? 'acabada' : 'en joc'}</small></div><div class="qd-cos qd-cos-grups">${grups}</div></div>`;
}

function arbre(c, { senseGrups = false, grupsComplets = false, tercerSotaFinal = false } = {}) {
  const q = quadreEliminatoria(c);
  if (!q.rondes.length) return '';
  const totes = q.rondes;
  const teGrups = !senseGrups && torneig.format.tipus === 'grups' && c.classificacions.length > 0;
  let inici = ui.quadreDes ? totes.findIndex((r) => r.fase === ui.quadreDes) : 0;
  if (inici < 0 || (inici === 0 && !teGrups)) {
    inici = 0;
    ui.quadreDes = null;
  }
  const ambGrups = teGrups && !ui.quadreDes;
  const rondes = totes.slice(inici);
  const columnes = rondes.map((ronda, r) => {
    const final = r === rondes.length - 1;
    let cos;
    if (final) {
      cos = `<div class="qd-parella sola"><div class="qd-casella">${caixaArbre(c, ronda.partits[0])}</div></div>`;
      // A la pantalla de consulta, el 3r i 4t lloc va just a sota de la final.
      if (tercerSotaFinal && q.tercer) cos += `<div class="qd-tercer sota-final"><div class="qd-titol">${NOM_FASE.tercer}</div>${caixaArbre(c, q.tercer)}</div>`;
    } else {
      cos = '';
      for (let i = 0; i < ronda.partits.length; i += 2) {
        cos += `<div class="qd-parella">
          <div class="qd-casella">${caixaArbre(c, ronda.partits[i])}</div>
          <div class="qd-casella">${caixaArbre(c, ronda.partits[i + 1])}</div>
        </div>`;
      }
    }
    const md = ronda.partits[0].millorDe > 1 ? '<small>al millor de 3</small>' : '';
    return `<div class="qd-ronda ${r > 0 ? 'amb-entrada' : ''} ${final ? 'final' : ''}"><div class="qd-titol">${NOM_FASE[ronda.fase]}${md}</div><div class="qd-cos">${cos}</div></div>`;
  });
  const tercer = q.tercer && !tercerSotaFinal
    ? `<div class="qd-tercer" style="margin-left:calc(var(--col) * ${rondes.length - 1} + ${ambGrups ? "var(--colg)" : "0px"} + 14px)"><div class="qd-titol">${NOM_FASE.tercer}</div>${caixaArbre(c, q.tercer)}</div>`
    : '';
  const alt = Math.max(1, rondes[0].partits.length) * 68;
  return `
    ${triaRondes(totes, ui.quadreDes, teGrups)}
    <div class="quadre-scroll" style="--n:${rondes.length};--g:${ambGrups ? 1 : 0}">
      <div class="qd-tot">
      <div class="quadre-arbre" style="--alt:${alt}px">
        ${ambGrups ? columnaGrups(c, { complet: grupsComplets }) : ''}
        ${columnes.join('')}
      </div>
      ${tercer}
      </div>
    </div>`;
}

function taulesGrups(c) {
  const zona = zonaClassificacio(torneig, c);
  return c.classificacions
    .map((files, g) => {
      const titol = torneig.grups.length > 1 ? `Grup ${LLETRES_GRUP[g]}` : 'Classificació';
      return `
        <div class="titol-fase">${titol}</div>
        <div class="taula-grup">
          <table>
            <thead><tr><th>#</th><th style="text-align:left">Equip</th><th>PJ</th><th>G</th><th>P</th><th>DG</th><th>Pts</th></tr></thead>
            <tbody>
              ${files
                .map((f) => {
                  const classes = [];
                  if (zona.has(f.id)) classes.push(c.grupsAcabats ? 'classificat' : 'zona');
                  const dg = f.golsFavor - f.golsContra;
                  return `<tr class="${classes.join(' ')}"><td>${f.posicio}</td><td class="equip">${enllacEquip(c, f.id)}</td><td>${f.jugats}</td><td>${f.guanyats}</td><td>${f.perduts}</td><td>${dg > 0 ? '+' : ''}${dg}</td><td><strong>${f.punts}</strong></td></tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;
    })
    .join('') + `<p class="suau" style="font-size:13px">Desempat: enfrontament directe, diferència de partides, diferència de gols i gols a favor.${torneig.format.millors ? ' Els millors de cada posició es comparen per partit jugat.' : ''}</p>`;
}


// La pantalla del campió és la del torneig amb la celebració a sobre (a pantalla completa).
function pantallaCampio() {
  if (!torneig || !calcular(torneig).campio) {
    ui.pantalla = 'joc';
  }
  return pantallaJoc();
}

/** Mostra o treu la celebració. No es torna a crear en cada repintada (si no, el confeti tornaria a començar). */
function actualitzarCelebracio() {
  const c = ui.pantalla === 'campio' && torneig ? calcular(torneig) : null;
  let capa = document.getElementById('celebracio');
  if (!c?.campio) {
    if (capa) {
      capa.remove();
      aturarFanfara();
    }
    document.body.classList.remove('celebrant');
    return;
  }
  const clau = `${torneig.codi ?? ''}|${c.campio}`;
  if (capa?.dataset.clau === clau) return;
  capa?.remove();
  const p = podi(c);
  const llocs = [];
  if (p.segon) llocs.push(`<span>🥈 ${escapar(c.nom(p.segon))}</span>`);
  if (p.tercer) llocs.push(`<span>🥉 ${escapar(c.nom(p.tercer))}</span>`);
  capa = document.createElement('div');
  capa.id = 'celebracio';
  capa.className = 'celebracio';
  capa.dataset.clau = clau;
  capa.setAttribute('role', 'dialog');
  capa.setAttribute('aria-label', 'Campions');
  capa.innerHTML = `
    ${festa()}
    <button class="cel-tancar" data-accio="veure-torneig" aria-label="Tancar">✕</button>
    <button class="cel-musica" data-accio="musica-campio" aria-label="Tornar a sonar la música" hidden>🔊 Música</button>
    <div class="cel-contingut">
      <div class="cel-torneig">${escapar(nomTorneig(torneig))}</div>
      <div class="cel-copa">🏆</div>
      <h1 class="cel-titol">CAMPIONS!</h1>
      <div class="cel-nom">${escapar(c.nom(c.campio))}</div>
      ${llocs.length ? `<div class="cel-podi">${llocs.join('')}</div>` : ''}
      <div class="cel-botons">
        <button class="btn btn-principal" data-accio="compartir-resultat">📤 Compartir</button>
        ${mestre && !vistaHistorial && !consulta ? '<button class="btn btn-secundari" data-accio="finalitzar">🏁 Finalitzar torneig</button>' : ''}
        <button class="btn btn-secundari" data-accio="veure-torneig">Tancar</button>
      </div>
    </div>`;
  document.body.append(capa);
  document.body.classList.add('celebrant');
  sonarCelebracio();
}

function sonarCelebracio() {
  tocarFanfara().then((sona) => {
    const boto = document.querySelector('#celebracio .cel-musica');
    if (boto) boto.hidden = false;
    if (!sona && boto) boto.classList.add('crida');
  });
}

// ---------- Modal ----------

// ---------- Diàlegs propis (en lloc dels del navegador) ----------

const dialeg = document.getElementById('dialeg');
let tancarDialeg = null;

/**
 * Mostra un diàleg i retorna una promesa:
 * - confirmació: true (acceptar) / false (cancel·lar)
 * - amb pin: el text escrit o null
 * Sense botó de cancel·lar és un avís.
 */
function obrirDialeg({ icona = '', titol = '', text = '', acceptar = 'Acceptar', cancellar = 'Cancel·lar', perill = false, pin = false }) {
  tancarDialeg?.(pin ? null : false);
  return new Promise((resol) => {
    dialeg.innerHTML = iconitzar(`
      <div class="dialeg-caixa" role="alertdialog" aria-modal="true">
        ${icona ? `<div class="dialeg-icona ${perill ? 'perill' : ''}">${icEmoji(icona)}</div>` : ''}
        ${titol ? `<h3 class="dialeg-titol">${escapar(titol)}</h3>` : ''}
        ${text ? `<p class="dialeg-text">${text}</p>` : ''}
        ${pin ? '<input class="dialeg-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="····">' : ''}
        <div class="dialeg-error"></div>
        <div class="dialeg-botons">
          ${cancellar ? `<button class="btn btn-secundari" data-dialeg="no">${escapar(cancellar)}</button>` : ''}
          <button class="btn ${perill ? 'btn-perill-ple' : 'btn-principal'}" data-dialeg="si">${escapar(acceptar)}</button>
        </div>
      </div>`);
    dialeg.hidden = false;
    const camp = dialeg.querySelector('.dialeg-pin');
    const fi = (valor) => {
      dialeg.hidden = true;
      dialeg.innerHTML = '';
      dialeg.onclick = null;
      tancarDialeg = null;
      resol(valor);
    };
    tancarDialeg = fi;
    const si = () => {
      if (!pin) return fi(true);
      const valor = camp.value.trim();
      if (!/^\d{4}$/.test(valor)) {
        dialeg.querySelector('.dialeg-error').textContent = 'El PIN té 4 xifres.';
        camp.focus();
        return;
      }
      fi(valor);
    };
    dialeg.onclick = (ev) => {
      const b = ev.target.closest('[data-dialeg]');
      if (b) b.dataset.dialeg === 'si' ? si() : fi(pin ? null : false);
      else if (ev.target === dialeg && cancellar) fi(pin ? null : false);
    };
    if (camp) {
      camp.addEventListener('keydown', (ev) => ev.key === 'Enter' && si());
      setTimeout(() => camp.focus(), 50);
    }
  });
}

function confirmar(text, opcions = {}) {
  return obrirDialeg({ icona: '❓', titol: 'Segur?', text: escapar(text), ...opcions });
}

function avisar(text, opcions = {}) {
  return obrirDialeg({ icona: 'ℹ️', text: escapar(text), cancellar: null, acceptar: "D'acord", ...opcions });
}

function demanarPin(text) {
  return obrirDialeg({ icona: '🔑', titol: 'PIN de màster', text: escapar(text), pin: true, acceptar: 'Continuar' });
}

function obrirModal(html) {
  modalCos.innerHTML = iconitzar(html);
  modal.hidden = false;
}

function tancarModal() {
  modal.hidden = true;
  modalCos.innerHTML = '';
}

function modalHistorial(id) {
  const c = calcular(torneig);
  const f = fitxaEquip(c, id);
  const estats = {
    campio: '<span class="fe-estat fe-campio">🏆 Campió</span>',
    eliminat: '<span class="fe-estat fora">Eliminat</span>',
    acabat: '<span class="fe-estat">Torneig acabat</span>',
    'en-joc': '<span class="fe-estat viu">● Segueix en joc</span>',
  };
  const dg = f.golsFavor - f.golsContra;
  const xifra = (valor, nom, classe = '') => `<div class="fe-xifra ${classe}"><b>${valor}</b><span>${nom}</span></div>`;
  const grup = f.grup
    ? `<div class="fe-grup">${c.classificacions.length > 1 ? `Grup ${LLETRES_GRUP[f.grup.grup]}` : 'Lliga'}: <b>${f.grup.posicio}r</b> amb ${f.grup.punts} ${f.grup.punts === 1 ? 'punt' : 'punts'}</div>`
    : '';
  const files = f.partits
    .map((p) => {
      const esA = p.a === id;
      const rival = esA ? p.b : p.a;
      const guanyat = p.guanyador === id;
      const parts = p.partides.map(([a, b]) => (esA ? [a, b] : [b, a]));
      const resultat = p.millorDe === 1 ? `${parts[0][0]}-${parts[0][1]}` : `${parts.filter(([m, s]) => m > s).length}-${parts.filter(([m, s]) => s > m).length}`;
      const detall = p.millorDe > 1 ? `<small>${parts.map(([m, s]) => `${m}-${s}`).join(' · ')}</small>` : '';
      return `<li class="fe-partit"><span class="fe-vd ${guanyat ? 'v' : 'd'}">${guanyat ? 'V' : 'D'}</span>
        <span class="fe-rival"><small>${[p.fase === 'grups' ? '' : escapar(nomFase(p)), p.hora ? formatHora(new Date(p.hora)) : ''].filter(Boolean).join(' · ')}</small>vs <b>${escapar(c.nom(rival))}</b></span>
        <span class="fe-res">${resultat}${detall}</span></li>`;
    })
    .join('');
  const proper = f.proper
    ? `<div class="fe-proper">Pròxim partit: <b>${escapar(nomFase(f.proper))}</b> contra <b>${(f.proper.a === id ? f.proper.b : f.proper.a) ? escapar(c.nom(f.proper.a === id ? f.proper.b : f.proper.a)) : 'per decidir'}</b>${f.proper === c.ara ? ' · <span class="fe-ara">juga ara</span>' : ''}</div>`
    : '';
  obrirModal(`
    <div class="fitxa-equip">
      <div class="fe-cap"><h2>${escapar(c.nom(id))}</h2>${estats[f.estat] ?? ''}</div>
      ${grup}
      <div class="fe-xifres">
        ${xifra(f.jugats, 'Jugats')}${xifra(f.guanyats, 'Guanyats', 'v')}${xifra(f.perduts, 'Perduts', 'd')}
        ${xifra(f.golsFavor, 'Gols a favor')}${xifra(f.golsContra, 'Gols en contra')}${xifra(`${dg > 0 ? '+' : ''}${dg}`, 'Diferència')}
      </div>
      ${proper}
      <h3 class="fe-titol">Partits jugats</h3>
      <ul class="fe-llista">${files || '<li class="suau">Encara no ha jugat cap partit.</li>'}</ul>
    </div>`);
}

function peuVersio() {
  return `
    <div class="peu-versio">
      <span>Versió de l'app: <b>${VERSIO_APP}</b></span>
      <button class="btn btn-secundari btn-petit" data-accio="actualitzar">🔄 Actualitzar ara</button>
    </div>`;
}

async function modalMenu() {
  if (vistaHistorial || consulta?.origen === 'historial') {
    obrirModal(`
      <h2>${escapar(nomTorneig(torneig))}</h2>
      <p class="suau">Torneig del ${dataCurta(torneig.creat)}, guardat a l'historial.</p>
      <div class="botonera" style="flex-direction:column">
        <button class="btn btn-secundari" data-accio="anar-historial">← Tornar a l'historial</button>
        ${potCrear() ? `<button class="btn btn-secundari" data-accio="esborrar-historial">🗑 Esborrar de l'historial</button>` : ''}
      </div>
    ${peuVersio()}`);
    return;
  }
  if (!mestre) {
    obrirModal(`
      <h2>Menú</h2>
      <p>Aquest dispositiu està en <b>mode consulta</b>: veu el torneig <b>${escapar(consulta?.codi ?? '')}</b> en directe, però no pot apuntar resultats.</p>
      <div class="botonera" style="flex-direction:column">
        <button class="btn btn-secundari" data-accio="fer-me-mestre">🔑 Passar a ser el màster (cal el PIN)</button>
        <button class="btn btn-secundari" data-accio="anar-inici">← Sortir del torneig</button>
      </div>
    ${peuVersio()}`);
    return;
  }
  let compartir;
  if (xarxa) {
    const enllac = enllacConsulta(xarxa.codi);
    compartir = `
      <div class="compartir">
        <p class="suau">Perquè altres mòbils o tauletes vegin el torneig en directe, que escanegin aquest codi o obrin l'enllaç:</p>
        <div class="qr" id="qr"></div>
        <div class="codi-gran">${xarxa.codi}</div>
        <div class="enllac-text">${escapar(enllac)}</div>
        <button class="btn btn-principal btn-ample" data-accio="compartir">📤 Compartir l'enllaç</button>
        <div class="caixa-pin">
          <div class="fila-pin">🔑 PIN de màster: <b class="pin" data-pin="${xarxa.pin}">••••</b>
            <button class="btn btn-secundari btn-petit" data-accio="mostrar-pin">Mostrar</button></div>
          <p class="suau" style="font-size:13px;margin:6px 0 0">Amb el PIN, un altre dispositiu pot passar a portar el torneig (per exemple, si aquest es queda sense bateria). No el mostris a tothom.</p>
        </div>
      </div>`;
  } else {
    compartir = `<p class="suau">Encara no hi ha connexió amb internet: el torneig només es veu en aquest dispositiu. Quan hi hagi connexió, es podrà compartir.</p>`;
  }
  obrirModal(`
    <h2>Menú</h2>
    ${compartir}
    <div class="botonera" style="flex-direction:column">
      <button class="btn btn-secundari" data-accio="anar-inici">🏠 Anar a l'inici</button>
      <button class="btn btn-secundari" data-accio="finalitzar">🏁 Finalitzar torneig</button>
      <button class="btn btn-secundari" data-accio="nou-torneig">🔄 Nou torneig</button>
    </div>
    <p class="suau" style="font-size:13px">El torneig es desa en aquest dispositiu: si tanques l'app, el pots continuar des de l'inici.</p>
    ${peuVersio()}`);
  if (xarxa) {
    try {
      const { default: qrcode } = await import('./vendor/qrcode.js');
      const qr = qrcode(0, 'M');
      qr.addData(enllacConsulta(xarxa.codi));
      qr.make();
      const el = document.getElementById('qr');
      if (el) el.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch {
      // Sense QR: queda el codi i l'enllaç.
    }
  }
}

// ---------- Accions ----------

function comprovarCampio() {
  if (!mestre) return;
  const c = calcular(torneig);
  if (c.campio && torneig.campioVist !== c.campio) {
    torneig = { ...torneig, campioVist: c.campio };
    desarTorneig();
    ui.pantalla = 'campio';
  }
}

function esborrarTorneigLocal() {
  // Si el torneig no s'ha acabat, deixa de sortir com a "en joc" als altres dispositius.
  if (torneig && mestre && xarxa && !calcular(torneig).campio) {
    const codi = xarxa.codi;
    sincro()
      .then((s) => s.esborrarResum(codi))
      .catch(() => {});
  }
  torneig = null;
  xarxa = null;
  deixarDeVigilar?.();
  deixarDeVigilar = null;
  desar(CLAU_TORNEIG, null);
  desar(CLAU_XARXA, null);
}

/**
 * Tanca el torneig en aquest dispositiu: si té campió es guarda a l'historial, i en obrir l'app es veu l'inici.
 * El torneig continua consultable des de l'historial.
 */
async function finalitzarTorneig() {
  if (!torneig || !mestre || vistaHistorial || consulta) return false;
  const acabat = !!calcular(torneig).campio;
  const ok = acabat
    ? await confirmar("Es guardarà a l'historial i l'app tornarà a la pantalla d'inici.", { icona: '🏁', titol: 'Finalitzar el torneig', acceptar: 'Finalitzar' })
    : await confirmar("El torneig encara no té campió. Si el finalitzes, no es guardarà a l'historial.", { icona: '⚠️', titol: 'Finalitzar sense campió?', acceptar: 'Finalitzar', perill: true });
  if (!ok) return false;
  if (acabat) {
    arxivar(torneig);
    if (xarxa) {
      const codi = xarxa.codi;
      const resum = resumTorneig(torneig);
      sincro()
        .then((s) => s.publicarResum(codi, resum))
        .catch((error) => console.warn("No s'ha pogut guardar a l'historial compartit:", error));
    }
  }
  tancarModal();
  esborrarTorneigLocal();
  history.replaceState(null, '', location.pathname);
  ui.pantalla = 'inici';
  ui.pestanya = 'partits';
  ui.equipMarcat = null;
  window.scrollTo(0, 0);
  return true;
}

async function nouTorneig() {
  if (torneig && mestre && !(await confirmar("S'esborrarà el torneig actual.", { icona: '🔄', titol: 'Nou torneig', acceptar: 'Començar-ne un de nou', perill: true }))) return false;
  sortirModeLectura();
  esborrarTorneigLocal();
  ui.pantalla = 'inscripcions';
  ui.formatTriat = null;
}

const accions = {
  async crear() {
    if (!potCrear()) return false;
    if (torneig && !(await confirmar("Ja hi ha un torneig en marxa. Si en crees un de nou, s'esborrarà.", { icona: '⚠️', titol: 'Crear un torneig nou', acceptar: 'Crear-ne un de nou', perill: true }))) return false;
    esborrarTorneigLocal();
    ui.pantalla = 'inscripcions';
  },
  continuar() {
    ui.pantalla = 'joc';
  },
  'anar-inici'() {
    tancarModal();
    sortirModeLectura();
    ui.pantalla = 'inici';
  },
  'anar-historial'() {
    tancarModal();
    sortirModeLectura();
    history.replaceState(null, '', location.pathname);
    ui.pantalla = 'historial';
    carregarHistorialXarxa();
    window.scrollTo(0, 0);
  },
  'anar-estadistiques'() {
    ui.pantalla = 'estadistiques';
    carregarEstadistiques();
    window.scrollTo(0, 0);
  },
  'fitxa-equip'(el) {
    const f = ui.estadistiques?.llista[Number(el.dataset.i)];
    if (f) modalFitxaEquip(f);
    return false;
  },
  'obrir-historial'(el) {
    if (el.dataset.codi) {
      entrarConsulta(el.dataset.codi, 'historial');
      window.scrollTo(0, 0);
      return false;
    }
    obrirHistorial(el.dataset.id);
  },
  'esborrar-historial'() {
    esborrarDeLHistorial();
    return false;
  },
  'anar-seguir'() {
    ui.pantalla = 'seguir';
  },
  seguir() {
    const codi = String(document.getElementById('codi-seguir')?.value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (codi.length !== 5) {
      document.getElementById('error-seguir').textContent = 'El codi té 5 lletres o números.';
      return false;
    }
    history.replaceState(null, '', `?t=${codi}`);
    entrarConsulta(codi);
    return false;
  },
  'seguir-codi'(el) {
    const codi = el.dataset.codi;
    history.replaceState(null, '', `?t=${codi}`);
    entrarConsulta(codi);
    return false;
  },
  async 'fer-me-mestre'() {
    const codi = consulta?.codi;
    if (!codi) return false;
    if (carregarTorneigLocal() && !(await confirmar('Aquest dispositiu ja tenia un torneig desat, que es perdrà.', { icona: '⚠️', acceptar: 'Continuar', perill: true }))) return false;
    const pin = await demanarPin('Escriu el PIN de màster del torneig (surt al menú del dispositiu màster).');
    if (!pin) return false;
    sincro()
      .then((s) => s.ferMeMestre(codi, pin.trim()))
      .then((estat) => {
        consulta?.aturar?.();
        consulta = null;
        mestre = true;
        marcarRol('organitzador');
        torneig = estat;
        xarxa = { codi, pin: pin.trim() };
        desar(CLAU_TORNEIG, torneig);
        desar(CLAU_XARXA, xarxa);
        vigilarMestre();
        tancarModal();
        history.replaceState(null, '', location.pathname);
        ui.pantalla = 'joc';
        pintar();
        avisar('Ara aquest dispositiu és el màster del torneig.', { icona: '✅' });
      })
      .catch((error) => avisar(error?.message === 'El PIN no és correcte.' ? error.message : "No s'ha pogut canviar el màster. Comprova la connexió.", { icona: '⚠️' }));
    return false;
  },
  async actualitzar() {
    let nova = null;
    try {
      nova = await versioPublicada();
    } catch {
      // sense connexió
    }
    if (!nova) {
      await avisar('Ara no es pot comprovar si hi ha una versió nova. Torna-ho a provar quan hi hagi internet.', { icona: '📡', titol: 'Sense connexió' });
      return false;
    }
    if (nova === VERSIO_APP) {
      await avisar(`Aquest dispositiu ja té la darrera versió (${VERSIO_APP}).`, { icona: '✅', titol: 'Ja està al dia' });
      return false;
    }
    const escrit = [...document.querySelectorAll('.gols')].some((c) => c.value !== c.defaultValue);
    if (escrit && !(await confirmar('Hi ha gols escrits que encara no s\'han desat i es perdran.', { icona: '🔄', titol: 'Actualitzar ara?', acceptar: 'Actualitzar' }))) return false;
    tancarModal();
    await recarregarNet();
    return false;
  },
  'mostrar-pin'(el) {
    const pin = el.parentElement.querySelector('.pin');
    const amagat = pin.textContent === '••••';
    pin.textContent = amagat ? pin.dataset.pin : '••••';
    el.textContent = amagat ? 'Amagar' : 'Mostrar';
    return false;
  },
  compartir() {
    const url = enllacConsulta(xarxa.codi);
    if (esNatiu) compartirEnllac({ title: 'Torneig de futbolí', text: `Segueix el torneig en directe (codi ${xarxa.codi}):`, url });
    else if (navigator.share) navigator.share({ title: 'Torneig de futbolí', text: `Segueix el torneig en directe (codi ${xarxa.codi}):`, url }).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => avisar('Enllaç copiat.', { icona: '📋' }), () => {});
    return false;
  },
  'anar-inscripcions'() {
    ui.pantalla = 'inscripcions';
  },
  'veure-opcions'() {
    ui.pantalla = 'opcions';
    window.scrollTo(0, 0);
  },
  'triar-format'(el) {
    ui.formatTriat = el.dataset.id;
  },
  'millor-de'(el) {
    const f = el.dataset.fase;
    esborrany.millorDe[f] = esborrany.millorDe[f] === 3 ? 1 : 3;
    desarEsborrany();
  },
  comencar() {
    const triada = llistaOpcions().find((o) => o.format.id === ui.formatTriat);
    if (!triada || triada.estat === 'no') return;
    const fases = fasesDelFormat(triada.format);
    const millorDe = Object.fromEntries(FASES_CONFIGURABLES.map((f) => [f, fases.includes(f) ? esborrany.millorDe[f] : 1]));
    marcarRol('organitzador');
    torneig = crearTorneig({
      nom: esborrany.nom.trim(),
      noms: llegirEquips(esborrany.text),
      format: triada.format,
      millorDe,
      tercerLloc: esborrany.tercerLloc && teTercerLloc(triada.format),
      config: esborrany.config,
    });
    desarTorneig();
    ui.pantalla = 'joc';
    ui.pestanya = 'partits';
    window.scrollTo(0, 0);
  },
  previsualitzar(el) {
    const o = llistaOpcions().find((x) => x.format.id === el.dataset.id);
    if (!o) return false;
    const fases = fasesDelFormat(o.format);
    const millorDe = Object.fromEntries(FASES_CONFIGURABLES.map((f) => [f, fases.includes(f) ? esborrany.millorDe[f] : 1]));
    // Només per veure'l: els equips en l'ordre escrit, sense sorteig. No es desa enlloc.
    const prova = crearTorneig({
      noms: llegirEquips(esborrany.text),
      format: o.format,
      millorDe,
      tercerLloc: esborrany.tercerLloc && teTercerLloc(o.format),
      config: esborrany.config,
      aleatori: () => 0.5,
    });
    const c = calcular(prova);
    // arbre() mira el torneig actual per saber si té grups: el canviem un moment pel de prova.
    const [desQuadre, real] = [ui.quadreDes, torneig];
    ui.quadreDes = null;
    torneig = prova;
    let quadre;
    try {
      quadre = arbre(c);
    } finally {
      torneig = real;
      ui.quadreDes = desQuadre;
    }
    obrirModal(`
      <div class="previsualitzacio">
        <h2>${escapar(o.titol)}</h2>
        <p class="suau centre">${escapar(o.detall)}</p>
        ${quadre ? `<div class="prev-quadre">${quadre}</div>` : '<p class="suau centre">Aquest format no té eliminatòries: guanya el primer de la lliga.</p>'}
        <p class="suau centre prev-nota">Només és una vista prèvia: en començar, el sorteig repartirà els equips als grups.</p>
      </div>`);
    // Que el quadre hi càpiga sencer, sense haver de desplaçar-lo de costat.
    const caixa = modalCos.querySelector('.prev-quadre');
    const dins = caixa?.querySelector('.qd-tot');
    if (dins) {
      const ample = dins.scrollWidth;
      if (ample > caixa.clientWidth - 4) dins.style.zoom = ((caixa.clientWidth - 4) / ample).toFixed(3);
    }
    return false;
  },
  'obrir-jugat'(el) {
    if (!mestre) return false;
    const id = el.dataset.partit;
    ui.jugatObert = ui.jugatObert === id ? null : id;
    if (!ui.jugatObert) ui.editant.delete(id);
  },
  pestanya(el) {
    ui.pestanya = el.dataset.pestanya;
  },
  'quadre-des'(el) {
    ui.quadreDes = el.dataset.fase || null;
  },
  gol(el) {
    if (!mestre || !torneig) return false;
    const c = calcular(torneig);
    const p = c.ara;
    if (!p) return false;
    const d = directeDe(p) ?? { partides: [], a: 0, b: 0 };
    const costat = el.dataset.costat;
    const dir = Number(el.dataset.dir);
    let { partides, a, b } = { partides: [...d.partides], a: d.a, b: d.b };
    if (dir > 0) {
      if (a + b >= GOLS_PARTIDA || resumEnfrontament(partides, p.millorDe).guanyador) return false;
      if (costat === 'a') a++;
      else b++;
      if (a + b === GOLS_PARTIDA) {
        partides.push([a, b]);
        a = 0;
        b = 0;
      }
    } else {
      // A zero, es torna a obrir l'última partida acabada (per desfer un gol de més).
      if (a === 0 && b === 0 && partides.length) [a, b] = partides.pop();
      if (costat === 'a' && a > 0) a--;
      else if (costat === 'b' && b > 0) b--;
      else return false;
    }
    torneig = { ...torneig, enDirecte: { id: p.id, partides, a, b } };
    desarTorneig();
  },
  async 'compartir-resultat'(el) {
    if (!torneig) return false;
    const c = calcular(torneig);
    if (!c.campio) return false;
    const p = podi(c);
    const resultat = (x) => {
      const [a, b] = x.millorDe === 1 ? x.partides[0] : [x.resum.guanyadesA, x.resum.guanyadesB];
      return x.a === c.campio ? `${a}-${b}` : `${b}-${a}`;
    };
    const dades = {
      nom: nomTorneig(torneig),
      data: dataCurta(torneig.creat),
      equips: torneig.equips.length,
      campio: c.nom(p.campio),
      segon: c.nom(p.segon),
      tercer: c.nom(p.tercer),
      cami: camiDelCampio(c).map((x) => ({ fase: NOM_FASE[x.fase] ?? x.fase, rival: c.nom(x.a === c.campio ? x.b : x.a), resultat: resultat(x) })),
    };
    el.disabled = true;
    try {
      const { imatgeResultat, compartirImatge } = await import('./compartir.js');
      const imatge = await imatgeResultat(dades);
      const nomFitxer = `${dades.nom.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'torneig'}.png`;
      const com = await compartirImatge(imatge, nomFitxer, dades.nom);
      if (com === 'descarregat') avisar("S'ha descarregat la imatge del resultat.", { icona: '🖼️' });
    } catch (error) {
      console.warn(error);
      avisar("No s'ha pogut crear la imatge.", { icona: '⚠️' });
    } finally {
      el.disabled = false;
    }
    return false;
  },
  async installar() {
    if (promptInstallacio) {
      promptInstallacio.prompt();
      await promptInstallacio.userChoice.catch(() => {});
      promptInstallacio = null;
    } else {
      await avisar("A l'iPhone o l'iPad: obre aquesta pàgina amb Safari, toca el botó Compartir (el quadrat amb la fletxa) i tria «Afegir a la pantalla d'inici».", { icona: '📲', titol: "Instal·lar l'app" });
    }
  },
  'marcar-equip'(el) {
    if (esModeTV() || el.closest('.tv-panell, .tv')) {
      modalHistorial(el.dataset.equip);
      return false;
    }
    ui.equipMarcat = ui.equipMarcat === el.dataset.equip ? null : el.dataset.equip;
  },
  'quadre-complet'() {
    ui.quadreComplet = true;
    document.body.classList.add('sense-scroll');
    // A pantalla completa i apaisat, si el mòbil ho permet.
    if (esNatiu) {
      pantallaCompleta(true);
      return;
    }
    const doc = document.documentElement;
    Promise.resolve(doc.requestFullscreen?.({ navigationUI: 'hide' }))
      .then(() => screen.orientation?.lock?.('landscape'))
      .catch(() => {});
  },
  'tancar-quadre'() {
    tancarQuadreComplet();
  },
  historial(el) {
    modalHistorial(el.dataset.equip);
    return false;
  },
  menu() {
    modalMenu();
    return false;
  },
  'tancar-modal'() {
    tancarModal();
    return false;
  },
  async esborrar(el) {
    const id = el.closest('.partit').dataset.partit;
    const abans = calcular(torneig);
    const p = abans.perId.get(id);
    if (!p) return false;
    const text = `${abans.nom(p.a)} – ${abans.nom(p.b)}. El partit tornarà a la llista per jugar.`;
    if (!(await confirmar(text, { icona: '🗑', titol: 'Esborrar el resultat', acceptar: 'Esborrar', perill: true }))) return false;
    ui.oblidarEscrits = true;
    return aplicarResultat(abans, p, []);
  },
  'desar-partit'(el) {
    return desarPartit(el.closest('.partit'));
  },
  modificar(el) {
    ui.editant.add(el.closest('.partit').dataset.partit);
  },
  cancellar(el) {
    ui.oblidarEscrits = true;
    ui.editant.delete(el.closest('.partit').dataset.partit);
  },

  'veure-campio'() {
    ui.pantalla = 'campio';
  },
  'veure-torneig'() {
    ui.pantalla = 'joc';
  },
  'panell-tv'(el) {
    mostrarPanellTV(Number(el.dataset.i));
    clearInterval(rellotgeTV);
    rellotgeTV = null;
    ajustarTV(); // torna a començar el compte
    return false;
  },
  'musica-campio'(el) {
    el.classList.remove('crida');
    sonarCelebracio();
    return false;
  },
  finalitzar() {
    return finalitzarTorneig();
  },
  'nou-torneig'() {
    tancarModal();
    return nouTorneig();
  },
};

// Accions que canvien alguna cosa. Un dispositiu de consulta només pot mirar: no crea torneigs ni esborra
// l'historial; i dins d'un torneig, només el màster apunta, modifica, esborra o finalitza.
const ACCIONS_ORGANITZADOR = new Set(['crear', 'anar-inscripcions', 'veure-opcions', 'triar-format', 'millor-de', 'comencar', 'esborrar-historial', 'nou-torneig']);
const ACCIONS_MESTRE = new Set(['gol', 'desar-partit', 'modificar', 'cancellar', 'esborrar', 'finalitzar', 'nou-torneig']);

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-accio]');
  if (!el || el.disabled) return;
  const accio = accions[el.dataset.accio];
  if (!accio) return;
  if (ACCIONS_ORGANITZADOR.has(el.dataset.accio) && !potCrear()) return;
  if (ACCIONS_MESTRE.has(el.dataset.accio) && !mestre) return;
  const resultat = accio(el);
  if (resultat instanceof Promise) resultat.then((v) => v !== false && pintar()).catch((e) => console.error(e));
  else if (resultat !== false) pintar();
});

modal.addEventListener('click', (ev) => {
  if (ev.target === modal) tancarModal();
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'equips' || ev.target.id === 'nom-torneig') {
    if (ev.target.id === 'equips') esborrany.text = ev.target.value;
    else esborrany.nom = ev.target.value;
    desarEsborrany();
    actualitzarComptador();
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.camp) {
    if (el.dataset.camp === 'tercerLloc') esborrany.tercerLloc = el.checked;
    else {
      const valor = Number(el.value);
      const limits = { tempsDisponible: [30, 720], minutsPartida: [2, 20], minutsCanvi: [0, 10] }[el.dataset.camp];
      if (Number.isFinite(valor)) esborrany.config[el.dataset.camp] = Math.min(limits[1], Math.max(limits[0], valor));
    }
    desarEsborrany();
    pintar();
    return;
  }
});

/** Desa el resultat escrit a la targeta d'un partit (en prémer "Desar"). */
function desarPartit(targeta) {
  const abans = calcular(torneig);
  const p = abans.perId.get(targeta.dataset.partit);
  if (!p) return false;
  const files = [];
  for (const c of targeta.querySelectorAll('.gols')) {
    c.classList.remove('malament');
    (files[c.dataset.i] ??= [])[c.dataset.costat] = c.value;
  }
  const r = llegirPartides(files, p.millorDe);
  if (r.error) {
    targeta.querySelector('.error').textContent = r.error;
    targeta.querySelectorAll(`[data-fila="${r.fila}"] .gols`).forEach((c) => c.classList.add('malament'));
    return false;
  }
  return aplicarResultat(abans, p, r.partides);
}

/** Desa (o esborra) un resultat; si fa canviar creuaments ja jugats, ho avisa abans. */
async function aplicarResultat(abans, p, partides) {
  const nou = desarResultat(torneig, p, partides);
  const despres = calcular(nou);
  const perduts = abans.partits.filter((x) => x.id !== p.id && x.acabat && !despres.perId.get(x.id)?.acabat).length;
  if (
    perduts &&
    !(await confirmar(
      `Aquest canvi fa variar els creuaments: ${perduts === 1 ? '1 resultat posterior deixarà' : `${perduts} resultats posteriors deixaran`} de valer i s'haurà de tornar a jugar.`,
      { icona: '⚠️', titol: 'Canvien els creuaments', acceptar: 'Continuar', perill: true },
    ))
  ) {
    return false;
  }
  torneig = nou;
  if (torneig.enDirecte?.id === p.id) torneig = { ...torneig, enDirecte: null };
  ui.editant.delete(p.id);
  desarTorneig();
  comprovarCampio();
  return true;
}

// Passar a la casella següent amb "Intro" al teclat del mòbil.
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || !ev.target.classList.contains('gols')) return;
  const totes = [...ev.target.closest('.partit').querySelectorAll('.gols')];
  const seguent = totes[totes.indexOf(ev.target) + 1];
  if (seguent) {
    ev.preventDefault();
    seguent.focus();
  } else ev.target.blur();
});

// ---------- Arrossegar partits per canviar l'ordre de la cua (només el màster) ----------

const idsCua = (llista) => [...llista.querySelectorAll('.partit.movible')].map((e) => e.dataset.partit);

document.addEventListener('pointerdown', (ev) => {
  const nansa = ev.target.closest('.nansa');
  if (!nansa || !mestre || !torneig || arrossegament) return;
  const carta = nansa.closest('.partit');
  const llista = carta?.closest('.llista-cua');
  if (!llista) return;
  ev.preventDefault();
  nansa.setPointerCapture?.(ev.pointerId);
  arrossegament = { carta, llista, inici: ev.pageY, dalt: carta.getBoundingClientRect().top + scrollY, abans: idsCua(llista).join() };
  carta.classList.add('arrossegant');
});

document.addEventListener('pointermove', (ev) => {
  const a = arrossegament;
  if (!a) return;
  ev.preventDefault();
  // Desplaçament automàtic a prop de les vores de la pantalla.
  if (ev.clientY < 70) scrollBy(0, -12);
  else if (ev.clientY > innerHeight - 70) scrollBy(0, 12);
  const y = ev.clientY + scrollY;
  for (const altra of a.llista.querySelectorAll('.partit.movible')) {
    if (altra === a.carta) continue;
    const r = altra.getBoundingClientRect();
    const mig = r.top + scrollY + r.height / 2;
    const posicio = a.carta.compareDocumentPosition(altra);
    if (posicio & Node.DOCUMENT_POSITION_PRECEDING && y < mig) {
      altra.before(a.carta);
      break;
    }
    if (posicio & Node.DOCUMENT_POSITION_FOLLOWING && y > mig) {
      altra.after(a.carta);
    }
  }
  a.carta.style.transform = '';
  const natural = a.carta.getBoundingClientRect().top + scrollY;
  a.carta.style.transform = `translateY(${a.dalt + (y - a.inici) - natural}px)`;
});

function acabarArrossegament() {
  const a = arrossegament;
  if (!a) return;
  arrossegament = null;
  a.carta.classList.remove('arrossegant');
  a.carta.style.transform = '';
  const ids = idsCua(a.llista);
  if (ids.join() !== a.abans && torneig) {
    const c = calcular(torneig);
    torneig = ordenarCua(torneig, [...(c.ara ? [c.ara.id] : []), ...ids]);
    desarTorneig();
  }
  pintar();
}
document.addEventListener('pointerup', acabarArrossegament);
document.addEventListener('pointercancel', acabarArrossegament);

// En girar la tauleta (o canviar la mida de la finestra) es torna a pintar amb una o dues columnes.
matchMedia('(min-width: 1000px) and (orientation: landscape)').addEventListener('change', () => pintar());

// L'hora prevista de final s'actualitza cada minut sense tornar a pintar (per no perdre el que s'està escrivint).
setInterval(() => {
  const el = document.getElementById('hora-fi');
  if (el && torneig) el.textContent = horaFi(calcular(torneig));
}, 60000);

// En obrir l'app: un enllaç ?t=CODI obre el mode consulta (si aquest dispositiu no és el màster d'aquell torneig).
const codiEnllac = new URLSearchParams(location.search).get('t')?.toUpperCase().replace(/[^A-Z0-9]/g, '');
if (codiEnllac && !(torneig && xarxa?.codi === codiEnllac)) {
  entrarConsulta(codiEnllac);
} else {
  if (codiEnllac) history.replaceState(null, '', location.pathname);
  pintar();
  if (torneig) {
    arxivar(torneig); // per si ja estava acabat abans que existís l'historial
    publicar(); // torna a enviar l'estat (per si l'última vegada no hi havia connexió)
    vigilarMestre();
  }
}

sincro()
  .then((s) =>
    s.vigilarConnexio((enLinia) => {
      ui.enLinia = enLinia;
      actualitzarIndicadorXarxa();
    }),
  )
  .catch(() => {});

// Es recarrega sola quan hi ha una versió nova, però mai mentre s'escriu un resultat o hi ha una finestra oberta.
// Els gols que omple el marcador en directe no compten: estan desats a Firebase i tornen després de recarregar.
// App Android: el botó enrere tanca el que hi hagi obert (diàleg, celebració, finestra, quadre a pantalla completa);
// si no hi ha res obert, l'app es posa en segon pla (no es tanca: el torneig continua on era).
if (esNatiu) {
  enBotoEnrere(() => {
    if (tancarDialeg) return tancarDialeg(dialeg.querySelector('.dialeg-pin') ? null : false);
    const tancarCel = document.querySelector('#celebracio .cel-tancar');
    if (tancarCel) return tancarCel.click();
    if (!modal.hidden) return tancarModal();
    if (ui.quadreComplet) {
      tancarQuadreComplet();
      return pintar();
    }
    minimitzar();
  });
}

vigilarActualitzacions(
  () =>
    modal.hidden &&
    dialeg.hidden &&
    !ui.editant.size &&
    ![...document.querySelectorAll('.gols')].some((c) => c.value !== c.defaultValue),
);

# Torneig de Futbolí — La Sitgetana

App web per organitzar tornejos de futbolí en una sola taula. Funciona al navegador de qualsevol mòbil,
tauleta o ordinador, sense instal·lar res (es pot afegir a la pantalla d'inici).

## Com funciona

1. **Inscripcions**: un equip per línia.
2. **Format**: l'app proposa totes les maneres possibles de muntar el torneig amb aquells equips
   (lliga, grups + eliminatòria o eliminatòria directa), amb els partits, la durada i l'hora prevista de final.
   Es pot triar a cada fase si es juga a 1 partida o al millor de 3, i si hi ha partit pel 3r lloc.
3. **Joc**: "Ara juguen" i "Següent", resultats partida a partida (cada partida, 11 gols entre els dos equips),
   classificacions dels grups i quadre de l'eliminatòria. L'hora de final es recalcula amb el ritme real.
4. El torneig es desa al dispositiu: si es tanca l'app, es pot continuar.

Desempat als grups: enfrontament directe, diferència de partides, diferència de gols i gols a favor.
Els millors terceres/segons de grups de mides diferents es comparen per partit jugat.

## Codi

- `index.html`, `css/estil.css`, `js/app.js`: pantalles.
- `js/domini/`: regles del torneig (formats, durades, calendari, classificació, eliminatòria), sense pantalles.
- `tests/`: proves de les regles. Per executar-les cal Node 20 o més nou: `npm test`.

No cal compilar res: es publica tal qual amb GitHub Pages.

## Diversos dispositius (Firebase)

Un dispositiu és el **màster** (apunta resultats) i la resta el segueixen en directe en **mode consulta**,
amb el codi QR o l'enllaç del menú (`…/?t=CODI`), o escrivint el codi a "Seguir un torneig".
Amb el **PIN** del màster, un altre dispositiu pot passar a portar el torneig.

Una tauleta de consulta en horitzontal mostra el **mode TV**: a dalt el partit que es juga en gran (amb el
marcador en directe) i a sota un panell que, durant la fase de grups, canvia sol cada 10 segons (quan s'arriba al quadre, es queda fix al quadre) (classificacions, propers partits, últims resultats i,
un cop acabada la fase de grups o la lliga, el quadre). A sota hi ha el nom de cada panell: el que es veu es va omplint de daurat fins que passa al següent, i tocant-ne un es tria. Tocant qualsevol equip s'obre la seva **fitxa**: estat (en joc, eliminat,
campió), posició al grup, partits guanyats i perduts, gols a favor i en contra, el pròxim partit i tots els que ha jugat.

- `js/sincro.js`: connexió amb Firebase Realtime Database (projecte `torneig-futboli`).
- `database.rules.json`: regles de la base de dades (cal copiar-les a la consola de Firebase:
  Realtime Database → Regles). Només el màster pot escriure l'estat; canviar de màster exigeix el PIN.
- Cal tenir activat l'inici de sessió **Anònim** (Authentication → Sign-in method).
- `js/vendor/`: Firebase i el generador de QR empaquetats (`npm install && npm run vendor` per regenerar-los).

Si no hi ha internet, el màster continua funcionant sol i envia l'estat quan torna la connexió.

## Historial

Quan un torneig acaba, el màster en desa un resum a `historial/{codi}` (Firebase) i una còpia al dispositiu.
Qualsevol dispositiu veu l'historial i pot obrir els torneigs (en mode consulta). Per esborrar-ne un cal
ser-ne el màster o saber-ne el PIN, i mai des d'un dispositiu de consulta: aquests només poden mirar (no creen
torneigs, no apunten ni modifiquen resultats i no esborren res). Sense connexió es mostren només els torneigs acabats al dispositiu.

## Versions

Quan s'obre l'app, o s'hi torna després de tenir-la en segon pla, es mira `versio.txt` i, si hi ha una
versió nova, es recarrega sola. Al menú es veu la versió de cada dispositiu i hi ha el botó «Actualitzar ara». **A cada canvi que es publiqui cal pujar `VERSIO_APP`
(`js/actualitzacio.js`) i posar el mateix text a `versio.txt`**; `npm test` comprova que coincideixen.

## Pantalles

- A dalt, el nom del torneig i una barra de progrés per fases (grups, quarts, semis, final) amb l'hora prevista de final.
- A baix, la barra de navegació: Partits, Jugats, Grups, Quadre i Menú.
- «Jugats» és una línia de temps amb l'hora de cada partit i les pauses llargues. El màster en toca un per modificar-lo.
- A la tauleta en horitzontal, dues columnes: a l'esquerra el partit que es juga i la cua; a la dreta, els grups l'un al
  costat de l'altre i el quadre.

## Durant el torneig

- **Marcador en directe**: el màster suma gols amb + i − al partit que es juga; els altres dispositius el veuen al
  moment. Quan una partida arriba als 11 gols, el resultat passa a les caselles i només cal prémer Desar.
- **Canviar l'ordre**: a «Propers partits», el màster arrossega un partit per la nansa ⠿ amunt o avall (per exemple,
  si un equip ha de marxar). El que s'està jugant ara no es mou.
- La pantalla no s'apaga mentre es veu un torneig en joc.
- Al final, **Compartir el resultat** crea una imatge amb el podi i el camí del campió.
- A l'historial, **Estadístiques** de tots els torneigs (títols, finals, % de victòries i palmarès de cada equip).

## Icona

Les icones (web, PWA i favicon) es generen amb `node eines/icona/generar.cjs` a partir de `eines/icona/dibuix.svg.txt`, amb el mateix format que Kasa Fit. Si canvien, cal pujar el `?v=` de `manifest.json` i `index.html`.

A la pantalla de format, cada opció té **Veure el quadre**: mostra com quedarien les eliminatòries (amb «Equip 1», «Equip 2»…), sense sortejar ni començar res.

## App Android (APK)

L'app Android és la mateixa web dins d'una app (Capacitor): en obrir-la carrega
https://zzdantezz1971.github.io/Torneig-Futbolin/, així que **cada canvi publicat arriba sol a l'app**, sense
reinstal·lar res. Dins l'app la pantalla es manté encesa, el quadre a pantalla completa amaga les barres
d'Android, compartir obre el menú d'Android i el botó enrere tanca el que hi hagi obert (si no, l'app es
posa en segon pla). Sense internet en obrir-la, surt una pàgina «Sense connexió» que torna a provar sola.

- Descàrrega (sempre l'última): https://github.com/zzDantezz1971/Torneig-Futbolin/releases/latest/download/torneig-futboli.apk
- La genera GitHub Actions (`.github/workflows/android.yml`) quan canvia la part Android (`android/`,
  `capacitor.config.json`, `eines/android/`, paquets) o a mà: *Actions → App Android → Run workflow*.
- Va signada amb una clau fixa (`android/app/debug.keystore`): cada APK nou s'instal·la a sobre de l'anterior
  sense perdre dades.
- Les icones d'Android i la pantalla d'arrencada surten de `node eines/icona/generar.cjs`.
- Codi propi de l'app: `js/natiu.js` (a la web no fa res) i `js/vendor/capacitor.js` (`npm run vendor`).

// Punt d'entrada per empaquetar el nucli de Capacitor (npm run vendor). A la web no fa res;
// dins l'app Android dona accés a les funcions del mòbil (js/natiu.js).
export { Capacitor, registerPlugin, SystemBars } from '@capacitor/core';

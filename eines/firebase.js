// Punt d'entrada per empaquetar només les parts de Firebase que fa servir l'app (npm run vendor).
export { initializeApp } from 'firebase/app';
export { getAuth, signInAnonymously } from 'firebase/auth';
export { getDatabase, ref, get, set, update, onValue, goOnline } from 'firebase/database';

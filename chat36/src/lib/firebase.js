import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'chat36-demo.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'chat36-demo',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'chat36-demo.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:demo',
};

export const DEFAULT_GROUP_ID = '36-class';
export const DEFAULT_GROUP_NAME = '36 Class';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);

const shouldUseEmulators =
  import.meta.env.VITE_USE_EMULATORS === 'true' ||
  (import.meta.env.VITE_USE_EMULATORS !== 'false' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));

if (shouldUseEmulators && !globalThis.__CHAT36_EMULATORS_CONNECTED__) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  globalThis.__CHAT36_EMULATORS_CONNECTED__ = true;
}

export async function ensureAnonymousUser() {
  if (auth.currentUser) {
    return auth.currentUser;
  }
  const cred = await signInAnonymously(auth);
  return cred.user;
}

export async function ensureDefaultGroup() {
  const ref = doc(db, 'groups', DEFAULT_GROUP_ID);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        name: DEFAULT_GROUP_NAME,
        description: 'Shared default room for Cloud Computing 36',
        isDefault: true,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Another concurrent visitor may have created it simultaneously.
    }
  }
}

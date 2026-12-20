import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getAuth, Auth } from 'firebase/auth';

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  );
}

/**
 * Modo demo local: solo en desarrollo (`npm run dev`) y sin Firebase
 * configurado. Los datos quedan en localStorage y el panel entra como
 * administrador general de prueba. En producción sin Firebase NO hay
 * acceso al panel: hace falta configurar el proyecto (ver README).
 */
export function isLocalDemo(): boolean {
  return !isFirebaseConfigured() && process.env.NODE_ENV === 'development';
}

function ensureApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  if (app) return app;
  try {
    if (!getApps().length) {
      app = initializeApp({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      });
    } else {
      app = getApps()[0];
    }
    return app;
  } catch (e) {
    console.warn('Firebase no disponible', e);
    return null;
  }
}

export function getDb(): Firestore | null {
  if (db) return db;
  const a = ensureApp();
  if (!a) return null;
  try {
    db = getFirestore(a);
    return db;
  } catch (e) {
    console.warn('Firestore no disponible', e);
    return null;
  }
}

export function getAuthInstance(): Auth | null {
  if (auth) return auth;
  const a = ensureApp();
  if (!a) return null;
  try {
    auth = getAuth(a);
    return auth;
  } catch (e) {
    console.warn('Firebase Auth no disponible', e);
    return null;
  }
}

/**
 * Correos de administrador general definidos por variable de entorno
 * (NEXT_PUBLIC_SUPERADMIN_EMAILS, separados por comas). Al entrar con uno
 * de esos correos, la app le crea sola sus registros de administrador en
 * los tres colegios (colección `coas_admins`, role «superadmin»). Ese
 * correo debe estar también en bootstrapEmails() de firestore.rules.
 */
export function superadminEmails(): string[] {
  return (process.env.NEXT_PUBLIC_SUPERADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isEnvSuperadmin(email: string | null | undefined): boolean {
  if (!email) return false;
  return superadminEmails().includes(email.trim().toLowerCase());
}

'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  User,
} from 'firebase/auth';
import { collection, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { getAuthInstance, getDb, isEnvSuperadmin, isFirebaseConfigured, isLocalDemo } from './firebase';
import { AdminProfile, adminDocId } from './types';
import { SCHOOLS } from './schools';

/**
 * Acceso por correo (Firebase Auth, correo y contraseña).
 *
 * - Administrador de colegio: su registro vive en la colección Firestore
 *   `coas_admins` (un documento por correo y colegio:
 *   `<correo>__<schoolId>` con { email, schoolId, role }). Solo ve los
 *   formularios y respuestas de su colegio.
 * - Administrador general (Gabriel): su correo va en
 *   NEXT_PUBLIC_SUPERADMIN_EMAILS. Al entrar, la app le crea/asegura sola
 *   sus registros de administrador en TODOS los colegios con rol
 *   'superadmin' (arranque automático, sin tocar la consola de Firebase).
 *   Las reglas de Firestore llevan ese mismo correo en su lista de arranque
 *   para permitir esa primera creación: si se cambia el correo en la
 *   variable de entorno, hay que cambiarlo también en firestore.rules.
 * - Resultados compartidos: quien no es administrador pero tiene su correo
 *   en el `sharedWith` de algún formulario entra en modo 'shared': solo ve
 *   «Resultados compartidos conmigo», en solo lectura.
 * - Un correo autenticado sin registros y sin resultados compartidos queda
 *   en 'no-access': no ve ningún dato.
 * - Cualquiera puede crear su cuenta con su correo y una contraseña (o
 *   restablecerla); el acceso a datos lo decide coas_admins / sharedWith,
 *   no el hecho de tener cuenta.
 */

export type AuthStatus =
  | 'loading'      // comprobando sesión
  | 'signed-out'   // nadie ha entrado
  | 'no-access'    // entró, pero no está dado de alta ni tiene resultados compartidos
  | 'shared'       // solo resultados compartidos con él (solo lectura)
  | 'admin'        // administrador de un colegio
  | 'superadmin'   // administrador general (todos los colegios)
  | 'unconfigured'; // producción sin Firebase configurado

interface AuthState {
  status: AuthStatus;
  user: User | null;
  profile: AdminProfile | null;
  /** Entró como superadmin por entorno pero no se pudieron crear sus
   *  registros en coas_admins (¿reglas sin publicar?): aviso en el panel. */
  needsAdminDoc: boolean;
  /** Modo demo local (solo desarrollo, sin Firebase). */
  localDemo: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  status: 'loading',
  user: null,
  profile: null,
  needsAdminDoc: false,
  localDemo: false,
  signIn: async () => {},
  signUp: async () => {},
  resetPassword: async () => {},
  signOut: async () => {},
});

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

/** Arranque automático del administrador general: asegura su registro
 *  superadmin en cada colegio. Devuelve true si todo quedó creado. */
async function ensureSuperadminRecords(email: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  try {
    for (const school of SCHOOLS) {
      await setDoc(
        doc(db, 'coas_admins', adminDocId(email, school.id)),
        { email, schoolId: school.id, role: 'superadmin', updatedAt: Date.now() },
        { merge: true }
      );
    }
    return true;
  } catch (e) {
    console.warn('No se pudieron crear los registros de administrador general en coas_admins', e);
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [needsAdminDoc, setNeedsAdminDoc] = useState(false);
  const localDemo = isLocalDemo();

  useEffect(() => {
    if (localDemo) {
      // Demo local de desarrollo: administrador general de prueba, datos en localStorage.
      setProfile({ email: 'demo@coas.local', role: 'superadmin' });
      setStatus('superadmin');
      return;
    }
    if (!isFirebaseConfigured()) {
      setStatus('unconfigured');
      return;
    }
    const auth = getAuthInstance();
    if (!auth) {
      setStatus('unconfigured');
      return;
    }
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u || !u.email) {
        setProfile(null);
        setNeedsAdminDoc(false);
        setStatus('signed-out');
        return;
      }
      const email = u.email.trim().toLowerCase();
      const envSuper = isEnvSuperadmin(email);
      const db = getDb();

      // Arranque automático: el administrador general se da de alta solo
      // en los tres colegios la primera vez que entra.
      let bootstrapOk = true;
      if (envSuper) bootstrapOk = await ensureSuperadminRecords(email);

      let records: AdminProfile[] = [];
      try {
        if (db) {
          const snap = await getDocs(query(collection(db, 'coas_admins'), where('email', '==', email)));
          records = snap.docs.map((d) => d.data() as AdminProfile);
        }
      } catch (e) {
        console.warn('No se pudo leer coas_admins', e);
      }

      if (envSuper || records.some((r) => r.role === 'superadmin')) {
        setProfile({ email, role: 'superadmin' });
        setNeedsAdminDoc(envSuper && !bootstrapOk);
        setStatus('superadmin');
        return;
      }
      const adminRecord = records.find((r) => r.role === 'admin' && r.schoolId);
      if (adminRecord) {
        setProfile({ email, schoolId: adminRecord.schoolId, role: 'admin' });
        setNeedsAdminDoc(false);
        setStatus('admin');
        return;
      }
      // ¿Tiene resultados compartidos? Entonces entra en solo lectura.
      try {
        if (db) {
          const snap = await getDocs(
            query(collection(db, 'coas_forms'), where('sharedWith', 'array-contains', email), limit(1))
          );
          if (!snap.empty) {
            setProfile({ email, role: 'viewer' });
            setNeedsAdminDoc(false);
            setStatus('shared');
            return;
          }
        }
      } catch (e) {
        console.warn('No se pudo comprobar los resultados compartidos', e);
      }
      setProfile(null);
      setNeedsAdminDoc(false);
      setStatus('no-access');
    });
    return unsub;
  }, [localDemo]);

  async function signIn(email: string, password: string) {
    const auth = getAuthInstance();
    if (!auth) throw new Error('Firebase no está configurado.');
    await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  }

  async function signUp(email: string, password: string) {
    const auth = getAuthInstance();
    if (!auth) throw new Error('Firebase no está configurado.');
    await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  }

  async function resetPassword(email: string) {
    const auth = getAuthInstance();
    if (!auth) throw new Error('Firebase no está configurado.');
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  }

  async function signOut() {
    const auth = getAuthInstance();
    if (auth) await fbSignOut(auth);
  }

  return (
    <AuthContext.Provider value={{ status, user, profile, needsAdminDoc, localDemo, signIn, signUp, resetPassword, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

/** Mensaje de error de acceso en español, sin filtrar detalles internos. */
export function authErrorMessage(e: any): string {
  const code = String(e?.code || '');
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Correo o contraseña incorrectos. Si aún no tienes contraseña, crea tu cuenta con «Crear cuenta» o restablece la contraseña.';
  }
  if (code.includes('email-already-in-use')) {
    return 'Ese correo ya tiene cuenta. Entra con tu contraseña o restablécela si no la recuerdas.';
  }
  if (code.includes('weak-password')) return 'La contraseña es demasiado corta: usa al menos 6 caracteres.';
  if (code.includes('invalid-email')) return 'Ese correo no parece válido.';
  if (code.includes('too-many-requests')) return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probarlo.';
  if (code.includes('network')) return 'Sin conexión. Comprueba tu conexión e inténtalo de nuevo.';
  if (code.includes('operation-not-allowed')) {
    return 'El acceso con correo y contraseña aún no está activado en Firebase (Authentication). Avisa a Gabriel.';
  }
  return 'No se pudo completar la operación. Inténtalo de nuevo en un momento.';
}

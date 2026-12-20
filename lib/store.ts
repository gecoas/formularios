import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where, orderBy } from 'firebase/firestore';
import { getDb, isFirebaseConfigured, isLocalDemo } from './firebase';
import { AdminProfile, CoasForm, CoasResponse, adminDocId } from './types';

// Almacenamiento: Firestore si hay config; en desarrollo sin config, localStorage (demo).
// Colecciones COAS (independientes de las de otras apps del mismo proyecto):
//   coas_forms, coas_responses, coas_admins, coas_admin_tokens.
// IMPORTANTE: si Firebase está configurado, los errores de Firestore NO se ocultan:
// se propagan para que la interfaz los muestre en vez de fingir que todo fue bien.

const LS_FORMS = 'coas_forms_v1';
const LS_RESP = 'coas_responses_v1';

function readLS<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}
function writeLS<T>(key: string, items: T[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(items));
}

function useFirestore(): boolean {
  return isFirebaseConfigured();
}

function requireDb() {
  const db = getDb();
  if (!db) throw new Error('Firebase no está configurado correctamente');
  return db;
}

/**
 * Formularios visibles en el panel.
 * - Con `schoolId`: solo los de ese colegio (administrador de colegio, o
 *   administrador general filtrando). La consulta lleva el filtro para que
 *   las reglas de Firestore la acepten: un administrador no puede ni
 *   consultar formularios de otro colegio.
 * - Sin `schoolId`: todos (solo administrador general).
 */
export async function listForms(schoolId?: string): Promise<CoasForm[]> {
  if (useFirestore()) {
    const db = requireDb();
    const q = schoolId
      ? query(collection(db, 'coas_forms'), where('schoolId', '==', schoolId), orderBy('createdAt', 'desc'))
      : query(collection(db, 'coas_forms'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CoasForm);
  }
  const all = readLS<CoasForm>(LS_FORMS);
  return (schoolId ? all.filter((f) => f.schoolId === schoolId) : all).sort((a, b) => b.createdAt - a.createdAt);
}

/** Formularios abiertos para la portada pública (sin login). */
export async function listOpenForms(): Promise<CoasForm[]> {
  if (useFirestore()) {
    const db = requireDb();
    const snap = await getDocs(
      query(collection(db, 'coas_forms'), where('status', '==', 'open'), orderBy('createdAt', 'desc'))
    );
    return snap.docs.map((d) => d.data() as CoasForm);
  }
  return readLS<CoasForm>(LS_FORMS).filter((f) => f.status === 'open').sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Un formulario por id. En público solo se puede leer si está abierto
 * (reglas de Firestore); si está cerrado o no existe devuelve null.
 * El administrador de su colegio y el general también leen los cerrados.
 */
export async function getForm(id: string): Promise<CoasForm | null> {
  if (useFirestore()) {
    const db = requireDb();
    try {
      const snap = await getDoc(doc(db, 'coas_forms', id));
      return snap.exists() ? (snap.data() as CoasForm) : null;
    } catch (e: any) {
      // Sin permiso = formulario cerrado (o de otro colegio en el panel).
      if (String(e?.code || '').includes('permission-denied')) return null;
      throw e;
    }
  }
  return readLS<CoasForm>(LS_FORMS).find((f) => f.id === id) || null;
}

// Firestore rechaza documentos con valores undefined: hay que quitarlos antes de guardar
function clean<T extends Record<string, any>>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

export async function saveForm(form: CoasForm): Promise<void> {
  if (useFirestore()) {
    const db = requireDb();
    await setDoc(doc(db, 'coas_forms', form.id), clean(form));
    return;
  }
  const all = readLS<CoasForm>(LS_FORMS);
  const idx = all.findIndex((f) => f.id === form.id);
  if (idx >= 0) all[idx] = form; else all.unshift(form);
  writeLS(LS_FORMS, all);
}

export async function deleteForm(id: string): Promise<void> {
  if (useFirestore()) {
    const db = requireDb();
    // borra también respuestas
    const res = await listResponses(id);
    for (const r of res) {
      await deleteDoc(doc(db, 'coas_responses', r.id));
    }
    await deleteDoc(doc(db, 'coas_forms', id));
    return;
  }
  writeLS(LS_FORMS, readLS<CoasForm>(LS_FORMS).filter((f) => f.id !== id));
  writeLS(LS_RESP, readLS<CoasResponse>(LS_RESP).filter((r) => r.formId !== id));
}

/** Respuestas de un formulario. Solo administrador de su colegio o general. */
export async function listResponses(formId: string): Promise<CoasResponse[]> {
  if (useFirestore()) {
    const db = requireDb();
    // OJO: esta consulta necesita el índice compuesto (formId ASC, createdAt DESC)
    // en Firestore → Índices. Sin él, Firestore lanza un error (ya no se oculta).
    const snap = await getDocs(query(collection(db, 'coas_responses'), where('formId', '==', formId), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => d.data() as CoasResponse);
  }
  return readLS<CoasResponse>(LS_RESP).filter((r) => r.formId === formId).sort((a, b) => b.createdAt - a.createdAt);
}

function norm(s: string): string {
  return (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
}

/**
 * Id determinista de respuesta para evitar duplicados sin que el público
 * pueda leer las respuestas de otros: mismo hijo (o misma familia) en el
 * mismo formulario → mismo id → la segunda creación choca con las reglas
 * (crear sí, sobrescribir no) y se avisa de que ya hay una respuesta.
 */
export async function responseId(form: CoasForm, who: { childName?: string; childSurname?: string; familyName?: string }): Promise<string> {
  const key = who.familyName
    ? `${form.id}|familia|${norm(who.familyName)}`
    : `${form.id}|hijo|${norm(who.childName || '')}|${norm(who.childSurname || '')}`;
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `r_${hex.slice(0, 40)}`;
  } catch {
    // Sin crypto.subtle (contextos no seguros): hash simple de respaldo.
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return `r_${h.toString(16)}_${key.length}`;
  }
}

export class DuplicateResponseError extends Error {
  constructor() {
    super('duplicate-response');
    this.name = 'DuplicateResponseError';
  }
}

export async function saveResponse(resp: CoasResponse): Promise<void> {
  if (useFirestore()) {
    const db = requireDb();
    try {
      await setDoc(doc(db, 'coas_responses', resp.id), clean(resp));
    } catch (e: any) {
      // Las reglas solo permiten CREAR respuestas en formularios abiertos;
      // si el id ya existe, el intento cuenta como sobrescritura y se deniega.
      if (String(e?.code || '').includes('permission-denied')) throw new DuplicateResponseError();
      throw e;
    }
    return;
  }
  const all = readLS<CoasResponse>(LS_RESP);
  if (all.some((r) => r.id === resp.id)) throw new DuplicateResponseError();
  all.unshift(resp);
  writeLS(LS_RESP, all);
}

export async function deleteResponse(id: string): Promise<void> {
  if (useFirestore()) {
    const db = requireDb();
    await deleteDoc(doc(db, 'coas_responses', id));
    return;
  }
  writeLS(LS_RESP, readLS<CoasResponse>(LS_RESP).filter((r) => r.id !== id));
}

/** Formularios cuyos resultados están compartidos con este correo (solo lectura). */
export async function listSharedForms(email: string): Promise<CoasForm[]> {
  const mail = email.trim().toLowerCase();
  if (useFirestore()) {
    const db = requireDb();
    const snap = await getDocs(query(collection(db, 'coas_forms'), where('sharedWith', 'array-contains', mail)));
    return snap.docs.map((d) => d.data() as CoasForm).sort((a, b) => b.createdAt - a.createdAt);
  }
  return readLS<CoasForm>(LS_FORMS)
    .filter((f) => (f.sharedWith || []).includes(mail))
    .sort((a, b) => b.createdAt - a.createdAt);
}

// --- Gestión de administradores (solo administrador general) ---

/** Todos los registros de administradores. Solo puede leerlos el general. */
export async function listAdmins(): Promise<AdminProfile[]> {
  if (useFirestore()) {
    const db = requireDb();
    const snap = await getDocs(collection(db, 'coas_admins'));
    return snap.docs
      .map((d) => d.data() as AdminProfile)
      .sort((a, b) => a.email.localeCompare(b.email) || String(a.schoolId).localeCompare(String(b.schoolId)));
  }
  return [];
}

/** Da de alta (o actualiza) un administrador de un colegio. Al añadir su
 *  correo queda autorizado: cuando entre con ese correo —creando su
 *  contraseña o restableciéndola— accederá solo a su colegio. */
export async function saveAdmin(email: string, schoolId: string, role: 'admin' | 'superadmin', createdBy: string): Promise<void> {
  const mail = email.trim().toLowerCase();
  if (useFirestore()) {
    const db = requireDb();
    await setDoc(doc(db, 'coas_admins', adminDocId(mail, schoolId)), {
      email: mail,
      schoolId,
      role,
      createdAt: Date.now(),
      createdBy,
    });
  }
}

/** Quita el registro de administrador de un correo en un colegio. */
export async function deleteAdmin(email: string, schoolId: string): Promise<void> {
  if (useFirestore()) {
    const db = requireDb();
    await deleteDoc(doc(db, 'coas_admins', adminDocId(email, schoolId)));
  }
}

export { isLocalDemo };

// Memoria del hijo y del autorizante en el móvil de la familia
const LS_CHILD = 'coas_hijo_v1';
export function getSavedChild(): { name: string; surname: string; curso: string; authName: string; authDni: string } {
  if (typeof window === 'undefined') return { name: '', surname: '', curso: '', authName: '', authDni: '' };
  try {
    const raw = localStorage.getItem(LS_CHILD);
    if (!raw) return { name: '', surname: '', curso: '', authName: '', authDni: '' };
    const p = JSON.parse(raw);
    return { name: p.name || '', surname: p.surname || '', curso: p.curso || '', authName: p.authName || '', authDni: p.authDni || '' };
  } catch {
    return { name: '', surname: '', curso: '', authName: '', authDni: '' };
  }
}
// Memoria del nombre de la familia en el móvil (formularios de familias)
const LS_FAMILY = 'coas_familia_v1';
export function getSavedFamily(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem(LS_FAMILY);
    if (!raw) return '';
    return JSON.parse(raw).name || '';
  } catch {
    return '';
  }
}
export function saveFamily(name: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LS_FAMILY, JSON.stringify({ name: name.trim() }));
}
export function saveChild(name: string, surname: string, curso: string, authName = '', authDni = '') {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LS_CHILD, JSON.stringify({ name: name.trim(), surname: surname.trim(), curso: (curso || '').trim(), authName: authName.trim(), authDni: authDni.trim() }));
}

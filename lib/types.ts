export type QuestionType = 'text' | 'textarea' | 'number' | 'yesno' | 'radio' | 'checkbox' | 'select';

// Tipo de formulario: 'hijos' (campos del hijo) o 'familias' (solo campo familia + preguntas)
export type FormKind = 'hijos' | 'familias';

export interface Question {
  id: string;
  label: string;
  type: QuestionType;
  required: boolean;
  options: string[];
  placeholder?: string;
}

export interface CoasForm {
  id: string;
  /** Colegio dueño del formulario (id de lib/schools.ts). Solo su administrador
   *  —o el administrador general— puede verlo en el panel y ver sus respuestas. */
  schoolId: string;
  title: string;
  kind: FormKind; // 'hijos' = campos del hijo; 'familias' = solo campo familia
  headerImage: string; // data URL o URL
  descriptionHtml: string;
  questions: Question[];
  status: 'open' | 'closed';
  createdAt: number;
  // Campo libre opcional para comentarios de la familia.
  includeObservation?: boolean;
  observationPlaceholder?: string;
  includeAuthorization?: boolean;
  // fecha de la actividad (opcional, texto libre)
  planDate?: string;
  planPlace?: string;
  // texto de autorización personalizable (opcional): si se rellena, la familia
  // debe marcar la casilla de autorización para poder enviar el formulario
  authText?: string;
  // 'simple' (solo casilla) o 'full' (pide nombre y DNI de quien autoriza + cláusula de datos)
  authType?: 'simple' | 'full';
  // correo del administrador que lo creó (informativo)
  createdBy?: string;
  // Correos con acceso SOLO LECTURA a los resultados de este formulario
  // (ver respuestas y exportar CSV, sin editar el formulario ni borrar
  // respuestas), como compartir resultados en Google Forms.
  sharedWith?: string[];
}

export const DEFAULT_CURSOS = [
  '1 año', '2 años', '3 años',
  '1º Infantil', '2º Infantil', '3º Infantil',
  '1º Primaria', '2º Primaria', '3º Primaria', '4º Primaria', '5º Primaria', '6º Primaria',
  '1º ESO', '2º ESO', '3º ESO', '4º ESO',
  '1º Bachillerato', '2º Bachillerato',
];

// Orden por defecto usado para respuestas antiguas y como fallback visual.
export const CURSOS = DEFAULT_CURSOS;

// Tipo del formulario con valor por defecto
export function formKind(f: { kind?: FormKind }): FormKind {
  return f.kind === 'familias' ? 'familias' : 'hijos';
}

// Cláusula de protección de datos que acompaña a la autorización completa
export function dataClause(schoolName: string): string {
  return `Protección de datos: los datos recogidos en este formulario (nombre y curso del hijo, nombre y DNI de quien autoriza) se usarán únicamente para la gestión de esta actividad del colegio ${schoolName} y no se cederán a terceros. Puedes ejercer tus derechos de acceso, rectificación y supresión escribiendo al colegio.`;
}

export interface CoasResponse {
  id: string;
  formId: string;
  /** Colegio del formulario, copiado en la respuesta para aplicar las reglas
   *  de Firestore sin tener que leer el formulario. */
  schoolId: string;
  kind?: FormKind; // 'hijos' por defecto
  // Campos de formularios de hijos
  childName?: string;
  childSurname?: string;
  curso?: string;
  observation?: string;
  // Campo de formularios de familias
  familyName?: string;
  // Autorización (ambos tipos)
  authorized?: boolean;
  authByName?: string;
  authByDni?: string;
  answers: Record<string, any>;
  createdAt: number;
}

/**
 * Documento de la colección `coas_admins`: un registro por correo y colegio
 * (id del documento = `<correo>__<schoolId>`, correo en minúsculas).
 * - role 'admin': administra solo ese colegio.
 * - role 'superadmin': administrador general; Gabriel tiene un registro
 *   superadmin en cada colegio (se crean solos al entrar, ver lib/auth.tsx).
 */
export interface AdminProfile {
  email: string;
  schoolId?: string;
  /** 'viewer' no vive en coas_admins: es quien solo tiene resultados compartidos. */
  role: 'admin' | 'superadmin' | 'viewer';
  createdAt?: number;
  createdBy?: string;
}

/** Id del documento de un administrador en coas_admins. */
export function adminDocId(email: string, schoolId: string): string {
  return `${email.trim().toLowerCase()}__${schoolId}`;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

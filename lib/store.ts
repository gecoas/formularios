import { AdminProfile, CoasForm, CoasResponse } from './types';

async function api<T>(action: string, values: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ action, ...values }),
  });
  const data = await res.json();
  if (!res.ok) {
    const error = new Error(data.error || 'Error de servidor') as Error & { code?: string };
    error.code = data.error;
    throw error;
  }
  return data as T;
}

export async function listForms(schoolId?: string): Promise<CoasForm[]> {
  const forms = await api<CoasForm[]>('listForms');
  return schoolId ? forms.filter((form) => form.schoolId === schoolId) : forms;
}

export function listOpenForms(): Promise<CoasForm[]> { return api<CoasForm[]>('listOpenForms'); }

export function getForm(id: string, shareToken?: string): Promise<CoasForm | null> { return api<CoasForm | null>('getForm', { id, shareToken }); }

export function saveForm(form: CoasForm): Promise<void> {
  return api('saveForm', { form }).then(() => undefined);
}

export function deleteForm(id: string): Promise<void> {
  return api('deleteForm', { id }).then(() => undefined);
}

export function listResponses(formId: string, shareToken?: string): Promise<CoasResponse[]> {
  return api<CoasResponse[]>('listResponses', { formId, shareToken });
}

export class DuplicateResponseError extends Error {
  constructor() {
    super('duplicate-response');
    this.name = 'DuplicateResponseError';
  }
}

function norm(value: string): string {
  return (value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
}

export async function responseId(form: CoasForm, who: { childName?: string; childSurname?: string; familyName?: string }): Promise<string> {
  const key = who.familyName
    ? `${form.id}|familia|${norm(who.familyName)}`
    : `${form.id}|hijo|${norm(who.childName || '')}|${norm(who.childSurname || '')}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `r_${hex.slice(0, 40)}`;
}

export async function saveResponse(resp: CoasResponse): Promise<void> {
  try {
    await api('saveResponse', { response: resp });
  } catch (error: any) {
    if (error?.code === 'duplicate-response') throw new DuplicateResponseError();
    throw error;
  }
}

export function deleteResponse(id: string): Promise<void> {
  return api('deleteResponse', { id }).then(() => undefined);
}

export function listSharedForms(email: string): Promise<CoasForm[]> {
  return api<CoasForm[]>('listSharedForms', { email });
}

export function listAdmins(): Promise<AdminProfile[]> { return api<AdminProfile[]>('listAdmins'); }

export function saveAdmin(email: string, schoolId: string, role: 'admin' | 'superadmin', createdBy: string): Promise<void> {
  return api('saveAdmin', { email, schoolId, role, createdBy }).then(() => undefined);
}

export function deleteAdmin(email: string, schoolId: string): Promise<void> {
  return api('deleteAdmin', { email, schoolId }).then(() => undefined);
}

export function getCourses(schoolId: string): Promise<string[]> {
  return api<string[]>('getCourses', { schoolId });
}

export function saveCourses(schoolId: string, courses: string[]): Promise<void> {
  return api('saveCourses', { schoolId, courses }).then(() => undefined);
}

export type SmtpSettings = { host: string; port: number; secure: boolean; user: string; password: string; from: string };
export function getSmtpSettings(): Promise<SmtpSettings> { return api<SmtpSettings>('getSmtpSettings'); }
export function saveSmtpSettings(settings: SmtpSettings): Promise<void> { return api('saveSmtpSettings', { settings }).then(() => undefined); }
export function createShareLink(formId: string, email: string): Promise<{ url: string }> {
  return api<{ url: string }>('createShareLink', { formId, email });
}

export function isLocalDemo(): boolean { return false; }

const LS_CHILD = 'coas_hijo_v1';
export function getSavedChild(): { name: string; surname: string; curso: string; authName: string; authDni: string } {
  if (typeof window === 'undefined') return { name: '', surname: '', curso: '', authName: '', authDni: '' };
  try {
    const p = JSON.parse(localStorage.getItem(LS_CHILD) || '{}');
    return { name: p.name || '', surname: p.surname || '', curso: p.curso || '', authName: p.authName || '', authDni: p.authDni || '' };
  } catch { return { name: '', surname: '', curso: '', authName: '', authDni: '' }; }
}

const LS_FAMILY = 'coas_familia_v1';
export function getSavedFamily(): string {
  if (typeof window === 'undefined') return '';
  try { return JSON.parse(localStorage.getItem(LS_FAMILY) || '{}').name || ''; } catch { return ''; }
}
export function saveFamily(name: string) {
  if (typeof window !== 'undefined') localStorage.setItem(LS_FAMILY, JSON.stringify({ name: name.trim() }));
}
export function saveChild(name: string, surname: string, curso: string, authName = '', authDni = '') {
  if (typeof window !== 'undefined') localStorage.setItem(LS_CHILD, JSON.stringify({ name: name.trim(), surname: surname.trim(), curso: curso.trim(), authName: authName.trim(), authDni: authDni.trim() }));
}

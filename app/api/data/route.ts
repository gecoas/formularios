import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import nodemailer from 'nodemailer';
import { query } from '../../../lib/server/db';
import { SCHOOLS, schoolPublicHostname } from '../../../lib/schools';
import { AdminProfile, CoasForm, CoasResponse, DEFAULT_CURSOS } from '../../../lib/types';

export const runtime = 'nodejs';

type Session = { email: string; profile: AdminProfile | null };
type SmtpSettings = { host: string; port: number; secure: boolean; user: string; password: string; from: string };

async function session(req: NextRequest): Promise<Session | null> {
  const token = req.cookies.get('coas_session')?.value;
  if (!token) return null;
  const result = await query<{ email: string }>('SELECT email FROM sessions WHERE token = $1 AND expires_at > $2', [token, Date.now()]);
  if (!result.rows[0]) return null;
  const email = result.rows[0].email;
  const admins = await query<AdminProfile>('SELECT email, school_id AS "schoolId", role, created_at AS "createdAt", created_by AS "createdBy" FROM admins WHERE email = $1', [email]);
  const envSuper = (process.env.NEXT_PUBLIC_SUPERADMIN_EMAILS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).includes(email);
  if (envSuper && !admins.rows.some((a) => a.role === 'superadmin')) {
    for (const school of SCHOOLS) {
      await query('INSERT INTO admins (email, school_id, role, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [email, school.id, 'superadmin', Date.now()]);
    }
    admins.rows.push(...SCHOOLS.map((school) => ({ email, schoolId: school.id, role: 'superadmin' as const })));
  }
  const superadmin = envSuper || admins.rows.some((a) => a.role === 'superadmin');
  const admin = admins.rows.find((a) => a.role === 'admin');
  if (superadmin) return { email, profile: { email, role: 'superadmin' } };
  if (admin) return { email, profile: { email, schoolId: admin.schoolId, role: 'admin' } };
  return { email, profile: null };
}

function response(data: unknown, status = 200) { return NextResponse.json(data, { status }); }
function fail(message: string, status = 400) { return response({ error: message }, status); }
function isAdmin(s: Session | null) { return !!s?.profile && ['admin', 'superadmin'].includes(s.profile.role); }
function canUseSchool(s: Session, schoolId: string) { return s.profile?.role === 'superadmin' || s.profile?.schoolId === schoolId; }
async function validShareToken(token: string, formId: string) {
  const result = await query('SELECT 1 FROM share_links WHERE token = $1 AND form_id = $2 AND expires_at > $3 AND revoked_at IS NULL', [token, formId, Date.now()]);
  return !!result.rows[0];
}
async function canLogin(email: string) {
  const envSuper = (process.env.NEXT_PUBLIC_SUPERADMIN_EMAILS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).includes(email);
  if (envSuper) return true;
  const result = await query('SELECT 1 FROM admins WHERE email = $1 LIMIT 1', [email]);
  return !!result.rows[0];
}
function setSessionCookie(res: NextResponse, token: string, req: NextRequest) {
  const forwardedProto = req.headers.get('x-forwarded-proto');
  const secure = req.nextUrl.protocol === 'https:' || forwardedProto === 'https:';
  res.cookies.set('coas_session', token, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 60 * 60 * 24 * 30 });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || '');

    if (action === 'signup' || action === 'signin') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || password.length < 6) return fail('Correo o contraseña no válidos');
      if (!(await canLogin(email))) return fail('no-access', 403);
      const found = await query<{ password_hash: string | null }>('SELECT password_hash FROM users WHERE email = $1', [email]);
      if (action === 'signup') {
        const passwordHash = await bcrypt.hash(password, 12);
        if (found.rows[0]?.password_hash) return fail('email-already-in-use', 409);
        if (found.rows[0]) {
          await query('UPDATE users SET password_hash = $1 WHERE email = $2', [passwordHash, email]);
        } else {
          await query('INSERT INTO users (email, password_hash, created_at) VALUES ($1, $2, $3)', [email, passwordHash, Date.now()]);
        }
      } else if (!found.rows[0]?.password_hash || !(await bcrypt.compare(password, found.rows[0].password_hash))) {
        return fail('invalid-credential', 401);
      }
      const token = randomBytes(32).toString('hex');
      await query('INSERT INTO sessions (token, email, expires_at) VALUES ($1, $2, $3)', [token, email, Date.now() + 30 * 24 * 60 * 60 * 1000]);
      const res = response({ ok: true, email });
      setSessionCookie(res, token, req);
      return res;
    }
    if (action === 'signout') {
      const token = req.cookies.get('coas_session')?.value;
      if (token) await query('DELETE FROM sessions WHERE token = $1', [token]);
      const res = response({ ok: true });
      res.cookies.delete('coas_session');
      return res;
    }
    if (action === 'me') {
      const s = await session(req);
      if (!s) return response({ status: 'signed-out', user: null, profile: null });
      if (!s.profile) {
        return response({ status: 'no-access', user: { email: s.email }, profile: null });
      }
      return response({ status: s.profile.role === 'superadmin' ? 'superadmin' : 'admin', user: { email: s.email }, profile: s.profile });
    }
    if (action === 'reset') return fail('El restablecimiento por correo requiere configurar un proveedor de correo.', 501);

    if (action === 'listOpenForms') {
      const result = await query<{ payload: CoasForm }>('SELECT payload FROM forms WHERE payload->>\'status\' = \'open\' ORDER BY created_at DESC');
      return response(result.rows.map((r) => r.payload));
    }
    if (action === 'getCourses') {
      const schoolId = String(body.schoolId || '');
      if (!SCHOOLS.some((school) => school.id === schoolId)) return fail('Colegio no encontrado', 404);
      const result = await query<{ courses: string[] }>('SELECT courses FROM school_settings WHERE school_id = $1', [schoolId]);
      return response(result.rows[0]?.courses || DEFAULT_CURSOS);
    }
    if (action === 'getForm') {
      const result = await query<{ payload: CoasForm }>('SELECT payload FROM forms WHERE id = $1', [body.id]);
      const form = result.rows[0]?.payload;
      const tokenAccess = body.shareToken && await validShareToken(String(body.shareToken), String(body.id));
      if (!form || (form.status !== 'open' && !(await session(req)) && !tokenAccess)) return response(null);
      return response(form);
    }

    const s = await session(req);
    if (action === 'saveResponse') {
      const formResult = await query<{ payload: CoasForm }>('SELECT payload FROM forms WHERE id = $1 AND payload->>\'status\' = \'open\'', [body.response?.formId]);
      if (!formResult.rows[0]) return fail('Formulario no encontrado o cerrado', 404);
      const item = body.response as CoasResponse;
      try {
        await query('INSERT INTO responses (id, form_id, school_id, payload, created_at) VALUES ($1, $2, $3, $4, $5)', [item.id, item.formId, item.schoolId, JSON.stringify(item), item.createdAt]);
      } catch (e: any) {
        if (e?.code === '23505') return fail('duplicate-response', 409);
        throw e;
      }
      return response({ ok: true });
    }
    if (action === 'getSmtpSettings') {
      if (s?.profile?.role !== 'superadmin') return fail('Sin permiso', 403);
      const result = await query<{ value: SmtpSettings }>('SELECT value FROM app_settings WHERE key = $1', ['smtp']);
      const value = result.rows[0]?.value;
      return response(value || { host: '', port: 587, secure: false, user: '', password: '', from: '' });
    }
    if (action === 'saveSmtpSettings') {
      if (s?.profile?.role !== 'superadmin') return fail('Sin permiso', 403);
      const settings = body.settings as SmtpSettings;
      if (!settings?.host || !settings?.user || !settings?.password || !settings?.from) return fail('Completa la configuración SMTP');
      const value = { host: String(settings.host).trim(), port: Number(settings.port) || 587, secure: Boolean(settings.secure), user: String(settings.user).trim(), password: String(settings.password), from: String(settings.from).trim() };
      await query('INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at', ['smtp', JSON.stringify(value), Date.now()]);
      return response({ ok: true });
    }
    if (action === 'createShareLink') {
      if (!s || !isAdmin(s)) return fail('Sin permiso', 403);
      const formResult = await query<{ payload: CoasForm }>('SELECT payload FROM forms WHERE id = $1', [body.formId]);
      const email = String(body.email || '').trim().toLowerCase();
      if (!formResult.rows[0] || !canUseSchool(s, formResult.rows[0].payload.schoolId)) return fail('Sin permiso', 403);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Correo no válido');
      const settingResult = await query<{ value: SmtpSettings }>('SELECT value FROM app_settings WHERE key = $1', ['smtp']);
      const smtp = settingResult.rows[0]?.value;
      if (!smtp?.host || !smtp.user || !smtp.password || !smtp.from) return fail('Configura primero el correo SMTP en Configuración', 503);
      const token = randomBytes(32).toString('hex');
      const days = Math.max(1, Number(process.env.SHARE_LINK_DAYS || 30));
      await query('INSERT INTO share_links (token, form_id, email, expires_at, created_at, created_by) VALUES ($1, $2, $3, $4, $5, $6)', [token, body.formId, email, Date.now() + days * 24 * 60 * 60 * 1000, Date.now(), s.email]);
      const schoolHost = schoolPublicHostname(formResult.rows[0].payload.schoolId);
      const base = schoolHost ? `https://${schoolHost}` : (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin);
      const url = `${base}/admin/${body.formId}?share=${token}`;
      const transporter = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure: smtp.secure, auth: { user: smtp.user, pass: smtp.password } });
      await transporter.sendMail({ from: smtp.from, to: email, subject: `Resultados: ${formResult.rows[0].payload.title}`, text: `Puedes consultar las respuestas del formulario aquí:\n\n${url}\n\nEste enlace no requiere crear una cuenta y caduca en ${days} días.`, html: `<p>Puedes consultar las respuestas del formulario <strong>${formResult.rows[0].payload.title}</strong> aquí:</p><p><a href="${url}">${url}</a></p><p>Este enlace no requiere crear una cuenta y caduca en ${days} días.</p>` });
      return response({ url });
    }
    if (action === 'listResponses' && body.shareToken && await validShareToken(String(body.shareToken), String(body.formId))) {
      const sharedResult = await query<{ payload: CoasResponse }>('SELECT payload FROM responses WHERE form_id = $1 ORDER BY created_at DESC', [body.formId]);
      return response(sharedResult.rows.map((r) => r.payload));
    }
    if (!s) return fail('No autenticado', 401);

    if (action === 'saveCourses') {
      const schoolId = String(body.schoolId || '');
      if (!isAdmin(s) || !canUseSchool(s, schoolId)) return fail('Sin permiso', 403);
      const courses = Array.isArray(body.courses)
        ? body.courses.map((course: unknown) => String(course).trim()).filter(Boolean).slice(0, 100)
        : [];
      const uniqueCourses = [...new Set(courses)];
      if (uniqueCourses.length === 0) return fail('Debe existir al menos un curso');
      await query('INSERT INTO school_settings (school_id, courses, updated_at) VALUES ($1, $2, $3) ON CONFLICT (school_id) DO UPDATE SET courses = EXCLUDED.courses, updated_at = EXCLUDED.updated_at', [schoolId, JSON.stringify(uniqueCourses), Date.now()]);
      return response({ ok: true });
    }

    if (action === 'listForms') {
      if (!isAdmin(s)) return fail('Sin acceso', 403);
      const result = s.profile?.role === 'superadmin'
        ? await query<{ payload: CoasForm }>('SELECT payload FROM forms ORDER BY created_at DESC')
        : await query<{ payload: CoasForm }>('SELECT payload FROM forms WHERE school_id = $1 ORDER BY created_at DESC', [s.profile?.schoolId]);
      return response(result.rows.map((r) => r.payload));
    }
    if (action === 'listSharedForms') {
      if (!isAdmin(s)) return fail('Sin permiso', 403);
      const result = await query<{ payload: CoasForm }>('SELECT payload FROM forms WHERE payload->\'sharedWith\' ? $1 ORDER BY created_at DESC', [s.email]);
      return response(result.rows.map((r) => r.payload));
    }
    if (action === 'saveForm') {
      const form = body.form as CoasForm;
      if (!isAdmin(s) || !canUseSchool(s, form.schoolId)) return fail('Sin permiso', 403);
      await query('INSERT INTO forms (id, school_id, payload, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET school_id = EXCLUDED.school_id, payload = EXCLUDED.payload', [form.id, form.schoolId, JSON.stringify(form), form.createdAt]);
      return response({ ok: true });
    }
    if (action === 'deleteForm') {
      const found = await query<{ school_id: string }>('SELECT school_id FROM forms WHERE id = $1', [body.id]);
      if (!isAdmin(s) || !found.rows[0] || !canUseSchool(s, found.rows[0].school_id)) return fail('Sin permiso', 403);
      await query('DELETE FROM forms WHERE id = $1', [body.id]);
      return response({ ok: true });
    }
    if (action === 'listResponses') {
      const form = await query<{ payload: CoasForm }>('SELECT payload FROM forms WHERE id = $1', [body.formId]);
      if (!form.rows[0]) return response([]);
      if (!isAdmin(s) || !canUseSchool(s, form.rows[0].payload.schoolId)) return fail('Sin permiso', 403);
      const result = await query<{ payload: CoasResponse }>('SELECT payload FROM responses WHERE form_id = $1 ORDER BY created_at DESC', [body.formId]);
      return response(result.rows.map((r) => r.payload));
    }
    if (action === 'deleteResponse') {
      const result = await query<{ school_id: string }>('SELECT school_id FROM responses WHERE id = $1', [body.id]);
      if (!isAdmin(s) || !result.rows[0] || !canUseSchool(s, result.rows[0].school_id)) return fail('Sin permiso', 403);
      await query('DELETE FROM responses WHERE id = $1', [body.id]);
      return response({ ok: true });
    }
    if (action === 'listAdmins') {
      if (s.profile?.role !== 'superadmin') return fail('Sin permiso', 403);
      const result = await query<AdminProfile>('SELECT email, school_id AS "schoolId", role, created_at AS "createdAt", created_by AS "createdBy" FROM admins ORDER BY email, school_id');
      return response(result.rows);
    }
    if (action === 'saveAdmin') {
      if (s.profile?.role !== 'superadmin') return fail('Sin permiso', 403);
      const email = String(body.email).trim().toLowerCase();
      await query('INSERT INTO users (email, password_hash, created_at) VALUES ($1, NULL, $2) ON CONFLICT DO NOTHING', [email, Date.now()]);
      await query('INSERT INTO admins (email, school_id, role, created_at, created_by) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email, school_id) DO UPDATE SET role = EXCLUDED.role, created_by = EXCLUDED.created_by', [email, body.schoolId, body.role, Date.now(), s.email]);
      return response({ ok: true });
    }
    if (action === 'deleteAdmin') {
      if (s.profile?.role !== 'superadmin') return fail('Sin permiso', 403);
      await query('DELETE FROM admins WHERE email = $1 AND school_id = $2', [body.email, body.schoolId]);
      return response({ ok: true });
    }
    return fail('Acción desconocida', 404);
  } catch (error: any) {
    console.error('data API error', error);
    return fail(process.env.NODE_ENV === 'development' ? error?.message || 'Error' : 'Error interno', 500);
  }
}

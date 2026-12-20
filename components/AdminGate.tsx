'use client';
import { useState } from 'react';
import { useAuth, authErrorMessage } from '../lib/auth';
import { getSchool } from '../lib/schools';
import SchoolLogo from './SchoolLogo';

/**
 * Puerta del panel: acceso por correo y contraseña (Firebase Auth).
 * - Sin sesión: formulario de acceso + «He olvidado mi contraseña».
 * - Con sesión pero sin alta en `coas_admins`: pantalla de «sin acceso».
 * - Administrador de colegio o general: deja pasar a los hijos.
 */
export default function AdminGate({ children }: { children: React.ReactNode }) {
  const { status, profile, user, needsAdminDoc, localDemo, signIn, signUp, resetPassword, signOut } = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);

  if (status === 'admin' || status === 'superadmin' || status === 'shared') {
    return (
      <>
        {localDemo && (
          <div style={{ background: '#fef3c7', color: '#92400e', padding: '8px 16px', fontSize: 13, textAlign: 'center' }}>
            Modo demo local (desarrollo, sin Firebase): los datos quedan en este navegador y entras como administrador general de prueba.
          </div>
        )}
        {needsAdminDoc && (
          <div style={{ background: '#fef3c7', color: '#92400e', padding: '8px 16px', fontSize: 13, textAlign: 'center' }}>
            Has entrado como administrador general, pero no se pudieron crear tus registros en la colección
            «coas_admins» (¿están publicadas las reglas de Firestore de esta app?). Hasta que existan, puede que
            no veas todos los datos. Ver README → «Puesta en marcha».
          </div>
        )}
        {children}
      </>
    );
  }

  const school = getSchool(profile?.schoolId);

  return (
    <main style={{ maxWidth: 480, margin: '60px auto', padding: 20 }}>
      <div className="card" style={{ padding: 28, textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <SchoolLogo school={school} height={52} />
        </div>
        <h1 style={{ margin: '12px 0 4px', fontSize: 24 }}>COAS · Formularios</h1>
        <p style={{ color: '#64748b', marginTop: 0 }}>
          Panel de administración de los colegios COAS.
          <br />
          Cada administrador entra con su correo y solo ve los formularios de su colegio.
        </p>

        {status === 'loading' && <p style={{ color: '#64748b' }}>Comprobando sesión…</p>}

        {status === 'unconfigured' && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 12, padding: 14, fontSize: 14, textAlign: 'left' }}>
            Firebase aún no está configurado en este despliegue, así que el panel no puede abrirse.
            Faltan las variables de entorno de Firebase y activar Authentication (correo y contraseña).
            Ver README → «Puesta en marcha».
          </div>
        )}

        {status === 'no-access' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ background: '#fef3c7', border: '1px solid #fde68a', color: '#92400e', borderRadius: 12, padding: 14, fontSize: 14, textAlign: 'left' }}>
              <strong>Sin acceso.</strong> Has entrado con el correo <strong>{user?.email}</strong>, pero ese correo
              no está dado de alta como administrador de ningún colegio ni tiene resultados compartidos, así que no
              puedes ver ningún formulario. Pide a Gabriel que te dé de alta indicando tu correo y tu colegio.
            </div>
            <button className="btn btn-ghost" onClick={() => signOut()}>Salir y entrar con otro correo</button>
          </div>
        )}

        {status === 'signed-out' && (
          <>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError('');
                setNotice('');
                setWorking(true);
                try {
                  if (mode === 'up') await signUp(email, password);
                  else await signIn(email, password);
                } catch (err: any) {
                  setError(authErrorMessage(err));
                } finally {
                  setWorking(false);
                }
              }}
              style={{ display: 'grid', gap: 12, marginTop: 18, textAlign: 'left' }}
            >
              <div>
                <label className="label">Correo</label>
                <input
                  className="field"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="tu.correo@colegio.es"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                  required
                />
              </div>
              <div>
                <label className="label">Contraseña</label>
                <input
                  className="field"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  placeholder={mode === 'up' ? 'Crea una contraseña (mín. 6 caracteres)' : 'Tu contraseña'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {mode === 'up' && (
                <p style={{ fontSize: 13, color: '#78716c', margin: 0 }}>
                  Usa el mismo correo con el que te han dado de alta como administrador o te han compartido
                  resultados. Al crear la cuenta entrarás directamente.
                </p>
              )}
              {error && <div style={{ color: '#b91c1c', fontSize: 14 }}>{error}</div>}
              {notice && <div style={{ color: '#0f766e', fontSize: 14 }}>{notice}</div>}
              <button className="btn btn-primary" type="submit" disabled={working}>
                {working ? 'Un momento…' : mode === 'up' ? 'Crear cuenta y entrar' : 'Entrar'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => { setMode(mode === 'up' ? 'in' : 'up'); setError(''); setNotice(''); }}
              style={{ background: 'none', border: 0, color: '#932040', fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 14 }}
            >
              {mode === 'up' ? 'Ya tengo cuenta: entrar' : 'Primera vez: crear mi cuenta'}
            </button>
            <br />
            <button
              type="button"
              onClick={async () => {
                setError('');
                setNotice('');
                if (!email.trim()) {
                  setError('Escribe primero tu correo y pulsa de nuevo para restablecer la contraseña.');
                  return;
                }
                setWorking(true);
                try {
                  await resetPassword(email);
                  setNotice('Si ese correo tiene cuenta, te llegará un mensaje para crear una contraseña nueva. Revisa también la carpeta de spam.');
                } catch (err: any) {
                  setError(authErrorMessage(err));
                } finally {
                  setWorking(false);
                }
              }}
              style={{ background: 'none', border: 0, color: '#64748b', fontSize: 14, cursor: 'pointer', marginTop: 14, textDecoration: 'underline' }}
            >
              He olvidado mi contraseña
            </button>
            <p style={{ fontSize: 13, color: '#94a3b8' }}>
              Las familias no necesitan cuenta: abren el enlace del formulario de su colegio.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

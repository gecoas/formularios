'use client';
import { useEffect, useState } from 'react';
import { AdminProfile } from '../../../lib/types';
import { listAdmins, saveAdmin, deleteAdmin } from '../../../lib/store';
import { useAuth } from '../../../lib/auth';
import { SCHOOLS, getSchool } from '../../../lib/schools';
import AdminGate from '../../../components/AdminGate';
import SchoolLogo from '../../../components/SchoolLogo';

/**
 * Gestión de administradores (solo administrador general).
 * Añadir un correo lo deja autorizado: cuando esa persona entre con ese
 * correo —creando su contraseña o restableciéndola— accederá solo a su
 * colegio. Quitarlo le retira el acceso al instante.
 */
export default function AdminsPage() {
  return (
    <AdminGate>
      <AdminsManager />
    </AdminGate>
  );
}

function AdminsManager() {
  const { status, profile } = useAuth();
  const [admins, setAdmins] = useState<AdminProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [schoolId, setSchoolId] = useState(SCHOOLS[0].id);
  const [role, setRole] = useState<'admin' | 'superadmin'>('admin');
  const [working, setWorking] = useState(false);
  const [msg, setMsg] = useState('');

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      setAdmins(await listAdmins());
    } catch (e: any) {
      console.error(e);
      setError('No se pudo cargar la lista de administradores: ' + (e?.message || 'error de conexión'));
    }
    setLoading(false);
  }

  useEffect(() => {
    if (status === 'superadmin') refresh();
  }, [status]);

  if (status !== 'superadmin') {
    return (
      <main style={{ maxWidth: 720, margin: '40px auto', padding: 20 }}>
        <a href="/admin" style={{ textDecoration: 'none' }}>← Volver al panel</a>
        <div className="card" style={{ padding: 28, textAlign: 'center', marginTop: 16 }}>
          <div style={{ fontSize: 40 }}>🔒</div>
          <h1 style={{ fontSize: 22 }}>Solo el administrador general</h1>
          <p style={{ color: '#64748b' }}>La gestión de administradores solo puede hacerla el administrador general de COAS.</p>
        </div>
      </main>
    );
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setMsg('Escribe un correo válido.');
      return;
    }
    setWorking(true);
    setMsg('');
    try {
      if (role === 'superadmin') {
        // Administrador general: registro en los tres colegios.
        for (const s of SCHOOLS) {
          await saveAdmin(mail, s.id, 'superadmin', profile?.email || '');
        }
        setMsg(`${mail} queda como administrador general de los tres colegios. Dile que entre en el panel con ese correo y cree su contraseña (o la restablezca).`);
      } else {
        await saveAdmin(mail, schoolId, 'admin', profile?.email || '');
        setMsg(`${mail} queda autorizado como administrador de ${getSchool(schoolId)?.name}. Dile que entre en el panel con ese correo y cree su contraseña (o la restablezca); solo verá los formularios de su colegio.`);
      }
      setEmail('');
      await refresh();
    } catch (err: any) {
      setMsg('No se pudo dar de alta: ' + (err?.message || 'error de conexión'));
    } finally {
      setWorking(false);
    }
  }

  async function handleRemove(a: AdminProfile) {
    if (a.email === profile?.email) {
      alert('No puedes quitarte a ti mismo el acceso desde aquí.');
      return;
    }
    const what = a.role === 'superadmin'
      ? `¿Quitar a ${a.email} como administrador general de ${getSchool(a.schoolId)?.name || a.schoolId}?`
      : `¿Quitar a ${a.email} como administrador de ${getSchool(a.schoolId)?.name || a.schoolId}? Dejará de ver los formularios de ese colegio.`;
    if (!confirm(what)) return;
    await deleteAdmin(a.email, a.schoolId || '');
    setMsg(`Acceso retirado a ${a.email} en ${getSchool(a.schoolId)?.name || a.schoolId}.`);
    await refresh();
  }

  return (
    <main style={{ maxWidth: 860, margin: '0 auto', padding: 20 }}>
      <a href="/admin" style={{ textDecoration: 'none' }}>← Volver al panel</a>
      <h1 style={{ fontSize: 26, margin: '14px 0 6px' }}>👥 Administradores</h1>
      <p style={{ color: '#64748b', margin: '0 0 18px', fontSize: 15, lineHeight: 1.55 }}>
        Un administrador por colegio (puedes dar de alta a más si lo necesitas). Añadir un correo lo deja
        autorizado: cuando esa persona entre en el panel con ese correo —creando su contraseña o
        restableciéndola— accederá <strong>solo a su colegio</strong>. El administrador general ve los tres.
      </p>

      <section className="card" style={{ padding: 20, marginBottom: 18 }}>
        <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Dar de alta un administrador</h2>
        <form onSubmit={handleAdd} style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              className="field"
              type="email"
              placeholder="correo@colegio.es"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ maxWidth: 320, flex: 1 }}
              required
            />
            <select className="field" value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'superadmin')} style={{ maxWidth: 260 }}>
              <option value="admin">Administrador de un colegio</option>
              <option value="superadmin">Administrador general (los 3)</option>
            </select>
            {role === 'admin' && (
              <select className="field" value={schoolId} onChange={(e) => setSchoolId(e.target.value)} style={{ maxWidth: 260 }}>
                {SCHOOLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            <button className="btn btn-primary" type="submit" disabled={working}>
              {working ? 'Guardando…' : 'Dar de alta'}
            </button>
          </div>
          {msg && <p style={{ fontSize: 13, color: '#475569', margin: 0 }}>{msg}</p>}
        </form>
      </section>

      {loading ? <p>Cargando…</p> : error ? (
        <div className="card" style={{ padding: 20, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>⚠️ {error}</div>
      ) : (
        <div style={{ display: 'grid', gap: 18 }}>
          {SCHOOLS.map((school) => {
            const rows = admins.filter((a) => a.schoolId === school.id);
            return (
              <section key={school.id} className="card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <SchoolLogo school={school} height={34} maxWidth={170} />
                  <h2 style={{ margin: 0, fontSize: 17 }}>{school.name}</h2>
                </div>
                {rows.length === 0 ? (
                  <p style={{ color: '#94a3b8', fontSize: 14, margin: 0 }}>
                    Sin administradores dados de alta todavía. Añade el correo de su administrador arriba.
                  </p>
                ) : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
                    {rows.map((a) => (
                      <li key={`${a.email}__${a.schoolId}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 10, padding: '9px 12px' }}>
                        <span style={{ fontSize: 14 }}>
                          {a.email}
                          {a.email === profile?.email && <span style={{ color: '#94a3b8' }}> (tú)</span>}
                          <span className="badge" style={{ marginLeft: 8, background: a.role === 'superadmin' ? '#fef3c7' : school.accentSoft, color: a.role === 'superadmin' ? '#92400e' : school.accent }}>
                            {a.role === 'superadmin' ? 'Administrador general' : 'Administrador'}
                          </span>
                        </span>
                        <button className="btn btn-danger btn-xs" onClick={() => handleRemove(a)} disabled={a.email === profile?.email}>
                          Quitar
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}

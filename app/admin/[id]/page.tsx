'use client';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { CoasForm, CoasResponse, formKind, CURSOS } from '../../../lib/types';
import { getForm, listResponses, deleteResponse, saveForm } from '../../../lib/store';
import { useAuth } from '../../../lib/auth';
import { getSchool } from '../../../lib/schools';
import AdminGate from '../../../components/AdminGate';
import SchoolLogo from '../../../components/SchoolLogo';

function csvEscape(v: any): string {
  const s = String(v ?? '');
  if (/[;"\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export default function AdminDetailPage() {
  return (
    <AdminGate>
      <AdminDetail />
    </AdminGate>
  );
}

function AdminDetail() {
  const params = useParams();
  const id = String(params?.id || '');
  const { status, profile } = useAuth();
  const [form, setForm] = useState<CoasForm | null>(null);
  const [responses, setResponses] = useState<CoasResponse[]>([]);
  const [filter, setFilter] = useState<'all' | 'si' | 'no'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [shareEmail, setShareEmail] = useState('');
  const [shareMsg, setShareMsg] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!id || status === 'loading') return;
    (async () => {
      setLoading(true);
      setLoadError('');
      try {
        const f = await getForm(id);
        setForm(f);
        if (f) setResponses(await listResponses(id));
      } catch (e: any) {
        console.error(e);
        setLoadError('No se pudieron cargar las respuestas: ' + (e?.message || 'error de conexión') + '. Puede que no tengas acceso a los resultados de este formulario.');
      }
      setLoading(false);
    })();
  }, [id, status]);

  const filtered = useMemo(() => {
    return responses.filter((r) => {
      if (filter !== 'all' && r.attends !== filter) return false;
      if (search) {
        const hay = ((r.familyName || '') + ' ' + (r.childName || '') + ' ' + (r.childSurname || '')).toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [responses, filter, search]);

  const si = responses.filter((r) => r.attends === 'si').length;
  const no = responses.filter((r) => r.attends === 'no').length;

  const perCurso = useMemo(() => {
    const map = new Map<string, { total: number; si: number }>();
    for (const r of responses) {
      const c = r.curso || 'Sin curso';
      const e = map.get(c) || { total: 0, si: 0 };
      e.total++;
      if (r.attends === 'si') e.si++;
      map.set(c, e);
    }
    return [...map.entries()].sort((a, b) => {
      const ia = CURSOS.indexOf(a[0]);
      const ib = CURSOS.indexOf(b[0]);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
  }, [responses]);

  if (loading) return <main style={{ maxWidth: 900, margin: '0 auto', padding: 20 }}>Cargando…</main>;
  if (!form) {
    return (
      <main style={{ maxWidth: 900, margin: '0 auto', padding: 20 }}>
        <p>Formulario no encontrado o sin acceso a sus resultados.</p>
        <a href="/admin">← Volver</a>
      </main>
    );
  }

  const school = getSchool(form.schoolId);
  const accent = school?.accent || '#932040';
  const isFamilias = formKind(form) === 'familias';
  // Puede gestionar: administrador general o administrador de este colegio.
  const canManage = status === 'superadmin' || (status === 'admin' && profile?.schoolId === form.schoolId);
  const isSharedViewer = !canManage && Boolean(profile?.email && (form.sharedWith || []).includes(profile.email));

  function exportCSV() {
    if (!form) return;
    const qHeaders = form.questions.map((q) => q.label);
    const isFam = formKind(form) === 'familias';
    const isFullAuth = form.authText && (form.authType || 'simple') === 'full';
    const header = ['Colegio', 'Fecha', ...(isFam
      ? ['Familia', ...(form.authText ? ['Autorizado'] : []), ...(isFullAuth ? ['Autoriza (nombre)', 'Autoriza (DNI)'] : []), ...qHeaders]
      : ['Nombre', 'Apellidos', 'Curso', 'Se apunta', ...(form.authText ? ['Autorizado'] : []), ...(isFullAuth ? ['Autoriza (nombre)', 'Autoriza (DNI)'] : []), 'Observaciones', ...qHeaders])];
    const rows = filtered.map((r) => [
      school?.name || form.schoolId,
      new Date(r.createdAt).toLocaleString('es-ES'),
      ...(isFam
        ? [r.familyName || '']
        : [r.childName || '', r.childSurname || '', r.curso || '', r.attends === 'si' ? 'Sí' : 'No']),
      ...(form.authText ? [r.authorized ? 'Sí' : 'No'] : []),
      ...(isFullAuth ? [r.authByName || '', r.authByDni || ''] : []),
      ...(!isFam ? [r.observation || ''] : []),
      ...form.questions.map((q) => {
        const v = r.answers[q.id];
        if (Array.isArray(v)) return v.join(', ');
        return v ?? '';
      }),
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvEscape).join(';')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${form.title.replace(/[^a-z0-9]+/gi, '-')}-respuestas.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteResp(r: CoasResponse) {
    const who = r.familyName || `${r.childName || ''} ${r.childSurname || ''}`.trim();
    if (!confirm(`¿Borrar la respuesta de ${who}? Podrá volver a rellenar el formulario.`)) return;
    await deleteResponse(r.id);
    setResponses((prev) => prev.filter((x) => x.id !== r.id));
  }

  async function addShare(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const mail = shareEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setShareMsg('Escribe un correo válido.');
      return;
    }
    const current = form.sharedWith || [];
    if (current.includes(mail)) {
      setShareMsg('Ese correo ya tiene acceso a los resultados.');
      return;
    }
    setSharing(true);
    setShareMsg('');
    try {
      const next = { ...form, sharedWith: [...current, mail] };
      await saveForm(next);
      setForm(next);
      setShareEmail('');
      setShareMsg(`Resultados compartidos con ${mail}. Cuando entre con ese correo (creando su contraseña o restableciéndola) los verá en «Resultados compartidos conmigo», en solo lectura.`);
    } catch (err: any) {
      setShareMsg('No se pudo compartir: ' + (err?.message || 'error de conexión'));
    } finally {
      setSharing(false);
    }
  }

  async function removeShare(mail: string) {
    if (!form) return;
    if (!confirm(`¿Quitar a ${mail} el acceso a los resultados de este formulario?`)) return;
    const next = { ...form, sharedWith: (form.sharedWith || []).filter((m) => m !== mail) };
    await saveForm(next);
    setForm(next);
    setShareMsg(`Acceso retirado a ${mail}.`);
  }

  return (
    <main style={{ maxWidth: 1000, margin: '0 auto', padding: 20 }}>
      <a href="/admin" style={{ textDecoration: 'none' }}>← Todos los formularios</a>
      {loadError && (
        <div className="card" style={{ padding: 16, marginTop: 14, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
          ⚠️ {loadError}
        </div>
      )}
      {form.headerImage && <img src={form.headerImage} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 16, marginTop: 14 }} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 16, flexWrap: 'wrap' }}>
        <SchoolLogo school={school} height={42} />
        <div>
          <h1 style={{ fontSize: 26, margin: 0 }}>{form.title}</h1>
          <p style={{ color: '#64748b', margin: '2px 0 0' }}>
            {school?.name} · {isFamilias ? '👨‍👩‍👧 Formulario para familias' : '👦 Formulario para hijos'}
            {form.planDate || form.planPlace ? ` · ${form.planDate}${form.planDate && form.planPlace ? ' · ' : ''}${form.planPlace}` : ''}
            {' · '}<span className={`badge ${form.status === 'open' ? 'badge-open' : 'badge-closed'}`}>{form.status === 'open' ? 'Abierto' : 'Cerrado'}</span>
          </p>
        </div>
      </div>
      {isSharedViewer && (
        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', borderRadius: 12, padding: 12, fontSize: 14, marginTop: 14 }}>
          🔗 Resultados compartidos contigo en solo lectura: puedes ver las respuestas y exportar el CSV, sin editar el formulario ni borrar respuestas.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, margin: '18px 0' }}>
        <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 28, fontWeight: 800 }}>{responses.length}</div><div style={{ color: '#64748b' }}>Han rellenado</div></div>
        {!isFamilias && <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 28, fontWeight: 800, color: '#0d9488' }}>{si} ✅</div><div style={{ color: '#64748b' }}>Se apuntan</div></div>}
        {!isFamilias && <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 28, fontWeight: 800, color: '#b91c1c' }}>{no}</div><div style={{ color: '#64748b' }}>No se apuntan</div></div>}
        {!isFamilias && <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 28, fontWeight: 800 }}>{responses.length ? Math.round((si / responses.length) * 100) : 0}%</div><div style={{ color: '#64748b' }}>Se apuntan</div></div>}
      </div>

      {!isFamilias && perCurso.length > 0 && (
        <div className="card" style={{ padding: 16, marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Por curso</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 8 }}>
            {perCurso.map(([curso, d]) => (
              <div key={curso} style={{ background: '#f8fafc', borderRadius: 10, padding: '10px 12px' }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>{curso}</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{d.total}</div>
                <div style={{ fontSize: 12, color: '#0d9488' }}>✅ {d.si} se apuntan</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <button className="btn btn-ghost" onClick={() => setFilter('all')} style={{ background: filter === 'all' ? accent : undefined, color: filter === 'all' ? '#fff' : undefined }}>Todos ({responses.length})</button>
        {!isFamilias && <button className="btn btn-ghost" onClick={() => setFilter('si')} style={{ background: filter === 'si' ? accent : undefined, color: filter === 'si' ? '#fff' : undefined }}>Se apuntan ({si})</button>}
        {!isFamilias && <button className="btn btn-ghost" onClick={() => setFilter('no')} style={{ background: filter === 'no' ? accent : undefined, color: filter === 'no' ? '#fff' : undefined }}>No se apuntan ({no})</button>}
        <input className="field" style={{ maxWidth: 280 }} placeholder={isFamilias ? 'Buscar por familia…' : 'Buscar por nombre…'} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn" onClick={exportCSV} style={{ background: accent, color: '#fff' }}>⬇ Exportar CSV</button>
        {canManage && <a href={`/f/${form.id}`} target="_blank" rel="noreferrer" className="btn btn-ghost" style={{ textDecoration: 'none' }}>Ver formulario ↗</a>}
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ padding: 28, textAlign: 'center', color: '#64748b' }}>Aún no hay respuestas con este filtro.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', borderRadius: 16, overflow: 'hidden' }}>
            <thead>
              <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                {isFamilias ? (
                  <th style={{ padding: 12 }}>Familia</th>
                ) : (
                  <>
                    <th style={{ padding: 12 }}>Hijo</th>
                    <th style={{ padding: 12 }}>Curso</th>
                    <th style={{ padding: 12 }}>Se apunta</th>
                  </>
                )}
                {form.authText && <th style={{ padding: 12 }}>Autorizado</th>}
                {!isFamilias && <th style={{ padding: 12 }}>Observaciones</th>}
                {form.questions.map((q) => <th key={q.id} style={{ padding: 12 }}>{q.label}</th>)}
                <th style={{ padding: 12 }}>Fecha</th>
                {canManage && <th style={{ padding: 12 }}></th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                  {isFamilias ? (
                    <td style={{ padding: 12, fontWeight: 700 }}>{r.familyName || '—'}</td>
                  ) : (
                    <>
                      <td style={{ padding: 12, fontWeight: 700 }}>{r.childName || ''} {r.childSurname || ''}</td>
                      <td style={{ padding: 12, whiteSpace: 'nowrap' }}>{r.curso || '—'}</td>
                      <td style={{ padding: 12 }}>{r.attends === 'si' ? '✅ Sí' : '❌ No'}</td>
                    </>
                  )}
                  {form.authText && <td style={{ padding: 12 }}>{r.authorized ? '✅ Sí' : '❌ No'}{(form.authType || 'simple') === 'full' && r.authByName && <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{r.authByName}{r.authByDni ? ` · DNI ${r.authByDni}` : ''}</div>}</td>}
                  {!isFamilias && <td style={{ padding: 12, maxWidth: 220 }}>{r.observation || '—'}</td>}
                  {form.questions.map((q) => {
                    const v = r.answers[q.id];
                    return <td key={q.id} style={{ padding: 12 }}>{Array.isArray(v) ? v.join(', ') : (v ?? '—')}</td>;
                  })}
                  <td style={{ padding: 12, fontSize: 13, color: '#64748b', whiteSpace: 'nowrap' }}>{new Date(r.createdAt).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  {canManage && <td style={{ padding: 12 }}><button className="btn btn-ghost" style={{ padding: '6px 10px', fontSize: 13 }} onClick={() => handleDeleteResp(r)}>Borrar</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canManage && (
        <section className="card" style={{ padding: 20, marginTop: 22 }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>🔗 Compartir resultados</h2>
          <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 14px' }}>
            Como en Google Forms: añade el correo de quien quieras que vea los resultados de este formulario en
            <strong> solo lectura</strong> (ver respuestas y exportar CSV, sin editar el formulario ni borrar
            respuestas). Al entrar con ese correo —creando su contraseña o restableciéndola— verá este formulario
            en «Resultados compartidos conmigo». No tendrá acceso al resto del panel de {school?.name || 'tu colegio'}.
          </p>
          {(form.sharedWith || []).length > 0 ? (
            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 14px', display: 'grid', gap: 8 }}>
              {(form.sharedWith || []).map((mail) => (
                <li key={mail} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, background: '#f8fafc', borderRadius: 10, padding: '9px 12px' }}>
                  <span style={{ fontSize: 14 }}>{mail} <span style={{ color: '#94a3b8' }}>· solo lectura</span></span>
                  <button className="btn btn-danger btn-xs" onClick={() => removeShare(mail)}>Quitar acceso</button>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ fontSize: 14, color: '#94a3b8', margin: '0 0 14px' }}>Todavía no has compartido los resultados con nadie.</p>
          )}
          <form onSubmit={addShare} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              className="field"
              type="email"
              placeholder="correo@ejemplo.es"
              value={shareEmail}
              onChange={(e) => setShareEmail(e.target.value)}
              style={{ maxWidth: 320 }}
              required
            />
            <button className="btn" type="submit" disabled={sharing} style={{ background: accent, color: '#fff' }}>
              {sharing ? 'Compartiendo…' : 'Compartir resultados'}
            </button>
          </form>
          {shareMsg && <p style={{ fontSize: 13, color: '#475569', margin: '10px 0 0' }}>{shareMsg}</p>}
        </section>
      )}
    </main>
  );
}

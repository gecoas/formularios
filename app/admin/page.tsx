'use client';
import { useEffect, useMemo, useState } from 'react';
import { CoasForm, Question, QuestionType, formKind, uid, DEFAULT_CURSOS } from '../../lib/types';
import { listForms, listSharedForms, saveForm, deleteForm, listResponses, getCourses, saveCourses, getSmtpSettings, saveSmtpSettings, SmtpSettings } from '../../lib/store';
import { pushPermission, enableAdminPush, listenForegroundPush, clearAppBadge } from '../../lib/push';
import { useAuth } from '../../lib/auth';
import { SCHOOLS, getSchool, schoolPublicHostname } from '../../lib/schools';
import AdminGate from '../../components/AdminGate';
import RichTextEditor from '../../components/RichTextEditor';
import SchoolLogo from '../../components/SchoolLogo';

const QUESTION_TYPES: { value: QuestionType; label: string }[] = [
  { value: 'text', label: 'Texto corto' },
  { value: 'textarea', label: 'Texto largo' },
  { value: 'number', label: 'Número' },
  { value: 'yesno', label: 'Sí / No' },
  { value: 'radio', label: 'Una opción' },
  { value: 'checkbox', label: 'Varias opciones' },
  { value: 'select', label: 'Desplegable' },
];

function CourseSettings({ schoolId, onDone }: { schoolId: string; onDone: () => void }) {
  const { status } = useAuth();
  const isSuper = status === 'superadmin';
  const school = getSchool(schoolId);
  const [courses, setCourses] = useState<string[]>(DEFAULT_CURSOS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [smtp, setSmtp] = useState<SmtpSettings>({ host: '', port: 587, secure: false, user: '', password: '', from: '' });
  const [smtpMessage, setSmtpMessage] = useState('');
  const [savingSmtp, setSavingSmtp] = useState(false);

  useEffect(() => {
    getCourses(schoolId).then(setCourses).catch(() => setCourses(DEFAULT_CURSOS)).finally(() => setLoading(false));
  }, [schoolId]);

  useEffect(() => {
    if (isSuper) getSmtpSettings().then(setSmtp).catch(() => {});
  }, [isSuper]);

  function update(index: number, value: string) {
    setCourses((current) => current.map((course, i) => i === index ? value : course));
  }

  async function save() {
    const cleaned = courses.map((course) => course.trim()).filter(Boolean);
    if (!cleaned.length) { setMessage('Debe quedar al menos un curso.'); return; }
    setSaving(true);
    setMessage('');
    try {
      await saveCourses(schoolId, cleaned);
      setCourses(cleaned);
      setMessage('Configuración guardada.');
    } catch (error: any) {
      setMessage(error?.message || 'No se pudo guardar la configuración.');
    } finally { setSaving(false); }
  }

  async function saveSmtp() {
    setSavingSmtp(true);
    setSmtpMessage('');
    try {
      await saveSmtpSettings(smtp);
      setSmtpMessage('Configuración SMTP guardada.');
    } catch (error: any) {
      setSmtpMessage(error?.message || 'No se pudo guardar SMTP.');
    } finally { setSavingSmtp(false); }
  }

  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: 20 }}>
      <button className="btn btn-ghost" onClick={onDone}>← Volver</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 16 }}>
        <SchoolLogo school={school} height={44} />
        <div>
          <h1 style={{ margin: 0, fontSize: 26 }}>Configuración</h1>
          <p style={{ margin: '4px 0 0', color: '#64748b' }}>Cursos de {school?.name || 'tu colegio'}</p>
        </div>
      </div>
      <div className="card" style={{ padding: 20, marginTop: 20 }}>
        <p style={{ color: '#64748b', marginTop: 0 }}>Edita los nombres, añade cursos o elimina los que no utilice tu colegio. Este orden aparecerá en los formularios para hijos.</p>
        {loading ? <p>Cargando cursos…</p> : (
          <div style={{ display: 'grid', gap: 8 }}>
            {courses.map((course, index) => (
              <div key={`${index}-${course}`} style={{ display: 'flex', gap: 8 }}>
                <input className="field" value={course} onChange={(e) => update(index, e.target.value)} aria-label={`Curso ${index + 1}`} />
                <button type="button" className="btn btn-danger" onClick={() => setCourses((current) => current.filter((_, i) => i !== index))} title="Eliminar curso" aria-label={`Eliminar ${course}`}>×</button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost" onClick={() => setCourses((current) => [...current, ''])}>+ Añadir curso</button>
          </div>
        )}
        {message && <p style={{ color: message.includes('guardada') ? '#0f766e' : '#b91c1c', fontSize: 14 }}>{message}</p>}
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button className="btn" onClick={save} disabled={loading || saving} style={{ background: school?.accent || '#932040', color: '#fff' }}>{saving ? 'Guardando…' : 'Guardar cursos'}</button>
          <button className="btn btn-ghost" onClick={onDone}>Cancelar</button>
        </div>
      </div>
      {isSuper && <div className="card" style={{ padding: 20, marginTop: 16 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 19 }}>Correo SMTP</h2>
        <p style={{ color: '#64748b', fontSize: 14, marginTop: 0 }}>Se utilizará para enviar enlaces privados de respuestas sin crear cuentas.</p>
        <div style={{ display: 'grid', gap: 10 }}>
          <input className="field" value={smtp.host} onChange={(e) => setSmtp({ ...smtp, host: e.target.value })} placeholder="Servidor SMTP (smtp.example.com)" />
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 10 }}>
            <input className="field" type="number" value={smtp.port} onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value) })} placeholder="Puerto" />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={smtp.secure} onChange={(e) => setSmtp({ ...smtp, secure: e.target.checked })} /> SSL/TLS directo</label>
          </div>
          <input className="field" value={smtp.user} onChange={(e) => setSmtp({ ...smtp, user: e.target.value })} placeholder="Usuario SMTP" />
          <input className="field" type="password" value={smtp.password} onChange={(e) => setSmtp({ ...smtp, password: e.target.value })} placeholder="Contraseña SMTP" />
          <input className="field" value={smtp.from} onChange={(e) => setSmtp({ ...smtp, from: e.target.value })} placeholder="Formularios COAS <correo@gecoas.es>" />
          <button className="btn" onClick={saveSmtp} disabled={savingSmtp} style={{ background: '#932040', color: '#fff', justifySelf: 'start' }}>{savingSmtp ? 'Guardando…' : 'Guardar SMTP'}</button>
          {smtpMessage && <p style={{ color: smtpMessage.includes('guardada') ? '#0f766e' : '#b91c1c', fontSize: 14, margin: 0 }}>{smtpMessage}</p>}
        </div>
      </div>}
    </main>
  );
}

export default function AdminPage() {
  return (
    <AdminGate>
      <AdminHome />
    </AdminGate>
  );
}

function AdminHome() {
  const { status, profile, signOut } = useAuth();
  const isSuper = status === 'superadmin';
  const isSharedOnly = status === 'shared';
  const mySchool = getSchool(profile?.schoolId);

  const [forms, setForms] = useState<CoasForm[]>([]);
  const [sharedForms, setSharedForms] = useState<CoasForm[]>([]);
  const [counts, setCounts] = useState<Record<string, { total: number }>>({});
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CoasForm | null>(null);
  const [configuringSchoolId, setConfiguringSchoolId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState('');
  const [loadError, setLoadError] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [tableQuery, setTableQuery] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: 'title' | 'school' | 'kind' | 'status' | 'createdAt' | 'responses'; direction: 'asc' | 'desc' }>({ key: 'createdAt', direction: 'desc' });
  const [pushState, setPushState] = useState<'unknown' | 'off' | 'on' | 'working' | 'unsupported'>('unknown');
  const [pushMsg, setPushMsg] = useState('');

  function emptyForm(): CoasForm {
    return {
      id: uid(),
      schoolId: isSuper ? (schoolFilter !== 'all' ? schoolFilter : SCHOOLS[0].id) : profile?.schoolId || SCHOOLS[0].id,
      title: '',
      kind: 'hijos',
      headerImage: '',
      descriptionHtml: '',
      questions: [],
      status: 'open',
      createdAt: Date.now(),
      includeObservation: true,
      includeAuthorization: false,
      planDate: '',
      planPlace: '',
      createdBy: profile?.email,
      sharedWith: [],
    };
  }

  async function refresh() {
    setLoading(true);
    setLoadError('');
    try {
      // Administrador: solo su colegio. General: todos. Solo-lectura: ninguno propio.
      const list = isSharedOnly ? [] : await listForms(isSuper ? undefined : profile?.schoolId);
      setForms(list);
      // Resultados compartidos conmigo (de otros colegios; el general ya los ve todos)
      let shared: CoasForm[] = [];
      if (profile?.email && !isSuper) {
        shared = await listSharedForms(profile.email);
        if (!isSharedOnly) shared = shared.filter((f) => f.schoolId !== profile?.schoolId);
      }
      setSharedForms(shared);
       const c: Record<string, { total: number }> = {};
      for (const f of [...list, ...shared]) {
        const res = await listResponses(f.id);
         c[f.id] = { total: res.length };
      }
      setCounts(c);
    } catch (e: any) {
      console.error(e);
      setLoadError('No se pudieron cargar los datos: ' + (e?.message || 'error de conexión') + '. Revisa las reglas y los índices de Firestore.');
    }
    setLoading(false);
  }

  useEffect(() => {
    if (status === 'admin' || status === 'superadmin' || status === 'shared') refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, profile?.email, profile?.schoolId]);

  // Al entrar el administrador: limpia la insignia y prepara notificaciones
  useEffect(() => {
    if (isSharedOnly) return;
    clearAppBadge();
    const perm = pushPermission();
    if (perm === 'granted') setPushState('on');
    else if (perm === 'unsupported') setPushState('unsupported');
    else setPushState('off');
    const stop = listenForegroundPush(() => { refresh(); });
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSharedOnly]);

  const scopedForms = isSuper && schoolFilter !== 'all' ? forms.filter((f) => f.schoolId === schoolFilter) : forms;
  const visibleForms = useMemo(() => {
    const list = scopedForms;
    const needle = tableQuery.trim().toLocaleLowerCase('es');
    const filtered = list.filter((f) => {
      if (!needle) return true;
      const school = getSchool(f.schoolId);
      const date = new Date(f.createdAt).toLocaleString('es-ES');
      return [f.title, school?.name, formKind(f), f.status === 'open' ? 'abierto' : 'cerrado', f.planDate, f.planPlace, f.createdBy, date, String(f.createdAt), String(counts[f.id]?.total || 0)]
        .join(' ')
        .toLocaleLowerCase('es')
        .includes(needle);
    });
    return [...filtered].sort((a, b) => {
      let left: string | number = '';
      let right: string | number = '';
      if (sortConfig.key === 'title') { left = a.title; right = b.title; }
      if (sortConfig.key === 'school') { left = getSchool(a.schoolId)?.name || a.schoolId; right = getSchool(b.schoolId)?.name || b.schoolId; }
      if (sortConfig.key === 'kind') { left = formKind(a); right = formKind(b); }
      if (sortConfig.key === 'status') { left = a.status; right = b.status; }
      if (sortConfig.key === 'createdAt') { left = a.createdAt; right = b.createdAt; }
      if (sortConfig.key === 'responses') { left = counts[a.id]?.total || 0; right = counts[b.id]?.total || 0; }
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left).localeCompare(String(right), 'es', { sensitivity: 'base' });
      return comparison * (sortConfig.direction === 'asc' ? 1 : -1);
    });
  }, [scopedForms, tableQuery, sortConfig, counts]);

  function sortBy(key: typeof sortConfig.key) {
    setSortConfig((current) => current.key === key
      ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: key === 'createdAt' ? 'desc' : 'asc' });
  }

  function sortMark(key: typeof sortConfig.key) {
    if (sortConfig.key !== key) return '↕';
    return sortConfig.direction === 'asc' ? '↑' : '↓';
  }

  const totalResp = useMemo(() => visibleForms.reduce((a, f) => a + (counts[f.id]?.total || 0), 0), [visibleForms, counts]);

  function handleImageFile(file: File | undefined) {
    if (!file || !editing) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1200;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setEditing({ ...editing, headerImage: canvas.toDataURL('image/jpeg', 0.82) });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function addQuestion() {
    if (!editing) return;
    const q: Question = { id: uid(), label: '', type: 'text', required: false, options: ['Opción 1', 'Opción 2'] };
    setEditing({ ...editing, questions: [...editing.questions, q] });
  }
  function updateQuestion(id: string, patch: Partial<Question>) {
    if (!editing) return;
    setEditing({ ...editing, questions: editing.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  }
  function removeQuestion(id: string) {
    if (!editing) return;
    setEditing({ ...editing, questions: editing.questions.filter((q) => q.id !== id) });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title.trim()) { alert('Pon un título al formulario.'); return; }
    if (editing.includeAuthorization !== false && !editing.authText?.trim()) { alert('Escribe el texto de la autorización o desactiva el campo.'); return; }
    setSaving(true);
    try {
      await saveForm({ ...editing, title: editing.title.trim() });
      setEditing(null);
      await refresh();
    } catch (err: any) {
      alert('No se pudo guardar: ' + (err?.message || 'error de conexión'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(f: CoasForm) {
    // La copia no hereda los correos con resultados compartidos.
    const copy: CoasForm = { ...f, id: uid(), title: f.title + ' (copia)', createdAt: Date.now(), status: 'open', sharedWith: [], createdBy: profile?.email };
    await saveForm(copy);
    await refresh();
  }
  async function toggleStatus(f: CoasForm) {
    await saveForm({ ...f, status: f.status === 'open' ? 'closed' : 'open' });
    await refresh();
  }
  async function handleDelete(f: CoasForm) {
    if (!confirm(`¿Borrar “${f.title}” y todas sus respuestas?`)) return;
    await deleteForm(f.id);
    await refresh();
  }

  function copyLink(id: string, schoolId?: string) {
    const hostname = schoolId ? schoolPublicHostname(schoolId) : null;
    const origin = hostname ? `${window.location.protocol}//${hostname}` : window.location.origin;
    const url = `${origin}/f/${id}`;
    navigator.clipboard.writeText(url).then(() => { setCopied(id); setTimeout(() => setCopied(''), 2000); });
  }

  const headerSchool = isSuper ? getSchool(schoolFilter !== 'all' ? schoolFilter : undefined) : mySchool;
  const accent = headerSchool?.accent || '#932040';

  if (configuringSchoolId) return <CourseSettings schoolId={configuringSchoolId} onDone={() => setConfiguringSchoolId(null)} />;

  if (editing) {
    const editSchool = getSchool(editing.schoolId);
    const editImage = editing.headerImage || editSchool?.logo || '';
    const editAccent = editSchool?.accent || '#932040';
    return (
      <main style={{ maxWidth: 820, margin: '0 auto', padding: 20 }}>
        <button className="btn btn-ghost" onClick={() => setEditing(null)}>← Volver</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 14 }}>
          <SchoolLogo school={editSchool} height={44} />
          <h1 style={{ fontSize: 26, margin: 0 }}>{forms.some((f) => f.id === editing.id) ? 'Editar formulario' : 'Nuevo formulario'}</h1>
        </div>

        <div style={{ display: 'grid', gap: 14, margin: '18px 0' }}>
          <div>
            <label className="label">Colegio</label>
            {isSuper ? (
              <select className="field" value={editing.schoolId} onChange={(e) => setEditing({ ...editing, schoolId: e.target.value })} style={{ maxWidth: 340 }}>
                {SCHOOLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            ) : (
              <p style={{ margin: 0, fontSize: 15 }}>{mySchool?.name} <span style={{ color: '#78716c' }}>(tus formularios son siempre de tu colegio)</span></p>
            )}
            <p style={{ fontSize: 13, color: '#64748b', margin: '6px 0 0' }}>
              El formulario llevará el logo y el color de {editSchool?.name || 'su colegio'}, y solo su administrador verá las respuestas.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }} role="tablist" aria-label="Tipo de formulario">
            {(['hijos', 'familias'] as const).map((k) => {
              const active = (editing.kind || 'hijos') === k;
              return (
                <button key={k} type="button" role="tab" aria-selected={active} onClick={() => setEditing({ ...editing, kind: k })}
                  style={{ flex: 1, border: active ? `2px solid ${editAccent}` : '1px solid #d1d5db', background: active ? editSchool?.accentSoft || '#f9e9ee' : '#fff', borderRadius: 12, padding: '12px 10px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
                  {k === 'hijos' ? '👦 Para hijos' : '👨‍👩‍👧 Para familias'}
                </button>
              );
            })}
          </div>
          <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
            {(editing.kind || 'hijos') === 'hijos'
               ? `Campos fijos: nombre, apellidos, curso${editing.includeObservation !== false ? ' y observaciones' : ''} (+ autorización si la activas).`
              : 'Campos fijos: solo nombre de la familia. Después añade las preguntas que quieras.'}
          </p>
        </div>

        <form onSubmit={handleSave} style={{ display: 'grid', gap: 18 }}>
          <div className="card" style={{ padding: 20, display: 'grid', gap: 14 }}>
            <div>
              <label className="label">Título *</label>
              <input className="field" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Ej. Excursión de fin de curso — 5º EP" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label className="label">Fecha / día de la actividad</label>
                <input className="field" value={editing.planDate || ''} onChange={(e) => setEditing({ ...editing, planDate: e.target.value })} placeholder="Ej. Viernes 20 de junio, 9:00–17:00" />
              </div>
              <div>
                <label className="label">Lugar</label>
                <input className="field" value={editing.planPlace || ''} onChange={(e) => setEditing({ ...editing, planPlace: e.target.value })} placeholder="Ej. Parque del Ebro" />
              </div>
            </div>
            <div>
              <label className="label">Imagen de cabecera</label>
                {editImage && <img src={editImage} alt="" style={{ width: '100%', height: 'auto', maxHeight: 360, objectFit: 'contain', borderRadius: 12, marginBottom: 10 }} />}
              <input type="file" accept="image/*" onChange={(e) => handleImageFile(e.target.files?.[0])} />
              <div style={{ fontSize: 13, color: '#64748b', marginTop: 6 }}>O pega una URL de imagen:</div>
              <input className="field" style={{ marginTop: 6 }} value={editing.headerImage.startsWith('data:') ? '' : editing.headerImage} onChange={(e) => setEditing({ ...editing, headerImage: e.target.value })} placeholder="https://…" />
              {editing.headerImage && <button type="button" className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => setEditing({ ...editing, headerImage: '' })}>Quitar imagen</button>}
            </div>
            <div>
              <label className="label">Información para las familias (editable con estilos)</label>
              <RichTextEditor value={editing.descriptionHtml} onChange={(html) => setEditing({ ...editing, descriptionHtml: html })} />
              <p style={{ fontSize: 13, color: '#64748b' }}>Aquí va lo que verán las familias en la pantalla de bienvenida: día, hora, lugar, qué llevar, precio, etc. Puedes poner negrita, colores, listas y enlaces.</p>
            </div>
            {(editing.kind || 'hijos') === 'hijos' && (
              <div style={{ display: 'grid', gap: 10, border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 12px' }}>
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" checked={editing.includeObservation !== false} onChange={(e) => setEditing({ ...editing, includeObservation: e.target.checked })} style={{ width: 19, height: 19 }} />
                  <span><strong>Incluir campo Observaciones</strong><br /><span style={{ fontSize: 13, color: '#64748b' }}>Permite que la familia añada un comentario libre.</span></span>
                </label>
                {editing.includeObservation !== false && (
                  <div>
                    <label className="label">Texto de ayuda de Observaciones</label>
                    <input className="field" value={editing.observationPlaceholder || ''} onChange={(e) => setEditing({ ...editing, observationPlaceholder: e.target.value })} placeholder="Alergias, algo que debamos saber, hora de recogida… (opcional)" />
                    <p style={{ fontSize: 13, color: '#64748b', margin: '6px 0 0' }}>Aparecerá en gris dentro del campo cuando esté vacío.</p>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'grid', gap: 10, border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 12px' }}>
              <label style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={editing.includeAuthorization !== false} onChange={(e) => setEditing({ ...editing, includeAuthorization: e.target.checked })} style={{ width: 19, height: 19 }} />
                <span><strong>Incluir campo Autorización</strong><br /><span style={{ fontSize: 13, color: '#64748b' }}>La familia deberá aceptar el texto para enviar el formulario.</span></span>
              </label>
              {editing.includeAuthorization !== false && (
                <div>
                  <label className="label">Texto de Autorización</label>
                  <textarea className="field" rows={3} value={editing.authText || ''} onChange={(e) => setEditing({ ...editing, authText: e.target.value, includeAuthorization: true })} placeholder="Ej. Autorizo a mi hijo a participar en la excursión de fin de curso y a ser trasladado en autobús." />
                </div>
              )}
              {editing.includeAuthorization !== false && editing.authText?.trim() && (
                <div style={{ marginTop: 10 }}>
                  <label className="label">Tipo de autorización</label>
                  <div style={{ display: 'grid', gap: 8 }}>
                    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 12px', cursor: 'pointer', background: (editing.authType || 'simple') === 'simple' ? '#fdf2f5' : '#fff' }}>
                      <input type="radio" checked={(editing.authType || 'simple') === 'simple'} onChange={() => setEditing({ ...editing, authType: 'simple' })} style={{ marginTop: 3 }} />
                      <span><strong>Sencilla</strong><br /><span style={{ fontSize: 13, color: '#64748b' }}>Solo casilla de aceptación. Para actividades habituales.</span></span>
                    </label>
                    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 12px', cursor: 'pointer', background: editing.authType === 'full' ? '#fdf2f5' : '#fff' }}>
                      <input type="radio" checked={editing.authType === 'full'} onChange={() => setEditing({ ...editing, authType: 'full' })} style={{ marginTop: 3 }} />
                      <span><strong>Completa</strong><br /><span style={{ fontSize: 13, color: '#64748b' }}>Pide nombre y DNI del padre, madre o tutor que autoriza, más cláusula de protección de datos. Para autorizaciones más serias (excursiones, viajes).</span></span>
                    </label>
                  </div>
                </div>
              )}
              <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>Actívalo solo si la actividad necesita autorización.</p>
            </div>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Preguntas</h2>
            <p style={{ color: '#64748b', fontSize: 14, marginTop: 0 }}>
              {(editing.kind || 'hijos') === 'hijos'
                 ? 'Todos los formularios de hijos ya incluyen: nombre, apellidos, curso y observaciones. Aquí añade las preguntas extra que necesites.'
                : 'Los formularios de familias ya incluyen el nombre de la familia. Aquí añade las preguntas que necesites.'}
            </p>
            {editing.questions.map((q, i) => (
              <div key={q.id} style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Pregunta {i + 1}</strong>
                  <button type="button" className="btn btn-danger" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => removeQuestion(q.id)}>Eliminar</button>
                </div>
                <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                  <input className="field" value={q.label} onChange={(e) => updateQuestion(q.id, { label: e.target.value })} placeholder="Ej. ¿Necesita transporte? ¿Alergias?" />
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select className="field" style={{ maxWidth: 220 }} value={q.type} onChange={(e) => updateQuestion(q.id, { type: e.target.value as QuestionType })}>
                      {QUESTION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}>
                      <input type="checkbox" checked={q.required} onChange={(e) => updateQuestion(q.id, { required: e.target.checked })} /> Obligatoria
                    </label>
                  </div>
                  {(q.type === 'radio' || q.type === 'checkbox' || q.type === 'select') && (
                    <div>
                      <div className="label">Opciones</div>
                      {q.options.map((opt, oi) => (
                        <div key={oi} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                          <input className="field" value={opt} onChange={(e) => {
                            const next = [...q.options]; next[oi] = e.target.value; updateQuestion(q.id, { options: next });
                          }} />
                          <button type="button" className="btn btn-ghost" onClick={() => updateQuestion(q.id, { options: q.options.filter((_, j) => j !== oi) })}>✕</button>
                        </div>
                      ))}
                      <button type="button" className="btn btn-ghost" onClick={() => updateQuestion(q.id, { options: [...q.options, `Opción ${q.options.length + 1}`] })}>+ Añadir opción</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-ghost" onClick={addQuestion}>+ Añadir pregunta</button>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn" type="submit" disabled={saving} style={{ background: editAccent, color: '#fff' }}>{saving ? 'Guardando…' : 'Guardar formulario'}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancelar</button>
          </div>
        </form>
      </main>
    );
  }

  const formCard = (f: CoasForm, readOnly: boolean) => {
    const c = counts[f.id] || { total: 0, si: 0, no: 0 };
    const school = getSchool(f.schoolId);
    return (
      <article key={f.id} className="card" style={{ overflow: 'hidden' }}>
         <img src={f.headerImage || school?.logo || ''} alt="" style={{ width: '100%', height: 'auto', maxHeight: 220, objectFit: 'contain', display: 'block' }} />
        <div style={{ padding: '14px 18px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>{f.title}</h2>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <span className="badge" style={{ background: '#eef2ff', color: '#4338ca' }}>{(f.kind || 'hijos') === 'hijos' ? '👦 Hijos' : '👨‍👩‍👧 Familias'}</span>
              <span className={`badge ${f.status === 'open' ? 'badge-open' : 'badge-closed'}`}>{f.status === 'open' ? 'Abierto' : 'Cerrado'}</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
            <SchoolLogo school={school} height={26} maxWidth={140} />
            {(f.planDate || f.planPlace) && (
              <span style={{ color: '#64748b', fontSize: 13 }}>{f.planDate}{f.planDate && f.planPlace ? ' · ' : ''}{f.planPlace}</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <span className="stat"><strong>{c.total}</strong> respuestas</span>
            {!readOnly && (f.sharedWith?.length || 0) > 0 && (
              <span className="stat">🔗 resultados compartidos con {f.sharedWith!.length}</span>
            )}
          </div>
        </div>
        <div className="actions-bar">
          <a href={`/admin/${f.id}`} className="btn btn-xs" style={{ textDecoration: 'none', background: school?.accent || '#932040', color: '#fff' }}>Ver respuestas</a>
          {!readOnly && (
            <>
              <a href={`/f/${f.id}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-xs" style={{ textDecoration: 'none' }} title="Abrir la vista que ven las familias">Vista familias ↗</a>
              <button className="btn btn-ghost btn-xs" onClick={() => copyLink(f.id)} title="Copiar el enlace público del formulario">{copied === f.id ? '¡Copiado!' : 'Copiar enlace'}</button>
              <span className="actions-sep" />
              <button className="btn btn-ghost btn-xs" onClick={() => setEditing(f)}>Editar</button>
              <button className="btn btn-ghost btn-xs" onClick={() => handleDuplicate(f)}>Duplicar</button>
              <button className="btn btn-ghost btn-xs" onClick={() => toggleStatus(f)}>{f.status === 'open' ? 'Cerrar' : 'Reabrir'}</button>
              <button className="btn btn-danger btn-xs" onClick={() => handleDelete(f)}>Borrar</button>
            </>
          )}
          {readOnly && <span style={{ fontSize: 13, color: '#78716c' }}>Solo lectura: puedes ver las respuestas y exportar el CSV.</span>}
        </div>
      </article>
    );
  };

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 20 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <SchoolLogo key={schoolFilter} school={headerSchool} height={40} maxWidth={200} />
            {headerSchool && <h1 style={{ margin: 0, fontSize: 20 }}>COAS · Formularios</h1>}
          </div>
          <p style={{ color: '#64748b', margin: '8px 0 0', fontSize: 14 }}>
            {isSuper
              ? 'Administrador general: ves los formularios de los tres colegios.'
              : isSharedOnly
                ? 'Tienes acceso de solo lectura a los resultados que te han compartido.'
                : `Administras los formularios de ${mySchool?.name || 'tu colegio'}: solo ves los de tu colegio.`}
            <br />
            <span style={{ color: '#94a3b8' }}>{profile?.email}</span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!isSharedOnly && pushState === 'off' && profile && (
            <button className="btn btn-ghost" onClick={async () => {
              setPushState('working'); setPushMsg('');
              try {
                await enableAdminPush(profile);
                setPushState('on');
                setPushMsg('Notificaciones activadas: te avisaremos por cada respuesta de tu colegio. ✓');
              } catch (e: any) {
                setPushState('off');
                setPushMsg(e?.message || 'No se pudieron activar.');
              }
            }}>🔔 Activar notificaciones</button>
          )}
          {!isSharedOnly && pushState === 'on' && (
            <span className="btn btn-ghost" style={{ cursor: 'default' }} title="Recibirás un aviso en este dispositivo por cada familia que rellene un formulario de tu colegio">🔔 Activadas</span>
          )}
          {!isSharedOnly && pushState === 'working' && <span style={{ alignSelf: 'center', color: '#64748b', fontSize: 14 }}>Activando…</span>}
          {isSuper && <a href="/admin/admins" className="btn btn-ghost" style={{ textDecoration: 'none' }}>👥 Administradores</a>}
           {!isSharedOnly && (
             <button className="btn btn-ghost" onClick={() => {
               const target = isSuper ? (schoolFilter !== 'all' ? schoolFilter : '') : (profile?.schoolId || '');
               if (!target) alert('Selecciona primero un colegio para configurar sus cursos.');
               else setConfiguringSchoolId(target);
             }}>⚙ Configuración</button>
           )}
           {!isSharedOnly && (
             <button className="btn" onClick={() => setEditing(emptyForm())} style={{ background: accent, color: '#fff' }}>+ Nuevo formulario</button>
           )}
           <a className="btn btn-ghost" href="/admin/ayuda" style={{ textDecoration: 'none' }}>❔ Ayuda</a>
          <button className="btn btn-ghost" onClick={() => signOut()}>Salir</button>
        </div>
      </header>
      {pushMsg && <p style={{ fontSize: 13, color: pushState === 'on' ? '#0f766e' : '#b91c1c', margin: '8px 0 0' }}>{pushMsg}</p>}

      {isSuper && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '18px 0 0' }}>
          <button className="btn btn-sm" onClick={() => setSchoolFilter('all')}
            style={{ background: schoolFilter === 'all' ? '#1c1917' : '#fff', color: schoolFilter === 'all' ? '#fff' : '#1c1917', border: '1px solid #d6d3d1' }}>
            Todos los colegios
          </button>
          {SCHOOLS.map((s) => (
            <button key={s.id} className="btn btn-sm" onClick={() => setSchoolFilter(s.id)}
              style={{ background: schoolFilter === s.id ? s.accent : '#fff', color: schoolFilter === s.id ? '#fff' : s.accent, border: `1px solid ${s.accent}` }}>
              {s.name}
            </button>
          ))}
        </div>
      )}

      {!isSharedOnly && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, margin: '20px 0' }}>
          <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 28, fontWeight: 800 }}>{visibleForms.length}</div><div style={{ color: '#64748b', fontSize: 14 }}>Formularios{isSuper && schoolFilter !== 'all' ? ` de ${getSchool(schoolFilter)?.name}` : ''}</div></div>
          <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 28, fontWeight: 800 }}>{totalResp}</div><div style={{ color: '#64748b', fontSize: 14 }}>Respuestas totales</div></div>
        </div>
      )}

      {loading ? <p>Cargando…</p> : loadError ? (
        <div className="card" style={{ padding: 20, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>⚠️ {loadError}</div>
      ) : (
        <>
          {!isSharedOnly && (
            scopedForms.length === 0 ? (
              <div className="card" style={{ padding: 32, textAlign: 'center' }}>
                <div style={{ fontSize: 40 }}>📋</div>
                <h2>No hay formularios creados todavía{isSuper && schoolFilter !== 'all' ? ` en ${getSchool(schoolFilter)?.name}` : ''}.</h2>
                <p style={{ color: '#64748b' }}>Crea el primero y comparte su enlace con las familias.</p>
                <button className="btn" onClick={() => setEditing(emptyForm())} style={{ background: accent, color: '#fff' }}>+ Crear primer formulario</button>
              </div>
            ) : (
              <section className="card admin-list" aria-label="Lista de formularios">
                <div className="admin-list-toolbar">
                  <input
                    className="field"
                    value={tableQuery}
                    onChange={(e) => setTableQuery(e.target.value)}
                    placeholder="Filtrar por título, colegio, estado o fecha…"
                    aria-label="Filtrar formularios"
                  />
                  <span className="admin-list-count">{visibleForms.length} formulario{visibleForms.length === 1 ? '' : 's'}</span>
                </div>
                {visibleForms.length === 0 ? (
                  <div className="admin-filter-empty">
                    <strong>No hay formularios que coincidan</strong>
                    <span>Prueba con otra palabra o limpia el filtro.</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTableQuery('')} aria-label="Limpiar filtro">× Limpiar filtro</button>
                  </div>
                ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        {([
                          ['title', 'Formulario'],
                          ...(isSuper ? [['school', 'Colegio'] as const] : []),
                          ['kind', 'Tipo'],
                          ['status', 'Estado'],
                          ['createdAt', 'Creado'],
                          ['responses', 'Respuestas'],
                        ] as const).map(([key, label]) => (
                          <th key={key} scope="col">
                            <button type="button" className="admin-sort" onClick={() => sortBy(key)}>{label} <span aria-hidden>{sortMark(key)}</span></button>
                          </th>
                        ))}
                        <th scope="col" className="admin-actions-heading">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleForms.map((f) => {
                        const school = getSchool(f.schoolId);
                        const c = counts[f.id] || { total: 0 };
                        return (
                          <tr key={f.id}>
                            <td className="admin-title-cell">
                              <img src={f.headerImage || school?.logo || ''} alt="" className="admin-form-thumb" />
                              <button type="button" className="admin-title-link" onClick={() => setEditing(f)}>{f.title}</button>
                            </td>
                            {isSuper && <td>{school?.name || f.schoolId}</td>}
                            <td><span className="admin-kind-chip" style={{ background: school?.accentSoft || '#f1f5f9', color: school?.accent || '#475569' }}>{formKind(f) === 'hijos' ? 'Hijos' : 'Familias'}</span></td>
                            <td><span className={`badge ${f.status === 'open' ? 'badge-open' : 'badge-closed'}`}>{f.status === 'open' ? 'Abierto' : 'Cerrado'}</span></td>
                            <td className="admin-date-cell">{new Date(f.createdAt).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                            <td>{c.total}</td>
                            <td className="admin-actions-cell">
                              <a href={`/admin/${f.id}`} className="btn btn-xs admin-icon-btn" title="Ver respuestas" aria-label="Ver respuestas" style={{ background: school?.accent || '#932040', color: '#fff' }}>▤</a>
                              <a href={`/f/${f.id}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-xs admin-icon-btn" title="Abrir vista de familias" aria-label="Abrir vista de familias">↗</a>
                              <button className="btn btn-ghost btn-xs admin-icon-btn" onClick={() => copyLink(f.id, f.schoolId)} title="Copiar enlace" aria-label="Copiar enlace">{copied === f.id ? '✓' : '🔗'}</button>
                              <button className="btn btn-ghost btn-xs admin-icon-btn" onClick={() => handleDuplicate(f)} title="Duplicar formulario" aria-label="Duplicar formulario">⧉</button>
                              <button className="btn btn-ghost btn-xs admin-icon-btn" onClick={() => toggleStatus(f)} title={f.status === 'open' ? 'Cerrar formulario' : 'Reabrir formulario'} aria-label={f.status === 'open' ? 'Cerrar formulario' : 'Reabrir formulario'}>{f.status === 'open' ? 'Ⅱ' : '▶'}</button>
                              <button className="btn btn-danger btn-xs admin-icon-btn" onClick={() => handleDelete(f)} title="Borrar formulario" aria-label="Borrar formulario">⌫</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                )}
              </section>
            )
          )}

          {sharedForms.length > 0 && (
            <section style={{ marginTop: isSharedOnly ? 20 : 36 }}>
              <h2 style={{ fontSize: 20, margin: '0 0 4px' }}>🔗 Resultados compartidos conmigo</h2>
              <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 14px' }}>
                Formularios cuyos resultados te han compartido en solo lectura: puedes ver las respuestas y exportar el CSV, sin editar el formulario ni borrar respuestas.
              </p>
              <div style={{ display: 'grid', gap: 16 }}>{sharedForms.map((f) => formCard(f, true))}</div>
            </section>
          )}

          {isSharedOnly && sharedForms.length === 0 && (
            <div className="card" style={{ padding: 32, textAlign: 'center', marginTop: 20 }}>
              <div style={{ fontSize: 40 }}>🔗</div>
              <h2>Aún no te han compartido resultados</h2>
              <p style={{ color: '#64748b' }}>Cuando el administrador de un colegio comparta contigo los resultados de un formulario, aparecerán aquí.</p>
            </div>
          )}
        </>
      )}
    </main>
  );
}

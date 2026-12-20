'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { CoasForm, Question, CURSOS, dataClause, formKind } from '../../../lib/types';
import {
  getForm,
  saveResponse,
  responseId,
  DuplicateResponseError,
  getSavedChild,
  saveChild,
  getSavedFamily,
  saveFamily,
} from '../../../lib/store';
import { getSchool, School } from '../../../lib/schools';
import SchoolLogo from '../../../components/SchoolLogo';

/**
 * Formulario público estilo Typeform: una pregunta por pantalla, barra de
 * progreso, botón Continuar (o tecla Enter), pantalla de bienvenida y de
 * gracias, y el logo del colegio arriba a la izquierda en todas las
 * pantallas, con su color de acento.
 */

function Header({ school, progress }: { school: School | null; progress: number | null }) {
  const accent = school?.accent || '#932040';
  return (
    <header style={{ position: 'sticky', top: 0, background: 'rgba(248,247,245,.96)', zIndex: 10 }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '14px 20px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <SchoolLogo school={school} height={42} maxWidth={210} />
        {school && <span style={{ fontSize: 13, color: '#78716c', fontWeight: 600, textAlign: 'right' }}>{school.name}</span>}
      </div>
      <div style={{ height: 4, background: '#e7e5e4' }}>
        <div
          style={{
            height: '100%',
            width: `${progress === null ? 0 : Math.round(progress * 100)}%`,
            background: accent,
            transition: 'width .35s ease',
          }}
        />
      </div>
    </header>
  );
}

export default function PublicForm() {
  const params = useParams();
  const id = String(params?.id || '');
  const [form, setForm] = useState<CoasForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [step, setStep] = useState(0);
  const [shake, setShake] = useState(0);
  const [childName, setChildName] = useState('');
  const [childSurname, setChildSurname] = useState('');
  const [curso, setCurso] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [attends, setAttends] = useState<'si' | 'no' | ''>('');
  const [authorized, setAuthorized] = useState(false);
  const [authByName, setAuthByName] = useState('');
  const [authByDni, setAuthByDni] = useState('');
  const [observation, setObservation] = useState('');
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const f = await getForm(id);
        if (!f) setNotFound(true);
        else setForm(f);
      } catch (e) {
        console.error(e);
        setNotFound(true);
      }
      const saved = getSavedChild();
      setChildName(saved.name);
      setChildSurname(saved.surname);
      setCurso(saved.curso);
      setAuthByName(saved.authName);
      setAuthByDni(saved.authDni);
      setFamilyName(getSavedFamily());
      setLoading(false);
    })();
  }, [id]);

  const school = getSchool(form?.schoolId);
  const accent = school?.accent || '#932040';
  const accentSoft = school?.accentSoft || '#f9e9ee';
  const isFamilias = form ? formKind(form) === 'familias' : false;
  const isFullAuth = Boolean(form?.authText) && (form?.authType || 'simple') === 'full';

  // Pasos: bienvenida + campos fijos + preguntas + observaciones + autorización
  const steps = useMemo<string[]>(() => {
    if (!form) return ['welcome'];
    const list = ['welcome'];
    if (isFamilias) list.push('familyName');
    else list.push('childName', 'childSurname', 'curso', 'attends');
    for (const q of form.questions) list.push(`q:${q.id}`);
    if (!isFamilias) list.push('observation');
    if (form.authText) list.push('auth');
    return list;
  }, [form, isFamilias]);

  const stepKey = steps[Math.min(step, steps.length - 1)];
  const isLast = step >= steps.length - 1;
  const progress = steps.length > 1 ? step / (steps.length - 1) : 0;

  // Foco en el primer campo de cada pantalla
  useEffect(() => {
    const t = setTimeout(() => {
      const el = mainRef.current?.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=radio]), textarea');
      el?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [step, loading]);

  function questionById(qid: string): Question | undefined {
    return form?.questions.find((q) => q.id === qid);
  }

  function validateStep(key: string): string {
    if (!form) return '';
    switch (key) {
      case 'welcome':
        return '';
      case 'familyName':
        return familyName.trim() ? '' : 'Escribe el nombre de tu familia.';
      case 'childName':
        return childName.trim() ? '' : 'Escribe el nombre de tu hijo.';
      case 'childSurname':
        return childSurname.trim() ? '' : 'Escribe los apellidos de tu hijo.';
      case 'curso':
        return curso ? '' : 'Elige el curso de tu hijo.';
      case 'attends':
        return attends ? '' : 'Elige si se apunta o no.';
      case 'observation':
        return '';
      case 'auth': {
        if (isFullAuth && !authByName.trim()) return 'Escribe el nombre de quien autoriza (padre, madre o tutor).';
        if (isFullAuth && !authByDni.trim()) return 'Escribe el DNI de quien autoriza.';
        if (!authorized) return 'Debes aceptar la autorización para poder enviar el formulario.';
        return '';
      }
      default: {
        if (key.startsWith('q:')) {
          const q = questionById(key.slice(2));
          if (q?.required) {
            const v = answers[q.id];
            if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) {
              return 'Esta pregunta es obligatoria.';
            }
          }
        }
        return '';
      }
    }
  }

  async function next() {
    if (sending) return;
    const err = validateStep(stepKey);
    if (err) {
      setError(err);
      setShake((s) => s + 1);
      return;
    }
    setError('');
    if (isLast) {
      await submit();
    } else {
      setStep((s) => Math.min(s + 1, steps.length - 1));
    }
  }

  function back() {
    setError('');
    setStep((s) => Math.max(0, s - 1));
  }

  /** Avance automático al elegir una opción (curso, sí/no, radio, desplegable). */
  function chooseAndNext(apply: () => void) {
    apply();
    setError('');
    setTimeout(() => {
      if (isLast) {
        // En el último paso no se envía solo: la familia pulsa Enviar.
        return;
      }
      setStep((s) => Math.min(s + 1, steps.length - 1));
    }, 280);
  }

  async function submit() {
    if (!form) return;
    // Validación completa por seguridad (por si se saltó algún paso)
    for (const key of steps) {
      const err = validateStep(key);
      if (err) {
        setStep(steps.indexOf(key));
        setError(err);
        setShake((s) => s + 1);
        return;
      }
    }
    setSending(true);
    setError('');
    try {
      const respId = await responseId(
        form,
        isFamilias ? { familyName } : { childName, childSurname }
      );
      await saveResponse({
        id: respId,
        formId: form.id,
        schoolId: form.schoolId,
        kind: formKind(form),
        ...(isFamilias
          ? { familyName: familyName.trim() }
          : {
              childName: childName.trim(),
              childSurname: childSurname.trim(),
              curso,
              attends: attends as 'si' | 'no',
              observation: observation.trim(),
            }),
        authorized: form.authText ? authorized : undefined,
        authByName: isFullAuth ? authByName.trim() : undefined,
        authByDni: isFullAuth ? authByDni.trim() : undefined,
        answers,
        createdAt: Date.now(),
      });
      // Guarda el nombre para futuros formularios en este móvil
      if (isFamilias) saveFamily(familyName);
      else saveChild(childName, childSurname, curso, authByName, authByDni);
      // Avisa a los administradores de este colegio con push; no bloquea
      try {
        fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            formId: form.id,
            childName: isFamilias ? '' : childName.trim(),
            childSurname: isFamilias ? '' : childSurname.trim(),
            familyName: isFamilias ? familyName.trim() : '',
            attends: isFamilias ? '' : attends,
          }),
        }).catch(() => {});
      } catch {}
      setSent(true);
    } catch (err: any) {
      if (err instanceof DuplicateResponseError) {
        const who = isFamilias ? familyName.trim() : `${childName.trim()} ${childSurname.trim()}`;
        setError(
          `Ya hay una respuesta registrada para ${who} en este formulario, así que no se puede enviar otra vez. Si necesitas cambiar algo, contacta con el colegio.`
        );
      } else {
        console.error(err);
        setError('No se pudo enviar. Comprueba tu conexión e inténtalo de nuevo.' + (err?.message ? ` (Detalle: ${err.message})` : ''));
      }
      setShake((s) => s + 1);
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'Enter') return;
    const target = e.target as HTMLElement;
    // En textos largos Enter es salto de línea; en botones actúa el propio botón.
    if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return;
    e.preventDefault();
    next();
  }

  const choiceBtn = (selected: boolean): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    textAlign: 'left',
    border: selected ? `2px solid ${accent}` : '1px solid #d6d3d1',
    background: selected ? accentSoft : '#fff',
    borderRadius: 12,
    padding: '14px 16px',
    fontSize: 17,
    fontWeight: 600,
    cursor: 'pointer',
    color: '#1c1917',
  });

  const questionTitle = (text: string, required = false) => (
    <h2 style={{ fontSize: 26, lineHeight: 1.3, margin: '0 0 18px', fontWeight: 700 }}>
      {text}
      {required && <span style={{ color: accent }}> *</span>}
    </h2>
  );

  function renderStep() {
    if (!form) return null;
    if (stepKey === 'welcome') {
      return (
        <div>
          {form.headerImage && (
            <img src={form.headerImage} alt="" style={{ width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 16, marginBottom: 20 }} />
          )}
          <h1 style={{ fontSize: 32, lineHeight: 1.2, margin: '0 0 10px' }}>{form.title}</h1>
          {(form.planDate || form.planPlace) && (
            <p style={{ color: accent, fontWeight: 700, fontSize: 16, margin: '0 0 14px' }}>
              {form.planDate}
              {form.planDate && form.planPlace ? ' · ' : ''}
              {form.planPlace}
            </p>
          )}
          {form.descriptionHtml && (
            <div className="plan-desc" dangerouslySetInnerHTML={{ __html: form.descriptionHtml }} style={{ fontSize: 16, lineHeight: 1.6 }} />
          )}
          <p style={{ color: '#78716c', fontSize: 14, marginTop: 18 }}>
            Una pregunta por pantalla. Puedes avanzar con el botón Continuar o con la tecla Enter.
          </p>
        </div>
      );
    }
    if (stepKey === 'familyName') {
      return (
        <div>
          {questionTitle('Nombre de la familia', true)}
          <input
            className="tf-input"
            style={{ borderBottomColor: accent }}
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder="Ej. Familia García Pérez"
            autoComplete="family-name"
          />
          {familyName && <p style={{ fontSize: 13, color: '#78716c', marginTop: 10 }}>Se recordará en este móvil para próximos formularios. Puedes cambiarlo si lo necesitas.</p>}
        </div>
      );
    }
    if (stepKey === 'childName') {
      return (
        <div>
          {questionTitle('Nombre del hijo', true)}
          <input
            className="tf-input"
            style={{ borderBottomColor: accent }}
            value={childName}
            onChange={(e) => setChildName(e.target.value)}
            placeholder="Ej. Luis"
            autoComplete="given-name"
          />
        </div>
      );
    }
    if (stepKey === 'childSurname') {
      return (
        <div>
          {questionTitle('Apellidos del hijo', true)}
          <input
            className="tf-input"
            style={{ borderBottomColor: accent }}
            value={childSurname}
            onChange={(e) => setChildSurname(e.target.value)}
            placeholder="Ej. García Pérez"
            autoComplete="family-name"
          />
          {(childName || childSurname) && <p style={{ fontSize: 13, color: '#78716c', marginTop: 10 }}>Se recordará en este móvil para próximos formularios. Puedes cambiarlo si lo necesitas.</p>}
        </div>
      );
    }
    if (stepKey === 'curso') {
      return (
        <div>
          {questionTitle('Curso', true)}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10 }}>
            {CURSOS.map((c) => (
              <button key={c} type="button" style={{ ...choiceBtn(curso === c), justifyContent: 'center' }} onClick={() => chooseAndNext(() => setCurso(c))}>
                {c}
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (stepKey === 'attends') {
      return (
        <div>
          {questionTitle('¿Se apunta?', true)}
          <div style={{ display: 'grid', gap: 10 }}>
            <button type="button" style={choiceBtn(attends === 'si')} onClick={() => chooseAndNext(() => setAttends('si'))}>
              ✅ Sí, se apunta
            </button>
            <button type="button" style={choiceBtn(attends === 'no')} onClick={() => chooseAndNext(() => setAttends('no'))}>
              ❌ No se apunta
            </button>
          </div>
        </div>
      );
    }
    if (stepKey === 'observation') {
      return (
        <div>
          {questionTitle('Observaciones')}
          <textarea
            className="tf-textarea"
            style={{ color: '#1c1917' }}
            rows={4}
            value={observation}
            onChange={(e) => setObservation(e.target.value)}
            placeholder="Alergias, algo que debamos saber, hora de recogida… (opcional)"
          />
        </div>
      );
    }
    if (stepKey === 'auth') {
      return (
        <div style={{ display: 'grid', gap: 14 }}>
          {questionTitle('Autorización', true)}
          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55 }}>{form.authText}</p>
          {isFullAuth && (
            <>
              <div>
                <label className="label">Nombre y apellidos del padre, madre o tutor que autoriza *</label>
                <input className="field" value={authByName} onChange={(e) => setAuthByName(e.target.value)} placeholder="Ej. María García López" autoComplete="name" />
              </div>
              <div>
                <label className="label">DNI de quien autoriza *</label>
                <input className="field" value={authByDni} onChange={(e) => setAuthByDni(e.target.value)} placeholder="Ej. 12345678A" autoComplete="off" style={{ maxWidth: 240 }} />
              </div>
            </>
          )}
          <label
            style={{
              display: 'flex',
              gap: 12,
              alignItems: 'flex-start',
              border: authorized ? `2px solid ${accent}` : '1px solid #d6d3d1',
              borderRadius: 12,
              padding: 14,
              cursor: 'pointer',
              background: authorized ? accentSoft : '#fff',
            }}
          >
            <input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} style={{ marginTop: 3, width: 20, height: 20, flexShrink: 0, accentColor: accent }} />
            <span style={{ fontSize: 16, lineHeight: 1.5 }}>
              {isFullAuth ? 'He leído la autorización anterior y la acepto. *' : 'Acepto la autorización anterior. *'}
            </span>
          </label>
          {isFullAuth && (
            <p style={{ fontSize: 12, color: '#78716c', margin: 0, lineHeight: 1.5 }}>{dataClause(school?.name || 'COAS')}</p>
          )}
        </div>
      );
    }
    if (stepKey.startsWith('q:')) {
      const q = questionById(stepKey.slice(2));
      if (!q) return null;
      const v = answers[q.id];
      const set = (val: any) => setAnswers({ ...answers, [q.id]: val });
      return (
        <div>
          {questionTitle(q.label, q.required)}
          {q.type === 'text' && (
            <input className="tf-input" style={{ borderBottomColor: accent }} value={v || ''} onChange={(e) => set(e.target.value)} placeholder={q.placeholder || 'Escribe tu respuesta…'} />
          )}
          {q.type === 'textarea' && (
            <textarea className="tf-textarea" rows={4} value={v || ''} onChange={(e) => set(e.target.value)} placeholder={q.placeholder || 'Escribe tu respuesta…'} />
          )}
          {q.type === 'number' && (
            <input className="tf-input" style={{ borderBottomColor: accent }} type="number" inputMode="numeric" value={v ?? ''} onChange={(e) => set(e.target.value)} placeholder={q.placeholder || '0'} />
          )}
          {q.type === 'yesno' && (
            <div style={{ display: 'grid', gap: 10 }}>
              {['Sí', 'No'].map((opt) => (
                <button key={opt} type="button" style={choiceBtn(v === opt)} onClick={() => chooseAndNext(() => set(opt))}>
                  {opt}
                </button>
              ))}
            </div>
          )}
          {(q.type === 'radio' || q.type === 'select') && (
            <div style={{ display: 'grid', gap: 10 }}>
              {q.options.map((opt) => (
                <button key={opt} type="button" style={choiceBtn(v === opt)} onClick={() => chooseAndNext(() => set(opt))}>
                  {opt}
                </button>
              ))}
            </div>
          )}
          {q.type === 'checkbox' && (
            <div style={{ display: 'grid', gap: 10 }}>
              {q.options.map((opt) => {
                const arr: string[] = Array.isArray(v) ? v : [];
                const selected = arr.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    style={choiceBtn(selected)}
                    onClick={() => set(selected ? arr.filter((x) => x !== opt) : [...arr, opt])}
                  >
                    <span aria-hidden>{selected ? '☑' : '☐'}</span> {opt}
                  </button>
                );
              })}
              <p style={{ fontSize: 13, color: '#78716c', margin: 0 }}>Puedes elegir varias opciones.</p>
            </div>
          )}
        </div>
      );
    }
    return null;
  }

  if (loading) {
    return (
      <>
        <Header school={null} progress={null} />
        <main style={{ maxWidth: 720, margin: '60px auto', padding: 20, textAlign: 'center', color: '#57534e' }}>Cargando formulario…</main>
      </>
    );
  }

  if (notFound || !form) {
    return (
      <>
        <Header school={null} progress={null} />
        <main style={{ maxWidth: 620, margin: '40px auto', padding: 20, textAlign: 'center' }}>
          <div className="card" style={{ padding: 32 }}>
            <div style={{ fontSize: 40 }}>😕</div>
            <h1>Formulario no disponible</h1>
            <p style={{ color: '#57534e' }}>
              Puede que el enlace no sea correcto, que el formulario haya sido borrado o que ya esté cerrado
              y no admita más respuestas. Si crees que es un error, contacta con tu colegio.
            </p>
          </div>
        </main>
      </>
    );
  }

  if (sent) {
    return (
      <>
        <Header school={school} progress={1} />
        <main style={{ maxWidth: 720, margin: '0 auto', padding: '48px 20px' }}>
          <div className="tf-step" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 56 }}>✅</div>
            <h1 style={{ margin: '12px 0 8px', fontSize: 32 }}>
              ¡Gracias{isFamilias ? `, ${familyName}` : childName ? `, ${childName}` : ''}!
            </h1>
            {!isFamilias && (
              <p style={{ color: '#57534e', fontSize: 17 }}>
                {attends === 'si' ? 'Queda apuntado. ¡Nos vemos allí! 🎉' : 'Queda anotado que no se apunta.'}
              </p>
            )}
            {isFamilias && <p style={{ color: '#57534e', fontSize: 17 }}>Hemos registrado tu respuesta.</p>}
            <p style={{ fontSize: 14, color: '#a8a29e' }}>
              Tu nombre queda guardado en este móvil para que no tengas que escribirlo en los próximos formularios.
            </p>
            <button
              className="btn btn-ghost"
              onClick={() => {
                setSent(false);
                setObservation('');
                setAnswers({});
                setAttends('');
                setAuthorized(false);
                setError('');
                setStep(0);
              }}
            >
              Rellenar otra respuesta
            </button>
          </div>
        </main>
      </>
    );
  }

  if (form.status === 'closed') {
    return (
      <>
        <Header school={school} progress={null} />
        <main style={{ maxWidth: 720, margin: '40px auto', padding: 20 }}>
          {form.headerImage && <img src={form.headerImage} alt="" style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 16 }} />}
          <div className="card" style={{ padding: 28, textAlign: 'center', marginTop: 14 }}>
            <h1>{form.title}</h1>
            <p style={{ color: '#57534e' }}>Este formulario ya está cerrado y no admite más respuestas.</p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header school={school} progress={progress} />
      <main
        ref={mainRef}
        onKeyDown={onKeyDown}
        style={{ maxWidth: 720, margin: '0 auto', padding: '36px 20px 64px', minHeight: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column' }}
      >
        <div key={`${step}-${shake}`} className={shake ? 'tf-step tf-shake' : 'tf-step'} style={{ flex: 1 }}>
          {step > 0 && (
            <p style={{ fontSize: 13, color: '#a8a29e', margin: '0 0 8px', fontWeight: 600 }}>
              {step} de {steps.length - 1}
            </p>
          )}
          {renderStep()}
          {error && (
            <div style={{ background: '#fee2e2', color: '#991b1b', padding: 12, borderRadius: 12, fontSize: 15, marginTop: 18 }}>{error}</div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 32 }}>
          {step > 0 && (
            <button type="button" className="btn btn-ghost" onClick={back} disabled={sending}>
              ← Atrás
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={next}
            disabled={sending}
            style={{ background: accent, color: '#fff', fontSize: 17, padding: '14px 28px' }}
          >
            {sending ? 'Enviando…' : stepKey === 'welcome' ? 'Empezar →' : isLast ? 'Enviar respuesta ✓' : 'Continuar →'}
          </button>
          {stepKey !== 'welcome' && !isLast && (
            <span style={{ fontSize: 13, color: '#a8a29e' }}>o pulsa Enter ↵</span>
          )}
        </div>
        <p style={{ fontSize: 12, color: '#a8a29e', marginTop: 22 }}>
          Solo se guarda lo que rellenes en este formulario. {school?.name || 'Grupo Educativo COAS'}.
        </p>
      </main>
    </>
  );
}

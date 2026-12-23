'use client';
import { useEffect, useMemo, useState } from 'react';
import { CoasForm } from '../lib/types';
import { listOpenForms } from '../lib/store';
import { SCHOOLS, getSchool } from '../lib/schools';
import SchoolLogo from '../components/SchoolLogo';

export default function HomePage() {
  const [forms, setForms] = useState<CoasForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');

  useEffect(() => {
    (async () => {
      try {
        setForms(await listOpenForms());
      } catch (e: any) {
        console.error(e);
        setError('No se pudieron cargar los formularios. Inténtalo de nuevo en un momento.');
      }
      setLoading(false);
    })();
  }, []);

  const visible = useMemo(
    () => (schoolFilter === 'all' ? forms : forms.filter((f) => f.schoolId === schoolFilter)),
    [forms, schoolFilter]
  );

  return (
    <main style={{ maxWidth: 620, margin: '0 auto', padding: '28px 16px 48px' }}>
      <header style={{ textAlign: 'center', marginBottom: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
          {SCHOOLS.map((s) => (
            <SchoolLogo key={s.id} school={s} height={44} maxWidth={170} />
          ))}
        </div>
        <h1 style={{ margin: '16px 0 8px', fontSize: 32, lineHeight: 1.15 }}>Formularios COAS</h1>
        <p style={{ color: '#57534e', fontSize: 17, lineHeight: 1.5, margin: 0 }}>
          Formularios de los colegios del Grupo Educativo COAS para sus familias.
          Elige el de tu colegio: tardas un minuto.
        </p>
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 18 }}>
        <button
          className="btn btn-sm"
          onClick={() => setSchoolFilter('all')}
          style={{
            background: schoolFilter === 'all' ? '#1c1917' : '#fff',
            color: schoolFilter === 'all' ? '#fff' : '#1c1917',
            border: '1px solid #d6d3d1',
          }}
        >
          Todos los colegios
        </button>
        {SCHOOLS.map((s) => (
          <button
            key={s.id}
            className="btn btn-sm"
            onClick={() => setSchoolFilter(s.id)}
            style={{
              background: schoolFilter === s.id ? s.accent : '#fff',
              color: schoolFilter === s.id ? '#fff' : s.accent,
              border: `1px solid ${s.accent}`,
            }}
          >
            {s.name}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ textAlign: 'center', color: '#57534e' }}>Cargando formularios…</p>
      ) : error ? (
        <div className="card" style={{ padding: 22, textAlign: 'center', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>⚠️ {error}</div>
      ) : visible.length === 0 ? (
        <div className="card" style={{ padding: 30, textAlign: 'center' }}>
          <div style={{ fontSize: 40 }}>📋</div>
          <h2 style={{ margin: '10px 0 6px' }}>Ahora mismo no hay formularios abiertos</h2>
          <p style={{ color: '#57534e', margin: 0 }}>
            {schoolFilter === 'all'
              ? 'Cuando tu colegio publique uno aparecerá aquí.'
              : `Cuando ${getSchool(schoolFilter)?.name || 'tu colegio'} publique uno aparecerá aquí.`}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {visible.map((f) => {
            const school = getSchool(f.schoolId);
            return (
              <a
                key={f.id}
                href={`/f/${f.id}`}
                className="plan-btn"
                style={{ textDecoration: 'none', color: 'inherit', borderColor: school?.accent || '#932040' }}
              >
                {f.headerImage && <img src={f.headerImage} alt="" style={{ width: '100%', height: 'auto', maxHeight: 220, objectFit: 'contain', display: 'block' }} />}
                <div style={{ padding: '14px 18px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <SchoolLogo school={school} height={30} maxWidth={150} />
                    {(f.kind || 'hijos') === 'familias' && (
                      <span style={{ color: '#57534e', fontSize: 13 }}>👨‍👩‍👧 Para familias</span>
                    )}
                  </div>
                  <div style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.25, marginTop: 10 }}>{f.title}</div>
                  {(f.planDate || f.planPlace) && (
                    <div style={{ marginTop: 8 }}>
                      <span style={{ background: school?.accentSoft || '#f9e9ee', color: school?.accent || '#932040', borderRadius: 999, padding: '6px 12px', fontSize: 14, fontWeight: 700, display: 'inline-block' }}>
                        📅 {f.planDate}{f.planDate && f.planPlace ? ' · ' : ''}{f.planPlace}
                      </span>
                    </div>
                  )}
                </div>
              </a>
            );
          })}
        </div>
      )}

      <footer style={{ textAlign: 'center', marginTop: 34 }}>
        <p style={{ color: '#a8a29e', fontSize: 13, margin: '0 0 8px' }}>Grupo Educativo COAS</p>
        <a href="/admin" style={{ color: '#a8a29e', fontSize: 13 }}>Acceso administración</a>
      </footer>
    </main>
  );
}

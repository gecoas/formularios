'use client';
import { useEffect, useState } from 'react';
import { School } from '../lib/schools';

/**
 * Logo del colegio. Si el archivo de `public/logos/<id>.png` falta o falla,
 * muestra el nombre del colegio como texto (placeholder claro) para que la
 * cabecera nunca quede vacía.
 */
export default function SchoolLogo({
  school,
  height = 40,
  maxWidth = 220,
}: {
  school: School | null;
  height?: number;
  maxWidth?: number;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [school?.id]);
  if (!school) {
    if (failed) return <span style={{ fontWeight: 800, fontSize: 17, letterSpacing: 0.2 }}>COAS · Formularios</span>;
    return <img src="/logos/coas.png" alt="COAS · Formularios" onError={() => setFailed(true)} style={{ height, width: 'auto', maxWidth, objectFit: 'contain', display: 'block' }} />;
  }
  if (failed) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          height,
          padding: '0 12px',
          border: `2px solid ${school.accent}`,
          borderRadius: 10,
          color: school.accent,
          fontWeight: 800,
          fontSize: 15,
          whiteSpace: 'nowrap',
        }}
        title={`Falta el logo de ${school.name} en public/logos/${school.id}.png`}
      >
        {school.name}
      </span>
    );
  }
  return (
    <img
      src={school.logo}
      alt={school.name}
      onError={() => setFailed(true)}
      style={{ height, width: 'auto', maxWidth, objectFit: 'contain', display: 'block' }}
    />
  );
}

// Colegios del Grupo Educativo COAS — ÚNICO sitio donde se configura la lista.
//
// Para añadir o cambiar un colegio:
//   1. Añade una entrada aquí con un `id` único en minúsculas con guiones.
//   2. Guarda su logo en `public/logos/<id>.png` (fondo blanco o transparente).
//   3. Añade su `id` a la función `isSuper()` de `firestore.rules` y
//      republica las reglas.
//   4. Da de alta a su administrador desde el panel (👥 Administradores,
//      solo administrador general). Ver README.md.
//
// Los logos actuales se descargaron de las webs oficiales de cada colegio
// (diciembre de 2026). Si un colegio pasa un logo mejor, basta sustituir
// el archivo PNG manteniendo el mismo nombre.

export interface School {
  id: string;
  name: string;
  /** Ruta pública del logo, p. ej. /logos/alcaste-las-fuentes.png */
  logo: string;
  /** Color de acento (botones, progreso, selección) en el formulario y el panel */
  accent: string;
  /** Fondo suave derivado del acento, para estados seleccionados */
  accentSoft: string;
}

export const SCHOOLS: School[] = [
  {
    id: 'alcaste-las-fuentes',
    name: 'Alcaste-Las Fuentes',
    logo: '/logos/alcaste-las-fuentes.png',
    accent: '#7a0030',
    accentSoft: '#f7e8ee',
  },
  {
    id: 'ayalde-munabe',
    name: 'Ayalde-Munabe',
    logo: '/logos/ayalde-munabe.png',
    accent: '#a6193c',
    accentSoft: '#fbe9ee',
  },
  {
    id: 'erain-eskibel',
    name: 'Erain-Eskibel',
    logo: '/logos/erain-eskibel.png',
    accent: '#932040',
    accentSoft: '#f9e9ee',
  },
];

const SCHOOL_HOSTS: Record<string, string> = {
  'formularios-alcaste.gecoas.es': 'alcaste-las-fuentes',
  'formularios-ayalde.gecoas.es': 'ayalde-munabe',
  'formularios-erain.gecoas.es': 'erain-eskibel',
};

export function schoolFromHostname(hostname: string): string | null {
  return SCHOOL_HOSTS[hostname.toLowerCase()] || null;
}

export function schoolPublicHostname(schoolId: string): string | null {
  const entry = Object.entries(SCHOOL_HOSTS).find(([, id]) => id === schoolId);
  return entry?.[0] || null;
}

export function getSchool(id: string | undefined | null): School | null {
  if (!id) return null;
  return SCHOOLS.find((s) => s.id === id) || null;
}

export function schoolName(id: string | undefined | null): string {
  return getSchool(id)?.name || id || 'COAS';
}

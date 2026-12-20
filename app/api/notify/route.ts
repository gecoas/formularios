import { NextRequest, NextResponse } from 'next/server';
import admin from 'firebase-admin';
import { getSchool } from '../../../lib/schools';

function getAdmin(): typeof admin {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT || '';
    if (!raw) throw new Error('Falta FIREBASE_SERVICE_ACCOUNT en las variables de entorno.');
    const sa = JSON.parse(raw);
    admin.initializeApp({
      credential: admin.credential.cert(sa),
      projectId: sa.project_id,
    });
  }
  return admin;
}

/**
 * POST /api/notify
 * Body: { formId, childName, childSurname, familyName, attends }
 * El colegio y el título se leen del formulario en Firestore (no se fía del
 * cliente) y el push va SOLO a los administradores de ese colegio y al
 * administrador general (tokens con schoolId = colegio o 'all').
 * La insignia cuenta las respuestas de formularios abiertos de ese colegio
 * (para el general, de todos).
 */
export async function POST(req: NextRequest) {
  try {
    const { formId, childName, childSurname, familyName, attends } = await req.json();
    const who = (familyName || '').trim() || `${childName || ''} ${childSurname || ''}`.trim();
    if (!formId || !who) {
      return NextResponse.json({ ok: false, error: 'Faltan datos' }, { status: 400 });
    }
    const a = getAdmin();
    const db = a.firestore();

    const formSnap = await db.collection('coas_forms').doc(String(formId)).get();
    if (!formSnap.exists) {
      return NextResponse.json({ ok: false, error: 'Formulario no encontrado' }, { status: 404 });
    }
    const form = formSnap.data() || {};
    const schoolId = String(form.schoolId || '');
    const school = getSchool(schoolId);

    const tokensSnap = await db.collection('coas_admin_tokens').get();
    const recipients = tokensSnap.docs
      .map((d) => ({ token: d.id, ...(d.data() as any) }))
      .filter((t) => t.schoolId === schoolId || t.schoolId === 'all' || t.role === 'superadmin');
    if (!recipients.length) {
      return NextResponse.json({ ok: true, sent: 0, note: 'Sin dispositivos suscritos de ese colegio' });
    }

    // Insignia por destinatario: respuestas de formularios abiertos de su
    // ámbito (su colegio; el general, todos los colegios).
    async function badgeFor(scope: string): Promise<string> {
      try {
        let q: FirebaseFirestore.Query = db.collection('coas_forms').where('status', '==', 'open');
        if (scope !== 'all') q = q.where('schoolId', '==', scope);
        const openFormsSnap = await q.get();
        let total = 0;
        for (const f of openFormsSnap.docs) {
          const countSnap = await db.collection('coas_responses').where('formId', '==', f.id).count().get();
          total += countSnap.data().count || 0;
        }
        return String(total);
      } catch {
        return '';
      }
    }

    const attendsTxt = attends === 'si' ? ' · Se apunta ✅' : attends === 'no' ? ' · No se apunta' : '';
    const title = `📋 ${form.title || 'Nuevo formulario'}${school ? ` · ${school.name}` : ''}`;
    const body = `${who} ha rellenado el formulario${attendsTxt}`;

    let sent = 0;
    let failed = 0;
    const dead: string[] = [];
    // Se envía por ámbito para que cada insignia cuente solo lo suyo.
    for (const scope of ['all', schoolId]) {
      const group = recipients.filter((t) => (scope === 'all' ? t.schoolId === 'all' || t.role === 'superadmin' : t.schoolId === schoolId && t.role !== 'superadmin'));
      if (!group.length) continue;
      const badge = await badgeFor(scope);
      const tokens = group.map((t) => t.token);
      const message: admin.messaging.MulticastMessage = {
        tokens,
        data: { title, body, badge, url: `/admin/${formId}` },
        android: { priority: 'high' },
      };
      const res = await a.messaging().sendEachForMulticast(message);
      sent += res.successCount;
      failed += res.failureCount;
      res.responses.forEach((r, i) => {
        if (!r.success) {
          const code = (r.error as any)?.code || '';
          if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) {
            dead.push(tokens[i]);
          }
        }
      });
    }
    for (const t of dead) {
      try { await db.collection('coas_admin_tokens').doc(t).delete(); } catch {}
    }

    return NextResponse.json({ ok: true, sent, failed });
  } catch (e: any) {
    console.error('notify error', e);
    return NextResponse.json({ ok: false, error: e?.message || 'Error' }, { status: 500 });
  }
}

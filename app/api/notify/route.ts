import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({ ok: false, error: 'Las notificaciones push no están disponibles con PostgreSQL.' }, { status: 501 });
}

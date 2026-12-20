import { AdminProfile } from './types';

// Firebase Cloud Messaging belonged to the previous Firebase backend. Push
// delivery is intentionally disabled until a server-side provider is chosen.
export function pushSupported(): boolean { return false; }
export function pushPermission(): NotificationPermission | 'unsupported' { return 'unsupported'; }
export async function enableAdminPush(_profile: AdminProfile): Promise<string> {
  throw new Error('Las notificaciones push aún no están disponibles con PostgreSQL.');
}
export function listenForegroundPush(_onNotify: (title: string, body: string) => void): () => void { return () => {}; }
export function clearAppBadge() {
  try { if ('clearAppBadge' in navigator) (navigator as any).clearAppBadge().catch(() => {}); } catch {}
}

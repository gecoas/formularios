// Compatibility helpers kept for callers outside the migrated data layer.
export function isFirebaseConfigured(): boolean { return false; }
export function isLocalDemo(): boolean { return false; }
export function getDb(): null { return null; }
export function getAuthInstance(): null { return null; }
export function superadminEmails(): string[] {
  return (process.env.NEXT_PUBLIC_SUPERADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}
export function isEnvSuperadmin(email: string | null | undefined): boolean {
  return !!email && superadminEmails().includes(email.trim().toLowerCase());
}

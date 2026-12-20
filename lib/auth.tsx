'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { AdminProfile } from './types';

export type AuthStatus = 'loading' | 'signed-out' | 'no-access' | 'shared' | 'admin' | 'superadmin' | 'unconfigured';
export interface AuthUser { email: string }

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  profile: AdminProfile | null;
  needsAdminDoc: boolean;
  localDemo: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  status: 'loading', user: null, profile: null, needsAdminDoc: false, localDemo: false,
  signIn: async () => {}, signUp: async () => {}, resetPassword: async () => {}, signOut: async () => {},
});

async function request(action: string, values: Record<string, unknown> = {}) {
  const res = await fetch('/api/data', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ action, ...values }),
  });
  const data = await res.json();
  if (!res.ok) {
    const error = new Error(data.error || 'Error de autenticación') as Error & { code?: string };
    error.code = data.error;
    throw error;
  }
  return data;
}

export function useAuth(): AuthState { return useContext(AuthContext); }

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<AdminProfile | null>(null);

  async function refresh() {
    try {
      const data = await request('me');
      setStatus(data.status);
      setUser(data.user);
      setProfile(data.profile);
    } catch {
      setStatus('unconfigured');
      setUser(null);
      setProfile(null);
    }
  }

  useEffect(() => { refresh(); }, []);

  async function signIn(email: string, password: string) {
    await request('signin', { email: email.trim().toLowerCase(), password });
    await refresh();
  }

  async function signUp(email: string, password: string) {
    await request('signup', { email: email.trim().toLowerCase(), password });
    await refresh();
  }

  async function resetPassword(email: string) {
    await request('reset', { email: email.trim().toLowerCase() });
  }

  async function signOut() {
    await request('signout');
    setStatus('signed-out');
    setUser(null);
    setProfile(null);
  }

  return <AuthContext.Provider value={{ status, user, profile, needsAdminDoc: false, localDemo: false, signIn, signUp, resetPassword, signOut }}>{children}</AuthContext.Provider>;
}

export function authErrorMessage(e: any): string {
  const code = String(e?.code || '');
  if (code.includes('invalid-credential')) return 'Correo o contraseña incorrectos. Si aún no tienes contraseña, crea tu cuenta.';
  if (code.includes('email-already-in-use')) return 'Ese correo ya tiene cuenta. Entra con tu contraseña.';
  if (code.includes('weak-password')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (code.includes('invalid-email')) return 'Ese correo no parece válido.';
  if (code.includes('501')) return 'El restablecimiento por correo aún no está configurado en este servidor.';
  return 'No se pudo completar la operación. Inténtalo de nuevo.';
}

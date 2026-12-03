import { useCallback, useEffect, useState } from 'react';
import { SUPABASE_PUBLISHABLE_KEY } from './supabaseConfig';

const AUTH_URL = 'https://wljkszykftuxujctxbmr.supabase.co/auth/v1';
const SESSION_KEY = 'tournifoule-auth-session-v1';
const ADMIN_EMAIL = 'ethan.ventre2411@gmail.com';

export type AccountSession = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: { id: string; email?: string; email_confirmed_at?: string | null };
};
export type Account = ReturnType<typeof useAccount>;

function readSession(): AccountSession | null {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return value?.access_token && value?.refresh_token && value?.user?.id ? value : null;
  } catch { return null; }
}

async function authRequest(path: string, body: unknown) {
  const response = await fetch(`${AUTH_URL}/${path}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.msg || data.message || data.error_description || data.error || 'Connexion impossible.');
  return data;
}

export function useAccount() {
  const [session, setSession] = useState<AccountSession | null>(readSession);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const store = useCallback((next: AccountSession | null) => {
    setSession(next);
    try {
      if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      else localStorage.removeItem(SESSION_KEY);
    } catch { /* session remains available for this tab */ }
  }, []);

  const signOut = useCallback(() => { store(null); setMessage(''); }, [store]);

  const signIn = useCallback(async (email: string, password: string) => {
    setBusy(true); setMessage('');
    try {
      const data = await authRequest('token?grant_type=password', { email: email.trim().toLowerCase(), password });
      if (!data.access_token || !data.refresh_token || !data.user) throw new Error('Vérifie ta boîte mail pour confirmer ton compte, puis connecte-toi.');
      store({ ...data, expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600) });
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Connexion impossible.');
      return false;
    } finally { setBusy(false); }
  }, [store]);

  const signUp = useCallback(async (email: string, password: string) => {
    setBusy(true); setMessage('');
    try {
      const data = await authRequest('signup?redirect_to=https%3A%2F%2Fredhabile.github.io%2FTourne-foule%2F', { email: email.trim().toLowerCase(), password });
      if (data.access_token && data.refresh_token && data.user) {
        store({ ...data, expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600) });
        setMessage('Compte créé et connecté.');
      } else {
        setMessage('Compte créé : confirme ton adresse avec le lien reçu par e-mail, puis connecte-toi.');
      }
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Création du compte impossible.');
      return false;
    } finally { setBusy(false); }
  }, [store]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    const refresh = async () => {
      if (!session.expires_at || session.expires_at > Math.floor(Date.now() / 1000) + 60) return;
      try {
        const data = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
        if (active && data.access_token && data.refresh_token && data.user) {
          store({ ...data, expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600) });
        }
      } catch { if (active) signOut(); }
    };
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session?.access_token, session?.refresh_token, session?.expires_at, store, signOut]);

  const isAdmin = session?.user?.email?.toLowerCase() === ADMIN_EMAIL;
  return { session, busy, message, signIn, signUp, signOut, isAdmin, setMessage };
}

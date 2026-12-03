import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LEADERBOARD_API, MAX_RANKED_SCORE, isLeaderboardMode, isNickname, isProfileToken, normalizeNickname,
} from '../shared/leaderboard.mjs';
import { SUPABASE_FUNCTION_URL, SUPABASE_PUBLISHABLE_KEY } from './supabaseConfig';
import type { Game } from './game/engine';
import type { RunMode } from './game/runModes';

const PROFILE_KEY = 'tournifoule-leaderboard-profile-v1';
const CONTROL_KEY = 'tournifoule-control-version-v1';
const CONTROL_URL = 'https://wljkszykftuxujctxbmr.supabase.co/rest/v1/tournifoule_control?id=eq.1&select=reset_version';

type Score = { score: number; mode: RunMode };
type Profile = Score & { name: string; token: string; remove: boolean };
export type RankedPlayer = Score & { name: string; id: string; rank: number };
export type RankingBoard = { entries: RankedPlayer[]; own: RankedPlayer | null; total: number };
type SyncStatus = 'idle' | 'sending' | 'sent' | 'failed';

const useLocalLeaderboard = import.meta.env.DEV;

function requestHeaders(token: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!useLocalLeaderboard) headers.apikey = SUPABASE_PUBLISHABLE_KEY;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

function readProfile(): Profile {
  try {
    const data = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}');
    const name = normalizeNickname(data?.name);
    return {
      name: isNickname(name) ? name : '',
      token: isProfileToken(data?.token) ? data.token : '',
      score: Number.isSafeInteger(data?.score) ? Math.max(0, Math.min(MAX_RANKED_SCORE, data.score)) : 0,
      mode: isLeaderboardMode(data?.mode) ? data.mode : 'classic',
      remove: data?.remove === true,
    };
  } catch {
    return { name: '', token: '', score: 0, mode: 'classic', remove: false };
  }
}

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function readLeaderboard(token: string): Promise<RankingBoard> {
  const endpoint = useLocalLeaderboard ? LEADERBOARD_API : SUPABASE_FUNCTION_URL;
  const response = await fetch(endpoint, {
    cache: 'no-store', signal: AbortSignal.timeout(8000),
    headers: useLocalLeaderboard ? requestHeaders(token) : { apikey: SUPABASE_PUBLISHABLE_KEY, ...(token ? { 'x-device-token': token } : {}) },
  });
  if (!response.ok) throw new Error('Leaderboard unavailable');
  const data: RankingBoard = await response.json();
  if (!Array.isArray(data.entries) || !Number.isSafeInteger(data.total)) throw new Error('Invalid leaderboard');
  return data;
}

export function useLeaderboard(game: Game, accessToken: string | null) {
  const [profile, setProfile] = useState(readProfile);
  const [profilePersistent, setProfilePersistent] = useState(true);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [revision, setRevision] = useState(0);
  const current = useRef(profile);
  const best = useRef<Score>(profile);
  const inFlight = useRef(false);
  const sent = useRef('');

  const store = useCallback((next: Profile) => {
    current.current = next;
    setProfile(next);
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      setProfilePersistent(true);
    } catch {
      setProfilePersistent(false);
    }
  }, []);

  const observe = useCallback(() => {
    if (game.rankedScore > best.current.score) best.current = { score: game.rankedScore, mode: game.mode.id };
  }, [game]);

  const checkpoint = useCallback(() => {
    observe();
    const p = current.current;
    if (best.current.score <= p.score) return p;
    const next = { ...p, score: best.current.score, mode: best.current.mode };
    store(next);
    return next;
  }, [observe, store]);

  const sync = useCallback(async () => {
    const p = checkpoint();
    if (!accessToken || !p.token || (p.name ? p.score < 1 : !p.remove) || inFlight.current) return;
    const signature = JSON.stringify([p.token, p.name, p.score, p.mode, p.remove]);
    if (signature === sent.current) return;
    inFlight.current = true;
    setStatus('sending');
    try {
      const endpoint = useLocalLeaderboard ? `${LEADERBOARD_API}/me` : SUPABASE_FUNCTION_URL;
      const method = useLocalLeaderboard ? (p.name ? 'PUT' : 'DELETE') : 'POST';
      const body = useLocalLeaderboard
        ? (p.name ? JSON.stringify({ name: p.name, mode: p.mode, score: p.score }) : undefined)
        : JSON.stringify(p.name
          ? { action: 'submit', name: p.name, mode: p.mode, score: p.score }
          : { action: 'delete' });
      const response = await fetch(endpoint, {
        method,
        headers: useLocalLeaderboard ? requestHeaders(p.token, true) : { ...requestHeaders('', true), Authorization: `Bearer ${accessToken}`, 'x-device-token': p.token },
        body,
        signal: AbortSignal.timeout(8000),
        keepalive: true,
      });
      if (!response.ok) throw new Error('Could not send score');
      const result: { own: RankedPlayer | null } = await response.json();
      if (!('own' in result)) throw new Error('Invalid acknowledgement');
      sent.current = signature;
      const latest = current.current;
      if (latest.token === p.token && latest.name === p.name) {
        if (!p.name && latest.remove) store({ ...latest, remove: false });
        else if (result.own && result.own.score > latest.score) {
          const record = { score: result.own.score, mode: result.own.mode };
          if (record.score > best.current.score) best.current = record;
          store({ ...latest, ...record });
        }
      }
      setStatus('sent');
      setRevision((value) => value + 1);
    } catch {
      setStatus('failed');
    } finally {
      inFlight.current = false;
    }
  }, [checkpoint, store, accessToken]);

  const saveName = useCallback((value: string, syncImmediately = true) => {
    const name = normalizeNickname(value);
    if (name && !isNickname(name)) return 'Entre un pseudo de 2 à 20 caractères (lettres ou chiffres, avec espaces, tirets ou points).';
    const p = checkpoint();
    if (p.name === name) {
      if (syncImmediately && name && accessToken) void sync();
      return null;
    }
    const token = p.token || readProfile().token || (name ? newToken() : '');
    store({ ...p, token, name, remove: !name && !!p.token });
    setStatus('idle');
    if (syncImmediately && accessToken) void sync();
    return null;
  }, [checkpoint, store, sync, accessToken]);

  useEffect(() => {
    let alive = true;
    const checkControl = async () => {
      try {
        const response = await fetch(CONTROL_URL, { cache: 'no-store', headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
        if (!response.ok) return;
        const rows: { reset_version: number }[] = await response.json();
        const version = Number(rows[0]?.reset_version);
        if (!Number.isSafeInteger(version)) return;
        const previous = Number(localStorage.getItem(CONTROL_KEY));
        if ((Number.isSafeInteger(previous) && previous > 0 && version !== previous) || (!Number.isSafeInteger(previous) && version > 1 && game.state.started)) {
          game.returnToMenu();
          best.current = { score: 0, mode: 'classic' };
          sent.current = '';
          const latest = current.current;
          const reset = { ...latest, score: 0, mode: 'classic' as RunMode };
          current.current = reset;
          setProfile(reset);
          try { localStorage.setItem(PROFILE_KEY, JSON.stringify(reset)); } catch { setProfilePersistent(false); }
        }
        if (alive) localStorage.setItem(CONTROL_KEY, String(version));
      } catch { /* a temporary network issue must not interrupt a game */ }
    };
    void checkControl();
    const timer = window.setInterval(checkControl, 3000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [game]);

  useEffect(() => {
    const refresh = () => { void sync(); };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== PROFILE_KEY) return;
      const incoming = readProfile();
      if (incoming.score > best.current.score) best.current = incoming;
      current.current = incoming;
      setProfile(incoming);
    };
    const watchGame = game.subscribe(() => {
      observe();
      if (accessToken && current.current.name && current.current.score === 0 && best.current.score > 0) refresh();
    });
    const onHide = () => { checkpoint(); };
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('online', refresh);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('storage', onStorage);
    refresh();
    return () => {
      watchGame();
      window.clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('storage', onStorage);
    };
  }, [game, observe, checkpoint, sync, accessToken]);

  const adminReset = useCallback(async () => {
    if (!accessToken) throw new Error('Connecte-toi pour effectuer cette action.');
    const response = await fetch(SUPABASE_FUNCTION_URL, {
      method: 'POST',
      headers: { ...requestHeaders('', true), Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ action: 'admin_reset' }),
      signal: AbortSignal.timeout(12000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error === 'admin_only' ? 'Action réservée au compte administrateur.' : 'Réinitialisation impossible.');
    best.current = { score: 0, mode: 'classic' };
    sent.current = '';
    const latest = current.current;
    const reset = { ...latest, score: 0, mode: 'classic' as RunMode };
    current.current = reset;
    setProfile(reset);
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(reset)); } catch { setProfilePersistent(false); }
    return true;
  }, [accessToken]);

  return { profile, profilePersistent, saveName, status, sync, revision, adminReset };
}

export type Leaderboard = ReturnType<typeof useLeaderboard>;

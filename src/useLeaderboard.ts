import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_RANKED_SCORE, isNickname, normalizeNickname } from '../shared/leaderboard.mjs';
import { SUPABASE_FUNCTION_URL, SUPABASE_PUBLISHABLE_KEY } from './supabaseConfig';
import type { Game } from './game/engine';
import type { RunMode } from './game/runModes';

const PROFILE_KEY = 'tournifoule-leaderboard-profile-v2';
const CONTROL_KEY = 'tournifoule-control-version-v1';
const CONTROL_URL = 'https://wljkszykftuxujctxbmr.supabase.co/rest/v1/tournifoule_control?id=eq.1&select=reset_version';
export type RankedPlayer = { name: string; id: string; mode: RunMode; rank: number; score: string };
export type TimedPlayer = { name: string; id: string; mode: RunMode; rank: number; timeMs: number };
export type BoardSection<T> = { entries: T[]; own: T | null; total: number };
export type RankingBoard = {
  scores: Record<RunMode, BoardSection<RankedPlayer>>;
  times: Record<RunMode, BoardSection<TimedPlayer>>;
};
type Profile = { name: string; token: string; score: number; mode: RunMode; remove: boolean };
type LocalRecord = { score: number; timeMs: number | null; finished: boolean };
type SyncStatus = 'idle' | 'sending' | 'sent' | 'failed';
const MODES: RunMode[] = ['express', 'classic', 'marathon'];

function requestHeaders(accessToken: string, json = false): Record<string, string> {
  const headers: Record<string, string> = { apikey: SUPABASE_PUBLISHABLE_KEY };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}
function readProfile(): Profile {
  try {
    const data = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? localStorage.getItem('tournifoule-leaderboard-profile-v1') ?? '{}');
    const name = normalizeNickname(data?.name);
    return { name: isNickname(name) ? name : '', token: '', score: Number.isFinite(data?.score) && Number.isInteger(data.score) ? Math.max(0, Math.min(MAX_RANKED_SCORE, data.score)) : 0, mode: MODES.includes(data?.mode) ? data.mode : 'classic', remove: false };
  } catch { return { name: '', token: '', score: 0, mode: 'classic', remove: false }; }
}
const emptyRecord = (): Record<RunMode, LocalRecord> => ({
  express: { score: 0, timeMs: null, finished: false }, classic: { score: 0, timeMs: null, finished: false }, marathon: { score: 0, timeMs: null, finished: false },
});
export async function readLeaderboard(accessToken: string | null): Promise<RankingBoard> {
  const response = await fetch(SUPABASE_FUNCTION_URL, { cache: 'no-store', signal: AbortSignal.timeout(9000), headers: requestHeaders(accessToken ?? '') });
  if (!response.ok) throw new Error('Leaderboard unavailable');
  const data = await response.json() as RankingBoard;
  for (const mode of MODES) {
    if (!Array.isArray(data?.scores?.[mode]?.entries) || !Array.isArray(data?.times?.[mode]?.entries)) throw new Error('Invalid leaderboard');
  }
  return data;
}

export function useLeaderboard(game: Game, accessToken: string | null) {
  const [profile, setProfile] = useState(readProfile);
  const [profilePersistent, setProfilePersistent] = useState(true);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [revision, setRevision] = useState(0);
  const [liveTime, setLiveTime] = useState<{ mode: RunMode; timeMs: number } | null>(null);
  const liveSecond = useRef(-1);
  const current = useRef(profile);
  const records = useRef(emptyRecord());
  const sent = useRef(new Set<string>());
  const inFlight = useRef(false);

  const store = useCallback((next: Profile) => {
    current.current = next;
    setProfile(next);
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(next)); setProfilePersistent(true); }
    catch { setProfilePersistent(false); }
  }, []);

  const observe = useCallback(() => {
    if (game.state.rankingExcluded) {
      setLiveTime(null);
      liveSecond.current = -1;
      return;
    }
    const mode = game.mode.id;
    const score = game.rankedScore;
    const record = records.current[mode];
    const validScore = Number.isFinite(score) && Number.isInteger(score) && score > 0;
    const isNewBest = validScore && score > record.score;
    const isRepairingMissingTime = validScore && score === record.score && record.timeMs === null;
    if (isNewBest || isRepairingMissingTime || (validScore && score === record.score && !record.finished)) {
      if (isNewBest) record.score = score;
      // Show the elapsed time live, but submit it only after this exact run ends.
      if (game.state.started && game.state.stats.playTime > 0) {
        record.timeMs = Math.max(1000, Math.round(game.state.stats.playTime * 1000));
        record.finished = game.state.ended;
        const second = Math.floor(record.timeMs / 1000);
        if (!game.state.ended && second !== liveSecond.current) {
          liveSecond.current = second;
          setLiveTime({ mode, timeMs: record.timeMs });
        }
        if (game.state.ended) {
          setLiveTime(null);
          liveSecond.current = -1;
        }
      }
    } else if (!game.state.started || game.state.ended) {
      setLiveTime(null);
      liveSecond.current = -1;
    }
  }, [game]);

  const sync = useCallback(async () => {
    observe();
    const p = current.current;
    if (!accessToken || !p.name || inFlight.current) return;
    const pending = MODES.map((mode) => {
      const record = records.current[mode];
      if (record.score < 1 || !record.finished || record.timeMs === null) return null;
      const signature = JSON.stringify([mode, p.name, record.score, record.timeMs]);
      return sent.current.has(signature) ? null : { mode, record, signature };
    }).filter((item): item is { mode: RunMode; record: LocalRecord; signature: string } => item !== null);
    if (!pending.length) return;
    inFlight.current = true;
    setStatus('sending');
    try {
      for (const item of pending) {
        const response = await fetch(SUPABASE_FUNCTION_URL, {
          method: 'POST', headers: requestHeaders(accessToken, true),
          body: JSON.stringify({ action: 'submit', name: p.name, mode: item.mode, score: BigInt(item.record.score).toString(), finished: true, timeMs: item.record.timeMs }),
          signal: AbortSignal.timeout(9000), keepalive: true,
        });
        if (!response.ok) throw new Error('Could not send score');
        sent.current.add(item.signature);
      }
      setStatus('sent');
      setRevision((value) => value + 1);
    } catch { setStatus('failed'); }
    finally { inFlight.current = false; }
  }, [accessToken, observe]);

  const saveName = useCallback((value: string, syncImmediately = true) => {
    const name = normalizeNickname(value);
    if (name && !isNickname(name)) return 'Entre un pseudo de 2 à 20 caractères (lettres ou chiffres, avec espaces, tirets ou points).';
    const p = current.current;
    store({ ...p, name, remove: false });
    sent.current.clear();
    setStatus('idle');
    if (!name) {
      records.current = emptyRecord();
      if (accessToken) void fetch(SUPABASE_FUNCTION_URL, { method: 'POST', headers: requestHeaders(accessToken, true), body: JSON.stringify({ action: 'delete' }) }).then((response) => {
        if (!response.ok) throw new Error('delete_failed');
      }).catch(() => setStatus('failed'));
    } else if (syncImmediately && accessToken) window.setTimeout(() => { void sync(); }, 0);
    return null;
  }, [store, sync, accessToken]);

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
          game.returnToMenu(false);
          records.current = emptyRecord();
          sent.current.clear();
          store({ ...current.current, score: 0, mode: 'classic' });
        }
        if (alive) localStorage.setItem(CONTROL_KEY, String(version));
      } catch { /* Network hiccups must not interrupt a run. */ }
    };
    void checkControl();
    const timer = window.setInterval(checkControl, 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [game, store]);

  useEffect(() => {
    const refresh = () => { void sync(); };
    const watchGame = game.subscribe(() => {
      observe();
      if (game.state.ended) refresh();
    });
    const onHide = () => { observe(); refresh(); };
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('online', refresh);
    window.addEventListener('pagehide', onHide);
    refresh();
    return () => {
      watchGame(); window.clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('pagehide', onHide);
    };
  }, [game, observe, sync, accessToken]);

  const adminReset = useCallback(async () => {
    if (!accessToken) throw new Error('Connecte-toi pour effectuer cette action.');
    const response = await fetch(SUPABASE_FUNCTION_URL, { method: 'POST', headers: requestHeaders(accessToken, true), body: JSON.stringify({ action: 'admin_reset' }), signal: AbortSignal.timeout(12000) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error === 'admin_only' ? 'Action réservée au compte administrateur.' : 'Réinitialisation impossible.');
    records.current = emptyRecord();
    sent.current.clear();
    store({ ...current.current, score: 0, mode: 'classic' });
    setRevision((value) => value + 1);
    return true;
  }, [accessToken, store]);

  return { profile, profilePersistent, saveName, status, sync, revision, adminReset, liveTime };
}
export type Leaderboard = ReturnType<typeof useLeaderboard>;

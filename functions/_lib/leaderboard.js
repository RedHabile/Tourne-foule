import {
  LEADERBOARD_API, MAX_RANKED_SCORE, isLeaderboardMode, isNickname, isProfileToken, normalizeNickname,
} from '../../shared/leaderboard.mjs';

const LIMIT = 50;
const BODY_LIMIT = 2048;

export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

export function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function deviceKey(request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!isProfileToken(token)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function rateLimit(db, request, key) {
  const minute = Math.floor(Date.now() / 60_000);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const addressDigest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  const addressKey = [...new Uint8Array(addressDigest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  for (const [label, maximum] of [[`ip:${addressKey}`, 240], [`device:${key}`, 36]]) {
    const bucket = `${label}:${minute}`;
    await db.prepare(
      'INSERT INTO leaderboard_rate_limits (bucket, hits, minute_bucket) VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1'
    ).bind(bucket, minute).run();
    const row = await db.prepare('SELECT hits FROM leaderboard_rate_limits WHERE bucket = ?').bind(bucket).first();
    if (row && row.hits > maximum) throw new ApiError(429, 'slow_down');
  }
  await db.prepare('DELETE FROM leaderboard_rate_limits WHERE minute_bucket < ?').bind(minute - 2).run();
}

export async function parseBody(request) {
  if (!request.headers.get('Content-Type')?.split(';')[0].includes('application/json')) {
    throw new ApiError(415, 'expected_json');
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > BODY_LIMIT) throw new ApiError(413, 'body_too_large');
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'invalid_json');
  }
}

export async function readBoard(db, key) {
  const { results } = await db.prepare(
    'SELECT id, name, score, mode, achieved, device_key FROM leaderboard_players ORDER BY score DESC, achieved ASC, id ASC LIMIT ?'
  ).bind(LIMIT).all();
  const totalRow = await db.prepare('SELECT COUNT(*) AS total FROM leaderboard_players').first();
  const ownRow = key ? await db.prepare(
    'SELECT id, name, score, mode, achieved FROM leaderboard_players WHERE device_key = ?'
  ).bind(key).first() : null;
  const ownRank = ownRow ? await db.prepare(
    'SELECT COUNT(*) + 1 AS rank FROM leaderboard_players WHERE score > ? OR (score = ? AND achieved < ?) OR (score = ? AND achieved = ? AND id < ?)'
  ).bind(ownRow.score, ownRow.score, ownRow.achieved, ownRow.score, ownRow.achieved, ownRow.id).first() : null;
  const format = (row, rank) => ({ id: row.id, name: row.name, score: row.score, mode: row.mode, rank });
  return {
    entries: results.map((row, index) => format(row, index + 1)),
    total: totalRow?.total ?? 0,
    own: ownRow ? format(ownRow, ownRank.rank) : null,
  };
}

export async function handleError(error) {
  if (error instanceof ApiError) return json(error.status, { error: error.message });
  console.error('Cloudflare leaderboard request failed:', error?.name || 'Error');
  return json(500, { error: 'unavailable' });
}

export { LEADERBOARD_API, MAX_RANKED_SCORE, isLeaderboardMode, isNickname, isProfileToken, normalizeNickname };

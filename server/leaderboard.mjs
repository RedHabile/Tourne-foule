import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  LEADERBOARD_API, isLeaderboardMode, isNickname, isProfileToken, normalizeNickname,
} from '../shared/leaderboard.mjs';

const BODY_LIMIT = 2048;

class RequestError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

async function parseBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new RequestError(415, 'expected_json');
  if (Number(req.headers['content-length']) > BODY_LIMIT) throw new RequestError(413, 'body_too_large');
  let length = 0;
  const parts = [];
  for await (const part of req) {
    length += part.length;
    if (length > BODY_LIMIT) throw new RequestError(413, 'body_too_large');
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw new RequestError(400, 'invalid_json');
  }
}

function deviceKey(req) {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  return isProfileToken(token) ? createHash('sha256').update(token).digest('hex') : null;
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(value));
}

function publicEntry({ id, name, score, mode }, rank) {
  return { id, name, score, mode, rank };
}

export async function createLeaderboard(file) {
  let records = new Map();
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    records = new Map(data.records);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  let ranked = null;
  let writes = Promise.resolve();

  // Publish a new snapshot only once its atomic disk write has completed.
  function mutate(edit) {
    const write = writes.then(async () => {
      const next = new Map(records);
      if (!edit(next)) return;
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      const tmp = `${file}.tmp`;
      try {
        await writeFile(tmp, JSON.stringify({ records: [...next] }), { mode: 0o600 });
        await rename(tmp, file);
      } finally {
        await rm(tmp, { force: true }).catch(() => {});
      }
      records = next;
      ranked = null;
    });
    writes = write.catch(() => {});
    return write;
  }

  function board(key) {
    ranked ??= [...records.entries()].sort(([, a], [, b]) => {
      const left = BigInt(a.score);
      const right = BigInt(b.score);
      return left === right ? a.achieved - b.achieved || a.id.localeCompare(b.id) : left > right ? -1 : 1;
    });
    const index = key ? ranked.findIndex(([device]) => device === key) : -1;
    return {
      entries: ranked.map(([, record], i) => publicEntry(record, i + 1)),
      total: ranked.length,
      own: index === -1 ? null : publicEntry(ranked[index][1], index + 1),
    };
  }

  const limits = new Map();
  let nextSweep = 0;
  function limitWrite(address, key) {
    const now = Date.now();
    if (now > nextSweep) {
      for (const [label, count] of limits) if (count.until <= now) limits.delete(label);
      nextSweep = now + 60_000;
    }
    for (const [label, max] of [[`address:${address}`, 240], [`device:${key}`, 36]]) {
      const bucket = limits.get(label);
      const count = bucket && bucket.until > now ? bucket : { total: 0, until: now + 60_000 };
      if (count.total >= max) throw new RequestError(429, 'slow_down');
      count.total++;
      limits.set(label, count);
    }
  }

  return async (req, res, pathname) => {
    try {
      const key = deviceKey(req);
      if (req.method === 'GET' && pathname === LEADERBOARD_API) return json(res, 200, board(key));
      if (pathname !== `${LEADERBOARD_API}/me`) return json(res, 404, { error: 'not_found' });
      if (req.method !== 'PUT' && req.method !== 'DELETE') return json(res, 405, { error: 'method_not_allowed' });
      if (!key) return json(res, 401, { error: 'device_key_required' });
      limitWrite(req.socket.remoteAddress ?? '', key);
      if (req.method === 'DELETE') {
        await mutate(next => next.delete(key));
        return json(res, 200, { own: null });
      }

      const body = await parseBody(req);
      const name = normalizeNickname(body?.name);
      const score = body?.score;
      const mode = body?.mode;
      if (!isNickname(name) || typeof score !== 'string' || !/^\\d{1,309}$/.test(score) || BigInt(score) < 1n || !isLeaderboardMode(mode)) {
        return json(res, 400, { error: 'invalid_player_or_score' });
      }

      await mutate(next => {
        const previous = next.get(key);
        if (previous && BigInt(previous.score) >= BigInt(score) && previous.name === name) return false;
        next.set(key, previous && BigInt(previous.score) >= BigInt(score)
          ? { ...previous, name }
          : { id: previous?.id ?? randomUUID(), name, score, mode, achieved: Date.now() });
        return true;
      });
      return json(res, 200, { own: board(key).own });
    } catch (error) {
      if (error instanceof RequestError) return json(res, error.status, { error: error.message });
      console.error('Leaderboard request failed:', error.code ?? error.name);
      return json(res, 500, { error: 'unavailable' });
    }
  };
}
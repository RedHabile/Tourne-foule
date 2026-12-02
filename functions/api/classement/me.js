import {
  ApiError, deviceKey, handleError, json, parseBody, rateLimit, readBoard,
  MAX_RANKED_SCORE, isLeaderboardMode, isNickname, normalizeNickname,
} from '../../_lib/leaderboard.js';

export async function onRequestPut({ request, env }) {
  try {
    if (!env.DB) return json(503, { error: 'database_not_configured' });
    const key = await deviceKey(request);
    if (!key) throw new ApiError(401, 'device_key_required');
    await rateLimit(env.DB, request, key);
    const body = await parseBody(request);
    const name = normalizeNickname(body?.name);
    const score = body?.score;
    const mode = body?.mode;
    if (!isNickname(name) || !Number.isSafeInteger(score) || score < 1 || score > MAX_RANKED_SCORE || !isLeaderboardMode(mode)) {
      throw new ApiError(400, 'invalid_player_or_score');
    }

    const previous = await env.DB.prepare(
      'SELECT id, name, score, mode, achieved FROM leaderboard_players WHERE device_key = ?'
    ).bind(key).first();
    if (!previous || score > previous.score || name !== previous.name) {
      const id = previous?.id || crypto.randomUUID();
      const nextScore = previous && previous.score >= score ? previous.score : score;
      const nextMode = previous && previous.score >= score ? previous.mode : mode;
      const achieved = previous && previous.score >= score ? previous.achieved : Date.now();
      await env.DB.prepare(
        'INSERT INTO leaderboard_players (device_key, id, name, score, mode, achieved) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(device_key) DO UPDATE SET id = excluded.id, name = excluded.name, score = excluded.score, mode = excluded.mode, achieved = excluded.achieved'
      ).bind(key, id, name, nextScore, nextMode, achieved).run();
    }
    return json(200, { own: (await readBoard(env.DB, key)).own });
  } catch (error) {
    return handleError(error);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    if (!env.DB) return json(503, { error: 'database_not_configured' });
    const key = await deviceKey(request);
    if (!key) throw new ApiError(401, 'device_key_required');
    await rateLimit(env.DB, request, key);
    await env.DB.prepare('DELETE FROM leaderboard_players WHERE device_key = ?').bind(key).run();
    return json(200, { own: null });
  } catch (error) {
    return handleError(error);
  }
}

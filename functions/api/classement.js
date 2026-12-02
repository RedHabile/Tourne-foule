import { deviceKey, handleError, json, readBoard } from '../_lib/leaderboard.js';

export async function onRequestGet({ request, env }) {
  try {
    if (!env.DB) return json(503, { error: 'database_not_configured' });
    const key = await deviceKey(request);
    return json(200, await readBoard(env.DB, key));
  } catch (error) {
    return handleError(error);
  }
}

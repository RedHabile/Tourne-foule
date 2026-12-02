import { deviceKey, handleError, json, readBoard, LEADERBOARD_API } from '../_lib/leaderboard.js';

export async function onRequestGet({ request, env }) {
  try {
    if (!env.DB) return json(503, { error: 'database_not_configured' });
    const key = await deviceKey(request);
    return json(200, await readBoard(env.DB, key));
  } catch (error) {
    return handleError(error);
  }
}

export async function onRequest({ request, next }) {
  if (new URL(request.url).pathname !== LEADERBOARD_API) return next();
  if (request.method === 'GET') return onRequestGet({ request, env: request.env });
  return json(405, { error: 'method_not_allowed' });
}

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createLeaderboard } from './leaderboard.mjs';

async function listen(file) {
  const api = await createLeaderboard(file);
  const server = createServer((req, res) => { void api(req, res, req.url); });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}/api/classement`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('empty leaderboard, isolated device records, safe updates and persistence', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'tournifoule-ranking-'));
  const file = join(temp, 'records.json');
  let server = await listen(file);
  const keys = [0, 1].map(() => randomBytes(32).toString('hex'));
  const authorization = (token) => ({ Authorization: `Bearer ${token}` });
  const view = async (token) => (await fetch(server.url, { headers: token ? authorization(token) : {} })).json();
  const publish = (token, name, score, mode = 'classic') => fetch(`${server.url}/me`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...authorization(token) }, body: JSON.stringify({ name, score, mode }),
  });

  try {
    assert.deepEqual(await view(), { entries: [], total: 0, own: null });
    assert.equal((await publish('not-a-key', 'Tester', 5)).status, 401);
    assert.equal((await publish(keys[0], 'Tester', '0')).status, 400);
    assert.equal((await publish(keys[0], '<unsafe>', '3')).status, 400);
    assert.equal((await publish(keys[0], 'Tester', '9'.repeat(310))).status, 400);
    const highScoreKey = randomBytes(32).toString('hex');
    assert.equal((await publish(highScoreKey, 'LongRun', '8200000001', 'marathon')).status, 200);
    assert.equal((await fetch(`${server.url}/me`, { method: 'DELETE', headers: authorization(highScoreKey) })).status, 200);
    assert.equal((await publish(keys[0], 'Tester', '1', 'unknown')).status, 400);
    assert.equal((await view()).total, 0);

    const [one, two] = await Promise.all([publish(keys[0], 'Lucie', '35'), publish(keys[1], 'Camille', '152', 'express')]);
    assert.equal(one.status, 200);
    assert.equal(two.status, 200);
    const original = await view(keys[0]);
    assert.equal(original.own.rank, 2);
    assert.deepEqual(original.entries.map(({ name, score }) => [name, score]), [['Camille', '152'], ['Lucie', '35']]);
    assert(!JSON.stringify(original).includes(keys[0]));

    assert.equal((await publish(keys[0], 'Lucie D.', '12')).status, 200);
    const after = await view(keys[0]);
    assert.equal(after.total, 2);
    assert.equal(after.own.score, '35');
    assert.equal(after.own.id, original.own.id);
    assert.equal(after.own.name, 'Lucie D.');

    await server.close();
    server = await listen(file);
    assert.deepEqual(await view(keys[0]), after);
    assert.equal((await fetch(`${server.url}/me`, { method: 'DELETE', headers: authorization(keys[0]) })).status, 200);
    const remaining = await view(keys[0]);
    assert.equal(remaining.own, null);
    assert.deepEqual(remaining.entries.map(({ name }) => name), ['Camille']);
  } finally {
    await server.close();
    await rm(temp, { recursive: true, force: true });
  }
});

test('leaderboard has no fixed 50-player display limit', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'tournifoule-unlimited-ranking-'));
  const server = await listen(join(temp, 'records.json'));
  const authorization = (token) => ({ Authorization: `Bearer ${token}` });
  try {
    for (let i = 0; i < 75; i++) {
      const token = randomBytes(32).toString('hex');
      const response = await fetch(`${server.url}/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authorization(token) },
        body: JSON.stringify({ name: `Player ${String(i + 1).padStart(2, '0')}`, score: String(i + 1), mode: 'classic' }),
      });
      assert.equal(response.status, 200);
    }
    const board = await (await fetch(server.url)).json();
    assert.equal(board.total, 75);
    assert.equal(board.entries.length, 75);
    assert.equal(board.entries[0].score, '75');
    assert.equal(board.entries[74].rank, 75);
  } finally {
    await server.close();
    await rm(temp, { recursive: true, force: true });
  }
});

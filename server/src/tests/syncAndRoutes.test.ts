import test from 'node:test';
import assert from 'node:assert/strict';
import type pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { canonicalizeCard } from '../etl/normalizers.js';
import { TOMBSTONE_TTL_MS, filterIncomingCardsByTombstones } from '../sync/syncEngine.js';
import { getTaiwanDateKeys, normalizeFeatureName } from '../ai/quotaEngine.js';

test('filterIncomingCardsByTombstones suppresses older resurrected cards and honors newer re-adds', () => {
  const nowMs = 1795000000000;
  const oldCard = canonicalizeCard({ word: 'resilient', category: 'TOEIC', updatedAt: nowMs - 50_000 }, 0);
  const recreatedCard = canonicalizeCard({ word: 'ephemeral', category: 'GRE', updatedAt: nowMs - 1000 }, 1);
  const oldDeckCard = canonicalizeCard({ word: 'transient', category: 'DeletedDeck', updatedAt: nowMs - 80_000 }, 2);
  const expiredTombCard = canonicalizeCard({ word: 'ancient', category: 'Archive', updatedAt: nowMs - (TOMBSTONE_TTL_MS + 10_000) }, 3);

  const cardTombs = new Map<string, number>([
    [oldCard.clientCardId, nowMs - 10_000],
    [recreatedCard.clientCardId, nowMs - 20_000],
    [expiredTombCard.clientCardId, nowMs - (TOMBSTONE_TTL_MS + 5000)]
  ]);
  const deckTombs = new Map<string, number>([[oldDeckCard.clientDeckId, nowMs - 10_000]]);

  const { accepted, suppressedIds } = filterIncomingCardsByTombstones(
    [oldCard, recreatedCard, oldDeckCard, expiredTombCard],
    deckTombs,
    cardTombs,
    nowMs
  );

  assert.deepEqual(
    accepted.map((c) => c.word),
    ['ephemeral', 'ancient']
  );
  assert.deepEqual(suppressedIds, [oldCard.clientCardId, oldDeckCard.clientCardId]);
});

test('AI feature normalizer and Taiwan UTC+8 date keys match Worker behavior', () => {
  assert.equal(normalizeFeatureName('ocr', false), 'vision_ocr');
  assert.equal(normalizeFeatureName('', true), 'vision_ocr');
  assert.equal(normalizeFeatureName('cloze', false), 'article_gen');
  assert.equal(normalizeFeatureName('subtitle', false), 'fast_refine');
  assert.equal(normalizeFeatureName('', false), 'def_fill');

  // 2026-11-28T16:30:00Z is 2026-11-29 00:30 UTC+8
  const ts = Date.parse('2026-11-28T16:30:00.000Z');
  assert.deepEqual(getTaiwanDateKeys(ts), {
    dailyDate: '2026-11-29',
    monthlyKey: '2026-11'
  });
});

test('Fastify app health, CORS allowlist, guest quota, and auth guards work end-to-end', async () => {
  const mockPool = {
    query: async () => ({ rows: [{ '?column?': 1 }], rowCount: 1 }),
    connect: async () => {
      throw new Error('Not needed in lightweight mock test');
    }
  } as unknown as pg.Pool;

  const config = loadConfig();
  const app = await buildApp({
    pool: mockPool,
    redis: null,
    config,
    logger: false
  });

  try {
    const health = await app.inject({ method: 'GET', url: '/healthz' });
    assert.equal(health.statusCode, 200);
    assert.equal(health.json().ok, true);

    const ready = await app.inject({ method: 'GET', url: '/readyz' });
    assert.equal(ready.statusCode, 200);
    assert.equal(ready.json().pg, true);

    const guestQuota = await app.inject({ method: 'GET', url: '/v1/ai/quota-status' });
    assert.equal(guestQuota.statusCode, 200);
    assert.equal(guestQuota.json().authenticated, false);
    assert.equal(guestQuota.json().quota.tier, 'free');

    const badRegister = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: { email: 'not-an-email', password: '123' }
    });
    assert.equal(badRegister.statusCode, 400);

    const unauthDelta = await app.inject({
      method: 'POST',
      url: '/v1/sync/delta',
      payload: { cards: [] }
    });
    assert.equal(unauthDelta.statusCode, 401);

    const unauthBeacon = await app.inject({
      method: 'POST',
      url: '/sync/beacon',
      payload: { dirtyChunks: [] }
    });
    assert.equal(unauthBeacon.statusCode, 401);

    const allowedCors = await app.inject({
      method: 'OPTIONS',
      url: '/v1/ai/quota-status',
      headers: {
        origin: 'https://flashcards-5f514.web.app',
        'access-control-request-method': 'GET'
      }
    });
    assert.equal(
      allowedCors.headers['access-control-allow-origin'],
      'https://flashcards-5f514.web.app'
    );

    const blockedCorsGet = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { origin: 'https://evil-attacker.example' }
    });
    assert.equal(blockedCorsGet.statusCode, 200);
    assert.equal(blockedCorsGet.headers['access-control-allow-origin'], undefined);

    const blockedCorsPost = await app.inject({
      method: 'POST',
      url: '/v1/sync/delta',
      headers: { origin: 'https://evil-attacker.example' },
      payload: { cards: [] }
    });
    assert.equal(blockedCorsPost.statusCode, 403);

    const compatRootAi = await app.inject({
      method: 'POST',
      url: '/',
      payload: { feature: 'def_fill', contents: [] }
    });
    assert.equal(compatRootAi.statusCode, 401);
  } finally {
    await app.close();
  }
});

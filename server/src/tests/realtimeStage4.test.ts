import test from 'node:test';
import assert from 'node:assert/strict';
import type pg from 'pg';
import { buildApp } from '../app.js';
import { signAccessToken } from '../auth/tokens.js';
import { loadConfig } from '../config/env.js';
import {
  computeDuelSettlementDeltas,
  getRankTierFromPoints,
  RANK_TIERS,
  sanitizeQuestionsForClient
} from '../routes/multiplayer.js';

test('sanitizeQuestionsForClient strips correctIndex and correctMeaning from client payloads', () => {
  const sanitized = sanitizeQuestionsForClient([
    {
      word: 'apple',
      phonetic: '/ˈæp.əl/',
      options: ['蘋果', '香蕉'],
      correctIndex: 0,
      correctMeaning: '蘋果'
    }
  ]);
  assert.deepEqual(sanitized, [
    {
      word: 'apple',
      phonetic: '/ˈæp.əl/',
      options: ['蘋果', '香蕉']
    }
  ]);
  assert.equal('correctIndex' in sanitized[0], false);
  assert.equal('correctMeaning' in sanitized[0], false);
});

test('RANK_TIERS and getRankTierFromPoints match client multiplayer thresholds', () => {
  assert.equal(RANK_TIERS.length, 8);
  assert.equal(getRankTierFromPoints(0), '青銅 III');
  assert.equal(getRankTierFromPoints(99), '青銅 III');
  assert.equal(getRankTierFromPoints(100), '青銅 II');
  assert.equal(getRankTierFromPoints(200), '青銅 I');
  assert.equal(getRankTierFromPoints(300), '白銀');
  assert.equal(getRankTierFromPoints(450), '黃金');
  assert.equal(getRankTierFromPoints(650), '白金');
  assert.equal(getRankTierFromPoints(900), '鑽石');
  assert.equal(getRankTierFromPoints(1200), '傳說宗師');
  assert.equal(getRankTierFromPoints(-50), '青銅 III');
});

test('computeDuelSettlementDeltas produces win/loss (+25/-10) and draw (+5/+5)', () => {
  const winLoss = computeDuelSettlementDeltas({
    isDraw: false,
    winnerId: 'u_host',
    hostId: 'u_host',
    guestId: 'u_guest'
  });
  assert.deepEqual(winLoss, [
    { userId: 'u_host', sourceType: 'duel_win', rpDelta: 25, xpDelta: 45, isWin: true },
    { userId: 'u_guest', sourceType: 'duel_loss', rpDelta: -10, xpDelta: 20, isWin: false }
  ]);

  const draw = computeDuelSettlementDeltas({
    isDraw: true,
    winnerId: null,
    hostId: 'u_host',
    guestId: 'u_guest'
  });
  assert.deepEqual(draw, [
    { userId: 'u_host', sourceType: 'duel_draw', rpDelta: 5, xpDelta: 20, isWin: false },
    { userId: 'u_guest', sourceType: 'duel_draw', rpDelta: 5, xpDelta: 20, isWin: false }
  ]);
});

test('Stage 4 realtime WebSocket, SSE auth, 50-member classroom cap & live broadcast', async () => {
  const userId = '00000000-0000-4000-8000-0000000000a1';
  const threadUuid = '00000000-0000-4000-8000-0000000000b1';
  const now = new Date();

  const mockClient = {
    query: async (sql: string) => {
      if (sql.includes("key = 'season'")) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 0 };
    },
    release: () => {}
  };

  const mockPool = {
    query: async (sql: string) => {
      if (sql.includes('FROM users WHERE id = $1')) {
        return {
          rows: [
            {
              id: userId,
              firebase_uid: 'fb_stage4_test',
              email: 'stage4@example.invalid',
              role: 'admin',
              is_banned: false,
              ban_reason: '',
              banned_at: null,
              ban_expires_at: null,
              deleted_at: null
            }
          ],
          rowCount: 1
        };
      }
      if (sql.includes('FROM announcements')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('FROM users u LEFT JOIN user_profiles up')) {
        return { rows: [{ role: 'admin', nickname: '測試管理員' }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO announcements')) {
        return { rows: [{ id: 'ann-1', created_at: now }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO chat_threads')) {
        return { rows: [{ id: threadUuid }], rowCount: 1 };
      }
      if (sql.includes('FROM chat_threads')) {
        return {
          rows: [
            {
              id: threadUuid,
              legacy_rtdb_id: 'public_room',
              thread_type: 'public',
              name: '學習大廳聊天室',
              owner_user_id: null,
              teacher_mode: false,
              max_members: 200,
              classroom_mute_all: false,
              classroom_progress_visibility: 'teacher_only',
              muted_uids: {},
              last_message_preview: '',
              last_message_at: null,
              created_at: now
            }
          ],
          rowCount: 1
        };
      }
      if (sql.includes('FROM chat_members')) {
        return { rows: [{ role: 'member', is_muted: false, user_id: userId }], rowCount: 1 };
      }
      if (sql.includes('FROM user_profiles WHERE user_id = $1')) {
        return { rows: [{ nickname: 'WSTester', avatar_url: '', cosmetic_frame: 'default' }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO chat_messages')) {
        return { rows: [{ id: '9001', created_at: now }], rowCount: 1 };
      }
      return { rows: [{ '?column?': 1 }], rowCount: 1 };
    },
    connect: async () => mockClient
  } as unknown as pg.Pool;

  const config = loadConfig();
  const app = await buildApp({
    pool: mockPool,
    redis: null,
    config,
    logger: false
  });

  try {
    // 1. Unauthenticated SSE must return 401
    const unauthSse = await app.inject({ method: 'GET', url: '/v1/realtime/events' });
    assert.equal(unauthSse.statusCode, 401);

    // 2. Public announcements readable without auth
    const pubAnn = await app.inject({ method: 'GET', url: '/v1/announcements' });
    assert.equal(pubAnn.statusCode, 200);
    assert.deepEqual(pubAnn.json().announcements, []);

    // 3. Signed access token allows 50-member ceiling enforcement (51 must reject 400)
    const { token } = await signAccessToken(
      { sub: userId, role: 'admin', sid: 'sess-s4', platform: 'web' },
      config.jwtSecret
    );

    const overCap = await app.inject({
      method: 'POST',
      url: '/v1/chats/groups',
      headers: { authorization: `Bearer ${token}` },
      payload: { name: 'TooBigClass', teacherMode: true, maxMembers: 51 }
    });
    assert.equal(overCap.statusCode, 400);

    // 4. Real TCP HTTP -> WebSocket upgrade test
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const wsBase = address.replace(/^http/i, 'ws');

    // Unauthenticated WS closes cleanly with code 4001
    const unauthClose = await new Promise<{ code: number; reason: string }>((resolve, reject) => {
      const sock = new globalThis.WebSocket(`${wsBase}/v1/ws`);
      const t = setTimeout(() => reject(new Error('unauth WS timeout')), 4000);
      sock.addEventListener('close', (ev) => {
        clearTimeout(t);
        resolve({ code: ev.code, reason: ev.reason });
      });
      sock.addEventListener('error', () => {
        // close event will follow
      });
    });
    assert.equal(unauthClose.code, 4001);

    // 5. Authenticated WS connects, receives ws:connected, subscribes to chat:public_room,
    //    and receives live pushed chat:message + announcement:created events!
    const receivedEvents: Array<{ event: string; room?: string; payload: Record<string, unknown> }> = [];
    const ws = new globalThis.WebSocket(`${wsBase}/v1/ws?token=${encodeURIComponent(token)}`);
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('auth WS open timeout')), 4000);
      ws.addEventListener('message', (ev) => {
        try {
          receivedEvents.push(JSON.parse(String(ev.data)));
        } catch {
          // ignore
        }
      });
      ws.addEventListener('open', () => {
        clearTimeout(t);
        resolve();
      });
      ws.addEventListener('error', () => {
        clearTimeout(t);
        reject(new Error('auth WS failed'));
      });
    });

    await new Promise((r) => setTimeout(r, 40));
    assert.equal(receivedEvents.some((e) => e.event === 'ws:connected'), true);

    ws.send(JSON.stringify({ action: 'ping' }));
    ws.send(JSON.stringify({ action: 'subscribe', room: 'chat:public_room' }));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(receivedEvents.some((e) => e.event === 'pong'), true);
    assert.equal(
      receivedEvents.some((e) => e.event === 'ws:subscribed' && e.payload?.room === 'chat:public_room'),
      true
    );

    const postMsg = await app.inject({
      method: 'POST',
      url: '/v1/chats/public_room/messages',
      headers: { authorization: `Bearer ${token}` },
      payload: { text: 'Hello Stage 4 WS!' }
    });
    assert.equal(postMsg.statusCode, 201);

    const postAnn = await app.inject({
      method: 'POST',
      url: '/v1/announcements',
      headers: { authorization: `Bearer ${token}` },
      payload: { title: '維修完成', content: '歡迎使用即時對戰', priority: 'high' }
    });
    assert.equal(postAnn.statusCode, 201);

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(
      receivedEvents.some(
        (e) =>
          e.event === 'chat:message' &&
          e.room === 'chat:public_room' &&
          e.payload?.text === 'Hello Stage 4 WS!'
      ),
      true
    );
    assert.equal(
      receivedEvents.some(
        (e) => e.event === 'announcement:created' && e.payload?.title === '維修完成'
      ),
      true
    );

    await new Promise<void>((resolve) => {
      if (ws.readyState === globalThis.WebSocket.CLOSED) {
        resolve();
        return;
      }
      ws.addEventListener('close', () => resolve(), { once: true });
      ws.close();
    });
  } finally {
    await app.close();
  }
});

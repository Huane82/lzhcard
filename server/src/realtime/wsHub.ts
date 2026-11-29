import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { WebSocket } from '@fastify/websocket';
import type { RedisClient } from '../db/redis.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface RealtimeEventEnvelope {
  event: string;
  room?: string;
  payload: Record<string, unknown>;
  timestamp: number;
}

interface WsClientEntry {
  socket: WebSocket;
  userId: string;
  rooms: Set<string>;
}

interface SseClientEntry {
  reply: FastifyReply;
  userId: string;
  rooms: Set<string>;
}

const REDIS_PUBSUB_CHANNEL = 'lzhcard:rt:events';
const REDIS_PRESENCE_KEY = 'lzhcard:rt:presence';
const PRESENCE_TTL_MS = 90_000;

export class RealtimeHub {
  private readonly wsByUser = new Map<string, Set<WsClientEntry>>();
  private readonly wsByRoom = new Map<string, Set<WsClientEntry>>();
  private readonly sseByUser = new Map<string, Set<SseClientEntry>>();
  private readonly sseByRoom = new Map<string, Set<SseClientEntry>>();
  private readonly localPresence = new Map<string, number>();
  private subClient: RedisClient | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private readonly instanceId = Math.random().toString(36).slice(2, 10);

  constructor(
    private readonly pool: pg.Pool,
    private readonly redis: RedisClient | null
  ) {}

  async init(): Promise<void> {
    if (this.redis) {
      try {
        this.subClient = this.redis.duplicate({ lazyConnect: true });
        this.subClient.on('error', () => {
          // Non-fatal in background subscriber
        });
        await this.subClient.connect();
        await this.subClient.subscribe(REDIS_PUBSUB_CHANNEL);
        this.subClient.on('message', (channel, rawMsg) => {
          if (channel !== REDIS_PUBSUB_CHANNEL) return;
          try {
            const parsed = JSON.parse(rawMsg) as {
              origin?: string;
              targetUserIds?: string[];
              room?: string;
              envelope: RealtimeEventEnvelope;
            };
            if (parsed.origin === this.instanceId) return;
            this.deliverLocally(parsed.envelope, parsed.targetUserIds, parsed.room);
          } catch {
            // ignore malformed pubsub frame
          }
        });
      } catch {
        this.subClient = null;
      }
    }

    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.wsByUser.values()) {
        for (const entry of clients) {
          if (entry.socket.readyState === entry.socket.OPEN) {
            try {
              entry.socket.ping();
            } catch {
              // ignore
            }
          }
        }
      }
      for (const clients of this.sseByUser.values()) {
        for (const entry of clients) {
          if (entry.reply.raw.writableEnded || entry.reply.raw.destroyed) continue;
          try {
            entry.reply.raw.write(': keepalive\n\n');
          } catch {
            // ignore closed stream
          }
        }
      }
    }, 25_000);
    this.heartbeatTimer.unref?.();
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const clients of this.wsByUser.values()) {
      for (const entry of clients) {
        try {
          entry.socket.close(1001, 'Server shutting down');
        } catch {
          // ignore
        }
      }
    }
    this.wsByUser.clear();
    this.wsByRoom.clear();

    for (const clients of this.sseByUser.values()) {
      for (const entry of clients) {
        try {
          entry.reply.raw.end();
        } catch {
          // ignore
        }
      }
    }
    this.sseByUser.clear();
    this.sseByRoom.clear();

    if (this.subClient) {
      await this.subClient.quit().catch(() => {});
      this.subClient = null;
    }
  }

  async markUserOnline(userId: string): Promise<void> {
    const now = Date.now();
    this.localPresence.set(userId, now);
    if (this.redis) {
      await this.redis.hset(REDIS_PRESENCE_KEY, userId, String(now)).catch(() => {});
    }
  }

  async markUserOfflineIfDisconnected(userId: string): Promise<void> {
    const hasWs = (this.wsByUser.get(userId)?.size || 0) > 0;
    const hasSse = (this.sseByUser.get(userId)?.size || 0) > 0;
    if (hasWs || hasSse) return;
    this.localPresence.delete(userId);
    if (this.redis) {
      await this.redis.hdel(REDIS_PRESENCE_KEY, userId).catch(() => {});
    }
  }

  async getOnlineUserIds(candidateIds: string[]): Promise<Set<string>> {
    const now = Date.now();
    const online = new Set<string>();
    for (const uid of candidateIds) {
      const ts = this.localPresence.get(uid);
      if (ts && now - ts < PRESENCE_TTL_MS) online.add(uid);
    }
    if (this.redis && candidateIds.length > 0) {
      try {
        const vals = await this.redis.hmget(REDIS_PRESENCE_KEY, ...candidateIds);
        vals.forEach((v, idx) => {
          const ts = Number(v || 0);
          if (ts > 0 && now - ts < PRESENCE_TTL_MS) {
            online.add(candidateIds[idx]);
          }
        });
      } catch {
        // fallback to local presence
      }
    }
    return online;
  }

  async canSubscribeToRoom(userId: string, room: string): Promise<boolean> {
    const cleanRoom = String(room || '').trim();
    if (!cleanRoom || cleanRoom.length > 128) return false;
    if (cleanRoom === 'global:announcements') return true;

    if (cleanRoom.startsWith('chat:')) {
      const threadKey = cleanRoom.slice(5).trim();
      if (!threadKey) return false;
      if (threadKey === 'public_room') return true;
      const res = await this.pool.query<{ thread_type: string; is_member: boolean }>(
        `SELECT t.thread_type,
                EXISTS (
                  SELECT 1 FROM chat_members cm
                  WHERE cm.thread_id = t.id AND cm.user_id = $2
                ) AS is_member
         FROM chat_threads t
         WHERE (t.legacy_rtdb_id = $1 OR t.id::text = $1)
         LIMIT 1`,
        [threadKey, userId]
      );
      const row = res.rows[0];
      if (!row) return false;
      return row.thread_type === 'public' || Boolean(row.is_member);
    }

    if (cleanRoom.startsWith('duel:')) {
      const roomCode = cleanRoom.slice(5).trim().toUpperCase();
      if (!roomCode) return false;
      const res = await this.pool.query(
        `SELECT 1 FROM duel_rooms
         WHERE room_code = $1 AND (host_user_id = $2 OR guest_user_id = $2 OR status = 'waiting')
         LIMIT 1`,
        [roomCode, userId]
      );
      return (res.rowCount || 0) > 0;
    }

    if (cleanRoom.startsWith('raid:')) {
      const raidCode = cleanRoom.slice(5).trim().toUpperCase();
      if (!raidCode) return false;
      const res = await this.pool.query(
        `SELECT 1 FROM raid_rooms r
         LEFT JOIN raid_participants p ON p.raid_id = r.id AND p.user_id = $2
         WHERE r.raid_code = $1 AND (p.user_id IS NOT NULL OR r.status = 'waiting')
         LIMIT 1`,
        [raidCode, userId]
      );
      return (res.rowCount || 0) > 0;
    }

    return false;
  }

  joinWsRoom(entry: WsClientEntry, room: string): void {
    entry.rooms.add(room);
    let set = this.wsByRoom.get(room);
    if (!set) {
      set = new Set();
      this.wsByRoom.set(room, set);
    }
    set.add(entry);
  }

  leaveWsRoom(entry: WsClientEntry, room: string): void {
    entry.rooms.delete(room);
    const set = this.wsByRoom.get(room);
    if (set) {
      set.delete(entry);
      if (set.size === 0) this.wsByRoom.delete(room);
    }
  }

  private deliverLocally(
    envelope: RealtimeEventEnvelope,
    targetUserIds?: string[],
    room?: string
  ): void {
    const serialized = JSON.stringify(envelope);
    const sentWs = new Set<WsClientEntry>();
    const sentSse = new Set<SseClientEntry>();

    if (room) {
      const wsClients = this.wsByRoom.get(room);
      if (wsClients) {
        for (const c of wsClients) {
          if (sentWs.has(c) || c.socket.readyState !== c.socket.OPEN) continue;
          sentWs.add(c);
          try {
            c.socket.send(serialized);
          } catch {
            // ignore broken socket
          }
        }
      }
      const sseClients = this.sseByRoom.get(room);
      if (sseClients) {
        for (const c of sseClients) {
          if (sentSse.has(c) || c.reply.raw.writableEnded || c.reply.raw.destroyed) continue;
          sentSse.add(c);
          try {
            c.reply.raw.write(`event: ${envelope.event}\ndata: ${serialized}\n\n`);
          } catch {
            // ignore broken sse
          }
        }
      }
    }

    if (targetUserIds && targetUserIds.length > 0) {
      for (const uid of targetUserIds) {
        const wsClients = this.wsByUser.get(uid);
        if (wsClients) {
          for (const c of wsClients) {
            if (sentWs.has(c) || c.socket.readyState !== c.socket.OPEN) continue;
            sentWs.add(c);
            try {
              c.socket.send(serialized);
            } catch {
              // ignore
            }
          }
        }
        const sseClients = this.sseByUser.get(uid);
        if (sseClients) {
          for (const c of sseClients) {
            if (sentSse.has(c) || c.reply.raw.writableEnded || c.reply.raw.destroyed) continue;
            sentSse.add(c);
            try {
              c.reply.raw.write(`event: ${envelope.event}\ndata: ${serialized}\n\n`);
            } catch {
              // ignore
            }
          }
        }
      }
    }
  }

  async publish(opts: {
    event: string;
    room?: string;
    targetUserIds?: string[];
    payload: Record<string, unknown>;
  }): Promise<void> {
    const envelope: RealtimeEventEnvelope = {
      event: opts.event,
      ...(opts.room ? { room: opts.room } : {}),
      payload: opts.payload,
      timestamp: Date.now()
    };
    this.deliverLocally(envelope, opts.targetUserIds, opts.room);

    if (this.redis) {
      await this.redis
        .publish(
          REDIS_PUBSUB_CHANNEL,
          JSON.stringify({
            origin: this.instanceId,
            targetUserIds: opts.targetUserIds,
            room: opts.room,
            envelope
          })
        )
        .catch(() => {});
    }
  }

  async broadcastAll(event: string, payload: Record<string, unknown>): Promise<void> {
    const allUserIds = Array.from(
      new Set([...this.wsByUser.keys(), ...this.sseByUser.keys()])
    );
    await this.publish({
      event,
      room: 'global:announcements',
      targetUserIds: allUserIds,
      payload
    });
  }

  registerWsClient(userId: string, socket: WebSocket): WsClientEntry {
    const entry: WsClientEntry = {
      socket,
      userId,
      rooms: new Set()
    };
    let set = this.wsByUser.get(userId);
    if (!set) {
      set = new Set();
      this.wsByUser.set(userId, set);
    }
    set.add(entry);
    this.joinWsRoom(entry, 'global:announcements');
    return entry;
  }

  unregisterWsClient(entry: WsClientEntry): void {
    for (const r of Array.from(entry.rooms)) {
      this.leaveWsRoom(entry, r);
    }
    const set = this.wsByUser.get(entry.userId);
    if (set) {
      set.delete(entry);
      if (set.size === 0) this.wsByUser.delete(entry.userId);
    }
  }

  registerSseClient(userId: string, reply: FastifyReply, rooms: string[]): SseClientEntry {
    const entry: SseClientEntry = {
      reply,
      userId,
      rooms: new Set(['global:announcements', ...rooms])
    };
    let uSet = this.sseByUser.get(userId);
    if (!uSet) {
      uSet = new Set();
      this.sseByUser.set(userId, uSet);
    }
    uSet.add(entry);
    for (const r of entry.rooms) {
      let rSet = this.sseByRoom.get(r);
      if (!rSet) {
        rSet = new Set();
        this.sseByRoom.set(r, rSet);
      }
      rSet.add(entry);
    }
    return entry;
  }

  unregisterSseClient(entry: SseClientEntry): void {
    for (const r of entry.rooms) {
      const rSet = this.sseByRoom.get(r);
      if (rSet) {
        rSet.delete(entry);
        if (rSet.size === 0) this.sseByRoom.delete(r);
      }
    }
    const uSet = this.sseByUser.get(entry.userId);
    if (uSet) {
      uSet.delete(entry);
      if (uSet.size === 0) this.sseByUser.delete(entry.userId);
    }
  }
}

export async function registerRealtimeRoutes(
  app: FastifyInstance,
  deps: {
    hub: RealtimeHub;
    authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
  }
) {
  const { hub, authMiddleware } = deps;

  const handleWs = async (socket: WebSocket, req: FastifyRequest) => {
    const query = (req.query || {}) as { token?: string; rooms?: string };
    const authCtx = await authMiddleware
      .resolveAuth(req, {
        explicitToken: String(query.token || '').trim() || undefined,
        allowTransitionFirebase: true
      })
      .catch(() => null);

    if (!authCtx) {
      try {
        socket.close(4001, 'Unauthorized');
      } catch {
        // ignore
      }
      return;
    }

    const userId = authCtx.userId;
    const entry = hub.registerWsClient(userId, socket);
    await hub.markUserOnline(userId);

    const initialRooms = String(query.rooms || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    for (const r of initialRooms) {
      if (await hub.canSubscribeToRoom(userId, r)) {
        hub.joinWsRoom(entry, r);
      }
    }

    try {
      socket.send(
        JSON.stringify({
          event: 'ws:connected',
          payload: {
            userId,
            platform: authCtx.platform,
            rooms: Array.from(entry.rooms)
          },
          timestamp: Date.now()
        })
      );
    } catch {
      // ignore
    }

    socket.on('message', async (rawData: unknown) => {
      await hub.markUserOnline(userId);
      let msg: { action?: string; type?: string; room?: string };
      try {
        msg = JSON.parse(String(rawData || '')) as { action?: string; type?: string; room?: string };
      } catch {
        return;
      }
      const action = String(msg.action || msg.type || '').trim();
      const room = String(msg.room || '').trim();
      if (room.length > 128) return;

      if (action === 'ping') {
        try {
          socket.send(JSON.stringify({ event: 'pong', payload: {}, timestamp: Date.now() }));
        } catch {
          // ignore
        }
        return;
      }

      if (action === 'subscribe' && room) {
        const ok = await hub.canSubscribeToRoom(userId, room);
        try {
          if (ok) {
            hub.joinWsRoom(entry, room);
            socket.send(
              JSON.stringify({ event: 'ws:subscribed', payload: { room }, timestamp: Date.now() })
            );
          } else {
            socket.send(
              JSON.stringify({
                event: 'ws:error',
                payload: { room, error: '無權限訂閱此頻道' },
                timestamp: Date.now()
              })
            );
          }
        } catch {
          // ignore
        }
        return;
      }

      if (action === 'unsubscribe' && room && room !== 'global:announcements') {
        hub.leaveWsRoom(entry, room);
      }
    });

    socket.on('close', () => {
      hub.unregisterWsClient(entry);
      void hub.markUserOfflineIfDisconnected(userId);
    });
  };

  app.get('/v1/ws', { websocket: true }, handleWs);
  app.get('/ws', { websocket: true }, handleWs);

  // Server-Sent Events stream for Electron Companion Widget & lightweight listeners
  app.get('/v1/realtime/events', async (req: FastifyRequest, reply: FastifyReply) => {
    const query = (req.query || {}) as { token?: string; rooms?: string };
    const authCtx = await authMiddleware
      .resolveAuth(req, {
        explicitToken: String(query.token || '').trim() || undefined,
        allowTransitionFirebase: true
      })
      .catch(() => null);

    if (!authCtx) {
      return reply.code(401).send({ ok: false, error: '請先登入後再連線即時事件串流' });
    }

    const userId = authCtx.userId;
    const requestedRooms = String(query.rooms || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    const allowedRooms: string[] = [];
    for (const r of requestedRooms) {
      if (await hub.canSubscribeToRoom(userId, r)) {
        allowedRooms.push(r);
      }
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    const entry = hub.registerSseClient(userId, reply, allowedRooms);
    await hub.markUserOnline(userId);

    reply.raw.write(
      `event: sse:connected\ndata: ${JSON.stringify({
        event: 'sse:connected',
        payload: { userId, rooms: Array.from(entry.rooms) },
        timestamp: Date.now()
      })}\n\n`
    );

    req.raw.on('close', () => {
      hub.unregisterSseClient(entry);
      void hub.markUserOfflineIfDisconnected(userId);
    });
  });
}

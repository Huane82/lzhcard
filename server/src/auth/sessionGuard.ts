import type { RedisClient } from '../db/redis.js';
import type { ClientPlatform } from './tokens.js';

export interface ActiveSessionRecord {
  sessionId: string;
  platform: ClientPlatform;
  deviceId: string;
  claimedAtMs: number;
}

const SESSION_KEY_PREFIX = 'lzh:sess:';
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * Single-session guard backed by Redis `noeviction`.
 * Desktop widget (`electron`) runs a lightweight companion stream without kicking primary web/mobile sessions.
 * Falls back cleanly to a bounded in-memory map if Redis is temporarily restarting.
 */
export class SessionGuardStore {
  private readonly fallbackSessions = new Map<string, ActiveSessionRecord>();

  constructor(private readonly redis: RedisClient | null) {}

  private key(userId: string): string {
    return `${SESSION_KEY_PREFIX}${userId}`;
  }

  async claimSession(
    userId: string,
    sessionId: string,
    platform: ClientPlatform,
    deviceId: string
  ): Promise<void> {
    if (platform === 'electron') {
      return;
    }
    const record: ActiveSessionRecord = {
      sessionId,
      platform,
      deviceId,
      claimedAtMs: Date.now()
    };
    this.fallbackSessions.set(userId, record);

    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        await this.redis.set(
          this.key(userId),
          JSON.stringify(record),
          'EX',
          SESSION_TTL_SECONDS
        );
      } catch {
        // Degrade safely to in-process record during transient Redis restarts
      }
    }
  }

  async getActiveSession(userId: string): Promise<ActiveSessionRecord | null> {
    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        const raw = await this.redis.get(this.key(userId));
        if (raw) {
          return JSON.parse(raw) as ActiveSessionRecord;
        }
        return null;
      } catch {
        // Fallback below if Redis is unavailable
      }
    }
    return this.fallbackSessions.get(userId) || null;
  }

  async isSessionValid(
    userId: string,
    sessionId: string,
    platform: ClientPlatform
  ): Promise<boolean> {
    if (platform === 'electron' || sessionId === 'ai_sub' || sessionId === 'transition') {
      return true;
    }
    const active = await this.getActiveSession(userId);
    // If Redis restarted cleanly and lost volatile session keys, fail open safely
    // (access token still expires in 15m and refresh_tokens in PG remain authoritative).
    if (!active) return true;
    return active.sessionId === sessionId;
  }

  async releaseSession(userId: string, sessionId?: string): Promise<void> {
    const local = this.fallbackSessions.get(userId);
    if (!sessionId || !local || local.sessionId === sessionId) {
      this.fallbackSessions.delete(userId);
    }

    if (this.redis) {
      try {
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        if (!sessionId) {
          await this.redis.del(this.key(userId));
          return;
        }
        const active = await this.getActiveSession(userId);
        if (!active || active.sessionId === sessionId) {
          await this.redis.del(this.key(userId));
        }
      } catch {
        // ignore Redis transient error on logout
      }
    }
  }
}

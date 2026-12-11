import type { FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { ServerConfig } from '../config/env.js';
import {
  verifyTransitionFirebaseToken,
  verifyWorkerHmacHeaders
} from '../auth/oauthVerifiers.js';
import type { SessionGuardStore } from '../auth/sessionGuard.js';
import {
  ClientPlatform,
  SessionMode,
  normalizePlatform,
  normalizeSessionMode,
  verifySelfJwt
} from '../auth/tokens.js';
import { checkAndAutoUnlockBan, initializeNewUserRecords } from '../auth/userProvisioning.js';

export interface AuthenticatedContext {
  userId: string;
  firebaseUid: string | null;
  email: string | null;
  role: 'user' | 'admin';
  sessionId: string;
  platform: ClientPlatform;
  sessionMode?: SessionMode;
  authMethod: 'jwt' | 'ai_sub' | 'worker_hmac_firebase' | 'transition_firebase';
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthenticatedContext;
  }
}

export interface AuthMiddlewareDeps {
  pool: pg.Pool;
  config: ServerConfig;
  sessionGuard: SessionGuardStore;
}

export function extractBearerFromRequest(req: FastifyRequest): string {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const cookieToken = req.cookies?.lzh_access;
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return '';
}

async function resolveUserByFirebaseUid(
  pool: pg.Pool,
  fbIdentity: { subject: string; email: string; emailVerified: boolean; name: string; picture: string }
) {
  const existing = await pool.query<{
    id: string;
    firebase_uid: string | null;
    email: string | null;
    role: string;
    is_banned: boolean;
    ban_reason: string;
    banned_at: Date | null;
    ban_expires_at: Date | null;
    deleted_at: Date | null;
  }>(
    `SELECT id, firebase_uid, email, role, is_banned, ban_reason, banned_at, ban_expires_at, deleted_at
     FROM users
     WHERE firebase_uid = $1
     LIMIT 1`,
    [fbIdentity.subject]
  );

  if (existing.rowCount && existing.rows[0]) {
    return existing.rows[0];
  }

  // Auto-provision transition Firebase user if created on legacy app after last ETL sync
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cleanEmail = fbIdentity.email ? fbIdentity.email.toLowerCase() : null;
    let emailToInsert = cleanEmail;
    if (emailToInsert) {
      const emailTaken = await client.query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1',
        [emailToInsert]
      );
      if ((emailTaken.rowCount || 0) > 0) {
        emailToInsert = null;
      }
    }

    const ins = await client.query<{
      id: string;
      firebase_uid: string | null;
      email: string | null;
      role: string;
      is_banned: boolean;
      ban_reason: string;
      banned_at: Date | null;
      ban_expires_at: Date | null;
      deleted_at: Date | null;
    }>(
      `INSERT INTO users (firebase_uid, email, email_verified, role)
       VALUES ($1, $2, $3, 'user')
       ON CONFLICT (firebase_uid) DO UPDATE SET updated_at = now()
       RETURNING id, firebase_uid, email, role, is_banned, ban_reason, banned_at, ban_expires_at, deleted_at`,
      [fbIdentity.subject, emailToInsert, fbIdentity.emailVerified]
    );
    const row = ins.rows[0];
    await initializeNewUserRecords(client, {
      userId: row.id,
      nickname: fbIdentity.name || (fbIdentity.email ? fbIdentity.email.split('@')[0] : '學習者'),
      avatarUrl: fbIdentity.picture,
      suffixHint: fbIdentity.subject
    });
    await client.query('COMMIT');
    return row;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export function createAuthenticateMiddleware(deps: AuthMiddlewareDeps) {
  async function resolveAuth(
    req: FastifyRequest,
    options: {
      required?: boolean;
      allowAiSub?: boolean;
      allowTransitionFirebase?: boolean;
      explicitToken?: string;
    } = {}
  ): Promise<AuthenticatedContext | null> {
    const rawToken = (options.explicitToken || extractBearerFromRequest(req)).trim();
    if (!rawToken) {
      return null;
    }

    const isWorkerHmacValid = verifyWorkerHmacHeaders(
      req.headers,
      req.method,
      req.url.split('?')[0],
      deps.config.internalWorkerHmacSecret
    );

    // 1. Try first-party Access JWT (and optional AI Sub-Token)
    const selfClaims =
      (await verifySelfJwt(rawToken, deps.config.jwtSecret, 'access')) ||
      (options.allowAiSub
        ? await verifySelfJwt(rawToken, deps.config.jwtSecret, 'ai_sub')
        : null);

    if (selfClaims) {
      const userRes = await deps.pool.query<{
        id: string;
        firebase_uid: string | null;
        email: string | null;
        role: string;
        is_banned: boolean;
        ban_reason: string;
        banned_at: Date | null;
        ban_expires_at: Date | null;
        deleted_at: Date | null;
      }>(
        `SELECT id, firebase_uid, email, role, is_banned, ban_reason, banned_at, ban_expires_at, deleted_at
         FROM users WHERE id = $1 LIMIT 1`,
        [selfClaims.sub]
      );
      const user = userRes.rows[0];
      if (!user || user.deleted_at) {
        return null;
      }

      const resolvedRole: 'user' | 'admin' = user.role === 'admin' ? 'admin' : 'user';
      const reqSessionMode =
        selfClaims.sm === 'sandbox' || normalizeSessionMode(req.headers['x-lzh-session-mode']) === 'sandbox'
          ? 'sandbox'
          : 'primary';

      if (selfClaims.typ === 'access') {
        const sessOk = await deps.sessionGuard.isSessionValid(
          user.id,
          selfClaims.sid,
          selfClaims.platform,
          { role: resolvedRole, sessionMode: reqSessionMode }
        );
        if (!sessOk) {
          throw Object.assign(new Error('此帳號已在其他裝置登入，目前裝置連線已登出'), {
            statusCode: 401,
            code: 'SESSION_REPLACED'
          });
        }
      }

      const ban = await checkAndAutoUnlockBan(deps.pool, user);
      if (ban.isBanned) {
        throw Object.assign(new Error(`帳號已被封鎖：${ban.reason}`), {
          statusCode: 403,
          code: 'ACCOUNT_BANNED',
          ban
        });
      }

      return {
        userId: user.id,
        firebaseUid: user.firebase_uid,
        email: user.email,
        role: resolvedRole,
        sessionId: selfClaims.sid,
        platform: selfClaims.platform,
        sessionMode: reqSessionMode,
        authMethod: selfClaims.typ === 'ai_sub' ? 'ai_sub' : 'jwt'
      };
    }

    // 2. Transition Firebase ID Token (via Worker HMAC Proxy OR direct transition routes)
    if (isWorkerHmacValid || options.allowTransitionFirebase) {
      const fbIdentity = await verifyTransitionFirebaseToken(
        rawToken,
        deps.config.firebaseProjectId
      );
      if (fbIdentity) {
        const user = await resolveUserByFirebaseUid(deps.pool, fbIdentity);
        if (!user || user.deleted_at) return null;

        const ban = await checkAndAutoUnlockBan(deps.pool, user);
        if (ban.isBanned) {
          throw Object.assign(new Error(`帳號已被封鎖：${ban.reason}`), {
            statusCode: 403,
            code: 'ACCOUNT_BANNED',
            ban
          });
        }

        const headerPlatform = normalizePlatform(req.headers['x-client-platform']);
        return {
          userId: user.id,
          firebaseUid: user.firebase_uid,
          email: user.email,
          role: user.role === 'admin' ? 'admin' : 'user',
          sessionId: 'transition',
          platform: isWorkerHmacValid ? 'legacy_worker' : headerPlatform,
          authMethod: isWorkerHmacValid ? 'worker_hmac_firebase' : 'transition_firebase'
        };
      }
    }

    return null;
  }

  return {
    resolveAuth,
    requireAuth(options: { allowAiSub?: boolean; allowTransitionFirebase?: boolean } = {}) {
      return async function authPreHandler(req: FastifyRequest, reply: FastifyReply) {
        try {
          const ctx = await resolveAuth(req, { ...options, required: true });
          if (!ctx) {
            return reply.code(401).send({
              ok: false,
              code: 'UNAUTHORIZED',
              error: '請先登入有效帳號'
            });
          }
          req.authUser = ctx;
        } catch (err) {
          const e = err as { statusCode?: number; code?: string; message?: string; ban?: unknown };
          return reply.code(e.statusCode || 401).send({
            ok: false,
            code: e.code || 'UNAUTHORIZED',
            error: e.message || '驗證失敗',
            ...(e.ban ? { ban: e.ban } : {})
          });
        }
      };
    },
    optionalAuth(options: { allowAiSub?: boolean; allowTransitionFirebase?: boolean } = {}) {
      return async function optionalAuthPreHandler(req: FastifyRequest, reply: FastifyReply) {
        try {
          const ctx = await resolveAuth(req, { ...options, required: false });
          if (ctx) req.authUser = ctx;
        } catch (err) {
          const e = err as { statusCode?: number; code?: string; message?: string; ban?: unknown };
          if (e.statusCode === 403 && e.code === 'ACCOUNT_BANNED') {
            return reply.code(403).send({
              ok: false,
              code: 'ACCOUNT_BANNED',
              error: e.message || '帳號已被封鎖',
              ban: e.ban
            });
          }
          if (e.code === 'SESSION_REPLACED') {
            return reply.code(401).send({
              ok: false,
              code: 'SESSION_REPLACED',
              error: e.message || '已在其他裝置登入'
            });
          }
        }
      };
    }
  };
}

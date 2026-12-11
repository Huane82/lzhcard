import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

export type ClientPlatform = 'web' | 'pwa' | 'android' | 'ios' | 'electron' | 'legacy_worker';
export type SessionMode = 'primary' | 'sandbox';

export interface AccessTokenClaims {
  sub: string;
  role: 'user' | 'admin';
  sid: string;
  platform: ClientPlatform;
  sm?: SessionMode;
  uid?: string;
  typ: 'access' | 'ai_sub';
}

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const AI_SUB_TTL_SECONDS = 10 * 60; // 10 minutes
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function signAccessToken(
  claims: Omit<AccessTokenClaims, 'typ'>,
  jwtSecret: string
): Promise<{ token: string; expiresInSec: number }> {
  const key = new TextEncoder().encode(jwtSecret);
  const token = await new SignJWT({
    role: claims.role,
    sid: claims.sid,
    platform: claims.platform,
    ...(claims.sm ? { sm: claims.sm } : {}),
    ...(claims.uid ? { uid: claims.uid } : {}),
    typ: 'access'
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuer('lzhcard-api')
    .setAudience('lzhcard-clients')
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(key);

  return { token, expiresInSec: ACCESS_TTL_SECONDS };
}

export async function signAiSubToken(
  claims: { sub: string; role: 'user' | 'admin'; platform: ClientPlatform },
  jwtSecret: string
): Promise<{ token: string; expiresInSec: number }> {
  const key = new TextEncoder().encode(jwtSecret);
  const token = await new SignJWT({
    role: claims.role,
    sid: 'ai_sub',
    platform: claims.platform,
    typ: 'ai_sub'
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuer('lzhcard-api')
    .setAudience('lzhcard-ai-sub')
    .setIssuedAt()
    .setExpirationTime(`${AI_SUB_TTL_SECONDS}s`)
    .sign(key);

  return { token, expiresInSec: AI_SUB_TTL_SECONDS };
}

export async function verifySelfJwt(
  token: string,
  jwtSecret: string,
  expectedType: 'access' | 'ai_sub' = 'access'
): Promise<AccessTokenClaims | null> {
  try {
    const key = new TextEncoder().encode(jwtSecret);
    const { payload } = await jwtVerify(token, key, {
      issuer: 'lzhcard-api',
      audience: expectedType === 'ai_sub' ? 'lzhcard-ai-sub' : 'lzhcard-clients'
    });
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const typ = payload.typ;
    if (!sub || (typ !== 'access' && typ !== 'ai_sub') || typ !== expectedType) return null;
    return {
      sub,
      role: payload.role === 'admin' ? 'admin' : 'user',
      sid: typeof payload.sid === 'string' ? payload.sid : '',
      platform: normalizePlatform(payload.platform),
      sm: normalizeSessionMode(payload.sm),
      uid: typeof payload.uid === 'string' ? payload.uid : undefined,
      typ
    };
  } catch {
    return null;
  }
}

export function normalizePlatform(raw: unknown): ClientPlatform {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'pwa' || s === 'android' || s === 'ios' || s === 'electron' || s === 'legacy_worker') {
    return s;
  }
  return 'web';
}

export function normalizeSessionMode(raw: unknown): SessionMode {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'sandbox' || s === 'staging' || s === 'test' || s === 'preview') {
    return 'sandbox';
  }
  return 'primary';
}

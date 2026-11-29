import crypto from 'node:crypto';
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { BoundedLruCache } from '../utils/lruCache.js';

const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const appleJwks = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

const FIREBASE_X509_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const firebaseCertCache = new BoundedLruCache<Record<string, string>>(4, 3600_000);

export interface VerifiedExternalIdentity {
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
}

export async function verifyGoogleIdToken(
  idToken: string,
  allowedClientIds: string[]
): Promise<VerifiedExternalIdentity | null> {
  try {
    const { payload } = await jwtVerify(idToken, googleJwks, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      ...(allowedClientIds.length > 0 ? { audience: allowedClientIds } : {})
    });
    const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    if (!subject) return null;
    return {
      subject,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      emailVerified: Boolean(payload.email_verified),
      name: typeof payload.name === 'string' ? payload.name.trim() : '',
      picture: typeof payload.picture === 'string' ? payload.picture.trim() : ''
    };
  } catch {
    return null;
  }
}

export async function verifyAppleIdToken(
  idToken: string,
  allowedClientIds: string[]
): Promise<VerifiedExternalIdentity | null> {
  try {
    const { payload } = await jwtVerify(idToken, appleJwks, {
      issuer: 'https://appleid.apple.com',
      ...(allowedClientIds.length > 0 ? { audience: allowedClientIds } : {})
    });
    const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    if (!subject) return null;
    const emailVerifiedRaw = payload.email_verified;
    const emailVerified = emailVerifiedRaw === true || emailVerifiedRaw === 'true';
    return {
      subject,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      emailVerified,
      name: '',
      picture: ''
    };
  } catch {
    return null;
  }
}

async function fetchFirebaseX509Certs(forceRefresh = false): Promise<Record<string, string> | null> {
  if (!forceRefresh) {
    const cached = firebaseCertCache.get('certs');
    if (cached) return cached;
  }
  const resp = await fetch(FIREBASE_X509_CERTS_URL);
  if (!resp.ok) return null;
  const certs = (await resp.json()) as Record<string, string>;
  let ttlMs = 3600_000;
  const cc = resp.headers.get('cache-control') || '';
  const m = cc.match(/max-age=(\d+)/i);
  if (m) {
    const sec = Number(m[1]);
    if (Number.isFinite(sec) && sec > 0) ttlMs = sec * 1000;
  }
  firebaseCertCache.set('certs', certs, ttlMs);
  return certs;
}

export async function verifyTransitionFirebaseToken(
  idToken: string,
  firebaseProjectId: string
): Promise<VerifiedExternalIdentity | null> {
  try {
    const header = decodeProtectedHeader(idToken);
    if (header.alg !== 'RS256' || !header.kid) return null;

    let certs = await fetchFirebaseX509Certs(false);
    let pem = certs?.[header.kid];
    if (!pem) {
      certs = await fetchFirebaseX509Certs(true);
      pem = certs?.[header.kid];
    }
    if (!pem) return null;

    const x509 = new crypto.X509Certificate(pem);
    const { payload } = await jwtVerify(idToken, x509.publicKey, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId
    });

    const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    if (!subject || subject.length > 128) return null;

    return {
      subject,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      emailVerified: Boolean(payload.email_verified),
      name: typeof payload.name === 'string' ? payload.name.trim() : '',
      picture: typeof payload.picture === 'string' ? payload.picture.trim() : ''
    };
  } catch {
    return null;
  }
}

export function verifyWorkerHmacHeaders(
  headers: Record<string, string | string[] | undefined>,
  method: string,
  pathname: string,
  secret: string,
  nowMs = Date.now()
): boolean {
  if (!secret) return false;
  const tsRaw = Array.isArray(headers['x-lzh-worker-timestamp'])
    ? headers['x-lzh-worker-timestamp'][0]
    : headers['x-lzh-worker-timestamp'];
  const sigRaw = Array.isArray(headers['x-lzh-worker-signature'])
    ? headers['x-lzh-worker-signature'][0]
    : headers['x-lzh-worker-signature'];

  if (!tsRaw || !sigRaw) return false;
  const tsMs = Number(tsRaw);
  if (!Number.isFinite(tsMs) || Math.abs(nowMs - tsMs) > 5 * 60 * 1000) {
    return false;
  }

  const canonical = `${tsRaw}.${method.toUpperCase()}.${pathname}`;
  const expectedHex = crypto.createHmac('sha256', secret).update(canonical).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(String(sigRaw).trim().toLowerCase(), 'hex');

  if (expectedBuf.length !== providedBuf.length || expectedBuf.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

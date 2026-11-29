import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  hashPasswordArgon2id,
  verifyFirebaseScryptPassword,
  verifyPasswordArgon2id
} from '../auth/password.js';
import {
  signAccessToken,
  signAiSubToken,
  verifySelfJwt
} from '../auth/tokens.js';
import { verifyWorkerHmacHeaders } from '../auth/oauthVerifiers.js';
import { SessionGuardStore } from '../auth/sessionGuard.js';

test('Argon2id password hashing verifies valid password and rejects wrong password', async () => {
  const hash = await hashPasswordArgon2id('LzhCard!Strong2026');
  assert.ok(hash.startsWith('$argon2id$'));
  assert.equal(await verifyPasswordArgon2id(hash, 'LzhCard!Strong2026'), true);
  assert.equal(await verifyPasswordArgon2id(hash, 'WrongPassword!'), false);
});

test('Firebase modified-scrypt verifier validates deterministic exported hash vector', () => {
  const plain = 'LegacyFirebasePass#99';
  const signerKey = crypto.randomBytes(32);
  const saltSep = Buffer.from('Bw==', 'base64');
  const salt = crypto.randomBytes(16);
  const rounds = 8;
  const memCost = 14;
  const N = 1 << memCost;

  const derived = crypto.scryptSync(
    Buffer.from(plain, 'utf8'),
    Buffer.concat([salt, saltSep]),
    32,
    { N, r: rounds, p: 1, maxmem: 64 * 1024 * 1024 }
  );
  const cipher = crypto.createCipheriv('aes-256-ctr', derived, Buffer.alloc(16, 0));
  const hashBuf = Buffer.concat([cipher.update(signerKey), cipher.final()]);

  const cfg = {
    signerKeyB64: signerKey.toString('base64'),
    saltSeparatorB64: saltSep.toString('base64'),
    rounds,
    memCost
  };

  assert.equal(
    verifyFirebaseScryptPassword(plain, salt.toString('base64'), hashBuf.toString('base64'), cfg),
    true
  );
  assert.equal(
    verifyFirebaseScryptPassword('WrongPass', salt.toString('base64'), hashBuf.toString('base64'), cfg),
    false
  );
});

test('JWT Access Token and scoped AI Sub-Token enforce audience and type boundaries', async () => {
  const secret = 'test_secret_at_least_32_characters_long_12345';
  const access = await signAccessToken(
    {
      sub: '11111111-1111-4111-8111-111111111111',
      role: 'user',
      sid: 'sess-a',
      platform: 'web'
    },
    secret
  );
  const verifiedAccess = await verifySelfJwt(access.token, secret, 'access');
  assert.equal(verifiedAccess?.sub, '11111111-1111-4111-8111-111111111111');
  assert.equal(verifiedAccess?.sid, 'sess-a');
  assert.equal(await verifySelfJwt(access.token, secret, 'ai_sub'), null);

  const aiSub = await signAiSubToken(
    { sub: '11111111-1111-4111-8111-111111111111', role: 'user', platform: 'android' },
    secret
  );
  assert.equal(await verifySelfJwt(aiSub.token, secret, 'access'), null);
  const verifiedSub = await verifySelfJwt(aiSub.token, secret, 'ai_sub');
  assert.equal(verifiedSub?.platform, 'android');
});

test('Worker HMAC verification passes valid signatures and rejects replay or path tampering', () => {
  const secret = 'worker_shared_hmac_secret_value_0123456789';
  const nowMs = 1795000000000;
  const ts = String(nowMs);
  const canonical = `${ts}.POST./sync/beacon`;
  const sig = crypto.createHmac('sha256', secret).update(canonical).digest('hex');

  assert.equal(
    verifyWorkerHmacHeaders(
      { 'x-lzh-worker-timestamp': ts, 'x-lzh-worker-signature': sig },
      'POST',
      '/sync/beacon',
      secret,
      nowMs + 10_000
    ),
    true
  );

  // Tampered path must fail
  assert.equal(
    verifyWorkerHmacHeaders(
      { 'x-lzh-worker-timestamp': ts, 'x-lzh-worker-signature': sig },
      'POST',
      '/admin/players',
      secret,
      nowMs + 10_000
    ),
    false
  );

  // Expired timestamp (>5 min) must fail
  assert.equal(
    verifyWorkerHmacHeaders(
      { 'x-lzh-worker-timestamp': ts, 'x-lzh-worker-signature': sig },
      'POST',
      '/sync/beacon',
      secret,
      nowMs + 6 * 60 * 1000
    ),
    false
  );
});

test('SessionGuard kicks older primary session while exempting Electron companion widget', async () => {
  const guard = new SessionGuardStore(null);
  const userId = '22222222-2222-4222-8222-222222222222';

  await guard.claimSession(userId, 'sess-web-1', 'web', 'chrome');
  assert.equal(await guard.isSessionValid(userId, 'sess-web-1', 'web'), true);

  // Electron widget connects without replacing primary web session
  await guard.claimSession(userId, 'sess-widget-1', 'electron', 'win-widget');
  assert.equal(await guard.isSessionValid(userId, 'sess-web-1', 'web'), true);
  assert.equal(await guard.isSessionValid(userId, 'sess-widget-1', 'electron'), true);

  // New mobile login replaces sess-web-1
  await guard.claimSession(userId, 'sess-ios-2', 'ios', 'iphone');
  assert.equal(await guard.isSessionValid(userId, 'sess-web-1', 'web'), false);
  assert.equal(await guard.isSessionValid(userId, 'sess-ios-2', 'ios'), true);
});

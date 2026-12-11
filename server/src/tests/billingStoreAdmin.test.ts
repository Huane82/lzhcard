import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { applyCoinDeltaTx } from '../billing/coinLedger.js';
import {
  BILLING_SKU_CATALOG,
  buildSafeTxDocId,
  getSkuPriceNtd,
  verifyAppleStoreKit2Jws,
  verifyStripeWebhookSignature,
  verifyWebCheckoutHmac
} from '../billing/iapService.js';

function createEphemeralP256Chain() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lzh-apple-test-'));
  try {
    const rootKey = path.join(dir, 'root.key');
    const rootCertPem = path.join(dir, 'root.pem');
    const leafKey = path.join(dir, 'leaf.key');
    const leafCsr = path.join(dir, 'leaf.csr');
    const leafCertPem = path.join(dir, 'leaf.pem');
    const extFile = path.join(dir, 'ext.cnf');

    execFileSync('openssl', ['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', rootKey]);
    execFileSync('openssl', [
      'req',
      '-x509',
      '-new',
      '-nodes',
      '-key',
      rootKey,
      '-sha256',
      '-days',
      '2',
      '-subj',
      '/CN=Test Apple Root',
      '-addext',
      'basicConstraints=critical,CA:TRUE',
      '-addext',
      'keyUsage=critical,keyCertSign,cRLSign',
      '-out',
      rootCertPem
    ]);

    execFileSync('openssl', ['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', leafKey]);
    execFileSync('openssl', ['req', '-new', '-key', leafKey, '-subj', '/CN=Test Leaf', '-out', leafCsr]);
    fs.writeFileSync(extFile, 'basicConstraints=CA:FALSE\nkeyUsage=digitalSignature\n');
    execFileSync('openssl', [
      'x509',
      '-req',
      '-in',
      leafCsr,
      '-CA',
      rootCertPem,
      '-CAkey',
      rootKey,
      '-CAcreateserial',
      '-out',
      leafCertPem,
      '-days',
      '2',
      '-sha256',
      '-extfile',
      extFile
    ]);

    const rootCert = new crypto.X509Certificate(fs.readFileSync(rootCertPem));
    const leafCert = new crypto.X509Certificate(fs.readFileSync(leafCertPem));
    const leafPrivateKeyPem = fs.readFileSync(leafKey, 'utf8');
    return {
      rootDerB64: rootCert.raw.toString('base64'),
      leafDerB64: leafCert.raw.toString('base64'),
      rootFingerprint256: rootCert.fingerprint256,
      leafPrivateKeyPem
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function signEs256Jws(headerObj: Record<string, unknown>, payloadObj: Record<string, unknown>, privateKeyPem: string) {
  const h = Buffer.from(JSON.stringify(headerObj)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto
    .sign('sha256', Buffer.from(`${h}.${p}`), { key: privateKeyPem, dsaEncoding: 'ieee-p1363' })
    .toString('base64url');
  return `${h}.${p}.${sig}`;
}

test('SKU pricing and tx doc ID sanitization match iOS +10% catalog rules', () => {
  assert.equal(getSkuPriceNtd('lzhcard_coins_120', 'android'), 30);
  assert.equal(getSkuPriceNtd('lzhcard_coins_120', 'ios'), 33);
  assert.equal(getSkuPriceNtd('lzhcard_mem_teacher_30d', 'web'), 490);
  assert.equal(getSkuPriceNtd('lzhcard_mem_teacher_30d', 'ios'), 539);
  const plusSku = BILLING_SKU_CATALOG.lzhcard_mem_plus_30d;
  assert.equal(plusSku.kind, 'membership');
  if (plusSku.kind === 'membership') {
    assert.equal(plusSku.tier, 'supporter_90');
  }

  const safeShort = buildSafeTxDocId('android', 'GPA.3389-1234/5678');
  assert.equal(safeShort, 'android_GPA.3389-1234_5678');
  const safeLong = buildSafeTxDocId('ios', 'x'.repeat(130));
  assert.match(safeLong, /^ios_[0-9a-f]{64}$/);
});

test('verifyStripeWebhookSignature validates valid HMAC, rejects expired replay and tampered body', () => {
  const secret = 'whsec_test_secret_123456';
  const rawBody = Buffer.from(
    JSON.stringify({ id: 'evt_1', type: 'charge.refunded', data: { object: { payment_intent: 'pi_123' } } })
  );
  const nowSec = 1795000000;
  const sigHex = crypto
    .createHmac('sha256', secret)
    .update(`${nowSec}.${rawBody.toString('utf8')}`)
    .digest('hex');

  assert.equal(verifyStripeWebhookSignature(rawBody, `t=${nowSec},v1=${sigHex}`, secret, nowSec + 30), true);
  assert.equal(verifyStripeWebhookSignature(rawBody, `t=${nowSec},v1=${sigHex}`, secret, nowSec + 301), false);
  assert.equal(
    verifyStripeWebhookSignature(Buffer.from('{"tampered":true}'), `t=${nowSec},v1=${sigHex}`, secret, nowSec),
    false
  );
});

test('verifyWebCheckoutHmac validates constant-time HMAC signatures', () => {
  const secret = 'web_checkout_hmac_secret';
  const sig = crypto.createHmac('sha256', secret).update('usr_1:lzhcard_coins_360:tx_99').digest('hex');
  assert.equal(verifyWebCheckoutHmac(secret, 'usr_1', 'lzhcard_coins_360', 'tx_99', sig), true);
  assert.equal(verifyWebCheckoutHmac(secret, 'usr_2', 'lzhcard_coins_360', 'tx_99', sig), false);
});

test('verifyAppleStoreKit2Jws rejects unsigned/unpinned JWS and verifies trusted x5c ES256 chains', () => {
  const unsigned = `${Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url')}.${Buffer.from(
    JSON.stringify({ productId: 'lzhcard_coins_120', transactionId: '100', bundleId: 'com.lzhcard.app' })
  ).toString('base64url')}.`;
  assert.equal(verifyAppleStoreKit2Jws(unsigned, 'com.lzhcard.app').ok, false);

  const chain = createEphemeralP256Chain();
  const payload = {
    productId: 'lzhcard_coins_120',
    transactionId: '2000000999',
    originalTransactionId: '2000000999',
    bundleId: 'com.lzhcard.app',
    purchaseDate: 1795000000000,
    environment: 'Sandbox'
  };
  const jws = signEs256Jws(
    { alg: 'ES256', x5c: [chain.leafDerB64, chain.rootDerB64] },
    payload,
    chain.leafPrivateKeyPem
  );

  // Without trusting our test root, default Apple Root CA G3 pinning rejects test root
  const untrustedRes = verifyAppleStoreKit2Jws(jws, 'com.lzhcard.app');
  assert.equal(untrustedRes.ok, false);

  // With explicit trusted test root fingerprint, full ES256 + x5c chain passes
  const validRes = verifyAppleStoreKit2Jws(jws, 'com.lzhcard.app', {
    trustedRootFingerprints: [chain.rootFingerprint256]
  });
  assert.equal(validRes.ok, true);
  if (validRes.ok) {
    assert.equal(validRes.transactions[0].transactionId, '2000000999');
    assert.equal(validRes.transactions[0].productId, 'lzhcard_coins_120');
  }

  // Wrong bundle ID must fail
  const badBundle = verifyAppleStoreKit2Jws(jws, 'com.other.app', {
    trustedRootFingerprints: [chain.rootFingerprint256]
  });
  assert.equal(badBundle.ok, false);

  // Revoked transaction must fail
  const revokedJws = signEs256Jws(
    { alg: 'ES256', x5c: [chain.leafDerB64, chain.rootDerB64] },
    { ...payload, revocationDate: 1795000500000 },
    chain.leafPrivateKeyPem
  );
  assert.equal(
    verifyAppleStoreKit2Jws(revokedJws, 'com.lzhcard.app', {
      trustedRootFingerprints: [chain.rootFingerprint256]
    }).ok,
    false
  );
});

test('applyCoinDeltaTx enforces balance floor unless clampToZeroOnDebit is enabled', async () => {
  const queries: Array<{ sql: string; params: unknown[] }> = [];
  const fakeClient = {
    query: async (sql: string, params: unknown[] = []) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT coins_balance FROM users')) {
        return { rows: [{ coins_balance: 50 }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO coin_ledger')) {
        return { rows: [{ id: '1' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    }
  } as unknown as pg.PoolClient;

  await assert.rejects(
    () =>
      applyCoinDeltaTx(fakeClient, {
        userId: '00000000-0000-4000-8000-000000000001',
        delta: -80,
        reason: 'shield_debit'
      }),
    (err: { statusCode?: number; code?: string }) => err.statusCode === 400 && err.code === 'INSUFFICIENT_COINS'
  );

  const clawRes = await applyCoinDeltaTx(fakeClient, {
    userId: '00000000-0000-4000-8000-000000000001',
    delta: -120,
    reason: 'iap_refund_clawback',
    idempotencyKey: 'iap:refund:test_1',
    clampToZeroOnDebit: true
  });
  assert.equal(clawRes.applied, true);
  assert.equal(clawRes.balanceBefore, 50);
  assert.equal(clawRes.balanceAfter, 0);
  assert.equal(clawRes.actualDelta, -50);
  assert.equal(
    queries.some((q) => q.sql.includes('UPDATE users SET coins_balance') && q.params[1] === 0),
    true
  );
});

test('Stage 3 billing, store, season status, and admin/ban-appeal routes enforce auth & validation', async () => {
  const mockClient = {
    query: async (sql: string) => {
      if (sql.includes("key = 'season'")) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 0 };
    },
    release: () => {}
  };
  const mockPool = {
    query: async (sql: string) => {
      if (sql.includes('FROM store_decks')) {
        return { rows: [], rowCount: 0 };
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
    const iosCatalog = await app.inject({ method: 'GET', url: '/v1/billing/catalog?platform=ios' });
    assert.equal(iosCatalog.statusCode, 200);
    const items = iosCatalog.json().items as Array<{ sku: string; priceNtd: number }>;
    assert.equal(items.find((i) => i.sku === 'lzhcard_coins_120')?.priceNtd, 33);

    const storeList = await app.inject({ method: 'GET', url: '/v1/store/decks' });
    assert.equal(storeList.statusCode, 200);
    assert.deepEqual(storeList.json().decks, []);

    const unauthBuy = await app.inject({
      method: 'POST',
      url: '/v1/store/buy-deck',
      payload: { deckId: 'abc' }
    });
    assert.equal(unauthBuy.statusCode, 401);

    const unauthPurchases = await app.inject({
      method: 'GET',
      url: '/v1/store/purchases'
    });
    assert.equal(unauthPurchases.statusCode, 401);

    const unauthAdmin = await app.inject({
      method: 'GET',
      url: '/v1/admin/players'
    });
    assert.equal(unauthAdmin.statusCode, 401);

    // Crafted unsigned JWT attempting to spoof a banned user appeal must fail 401
    const spoofedToken = `${Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: '00000000-0000-4000-8000-000000000099' })
    ).toString('base64url')}.invalid_sig`;
    const spoofAppeal = await app.inject({
      method: 'POST',
      url: '/v1/ban/appeal',
      headers: { authorization: `Bearer ${spoofedToken}` },
      payload: { message: 'unban me' }
    });
    assert.equal(spoofAppeal.statusCode, 401);

    const seasonStatus = await app.inject({ method: 'GET', url: '/v1/season/status' });
    assert.equal(seasonStatus.statusCode, 200);
    assert.equal(seasonStatus.json().season.seasonNumber, 1);

    const stripeWebhook = await app.inject({
      method: 'POST',
      url: '/v1/billing/webhooks/stripe',
      payload: { type: 'charge.refunded' }
    });
    assert.equal(stripeWebhook.statusCode, 503);
  } finally {
    await app.close();
  }
});

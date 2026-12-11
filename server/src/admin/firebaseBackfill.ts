import type pg from 'pg';
import { initializeNewUserRecords } from '../auth/userProvisioning.js';

/**
 * 管理員面板「搜不到最新用戶」修正：
 * 新用戶在 Firebase 註冊後，若前端 exchange-firebase 失敗或從未觸發，PostgreSQL 內就不存在該用戶；
 * 另外 App 內修改的暱稱只寫入 Firestore，PG 仍是 Google 顯示名稱，導致用暱稱搜不到。
 * 本模組在伺服器端直接讀 Firebase Auth + Firestore publicProfiles 回補缺漏用戶與暱稱。
 * 需設定 GOOGLE_APPLICATION_CREDENTIALS（服務帳戶 JSON）；未設定時安全略過。
 */

export interface FirebaseBackfillResult {
  ok: boolean;
  available: boolean;
  created: number;
  linked: number;
  nicknamesUpdated: number;
  scanned: number;
  ranAt: number;
  error?: string;
}

let lastResult: FirebaseBackfillResult | null = null;
let inflight: Promise<FirebaseBackfillResult> | null = null;

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    String(process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim() ||
      String(process.env.FIREBASE_ADMIN_ENABLED || '').trim() === '1'
  );
}

export function getLastFirebaseBackfill(): FirebaseBackfillResult | null {
  return lastResult;
}

function normalizeNicknameKey(nick: string): string {
  return String(nick || '').trim().toLowerCase().replace(/\s+/g, '');
}

async function runBackfill(pool: pg.Pool): Promise<FirebaseBackfillResult> {
  const ranAt = Date.now();
  if (!isFirebaseAdminConfigured()) {
    return { ok: false, available: false, created: 0, linked: 0, nicknamesUpdated: 0, scanned: 0, ranAt };
  }

  // 動態載入，避免未安裝憑證的環境在啟動時就初始化 firebase-admin
  const { initFirebaseAdmin, listAllAuthUsers } = await import('../etl/firebaseSource.js');
  const fb = await initFirebaseAdmin();
  const authUsers = await listAllAuthUsers(fb.auth);

  const existingRes = await pool.query<{ id: string; firebase_uid: string | null; email: string | null }>(
    'SELECT id, firebase_uid, email FROM users'
  );
  const byUid = new Map<string, string>();
  const byEmailUnlinked = new Map<string, string>();
  const takenEmails = new Set<string>();
  for (const r of existingRes.rows) {
    if (r.firebase_uid) byUid.set(r.firebase_uid, r.id);
    if (r.email) {
      const e = r.email.toLowerCase();
      takenEmails.add(e);
      if (!r.firebase_uid) byEmailUnlinked.set(e, r.id);
    }
  }

  let created = 0;
  let linked = 0;

  for (const au of authUsers) {
    if (byUid.has(au.uid)) continue;
    const email = au.email ? au.email.toLowerCase() : '';

    // 1) 已有同 Email 但尚未綁定 Firebase UID 的帳號 → 直接綁定，避免產生重複空殼帳號
    const linkTarget = email ? byEmailUnlinked.get(email) : undefined;
    if (linkTarget) {
      await pool.query('UPDATE users SET firebase_uid = $2, updated_at = now() WHERE id = $1 AND firebase_uid IS NULL', [
        linkTarget,
        au.uid
      ]);
      byUid.set(au.uid, linkTarget);
      byEmailUnlinked.delete(email);
      linked += 1;
      continue;
    }

    // 2) 全新用戶 → 建立帳號（保留 Firebase 原始註冊時間，方便依「最新註冊」排序）
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const createdAt = au.metadata?.creationTime ? new Date(au.metadata.creationTime) : new Date();
      const ins = await client.query<{ id: string }>(
        `INSERT INTO users (firebase_uid, email, email_verified, role, created_at)
         VALUES ($1, $2, $3, 'user', $4)
         ON CONFLICT (firebase_uid) DO UPDATE SET updated_at = now()
         RETURNING id`,
        [au.uid, email && !takenEmails.has(email) ? email : null, Boolean(au.emailVerified), createdAt]
      );
      const userId = ins.rows[0].id;
      await initializeNewUserRecords(client, {
        userId,
        nickname: au.displayName || (email ? email.split('@')[0] : '學習者'),
        avatarUrl: au.photoURL || '',
        suffixHint: au.uid
      });
      await client.query('COMMIT');
      byUid.set(au.uid, userId);
      if (email) takenEmails.add(email);
      created += 1;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.warn('[firebaseBackfill] 建立用戶失敗', au.uid, (err as Error).message);
    } finally {
      client.release();
    }
  }

  // 3) 暱稱回補：App 內改的暱稱存在 Firestore publicProfiles / users 文件
  let nicknamesUpdated = 0;
  try {
    const profRes = await pool.query<{ user_id: string; nickname: string; nickname_lower: string; firebase_uid: string | null }>(
      `SELECT up.user_id, up.nickname, up.nickname_lower, u.firebase_uid
       FROM user_profiles up JOIN users u ON u.id = up.user_id
       WHERE u.firebase_uid IS NOT NULL AND u.deleted_at IS NULL`
    );
    const profByUid = new Map(profRes.rows.map((r) => [r.firebase_uid as string, r]));
    const takenLower = new Map(profRes.rows.map((r) => [r.nickname_lower, r.user_id]));

    const pubSnap = await fb.firestore.collection('publicProfiles').get();
    for (const doc of pubSnap.docs) {
      const data = doc.data() || {};
      const nick = String(data.nickname || '').trim().slice(0, 40);
      if (!nick) continue;
      const row = profByUid.get(doc.id);
      if (!row || row.nickname === nick) continue;
      const lower = normalizeNicknameKey(String(data.nicknameLower || nick));
      const owner = takenLower.get(lower);
      if (!lower || (owner && owner !== row.user_id)) continue;
      await pool.query(
        'UPDATE user_profiles SET nickname = $2, nickname_lower = $3, display_name = $2, updated_at = now() WHERE user_id = $1',
        [row.user_id, nick, lower]
      );
      takenLower.delete(row.nickname_lower);
      takenLower.set(lower, row.user_id);
      nicknamesUpdated += 1;
    }
  } catch (err) {
    console.warn('[firebaseBackfill] 暱稱回補略過：', (err as Error).message);
  }

  return { ok: true, available: true, created, linked, nicknamesUpdated, scanned: authUsers.length, ranAt };
}

/**
 * 執行回補（同時間只會跑一個；預設 2 分鐘內不重跑，force 可強制）。
 */
export async function backfillFirebaseUsers(
  pool: pg.Pool,
  opts: { force?: boolean; minIntervalMs?: number } = {}
): Promise<FirebaseBackfillResult> {
  const minInterval = opts.minIntervalMs ?? 2 * 60 * 1000;
  if (!opts.force && lastResult && Date.now() - lastResult.ranAt < minInterval) {
    return lastResult;
  }
  if (inflight) return inflight;
  inflight = runBackfill(pool)
    .catch((err: Error) => ({
      ok: false,
      available: isFirebaseAdminConfigured(),
      created: 0,
      linked: 0,
      nicknamesUpdated: 0,
      scanned: 0,
      ranAt: Date.now(),
      error: err.message || String(err)
    }))
    .then((res) => {
      lastResult = res;
      inflight = null;
      return res;
    });
  return inflight;
}

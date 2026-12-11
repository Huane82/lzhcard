import type pg from 'pg';

export type AiFeature = 'def_fill' | 'article_gen' | 'vision_ocr' | 'fast_refine';
export type MembershipTier =
  | 'free'
  | 'supporter_30'
  | 'supporter_90'
  | 'supporter_180'
  | 'teacher_class';

export const TIER_ORDER: MembershipTier[] = [
  'free',
  'supporter_30',
  'supporter_90',
  'supporter_180',
  'teacher_class'
];

export interface FeatureCounts {
  def_fill: number;
  article_gen: number;
  vision_ocr: number;
  fast_refine: number;
}

export const TIER_CONFIGS: Record<
  MembershipTier,
  { id: MembershipTier; priority: number; daily: FeatureCounts; monthly: FeatureCounts }
> = {
  free: {
    id: 'free',
    priority: 1,
    daily: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
    monthly: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 }
  },
  supporter_30: {
    id: 'supporter_30',
    priority: 2,
    daily: { def_fill: 40, article_gen: 5, vision_ocr: 5, fast_refine: 60 },
    monthly: { def_fill: 600, article_gen: 80, vision_ocr: 80, fast_refine: 800 }
  },
  supporter_90: {
    id: 'supporter_90',
    priority: 3,
    daily: { def_fill: 120, article_gen: 12, vision_ocr: 20, fast_refine: 250 },
    monthly: { def_fill: 1800, article_gen: 180, vision_ocr: 300, fast_refine: 3000 }
  },
  supporter_180: {
    id: 'supporter_180',
    priority: 4,
    daily: { def_fill: 300, article_gen: 25, vision_ocr: 50, fast_refine: 600 },
    monthly: { def_fill: 4500, article_gen: 400, vision_ocr: 750, fast_refine: 8000 }
  },
  teacher_class: {
    id: 'teacher_class',
    priority: 5,
    daily: { def_fill: 600, article_gen: 60, vision_ocr: 80, fast_refine: 1000 },
    monthly: { def_fill: 12000, article_gen: 1200, vision_ocr: 1500, fast_refine: 15000 }
  }
};

export const VALID_FEATURES: AiFeature[] = ['def_fill', 'article_gen', 'vision_ocr', 'fast_refine'];

export function normalizeFeatureName(raw: unknown, hasInlineMedia = false): AiFeature {
  const f = String(raw || '').trim().toLowerCase();
  if (f === 'vision_ocr' || f === 'ocr' || f === 'photo') return 'vision_ocr';
  if (f === 'article_gen' || f === 'article' || f === 'cloze' || f === 'reading' || f === 'translation_gen') {
    return 'article_gen';
  }
  if (f === 'fast_refine' || f === 'subtitle' || f === 'refine') return 'fast_refine';
  if (hasInlineMedia) return 'vision_ocr';
  return 'def_fill';
}

export function getTaiwanDateKeys(nowMs = Date.now()) {
  const utc8 = new Date(nowMs + 8 * 60 * 60 * 1000);
  const y = utc8.getUTCFullYear();
  const m = String(utc8.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc8.getUTCDate()).padStart(2, '0');
  return { dailyDate: `${y}-${m}-${d}`, monthlyKey: `${y}-${m}` };
}

function asTier(val: string | null | undefined): MembershipTier {
  const clean = String(val || 'free').trim() as MembershipTier;
  return TIER_ORDER.includes(clean) ? clean : 'free';
}

interface QuotaRow {
  role: string;
  mem_tier: string | null;
  mem_expires_at: Date | null;
  daily_date: string;
  monthly_key: string;
  daily_def_fill: number;
  daily_article_gen: number;
  daily_vision_ocr: number;
  daily_fast_refine: number;
  monthly_def_fill: number;
  monthly_article_gen: number;
  monthly_vision_ocr: number;
  monthly_fast_refine: number;
  trial_tier: string;
  trial_expires_at: Date | null;
  credit_def_fill: number;
  credit_article_gen: number;
  credit_vision_ocr: number;
  credit_fast_refine: number;
}

export interface QuotaSnapshot {
  isAdmin: boolean;
  tier: MembershipTier;
  priority: number;
  dailyDate: string;
  monthlyKey: string;
  daily: FeatureCounts;
  monthly: FeatureCounts;
  limits: { daily: FeatureCounts; monthly: FeatureCounts };
  credits: FeatureCounts;
  trialTier: MembershipTier;
  trialExpiresAt: number;
  remainingDaily: FeatureCounts;
  remainingMonthly: FeatureCounts;
}

function parseQuotaRow(row: QuotaRow, nowMs: number) {
  const isAdmin = row.role === 'admin';
  const { dailyDate, monthlyKey } = getTaiwanDateKeys(nowMs);

  let baseTier = asTier(row.mem_tier);
  const memExpMs = row.mem_expires_at ? row.mem_expires_at.getTime() : 0;
  if (baseTier !== 'free' && memExpMs > 0 && memExpMs <= nowMs) {
    baseTier = 'free';
  }

  let trialTier = asTier(row.trial_tier);
  const trialExpMs = row.trial_expires_at ? row.trial_expires_at.getTime() : 0;
  if (trialTier !== 'free' && (trialExpMs === 0 || trialExpMs <= nowMs)) {
    trialTier = 'free';
  }

  const effectiveTier: MembershipTier = isAdmin
    ? 'teacher_class'
    : TIER_ORDER[Math.max(TIER_ORDER.indexOf(baseTier), TIER_ORDER.indexOf(trialTier), 0)];

  const daily: FeatureCounts =
    row.daily_date === dailyDate
      ? {
          def_fill: row.daily_def_fill || 0,
          article_gen: row.daily_article_gen || 0,
          vision_ocr: row.daily_vision_ocr || 0,
          fast_refine: row.daily_fast_refine || 0
        }
      : { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };

  const monthly: FeatureCounts =
    row.monthly_key === monthlyKey
      ? {
          def_fill: row.monthly_def_fill || 0,
          article_gen: row.monthly_article_gen || 0,
          vision_ocr: row.monthly_vision_ocr || 0,
          fast_refine: row.monthly_fast_refine || 0
        }
      : { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };

  const credits: FeatureCounts = {
    def_fill: row.credit_def_fill || 0,
    article_gen: row.credit_article_gen || 0,
    vision_ocr: row.credit_vision_ocr || 0,
    fast_refine: row.credit_fast_refine || 0
  };

  const limits = isAdmin
    ? {
        daily: { def_fill: 999999, article_gen: 999999, vision_ocr: 999999, fast_refine: 999999 },
        monthly: { def_fill: 999999, article_gen: 999999, vision_ocr: 999999, fast_refine: 999999 }
      }
    : {
        daily: TIER_CONFIGS[effectiveTier].daily,
        monthly: TIER_CONFIGS[effectiveTier].monthly
      };

  const remainingDaily: FeatureCounts = { ...limits.daily };
  const remainingMonthly: FeatureCounts = { ...limits.monthly };
  for (const f of VALID_FEATURES) {
    if (isAdmin) {
      remainingDaily[f] = 999999;
      remainingMonthly[f] = 999999;
    } else {
      remainingDaily[f] = Math.max(0, limits.daily[f] - daily[f]) + credits[f];
      remainingMonthly[f] = Math.max(0, limits.monthly[f] - monthly[f]) + credits[f];
    }
  }

  return {
    snapshot: {
      isAdmin,
      tier: effectiveTier,
      priority: isAdmin ? 5 : TIER_CONFIGS[effectiveTier].priority,
      dailyDate,
      monthlyKey,
      daily,
      monthly,
      limits,
      credits,
      trialTier,
      trialExpiresAt: trialTier !== 'free' ? trialExpMs : 0,
      remainingDaily,
      remainingMonthly
    } satisfies QuotaSnapshot
  };
}

export function buildGuestQuotaSnapshot(nowMs = Date.now()): QuotaSnapshot {
  const { dailyDate, monthlyKey } = getTaiwanDateKeys(nowMs);
  const zero: FeatureCounts = { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };
  return {
    isAdmin: false,
    tier: 'free',
    priority: 1,
    dailyDate,
    monthlyKey,
    daily: { ...zero },
    monthly: { ...zero },
    limits: { daily: { ...zero }, monthly: { ...zero } },
    credits: { ...zero },
    trialTier: 'free',
    trialExpiresAt: 0,
    remainingDaily: { ...zero },
    remainingMonthly: { ...zero }
  };
}

async function persistQuotaState(
  client: pg.PoolClient,
  userId: string,
  snap: QuotaSnapshot
): Promise<void> {
  await client.query(
    `INSERT INTO user_ai_quotas (
       user_id, daily_date, monthly_key,
       daily_def_fill, daily_article_gen, daily_vision_ocr, daily_fast_refine,
       monthly_def_fill, monthly_article_gen, monthly_vision_ocr, monthly_fast_refine,
       credit_def_fill, credit_article_gen, credit_vision_ocr, credit_fast_refine,
       updated_at
     ) VALUES (
       $1, $2, $3,
       $4, $5, $6, $7,
       $8, $9, $10, $11,
       $12, $13, $14, $15,
       now()
     )
     ON CONFLICT (user_id) DO UPDATE SET
       daily_date = EXCLUDED.daily_date,
       monthly_key = EXCLUDED.monthly_key,
       daily_def_fill = EXCLUDED.daily_def_fill,
       daily_article_gen = EXCLUDED.daily_article_gen,
       daily_vision_ocr = EXCLUDED.daily_vision_ocr,
       daily_fast_refine = EXCLUDED.daily_fast_refine,
       monthly_def_fill = EXCLUDED.monthly_def_fill,
       monthly_article_gen = EXCLUDED.monthly_article_gen,
       monthly_vision_ocr = EXCLUDED.monthly_vision_ocr,
       monthly_fast_refine = EXCLUDED.monthly_fast_refine,
       credit_def_fill = EXCLUDED.credit_def_fill,
       credit_article_gen = EXCLUDED.credit_article_gen,
       credit_vision_ocr = EXCLUDED.credit_vision_ocr,
       credit_fast_refine = EXCLUDED.credit_fast_refine,
       updated_at = now()`,
    [
      userId,
      snap.dailyDate,
      snap.monthlyKey,
      snap.daily.def_fill,
      snap.daily.article_gen,
      snap.daily.vision_ocr,
      snap.daily.fast_refine,
      snap.monthly.def_fill,
      snap.monthly.article_gen,
      snap.monthly.vision_ocr,
      snap.monthly.fast_refine,
      snap.credits.def_fill,
      snap.credits.article_gen,
      snap.credits.vision_ocr,
      snap.credits.fast_refine
    ]
  );
}

async function loadLockedQuotaRow(client: pg.PoolClient, userId: string): Promise<QuotaRow | null> {
  await client.query('INSERT INTO user_ai_quotas (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [
    userId
  ]);
  const res = await client.query<QuotaRow>(
    `SELECT u.role, um.tier AS mem_tier, um.expires_at AS mem_expires_at,
            q.daily_date, q.monthly_key,
            q.daily_def_fill, q.daily_article_gen, q.daily_vision_ocr, q.daily_fast_refine,
            q.monthly_def_fill, q.monthly_article_gen, q.monthly_vision_ocr, q.monthly_fast_refine,
            q.trial_tier, q.trial_expires_at,
            q.credit_def_fill, q.credit_article_gen, q.credit_vision_ocr, q.credit_fast_refine
     FROM users u
     LEFT JOIN user_memberships um ON um.user_id = u.id
     JOIN user_ai_quotas q ON q.user_id = u.id
     WHERE u.id = $1
     FOR UPDATE OF q`,
    [userId]
  );
  return res.rows[0] || null;
}

export async function buildQuotaSnapshotPayloadFromRow(
  client: pg.Pool | pg.PoolClient,
  userId: string,
  nowMs = Date.now()
): Promise<QuotaSnapshot> {
  const res = await client.query<QuotaRow>(
    `SELECT u.role, um.tier AS mem_tier, um.expires_at AS mem_expires_at,
            COALESCE(q.daily_date, '') AS daily_date, COALESCE(q.monthly_key, '') AS monthly_key,
            COALESCE(q.daily_def_fill, 0) AS daily_def_fill,
            COALESCE(q.daily_article_gen, 0) AS daily_article_gen,
            COALESCE(q.daily_vision_ocr, 0) AS daily_vision_ocr,
            COALESCE(q.daily_fast_refine, 0) AS daily_fast_refine,
            COALESCE(q.monthly_def_fill, 0) AS monthly_def_fill,
            COALESCE(q.monthly_article_gen, 0) AS monthly_article_gen,
            COALESCE(q.monthly_vision_ocr, 0) AS monthly_vision_ocr,
            COALESCE(q.monthly_fast_refine, 0) AS monthly_fast_refine,
            COALESCE(q.trial_tier, 'free') AS trial_tier, q.trial_expires_at,
            COALESCE(q.credit_def_fill, 0) AS credit_def_fill,
            COALESCE(q.credit_article_gen, 0) AS credit_article_gen,
            COALESCE(q.credit_vision_ocr, 0) AS credit_vision_ocr,
            COALESCE(q.credit_fast_refine, 0) AS credit_fast_refine
     FROM users u
     LEFT JOIN user_memberships um ON um.user_id = u.id
     LEFT JOIN user_ai_quotas q ON q.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );
  const row = res.rows[0];
  if (!row) return buildGuestQuotaSnapshot(nowMs);
  return parseQuotaRow(row, nowMs).snapshot;
}

export async function getQuotaStatusPg(
  pool: pg.Pool,
  userId: string,
  nowMs = Date.now()
): Promise<QuotaSnapshot> {
  return buildQuotaSnapshotPayloadFromRow(pool, userId, nowMs);
}

export async function authorizeAndConsumeQuotaPg(
  pool: pg.Pool,
  userId: string,
  feature: AiFeature,
  classGroupId = '',
  nowMs = Date.now()
): Promise<
  | {
      allowed: true;
      priority: number;
      tier: MembershipTier;
      consumeFrom: 'admin' | 'tier' | 'credit' | 'teacher_class';
      snapshot: QuotaSnapshot;
      classroomSponsor?: QuotaSnapshot;
    }
  | {
      allowed: false;
      tier: MembershipTier;
      reason: string;
      snapshot: QuotaSnapshot;
    }
> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const row = await loadLockedQuotaRow(client, userId);
    if (!row) {
      await client.query('ROLLBACK');
      const guest = buildGuestQuotaSnapshot(nowMs);
      return { allowed: false, tier: 'free', reason: '請先登入後使用雲端 AI 功能', snapshot: guest };
    }

    const { snapshot } = parseQuotaRow(row, nowMs);
    if (snapshot.isAdmin) {
      await client.query('COMMIT');
      return {
        allowed: true,
        priority: 5,
        tier: 'teacher_class',
        consumeFrom: 'admin',
        snapshot
      };
    }

    const dUsed = snapshot.daily[feature];
    const mUsed = snapshot.monthly[feature];
    const dLim = snapshot.limits.daily[feature];
    const mLim = snapshot.limits.monthly[feature];
    const creditAvail = snapshot.credits[feature];

    if (dUsed < dLim && mUsed < mLim) {
      snapshot.daily[feature] = dUsed + 1;
      snapshot.monthly[feature] = mUsed + 1;
      snapshot.remainingDaily[feature] = Math.max(0, dLim - snapshot.daily[feature]) + creditAvail;
      snapshot.remainingMonthly[feature] = Math.max(0, mLim - snapshot.monthly[feature]) + creditAvail;
      await persistQuotaState(client, userId, snapshot);
      await client.query('COMMIT');
      return {
        allowed: true,
        priority: snapshot.priority,
        tier: snapshot.tier,
        consumeFrom: 'tier',
        snapshot
      };
    }

    if (creditAvail > 0) {
      snapshot.credits[feature] = creditAvail - 1;
      snapshot.remainingDaily[feature] = Math.max(0, dLim - dUsed) + snapshot.credits[feature];
      snapshot.remainingMonthly[feature] = Math.max(0, mLim - mUsed) + snapshot.credits[feature];
      await persistQuotaState(client, userId, snapshot);
      await client.query('COMMIT');
      return {
        allowed: true,
        priority: snapshot.priority,
        tier: snapshot.tier,
        consumeFrom: 'credit',
        snapshot
      };
    }

    // Classroom teacher sponsorship fallback (strict 50-member ceiling)
    const cleanGroup = classGroupId.trim();
    if (cleanGroup) {
      const threadRes = await client.query<{
        id: string;
        owner_user_id: string | null;
        teacher_mode: boolean;
        max_members: number;
      }>(
        `SELECT id, owner_user_id, teacher_mode, max_members
         FROM chat_threads
         WHERE (id::text = $1 OR legacy_rtdb_id = $1)
         LIMIT 1`,
        [cleanGroup]
      );
      const thread = threadRes.rows[0];
      if (!thread || !thread.teacher_mode || !thread.owner_user_id) {
        await client.query('ROLLBACK');
        return {
          allowed: false,
          tier: snapshot.tier,
          reason: '此群組未啟用班級教師方案，無法共享老師 AI 配額',
          snapshot
        };
      }

      const memberRes = await client.query<{ cnt: string; is_member: boolean }>(
        `SELECT COUNT(*)::text AS cnt,
                BOOL_OR(user_id = $2) AS is_member
         FROM chat_members
         WHERE thread_id = $1`,
        [thread.id, userId]
      );
      const memberCount = Number(memberRes.rows[0]?.cnt || 0);
      const isMember = Boolean(memberRes.rows[0]?.is_member);
      if (!isMember) {
        await client.query('ROLLBACK');
        return {
          allowed: false,
          tier: snapshot.tier,
          reason: '您不在此班級群組名單內，無法使用班級 AI 額度',
          snapshot
        };
      }
      if (memberCount > Math.min(50, thread.max_members || 50)) {
        await client.query('ROLLBACK');
        return {
          allowed: false,
          tier: snapshot.tier,
          reason: '班級人數已超過 50 人上限，請老師調整名單後再試',
          snapshot
        };
      }

      const ownerRow = await loadLockedQuotaRow(client, thread.owner_user_id);
      if (!ownerRow) {
        await client.query('ROLLBACK');
        return { allowed: false, tier: snapshot.tier, reason: '找不到班級教師資料', snapshot };
      }
      const { snapshot: ownerSnap } = parseQuotaRow(ownerRow, nowMs);
      if (!ownerSnap.isAdmin && ownerSnap.tier !== 'teacher_class') {
        await client.query('ROLLBACK');
        return {
          allowed: false,
          tier: snapshot.tier,
          reason: '班級老師尚未開通「班級教師方案（NT$490/月）」或方案已到期',
          snapshot
        };
      }

      if (!ownerSnap.isAdmin) {
        const odUsed = ownerSnap.daily[feature];
        const omUsed = ownerSnap.monthly[feature];
        const odLim = ownerSnap.limits.daily[feature];
        const omLim = ownerSnap.limits.monthly[feature];
        const oCredit = ownerSnap.credits[feature];
        if (odUsed < odLim && omUsed < omLim) {
          ownerSnap.daily[feature] = odUsed + 1;
          ownerSnap.monthly[feature] = omUsed + 1;
          ownerSnap.remainingDaily[feature] = Math.max(0, odLim - ownerSnap.daily[feature]) + oCredit;
          ownerSnap.remainingMonthly[feature] = Math.max(0, omLim - ownerSnap.monthly[feature]) + oCredit;
          await persistQuotaState(client, thread.owner_user_id, ownerSnap);
        } else if (oCredit > 0) {
          ownerSnap.credits[feature] = oCredit - 1;
          await persistQuotaState(client, thread.owner_user_id, ownerSnap);
        } else {
          await client.query('ROLLBACK');
          return {
            allowed: false,
            tier: snapshot.tier,
            reason: `老師「班級教師方案」的「${feature}」配額已用畢 (${omUsed}/${omLim})`,
            snapshot
          };
        }
      }

      await client.query('COMMIT');
      return {
        allowed: true,
        priority: ownerSnap.priority,
        tier: 'teacher_class',
        consumeFrom: 'teacher_class',
        snapshot,
        classroomSponsor: ownerSnap
      };
    }

    await client.query('ROLLBACK');
    const reason =
      dLim === 0
        ? '目前「免費方案」未包含雲端 AI 配額（核心單字卡與離線翻譯仍永久免費）。請開通會員方案、用商店金幣兌換，或加入老師的班級群組！'
        : mUsed >= mLim
          ? `本月「${feature}」AI 配額已用畢 (${mUsed}/${mLim})，可升級方案或以金幣兌換補充包`
          : `今日「${feature}」AI 配額已用畢 (${dUsed}/${dLim})，明日重置，或以金幣兌換補充包`;
    return { allowed: false, tier: snapshot.tier, reason, snapshot };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

import type pg from 'pg';
import { sanitizeJsonValue } from '../etl/normalizers.js';

export type CoinLedgerReason =
  | 'legacy_opening_balance'
  | 'iap_grant'
  | 'store_purchase_debit'
  | 'store_royalty_credit'
  | 'coin_redeem_debit'
  | 'cosmetic_debit'
  | 'shield_debit'
  | 'admin_adjust'
  | 'iap_refund_clawback'
  | 'quest_or_game_reward';

export interface CoinDeltaParams {
  userId: string;
  delta: number;
  reason: CoinLedgerReason;
  refType?: string;
  refId?: string;
  idempotencyKey?: string | null;
  actorUserId?: string | null;
  metadata?: Record<string, unknown>;
  /** When clawing back refunded coins, clamp debit so balance never goes below 0. */
  clampToZeroOnDebit?: boolean;
}

export interface CoinDeltaResult {
  applied: boolean;
  duplicate: boolean;
  balanceBefore: number;
  balanceAfter: number;
  actualDelta: number;
}

/**
 * Atomically updates `users.coins_balance` and appends an immutable `coin_ledger` row
 * inside the caller's PostgreSQL transaction.
 */
export async function applyCoinDeltaTx(
  client: pg.PoolClient,
  params: CoinDeltaParams
): Promise<CoinDeltaResult> {
  const userRes = await client.query<{ coins_balance: number }>(
    `SELECT coins_balance FROM users WHERE id = $1 FOR UPDATE`,
    [params.userId]
  );
  if (!userRes.rows[0]) {
    throw Object.assign(new Error('找不到使用者帳戶'), { statusCode: 404, code: 'USER_NOT_FOUND' });
  }

  const balanceBefore = Math.max(0, Math.trunc(Number(userRes.rows[0].coins_balance) || 0));
  let actualDelta = Math.trunc(Number(params.delta) || 0);

  if (actualDelta === 0) {
    return {
      applied: false,
      duplicate: false,
      balanceBefore,
      balanceAfter: balanceBefore,
      actualDelta: 0
    };
  }

  if (actualDelta < 0 && balanceBefore + actualDelta < 0) {
    if (params.clampToZeroOnDebit) {
      actualDelta = -balanceBefore;
    } else {
      throw Object.assign(
        new Error(`金幣不足！需要 ${Math.abs(actualDelta)} 金幣，您目前共有 ${balanceBefore} 金幣`),
        { statusCode: 400, code: 'INSUFFICIENT_COINS' }
      );
    }
  }

  if (actualDelta === 0) {
    return {
      applied: false,
      duplicate: false,
      balanceBefore,
      balanceAfter: balanceBefore,
      actualDelta: 0
    };
  }

  const balanceAfter = balanceBefore + actualDelta;
  const metaJson = JSON.stringify(
    sanitizeJsonValue({
      ...(params.metadata || {}),
      requestedDelta: Math.trunc(Number(params.delta) || 0)
    }) || {}
  );

  let inserted = false;
  if (params.idempotencyKey) {
    const ins = await client.query<{ id: string }>(
      `INSERT INTO coin_ledger (
         user_id, delta, balance_after, reason, ref_type, ref_id,
         idempotency_key, actor_user_id, metadata
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id::text`,
      [
        params.userId,
        actualDelta,
        balanceAfter,
        params.reason,
        params.refType || '',
        params.refId || '',
        params.idempotencyKey,
        params.actorUserId || null,
        metaJson
      ]
    );
    inserted = (ins.rowCount || 0) > 0;
    if (!inserted) {
      return {
        applied: false,
        duplicate: true,
        balanceBefore,
        balanceAfter: balanceBefore,
        actualDelta: 0
      };
    }
  } else {
    await client.query(
      `INSERT INTO coin_ledger (
         user_id, delta, balance_after, reason, ref_type, ref_id,
         actor_user_id, metadata
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        params.userId,
        actualDelta,
        balanceAfter,
        params.reason,
        params.refType || '',
        params.refId || '',
        params.actorUserId || null,
        metaJson
      ]
    );
    inserted = true;
  }

  if (inserted) {
    await client.query(
      `UPDATE users SET coins_balance = $2, updated_at = now() WHERE id = $1`,
      [params.userId, balanceAfter]
    );
  }

  return {
    applied: true,
    duplicate: false,
    balanceBefore,
    balanceAfter,
    actualDelta
  };
}

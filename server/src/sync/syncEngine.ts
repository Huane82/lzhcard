import type pg from 'pg';
import {
  NormalizedCard,
  dedupeNormalizedCards,
  parseTimestampMs,
  sanitizeJsonValue
} from '../etl/normalizers.js';

export const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export interface TombstoneMap {
  decks: Record<string, number>;
  cards: Record<string, number>;
}

/**
 * Pure LWW + 90-day tombstone filter usable by both unit tests and DB sync transactions.
 */
export function filterIncomingCardsByTombstones(
  cards: NormalizedCard[],
  deckTombstones: Map<string, number>,
  cardTombstones: Map<string, number>,
  nowMs = Date.now()
): { accepted: NormalizedCard[]; suppressedIds: string[] } {
  const accepted: NormalizedCard[] = [];
  const suppressedIds: string[] = [];
  const cutoff = nowMs - TOMBSTONE_TTL_MS;

  for (const card of cards) {
    const deckDelMs = deckTombstones.get(card.clientDeckId) || 0;
    const cardDelMs = cardTombstones.get(card.clientCardId) || 0;
    const activeTombstoneMs = Math.max(
      deckDelMs > cutoff ? deckDelMs : 0,
      cardDelMs > cutoff ? cardDelMs : 0
    );

    if (activeTombstoneMs > 0 && card.updatedAtMs <= activeTombstoneMs) {
      suppressedIds.push(card.clientCardId);
      continue;
    }
    accepted.push(card);
  }

  return { accepted, suppressedIds };
}

export interface SyncDeltaInput {
  cards?: Array<Record<string, unknown>>;
  deletedDecks?: Record<string, unknown>;
  deletedCards?: Record<string, unknown>;
  deletedChunkIds?: string[];
  deckManifest?: Record<string, Record<string, unknown>>;
  sinceUpdatedAtMs?: number;
}

export async function applyDeckAndCardDelta(
  client: pg.PoolClient,
  userId: string,
  input: SyncDeltaInput,
  nowMs = Date.now()
) {
  let tombstonesWritten = 0;
  let cardsUpserted = 0;
  let decksUpserted = 0;

  // 1. Upsert incoming tombstones & purge shadowed entities
  const upsertTombstoneMap = async (
    entityType: 'deck' | 'card',
    rawMap: Record<string, unknown> | undefined
  ) => {
    if (!rawMap || typeof rawMap !== 'object') return;
    for (const [eidRaw, tsRaw] of Object.entries(rawMap)) {
      const eid = String(eidRaw || '').trim().slice(0, 128);
      const delMs = parseTimestampMs(tsRaw) || nowMs;
      if (!eid || delMs <= 0) continue;
      const expiresAt = new Date(delMs + TOMBSTONE_TTL_MS);

      await client.query(
        `INSERT INTO sync_tombstones (user_id, entity_type, client_entity_id, deleted_at_ms, expires_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, entity_type, client_entity_id) DO UPDATE SET
           deleted_at_ms = GREATEST(sync_tombstones.deleted_at_ms, EXCLUDED.deleted_at_ms),
           expires_at = GREATEST(sync_tombstones.expires_at, EXCLUDED.expires_at)`,
        [userId, entityType, eid, delMs, expiresAt]
      );
      tombstonesWritten += 1;

      if (entityType === 'card') {
        await client.query(
          `DELETE FROM word_cards
           WHERE user_id = $1 AND client_card_id = $2 AND updated_at_ms <= $3`,
          [userId, eid, delMs]
        );
      } else {
        await client.query(
          `DELETE FROM word_cards
           WHERE user_id = $1 AND client_deck_id = $2 AND updated_at_ms <= $3`,
          [userId, eid, delMs]
        );
        await client.query(
          `DELETE FROM decks d
           WHERE d.user_id = $1 AND d.client_deck_id = $2
             AND NOT EXISTS (SELECT 1 FROM word_cards wc WHERE wc.deck_id = d.id)`,
          [userId, eid]
        );
      }
    }
  };

  await upsertTombstoneMap('deck', input.deletedDecks);
  await upsertTombstoneMap('card', input.deletedCards);

  if (Array.isArray(input.deletedChunkIds)) {
    const chunkTombMap: Record<string, number> = {};
    for (const did of input.deletedChunkIds) {
      const clean = String(did || '').trim();
      if (clean && /^[A-Za-z0-9_-]{1,128}$/.test(clean)) {
        chunkTombMap[clean] = nowMs;
      }
    }
    await upsertTombstoneMap('deck', chunkTombMap);
  }

  // 2. Load active 90-day tombstones for this user
  const activeTombRes = await client.query<{
    entity_type: 'deck' | 'card';
    client_entity_id: string;
    deleted_at_ms: string;
  }>(
    `SELECT entity_type, client_entity_id, deleted_at_ms::text
     FROM sync_tombstones
     WHERE user_id = $1 AND expires_at > now()`,
    [userId]
  );

  const deckTombs = new Map<string, number>();
  const cardTombs = new Map<string, number>();
  for (const row of activeTombRes.rows) {
    const ms = Number(row.deleted_at_ms) || 0;
    if (row.entity_type === 'deck') deckTombs.set(row.client_entity_id, ms);
    else cardTombs.set(row.client_entity_id, ms);
  }

  // 3. Canonicalize, dedupe, tombstone-filter, and LWW-upsert cards
  const incomingRaw = Array.isArray(input.cards) ? input.cards : [];
  const deduped = dedupeNormalizedCards(incomingRaw);
  const { accepted, suppressedIds } = filterIncomingCardsByTombstones(
    deduped,
    deckTombs,
    cardTombs,
    nowMs
  );

  const cardsByDeck = new Map<string, NormalizedCard[]>();
  for (const c of accepted) {
    const arr = cardsByDeck.get(c.clientDeckId) || [];
    arr.push(c);
    cardsByDeck.set(c.clientDeckId, arr);
  }

  const manifest = input.deckManifest || {};
  const deckIdMap = new Map<string, string>();

  for (const [clientDeckId, cards] of cardsByDeck.entries()) {
    const category = cards[0].category;
    const mInfo = manifest[clientDeckId] || {};
    const maxCardUpdated = cards.reduce((acc, c) => Math.max(acc, c.updatedAtMs), 0);

    const dRes = await client.query<{ id: string }>(
      `INSERT INTO decks (
         user_id, client_deck_id, category, deck_hash, card_count, updated_at_ms, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (user_id, client_deck_id) DO UPDATE SET
         category = EXCLUDED.category,
         deck_hash = CASE
           WHEN EXCLUDED.deck_hash <> '' THEN EXCLUDED.deck_hash
           ELSE decks.deck_hash
         END,
         updated_at_ms = GREATEST(decks.updated_at_ms, EXCLUDED.updated_at_ms),
         updated_at = now()
       RETURNING id`,
      [
        userId,
        clientDeckId,
        category,
        String(mInfo.hash || ''),
        cards.length,
        Math.max(maxCardUpdated, parseTimestampMs(mInfo.updatedAt))
      ]
    );
    deckIdMap.set(clientDeckId, dRes.rows[0].id);
    decksUpserted += 1;
  }

  for (const c of accepted) {
    const deckUuid = deckIdMap.get(c.clientDeckId);
    if (!deckUuid) continue;

    await client.query(
      `INSERT INTO word_cards (
         user_id, deck_id, client_card_id, client_deck_id, category, word,
         pos, phonetic, meaning, sentence, translation, lang,
         level, know_streak, fsrs_state, stability, difficulty, reps, lapses,
         last_review_ms, next_review_ms, free_level, free_streak,
         boss_wrong_count, last_boss_wrong_at_ms, diff_level, diff_level_manual,
         extra_fields, updated_at_ms, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11, $12,
         $13, $14, $15, $16, $17, $18, $19,
         $20, $21, $22, $23,
         $24, $25, $26, $27,
         $28::jsonb, $29, now()
       )
       ON CONFLICT (user_id, client_card_id) DO UPDATE SET
         deck_id = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.deck_id ELSE word_cards.deck_id END,
         client_deck_id = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.client_deck_id ELSE word_cards.client_deck_id END,
         category = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.category ELSE word_cards.category END,
         word = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.word ELSE word_cards.word END,
         pos = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms AND EXCLUDED.pos <> '' THEN EXCLUDED.pos ELSE word_cards.pos END,
         phonetic = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms AND EXCLUDED.phonetic <> '' THEN EXCLUDED.phonetic ELSE word_cards.phonetic END,
         meaning = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms AND EXCLUDED.meaning <> '' THEN EXCLUDED.meaning ELSE word_cards.meaning END,
         sentence = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms AND EXCLUDED.sentence <> '' THEN EXCLUDED.sentence ELSE word_cards.sentence END,
         translation = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms AND EXCLUDED.translation <> '' THEN EXCLUDED.translation ELSE word_cards.translation END,
         lang = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.lang ELSE word_cards.lang END,
         level = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.level ELSE word_cards.level END,
         know_streak = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.know_streak ELSE word_cards.know_streak END,
         fsrs_state = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.fsrs_state ELSE word_cards.fsrs_state END,
         stability = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.stability ELSE word_cards.stability END,
         difficulty = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.difficulty ELSE word_cards.difficulty END,
         reps = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.reps ELSE word_cards.reps END,
         lapses = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.lapses ELSE word_cards.lapses END,
         last_review_ms = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.last_review_ms ELSE word_cards.last_review_ms END,
         next_review_ms = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.next_review_ms ELSE word_cards.next_review_ms END,
         free_level = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.free_level ELSE word_cards.free_level END,
         free_streak = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.free_streak ELSE word_cards.free_streak END,
         boss_wrong_count = GREATEST(word_cards.boss_wrong_count, EXCLUDED.boss_wrong_count),
         last_boss_wrong_at_ms = GREATEST(word_cards.last_boss_wrong_at_ms, EXCLUDED.last_boss_wrong_at_ms),
         diff_level = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.diff_level ELSE word_cards.diff_level END,
         diff_level_manual = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.diff_level_manual ELSE word_cards.diff_level_manual END,
         extra_fields = CASE WHEN EXCLUDED.updated_at_ms >= word_cards.updated_at_ms THEN EXCLUDED.extra_fields ELSE word_cards.extra_fields END,
         updated_at_ms = GREATEST(word_cards.updated_at_ms, EXCLUDED.updated_at_ms),
         updated_at = now()`,
      [
        userId,
        deckUuid,
        c.clientCardId,
        c.clientDeckId,
        c.category,
        c.word,
        c.pos,
        c.phonetic,
        c.meaning,
        c.sentence,
        c.translation,
        c.lang,
        c.level,
        c.knowStreak,
        c.fsrsState,
        c.stability,
        c.difficulty,
        c.reps,
        c.lapses,
        c.lastReviewMs,
        c.nextReviewMs,
        c.freeLevel,
        c.freeStreak,
        c.bossWrongCount,
        c.lastBossWrongAtMs,
        c.diffLevel,
        c.diffLevelManual,
        JSON.stringify(sanitizeJsonValue(c.extraFields) || {}),
        c.updatedAtMs
      ]
    );
    cardsUpserted += 1;
  }

  // Recompute accurate card counts across decks
  await client.query(
    `UPDATE decks d
     SET card_count = sub.cnt,
         updated_at = now()
     FROM (
       SELECT deck_id, COUNT(*)::int AS cnt
       FROM word_cards
       WHERE user_id = $1
       GROUP BY deck_id
     ) sub
     WHERE d.id = sub.deck_id AND d.user_id = $1`,
    [userId]
  );

  const deletedDecksObj: Record<string, number> = {};
  for (const [k, v] of deckTombs.entries()) deletedDecksObj[k] = v;
  const deletedCardsObj: Record<string, number> = {};
  for (const [k, v] of cardTombs.entries()) deletedCardsObj[k] = v;

  // Fetch remote card delta newer than caller's watermark if requested
  let remoteCards: Array<Record<string, unknown>> = [];
  if (typeof input.sinceUpdatedAtMs === 'number' && input.sinceUpdatedAtMs >= 0) {
    const remoteRes = await client.query<{
      client_card_id: string;
      client_deck_id: string;
      category: string;
      word: string;
      pos: string;
      phonetic: string;
      meaning: string;
      sentence: string;
      translation: string;
      lang: string;
      level: number;
      know_streak: number;
      fsrs_state: number;
      stability: number;
      difficulty: number;
      reps: number;
      lapses: number;
      last_review_ms: string;
      next_review_ms: string;
      free_level: number;
      free_streak: number;
      boss_wrong_count: number;
      last_boss_wrong_at_ms: string;
      diff_level: number;
      diff_level_manual: boolean;
      extra_fields: Record<string, unknown>;
      updated_at_ms: string;
    }>(
      `SELECT * FROM word_cards WHERE user_id = $1 AND updated_at_ms > $2 ORDER BY updated_at_ms ASC`,
      [userId, input.sinceUpdatedAtMs]
    );
    remoteCards = remoteRes.rows.map((r) => ({
      ...(r.extra_fields || {}),
      id: r.client_card_id,
      deckId: r.client_deck_id,
      category: r.category,
      word: r.word,
      pos: r.pos,
      phonetic: r.phonetic,
      meaning: r.meaning,
      sentence: r.sentence,
      translation: r.translation,
      lang: r.lang,
      level: r.level,
      knowStreak: r.know_streak,
      state: r.fsrs_state,
      stability: r.stability,
      difficulty: r.difficulty,
      reps: r.reps,
      lapses: r.lapses,
      lastReview: Number(r.last_review_ms) || 0,
      nextReview: Number(r.next_review_ms) || 0,
      freeLevel: r.free_level,
      freeStreak: r.free_streak,
      bossWrongCount: r.boss_wrong_count,
      lastBossWrongAt: Number(r.last_boss_wrong_at_ms) || 0,
      diffLevel: r.diff_level,
      diffLevelManual: r.diff_level_manual,
      updatedAt: Number(r.updated_at_ms) || 0
    }));
  }

  return {
    decksUpserted,
    cardsUpserted,
    tombstonesWritten,
    suppressedCount: suppressedIds.length,
    deletedDecks: deletedDecksObj,
    deletedCards: deletedCardsObj,
    remoteCards,
    syncedAt: nowMs
  };
}

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface DictionaryRoutesDeps {
  pool: pg.Pool;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const COMMUNITY_PROMOTE_THRESHOLD = 10;

const submitSchema = z.object({
  word: z.string().trim().min(1).max(80),
  lang: z.enum(['en', 'ja', 'zh']).default('en'),
  pos: z.string().trim().max(40).optional().default(''),
  phonetic: z.string().trim().max(80).optional().default(''),
  meaning: z.string().trim().min(1).max(300),
  sentence: z.string().trim().max(500).optional().default(''),
  translation: z.string().trim().max(500).optional().default('')
});

function normalizeWord(word: string): string {
  return String(word || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function registerDictionaryRoutes(app: FastifyInstance, deps: DictionaryRoutesDeps) {
  const { pool, authMiddleware } = deps;

  // 1. 免費查詢共享／社群辭典（0 AI 額度）
  app.get('/v1/dictionary/lookup', async (req: FastifyRequest, reply: FastifyReply) => {
    const query = (req.query || {}) as Record<string, unknown>;
    const rawWord = String(query.word || '').trim();
    const lang = String(query.lang || 'en').trim().toLowerCase() === 'ja' ? 'ja' : 'en';
    const wordNorm = normalizeWord(rawWord);
    if (!wordNorm) {
      return reply.code(400).send({ ok: false, error: '缺少單字參數' });
    }

    const res = await pool.query<{
      word: string;
      lang: string;
      pos: string;
      phonetic: string;
      meaning: string;
      sentence: string;
      translation: string;
      level: string;
      tags: string[];
      source: string;
      contributor_count: number;
    }>(
      `SELECT word, lang, pos, phonetic, meaning, sentence, translation, level, tags, source, contributor_count
       FROM shared_dictionary
       WHERE word_norm = $1 AND lang = $2
       LIMIT 1`,
      [wordNorm, lang]
    );

    const row = res.rows[0];
    if (!row) {
      return reply.send({ ok: true, found: false, entry: null });
    }
    return reply.send({
      ok: true,
      found: true,
      entry: {
        word: row.word,
        lang: row.lang,
        pos: row.pos,
        phonetic: row.phonetic,
        meaning: row.meaning,
        sentence: row.sentence,
        translation: row.translation,
        level: row.level,
        tags: row.tags || [],
        source: row.source,
        contributorCount: row.contributor_count
      }
    });
  });

  // 2. 社群提交自填單字；滿 10 名不同玩家填入同一單字 → 自動收錄進 shared_dictionary
  app.post(
    '/v1/dictionary/submit',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const parsed = submitSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '單字格式不正確' });
      }
      const userId = req.authUser!.userId;
      const d = parsed.data;
      const wordNorm = normalizeWord(d.word);

      // 若已收錄在共享辭典則無需再重複計數
      const already = await pool.query<{ id: number }>(
        'SELECT id FROM shared_dictionary WHERE word_norm = $1 AND lang = $2 LIMIT 1',
        [wordNorm, d.lang]
      );
      if ((already.rowCount || 0) > 0) {
        return reply.send({ ok: true, alreadyInDictionary: true, promoted: false });
      }

      await pool.query(
        `INSERT INTO dictionary_submissions (word, word_norm, lang, user_id, pos, phonetic, meaning, sentence, translation)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (word_norm, lang, user_id) DO UPDATE SET
           pos = EXCLUDED.pos,
           phonetic = EXCLUDED.phonetic,
           meaning = EXCLUDED.meaning,
           sentence = EXCLUDED.sentence,
           translation = EXCLUDED.translation,
           updated_at = now()`,
        [d.word, wordNorm, d.lang, userId, d.pos, d.phonetic, d.meaning, d.sentence, d.translation]
      );

      const cntRes = await pool.query<{ cnt: string }>(
        'SELECT COUNT(DISTINCT user_id)::text AS cnt FROM dictionary_submissions WHERE word_norm = $1 AND lang = $2',
        [wordNorm, d.lang]
      );
      const distinctUsers = Number(cntRes.rows[0]?.cnt || 0);
      let promoted = false;

      if (distinctUsers >= COMMUNITY_PROMOTE_THRESHOLD) {
        // 挑選出最多玩家一致採用且含完整例句的共識版本
        const bestRes = await pool.query<{
          word: string;
          pos: string;
          phonetic: string;
          meaning: string;
          sentence: string;
          translation: string;
        }>(
          `SELECT word, pos, phonetic, meaning, sentence, translation
           FROM dictionary_submissions
           WHERE word_norm = $1 AND lang = $2
           GROUP BY word, pos, phonetic, meaning, sentence, translation
           ORDER BY
             COUNT(*) DESC,
             (CASE WHEN sentence <> '' AND translation <> '' THEN 1 ELSE 0 END) DESC,
             LENGTH(meaning) DESC
           LIMIT 1`,
          [wordNorm, d.lang]
        );
        const best = bestRes.rows[0];
        if (best) {
          await pool.query(
            `INSERT INTO shared_dictionary (
               word, word_norm, lang, pos, phonetic, meaning, sentence, translation, tags, source, contributor_count
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '["community"]'::jsonb, 'community_10plus', $9)
             ON CONFLICT (word_norm, lang) DO UPDATE SET
               contributor_count = GREATEST(shared_dictionary.contributor_count, EXCLUDED.contributor_count),
               updated_at = now()`,
            [
              best.word,
              wordNorm,
              d.lang,
              best.pos,
              best.phonetic,
              best.meaning,
              best.sentence,
              best.translation,
              distinctUsers
            ]
          );
          promoted = true;
        }
      }

      return reply.send({
        ok: true,
        distinctUsers,
        threshold: COMMUNITY_PROMOTE_THRESHOLD,
        promoted
      });
    }
  );

  // 3. 社群辭典統計摘要
  app.get('/v1/dictionary/stats', async () => {
    const res = await pool.query<{ total: string; community: string }>(
      `SELECT
         COUNT(*)::text AS total,
         COUNT(*) FILTER (WHERE source = 'community_10plus')::text AS community
       FROM shared_dictionary`
    );
    return {
      ok: true,
      totalShared: Number(res.rows[0]?.total || 0),
      communityPromoted: Number(res.rows[0]?.community || 0),
      threshold: COMMUNITY_PROMOTE_THRESHOLD
    };
  });
}

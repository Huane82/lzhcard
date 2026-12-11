import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { ensureUniqueNicknameLower } from '../auth/userProvisioning.js';
import { parseTimestampMs, sanitizeJsonValue, toFiniteInt } from '../etl/normalizers.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';
import { applyDeckAndCardDelta } from '../sync/syncEngine.js';

export interface SyncRoutesDeps {
  pool: pg.Pool;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

const profilePatchSchema = z.object({
  nickname: z.string().trim().min(1).max(40).optional(),
  bio: z.string().max(500).optional(),
  avatarUrl: z.string().max(1024).optional(),
  privacyHideStatus: z.boolean().optional(),
  privacy: z
    .object({
      isStatsPublic: z.boolean().optional(),
      hideOnLeaderboard: z.boolean().optional()
    })
    .optional(),
  cosmetics: z
    .object({
      frame: z.string().max(64).optional(),
      banner: z.string().max(64).optional(),
      title: z.string().max(64).optional()
    })
    .optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  selectedCategories: z.array(z.string()).max(200).optional(),
  customCategories: z.array(z.string()).max(200).optional(),
  chatPrefs: z.record(z.string(), z.unknown()).optional(),
  progression: z
    .object({
      xp: z.number().int().min(0).optional(),
      level: z.number().int().min(1).optional(),
      streakDays: z.number().int().min(0).optional(),
      streakShields: z.number().int().min(0).max(3).optional(),
      lastActiveDate: z.string().max(32).optional()
    })
    .optional(),
  quizScore: z
    .object({
      correct: z.number().int().min(0).optional(),
      total: z.number().int().min(0).optional(),
      updatedAt: z.number().int().min(0).optional()
    })
    .optional(),
  dailyActivity: z.record(z.string(), z.unknown()).optional()
});

async function applySafeMetaPatch(
  client: pg.PoolClient,
  userId: string,
  meta: Record<string, unknown>
): Promise<void> {
  if (meta.settings && typeof meta.settings === 'object') {
    const s = meta.settings as Record<string, unknown>;
    await client.query(
      `UPDATE user_settings
       SET native_lang = COALESCE($2, native_lang),
           target_lang = COALESCE($3, target_lang),
           display_mode = COALESCE($4, display_mode),
           phonetic_pos = COALESCE($5, phonetic_pos),
           theme = COALESCE($6, theme),
           study_mode = COALESCE($7, study_mode),
           auto_play_audio = COALESCE($8, auto_play_audio),
           show_sentence_front = COALESCE($9, show_sentence_front),
           show_morphemes = COALESCE($10, show_morphemes),
           onboarding_completed = COALESCE($11, onboarding_completed),
           onboarding_v2_done = COALESCE($12, onboarding_v2_done),
           extra_settings = extra_settings || $13::jsonb,
           updated_at = now()
       WHERE user_id = $1`,
      [
        userId,
        typeof s.nativeLang === 'string' ? s.nativeLang : null,
        typeof s.targetLang === 'string' ? s.targetLang : null,
        typeof s.displayMode === 'string' ? s.displayMode : null,
        typeof s.phoneticPos === 'string' ? s.phoneticPos : null,
        typeof s.theme === 'string' ? s.theme : null,
        s.studyMode === 'free' ? 'free' : s.studyMode === 'fsrs' ? 'fsrs' : null,
        typeof s.autoPlayAudio === 'boolean' ? s.autoPlayAudio : null,
        typeof s.showSentenceFront === 'boolean' ? s.showSentenceFront : null,
        typeof s.showMorphemes === 'boolean' ? s.showMorphemes : null,
        typeof s.onboardingCompleted === 'boolean' ? s.onboardingCompleted : null,
        typeof s.onboardingV2Done === 'boolean' ? s.onboardingV2Done : null,
        JSON.stringify(sanitizeJsonValue(s) || {})
      ]
    );
  }

  if (meta.quizScore && typeof meta.quizScore === 'object') {
    const q = meta.quizScore as Record<string, unknown>;
    await client.query(
      `UPDATE user_progression
       SET quiz_correct = GREATEST(quiz_correct, $2),
           quiz_total = GREATEST(quiz_total, $3),
           quiz_updated_at = GREATEST(quiz_updated_at, $4),
           updated_at = now()
       WHERE user_id = $1`,
      [
        userId,
        toFiniteInt(q.correct, 0, 0),
        toFiniteInt(q.total, 0, 0),
        parseTimestampMs(q.updatedAt)
      ]
    );
  }

  if (meta.dailyActivity && typeof meta.dailyActivity === 'object') {
    for (const [dateKey, payload] of Object.entries(meta.dailyActivity as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      await client.query(
        `INSERT INTO daily_study_activity (user_id, activity_date, payload)
         VALUES ($1, $2::date, $3::jsonb)
         ON CONFLICT (user_id, activity_date) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = now()`,
        [userId, dateKey, JSON.stringify(sanitizeJsonValue(payload) || {})]
      );
    }
  }
}

export async function registerSyncRoutes(app: FastifyInstance, deps: SyncRoutesDeps) {
  const { pool, authMiddleware } = deps;

  // 1. Bootstrap full user state for hydration on login/startup
  app.get(
    '/v1/sync/bootstrap',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;

      const [
        userRes,
        profileRes,
        settingsRes,
        progRes,
        memRes,
        quotaRes,
        activityRes,
        cosmeticsRes,
        decksRes,
        cardsRes,
        tombRes,
        purchasesRes
      ] = await Promise.all([
        pool.query(
          'SELECT id, firebase_uid, email, email_verified, role, coins_balance FROM users WHERE id = $1',
          [userId]
        ),
        pool.query('SELECT * FROM user_profiles WHERE user_id = $1', [userId]),
        pool.query('SELECT * FROM user_settings WHERE user_id = $1', [userId]),
        pool.query('SELECT * FROM user_progression WHERE user_id = $1', [userId]),
        pool.query('SELECT * FROM user_memberships WHERE user_id = $1', [userId]),
        pool.query('SELECT * FROM user_ai_quotas WHERE user_id = $1', [userId]),
        pool.query(
          'SELECT activity_date::text AS date_str, payload FROM daily_study_activity WHERE user_id = $1 ORDER BY activity_date DESC LIMIT 365',
          [userId]
        ),
        pool.query('SELECT cosmetic_id FROM user_owned_cosmetics WHERE user_id = $1', [userId]),
        pool.query('SELECT client_deck_id, category, deck_hash, card_count, updated_at_ms FROM decks WHERE user_id = $1', [
          userId
        ]),
        pool.query('SELECT * FROM word_cards WHERE user_id = $1', [userId]),
        pool.query(
          `SELECT entity_type, client_entity_id, deleted_at_ms::text
           FROM sync_tombstones WHERE user_id = $1 AND expires_at > now()`,
          [userId]
        ),
        pool.query(
          `SELECT deck_key, deck_title_snapshot, price_coins_paid, deck_snapshot_json, purchased_at
           FROM store_deck_purchases WHERE buyer_user_id = $1 ORDER BY purchased_at DESC`,
          [userId]
        )
      ]);

      const u = userRes.rows[0];
      if (!u) return reply.code(404).send({ ok: false, error: '找不到帳號' });

      const p = profileRes.rows[0] || {};
      const s = settingsRes.rows[0] || {};
      const pr = progRes.rows[0] || {};
      const m = memRes.rows[0] || {};
      const q = quotaRes.rows[0] || {};

      const dailyActivity: Record<string, unknown> = {};
      for (const r of activityRes.rows) {
        dailyActivity[r.date_str] = r.payload;
      }

      const deletedDecks: Record<string, number> = {};
      const deletedCards: Record<string, number> = {};
      for (const t of tombRes.rows) {
        if (t.entity_type === 'deck') deletedDecks[t.client_entity_id] = Number(t.deleted_at_ms) || 0;
        else deletedCards[t.client_entity_id] = Number(t.deleted_at_ms) || 0;
      }

      const deckManifest: Record<string, { category: string; hash: string; count: number; updatedAt: number }> = {};
      for (const d of decksRes.rows) {
        deckManifest[d.client_deck_id] = {
          category: d.category,
          hash: d.deck_hash,
          count: d.card_count,
          updatedAt: Number(d.updated_at_ms) || 0
        };
      }

      return reply.send({
        ok: true,
        userData: {
          uuid: u.id,
          uid: u.firebase_uid || u.id,
          email: u.email,
          emailVerified: u.email_verified,
          role: u.role,
          isAdmin: u.role === 'admin',
          coins: u.coins_balance,
          nickname: p.nickname || '學習者',
          nicknameLower: p.nickname_lower || '',
          displayName: p.display_name || '',
          bio: p.bio || '',
          photoURL: p.avatar_url || '',
          privacyHideStatus: Boolean(p.privacy_hide_status),
          privacy: {
            isStatsPublic: p.is_stats_public !== false,
            hideOnLeaderboard: Boolean(p.hide_on_leaderboard)
          },
          cosmetics: {
            frame: p.cosmetic_frame || 'default',
            banner: p.cosmetic_banner || 'default',
            title: p.cosmetic_title || 'newcomer',
            unlockedFrames: p.unlocked_frames || [],
            unlockedBanners: p.unlocked_banners || [],
            unlockedTitles: p.unlocked_titles || []
          },
          purchasedCosmetics: cosmeticsRes.rows.map((r) => r.cosmetic_id),
          settings: {
            ...(s.extra_settings || {}),
            nativeLang: s.native_lang || 'zh-TW',
            targetLang: s.target_lang || 'en',
            customNative: s.custom_native || '',
            customTarget: s.custom_target || '',
            displayMode: s.display_mode || 'target_front',
            phoneticPos: s.phonetic_pos || 'front',
            theme: s.theme || 'system',
            studyMode: s.study_mode || 'fsrs',
            autoPlayAudio: Boolean(s.auto_play_audio),
            showSentenceFront: Boolean(s.show_sentence_front),
            showMorphemes: s.show_morphemes !== false,
            notifFriendMsg: s.notif_friend_msg !== false,
            notifAnnouncements: s.notif_announcements !== false,
            notifFriendRequests: s.notif_friend_requests !== false,
            notifTeamInvites: s.notif_team_invites !== false,
            onboardingCompleted: Boolean(s.onboarding_completed),
            onboardingV2Done: Boolean(s.onboarding_v2_done)
          },
          selectedCategories: s.selected_categories || [],
          customCategories: s.custom_categories || [],
          chatPrefs: s.chat_prefs || {},
          progression: {
            xp: Number(pr.xp) || 0,
            level: pr.level || 1,
            streakDays: pr.streak_days || 0,
            streakShields: pr.streak_shields || 0,
            lastActiveDate: pr.last_active_date || '',
            rankTier: pr.rank_tier || '青銅 III',
            rankPoints: pr.rank_points || 0,
            duelWins: pr.duel_wins || 0,
            duelTotal: pr.duel_total || 0
          },
          quizScore: {
            correct: pr.quiz_correct || 0,
            total: pr.quiz_total || 0,
            updatedAt: Number(pr.quiz_updated_at) || 0
          },
          dailyActivity,
          membership: {
            tier: m.tier || 'free',
            tierPriceNtd: m.tier_price_ntd || 0,
            billingCycle: m.billing_cycle || 'monthly',
            startedAt: m.started_at ? new Date(m.started_at).getTime() : 0,
            expiresAt: m.expires_at ? new Date(m.expires_at).getTime() : 0,
            totalDonatedNtd: m.total_donated_ntd || 0
          },
          aiUsage: {
            dailyDate: q.daily_date || '',
            monthlyKey: q.monthly_key || '',
            daily: {
              def_fill: q.daily_def_fill || 0,
              article_gen: q.daily_article_gen || 0,
              vision_ocr: q.daily_vision_ocr || 0,
              fast_refine: q.daily_fast_refine || 0
            },
            monthly: {
              def_fill: q.monthly_def_fill || 0,
              article_gen: q.monthly_article_gen || 0,
              vision_ocr: q.monthly_vision_ocr || 0,
              fast_refine: q.monthly_fast_refine || 0
            }
          },
          coinBoost: {
            trialTier: q.trial_tier || 'free',
            trialExpiresAt: q.trial_expires_at ? new Date(q.trial_expires_at).getTime() : 0,
            credits: {
              def_fill: q.credit_def_fill || 0,
              article_gen: q.credit_article_gen || 0,
              vision_ocr: q.credit_vision_ocr || 0,
              fast_refine: q.credit_fast_refine || 0
            }
          },
          purchasedDecks: purchasesRes.rows.map((row) => ({
            deckId: row.deck_key,
            title: row.deck_title_snapshot,
            priceCoins: row.price_coins_paid,
            snapshot: row.deck_snapshot_json,
            purchasedAt: new Date(row.purchased_at).getTime()
          })),
          deckManifest,
          deletedDecks,
          deletedCards,
          cards: cardsRes.rows.map((r) => ({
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
          }))
        }
      });
    }
  );

  // 2. Delta FSRS Sync (cards + tombstones + LWW merge)
  app.post(
    '/v1/sync/delta',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const userId = req.authUser!.userId;
      const client = await pool.connect();

      try {
        await client.query('BEGIN');
        const result = await applyDeckAndCardDelta(client, userId, {
          cards: Array.isArray(body.cards) ? (body.cards as Array<Record<string, unknown>>) : [],
          deletedDecks:
            body.deletedDecks && typeof body.deletedDecks === 'object'
              ? (body.deletedDecks as Record<string, unknown>)
              : undefined,
          deletedCards:
            body.deletedCards && typeof body.deletedCards === 'object'
              ? (body.deletedCards as Record<string, unknown>)
              : undefined,
          deckManifest:
            body.deckManifest && typeof body.deckManifest === 'object'
              ? (body.deckManifest as Record<string, Record<string, unknown>>)
              : undefined,
          sinceUpdatedAtMs:
            typeof body.sinceUpdatedAtMs === 'number' ? body.sinceUpdatedAtMs : undefined
        });
        await applySafeMetaPatch(client, userId, body);
        await client.query('COMMIT');
        return reply.send({ ok: true, ...result });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // 3. Safe Profile / Settings / Activity Patch (strictly rejects coins/membership/role tampering)
  app.patch(
    '/v1/sync/profile',
    { preHandler: authMiddleware.requireAuth({ allowTransitionFirebase: true }) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const parsed = profilePatchSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '無效的個人資料更新欄位' });
      }
      const userId = req.authUser!.userId;
      const d = parsed.data;
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        if (d.nickname !== undefined) {
          const curRes = await client.query<{ nickname_lower: string }>(
            'SELECT nickname_lower FROM user_profiles WHERE user_id = $1 FOR UPDATE',
            [userId]
          );
          const desiredLower = d.nickname.trim().toLowerCase().replace(/\s+/g, '');
          let nextLower = curRes.rows[0]?.nickname_lower || desiredLower;
          if (desiredLower && desiredLower !== nextLower) {
            const taken = await client.query<{ user_id: string }>(
              'SELECT user_id FROM user_profiles WHERE nickname_lower = $1 AND user_id <> $2 LIMIT 1',
              [desiredLower, userId]
            );
            if ((taken.rowCount || 0) > 0) {
              await client.query('ROLLBACK');
              return reply.code(409).send({ ok: false, code: 'NICKNAME_TAKEN', error: '此暱稱已被其他玩家使用' });
            }
            nextLower = desiredLower;
          } else if (!nextLower) {
            const alloc = await ensureUniqueNicknameLower(client, d.nickname, userId);
            nextLower = alloc.nicknameLower;
          }
          await client.query(
            `UPDATE user_profiles SET nickname = $2, nickname_lower = $3, updated_at = now() WHERE user_id = $1`,
            [userId, d.nickname.trim(), nextLower]
          );
        }

        if (
          d.bio !== undefined ||
          d.avatarUrl !== undefined ||
          d.privacyHideStatus !== undefined ||
          d.privacy !== undefined ||
          d.cosmetics !== undefined
        ) {
          await client.query(
            `UPDATE user_profiles
             SET bio = COALESCE($2, bio),
                 avatar_url = COALESCE($3, avatar_url),
                 privacy_hide_status = COALESCE($4, privacy_hide_status),
                 is_stats_public = COALESCE($5, is_stats_public),
                 hide_on_leaderboard = COALESCE($6, hide_on_leaderboard),
                 cosmetic_frame = COALESCE($7, cosmetic_frame),
                 cosmetic_banner = COALESCE($8, cosmetic_banner),
                 cosmetic_title = COALESCE($9, cosmetic_title),
                 updated_at = now()
             WHERE user_id = $1`,
            [
              userId,
              d.bio ?? null,
              d.avatarUrl ?? null,
              d.privacyHideStatus ?? null,
              d.privacy?.isStatsPublic ?? null,
              d.privacy?.hideOnLeaderboard ?? null,
              d.cosmetics?.frame ?? null,
              d.cosmetics?.banner ?? null,
              d.cosmetics?.title ?? null
            ]
          );
        }

        if (d.selectedCategories || d.customCategories || d.chatPrefs) {
          await client.query(
            `UPDATE user_settings
             SET selected_categories = COALESCE($2::jsonb, selected_categories),
                 custom_categories = COALESCE($3::jsonb, custom_categories),
                 chat_prefs = COALESCE($4::jsonb, chat_prefs),
                 updated_at = now()
             WHERE user_id = $1`,
            [
              userId,
              d.selectedCategories ? JSON.stringify(d.selectedCategories) : null,
              d.customCategories ? JSON.stringify(d.customCategories) : null,
              d.chatPrefs ? JSON.stringify(sanitizeJsonValue(d.chatPrefs)) : null
            ]
          );
        }

        if (d.progression) {
          await client.query(
            `UPDATE user_progression
             SET xp = GREATEST(xp, COALESCE($2, xp)),
                 level = GREATEST(level, COALESCE($3, level)),
                 streak_days = COALESCE($4, streak_days),
                 streak_shields = COALESCE($5, streak_shields),
                 last_active_date = COALESCE($6, last_active_date),
                 last_synced_at = now(),
                 updated_at = now()
             WHERE user_id = $1`,
            [
              userId,
              d.progression.xp ?? null,
              d.progression.level ?? null,
              d.progression.streakDays ?? null,
              d.progression.streakShields ?? null,
              d.progression.lastActiveDate ?? null
            ]
          );
        }

        await applySafeMetaPatch(client, userId, req.body as Record<string, unknown>);
        await client.query('COMMIT');
        return reply.send({ ok: true });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // 4. Sync Beacon (compatible with navigator.sendBeacon / legacy storage.js payload)
  const handleSyncBeacon = async (req: FastifyRequest, reply: FastifyReply) => {
    let parsedBody: unknown = req.body;
    if (typeof parsedBody === 'string') {
      try {
        parsedBody = JSON.parse(parsedBody);
      } catch {
        return reply.code(400).send({ ok: false, error: '無效的 JSON 同步信標格式' });
      }
    }
    const body = (parsedBody && typeof parsedBody === 'object' ? parsedBody : {}) as Record<string, unknown>;
    const explicitToken = typeof body.idToken === 'string' ? body.idToken.trim() : undefined;
    const ctx = await authMiddleware.resolveAuth(req, {
      allowTransitionFirebase: true,
      explicitToken
    });
    if (!ctx) {
      return reply.code(401).send({ ok: false, error: 'Missing or invalid auth token' });
    }

    const dirtyChunks = Array.isArray(body.dirtyChunks) ? body.dirtyChunks : [];
    const deletedChunkIds = Array.isArray(body.deletedChunkIds)
      ? body.deletedChunkIds.map((x) => String(x || ''))
      : [];
    const meta = (body.meta && typeof body.meta === 'object' ? body.meta : {}) as Record<
      string,
      unknown
    >;

    const flattenedCards: Array<Record<string, unknown>> = [];
    for (const chunk of dirtyChunks) {
      if (!chunk || typeof chunk !== 'object') continue;
      const decks = (chunk as Record<string, unknown>).decks;
      if (Array.isArray(decks)) {
        for (const c of decks) {
          if (c && typeof c === 'object') flattenedCards.push(c as Record<string, unknown>);
        }
      }
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const deltaRes = await applyDeckAndCardDelta(client, ctx.userId, {
        cards: flattenedCards,
        deletedChunkIds,
        deletedDecks:
          meta.deletedDecks && typeof meta.deletedDecks === 'object'
            ? (meta.deletedDecks as Record<string, unknown>)
            : undefined,
        deletedCards:
          meta.deletedCards && typeof meta.deletedCards === 'object'
            ? (meta.deletedCards as Record<string, unknown>)
            : undefined,
        deckManifest:
          meta.deckManifest && typeof meta.deckManifest === 'object'
            ? (meta.deckManifest as Record<string, Record<string, unknown>>)
            : undefined
      });
      await applySafeMetaPatch(client, ctx.userId, meta);
      await client.query('COMMIT');

      return reply.send({
        ok: true,
        writtenChunks: dirtyChunks.length,
        deletedChunks: deletedChunkIds.length,
        cardsUpserted: deltaRes.cardsUpserted,
        syncedAt: deltaRes.syncedAt
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  app.post('/v1/sync/beacon', handleSyncBeacon);
  app.post('/sync/beacon', handleSyncBeacon);
}

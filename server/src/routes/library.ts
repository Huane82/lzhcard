import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { applyCoinDeltaTx } from '../billing/coinLedger.js';
import { sanitizeJsonValue } from '../etl/normalizers.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface LibraryRoutesDeps {
  pool: pg.Pool;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

export const LIBRARY_PUBLISH_FEE_COINS = 100;
export const LIBRARY_MIN_PRICE_COINS = 10;
export const LIBRARY_MAX_PRICE_COINS = 5000;
export const LIBRARY_AUTHOR_SHARE_RATE = 0.8;
export const LIBRARY_MAX_PAGES = 120;
export const LIBRARY_MAX_IMAGE_BYTES = Math.round(1.25 * 1024 * 1024); // 單張圖片 ≤ 1.2MB（保留少許標頭餘裕）

const BOOK_TYPES = ['story', 'notes', 'guide', 'grammar', 'essay', 'vocab_book'] as const;
const COVER_STYLES = ['classic_navy', 'warm_parchment', 'forest_linen', 'crimson_foil', 'slate_mono', 'indigo_night'] as const;
const PAPER_STYLES = ['ivory', 'parchment', 'pure_white', 'grid', 'dot', 'night'] as const;

const chapterSchema = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(20000)
});

const vocabCardSchema = z.object({
  word: z.string().trim().min(1).max(120),
  meaning: z.string().trim().min(1).max(400),
  phonetic: z.string().trim().max(120).optional(),
  pos: z.string().trim().max(40).optional(),
  sentence: z.string().trim().max(600).optional(),
  translation: z.string().trim().max(600).optional()
});

const pageElementSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.enum(['text', 'image', 'shape', 'vocab', 'divider', 'quote']),
  x: z.number().min(-20).max(120),
  y: z.number().min(-20).max(120),
  w: z.number().min(2).max(120),
  h: z.number().min(1).max(120),
  rotation: z.number().min(-360).max(360).optional(),
  zIndex: z.number().int().min(0).max(500).optional(),
  locked: z.boolean().optional(),
  opacity: z.number().min(0.05).max(1).optional(),
  // 文字與引用屬性
  text: z.string().max(8000).optional(),
  fontFamily: z.string().max(40).optional(),
  fontSize: z.number().min(8).max(96).optional(),
  fontWeight: z.string().max(20).optional(),
  fontStyle: z.string().max(20).optional(),
  textAlign: z.enum(['left', 'center', 'right']).optional(),
  lineHeight: z.number().min(1).max(3).optional(),
  color: z.string().max(32).optional(),
  bgColor: z.string().max(32).optional(),
  borderColor: z.string().max(32).optional(),
  borderRadius: z.number().min(0).max(100).optional(),
  // 圖片與形狀屬性
  src: z.string().max(1_800_000).optional(),
  fit: z.enum(['cover', 'contain']).optional(),
  shapeKind: z.enum(['rect', 'rounded', 'circle', 'pill', 'frame', 'line']).optional(),
  // 單字卡高亮區塊屬性
  word: z.string().max(120).optional(),
  phonetic: z.string().max(120).optional(),
  meaning: z.string().max(400).optional(),
  sentence: z.string().max(600).optional()
});

const bookPageSchema = z.object({
  id: z.string().trim().min(1).max(64),
  role: z.enum(['cover', 'page', 'back']).optional(),
  title: z.string().trim().max(100).optional(),
  paperStyle: z.enum(PAPER_STYLES).optional(),
  bgColor: z.string().max(32).optional(),
  elements: z.array(pageElementSchema).max(80).optional(),
  drawingDataUrl: z.string().max(1_800_000).optional()
});

const createBookSchema = z.object({
  title: z.string().trim().min(1).max(80),
  subtitle: z.string().trim().max(120).optional(),
  summary: z.string().trim().max(600).optional(),
  bookType: z.enum(BOOK_TYPES),
  publishMode: z.enum(['donate', 'sell']),
  priceCoins: z.number().int().min(0).max(LIBRARY_MAX_PRICE_COINS).optional(),
  previewPages: z.number().int().min(1).max(5).optional(),
  coverStyle: z.enum(COVER_STYLES).optional(),
  languageTag: z.string().trim().max(24).optional(),
  editorVersion: z.number().int().min(1).max(5).optional(),
  chapters: z.array(chapterSchema).max(40).optional(),
  pages: z.array(bookPageSchema).max(LIBRARY_MAX_PAGES).optional(),
  vocabCards: z.array(vocabCardSchema).max(2000).optional()
});

const updateBookSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  subtitle: z.string().trim().max(120).optional(),
  summary: z.string().trim().max(600).optional(),
  bookType: z.enum(BOOK_TYPES).optional(),
  priceCoins: z.number().int().min(0).max(LIBRARY_MAX_PRICE_COINS).optional(),
  previewPages: z.number().int().min(1).max(5).optional(),
  coverStyle: z.enum(COVER_STYLES).optional(),
  languageTag: z.string().trim().max(24).optional(),
  editorVersion: z.number().int().min(1).max(5).optional(),
  chapters: z.array(chapterSchema).max(40).optional(),
  pages: z.array(bookPageSchema).max(LIBRARY_MAX_PAGES).optional(),
  vocabCards: z.array(vocabCardSchema).max(2000).optional()
});

const saveDraftSchema = z.object({
  draftId: z.string().trim().max(80).optional(),
  bookId: z.string().trim().max(80).optional(),
  title: z.string().trim().max(100).optional(),
  bookType: z.enum(BOOK_TYPES).optional(),
  draftData: z.record(z.string(), z.unknown())
});

const uploadMediaSchema = z.object({
  dataUrl: z.string().min(16).max(2_200_000),
  filename: z.string().max(120).optional()
});

let libraryTablesEnsured = false;

export async function ensureLibraryTables(pool: pg.Pool): Promise<void> {
  if (libraryTablesEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS library_books (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_uid_snapshot TEXT NOT NULL DEFAULT '',
      author_name_snapshot TEXT NOT NULL DEFAULT '旅者',
      book_type TEXT NOT NULL CHECK (book_type IN ('story', 'notes', 'guide', 'grammar', 'essay', 'vocab_book')),
      publish_mode TEXT NOT NULL CHECK (publish_mode IN ('donate', 'sell')),
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      cover_style TEXT NOT NULL DEFAULT 'classic_navy',
      language_tag TEXT NOT NULL DEFAULT 'zh-TW',
      price_coins INTEGER NOT NULL DEFAULT 0,
      royalty_fee_paid INTEGER NOT NULL DEFAULT 0,
      chapters_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      pages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      preview_pages INTEGER NOT NULL DEFAULT 2,
      editor_version INTEGER NOT NULL DEFAULT 1,
      vocab_cards_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      word_count INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      purchases_count INTEGER NOT NULL DEFAULT 0,
      likes_count INTEGER NOT NULL DEFAULT 0,
      is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    ALTER TABLE library_books ADD COLUMN IF NOT EXISTS pages_json JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE library_books ADD COLUMN IF NOT EXISTS preview_pages INTEGER NOT NULL DEFAULT 2;
    ALTER TABLE library_books ADD COLUMN IF NOT EXISTS editor_version INTEGER NOT NULL DEFAULT 1;

    CREATE INDEX IF NOT EXISTS idx_library_books_type_created
      ON library_books (book_type, created_at DESC)
      WHERE is_deleted = FALSE;

    CREATE INDEX IF NOT EXISTS idx_library_books_author
      ON library_books (author_user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS library_book_purchases (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      book_id UUID NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
      buyer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      price_paid INTEGER NOT NULL DEFAULT 0,
      author_share INTEGER NOT NULL DEFAULT 0,
      acquired_mode TEXT NOT NULL DEFAULT 'buy',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (buyer_user_id, book_id)
    );

    CREATE INDEX IF NOT EXISTS idx_library_book_purchases_buyer
      ON library_book_purchases (buyer_user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS library_book_reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      book_id UUID NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
      reporter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS library_book_drafts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id UUID NULL,
      title TEXT NOT NULL DEFAULT '未命名草稿',
      book_type TEXT NOT NULL DEFAULT 'story',
      draft_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_library_book_drafts_author
      ON library_book_drafts (author_user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS library_media_assets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      uploader_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sha256 TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      data BYTEA NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_library_media_assets_sha
      ON library_media_assets (uploader_user_id, sha256);
  `);
  libraryTablesEnsured = true;
}

function isUuidLike(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

interface BookPageItem {
  id: string;
  role?: 'cover' | 'page' | 'back';
  title?: string;
  paperStyle?: string;
  bgColor?: string;
  elements?: Array<Record<string, unknown>>;
  drawingDataUrl?: string;
}

interface BookRow {
  id: string;
  author_user_id: string;
  author_uid_snapshot: string;
  author_name_snapshot: string;
  book_type: string;
  publish_mode: 'donate' | 'sell';
  title: string;
  subtitle: string;
  summary: string;
  cover_style: string;
  language_tag: string;
  price_coins: number;
  royalty_fee_paid: number;
  chapters_json: Array<{ title: string; body: string }>;
  pages_json?: BookPageItem[];
  preview_pages?: number;
  editor_version?: number;
  vocab_cards_json: Array<Record<string, unknown>>;
  word_count: number;
  views_count: number;
  purchases_count: number;
  likes_count: number;
  created_at: string | Date;
  updated_at: string | Date;
}

function computeBookWordCount(
  bookType: string,
  chapters: Array<{ title: string; body: string }>,
  pages: BookPageItem[],
  vocabCards: Array<Record<string, unknown>>
): number {
  if (bookType === 'vocab_book') return vocabCards.length;
  if (pages.length > 0) {
    let total = 0;
    for (const p of pages) {
      const els = Array.isArray(p.elements) ? p.elements : [];
      for (const el of els) {
        if (typeof el.text === 'string') total += el.text.replace(/\s+/g, '').length;
        if (typeof el.word === 'string') total += el.word.length;
      }
    }
    return total;
  }
  return chapters.reduce((acc, c) => acc + String(c.body || '').replace(/\s+/g, '').length, 0);
}

function extractFirstTextPreview(pages: BookPageItem[]): string {
  for (const p of pages) {
    if (p.role === 'cover') continue;
    const els = Array.isArray(p.elements) ? p.elements : [];
    for (const el of els) {
      if ((el.type === 'text' || el.type === 'quote') && typeof el.text === 'string' && el.text.trim()) {
        return el.text.trim().slice(0, 140);
      }
    }
  }
  return '';
}

function serializeBookSummary(row: BookRow, ownedSet: Set<string>, viewerUserId: string | null) {
  const isAuthor = Boolean(viewerUserId && row.author_user_id === viewerUserId);
  const isOwned = isAuthor || ownedSet.has(row.id);
  const isFree = row.publish_mode === 'donate' || Number(row.price_coins) <= 0;
  const chapters = Array.isArray(row.chapters_json) ? row.chapters_json : [];
  const pages = Array.isArray(row.pages_json) ? row.pages_json : [];
  const vocabCards = Array.isArray(row.vocab_cards_json) ? row.vocab_cards_json : [];
  const previewPages = Math.max(1, Math.min(5, Number(row.preview_pages) || 2));
  const coverPage = pages.find((p) => p && p.role === 'cover') || pages[0] || null;
  // 列表縮圖略過超大內嵌 dataURL 以保持館藏秒開（URL 媒體保留）
  const lightCoverPage = coverPage
    ? {
        ...coverPage,
        drawingDataUrl:
          typeof coverPage.drawingDataUrl === 'string' && coverPage.drawingDataUrl.length < 180_000
            ? coverPage.drawingDataUrl
            : undefined,
        elements: Array.isArray(coverPage.elements)
          ? coverPage.elements.map((el) => ({
              ...el,
              src: typeof el.src === 'string' && el.src.length > 260_000 ? '' : el.src
            }))
          : []
      }
    : null;

  return {
    id: row.id,
    authorUserId: row.author_user_id,
    authorUid: row.author_uid_snapshot,
    authorName: row.author_name_snapshot || '旅者',
    bookType: row.book_type,
    publishMode: row.publish_mode,
    title: row.title,
    subtitle: row.subtitle || '',
    summary: row.summary || '',
    coverStyle: row.cover_style || 'classic_navy',
    coverPage: lightCoverPage,
    languageTag: row.language_tag || 'zh-TW',
    priceCoins: isFree ? 0 : Math.max(0, Number(row.price_coins) || 0),
    previewPages,
    editorVersion: Number(row.editor_version) || (pages.length > 0 ? 2 : 1),
    chapterCount: chapters.length,
    pageCount: pages.length,
    vocabCount: vocabCards.length,
    wordCount: Number(row.word_count) || 0,
    viewsCount: Number(row.views_count) || 0,
    purchasesCount: Number(row.purchases_count) || 0,
    likesCount: Number(row.likes_count) || 0,
    isAuthor,
    isOwned,
    isFree,
    previewExcerpt:
      row.book_type === 'vocab_book'
        ? vocabCards
            .slice(0, 4)
            .map((c) => String(c.word || ''))
            .filter(Boolean)
            .join(' · ')
        : extractFirstTextPreview(pages) || String(chapters[0]?.body || row.summary || '').slice(0, 140),
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime()
  };
}

function serializeBookDetail(row: BookRow, ownedSet: Set<string>, viewerUserId: string | null) {
  const base = serializeBookSummary(row, ownedSet, viewerUserId);
  const canReadFull = base.isOwned || base.isFree;
  const chapters = Array.isArray(row.chapters_json) ? row.chapters_json : [];
  const pages = Array.isArray(row.pages_json) ? row.pages_json : [];
  const vocabCards = Array.isArray(row.vocab_cards_json) ? row.vocab_cards_json : [];
  const previewPagesCount = Math.max(1, Math.min(5, Number(row.preview_pages) || 2));

  // 付費書未購前僅回傳「封面 ＋ 作者自訂前 1~5 頁」試閱
  let exposedPages = pages;
  if (!canReadFull && pages.length > 0) {
    const hasCover = pages[0]?.role === 'cover';
    const maxSlice = hasCover ? previewPagesCount + 1 : previewPagesCount;
    exposedPages = pages.slice(0, maxSlice);
  }

  return {
    ...base,
    locked: !canReadFull,
    totalPages: pages.length,
    pages: exposedPages,
    chapters: canReadFull
      ? chapters
      : chapters.slice(0, 1).map((c) => ({
          title: c.title,
          body: String(c.body || '').slice(0, 260) + (String(c.body || '').length > 260 ? '…' : '')
        })),
    vocabCards: canReadFull ? vocabCards : vocabCards.slice(0, 5)
  };
}

export async function registerLibraryRoutes(app: FastifyInstance, deps: LibraryRoutesDeps) {
  const { pool, authMiddleware } = deps;
  const auth = authMiddleware.requireAuth({ allowTransitionFirebase: true });
  const optAuth = authMiddleware.optionalAuth({ allowTransitionFirebase: true });

  // 0a. 上傳書籍插圖或手繪圖層資產（單張自動壓縮 ≤ 1.2MB，回傳快取網址）
  app.post('/v1/library/media', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const parsed = uploadMediaSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '圖片格式或大小不符合規範（單張上限 1.2 MB）' });
    }
    const raw = parsed.data.dataUrl.trim();
    const match = raw.match(/^data:(image\/(?:webp|png|jpeg|jpg|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return reply.code(400).send({ ok: false, error: '僅支援 WebP、PNG、JPEG 或 GIF 圖片格式' });
    }
    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buf.length === 0 || buf.length > LIBRARY_MAX_IMAGE_BYTES) {
      return reply.code(413).send({ ok: false, error: '單張插圖大小不可超過 1.2 MB，請先壓縮後再上傳' });
    }
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const userId = req.authUser!.userId;

    const existing = await pool.query<{ id: string }>(
      `SELECT id::text FROM library_media_assets WHERE uploader_user_id = $1 AND sha256 = $2 LIMIT 1`,
      [userId, sha256]
    );
    if (existing.rows[0]) {
      return reply.send({
        ok: true,
        assetId: existing.rows[0].id,
        url: `/v1/library/media/${existing.rows[0].id}`,
        byteSize: buf.length,
        mimeType
      });
    }

    const ins = await pool.query<{ id: string }>(
      `INSERT INTO library_media_assets (uploader_user_id, sha256, mime_type, byte_size, data)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id::text`,
      [userId, sha256, mimeType, buf.length, buf]
    );
    const assetId = ins.rows[0].id;
    return reply.code(201).send({
      ok: true,
      assetId,
      url: `/v1/library/media/${assetId}`,
      byteSize: buf.length,
      mimeType
    });
  });

  // 0b. 讀取書籍插圖資產（公開不可變長效快取）
  app.get('/v1/library/media/:assetId', async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const assetId = String((req.params as { assetId?: string }).assetId || '').trim();
    if (!isUuidLike(assetId)) return reply.code(400).send({ ok: false, error: '無效的圖片編號' });
    const res = await pool.query<{ mime_type: string; data: Buffer }>(
      `SELECT mime_type, data FROM library_media_assets WHERE id = $1 LIMIT 1`,
      [assetId]
    );
    const row = res.rows[0];
    if (!row) return reply.code(404).send({ ok: false, error: '找不到圖片資源' });
    return reply
      .header('Content-Type', row.mime_type || 'image/webp')
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .send(row.data);
  });

  // 0c. 雲端書籍草稿箱（清單／自動儲存／刪除）
  app.get('/v1/library/drafts', { preHandler: auth }, async (req: FastifyRequest) => {
    await ensureLibraryTables(pool);
    const userId = req.authUser!.userId;
    const res = await pool.query<{
      id: string;
      book_id: string | null;
      title: string;
      book_type: string;
      draft_json: Record<string, unknown>;
      updated_at: string | Date;
    }>(
      `SELECT id::text, book_id::text, title, book_type, draft_json, updated_at
       FROM library_book_drafts
       WHERE author_user_id = $1
       ORDER BY updated_at DESC
       LIMIT 20`,
      [userId]
    );
    return {
      ok: true,
      drafts: res.rows.map((r) => ({
        id: r.id,
        bookId: r.book_id || null,
        title: r.title,
        bookType: r.book_type,
        draftData: r.draft_json,
        updatedAt: new Date(r.updated_at).getTime()
      }))
    };
  });

  app.post('/v1/library/drafts', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const parsed = saveDraftSchema.safeParse(req.body || {});
    if (!parsed.success) return reply.code(400).send({ ok: false, error: '草稿格式有誤' });
    const userId = req.authUser!.userId;
    const { draftId, bookId, title, bookType, draftData } = parsed.data;
    const safeTitle = (title || '未命名草稿').slice(0, 100);
    const safeType = bookType || 'story';
    const safeJson = JSON.stringify(sanitizeJsonValue(draftData));
    const safeBookId = bookId && isUuidLike(bookId) ? bookId : null;

    if (draftId && isUuidLike(draftId)) {
      const upd = await pool.query<{ id: string; updated_at: string | Date }>(
        `UPDATE library_book_drafts
         SET title = $1, book_type = $2, book_id = COALESCE($3, book_id), draft_json = $4::jsonb, updated_at = now()
         WHERE id = $5 AND author_user_id = $6
         RETURNING id::text, updated_at`,
        [safeTitle, safeType, safeBookId, safeJson, draftId, userId]
      );
      if (upd.rows[0]) {
        return reply.send({ ok: true, draftId: upd.rows[0].id, updatedAt: new Date(upd.rows[0].updated_at).getTime() });
      }
    }

    const ins = await pool.query<{ id: string; updated_at: string | Date }>(
      `INSERT INTO library_book_drafts (author_user_id, book_id, title, book_type, draft_json)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id::text, updated_at`,
      [userId, safeBookId, safeTitle, safeType, safeJson]
    );
    return reply.code(201).send({ ok: true, draftId: ins.rows[0].id, updatedAt: new Date(ins.rows[0].updated_at).getTime() });
  });

  app.delete('/v1/library/drafts/:draftId', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const draftId = String((req.params as { draftId?: string }).draftId || '').trim();
    if (!isUuidLike(draftId)) return reply.code(400).send({ ok: false, error: '無效的草稿編號' });
    await pool.query(`DELETE FROM library_book_drafts WHERE id = $1 AND author_user_id = $2`, [draftId, req.authUser!.userId]);
    return { ok: true, deletedId: draftId };
  });

  // 1. 瀏覽圖書館館藏（含分類、搜尋、排序與個人已擁有狀態標記）
  app.get('/v1/library/books', { preHandler: optAuth }, async (req: FastifyRequest) => {
    await ensureLibraryTables(pool);
    const q = (req.query || {}) as Record<string, unknown>;
    const search = String(q.q || '').trim().toLowerCase();
    const bookType = String(q.bookType || 'all').trim();
    const publishMode = String(q.publishMode || 'all').trim();
    const sort = String(q.sort || 'popular').trim();
    const limit = Math.min(100, Math.max(1, Number(q.limit || 60) || 60));
    const offset = Math.max(0, Number(q.offset || 0) || 0);

    const conds: string[] = ['is_deleted = FALSE'];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conds.push(
        `(LOWER(title) LIKE $${idx} OR LOWER(subtitle) LIKE $${idx} OR LOWER(summary) LIKE $${idx} OR LOWER(author_name_snapshot) LIKE $${idx})`
      );
    }
    if (bookType && bookType !== 'all' && bookType !== 'donated') {
      params.push(bookType);
      conds.push(`book_type = $${params.length}`);
    }
    if (bookType === 'donated' || publishMode === 'donate') {
      conds.push(`publish_mode = 'donate'`);
    } else if (publishMode === 'sell') {
      conds.push(`publish_mode = 'sell'`);
    }

    const orderBy =
      sort === 'newest'
        ? 'created_at DESC'
        : sort === 'price_asc'
          ? 'price_coins ASC, created_at DESC'
          : 'purchases_count DESC, views_count DESC, created_at DESC';

    params.push(limit, offset);
    const limitIdx = params.length - 1;
    const offsetIdx = params.length;

    const viewerUserId = req.authUser?.userId || null;
    const [booksRes, ownedRes] = await Promise.all([
      pool.query<BookRow>(
        `SELECT * FROM library_books WHERE ${conds.join(' AND ')} ORDER BY ${orderBy} LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        params
      ),
      viewerUserId
        ? pool.query<{ book_id: string }>(
            `SELECT book_id::text FROM library_book_purchases WHERE buyer_user_id = $1`,
            [viewerUserId]
          )
        : Promise.resolve({ rows: [] as Array<{ book_id: string }> })
    ]);

    const ownedSet = new Set<string>(ownedRes.rows.map((r: { book_id: string }) => r.book_id));

    return {
      ok: true,
      publishFeeCoins: LIBRARY_PUBLISH_FEE_COINS,
      authorShareRate: LIBRARY_AUTHOR_SHARE_RATE,
      maxPages: LIBRARY_MAX_PAGES,
      ownedBookIds: Array.from(ownedSet),
      books: booksRes.rows.map((r: BookRow) => serializeBookSummary(r, ownedSet, viewerUserId))
    };
  });

  // 2. 取得我的書櫃（已購買／已領取＋自己創作的書籍，皆含完整書頁與全文）
  app.get('/v1/library/my', { preHandler: auth }, async (req: FastifyRequest) => {
    await ensureLibraryTables(pool);
    const userId = req.authUser!.userId;

    const [authoredRes, shelfRes] = await Promise.all([
      pool.query<BookRow>(
        `SELECT * FROM library_books WHERE author_user_id = $1 AND is_deleted = FALSE ORDER BY updated_at DESC LIMIT 100`,
        [userId]
      ),
      pool.query<BookRow>(
        `SELECT b.*
         FROM library_book_purchases p
         JOIN library_books b ON b.id = p.book_id
         WHERE p.buyer_user_id = $1 AND b.is_deleted = FALSE
         ORDER BY p.created_at DESC
         LIMIT 200`,
        [userId]
      )
    ]);

    const ownedSet = new Set<string>([
      ...authoredRes.rows.map((r: BookRow) => r.id),
      ...shelfRes.rows.map((r: BookRow) => r.id)
    ]);

    return {
      ok: true,
      authored: authoredRes.rows.map((r: BookRow) => serializeBookDetail(r, ownedSet, userId)),
      shelf: shelfRes.rows.map((r: BookRow) => serializeBookDetail(r, ownedSet, userId))
    };
  });

  // 3. 取得單本書籍詳情（未購買付費書僅回傳封面＋作者設定試閱頁數；已擁有或捐贈書回傳全冊）
  app.get('/v1/library/books/:bookId', { preHandler: optAuth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const bookId = String((req.params as { bookId?: string }).bookId || '').trim();
    if (!isUuidLike(bookId)) {
      return reply.code(400).send({ ok: false, error: '無效的書籍編號' });
    }

    const res = await pool.query<BookRow>(
      `SELECT * FROM library_books WHERE id = $1 AND is_deleted = FALSE LIMIT 1`,
      [bookId]
    );
    const book = res.rows[0];
    if (!book) {
      return reply.code(404).send({ ok: false, error: '找不到此書籍' });
    }

    const viewerUserId = req.authUser?.userId || null;
    const ownedSet = new Set<string>();
    if (viewerUserId) {
      const ownRes = await pool.query<{ book_id: string }>(
        `SELECT book_id::text FROM library_book_purchases WHERE buyer_user_id = $1 AND book_id = $2 LIMIT 1`,
        [viewerUserId, bookId]
      );
      if (ownRes.rows[0]) ownedSet.add(bookId);
    }

    void pool.query(`UPDATE library_books SET views_count = views_count + 1 WHERE id = $1`, [bookId]).catch(() => {});

    return {
      ok: true,
      book: serializeBookDetail(book, ownedSet, viewerUserId)
    };
  });

  // 4. 撰寫並發行書籍（支援 Canva 120 頁富媒體畫冊與單字書封面／圖文導讀頁；捐贈＝0 版費，販售＝100 金幣版費）
  app.post('/v1/library/books', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const parsed = createBookSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '書籍內容格式有誤，請檢查書名、頁面排版或單字內容' });
    }

    const input = parsed.data;
    const userId = req.authUser!.userId;
    const chapters = Array.isArray(input.chapters) ? input.chapters : [];
    const pages = Array.isArray(input.pages) ? input.pages : [];
    const vocabCards = Array.isArray(input.vocabCards) ? input.vocabCards : [];

    if (input.bookType === 'vocab_book') {
      if (vocabCards.length === 0) {
        return reply.code(400).send({ ok: false, error: '單字書至少需要包含 1 個單字條目' });
      }
    } else {
      if (chapters.length === 0 && pages.length === 0) {
        return reply.code(400).send({ ok: false, error: '請至少撰寫 1 頁或 1 個章節內容' });
      }
    }

    const isSell = input.publishMode === 'sell';
    const finalPrice = isSell ? Math.max(LIBRARY_MIN_PRICE_COINS, Math.min(LIBRARY_MAX_PRICE_COINS, Number(input.priceCoins) || 0)) : 0;
    const previewPages = Math.max(1, Math.min(5, Number(input.previewPages) || 2));
    const editorVersion = Number(input.editorVersion) || (pages.length > 0 ? 2 : 1);
    const feeToPay = isSell ? LIBRARY_PUBLISH_FEE_COINS : 0;
    const wordCount = computeBookWordCount(input.bookType, chapters, pages, vocabCards);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const uRes = await client.query<{
        firebase_uid: string | null;
        display_name: string | null;
        nickname: string | null;
        coins_balance: number;
      }>(`SELECT firebase_uid, display_name, nickname, coins_balance FROM users WHERE id = $1 LIMIT 1`, [userId]);
      const uRow = uRes.rows[0];
      if (!uRow) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ ok: false, error: '找不到使用者帳戶' });
      }

      const authorName = String(uRow.nickname || uRow.display_name || '旅者').trim().slice(0, 40) || '旅者';
      let coinsAfter = Math.max(0, Number(uRow.coins_balance) || 0);

      if (feeToPay > 0) {
        const feeRes = await applyCoinDeltaTx(client, {
          userId,
          delta: -feeToPay,
          reason: 'store_purchase_debit',
          refType: 'library_publish_fee',
          refId: `pub_${Date.now()}`,
          metadata: {
            kind: 'library_publish_royalty_fee',
            bookTitle: input.title,
            bookType: input.bookType,
            priceCoins: finalPrice
          }
        });
        coinsAfter = feeRes.balanceAfter;
      }

      const insRes = await client.query<BookRow>(
        `INSERT INTO library_books (
           author_user_id, author_uid_snapshot, author_name_snapshot,
           book_type, publish_mode, title, subtitle, summary,
           cover_style, language_tag, price_coins, royalty_fee_paid,
           chapters_json, pages_json, preview_pages, editor_version,
           vocab_cards_json, word_count
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15,$16,$17::jsonb,$18)
         RETURNING *`,
        [
          userId,
          uRow.firebase_uid || '',
          authorName,
          input.bookType,
          input.publishMode,
          input.title,
          input.subtitle || '',
          input.summary || '',
          input.coverStyle || 'classic_navy',
          input.languageTag || 'zh-TW',
          finalPrice,
          feeToPay,
          JSON.stringify(sanitizeJsonValue(chapters)),
          JSON.stringify(sanitizeJsonValue(pages)),
          previewPages,
          editorVersion,
          JSON.stringify(sanitizeJsonValue(vocabCards)),
          wordCount
        ]
      );

      const created = insRes.rows[0];
      await client.query(
        `INSERT INTO library_book_purchases (book_id, buyer_user_id, price_paid, author_share, acquired_mode)
         VALUES ($1, $2, 0, 0, 'author')
         ON CONFLICT (buyer_user_id, book_id) DO NOTHING`,
        [created.id, userId]
      );

      await client.query('COMMIT');
      const ownedSet = new Set([created.id]);
      return reply.code(201).send({
        ok: true,
        royaltyFeePaid: feeToPay,
        coinsBalance: coinsAfter,
        book: serializeBookDetail(created, ownedSet, userId)
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      const e = err as { statusCode?: number; code?: string; message?: string };
      return reply.code(e.statusCode || 400).send({
        ok: false,
        code: e.code || 'PUBLISH_FAILED',
        error: e.message || '發行書籍失敗'
      });
    } finally {
      client.release();
    }
  });

  // 4b. 作者重新編輯並更新已上架書籍（不重複收取版費）
  app.put('/v1/library/books/:bookId', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const bookId = String((req.params as { bookId?: string }).bookId || '').trim();
    if (!isUuidLike(bookId)) {
      return reply.code(400).send({ ok: false, error: '無效的書籍編號' });
    }
    const parsed = updateBookSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: '更新內容格式有誤，請檢查書名或頁面資料' });
    }

    const userId = req.authUser!.userId;
    const existRes = await pool.query<BookRow>(
      `SELECT * FROM library_books WHERE id = $1 AND is_deleted = FALSE LIMIT 1`,
      [bookId]
    );
    const existing = existRes.rows[0];
    if (!existing) return reply.code(404).send({ ok: false, error: '找不到此書籍' });
    if (existing.author_user_id !== userId && req.authUser!.role !== 'admin') {
      return reply.code(403).send({ ok: false, error: '僅限原作者或管理員編輯此書籍' });
    }

    const input = parsed.data;
    const nextTitle = input.title ?? existing.title;
    const nextSubtitle = input.subtitle !== undefined ? input.subtitle : existing.subtitle;
    const nextSummary = input.summary !== undefined ? input.summary : existing.summary;
    const nextBookType = input.bookType ?? existing.book_type;
    const nextCover = input.coverStyle ?? existing.cover_style;
    const nextLang = input.languageTag ?? existing.language_tag;
    const nextPreviewPages = input.previewPages !== undefined
      ? Math.max(1, Math.min(5, input.previewPages))
      : Math.max(1, Math.min(5, Number(existing.preview_pages) || 2));
    const nextChapters = input.chapters !== undefined ? input.chapters : (Array.isArray(existing.chapters_json) ? existing.chapters_json : []);
    const nextPages = input.pages !== undefined ? input.pages : (Array.isArray(existing.pages_json) ? existing.pages_json : []);
    const nextVocab = input.vocabCards !== undefined ? input.vocabCards : (Array.isArray(existing.vocab_cards_json) ? existing.vocab_cards_json : []);
    const nextEditorVer = input.editorVersion ?? (nextPages.length > 0 ? 2 : (Number(existing.editor_version) || 1));
    const nextPrice = existing.publish_mode === 'sell' && input.priceCoins !== undefined
      ? Math.max(LIBRARY_MIN_PRICE_COINS, Math.min(LIBRARY_MAX_PRICE_COINS, input.priceCoins))
      : existing.price_coins;
    const nextWordCount = computeBookWordCount(nextBookType, nextChapters, nextPages, nextVocab);

    const upd = await pool.query<BookRow>(
      `UPDATE library_books
       SET title = $1, subtitle = $2, summary = $3, book_type = $4,
           cover_style = $5, language_tag = $6, price_coins = $7,
           preview_pages = $8, editor_version = $9,
           chapters_json = $10::jsonb, pages_json = $11::jsonb,
           vocab_cards_json = $12::jsonb, word_count = $13, updated_at = now()
       WHERE id = $14
       RETURNING *`,
      [
        nextTitle,
        nextSubtitle,
        nextSummary,
        nextBookType,
        nextCover,
        nextLang,
        nextPrice,
        nextPreviewPages,
        nextEditorVer,
        JSON.stringify(sanitizeJsonValue(nextChapters)),
        JSON.stringify(sanitizeJsonValue(nextPages)),
        JSON.stringify(sanitizeJsonValue(nextVocab)),
        nextWordCount,
        bookId
      ]
    );
    const updated = upd.rows[0];
    return reply.send({
      ok: true,
      book: serializeBookDetail(updated, new Set([updated.id]), userId)
    });
  });

  // 5. 購買書籍或領取免費捐贈書（嚴格資料庫層 UNIQUE 防重複購買 ＋ 80% 作者分潤）
  app.post('/v1/library/books/:bookId/acquire', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const bookId = String((req.params as { bookId?: string }).bookId || '').trim();
    if (!isUuidLike(bookId)) {
      return reply.code(400).send({ ok: false, error: '無效的書籍編號' });
    }
    const userId = req.authUser!.userId;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const bookRes = await client.query<BookRow>(
        `SELECT * FROM library_books WHERE id = $1 AND is_deleted = FALSE FOR UPDATE`,
        [bookId]
      );
      const book = bookRes.rows[0];
      if (!book) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ ok: false, error: '找不到此書籍或已下架' });
      }

      if (book.author_user_id === userId) {
        await client.query('ROLLBACK');
        return reply.code(409).send({
          ok: false,
          code: 'ALREADY_OWNED',
          alreadyOwned: true,
          error: '這是您自己創作的書籍，已收錄於您的書櫃中'
        });
      }

      const existingOwn = await client.query<{ id: string }>(
        `SELECT id::text FROM library_book_purchases WHERE buyer_user_id = $1 AND book_id = $2 LIMIT 1`,
        [userId, bookId]
      );
      if (existingOwn.rows[0]) {
        await client.query('ROLLBACK');
        return reply.code(409).send({
          ok: false,
          code: 'ALREADY_OWNED',
          alreadyOwned: true,
          error: '您已經購買或收藏過此書籍，已防止重複扣款'
        });
      }

      const isPaid = book.publish_mode === 'sell' && Number(book.price_coins) > 0;
      const pricePaid = isPaid ? Math.max(0, Math.trunc(Number(book.price_coins) || 0)) : 0;
      const authorShare = isPaid ? Math.max(1, Math.floor(pricePaid * LIBRARY_AUTHOR_SHARE_RATE)) : 0;

      let coinsAfter: number | null = null;

      if (isPaid && pricePaid > 0) {
        const debit = await applyCoinDeltaTx(client, {
          userId,
          delta: -pricePaid,
          reason: 'store_purchase_debit',
          refType: 'library_book',
          refId: book.id,
          idempotencyKey: `lib_buy:${userId}:${book.id}`,
          metadata: { bookTitle: book.title, authorUserId: book.author_user_id }
        });
        coinsAfter = debit.balanceAfter;

        if (authorShare > 0 && book.author_user_id) {
          await applyCoinDeltaTx(client, {
            userId: book.author_user_id,
            delta: authorShare,
            reason: 'store_royalty_credit',
            refType: 'library_book',
            refId: book.id,
            idempotencyKey: `lib_royalty:${userId}:${book.id}`,
            actorUserId: userId,
            metadata: { bookTitle: book.title, buyerUserId: userId, pricePaid, rate: LIBRARY_AUTHOR_SHARE_RATE }
          });
        }
      } else {
        const balRes = await client.query<{ coins_balance: number }>(
          `SELECT coins_balance FROM users WHERE id = $1 LIMIT 1`,
          [userId]
        );
        coinsAfter = Math.max(0, Number(balRes.rows[0]?.coins_balance) || 0);
      }

      const insPurchase = await client.query<{ id: string }>(
        `INSERT INTO library_book_purchases (book_id, buyer_user_id, price_paid, author_share, acquired_mode)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (buyer_user_id, book_id) DO NOTHING
         RETURNING id::text`,
        [book.id, userId, pricePaid, authorShare, isPaid ? 'buy' : 'donate_claim']
      );

      if ((insPurchase.rowCount || 0) === 0) {
        await client.query('ROLLBACK');
        return reply.code(409).send({
          ok: false,
          code: 'ALREADY_OWNED',
          alreadyOwned: true,
          error: '您已經購買或收藏過此書籍，已防止重複扣款'
        });
      }

      const updatedBookRes = await client.query<BookRow>(
        `UPDATE library_books SET purchases_count = purchases_count + 1, updated_at = now() WHERE id = $1 RETURNING *`,
        [book.id]
      );

      await client.query('COMMIT');
      const finalBook = updatedBookRes.rows[0] || book;
      return reply.send({
        ok: true,
        pricePaid,
        authorShare,
        coinsBalance: coinsAfter,
        book: serializeBookDetail(finalBook, new Set([finalBook.id]), userId)
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      const e = err as { statusCode?: number; code?: string; message?: string };
      return reply.code(e.statusCode || 400).send({
        ok: false,
        code: e.code || 'ACQUIRE_FAILED',
        error: e.message || '取得書籍失敗'
      });
    } finally {
      client.release();
    }
  });

  // 6. 作者或管理員下架書籍
  app.delete('/v1/library/books/:bookId', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const bookId = String((req.params as { bookId?: string }).bookId || '').trim();
    if (!isUuidLike(bookId)) {
      return reply.code(400).send({ ok: false, error: '無效的書籍編號' });
    }
    const check = await pool.query<{ author_user_id: string }>(
      `SELECT author_user_id FROM library_books WHERE id = $1 AND is_deleted = FALSE LIMIT 1`,
      [bookId]
    );
    const row = check.rows[0];
    if (!row) return reply.code(404).send({ ok: false, error: '找不到此書籍' });
    if (row.author_user_id !== req.authUser!.userId && req.authUser!.role !== 'admin') {
      return reply.code(403).send({ ok: false, error: '僅限作者或管理員下架此書籍' });
    }
    await pool.query(`UPDATE library_books SET is_deleted = TRUE, updated_at = now() WHERE id = $1`, [bookId]);
    return { ok: true, deletedId: bookId };
  });

  // 7. UGC 檢舉不當書籍（符合 Apple App Store Guideline 1.2）
  app.post('/v1/library/books/:bookId/report', { preHandler: auth }, async (req: FastifyRequest, reply: FastifyReply) => {
    await ensureLibraryTables(pool);
    const bookId = String((req.params as { bookId?: string }).bookId || '').trim();
    if (!isUuidLike(bookId)) {
      return reply.code(400).send({ ok: false, error: '無效的書籍編號' });
    }
    const reason = String(((req.body || {}) as { reason?: string }).reason || '').trim().slice(0, 240);
    if (reason.length < 2) {
      return reply.code(400).send({ ok: false, error: '請填寫檢舉原因' });
    }
    await pool.query(
      `INSERT INTO library_book_reports (book_id, reporter_user_id, reason) VALUES ($1, $2, $3)`,
      [bookId, req.authUser!.userId, reason]
    );
    return { ok: true };
  });
}

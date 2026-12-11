import type pg from 'pg';
import type { ServerConfig } from '../config/env.js';
import { KOHAKU_PERMANENT_100 } from './kohakuPermanent100.js';

export interface HolidayDef {
  tag: string;
  month: number;
  day?: number; // 若為農曆或浮動節日則留空，整月融入生成主題
  region: 'TW' | 'JP' | 'TW+JP';
  zh: string;
  en: string;
  ja: string;
}

export const TW_JP_HOLIDAYS: HolidayDef[] = [
  // 1 月
  { tag: 'twjp:new_year', month: 1, day: 1, region: 'TW+JP', zh: '元旦與日本初詣正月', en: 'New Year’s Day & Hatsumode', ja: '元旦・初詣' },
  { tag: 'jp:coming_of_age', month: 1, region: 'JP', zh: '日本成人之日', en: 'Japan Coming of Age Day', ja: '成人の日' },
  { tag: 'tw:lunar_new_year_prep', month: 1, region: 'TW', zh: '台灣農曆年節與歲末辦年貨', en: 'Taiwan Lunar New Year Eve & Prep', ja: '台湾旧正月・年越し準備' },
  // 2 月
  { tag: 'jp:setsubun', month: 2, day: 3, region: 'JP', zh: '日本節分撒豆驅邪', en: 'Japan Setsubun Bean-Throwing', ja: '節分（豆まき）' },
  { tag: 'jp:foundation', month: 2, day: 11, region: 'JP', zh: '日本建國紀念日', en: 'Japan National Foundation Day', ja: '建国記念の日' },
  { tag: 'twjp:valentine', month: 2, day: 14, region: 'TW+JP', zh: '情人節巧克力', en: 'Valentine’s Day', ja: 'バレンタインデー' },
  { tag: 'tw:lantern_festival', month: 2, region: 'TW', zh: '台灣春節與元宵賞花燈猜燈謎', en: 'Taiwan Lunar New Year & Lantern Festival', ja: '台湾春節・元宵節ランタン祭り' },
  { tag: 'tw:228_peace', month: 2, day: 28, region: 'TW', zh: '台灣二二八和平紀念日連假', en: 'Taiwan Peace Memorial Day Holiday', ja: '台湾平和記念日連休' },
  // 3 月
  { tag: 'jp:hinamatsuri', month: 3, day: 3, region: 'JP', zh: '日本女兒節（雛祭り）', en: 'Japan Hinamatsuri (Doll Festival)', ja: 'ひな祭り' },
  { tag: 'twjp:white_day', month: 3, day: 14, region: 'TW+JP', zh: '白色情人節回禮', en: 'White Day', ja: 'ホワイトデー' },
  { tag: 'jp:vernal_sakura', month: 3, day: 20, region: 'JP', zh: '春分與日本櫻花季開幕', en: 'Vernal Equinox & Sakura Season', ja: '春分の日・桜開花' },
  // 4 月
  { tag: 'tw:childrens_qingming', month: 4, day: 4, region: 'TW', zh: '台灣兒童節與清明連假（吃潤餅）', en: 'Taiwan Children’s & Qingming Holiday', ja: '台湾こどもの日・清明節連休' },
  { tag: 'jp:hanami_new_term', month: 4, region: 'JP', zh: '日本賞櫻花見與新學期開學', en: 'Japan Hanami & New School Term', ja: 'お花見・新学期スタート' },
  { tag: 'jp:showa_gw', month: 4, day: 29, region: 'JP', zh: '日本昭和之日（黃金週開跑）', en: 'Japan Showa Day (Golden Week)', ja: '昭和の日（ゴールデンウィーク）' },
  // 5 月
  { tag: 'tw:labor_day', month: 5, day: 1, region: 'TW', zh: '五一勞動節', en: 'Labor Day', ja: 'メーデー（労働節）' },
  { tag: 'jp:golden_week_kodomo', month: 5, day: 5, region: 'JP', zh: '日本黃金週與鯉魚旗兒童節', en: 'Japan Golden Week & Children’s Day', ja: 'こどもの日（鯉のぼり）' },
  { tag: 'twjp:mothers_day', month: 5, region: 'TW+JP', zh: '溫馨母親節康乃馨', en: 'Mother’s Day', ja: '母の日' },
  // 6 月
  { tag: 'tw:dragon_boat', month: 6, region: 'TW', zh: '台灣端午節吃粽子划龍舟', en: 'Taiwan Dragon Boat Festival', ja: '台湾端午節（ちまき・ドラゴンボート）' },
  { tag: 'jp:tsuyu_hydrangea', month: 6, region: 'JP', zh: '日本梅雨季與紫陽花賞花', en: 'Japan Tsuyu Rainy Season & Hydrangeas', ja: '梅雨・紫陽花シーズン' },
  // 7 月
  { tag: 'jp:tanabata', month: 7, day: 7, region: 'JP', zh: '日本七夕許願短冊', en: 'Japan Tanabata Star Festival', ja: '七夕（短冊に願いを）' },
  { tag: 'jp:marine_day', month: 7, region: 'JP', zh: '日本海之日與夏日祭典', en: 'Japan Marine Day & Summer Matsuri', ja: '海の日・夏祭り' },
  { tag: 'tw:summer_vacation', month: 7, region: 'TW', zh: '暑假衝刺與盛夏芒果冰', en: 'Summer Vacation Study Boost', ja: '夏休み勉強ブースト' },
  // 8 月
  { tag: 'tw:fathers_day', month: 8, day: 8, region: 'TW', zh: '台灣八八父親節', en: 'Taiwan Father’s Day (8/8)', ja: '台湾父の日（8月8日）' },
  { tag: 'jp:obon_hanabi', month: 8, day: 15, region: 'JP', zh: '日本盂蘭盆節與夏夜花火大會', en: 'Japan Obon & Summer Fireworks Festival', ja: 'お盆・夏の大花火大会' },
  { tag: 'tw:qixi_ghost', month: 8, region: 'TW', zh: '台灣農曆七夕與中元普渡', en: 'Taiwan Qixi Festival', ja: '台湾旧暦七夕・中元節' },
  // 9 月
  { tag: 'jp:respect_aged_moon', month: 9, region: 'JP', zh: '日本敬老之日與十五夜賞月糰子', en: 'Japan Respect for the Aged & Tsukimi', ja: '敬老の日・十五夜お月見' },
  { tag: 'tw:mid_autumn', month: 9, region: 'TW', zh: '台灣中秋節賞月烤肉吃月餅', en: 'Taiwan Mid-Autumn Moon Festival', ja: '台湾中秋節（月餅・バーベキュー）' },
  { tag: 'tw:teachers_day', month: 9, day: 28, region: 'TW', zh: '台灣教師節', en: 'Taiwan Teachers’ Day', ja: '台湾教師の日' },
  // 10 月
  { tag: 'tw:double_ten', month: 10, day: 10, region: 'TW', zh: '台灣雙十國慶日與煙火', en: 'Taiwan Double Ten National Day', ja: '台湾双十節・花火' },
  { tag: 'jp:sports_autumn', month: 10, region: 'JP', zh: '日本運動之日與秋高氣爽紅葉季', en: 'Japan Sports Day & Autumn Foliage', ja: 'スポーツの日・秋の紅葉' },
  { tag: 'twjp:halloween', month: 10, day: 31, region: 'TW+JP', zh: '萬聖節變裝派對', en: 'Halloween Costume Night', ja: 'ハロウィンパーティー' },
  // 11 月
  { tag: 'jp:culture_day', month: 11, day: 3, region: 'JP', zh: '日本文化之日', en: 'Japan Culture Day', ja: '文化の日' },
  { tag: 'jp:shichigosan', month: 11, day: 15, region: 'JP', zh: '日本七五三與楓紅賞秋', en: 'Japan Shichi-Go-San & Autumn Leaves', ja: '七五三・紅葉狩り' },
  { tag: 'jp:labor_thanksgiving', month: 11, day: 23, region: 'JP', zh: '日本勤勞感謝之日', en: 'Japan Labor Thanksgiving Day', ja: '勤労感謝の日' },
  { tag: 'tw:november_autumn', month: 11, region: 'TW', zh: '立冬進補與秋季期中考應援', en: 'Winter Tonic & Midterm Study Cheer', ja: '立冬・中間試験応援' },
  // 12 月
  { tag: 'twjp:winter_solstice', month: 12, day: 21, region: 'TW+JP', zh: '冬至吃湯圓與日本柚子湯', en: 'Winter Solstice Tangyuan & Yuzu Bath', ja: '冬至（湯圓・ゆず湯）' },
  { tag: 'twjp:christmas', month: 12, day: 25, region: 'TW+JP', zh: '聖誕節點燈與台灣行憲紀念日', en: 'Christmas Illuminations', ja: 'クリスマスイルミネーション' },
  { tag: 'twjp:new_years_eve', month: 12, day: 31, region: 'TW+JP', zh: '跨年煙火與日本大晦日除夜鐘', en: 'New Year’s Eve Fireworks & Omisoka', ja: '大晦日・除夜の鐘・カウントダウン' }
];

export interface KikaPhraseRow {
  id: string;
  pool_type: 'permanent' | 'monthly_ai' | 'current_event';
  permanent_key: string | null;
  month_key: string;
  title_zh: string;
  body_zh: string;
  title_en: string;
  body_en: string;
  title_ja: string;
  body_ja: string;
  holiday_tag: string;
  is_priority: boolean;
  priority_start_date: string | Date | null;
  priority_end_date: string | Date | null;
  priority_start_ymd?: string | null;
  priority_end_ymd?: string | null;
  is_active: boolean;
  created_at: string | Date;
}

export function formatDateOnlyYmd(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const m = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  if (val instanceof Date && Number.isFinite(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const parsed = new Date(String(val));
  if (Number.isFinite(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export function getTaiwanDateParts(date = new Date()): { year: number; month: number; day: number; isoDate: string; monthKey: string } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const isoDate = fmt.format(date); // YYYY-MM-DD
  const [y, m, d] = isoDate.split('-').map((n) => Number(n));
  return { year: y, month: m, day: d, isoDate, monthKey: `${y}-${String(m).padStart(2, '0')}` };
}

export function getHolidaysForMonth(month: number): HolidayDef[] {
  return TW_JP_HOLIDAYS.filter((h) => h.month === month);
}

function stripEmoji(s: string): string {
  return String(s || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripThinkAndFence(raw: string): string {
  return String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
}

async function callAiJsonPrompt(config: ServerConfig, prompt: string, maxTokens = 4096): Promise<string> {
  if (config.geminiApiKey) {
    for (const model of ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-2.5-flash']) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': config.geminiApiKey
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.9,
                maxOutputTokens: maxTokens,
                responseMimeType: 'application/json'
              }
            })
          }
        );
        if (!resp.ok) continue;
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = stripThinkAndFence(data.candidates?.[0]?.content?.parts?.[0]?.text || '');
        if (text) return text;
      } catch {
        // try next model
      }
    }
  }

  if (config.groqApiKey) {
    for (const model of [config.groqModel || 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']) {
      try {
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.groqApiKey}`
          },
          body: JSON.stringify({
            model,
            temperature: 0.85,
            max_tokens: maxTokens,
            messages: [
              { role: 'system', content: 'Return strictly valid JSON array only. Do not use any emoji characters.' },
              { role: 'user', content: prompt }
            ]
          })
        });
        if (!resp.ok) continue;
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = stripThinkAndFence(data.choices?.[0]?.message?.content || '');
        if (text) return text;
      } catch {
        // try next model
      }
    }
  }
  return '';
}

export async function ensurePermanent100Seeded(pool: pg.Pool): Promise<number> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS kohaku_notification_phrases (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      pool_type TEXT NOT NULL CHECK (pool_type IN ('permanent', 'monthly_ai', 'current_event')),
      permanent_key TEXT UNIQUE,
      month_key TEXT NOT NULL DEFAULT '',
      title_zh TEXT NOT NULL,
      body_zh TEXT NOT NULL,
      title_en TEXT NOT NULL DEFAULT '',
      body_en TEXT NOT NULL DEFAULT '',
      title_ja TEXT NOT NULL DEFAULT '',
      body_ja TEXT NOT NULL DEFAULT '',
      holiday_tag TEXT NOT NULL DEFAULT '',
      is_priority BOOLEAN NOT NULL DEFAULT false,
      priority_start_date DATE,
      priority_end_date DATE,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_by UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  const countRes = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM kohaku_notification_phrases WHERE pool_type = 'permanent'`
  );
  if (Number(countRes.rows[0]?.cnt || 0) >= 100) {
    return Number(countRes.rows[0]?.cnt || 100);
  }
  for (const p of KOHAKU_PERMANENT_100) {
    await pool.query(
      `INSERT INTO kohaku_notification_phrases
        (pool_type, permanent_key, month_key, title_zh, body_zh, title_en, body_en, title_ja, body_ja, holiday_tag, is_priority, is_active)
       VALUES ('permanent', $1, 'permanent', $2, $3, $4, $5, $6, $7, '', false, true)
       ON CONFLICT (permanent_key) DO NOTHING`,
      [p.permanentKey, p.titleZh, p.bodyZh, p.titleEn, p.bodyEn, p.titleJa, p.bodyJa]
    );
  }
  return 100;
}

interface GeneratedPhraseItem {
  titleZh: string;
  bodyZh: string;
  titleEn: string;
  bodyEn: string;
  titleJa: string;
  bodyJa: string;
  holidayTag?: string;
}

function buildFallbackMonthlyPhrases(year: number, month: number, needed: number, existingTitles: Set<string>): GeneratedPhraseItem[] {
  const holidays = getHolidaysForMonth(month);
  const seasonZh = month <= 2 || month === 12 ? '冬日' : month <= 5 ? '春日' : month <= 8 ? '盛夏' : '秋意';
  const seasonEn = month <= 2 || month === 12 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn';
  const seasonJa = month <= 2 || month === 12 ? '冬' : month <= 5 ? '春' : month <= 8 ? '夏' : '秋';

  const result: GeneratedPhraseItem[] = [];
  const openersZh = [
    '狐安提醒你', '小狐發現好時機', '狐安耳朵動了一下', '今天的狐安報時', '藍圍巾狐狸的小約定',
    '狐安陪讀時光', '今日幸運小語', '今日記憶曲線通報', '狐安輕敲你的螢幕', '三分鐘單字儀式'
  ];
  const actionsZh = [
    '回來刷 5 張卡片把今日進度點亮吧！',
    '花 3 分鐘複習最容易忘的那幾張，記憶立刻翻倍！',
    '把待複習清空就幫你守住滿滿學習連勝！',
    '趁現在頭腦剛剛好，快來把連勝紀錄再加一天！',
    '趕快打開 LZHCard，狐安正舉著字卡等你翻面呢！',
    '完成 3 張複習就能讓狐安開心地搖大尾巴喔！',
    '把今天份單字收進口袋，明天醒來一定超有成就感！',
    '在開始下一局挑戰前，先一起秒殺眼前的待複習吧！',
    '聽兩句發音、翻五張卡，讓大腦保持最佳手感！',
    '每一張翻過去的卡都在悄悄為你累積超強實力！'
  ];

  for (let i = 0; result.length < needed && i < needed * 3; i++) {
    const h = holidays.length > 0 ? holidays[i % holidays.length] : null;
    const isHolidayVariant = Boolean(h && i % 2 === 0);
    const numTag = (i % 30) + 1;
    const titleZh = stripEmoji(
      isHolidayVariant && h
        ? `${h.zh}・${openersZh[i % openersZh.length]}`
        : `${month}月${seasonZh}第${numTag}日・${openersZh[i % openersZh.length]}`
    );
    if (existingTitles.has(titleZh)) continue;
    existingTitles.add(titleZh);

    const bodyZh = stripEmoji(
      isHolidayVariant && h
        ? `迎接${h.zh}的${seasonZh}氛圍！狐安陪你${actionsZh[i % actionsZh.length]}`
        : `${year}年${month}月的${seasonZh}微風好舒服，${actionsZh[(i + 3) % actionsZh.length]}`
    );
    const titleEn = stripEmoji(
      isHolidayVariant && h
        ? `${h.en} · Hu-an Study Note`
        : `${seasonEn.charAt(0).toUpperCase() + seasonEn.slice(1)} Day ${numTag} · Hu-an Reminder`
    );
    const bodyEn = stripEmoji(
      isHolidayVariant && h
        ? `Celebrating ${h.en}! Take 3 quick minutes with Hu-an to keep your streak shining.`
        : `Enjoy this ${seasonEn} day—flip 5 flashcards with Hu-an and lock your memory curve in!`
    );
    const titleJa = stripEmoji(
      isHolidayVariant && h
        ? `${h.ja}・こあんのお便り`
        : `${month}月の${seasonJa}便り #${numTag}・こあん`
    );
    const bodyJa = stripEmoji(
      isHolidayVariant && h
        ? `${h.ja}の気分を楽しみながら、こあん（狐安）と3分だけ単語カードを復習しよう！`
        : `${month}月の${seasonJa}の風と一緒に、今日も5枚だけサクッと復習して連続記録を守ろうね！`
    );

    result.push({
      titleZh,
      bodyZh,
      titleEn,
      bodyEn,
      titleJa,
      bodyJa,
      holidayTag: isHolidayVariant && h ? h.tag : ''
    });
  }
  return result;
}

function parseAiPhraseArray(raw: string): GeneratedPhraseItem[] {
  if (!raw) return [];
  try {
    const start = raw.indexOf('[');
    const end = raw.lastIndexOf(']');
    const slice = start >= 0 && end > start ? raw.slice(start, end + 1) : raw;
    const parsed = JSON.parse(slice);
    if (!Array.isArray(parsed)) return [];
    const out: GeneratedPhraseItem[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const titleZh = stripEmoji(String(r.titleZh || r.title_zh || r.title || '')).slice(0, 60);
      const bodyZh = stripEmoji(String(r.bodyZh || r.body_zh || r.body || '')).slice(0, 140);
      if (!titleZh || !bodyZh) continue;
      out.push({
        titleZh,
        bodyZh,
        titleEn: stripEmoji(String(r.titleEn || r.title_en || titleZh)).slice(0, 80),
        bodyEn: stripEmoji(String(r.bodyEn || r.body_en || bodyZh)).slice(0, 160),
        titleJa: stripEmoji(String(r.titleJa || r.title_ja || titleZh)).slice(0, 80),
        bodyJa: stripEmoji(String(r.bodyJa || r.body_ja || bodyZh)).slice(0, 160),
        holidayTag: stripEmoji(String(r.holidayTag || r.holiday_tag || '')).slice(0, 48)
      });
    }
    return out;
  } catch {
    return [];
  }
}

let monthlyRefreshInFlight: Promise<{ monthKey: string; inserted: number; deletedOld: number; aiCount: number }> | null = null;

/**
 * 每月自動生成 100 句全新台日節日融合三語悸火通知，並刪除舊月份 monthly_ai 句子（永久 100 句與管理員時事句絕不刪除）
 */
export async function refreshMonthlyAiPhrases(
  pool: pg.Pool,
  config: ServerConfig,
  options?: { monthKey?: string; force?: boolean }
): Promise<{ monthKey: string; inserted: number; deletedOld: number; aiCount: number }> {
  await ensurePermanent100Seeded(pool);
  const nowParts = getTaiwanDateParts();
  const targetMonthKey = options?.monthKey && /^\d{4}-\d{2}$/.test(options.monthKey)
    ? options.monthKey
    : nowParts.monthKey;
  const [yearNum, monthNum] = targetMonthKey.split('-').map((n) => Number(n));

  if (!options?.force) {
    const curCnt = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM kohaku_notification_phrases WHERE pool_type = 'monthly_ai' AND month_key = $1`,
      [targetMonthKey]
    );
    if (Number(curCnt.rows[0]?.cnt || 0) >= 100) {
      // 順便確保舊月份動態句已清理乾淨
      const del = await pool.query(
        `DELETE FROM kohaku_notification_phrases WHERE pool_type = 'monthly_ai' AND month_key <> $1`,
        [targetMonthKey]
      );
      return { monthKey: targetMonthKey, inserted: 0, deletedOld: del.rowCount || 0, aiCount: 100 };
    }
  }

  if (monthlyRefreshInFlight) return monthlyRefreshInFlight;

  monthlyRefreshInFlight = (async () => {
    const holidays = getHolidaysForMonth(monthNum);
    const holidaySummary = holidays.map((h) => `${h.tag} (${h.region}): ${h.zh} / ${h.en} / ${h.ja}`).join('\n');
    const collected: GeneratedPhraseItem[] = [];
    const seenTitles = new Set<string>();

    // 分 4 批 × 25 句呼叫 AI 生成 100 句，避免單次 token 截斷
    const batches = [
      '第 1 批（著重本月台灣與日本節日慶典、時令與愉快日常互動）',
      '第 2 批（著重狐安舉起字卡、搖尾巴與可愛鼓勵的活潑風格）',
      '第 3 批（著重早中晚通勤、睡前黃金記憶與 FSRS 效率提醒）',
      '第 4 批（著重溫柔打氣、考試衝刺陪伴與週末輕量維持連勝）'
    ];

    for (const batchTheme of batches) {
      if (collected.length >= 100) break;
      const prompt = `你是 LZHCard 學習 App 的藍圍巾可愛小狐狸嚮導「狐安（Hu-an / こあん）」，圓滾滾又機靈熱情，每天準時提醒使用者回來背單字。
請為 ${yearNum} 年 ${monthNum} 月生成 25 則「完全不重複」的推播通知文案（${batchTheme}），並自然融入以下本月台灣與日本節日或時令文化：
${holidaySummary || '本月當季台灣與日本生活時令'}

嚴格規範：
1. 絕對不可使用任何表情符號（Emoji）！
2. 每則包含繁體中文（台灣慣用語）、英文、日文三語原生自然表達（非生硬機翻）。
3. title 限 18 字以內，body 限 45 字以內。
4. 若該則對應上述某個節日，請在 holidayTag 填入對應 tag（否則填 ""）。
5. 只回傳純 JSON 陣列，格式如下：
[{"titleZh":"...","bodyZh":"...","titleEn":"...","bodyEn":"...","titleJa":"...","bodyJa":"...","holidayTag":""}]`;

      const raw = await callAiJsonPrompt(config, prompt, 3600);
      const parsed = parseAiPhraseArray(raw);
      for (const item of parsed) {
        if (collected.length >= 100) break;
        if (seenTitles.has(item.titleZh)) continue;
        seenTitles.add(item.titleZh);
        collected.push(item);
      }
    }

    const aiCount = collected.length;
    if (collected.length < 100) {
      const fallback = buildFallbackMonthlyPhrases(yearNum, monthNum, 100 - collected.length, seenTitles);
      collected.push(...fallback);
    }

    const client = await pool.connect();
    let deletedOld = 0;
    try {
      await client.query('BEGIN');
      // 清除舊月份與同月舊批 monthly_ai（絕不觸碰 permanent 永久 100 句與 current_event 管理員時事句！）
      const delRes = await client.query(
        `DELETE FROM kohaku_notification_phrases WHERE pool_type = 'monthly_ai'`
      );
      deletedOld = delRes.rowCount || 0;

      for (const item of collected.slice(0, 100)) {
        await client.query(
          `INSERT INTO kohaku_notification_phrases
            (pool_type, month_key, title_zh, body_zh, title_en, body_en, title_ja, body_ja, holiday_tag, is_priority, is_active)
           VALUES ('monthly_ai', $1, $2, $3, $4, $5, $6, $7, $8, false, true)`,
          [
            targetMonthKey,
            item.titleZh,
            item.bodyZh,
            item.titleEn,
            item.bodyEn,
            item.titleJa,
            item.bodyJa,
            item.holidayTag || ''
          ]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    return { monthKey: targetMonthKey, inserted: Math.min(100, collected.length), deletedOld, aiCount };
  })();

  try {
    return await monthlyRefreshInFlight;
  } finally {
    monthlyRefreshInFlight = null;
  }
}

/**
 * 管理員依「時事主題」一鍵讓 AI 即時生成三語悸火通知
 */
export async function generateCurrentEventPhrasesWithAi(
  config: ServerConfig,
  topic: string,
  count = 5
): Promise<{ items: GeneratedPhraseItem[]; usedAi: boolean }> {
  const safeCount = Math.max(1, Math.min(20, Math.round(Number(count) || 5)));
  const cleanTopic = stripEmoji(topic).slice(0, 200);
  const prompt = `你是 LZHCard 學習 App 的藍圍巾可愛小狐狸嚮導「狐安（Hu-an / こあん）」，活潑可愛、總是用心鼓勵大家每天回來背單字。
管理員交辦了一個最新時事／節日／活動主題：「${cleanTopic}」。
請根據這個時事主題，撰寫 ${safeCount} 則「完全不同角度、自然有趣、不僵硬」的推播通知文案。

嚴格規範：
1. 絕對不可包含任何表情符號（Emoji）！
2. 每則需提供繁體中文（台灣慣用語）、英文、日文三語原生對應文案。
3. title 限 20 字以內，body 限 48 字以內，要自然結合「${cleanTopic}」與背單字／複習提醒。
4. 嚴格只回傳純 JSON 陣列：
[{"titleZh":"...","bodyZh":"...","titleEn":"...","bodyEn":"...","titleJa":"...","bodyJa":"...","holidayTag":"event:custom"}]`;

  const raw = await callAiJsonPrompt(config, prompt, 2400);
  const parsed = parseAiPhraseArray(raw);
  if (parsed.length > 0) {
    return {
      items: parsed.slice(0, safeCount).map((x) => ({ ...x, holidayTag: x.holidayTag || 'event:custom' })),
      usedAi: true
    };
  }

  // 若目前環境無 AI 金鑰，提供結構完整的時事模板供管理員直接微調
  const fallback: GeneratedPhraseItem[] = [];
  for (let i = 0; i < safeCount; i++) {
    fallback.push({
      titleZh: stripEmoji(`${cleanTopic.slice(0, 12)}・狐安快報 #${i + 1}`),
      bodyZh: stripEmoji(`大家都在聊「${cleanTopic.slice(0, 20)}」！趁熱血時刻跟狐安刷 5 張單字一起跟上話題吧！`),
      titleEn: `Trending Now · Hu-an #${i + 1}`,
      bodyEn: `Everyone is talking about "${cleanTopic.slice(0, 28)}"—take 3 minutes to review cards with Hu-an!`,
      titleJa: `トレンド速報・こあん #${i + 1}`,
      bodyJa: `いま話題の「${cleanTopic.slice(0, 18)}」に合わせて、こあん（狐安）と5枚だけサクッと復習しよう！`,
      holidayTag: 'event:custom'
    });
  }
  return { items: fallback, usedAi: false };
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 產生未來 N 天每日不重複的悸火通知排程：
 * 1) 優先插播：當日落在生效區間（priority_start_date ~ priority_end_date）的時事優先句
 * 2) 次優先：命中當日台灣／日本節日之當月 AI 句
 * 3) 一般輪替：混合「本月 100 句 AI 句＋永久 100 句精選＋已過優先期的歷史時事句」，依日期雜湊保證每日不同
 */
export async function buildDailyNotificationSchedule(
  pool: pg.Pool,
  config: ServerConfig,
  days = 14
): Promise<Array<{
  date: string;
  id: string;
  poolType: string;
  holidayTag: string;
  isPriority: boolean;
  createdAt: number;
  titleZh: string;
  bodyZh: string;
  titleEn: string;
  bodyEn: string;
  titleJa: string;
  bodyJa: string;
}>> {
  await ensurePermanent100Seeded(pool);
  const safeDays = Math.max(1, Math.min(30, Math.round(Number(days) || 14)));
  const nowParts = getTaiwanDateParts();

  // 背景確保本月 100 句存在（若尚未生成不阻塞太久，優先快速回傳並在背景補齊）
  const curMonthRes = await pool.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM kohaku_notification_phrases WHERE pool_type = 'monthly_ai' AND month_key = $1`,
    [nowParts.monthKey]
  );
  if (Number(curMonthRes.rows[0]?.cnt || 0) < 10) {
    void refreshMonthlyAiPhrases(pool, config, { monthKey: nowParts.monthKey }).catch(() => {});
  }

  const allRes = await pool.query<KikaPhraseRow>(
    `SELECT *,
            TO_CHAR(priority_start_date, 'YYYY-MM-DD') AS priority_start_ymd,
            TO_CHAR(priority_end_date, 'YYYY-MM-DD') AS priority_end_ymd
     FROM kohaku_notification_phrases
     WHERE is_active = true
     ORDER BY created_at DESC`
  );
  const rows = allRes.rows;
  const usedIds = new Set<string>();
  const schedule = [];

  for (let offset = 0; offset < safeDays; offset++) {
    const dt = new Date(Date.now() + offset * 86_400_000);
    const parts = getTaiwanDateParts(dt);
    const iso = parts.isoDate;

    // 1. 優先插播：管理員時事句（生效中：未設日期或介於 start..end 之間，使用純 YYYY-MM-DD 避免 pg Date 物件轉字串比對失效）
    const activePriority = rows.filter((r) => {
      if (r.pool_type !== 'current_event' || !r.is_priority) return false;
      const startYmd = r.priority_start_ymd || formatDateOnlyYmd(r.priority_start_date);
      const endYmd = r.priority_end_ymd || formatDateOnlyYmd(r.priority_end_date);
      const startOk = !startYmd || startYmd <= iso;
      const endOk = !endYmd || endYmd >= iso;
      return startOk && endOk;
    });
    let picked = activePriority.find((r) => !usedIds.has(r.id)) || null;

    // 2. 次優先：當日剛好為台日指定節日
    if (!picked) {
      const exactHolidays = TW_JP_HOLIDAYS.filter((h) => h.month === parts.month && h.day === parts.day).map((h) => h.tag);
      if (exactHolidays.length > 0) {
        const holMatches = rows.filter((r) => exactHolidays.includes(r.holiday_tag) && !usedIds.has(r.id));
        if (holMatches.length > 0) {
          picked = holMatches[deterministicHash(`${iso}:hol`) % holMatches.length];
        }
      }
    }

    // 3. 一般池輪替（當月 AI 句 ＋ 永久 100 句 ＋ 已過優先期退回一般庫的時事句）
    if (!picked) {
      const generalPool = rows.filter((r) => {
        if (usedIds.has(r.id)) return false;
        if (r.pool_type === 'permanent' || r.pool_type === 'monthly_ai') return true;
        if (r.pool_type === 'current_event') {
          const endYmd = r.priority_end_ymd || formatDateOnlyYmd(r.priority_end_date);
          const expired = Boolean(endYmd && endYmd < iso);
          return !r.is_priority || expired;
        }
        return false;
      });
      const source = generalPool.length > 0 ? generalPool : rows;
      if (source.length > 0) {
        picked = source[deterministicHash(`${iso}:daily`) % source.length];
      }
    }

    if (picked) {
      usedIds.add(picked.id);
      const createdMs = picked.created_at ? new Date(picked.created_at).getTime() : 0;
      schedule.push({
        date: iso,
        id: picked.id,
        poolType: picked.pool_type,
        holidayTag: picked.holiday_tag || '',
        isPriority: Boolean(picked.is_priority),
        createdAt: Number.isFinite(createdMs) ? createdMs : 0,
        titleZh: picked.title_zh,
        bodyZh: picked.body_zh,
        titleEn: picked.title_en || picked.title_zh,
        bodyEn: picked.body_en || picked.body_zh,
        titleJa: picked.title_ja || picked.title_zh,
        bodyJa: picked.body_ja || picked.body_zh
      });
    }
  }

  return schedule;
}

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { authorizeAndConsumeQuotaPg } from '../ai/quotaEngine.js';
import type { ServerConfig } from '../config/env.js';
import { sanitizeJsonValue } from '../etl/normalizers.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface LearningRoutesDeps {
  pool: pg.Pool;
  config: ServerConfig;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

export type CardMode =
  | 'multi_field'
  | 'image_occlusion'
  | 'cloze'
  | 'hierarchy_tag'
  | 'scenario_problem'
  | 'comparison_diagnosis';

export const VALID_CARD_MODES: CardMode[] = [
  'multi_field',
  'image_occlusion',
  'cloze',
  'hierarchy_tag',
  'scenario_problem',
  'comparison_diagnosis'
];

export interface ClozeItem {
  index: number;
  answer: string;
  hint: string;
}

export interface GeneratedCardSpec {
  cardKey: string;
  mode: CardMode;
  prompt: Record<string, unknown>;
  answer: Record<string, unknown>;
}

export interface ImageOcclusionMask {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export const DOMAIN_PRESETS: Record<
  string,
  {
    name: string;
    icon: string;
    color: string;
    defaultModes: CardMode[];
    defaultFields: Array<{ key: string; label: string; foldable?: boolean; isHint?: boolean }>;
  }
> = {
  language: {
    name: '語言學習',
    icon: 'fa-language',
    color: 'indigo',
    defaultModes: ['multi_field', 'cloze'],
    defaultFields: [
      { key: 'term', label: '單字／片語' },
      { key: 'pos', label: '詞性', foldable: true },
      { key: 'meaning', label: '中文意思' },
      { key: 'example', label: '例句', foldable: true }
    ]
  },
  math: {
    name: '數學',
    icon: 'fa-square-root-variable',
    color: 'blue',
    defaultModes: ['scenario_problem', 'cloze', 'comparison_diagnosis'],
    defaultFields: [
      { key: 'theorem', label: '定理／公式名稱' },
      { key: 'formula', label: '公式內容' },
      { key: 'condition', label: '適用條件', isHint: true },
      { key: 'example', label: '典型例題', foldable: true }
    ]
  },
  science: {
    name: '自然科學（物理／化學／生物）',
    icon: 'fa-atom',
    color: 'emerald',
    defaultModes: ['multi_field', 'cloze', 'scenario_problem', 'image_occlusion'],
    defaultFields: [
      { key: 'concept', label: '概念／元素／定律' },
      { key: 'symbol', label: '符號／公式' },
      { key: 'properties', label: '性質／原理' },
      { key: 'application', label: '應用與實驗', foldable: true }
    ]
  },
  medicine: {
    name: '醫學與解剖學',
    icon: 'fa-stethoscope',
    color: 'rose',
    defaultModes: ['image_occlusion', 'multi_field', 'comparison_diagnosis'],
    defaultFields: [
      { key: 'structure', label: '結構／肌肉名稱' },
      { key: 'origin', label: '起點（Origin）' },
      { key: 'insertion', label: '止點（Insertion）' },
      { key: 'nerve', label: '支配神經' },
      { key: 'function', label: '主要功能', foldable: true }
    ]
  },
  law: {
    name: '法律',
    icon: 'fa-scale-balanced',
    color: 'amber',
    defaultModes: ['cloze', 'comparison_diagnosis', 'scenario_problem'],
    defaultFields: [
      { key: 'article', label: '法條／原則名稱' },
      { key: 'elements', label: '構成要件' },
      { key: 'effect', label: '法律效果' },
      { key: 'exception', label: '例外與爭點', foldable: true }
    ]
  },
  history: {
    name: '歷史',
    icon: 'fa-landmark',
    color: 'orange',
    defaultModes: ['multi_field', 'hierarchy_tag', 'comparison_diagnosis'],
    defaultFields: [
      { key: 'event', label: '事件／人物' },
      { key: 'era', label: '年代／時期', isHint: true },
      { key: 'cause', label: '背景與成因' },
      { key: 'impact', label: '歷史影響', foldable: true }
    ]
  },
  geography: {
    name: '地理',
    icon: 'fa-earth-asia',
    color: 'teal',
    defaultModes: ['image_occlusion', 'multi_field', 'hierarchy_tag'],
    defaultFields: [
      { key: 'region', label: '地區／地形名稱' },
      { key: 'climate', label: '氣候與特徵' },
      { key: 'economy', label: '產業與人文', foldable: true }
    ]
  },
  programming: {
    name: '程式設計',
    icon: 'fa-code',
    color: 'violet',
    defaultModes: ['cloze', 'scenario_problem', 'comparison_diagnosis'],
    defaultFields: [
      { key: 'topic', label: '語法／演算法名稱' },
      { key: 'syntax', label: '程式碼範例' },
      { key: 'complexity', label: '時間／空間複雜度', isHint: true },
      { key: 'pitfall', label: '常見錯誤與陷阱', foldable: true }
    ]
  },
  certification: {
    name: '專業證照考試',
    icon: 'fa-certificate',
    color: 'cyan',
    defaultModes: ['cloze', 'scenario_problem', 'comparison_diagnosis'],
    defaultFields: [
      { key: 'topic', label: '考點名稱' },
      { key: 'rule', label: '核心規範／定義' },
      { key: 'case', label: '實務應用情境', foldable: true }
    ]
  },
  custom: {
    name: '自訂領域',
    icon: 'fa-layer-group',
    color: 'slate',
    defaultModes: ['multi_field', 'cloze', 'hierarchy_tag'],
    defaultFields: [
      { key: 'front', label: '題目／概念' },
      { key: 'back', label: '解答／重點' },
      { key: 'note', label: '補充說明', foldable: true }
    ]
  }
};

export function parseClozeDeletions(rawText: string): ClozeItem[] {
  const text = String(rawText || '');
  const regex = /\{\{c(\d+)::([^}:]+?)(?:::([^}]+?))?\}\}/gi;
  const items: ClozeItem[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const idx = Math.max(1, Math.min(20, Number(m[1]) || 1));
    items.push({
      index: idx,
      answer: String(m[2] || '').trim(),
      hint: String(m[3] || '').trim()
    });
  }
  return items;
}

export function renderClozePrompt(rawText: string, targetIndex: number, showHint = true): string {
  const regex = /\{\{c(\d+)::([^}:]+?)(?:::([^}]+?))?\}\}/gi;
  return String(rawText || '').replace(regex, (_full, idxStr, ans, hint) => {
    const idx = Number(idxStr) || 1;
    if (idx === targetIndex) {
      if (showHint && hint) return `[... ${String(hint).trim()} ...]`;
      return '[...]';
    }
    return String(ans || '').trim();
  });
}

export function computeRecommendedDailyPlan(dailyMinutes: number): {
  dailyMinutes: number;
  suggestedNewCards: number;
  suggestedReviewCards: number;
  note: string;
} {
  const mins = Math.max(5, Math.min(240, Math.round(Number(dailyMinutes) || 20)));
  const suggestedNewCards = Math.max(5, Math.min(60, Math.round(mins * 0.6)));
  const suggestedReviewCards = Math.max(15, Math.min(240, Math.round(mins * 2.2)));
  return {
    dailyMinutes: mins,
    suggestedNewCards,
    suggestedReviewCards,
    note: '此為依每日可用時間估算的初始建議量，不會更動底層 FSRS 記憶排程演算法。'
  };
}

export function generateCardsFromNote(note: {
  mode: CardMode;
  title: string;
  fields: Record<string, unknown>;
  tags?: string[];
  tagPath?: string;
  prerequisites?: string[];
  relatedNotes?: string[];
  hint?: string;
  extendedExplanation?: string;
  media?: Record<string, unknown>;
}): GeneratedCardSpec[] {
  const mode = note.mode;
  const fields = note.fields || {};
  const baseMeta = {
    title: note.title || '',
    tags: Array.isArray(note.tags) ? note.tags : [],
    tagPath: note.tagPath || '',
    prerequisites: Array.isArray(note.prerequisites) ? note.prerequisites : [],
    relatedNotes: Array.isArray(note.relatedNotes) ? note.relatedNotes : [],
    hint: note.hint || '',
    extendedExplanation: note.extendedExplanation || ''
  };

  if (mode === 'cloze') {
    const clozeText = String(fields.clozeText || fields.text || note.title || '');
    const parsed = parseClozeDeletions(clozeText);
    const uniqueIndices = Array.from(new Set(parsed.map((p) => p.index))).sort((a, b) => a - b);
    if (uniqueIndices.length === 0) {
      return [
        {
          cardKey: 'cloze:c1',
          mode,
          prompt: { ...baseMeta, text: clozeText, clozeIndex: 1, showHint: Boolean(fields.showHint !== false) },
          answer: { fullText: clozeText, answers: [] }
        }
      ];
    }
    return uniqueIndices.map((cIdx) => {
      const targetItems = parsed.filter((p) => p.index === cIdx);
      return {
        cardKey: `cloze:c${cIdx}`,
        mode,
        prompt: {
          ...baseMeta,
          clozeIndex: cIdx,
          maskedText: renderClozePrompt(clozeText, cIdx, fields.showHint !== false),
          maskedNoHint: renderClozePrompt(clozeText, cIdx, false),
          hints: targetItems.map((t) => t.hint).filter(Boolean)
        },
        answer: {
          fullText: renderClozePrompt(clozeText, -1, false),
          answers: targetItems.map((t) => t.answer)
        }
      };
    });
  }

  if (mode === 'image_occlusion') {
    const media = note.media || {};
    const imageUrl = String(media.imageUrl || media.imageDataUrl || '');
    const masksRaw = Array.isArray(media.masks) ? (media.masks as ImageOcclusionMask[]) : [];
    const masks = masksRaw
      .filter((m) => m && typeof m === 'object' && String(m.id || '').trim())
      .map((m) => ({
        id: String(m.id).trim(),
        x: Number(m.x) || 0,
        y: Number(m.y) || 0,
        w: Math.max(0.01, Number(m.w) || 0.1),
        h: Math.max(0.01, Number(m.h) || 0.1),
        label: String(m.label || '').trim()
      }));

    if (masks.length === 0) {
      return [
        {
          cardKey: 'occ:default',
          mode,
          prompt: { ...baseMeta, imageUrl, masks: [], targetMaskId: '' },
          answer: { imageUrl, masks: [], label: String(fields.answer || note.title || '') }
        }
      ];
    }

    return masks.map((mask) => ({
      cardKey: `occ:${mask.id}`,
      mode,
      prompt: {
        ...baseMeta,
        imageUrl,
        masks,
        targetMaskId: mask.id
      },
      answer: {
        imageUrl,
        masks,
        targetMaskId: mask.id,
        label: mask.label || '已揭曉遮罩區域'
      }
    }));
  }

  if (mode === 'scenario_problem') {
    return [
      {
        cardKey: 'scenario:main',
        mode,
        prompt: {
          ...baseMeta,
          scenario: String(fields.scenario || fields.question || note.title || ''),
          answerType: String(fields.answerType || 'text'), // text | numeric | formula
          subSteps: Array.isArray(fields.subSteps) ? fields.subSteps : []
        },
        answer: {
          standardAnswer: String(fields.standardAnswer || fields.answer || ''),
          solutionSteps: Array.isArray(fields.solutionSteps)
            ? fields.solutionSteps
            : String(fields.solutionSteps || '')
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
          keyConcepts: Array.isArray(fields.keyConcepts)
            ? fields.keyConcepts
            : String(fields.keyConcepts || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
        }
      }
    ];
  }

  if (mode === 'comparison_diagnosis') {
    const conceptA = String(fields.conceptA || '概念 A').trim();
    const conceptB = String(fields.conceptB || '概念 B').trim();
    const cards: GeneratedCardSpec[] = [
      {
        cardKey: 'cmp:diff',
        mode,
        prompt: {
          ...baseMeta,
          questionType: 'difference',
          conceptA,
          conceptB,
          promptText: `請比較「${conceptA}」與「${conceptB}」的核心差異與辨識依據`
        },
        answer: {
          differences: String(fields.differences || ''),
          criteria: String(fields.criteria || ''),
          commonMistakes: String(fields.commonMistakes || '')
        }
      }
    ];
    if (String(fields.diagnosticScenario || '').trim()) {
      cards.push({
        cardKey: 'cmp:diagnose',
        mode,
        prompt: {
          ...baseMeta,
          questionType: 'diagnosis',
          conceptA,
          conceptB,
          diagnosticScenario: String(fields.diagnosticScenario || '').trim()
        },
        answer: {
          correctConcept: String(fields.correctConcept || conceptA).trim(),
          criteria: String(fields.criteria || ''),
          commonMistakes: String(fields.commonMistakes || '')
        }
      });
    }
    return cards;
  }

  if (mode === 'hierarchy_tag') {
    return [
      {
        cardKey: 'hier:main',
        mode,
        prompt: {
          ...baseMeta,
          concept: String(fields.concept || note.title || ''),
          question: String(fields.question || `請說明「${fields.concept || note.title || ''}」的核心定義與位置`)
        },
        answer: {
          summary: String(fields.answer || fields.summary || ''),
          extendedExplanation: note.extendedExplanation || String(fields.extendedExplanation || ''),
          prerequisites: baseMeta.prerequisites,
          relatedNotes: baseMeta.relatedNotes
        }
      }
    ];
  }

  // Default: Mode A (multi_field) — supports 1..N cards, forward & reverse, foldable/hint fields
  const fieldDefs = Array.isArray(fields._fieldOrder)
    ? (fields._fieldOrder as Array<{ key: string; label?: string; foldable?: boolean; isHint?: boolean }>)
    : Object.keys(fields)
        .filter((k) => !k.startsWith('_'))
        .map((k) => ({ key: k, label: k }));

  const rules = Array.isArray(fields._cardRules)
    ? (fields._cardRules as Array<{ key?: string; frontKeys: string[]; backKeys: string[]; reverse?: boolean }>)
    : [];

  if (rules.length > 0) {
    const out: GeneratedCardSpec[] = [];
    for (let i = 0; i < rules.length; i += 1) {
      const r = rules[i];
      const baseKey = String(r.key || `mf_${i + 1}`);
      const frontObj: Record<string, unknown> = {};
      const backObj: Record<string, unknown> = {};
      for (const k of r.frontKeys || []) frontObj[k] = fields[k] ?? '';
      for (const k of r.backKeys || []) backObj[k] = fields[k] ?? '';
      out.push({
        cardKey: `mf:${baseKey}:fwd`,
        mode,
        prompt: { ...baseMeta, direction: 'forward', fields: frontObj, fieldDefs },
        answer: { fields: backObj, allFields: fields }
      });
      if (r.reverse) {
        out.push({
          cardKey: `mf:${baseKey}:rev`,
          mode,
          prompt: { ...baseMeta, direction: 'reverse', fields: backObj, fieldDefs },
          answer: { fields: frontObj, allFields: fields }
        });
      }
    }
    if (out.length > 0) return out;
  }

  const keys = fieldDefs.map((f) => f.key).filter((k) => fields[k] !== undefined && String(fields[k]).trim() !== '');
  const primaryKey = keys[0] || 'front';
  const secondaryKeys = keys.slice(1);
  const reverseEnabled = Boolean(fields._enableReverse);

  const generated: GeneratedCardSpec[] = [
    {
      cardKey: 'mf:primary:fwd',
      mode,
      prompt: {
        ...baseMeta,
        direction: 'forward',
        primaryKey,
        primaryValue: fields[primaryKey] ?? note.title,
        fieldDefs
      },
      answer: {
        fields: Object.fromEntries(secondaryKeys.map((k) => [k, fields[k]])),
        allFields: fields
      }
    }
  ];

  if (reverseEnabled && secondaryKeys.length > 0) {
    const revKey = secondaryKeys[0];
    generated.push({
      cardKey: 'mf:primary:rev',
      mode,
      prompt: {
        ...baseMeta,
        direction: 'reverse',
        primaryKey: revKey,
        primaryValue: fields[revKey],
        fieldDefs
      },
      answer: {
        fields: { [primaryKey]: fields[primaryKey] ?? note.title },
        allFields: fields
      }
    });
  }

  return generated;
}

// FSRS-4.5 compatible review step (aligns with www/js/algorithm.js without modifying language SRS)
export function applyFsrsReviewStep(
  cur: {
    fsrs_state: number;
    stability: number;
    difficulty: number;
    reps: number;
    lapses: number;
  },
  rating: 1 | 2 | 3 | 4,
  nowMs = Date.now()
) {
  const DAY_MS = 24 * 60 * 60 * 1000;
  let stability = Number(cur.stability) || 0;
  let difficulty = Number(cur.difficulty) || 5.0;
  let reps = Number(cur.reps) || 0;
  let lapses = Number(cur.lapses) || 0;
  let state = Number(cur.fsrs_state) || 0;

  if (rating === 1) {
    lapses += 1;
    stability = Math.max(0.4, stability * 0.35 || 0.4);
    difficulty = Math.min(10, difficulty + 0.8);
    state = 3; // relearning
    return {
      fsrs_state: state,
      stability,
      difficulty,
      reps: reps + 1,
      lapses,
      last_review_ms: nowMs,
      next_review_ms: nowMs + 10 * 60 * 1000
    };
  }

  if (stability <= 0) {
    stability = rating === 2 ? 1.2 : rating === 3 ? 3.0 : 6.0;
    difficulty = rating === 2 ? 6.2 : rating === 3 ? 5.0 : 3.8;
  } else {
    const mult = rating === 2 ? 1.25 : rating === 3 ? 2.15 : 2.9;
    stability = Math.min(365, Math.max(0.5, stability * mult));
    difficulty = Math.max(1, Math.min(10, difficulty + (rating === 2 ? 0.25 : rating === 3 ? -0.1 : -0.45)));
  }

  state = 2; // review
  const intervalDays = Math.max(1, Math.min(365, Math.round(stability)));
  return {
    fsrs_state: state,
    stability: Number(stability.toFixed(4)),
    difficulty: Number(difficulty.toFixed(4)),
    reps: reps + 1,
    lapses,
    last_review_ms: nowMs,
    next_review_ms: nowMs + intervalDays * DAY_MS
  };
}

const onboardingCompleteSchema = z.object({
  learningGoal: z.string().trim().max(80).optional(),
  domains: z.array(z.string().trim().max(60)).max(12).optional(),
  customDomainName: z.string().trim().max(80).optional(),
  hasUpcomingExam: z.boolean().optional(),
  examName: z.string().trim().max(120).optional(),
  examSubject: z.string().trim().max(80).optional(),
  examDate: z.string().trim().max(20).optional(),
  preferredModes: z.array(z.enum(['multi_field', 'image_occlusion', 'cloze', 'hierarchy_tag', 'scenario_problem', 'comparison_diagnosis'])).max(6).optional(),
  dailyMinutes: z.number().min(5).max(240).optional(),
  nativeLang: z.string().trim().max(20).optional(),
  targetLang: z.string().trim().max(20).optional(),
  forceReconfigure: z.boolean().optional()
});

async function detectExistingUserStatus(pool: pg.Pool, userId: string) {
  const res = await pool.query<{
    onboarding_completed: boolean;
    onboarding_v2_done: boolean;
    onboarding_completed_at: Date | null;
    settings_initialized_version: number;
    learning_preferences: Record<string, unknown> | null;
    native_lang: string;
    target_lang: string;
    deck_cnt: string;
    card_cnt: string;
    study_cnt: string;
    subject_cnt: string;
    exam_cnt: string;
  }>(
    `SELECT COALESCE(us.onboarding_completed, FALSE) AS onboarding_completed,
            COALESCE(us.onboarding_v2_done, FALSE) AS onboarding_v2_done,
            us.onboarding_completed_at,
            COALESCE(us.settings_initialized_version, 0) AS settings_initialized_version,
            COALESCE(us.learning_preferences, '{}'::jsonb) AS learning_preferences,
            COALESCE(us.native_lang, 'zh-TW') AS native_lang,
            COALESCE(us.target_lang, 'en') AS target_lang,
            (SELECT COUNT(*)::text FROM decks WHERE user_id = $1) AS deck_cnt,
            (SELECT COUNT(*)::text FROM word_cards WHERE user_id = $1) AS card_cnt,
            (SELECT COUNT(*)::text FROM daily_study_activity WHERE user_id = $1) AS study_cnt,
            (SELECT COUNT(*)::text FROM learning_subjects WHERE user_id = $1) AS subject_cnt,
            (SELECT COUNT(*)::text FROM learning_exams WHERE user_id = $1) AS exam_cnt
     FROM users u
     LEFT JOIN user_settings us ON us.user_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [userId]
  );

  const row = res.rows[0];
  if (!row) {
    return {
      isExistingUser: false,
      needsOnboarding: true,
      onboardingCompleted: false,
      onboardingCompletedAt: null,
      settingsInitializedVersion: 0,
      preferences: {} as Record<string, unknown>,
      nativeLang: 'zh-TW',
      targetLang: 'en'
    };
  }

  const hasLegacyData =
    Number(row.deck_cnt || 0) > 0 ||
    Number(row.card_cnt || 0) > 0 ||
    Number(row.study_cnt || 0) > 0 ||
    Number(row.subject_cnt || 0) > 0 ||
    Number(row.exam_cnt || 0) > 0;

  const isExistingUser =
    Boolean(row.onboarding_completed) ||
    Boolean(row.onboarding_v2_done) ||
    Number(row.settings_initialized_version || 0) > 0 ||
    hasLegacyData;

  return {
    isExistingUser,
    needsOnboarding: !isExistingUser,
    onboardingCompleted: Boolean(row.onboarding_completed || isExistingUser),
    onboardingCompletedAt: row.onboarding_completed_at ? row.onboarding_completed_at.toISOString() : null,
    settingsInitializedVersion: Number(row.settings_initialized_version || 0),
    preferences: (row.learning_preferences || {}) as Record<string, unknown>,
    nativeLang: row.native_lang,
    targetLang: row.target_lang
  };
}

export async function registerLearningRoutes(app: FastifyInstance, deps: LearningRoutesDeps) {
  const { pool, config, authMiddleware } = deps;
  const authOpts = { allowTransitionFirebase: true };

  // 1. Server-authoritative onboarding status check
  app.get(
    '/v1/learning/onboarding-status',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const status = await detectExistingUserStatus(pool, userId);
      return { ok: true, ...status };
    }
  );

  // 2. Complete First-Time Personalization (never overwrites existing users unless forceReconfigure=true)
  app.post(
    '/v1/learning/onboarding/complete',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const parsed = onboardingCompleteSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return reply.code(400).send({ ok: false, error: '個人化設定參數格式錯誤' });
      }
      const userId = req.authUser!.userId;
      const data = parsed.data;
      const current = await detectExistingUserStatus(pool, userId);

      // Guardrail: Existing users MUST NOT be re-initialized unless explicitly requested
      if (current.isExistingUser && !data.forceReconfigure) {
        return reply.send({
          ok: true,
          skipped: true,
          reason: 'EXISTING_USER_PRESERVED',
          preferences: current.preferences
        });
      }

      const domains = (data.domains && data.domains.length > 0 ? data.domains : ['language']).slice(0, 8);
      const preferredModes: CardMode[] =
        data.preferredModes && data.preferredModes.length > 0
          ? data.preferredModes
          : ['multi_field', 'cloze'];
      const dailyPlan = computeRecommendedDailyPlan(data.dailyMinutes || 20);
      const hasExam = Boolean(data.hasUpcomingExam);
      const hasLanguage = domains.includes('language');
      const hasProfessional = domains.some((d) => d !== 'language');

      const homeModules: string[] = [];
      if (hasExam) homeModules.push('exams');
      if (hasLanguage) homeModules.push('language');
      if (hasProfessional) homeModules.push('knowledge');
      homeModules.push('ai_studio');

      const mergedPrefs: Record<string, unknown> = {
        ...current.preferences,
        learningGoal: data.learningGoal || current.preferences.learningGoal || 'general',
        domains,
        preferredModes,
        dailyMinutes: dailyPlan.dailyMinutes,
        suggestedNewCards: dailyPlan.suggestedNewCards,
        suggestedReviewCards: dailyPlan.suggestedReviewCards,
        hasUpcomingExam: hasExam,
        homeModules: Array.isArray(current.preferences.homeModules) && !data.forceReconfigure
          ? current.preferences.homeModules
          : homeModules
      };

      const client = await pool.connect();
      const createdSubjects: Array<Record<string, unknown>> = [];
      let createdExam: Record<string, unknown> | null = null;
      try {
        await client.query('BEGIN');

        await client.query(
          `INSERT INTO user_settings (
             user_id, native_lang, target_lang, onboarding_completed, onboarding_completed_at,
             settings_initialized_version, learning_preferences, updated_at
           ) VALUES ($1, $2, $3, TRUE, now(), 2, $4::jsonb, now())
           ON CONFLICT (user_id) DO UPDATE SET
             onboarding_completed = TRUE,
             onboarding_completed_at = COALESCE(user_settings.onboarding_completed_at, now()),
             settings_initialized_version = GREATEST(user_settings.settings_initialized_version, 2),
             learning_preferences = user_settings.learning_preferences || EXCLUDED.learning_preferences,
             native_lang = CASE WHEN $5::boolean THEN EXCLUDED.native_lang ELSE user_settings.native_lang END,
             target_lang = CASE WHEN $6::boolean THEN EXCLUDED.target_lang ELSE user_settings.target_lang END,
             updated_at = now()`,
          [
            userId,
            data.nativeLang || current.nativeLang || 'zh-TW',
            data.targetLang || current.targetLang || 'en',
            JSON.stringify(sanitizeJsonValue(mergedPrefs) || {}),
            Boolean(data.nativeLang && !current.isExistingUser),
            Boolean(data.targetLang && !current.isExistingUser)
          ]
        );

        // Create initial subjects for selected professional domains (skip if domain already exists)
        const existingSubRes = await client.query<{ domain_type: string; id: string; name: string }>(
          'SELECT id, domain_type, name FROM learning_subjects WHERE user_id = $1',
          [userId]
        );
        const existingDomains = new Set(existingSubRes.rows.map((r) => r.domain_type));

        let order = existingSubRes.rows.length;
        for (const dom of domains) {
          if (dom === 'language') continue; // language uses existing deck/card system seamlessly
          if (existingDomains.has(dom)) continue;
          const preset = DOMAIN_PRESETS[dom] || DOMAIN_PRESETS.custom;
          const subjName =
            dom === 'custom' && data.customDomainName ? data.customDomainName : preset.name;
          const insSub = await client.query<{ id: string; name: string; domain_type: string }>(
            `INSERT INTO learning_subjects (
               user_id, name, domain_type, icon, color, default_modes, sort_order
             ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
             RETURNING id, name, domain_type`,
            [
              userId,
              subjName,
              dom,
              preset.icon,
              preset.color,
              JSON.stringify(preset.defaultModes),
              order++
            ]
          );
          const sub = insSub.rows[0];
          createdSubjects.push(sub);

          // Create default template for this subject
          await client.query(
            `INSERT INTO card_templates (
               user_id, subject_id, name, domain_type, mode, fields_json, is_default
             ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, TRUE)`,
            [
              userId,
              sub.id,
              `${subjName}標準模板`,
              dom,
              preset.defaultModes[0] || 'multi_field',
              JSON.stringify(preset.defaultFields)
            ]
          );
        }

        // Create initial exam project if user indicated an upcoming exam
        if (hasExam && (data.examName || data.examSubject)) {
          const examName = String(data.examName || `${data.examSubject || '近期'}考試`).trim().slice(0, 120);
          const firstSub = createdSubjects[0] as { id?: string; name?: string; domain_type?: string } | undefined;
          const parsedDate =
            data.examDate && /^\d{4}-\d{2}-\d{2}$/.test(data.examDate) ? data.examDate : null;
          const insExam = await client.query<{ id: string; name: string; exam_date: string | null }>(
            `INSERT INTO learning_exams (
               user_id, name, subject_id, subject_name, domain_type, exam_date, review_config
             ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
             RETURNING id, name, exam_date::text`,
            [
              userId,
              examName,
              firstSub?.id || null,
              data.examSubject || firstSub?.name || '綜合科目',
              firstSub?.domain_type || domains[0] || 'custom',
              parsedDate,
              JSON.stringify({ preferredModes, dailyPlan })
            ]
          );
          createdExam = insExam.rows[0];
        }

        await client.query('COMMIT');
        return reply.send({
          ok: true,
          preferences: mergedPrefs,
          dailyPlan,
          createdSubjects,
          createdExam
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // 3. Update Learning Preferences (safe JSONB merge)
  app.patch(
    '/v1/learning/preferences',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as Record<string, unknown>;
      const patchObj: Record<string, unknown> = {};
      if (typeof body.learningGoal === 'string') patchObj.learningGoal = body.learningGoal.slice(0, 80);
      if (Array.isArray(body.domains)) patchObj.domains = body.domains.map((x) => String(x)).slice(0, 12);
      if (Array.isArray(body.preferredModes)) {
        patchObj.preferredModes = body.preferredModes.filter((m) => VALID_CARD_MODES.includes(m as CardMode));
      }
      if (Array.isArray(body.homeModules)) {
        patchObj.homeModules = body.homeModules.map((x) => String(x)).slice(0, 8);
      }
      if (typeof body.dailyMinutes === 'number') {
        const plan = computeRecommendedDailyPlan(body.dailyMinutes);
        patchObj.dailyMinutes = plan.dailyMinutes;
        patchObj.suggestedNewCards = plan.suggestedNewCards;
        patchObj.suggestedReviewCards = plan.suggestedReviewCards;
      }

      const res = await pool.query<{ learning_preferences: Record<string, unknown> }>(
        `INSERT INTO user_settings (user_id, learning_preferences, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (user_id) DO UPDATE SET
           learning_preferences = user_settings.learning_preferences || EXCLUDED.learning_preferences,
           updated_at = now()
         RETURNING learning_preferences`,
        [userId, JSON.stringify(sanitizeJsonValue(patchObj) || {})]
      );
      return reply.send({ ok: true, preferences: res.rows[0]?.learning_preferences || {} });
    }
  );

  // 4. Learning Subjects CRUD
  app.get(
    '/v1/learning/subjects',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const res = await pool.query(
        `SELECT s.*,
                (SELECT COUNT(*)::int FROM learning_notes n WHERE n.subject_id = s.id) AS note_count,
                (SELECT COUNT(*)::int FROM learning_cards c WHERE c.subject_id = s.id) AS card_count,
                (SELECT COUNT(*)::int FROM learning_cards c WHERE c.subject_id = s.id AND c.next_review_ms <= $2) AS due_count
         FROM learning_subjects s
         WHERE s.user_id = $1
         ORDER BY s.sort_order ASC, s.created_at ASC`,
        [userId, Date.now()]
      );
      return { ok: true, subjects: res.rows, domainPresets: DOMAIN_PRESETS };
    }
  );

  app.post(
    '/v1/learning/subjects',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as Record<string, unknown>;
      const domainType = String(body.domainType || 'custom').trim().slice(0, 40);
      const preset = DOMAIN_PRESETS[domainType] || DOMAIN_PRESETS.custom;
      const name = String(body.name || preset.name).trim().slice(0, 80);
      if (!name) return reply.code(400).send({ ok: false, error: '請輸入科目名稱' });

      const defaultModes = Array.isArray(body.defaultModes) && body.defaultModes.length > 0
        ? body.defaultModes.filter((m) => VALID_CARD_MODES.includes(m as CardMode))
        : preset.defaultModes;

      const ins = await pool.query(
        `INSERT INTO learning_subjects (
           user_id, name, domain_type, icon, color, description, default_modes, tag_tree
         ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
         RETURNING *`,
        [
          userId,
          name,
          domainType,
          String(body.icon || preset.icon).slice(0, 40),
          String(body.color || preset.color).slice(0, 24),
          String(body.description || '').slice(0, 300),
          JSON.stringify(defaultModes),
          JSON.stringify(sanitizeJsonValue(body.tagTree || []) || [])
        ]
      );
      return reply.code(201).send({ ok: true, subject: ins.rows[0] });
    }
  );

  app.patch(
    '/v1/learning/subjects/:id',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const id = String((req.params as { id?: string }).id || '');
      const body = (req.body || {}) as Record<string, unknown>;
      const res = await pool.query(
        `UPDATE learning_subjects
         SET name = COALESCE($3, name),
             description = COALESCE($4, description),
             default_modes = COALESCE($5::jsonb, default_modes),
             tag_tree = COALESCE($6::jsonb, tag_tree),
             updated_at = now()
         WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [
          id,
          userId,
          body.name ? String(body.name).trim().slice(0, 80) : null,
          body.description !== undefined ? String(body.description).slice(0, 300) : null,
          Array.isArray(body.defaultModes) ? JSON.stringify(body.defaultModes) : null,
          body.tagTree !== undefined ? JSON.stringify(sanitizeJsonValue(body.tagTree) || []) : null
        ]
      );
      if ((res.rowCount || 0) === 0) return reply.code(404).send({ ok: false, error: '找不到該科目' });
      return reply.send({ ok: true, subject: res.rows[0] });
    }
  );

  app.delete(
    '/v1/learning/subjects/:id',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const id = String((req.params as { id?: string }).id || '');
      const del = await pool.query('DELETE FROM learning_subjects WHERE id = $1 AND user_id = $2', [id, userId]);
      if ((del.rowCount || 0) === 0) return reply.code(404).send({ ok: false, error: '找不到該科目' });
      return reply.send({ ok: true });
    }
  );

  // 5. Card Templates CRUD
  app.get(
    '/v1/learning/templates',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const res = await pool.query(
        'SELECT * FROM card_templates WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC',
        [userId]
      );
      return { ok: true, templates: res.rows };
    }
  );

  app.post(
    '/v1/learning/templates',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as Record<string, unknown>;
      const name = String(body.name || '').trim().slice(0, 80);
      const mode = String(body.mode || 'multi_field') as CardMode;
      if (!name || !VALID_CARD_MODES.includes(mode)) {
        return reply.code(400).send({ ok: false, error: '無效的模板名稱或模式' });
      }
      const ins = await pool.query(
        `INSERT INTO card_templates (
           user_id, subject_id, name, domain_type, mode, fields_json, card_rules_json, is_default
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)
         RETURNING *`,
        [
          userId,
          body.subjectId || null,
          name,
          String(body.domainType || 'custom').slice(0, 40),
          mode,
          JSON.stringify(sanitizeJsonValue(body.fields || []) || []),
          JSON.stringify(sanitizeJsonValue(body.cardRules || []) || []),
          Boolean(body.isDefault)
        ]
      );
      return reply.code(201).send({ ok: true, template: ins.rows[0] });
    }
  );

  // 6. Learning Notes & Automatic Card Generation (preserving FSRS on unchanged card_keys)
  app.get(
    '/v1/learning/notes',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const q = (req.query || {}) as { subjectId?: string; examId?: string; mode?: string; tag?: string };
      const params: unknown[] = [userId];
      const conds = ['n.user_id = $1'];
      if (q.subjectId) {
        params.push(q.subjectId);
        conds.push(`n.subject_id = $${params.length}`);
      }
      if (q.examId) {
        params.push(q.examId);
        conds.push(`n.exam_id = $${params.length}`);
      }
      if (q.mode && VALID_CARD_MODES.includes(q.mode as CardMode)) {
        params.push(q.mode);
        conds.push(`n.mode = $${params.length}`);
      }
      if (q.tag) {
        params.push(`%${String(q.tag).trim()}%`);
        conds.push(`(n.tag_path ILIKE $${params.length} OR n.tags_json::text ILIKE $${params.length})`);
      }

      const res = await pool.query(
        `SELECT n.*,
                (SELECT COUNT(*)::int FROM learning_cards c WHERE c.note_id = n.id) AS card_count
         FROM learning_notes n
         WHERE ${conds.join(' AND ')}
         ORDER BY n.updated_at DESC
         LIMIT 200`,
        params
      );
      return { ok: true, notes: res.rows };
    }
  );

  app.post(
    '/v1/learning/notes',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as Record<string, unknown>;
      const mode = String(body.mode || 'multi_field') as CardMode;
      if (!VALID_CARD_MODES.includes(mode)) {
        return reply.code(400).send({ ok: false, error: '不支援的字卡模式' });
      }
      const title = String(body.title || '').trim().slice(0, 200);
      const fields = (body.fields && typeof body.fields === 'object' ? body.fields : {}) as Record<string, unknown>;
      const tags = Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20) : [];
      const tagPath = String(body.tagPath || tags.join(' / ')).trim().slice(0, 240);
      const prerequisites = Array.isArray(body.prerequisites) ? body.prerequisites.map((x) => String(x)).slice(0, 15) : [];
      const relatedNotes = Array.isArray(body.relatedNotes) ? body.relatedNotes.map((x) => String(x)).slice(0, 15) : [];
      const hint = String(body.hint || '').slice(0, 500);
      const extendedExplanation = String(body.extendedExplanation || '').slice(0, 4000);
      const media = (body.media && typeof body.media === 'object' ? body.media : {}) as Record<string, unknown>;

      const specs = generateCardsFromNote({
        mode,
        title,
        fields,
        tags,
        tagPath,
        prerequisites,
        relatedNotes,
        hint,
        extendedExplanation,
        media
      });

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const insNote = await client.query(
          `INSERT INTO learning_notes (
             user_id, subject_id, exam_id, template_id, mode, title, fields_json,
             tags_json, tag_path, prerequisites_json, related_notes_json,
             hint, extended_explanation, media_json, difficulty_tag, source_ai
           ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10::jsonb,$11::jsonb,$12,$13,$14::jsonb,$15,$16)
           RETURNING *`,
          [
            userId,
            body.subjectId || null,
            body.examId || null,
            body.templateId || null,
            mode,
            title,
            JSON.stringify(sanitizeJsonValue(fields) || {}),
            JSON.stringify(tags),
            tagPath,
            JSON.stringify(prerequisites),
            JSON.stringify(relatedNotes),
            hint,
            extendedExplanation,
            JSON.stringify(sanitizeJsonValue(media) || {}),
            String(body.difficultyTag || 'medium').slice(0, 20),
            Boolean(body.sourceAi)
          ]
        );
        const note = insNote.rows[0];
        const cards = [];
        for (const spec of specs) {
          const cRes = await client.query(
            `INSERT INTO learning_cards (
               user_id, note_id, subject_id, exam_id, mode, card_key, prompt_json, answer_json
             ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)
             RETURNING *`,
            [
              userId,
              note.id,
              body.subjectId || null,
              body.examId || null,
              spec.mode,
              spec.cardKey,
              JSON.stringify(sanitizeJsonValue(spec.prompt) || {}),
              JSON.stringify(sanitizeJsonValue(spec.answer) || {})
            ]
          );
          cards.push(cRes.rows[0]);
        }
        await client.query('COMMIT');
        return reply.code(201).send({ ok: true, note, cards });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  // Update Note: upserts cards by card_key so editing 1 image mask or field NEVER resets FSRS on other cards
  app.patch(
    '/v1/learning/notes/:id',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const noteId = String((req.params as { id?: string }).id || '');
      const body = (req.body || {}) as Record<string, unknown>;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const curRes = await client.query(
          'SELECT * FROM learning_notes WHERE id = $1 AND user_id = $2 FOR UPDATE',
          [noteId, userId]
        );
        const cur = curRes.rows[0];
        if (!cur) {
          await client.query('ROLLBACK');
          return reply.code(404).send({ ok: false, error: '找不到該筆知識筆記' });
        }

        const nextTitle = body.title !== undefined ? String(body.title).trim().slice(0, 200) : cur.title;
        const nextFields = (body.fields && typeof body.fields === 'object' ? body.fields : cur.fields_json) as Record<string, unknown>;
        const nextTags = Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : cur.tags_json;
        const nextTagPath = body.tagPath !== undefined ? String(body.tagPath).trim().slice(0, 240) : cur.tag_path;
        const nextPrereqs = Array.isArray(body.prerequisites) ? body.prerequisites : cur.prerequisites_json;
        const nextRelated = Array.isArray(body.relatedNotes) ? body.relatedNotes : cur.related_notes_json;
        const nextHint = body.hint !== undefined ? String(body.hint).slice(0, 500) : cur.hint;
        const nextExt = body.extendedExplanation !== undefined ? String(body.extendedExplanation).slice(0, 4000) : cur.extended_explanation;
        const nextMedia = (body.media && typeof body.media === 'object' ? body.media : cur.media_json) as Record<string, unknown>;

        const upd = await client.query(
          `UPDATE learning_notes
           SET title = $3, fields_json = $4::jsonb, tags_json = $5::jsonb, tag_path = $6,
               prerequisites_json = $7::jsonb, related_notes_json = $8::jsonb,
               hint = $9, extended_explanation = $10, media_json = $11::jsonb, updated_at = now()
           WHERE id = $1 AND user_id = $2
           RETURNING *`,
          [
            noteId,
            userId,
            nextTitle,
            JSON.stringify(sanitizeJsonValue(nextFields) || {}),
            JSON.stringify(nextTags || []),
            nextTagPath,
            JSON.stringify(nextPrereqs || []),
            JSON.stringify(nextRelated || []),
            nextHint,
            nextExt,
            JSON.stringify(sanitizeJsonValue(nextMedia) || {})
          ]
        );

        const specs = generateCardsFromNote({
          mode: cur.mode as CardMode,
          title: nextTitle,
          fields: nextFields,
          tags: nextTags,
          tagPath: nextTagPath,
          prerequisites: nextPrereqs,
          relatedNotes: nextRelated,
          hint: nextHint,
          extendedExplanation: nextExt,
          media: nextMedia
        });

        const keepKeys = specs.map((s) => s.cardKey);
        // Delete only removed masks/cloze keys; keep untouched cards & their FSRS progress!
        await client.query(
          'DELETE FROM learning_cards WHERE note_id = $1 AND NOT (card_key = ANY($2::text[]))',
          [noteId, keepKeys]
        );

        const cards = [];
        for (const spec of specs) {
          const cRes = await client.query(
            `INSERT INTO learning_cards (
               user_id, note_id, subject_id, exam_id, mode, card_key, prompt_json, answer_json
             ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)
             ON CONFLICT (note_id, card_key) DO UPDATE SET
               prompt_json = EXCLUDED.prompt_json,
               answer_json = EXCLUDED.answer_json,
               updated_at = now()
             RETURNING *`,
            [
              userId,
              noteId,
              cur.subject_id,
              cur.exam_id,
              spec.mode,
              spec.cardKey,
              JSON.stringify(sanitizeJsonValue(spec.prompt) || {}),
              JSON.stringify(sanitizeJsonValue(spec.answer) || {})
            ]
          );
          cards.push(cRes.rows[0]);
        }

        await client.query('COMMIT');
        return reply.send({ ok: true, note: upd.rows[0], cards });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.delete(
    '/v1/learning/notes/:id',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const noteId = String((req.params as { id?: string }).id || '');
      const del = await pool.query('DELETE FROM learning_notes WHERE id = $1 AND user_id = $2', [noteId, userId]);
      if ((del.rowCount || 0) === 0) return reply.code(404).send({ ok: false, error: '找不到該筆知識筆記' });
      return reply.send({ ok: true });
    }
  );

  // 7. Due Cards & FSRS Review
  app.get(
    '/v1/learning/cards/due',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const q = (req.query || {}) as {
        subjectId?: string;
        examId?: string;
        mode?: string;
        tag?: string;
        includeAll?: string;
        wrongOnly?: string;
      };
      const params: unknown[] = [userId];
      const conds = ['c.user_id = $1'];
      if (q.includeAll !== 'true') {
        params.push(Date.now());
        conds.push(`c.next_review_ms <= $${params.length}`);
      }
      if (q.subjectId) {
        params.push(q.subjectId);
        conds.push(`c.subject_id = $${params.length}`);
      }
      if (q.examId) {
        params.push(q.examId);
        conds.push(`c.exam_id = $${params.length}`);
      }
      if (q.mode && VALID_CARD_MODES.includes(q.mode as CardMode)) {
        params.push(q.mode);
        conds.push(`c.mode = $${params.length}`);
      }
      if (q.wrongOnly === 'true') {
        conds.push('c.wrong_count > 0');
      }
      if (q.tag) {
        params.push(`%${String(q.tag).trim()}%`);
        conds.push(`(n.tag_path ILIKE $${params.length} OR n.tags_json::text ILIKE $${params.length})`);
      }

      const res = await pool.query(
        `SELECT c.*, n.title AS note_title, n.tag_path, n.tags_json, n.hint, n.extended_explanation
         FROM learning_cards c
         JOIN learning_notes n ON n.id = c.note_id
         WHERE ${conds.join(' AND ')}
         ORDER BY c.next_review_ms ASC, c.created_at ASC
         LIMIT 100`,
        params
      );
      return { ok: true, cards: res.rows };
    }
  );

  app.post(
    '/v1/learning/cards/:id/review',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const cardId = String((req.params as { id?: string }).id || '');
      const ratingRaw = Number((req.body as { rating?: number })?.rating || 3);
      const rating = (ratingRaw <= 1 ? 1 : ratingRaw === 2 ? 2 : ratingRaw === 3 ? 3 : 4) as 1 | 2 | 3 | 4;

      const curRes = await pool.query(
        'SELECT * FROM learning_cards WHERE id = $1 AND user_id = $2 LIMIT 1',
        [cardId, userId]
      );
      const card = curRes.rows[0];
      if (!card) return reply.code(404).send({ ok: false, error: '找不到該張卡片' });

      const nextFsrs = applyFsrsReviewStep(card, rating, Date.now());
      const wrongInc = rating === 1 ? 1 : 0;

      const upd = await pool.query(
        `UPDATE learning_cards
         SET fsrs_state = $3, stability = $4, difficulty = $5, reps = $6, lapses = $7,
             last_review_ms = $8, next_review_ms = $9, wrong_count = wrong_count + $10, updated_at = now()
         WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [
          cardId,
          userId,
          nextFsrs.fsrs_state,
          nextFsrs.stability,
          nextFsrs.difficulty,
          nextFsrs.reps,
          nextFsrs.lapses,
          nextFsrs.last_review_ms,
          nextFsrs.next_review_ms,
          wrongInc
        ]
      );

      // Update independent exam wrong_card_ids if card belongs to an exam
      if (card.exam_id) {
        if (rating === 1) {
          await pool.query(
            `UPDATE learning_exams
             SET wrong_card_ids = CASE
               WHEN NOT (wrong_card_ids @> to_jsonb($2::text)) THEN wrong_card_ids || to_jsonb($2::text)
               ELSE wrong_card_ids
             END, updated_at = now()
             WHERE id = $1 AND user_id = $3`,
            [card.exam_id, cardId, userId]
          );
        } else if (rating >= 3) {
          await pool.query(
            `UPDATE learning_exams
             SET wrong_card_ids = COALESCE(
               (SELECT jsonb_agg(elem) FROM jsonb_array_elements_text(wrong_card_ids) AS elem WHERE elem <> $2),
               '[]'::jsonb
             ), updated_at = now()
             WHERE id = $1 AND user_id = $3`,
            [card.exam_id, cardId, userId]
          );
        }
      }

      return reply.send({ ok: true, card: upd.rows[0] });
    }
  );

  // 8. Independent Exam Projects ("我的考試") CRUD
  app.get(
    '/v1/learning/exams',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest) => {
      const userId = req.authUser!.userId;
      const res = await pool.query(
        `SELECT e.*,
                (SELECT COUNT(*)::int FROM learning_cards c WHERE c.exam_id = e.id) AS total_cards,
                (SELECT COUNT(*)::int FROM learning_cards c WHERE c.exam_id = e.id AND c.stability >= 3.0) AS mastered_cards,
                (SELECT COUNT(*)::int FROM learning_cards c WHERE c.exam_id = e.id AND c.next_review_ms <= $2) AS due_cards
         FROM learning_exams e
         WHERE e.user_id = $1
         ORDER BY e.exam_date ASC NULLS LAST, e.created_at DESC`,
        [userId, Date.now()]
      );
      return { ok: true, exams: res.rows };
    }
  );

  app.post(
    '/v1/learning/exams',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as Record<string, unknown>;
      const name = String(body.name || '').trim().slice(0, 120);
      if (!name) return reply.code(400).send({ ok: false, error: '請輸入考試名稱' });

      const examDate =
        typeof body.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.examDate.trim())
          ? body.examDate.trim()
          : null;

      const ins = await pool.query(
        `INSERT INTO learning_exams (
           user_id, name, subject_id, subject_name, domain_type, exam_date,
           knowledge_categories, template_id, review_config
         ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb)
         RETURNING *`,
        [
          userId,
          name,
          body.subjectId || null,
          String(body.subjectName || '').trim().slice(0, 80),
          String(body.domainType || 'custom').trim().slice(0, 40),
          examDate,
          JSON.stringify(sanitizeJsonValue(body.knowledgeCategories || []) || []),
          body.templateId || null,
          JSON.stringify(sanitizeJsonValue(body.reviewConfig || {}) || {})
        ]
      );
      return reply.code(201).send({ ok: true, exam: ins.rows[0] });
    }
  );

  app.patch(
    '/v1/learning/exams/:id',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const id = String((req.params as { id?: string }).id || '');
      const body = (req.body || {}) as Record<string, unknown>;
      const examDate =
        body.examDate === ''
          ? null
          : typeof body.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.examDate.trim())
            ? body.examDate.trim()
            : undefined;

      const res = await pool.query(
        `UPDATE learning_exams
         SET name = COALESCE($3, name),
             subject_name = COALESCE($4, subject_name),
             exam_date = CASE WHEN $5::boolean THEN $6::date ELSE exam_date END,
             knowledge_categories = COALESCE($7::jsonb, knowledge_categories),
             review_config = COALESCE($8::jsonb, review_config),
             updated_at = now()
         WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [
          id,
          userId,
          body.name ? String(body.name).trim().slice(0, 120) : null,
          body.subjectName !== undefined ? String(body.subjectName).trim().slice(0, 80) : null,
          examDate !== undefined,
          examDate || null,
          Array.isArray(body.knowledgeCategories) ? JSON.stringify(body.knowledgeCategories) : null,
          body.reviewConfig ? JSON.stringify(sanitizeJsonValue(body.reviewConfig) || {}) : null
        ]
      );
      if ((res.rowCount || 0) === 0) return reply.code(404).send({ ok: false, error: '找不到該考試專案' });
      return reply.send({ ok: true, exam: res.rows[0] });
    }
  );

  app.delete(
    '/v1/learning/exams/:id',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const id = String((req.params as { id?: string }).id || '');
      const del = await pool.query('DELETE FROM learning_exams WHERE id = $1 AND user_id = $2', [id, userId]);
      if ((del.rowCount || 0) === 0) return reply.code(404).send({ ok: false, error: '找不到該考試專案' });
      return reply.send({ ok: true });
    }
  );

  // 9. AI Smart Card Generator (PREVIEW ONLY — integrates membership quota & duplicate check)
  app.post(
    '/v1/learning/ai-generate',
    { preHandler: authMiddleware.requireAuth(authOpts) },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const userId = req.authUser!.userId;
      const body = (req.body || {}) as {
        sourceText?: string;
        subjectId?: string;
        domainType?: string;
        preferredMode?: string;
        maxCards?: number;
      };
      const sourceText = String(body.sourceText || '').trim().slice(0, 8000);
      if (sourceText.length < 6) {
        return reply.code(400).send({ ok: false, error: '請輸入至少 6 字的筆記、教材、公式或題目內容' });
      }

      // Enforce membership AI quota (reuses existing quotaEngine.ts)
      const quotaRes = await authorizeAndConsumeQuotaPg(pool, userId, 'article_gen');
      if (!quotaRes.allowed) {
        return reply.code(429).send({
          ok: false,
          code: 'QUOTA_EXCEEDED',
          error: quotaRes.reason || 'AI 製卡額度已達上限，請升級會員或明日再試',
          quota: quotaRes.snapshot
        });
      }

      if (!config.geminiApiKey && !config.groqApiKey) {
        return reply.code(503).send({ ok: false, error: '伺服器尚未設定 AI 金鑰' });
      }

      const domainType = String(body.domainType || 'custom');
      const preferredMode = VALID_CARD_MODES.includes(body.preferredMode as CardMode)
        ? (body.preferredMode as CardMode)
        : '';
      const maxCards = Math.max(1, Math.min(8, Number(body.maxCards) || 4));

      const prompt = `你是專業認知科學與間隔重複字卡設計師。請根據使用者輸入的教材內容，遵守「最小資訊原則、主動回憶、保留必要情境、避免模糊與重複、不確定時明確標示 uncertain:true」，拆解出最多 ${maxCards} 張高品質字卡。

科目領域：${domainType}
指定模式（若為空請自動選擇最適合模式）：${preferredMode || '自動選擇'}
可用模式僅限：multi_field, cloze, hierarchy_tag, scenario_problem, comparison_diagnosis

請嚴格輸出純 JSON（不要 markdown 區塊，不要額外解釋），格式如下：
{
  "analysis": "簡短說明知識結構與選用模式原因",
  "cards": [
    {
      "mode": "cloze",
      "title": "考點標題",
      "fields": { "clozeText": "範例 {{c1::關鍵答案::提示}}" },
      "hint": "思考提示",
      "extendedExplanation": "延伸詳解",
      "tags": ["大分類", "子分類"],
      "tagPath": "大分類 / 子分類",
      "difficultyTag": "easy|medium|hard",
      "uncertain": false,
      "uncertaintyNote": ""
    }
  ]
}

各模式 fields 格式規範：
- multi_field: { "概念": "...", "重點": "...", "補充": "..." }
- cloze: { "clozeText": "含 {{c1::答案::提示}} 的句子" }
- hierarchy_tag: { "concept": "...", "question": "...", "answer": "..." }
- scenario_problem: { "scenario": "完整題目情境", "answerType": "text|numeric|formula", "standardAnswer": "標準答案", "solutionSteps": ["步驟1", "步驟2"], "keyConcepts": ["核心觀念"] }
- comparison_diagnosis: { "conceptA": "概念A", "conceptB": "概念B", "differences": "核心差異", "criteria": "辨識依據", "commonMistakes": "常見錯誤", "diagnosticScenario": "情境題", "correctConcept": "概念A" }

使用者教材內容：
${sourceText}`;

      let rawText = '';
      let provider = '';

      if (config.geminiApiKey) {
        for (const model of ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash']) {
          try {
            const resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-goog-api-key': config.geminiApiKey
                },
                body: JSON.stringify({
                  contents: [{ parts: [{ text: prompt }] }],
                  generationConfig: { responseMimeType: 'application/json', temperature: 0.3 }
                })
              }
            );
            if (resp.ok) {
              const json = (await resp.json()) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              };
              const candidateText = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
              if (candidateText.trim()) {
                rawText = candidateText.trim();
                provider = `gemini:${model}`;
                break;
              }
            }
          } catch {
            // fallback next model
          }
        }
      }

      if (!rawText && config.groqApiKey) {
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
                temperature: 0.3,
                max_tokens: 1800,
                messages: [{ role: 'user', content: prompt }]
              })
            });
            if (resp.ok) {
              const json = (await resp.json()) as {
                choices?: Array<{ message?: { content?: string } }>;
              };
              const txt = json.choices?.[0]?.message?.content?.trim() || '';
              if (txt) {
                rawText = txt;
                provider = `groq:${model}`;
                break;
              }
            }
          } catch {
            // next
          }
        }
      }

      if (!rawText) {
        return reply.code(502).send({ ok: false, error: 'AI 生成服務暫時忙碌，請稍後再試' });
      }

      // Extract JSON cleanly
      let parsedAi: { analysis?: string; cards?: Array<Record<string, unknown>> } = {};
      try {
        const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        parsedAi = JSON.parse(cleanJson) as { analysis?: string; cards?: Array<Record<string, unknown>> };
      } catch {
        return reply.code(502).send({ ok: false, error: 'AI 回傳格式解析失敗，請重試一次' });
      }

      // Duplicate check against user's existing notes
      const existingTitlesRes = await pool.query<{ title: string }>(
        `SELECT LOWER(title) AS title FROM learning_notes WHERE user_id = $1 LIMIT 500`,
        [userId]
      );
      const existingTitleSet = new Set(existingTitlesRes.rows.map((r) => r.title));

      const previewCards = (Array.isArray(parsedAi.cards) ? parsedAi.cards : [])
        .slice(0, maxCards)
        .map((c, idx) => {
          const mode = VALID_CARD_MODES.includes(c.mode as CardMode)
            ? (c.mode as CardMode)
            : 'multi_field';
          const title = String(c.title || `AI 考點 ${idx + 1}`).trim().slice(0, 200);
          return {
            tempId: `ai_${Date.now()}_${idx}`,
            mode,
            title,
            fields: (c.fields && typeof c.fields === 'object' ? c.fields : {}) as Record<string, unknown>,
            hint: String(c.hint || '').slice(0, 500),
            extendedExplanation: String(c.extendedExplanation || '').slice(0, 2000),
            tags: Array.isArray(c.tags) ? c.tags.map((t) => String(t)).slice(0, 10) : [],
            tagPath: String(c.tagPath || '').slice(0, 200),
            difficultyTag: ['easy', 'medium', 'hard'].includes(String(c.difficultyTag))
              ? String(c.difficultyTag)
              : 'medium',
            uncertain: Boolean(c.uncertain),
            uncertaintyNote: String(c.uncertaintyNote || ''),
            isDuplicateWarning: existingTitleSet.has(title.toLowerCase())
          };
        });

      return reply.send({
        ok: true,
        saved: false, // STRICT: never auto-save before user preview & confirmation
        provider,
        analysis: String(parsedAi.analysis || ''),
        previewCards,
        quota: quotaRes.snapshot
      });
    }
  );
}

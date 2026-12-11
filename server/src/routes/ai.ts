import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { ServerConfig } from '../config/env.js';
import {
  authorizeAndConsumeQuotaPg,
  buildGuestQuotaSnapshot,
  getQuotaStatusPg,
  normalizeFeatureName
} from '../ai/quotaEngine.js';
import { resolveVideoSubtitles } from '../ai/youtubeSubtitles.js';
import type { createAuthenticateMiddleware } from '../middleware/authenticate.js';

export interface AiRoutesDeps {
  pool: pg.Pool;
  config: ServerConfig;
  authMiddleware: ReturnType<typeof createAuthenticateMiddleware>;
}

function contentsHasInlineMedia(contents: unknown): boolean {
  if (!Array.isArray(contents)) return false;
  for (const item of contents) {
    const parts = Array.isArray((item as { parts?: unknown })?.parts)
      ? ((item as { parts: unknown[] }).parts)
      : [];
    for (const part of parts) {
      const p = part as Record<string, unknown> | null;
      if (p && (p.inlineData || p.inline_data || p.fileData || p.file_data)) return true;
    }
  }
  return false;
}

function extractPlainTextPrompt(contents: unknown): string {
  if (!Array.isArray(contents)) return '';
  const chunks: string[] = [];
  for (const item of contents) {
    const parts = Array.isArray((item as { parts?: unknown })?.parts)
      ? ((item as { parts: unknown[] }).parts)
      : [];
    for (const part of parts) {
      const p = part as { text?: unknown } | null;
      if (p && typeof p.text === 'string' && p.text.trim()) {
        chunks.push(p.text.trim());
      }
    }
  }
  return chunks.join('\n\n');
}

function stripThinkTags(text: string): string {
  return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function stripSubtitleQuotes(text: string): string {
  return stripThinkTags(text).replace(/^["'「『]|["'」』]$/g, '').trim();
}

function mimeTypeToAudioExt(mimeType: string): string {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
  if (m.includes('ogg') || m.includes('opus')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mp3') || m.includes('mpeg')) return 'mp3';
  return 'webm';
}

function normalizeWhisperLangCode(rawLang: string): string {
  const l = String(rawLang || '').trim().toLowerCase();
  if (!l || l === 'auto') return '';
  if (l.startsWith('zh')) return 'zh';
  if (l.startsWith('ja')) return 'ja';
  if (l.startsWith('ko')) return 'ko';
  if (l.startsWith('en')) return 'en';
  return l.split(/[-_]/)[0];
}

async function callGroqTextCompletion(
  promptText: string,
  config: ServerConfig,
  priority = 1
): Promise<{ text: string; provider: string } | null> {
  if (!config.groqApiKey || !promptText) return null;
  const models =
    priority >= 3
      ? [config.groqModel || 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']
      : ['openai/gpt-oss-20b', config.groqModel || 'qwen/qwen3.8-27b'];

  for (const model of models) {
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.groqApiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          max_tokens: 1800,
          messages: [
            {
              role: 'system',
              content:
                'Follow all formatting rules strictly. If JSON is requested, return pure valid JSON only without markdown fences or commentary.'
            },
            { role: 'user', content: promptText }
          ]
        })
      });
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const cleaned = stripThinkTags(data.choices?.[0]?.message?.content || '');
      if (cleaned) return { text: cleaned, provider: `groq:${model}` };
    } catch {
      // try next model
    }
  }
  return null;
}

export async function registerAiRoutes(app: FastifyInstance, deps: AiRoutesDeps) {
  const { pool, config, authMiddleware } = deps;

  const authOpts = { allowAiSub: true, allowTransitionFirebase: true };

  // 1. Quota Status
  const handleQuotaStatus = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = await authMiddleware.resolveAuth(req, authOpts).catch((err) => {
      const e = err as { statusCode?: number; code?: string; message?: string; ban?: unknown };
      reply.code(e.statusCode || 401).send({
        ok: false,
        code: e.code || 'UNAUTHORIZED',
        error: e.message || '驗證失敗',
        ...(e.ban ? { ban: e.ban } : {})
      });
      return 'HANDLED' as const;
    });
    if (ctx === 'HANDLED') return;

    if (!ctx) {
      return reply.send({
        ok: true,
        authenticated: false,
        quota: buildGuestQuotaSnapshot()
      });
    }

    const quota = await getQuotaStatusPg(pool, ctx.userId);
    return reply.send({
      ok: true,
      authenticated: true,
      quota
    });
  };

  app.get('/v1/ai/quota-status', handleQuotaStatus);
  app.post('/v1/ai/quota-status', handleQuotaStatus);
  app.get('/ai/quota-status', handleQuotaStatus);
  app.post('/ai/quota-status', handleQuotaStatus);

  // 2. Main AI Generation Proxy (Gemini / Groq routing)
  const handleAiProxy = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const hasMedia = contentsHasInlineMedia(body.contents);
    const feature = normalizeFeatureName(
      body.feature || req.headers['x-ai-feature'],
      hasMedia
    );
    const classGroupId = String(body.classGroupId || req.headers['x-class-group-id'] || '').trim();

    if (!req.authUser) {
      return reply.code(401).send({
        ok: false,
        code: 'QUOTA_EXCEEDED',
        error: '雲端 AI 功能僅提供會員或加入班級教師方案群組之學員使用，請先登入帳號',
        feature,
        tier: 'free',
        fallbackTier1: true
      });
    }

    const quotaRes = await authorizeAndConsumeQuotaPg(
      pool,
      req.authUser.userId,
      feature,
      classGroupId
    );
    if (!quotaRes.allowed) {
      return reply.code(429).send({
        ok: false,
        code: 'QUOTA_EXCEEDED',
        error: quotaRes.reason,
        feature,
        tier: quotaRes.tier,
        quota: quotaRes.snapshot,
        fallbackTier1: true
      });
    }

    if (!hasMedia && feature === 'def_fill' && config.groqApiKey) {
      const promptText = extractPlainTextPrompt(body.contents);
      const groqRes = await callGroqTextCompletion(promptText, config, quotaRes.priority);
      if (groqRes?.text) {
        return reply.send({
          candidates: [{ content: { parts: [{ text: groqRes.text }] } }],
          _provider: groqRes.provider,
          _feature: feature,
          _quota: quotaRes.snapshot,
          _classroomSponsor: quotaRes.classroomSponsor || null
        });
      }
    }

    if (!config.geminiApiKey) {
      return reply.code(503).send({ error: '伺服器尚未設定 GEMINI_API_KEY 環境變數' });
    }

    const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-flash-lite'];
    let lastErrorData: unknown = null;

    for (const model of GEMINI_MODELS) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': config.geminiApiKey
          },
          body: JSON.stringify({ contents: body.contents })
        });
        const data = (await resp.json()) as Record<string, unknown>;
        if (resp.ok) {
          data._provider = `gemini:${model}`;
          data._feature = feature;
          data._quota = quotaRes.snapshot;
          data._classroomSponsor = quotaRes.classroomSponsor || null;
          return reply.send(data);
        }
        lastErrorData = data;
      } catch (err) {
        lastErrorData = { error: err instanceof Error ? err.message : String(err) };
      }
    }

    return reply.code(502).send(lastErrorData || { error: '所有 Gemini 模型皆回應失敗' });
  };

  app.post('/v1/ai/proxy', { preHandler: authMiddleware.optionalAuth(authOpts) }, handleAiProxy);
  app.post('/ai/proxy', { preHandler: authMiddleware.optionalAuth(authOpts) }, handleAiProxy);
  app.post('/', { preHandler: authMiddleware.optionalAuth(authOpts) }, handleAiProxy);

  // 3. Fast Subtitle Refine
  const handleFastRefine = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const text = String(body.text || '').trim();
    if (!text) {
      return reply.code(400).send({ ok: false, error: '缺乏待精修原文' });
    }
    if (!req.authUser) {
      return reply.code(429).send({
        ok: false,
        code: 'QUOTA_EXCEEDED',
        error: '雲端字幕精修需登入會員或班級教師授權',
        feature: 'fast_refine',
        fallbackTier1: true
      });
    }

    const classGroupId = String(body.classGroupId || req.headers['x-class-group-id'] || '').trim();
    const quotaRes = await authorizeAndConsumeQuotaPg(
      pool,
      req.authUser.userId,
      'fast_refine',
      classGroupId
    );
    if (!quotaRes.allowed) {
      return reply.code(429).send({
        ok: false,
        code: 'QUOTA_EXCEEDED',
        error: quotaRes.reason,
        feature: 'fast_refine',
        tier: quotaRes.tier,
        quota: quotaRes.snapshot,
        fallbackTier1: true
      });
    }

    const targetLangName = String(body.targetLangName || 'Traditional Chinese (繁體中文)').trim();
    const draftTranslation = String(body.draftTranslation || '').trim();
    const contextLines = Array.isArray(body.contextLines)
      ? body.contextLines.map((l) => String(l || '').trim()).filter(Boolean).slice(-4)
      : [];

    const contextBlock =
      contextLines.length > 0 ? `前文語境（僅供連貫參考，勿重複翻譯）：\n${contextLines.join('\n')}\n\n` : '';
    const draftHint = draftTranslation ? `初步直譯參考：${draftTranslation}\n` : '';
    const systemPrompt = `You are a low-latency subtitle interpreter. Translate the current subtitle line naturally and idiomatically into ${targetLangName} using the prior context lines. Output ONLY the final translated subtitle string with zero explanation, no quotes, and no markdown.`;
    const userPrompt = `${contextBlock}${draftHint}目前這句原文：\n${text}`;

    if (config.groqApiKey) {
      const groqModels =
        quotaRes.priority >= 3
          ? [config.groqModel || 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']
          : ['openai/gpt-oss-20b', config.groqModel || 'qwen/qwen3.8-27b'];
      for (const model of groqModels) {
        try {
          const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${config.groqApiKey}`
            },
            body: JSON.stringify({
              model,
              temperature: 0.2,
              max_tokens: 220,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
              ]
            })
          });
          if (resp.ok) {
            const data = (await resp.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            const cleaned = stripSubtitleQuotes(data.choices?.[0]?.message?.content || '');
            if (cleaned) {
              return reply.send({
                ok: true,
                translation: cleaned,
                provider: `groq:${model}`,
                quota: quotaRes.snapshot
              });
            }
          }
        } catch {
          // try next
        }
      }
    }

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
                contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }]
              })
            }
          );
          if (resp.ok) {
            const data = (await resp.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const cleaned = stripSubtitleQuotes(
              data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
            );
            if (cleaned) {
              return reply.send({
                ok: true,
                translation: cleaned,
                provider: `gemini:${model}`,
                quota: quotaRes.snapshot
              });
            }
          }
        } catch {
          // try next
        }
      }
    }

    return reply.send({
      ok: true,
      translation: draftTranslation || text,
      provider: 'fallback',
      quota: quotaRes.snapshot
    });
  };

  app.post('/v1/ai/fast-refine', { preHandler: authMiddleware.optionalAuth(authOpts) }, handleFastRefine);
  app.post('/ai/fast-refine', { preHandler: authMiddleware.optionalAuth(authOpts) }, handleFastRefine);

  // 4. Audio STT (Groq Whisper -> Gemini Audio fallback, supports multipart & JSON base64)
  const handleAudioStt = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.authUser) {
      return reply.code(429).send({
        ok: false,
        code: 'QUOTA_EXCEEDED',
        error: '語音辨識功能需登入會員或班級教師授權',
        feature: 'fast_refine'
      });
    }

    const classGroupId = String(req.headers['x-class-group-id'] || '').trim();
    const quotaRes = await authorizeAndConsumeQuotaPg(
      pool,
      req.authUser.userId,
      'fast_refine',
      classGroupId
    );
    if (!quotaRes.allowed) {
      return reply.code(429).send({
        ok: false,
        code: 'QUOTA_EXCEEDED',
        error: quotaRes.reason,
        feature: 'fast_refine',
        tier: quotaRes.tier,
        quota: quotaRes.snapshot
      });
    }

    let audioBytes: Buffer | null = null;
    let mimeType = 'audio/webm';
    let language = '';
    let promptHint = '';

    if (req.isMultipart()) {
      const parts = req.parts();
      for await (const part of parts) {
        if (part.type === 'file' && (part.fieldname === 'file' || part.fieldname === 'audio')) {
          audioBytes = await part.toBuffer();
          mimeType = part.mimetype || 'audio/webm';
        } else if (part.type === 'field') {
          if (part.fieldname === 'language') language = String(part.value || '').trim();
          if (part.fieldname === 'prompt') promptHint = String(part.value || '').trim();
        }
      }
    } else {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawB64 = String(body.audioBase64 || body.audio || body.data || '').trim();
      mimeType = String(body.mimeType || 'audio/webm').trim();
      language = String(body.language || '').trim();
      promptHint = String(body.prompt || '').trim();
      if (rawB64) {
        const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
        audioBytes = Buffer.from(cleanB64, 'base64');
      }
    }

    if (!audioBytes || audioBytes.length < 120) {
      return reply.send({ ok: true, text: '', engine: 'empty_audio' });
    }
    if (audioBytes.length > 15 * 1024 * 1024) {
      return reply.code(413).send({ ok: false, error: '音訊片段過大，請縮短錄音時間' });
    }

    if (config.groqApiKey) {
      try {
        const ext = mimeTypeToAudioExt(mimeType);
        const blob = new Blob([new Uint8Array(audioBytes)], {
          type: mimeType.split(';')[0] || 'audio/webm'
        });
        const form = new FormData();
        form.append('file', blob, `speech.${ext}`);
        form.append('model', 'whisper-large-v3-turbo');
        form.append('response_format', 'json');
        form.append('temperature', '0');
        const isoLang = normalizeWhisperLangCode(language);
        if (isoLang) form.append('language', isoLang);
        if (promptHint) form.append('prompt', promptHint);

        const groqResp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.groqApiKey}` },
          body: form
        });
        if (groqResp.ok) {
          const groqData = (await groqResp.json()) as { text?: string };
          return reply.send({
            ok: true,
            text: String(groqData.text || '').trim(),
            engine: 'groq:whisper-large-v3-turbo'
          });
        }
      } catch {
        // fallback to Gemini below
      }
    }

    if (config.geminiApiKey) {
      const cleanMime = mimeType.split(';')[0].trim() || 'audio/webm';
      const cleanBase64 = audioBytes.toString('base64');
      const sttPrompt =
        language && language !== 'auto'
          ? `Transcribe the spoken audio accurately (expected language: ${language}). Output ONLY the exact spoken transcript with zero explanation.`
          : 'Transcribe the spoken audio accurately in its original language. Output ONLY the exact spoken transcript with zero explanation.';
      for (const model of ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']) {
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
                contents: [
                  {
                    parts: [
                      { text: sttPrompt },
                      { inlineData: { mimeType: cleanMime, data: cleanBase64 } }
                    ]
                  }
                ]
              })
            }
          );
          if (resp.ok) {
            const data = (await resp.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const text = stripThinkTags(
              data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
            );
            return reply.send({ ok: true, text, engine: `gemini:${model}` });
          }
        } catch {
          // try next
        }
      }
    }

    return reply.code(503).send({
      ok: false,
      error: '語音轉文字服務暫時無法連線（請確認 GROQ_API_KEY 或 GEMINI_API_KEY）'
    });
  };

  app.post('/v1/ai/stt', { preHandler: authMiddleware.optionalAuth(authOpts) }, handleAudioStt);
  app.post('/api/ai/stt', { preHandler: authMiddleware.optionalAuth(authOpts) }, handleAudioStt);

  // 5. Video Subtitles (YouTube / Bilibili / etc. with 24h in-process LRU cache)
  const handleSubtitles = async (req: FastifyRequest, reply: FastifyReply) => {
    const query = (req.query || {}) as Record<string, unknown>;
    const body = (req.body || {}) as Record<string, unknown>;
    const rawUrl = String(body.url || body.videoId || query.url || query.videoId || '').trim();
    const preferLang = String(body.lang || query.lang || '').trim();

    if (!rawUrl) {
      return reply.code(400).send({
        ok: false,
        fallbackSuggested: true,
        suggestedModes: ['video', 'stt'],
        error: '請提供有效影片網址或影片 ID'
      });
    }

    const { cacheHit, result } = await resolveVideoSubtitles(rawUrl, preferLang);
    reply.header('X-Cache', cacheHit ? 'HIT' : 'MISS');

    if (!result.ok) {
      return reply.code(404).send({
        ...result,
        fallbackSuggested: true,
        suggestedModes: ['video', 'stt']
      });
    }
    return reply.send(result);
  };

  app.get('/v1/youtube/subtitles', handleSubtitles);
  app.post('/v1/youtube/subtitles', handleSubtitles);
  app.get('/youtube/subtitles', handleSubtitles);
  app.post('/youtube/subtitles', handleSubtitles);
}

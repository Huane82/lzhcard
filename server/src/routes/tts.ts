import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * LZHCard v15.3 — 多角色情感神經網路語音代理 + 開源高擬真語音（GPT-SoVITS / Fish Speech）路由 (GET /v1/tts/speak)
 *
 * 1. 優先支援自架開源高擬真情感語音引擎（若環境變數 CUSTOM_TTS_ENGINE + CUSTOM_TTS_BASE_URL 已設定）：
 *    - gptsovits (GPT-SoVITS API v2: POST /tts)
 *    - fishspeech (Fish Speech / OpenAudio API: POST /v1/tts)
 *    GPU 伺服器未開啟或逾時時自動無縫退回免費微軟神經網路語音，確保 100% 不中斷。
 * 2. 免費多角色情感微軟神經網路語音（msedge-tts，免 API Key、$0 費用）：
 *    - 依角色與性別精準配音（悸火活潑女聲 / 櫻奈溫柔女聲 / 蒼真清爽男聲 / 派蒙彩蛋撒嬌 / 日文男女聲 / 英文男女聲）
 * 3. 自動磁碟快取於 /tmp/lzh-tts-cache，相同台詞與聲線第二次請求 < 5ms 直接回傳。
 */

const CACHE_DIR = path.resolve(process.env.TTS_CACHE_DIR || '/tmp/lzh-tts-cache');
const MAX_TEXT_LEN = 320;

interface VoiceProfile {
  voice: string;
  pitch: string;
  rate: string;
}

const VOICE_PROFILES: Record<string, VoiceProfile> = {
  // 繁體中文（台灣）多角色情感聲線
  zh: { voice: 'zh-TW-HsiaoChenNeural', pitch: '+4Hz', rate: '+4%' },
  zh_kohaku: { voice: 'zh-TW-HsiaoChenNeural', pitch: '+5Hz', rate: '+5%' },
  zh_tease: { voice: 'zh-TW-HsiaoChenNeural', pitch: '+8Hz', rate: '+6%' },
  zh_angry: { voice: 'zh-TW-HsiaoChenNeural', pitch: '+6Hz', rate: '+9%' },
  zh_sakura: { voice: 'zh-TW-HsiaoYuNeural', pitch: '+2Hz', rate: '-2%' },
  zh_gentle: { voice: 'zh-TW-HsiaoYuNeural', pitch: '+2Hz', rate: '-2%' },
  zh_soma: { voice: 'zh-TW-YunJheNeural', pitch: '+1Hz', rate: '+1%' },
  zh_male: { voice: 'zh-TW-YunJheNeural', pitch: '+1Hz', rate: '+1%' },

  // 日文多角色聲線
  ja: { voice: 'ja-JP-NanamiNeural', pitch: '+3Hz', rate: '+0%' },
  ja_kohaku: { voice: 'ja-JP-NanamiNeural', pitch: '+5Hz', rate: '+4%' },
  ja_tease: { voice: 'ja-JP-NanamiNeural', pitch: '+7Hz', rate: '+5%' },
  ja_sakura: { voice: 'ja-JP-NanamiNeural', pitch: '+1Hz', rate: '-3%' },
  ja_gentle: { voice: 'ja-JP-NanamiNeural', pitch: '+1Hz', rate: '-3%' },
  ja_soma: { voice: 'ja-JP-KeitaNeural', pitch: '+2Hz', rate: '+0%' },
  ja_male: { voice: 'ja-JP-KeitaNeural', pitch: '+2Hz', rate: '+0%' },

  // 英文多角色聲線
  en: { voice: 'en-US-JennyNeural', pitch: '+0Hz', rate: '+0%' },
  en_guide: { voice: 'en-US-AnaNeural', pitch: '+3Hz', rate: '+4%' },
  en_kohaku: { voice: 'en-US-AnaNeural', pitch: '+3Hz', rate: '+4%' },
  en_tease: { voice: 'en-US-AnaNeural', pitch: '+6Hz', rate: '+5%' },
  en_sakura: { voice: 'en-US-JennyNeural', pitch: '+1Hz', rate: '-2%' },
  en_gentle: { voice: 'en-US-JennyNeural', pitch: '+1Hz', rate: '-2%' },
  en_soma: { voice: 'en-US-ChristopherNeural', pitch: '+2Hz', rate: '+0%' },
  en_male: { voice: 'en-US-ChristopherNeural', pitch: '+2Hz', rate: '+0%' }
};

interface EdgeTtsModuleLike {
  MsEdgeTTS?: new () => {
    setMetadata(voice: string, format: string): Promise<void>;
    toStream(text: string, options?: { pitch?: string; rate?: string }): {
      audioStream: NodeJS.ReadableStream;
    };
  };
  OUTPUT_FORMAT?: Record<string, string>;
  default?: EdgeTtsModuleLike;
}

function resolveProfileKey(rawLang: string, style: string, character: string): string {
  const baseLang = rawLang.startsWith('zh') ? 'zh' : rawLang.startsWith('ja') ? 'ja' : 'en';
  const cleanStyle = style.toLowerCase();
  const cleanChar = character.toLowerCase();

  if (cleanStyle === 'tease' && VOICE_PROFILES[`${baseLang}_tease`]) {
    return `${baseLang}_tease`;
  }
  if (cleanStyle === 'angry' && VOICE_PROFILES[`${baseLang}_angry`]) {
    return `${baseLang}_angry`;
  }
  if (cleanChar && VOICE_PROFILES[`${baseLang}_${cleanChar}`]) {
    return `${baseLang}_${cleanChar}`;
  }
  if (cleanStyle && VOICE_PROFILES[`${baseLang}_${cleanStyle}`]) {
    return `${baseLang}_${cleanStyle}`;
  }
  return baseLang;
}

async function tryCustomGpuTts(params: {
  text: string;
  lang: string;
  voiceId: string;
  refAudio: string;
  promptText: string;
  promptLang: string;
}): Promise<{ buffer: Buffer; contentType: string; ext: string } | null> {
  const engine = String(process.env.CUSTOM_TTS_ENGINE || '').trim().toLowerCase();
  const baseUrl = String(process.env.CUSTOM_TTS_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!engine || !baseUrl) return null;

  const apiKey = String(process.env.CUSTOM_TTS_API_KEY || '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    if (engine === 'gptsovits') {
      const refAudioPath = params.refAudio || String(process.env.CUSTOM_TTS_DEFAULT_REF_AUDIO || '').trim();
      if (!refAudioPath) return null;
      const textLang = params.lang.startsWith('ja') ? 'ja' : params.lang.startsWith('zh') ? 'zh' : 'en';
      const promptLang = params.promptLang || String(process.env.CUSTOM_TTS_DEFAULT_PROMPT_LANG || textLang);
      const promptText = params.promptText || String(process.env.CUSTOM_TTS_DEFAULT_PROMPT_TEXT || '');

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      const res = await fetch(`${baseUrl}/tts`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          text: params.text,
          text_lang: textLang,
          ref_audio_path: refAudioPath,
          prompt_text: promptText,
          prompt_lang: promptLang,
          media_type: 'wav',
          streaming_mode: false
        })
      });
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      const buf = Buffer.from(ab);
      if (buf.length < 256) return null;
      const ct = String(res.headers.get('content-type') || 'audio/wav');
      return { buffer: buf, contentType: ct, ext: ct.includes('mpeg') ? 'mp3' : 'wav' };
    }

    if (engine === 'fishspeech') {
      const referenceId = params.voiceId || String(process.env.CUSTOM_TTS_DEFAULT_VOICE_ID || '').trim();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      const payload: Record<string, unknown> = {
        text: params.text,
        format: 'mp3'
      };
      if (referenceId) payload.reference_id = referenceId;

      const res = await fetch(`${baseUrl}/v1/tts`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify(payload)
      });
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      const buf = Buffer.from(ab);
      if (buf.length < 256) return null;
      const ct = String(res.headers.get('content-type') || 'audio/mpeg');
      return { buffer: buf, contentType: ct, ext: ct.includes('wav') ? 'wav' : 'mp3' };
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
  return null;
}

export async function registerTtsRoutes(app: FastifyInstance) {
  await fs.mkdir(CACHE_DIR, { recursive: true }).catch(() => {});

  app.get('/v1/tts/capabilities', async (_req: FastifyRequest, reply: FastifyReply) => {
    const customEngine = String(process.env.CUSTOM_TTS_ENGINE || '').trim().toLowerCase();
    const customConfigured = Boolean(customEngine && process.env.CUSTOM_TTS_BASE_URL);
    return reply.send({
      ok: true,
      customEngine: customConfigured ? customEngine : null,
      profiles: Object.keys(VOICE_PROFILES)
    });
  });

  app.get('/v1/tts/speak', async (req: FastifyRequest, reply: FastifyReply) => {
    const q = (req.query || {}) as Record<string, unknown>;
    const text = String(q.text || '').trim().slice(0, MAX_TEXT_LEN);
    if (!text) {
      return reply.code(400).send({ ok: false, error: '缺少朗讀文字' });
    }
    const rawLang = String(q.lang || 'en').trim().toLowerCase();
    const style = String(q.style || '').trim().toLowerCase();
    const character = String(q.character || q.voice || '').trim().toLowerCase();
    const voiceId = String(q.voiceId || '').trim().slice(0, 128);
    const refAudio = String(q.refAudio || '').trim().slice(0, 256);
    const promptText = String(q.promptText || '').trim().slice(0, 200);
    const promptLang = String(q.promptLang || '').trim().slice(0, 12);

    // 1. 若伺服器有配置 GPT-SoVITS / Fish Speech，優先使用並快取
    const customEngine = String(process.env.CUSTOM_TTS_ENGINE || '').trim().toLowerCase();
    const customEnabled = Boolean(customEngine && process.env.CUSTOM_TTS_BASE_URL);
    if (customEnabled && (voiceId || refAudio || character || style === 'guide' || style === 'tease')) {
      const customHash = crypto
        .createHash('sha256')
        .update(`custom|${customEngine}|${voiceId}|${refAudio}|${rawLang}|${text}`)
        .digest('hex')
        .slice(0, 32);
      for (const ext of ['mp3', 'wav']) {
        try {
          const hit = await fs.readFile(path.join(CACHE_DIR, `c_${customHash}.${ext}`));
          if (hit.length > 200) {
            reply.header('Content-Type', ext === 'wav' ? 'audio/wav' : 'audio/mpeg');
            reply.header('Cache-Control', 'public, max-age=31536000, immutable');
            reply.header('X-LZH-TTS-Engine', customEngine);
            return reply.send(hit);
          }
        } catch {
          // cache miss
        }
      }

      const customResult = await tryCustomGpuTts({
        text,
        lang: rawLang,
        voiceId,
        refAudio,
        promptText,
        promptLang
      });
      if (customResult) {
        fs.writeFile(path.join(CACHE_DIR, `c_${customHash}.${customResult.ext}`), customResult.buffer).catch(() => {});
        reply.header('Content-Type', customResult.contentType);
        reply.header('Cache-Control', 'public, max-age=31536000, immutable');
        reply.header('X-LZH-TTS-Engine', customEngine);
        return reply.send(customResult.buffer);
      }
    }

    // 2. 多角色情感免費微軟神經網路語音
    const profileKey = resolveProfileKey(rawLang, style, character);
    const profile = VOICE_PROFILES[profileKey] || VOICE_PROFILES.en;
    const hash = crypto
      .createHash('sha256')
      .update(`${profile.voice}|${profile.pitch}|${profile.rate}|${text}`)
      .digest('hex')
      .slice(0, 32);
    const cacheFile = path.join(CACHE_DIR, `${hash}.mp3`);

    try {
      const existing = await fs.readFile(cacheFile);
      if (existing.length > 100) {
        reply.header('Content-Type', 'audio/mpeg');
        reply.header('Cache-Control', 'public, max-age=31536000, immutable');
        reply.header('X-LZH-TTS-Engine', 'edge-neural');
        return reply.send(existing);
      }
    } catch {
      // cache miss
    }

    try {
      const pkgName = 'msedge-tts';
      const rawMod = (await import(pkgName)) as EdgeTtsModuleLike;
      const mod = rawMod.MsEdgeTTS ? rawMod : (rawMod.default || rawMod);
      const MsEdgeTTS = mod.MsEdgeTTS;
      const OUTPUT_FORMAT = mod.OUTPUT_FORMAT;
      if (!MsEdgeTTS || !OUTPUT_FORMAT) {
        throw new Error('msedge-tts module export unavailable');
      }

      const tts = new MsEdgeTTS();
      const fmt = OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3 || 'audio-24khz-48kbitrate-mono-mp3';
      await tts.setMetadata(profile.voice, fmt);
      const { audioStream } = tts.toStream(text, {
        pitch: profile.pitch,
        rate: profile.rate
      });

      const chunks: Buffer[] = [];
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const done = (err?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (err) reject(err);
          else resolve();
        };
        const timer = setTimeout(() => done(new Error('TTS timeout')), 12000);
        audioStream.on('data', (c: Buffer | Uint8Array | string) => {
          chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
        });
        audioStream.on('end', () => done());
        audioStream.on('close', () => done());
        audioStream.on('error', (err: Error) => done(err));
      });

      const buf = Buffer.concat(chunks);
      if (buf.length < 100) {
        return reply.code(502).send({ ok: false, error: '語音合成回傳空白' });
      }

      fs.writeFile(cacheFile, buf).catch(() => {});
      reply.header('Content-Type', 'audio/mpeg');
      reply.header('Cache-Control', 'public, max-age=31536000, immutable');
      reply.header('X-LZH-TTS-Engine', 'edge-neural');
      return reply.send(buf);
    } catch (err) {
      return reply.code(503).send({
        ok: false,
        error: '神經網路語音服務暫時不可用',
        detail: (err as Error).message || ''
      });
    }
  });
}

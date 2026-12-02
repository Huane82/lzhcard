import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * 免費微軟神經網路語音代理 (GET /v1/tts/speak)
 * - 使用免費開源 msedge-tts 連線 Microsoft Edge Neural Voices（免 API Key、$0 費用、聲音自然似真人）
 * - 自動磁碟快取於 /tmp/lzh-tts-cache，同字／同句第二次請求 < 5ms 直接回傳 MP3
 * - 聲線對應：
 *   zh (繁中台灣小狐) -> zh-TW-HsiaoChenNeural (微調高音 +4Hz 更活潑可愛)
 *   zh_tease (派蒙彩蛋撒嬌語氣) -> zh-TW-HsiaoChenNeural (+8Hz / +6%)
 *   ja (日文小狐/JLPT) -> ja-JP-NanamiNeural
 *   en (英文單字/例句) -> en-US-JennyNeural
 */

const CACHE_DIR = path.resolve(process.env.TTS_CACHE_DIR || '/tmp/lzh-tts-cache');
const MAX_TEXT_LEN = 320;

const VOICE_PROFILES: Record<string, { voice: string; pitch: string; rate: string }> = {
  zh: { voice: 'zh-TW-HsiaoChenNeural', pitch: '+4Hz', rate: '+4%' },
  zh_tease: { voice: 'zh-TW-HsiaoChenNeural', pitch: '+8Hz', rate: '+6%' },
  ja: { voice: 'ja-JP-NanamiNeural', pitch: '+3Hz', rate: '+0%' },
  en: { voice: 'en-US-JennyNeural', pitch: '+0Hz', rate: '+0%' },
  en_guide: { voice: 'en-US-AnaNeural', pitch: '+2Hz', rate: '+4%' }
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

export async function registerTtsRoutes(app: FastifyInstance) {
  await fs.mkdir(CACHE_DIR, { recursive: true }).catch(() => {});

  app.get('/v1/tts/speak', async (req: FastifyRequest, reply: FastifyReply) => {
    const q = (req.query || {}) as Record<string, unknown>;
    const text = String(q.text || '').trim().slice(0, MAX_TEXT_LEN);
    if (!text) {
      return reply.code(400).send({ ok: false, error: '缺少朗讀文字' });
    }
    const rawLang = String(q.lang || 'en').trim().toLowerCase();
    const style = String(q.style || '').trim().toLowerCase();

    let profileKey = 'en';
    if (rawLang.startsWith('zh')) profileKey = style === 'tease' ? 'zh_tease' : 'zh';
    else if (rawLang.startsWith('ja')) profileKey = 'ja';
    else if (style === 'guide') profileKey = 'en_guide';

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

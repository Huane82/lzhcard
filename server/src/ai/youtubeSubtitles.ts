import { BoundedLruCache } from '../utils/lruCache.js';

export interface SubtitleCue {
  startMs: number;
  endMs: number;
  text: string;
}

export interface SubtitleTrackInfo {
  languageCode: string;
  name: string;
  kind: string;
}

export interface SubtitleResult {
  ok: boolean;
  platform: string;
  videoId: string;
  title: string;
  languageCode?: string;
  tracks?: SubtitleTrackInfo[];
  cues?: SubtitleCue[];
  error?: string;
  rawUrl?: string;
}

// 24h in-process LRU cache (max 400 videos; keeps Redis noeviction free and never caches empty results)
const subtitleCache = new BoundedLruCache<SubtitleResult>(400, 24 * 60 * 60 * 1000);

function isAllowedCaptionUrl(rawUrl: string, allowedHostSuffixes: string[]): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return allowedHostSuffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

function decodeHtmlEntities(str: string): string {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code) || 32))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16) || 32));
}

function cleanCueText(raw: string): string {
  return decodeHtmlEntities(String(raw || '').replace(/<[^>]+>/g, ' '))
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractBalancedJsonObject(text: string, startToken: string): Record<string, unknown> | null {
  const tokenIdx = text.indexOf(startToken);
  if (tokenIdx < 0) return null;
  const braceStart = text.indexOf('{', tokenIdx + startToken.length);
  if (braceStart < 0) return null;

  let depth = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = braceStart; i < text.length; i++) {
    const ch = text[i];
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escapeNext = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(braceStart, i + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function parseTimestampToMs(rawTs: string): number {
  const s = String(rawTs || '').trim().replace(',', '.');
  if (!s) return 0;
  const parts = s.split(':').map((p) => parseFloat(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return Math.max(0, Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000));
  }
  if (parts.length === 2) {
    return Math.max(0, Math.round((parts[0] * 60 + parts[1]) * 1000));
  }
  return Math.max(0, Math.round(parts[0] * 1000));
}

function parseJson3Captions(json3Data: { events?: Array<{ segs?: Array<{ utf8?: string }>; tStartMs?: number; dDurationMs?: number }> }): SubtitleCue[] {
  const events = Array.isArray(json3Data?.events) ? json3Data.events : [];
  const cues: SubtitleCue[] = [];
  for (const ev of events) {
    if (!ev || !Array.isArray(ev.segs)) continue;
    const text = cleanCueText(ev.segs.map((s) => s?.utf8 || '').join(''));
    if (!text) continue;
    const startMs = Math.max(0, Number(ev.tStartMs) || 0);
    const durMs = Math.max(800, Number(ev.dDurationMs) || 2600);
    cues.push({ startMs, endMs: startMs + durMs, text });
  }
  return cues;
}

function parseXmlCaptions(xmlText: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const rawXml = String(xmlText || '');
  const textRegex = /<text\s+[^>]*start="([^"]+)"(?:\s+dur="([^"]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;
  while ((match = textRegex.exec(rawXml)) !== null) {
    const startMs = Math.max(0, Math.round((parseFloat(match[1]) || 0) * 1000));
    const durMs = Math.max(800, Math.round((parseFloat(match[2]) || 2.5) * 1000));
    const text = cleanCueText(match[3]);
    if (text) cues.push({ startMs, endMs: startMs + durMs, text });
  }
  if (cues.length === 0) {
    const pRegex = /<p\s+[^>]*\bt="(\d+)"(?:\s+d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g;
    while ((match = pRegex.exec(rawXml)) !== null) {
      const startMs = Math.max(0, Number(match[1]) || 0);
      const durMs = Math.max(800, Number(match[2]) || 2600);
      const text = cleanCueText(match[3]);
      if (text) cues.push({ startMs, endMs: startMs + durMs, text });
    }
  }
  return cues;
}

function parseVttOrSrtCaptions(rawText: string): SubtitleCue[] {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const cues: SubtitleCue[] = [];
  const tsLineRe = /^((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

  let i = 0;
  while (i < lines.length) {
    const m = lines[i].trim().match(tsLineRe);
    if (!m) {
      i++;
      continue;
    }
    const startMs = parseTimestampToMs(m[1]);
    const endMs = Math.max(startMs + 600, parseTimestampToMs(m[2]));
    i++;
    const textParts: string[] = [];
    while (i < lines.length && lines[i].trim() !== '') {
      textParts.push(lines[i].trim());
      i++;
    }
    const text = cleanCueText(textParts.join(' '));
    if (text && !/^WEBVTT/i.test(text)) {
      cues.push({ startMs, endMs, text });
    }
    i++;
  }
  return cues;
}

function smoothCueTimelines(cues: SubtitleCue[]): SubtitleCue[] {
  for (let i = 0; i < cues.length - 1; i++) {
    if (cues[i].endMs > cues[i + 1].startMs) {
      cues[i].endMs = Math.max(cues[i].startMs + 400, cues[i + 1].startMs - 40);
    }
  }
  return cues;
}

function normalizeTrackLanguageScore(
  track: { languageCode?: string; lang?: string; kind?: string; ai_type?: number },
  preferLang: string
): number {
  const code = String(track.languageCode || track.lang || '').toLowerCase();
  const pref = String(preferLang || '').toLowerCase();
  const prefPrefix = pref.split(/[-_]/)[0];
  const isAsr = track.kind === 'asr' || track.ai_type === 1;
  let score = isAsr ? 0 : 10;
  if (pref && code === pref) score += 200;
  else if (prefPrefix && (code === prefPrefix || code.startsWith(`${prefPrefix}-`) || code.startsWith(`${prefPrefix}_`))) {
    score += 140;
  } else if (code === 'en' || code.startsWith('en-')) score += 40;
  else if (code === 'ja' || code.startsWith('ja-')) score += 35;
  else if (code === 'zh-tw' || code === 'zh-hant') score += 25;
  return score;
}

function extractYouTubeVideoId(rawUrl: string): string {
  const input = String(rawUrl || '').trim();
  if (!input) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;
  try {
    const u = new URL(input);
    const host = u.hostname.toLowerCase();
    if (
      !host.endsWith('youtube.com') &&
      !host.endsWith('youtu.be') &&
      !host.endsWith('youtube-nocookie.com')
    ) {
      return '';
    }
    const v = u.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const segments = u.pathname.split('/').filter(Boolean);
    if (host.includes('youtu.be') && segments[0] && /^[a-zA-Z0-9_-]{11}$/.test(segments[0])) {
      return segments[0];
    }
    const markerIdx = segments.findIndex((s) => s === 'shorts' || s === 'embed' || s === 'live');
    if (markerIdx >= 0 && segments[markerIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(segments[markerIdx + 1])) {
      return segments[markerIdx + 1];
    }
  } catch {
    return '';
  }
  return '';
}

export function detectVideoPlatform(rawUrl: string): {
  platform: string;
  videoId: string;
  rawUrl?: string;
} {
  const input = String(rawUrl || '').trim();
  if (!input) return { platform: '', videoId: '' };

  if (/^BV[0-9A-Za-z]{10}$/.test(input)) return { platform: 'bilibili', videoId: input };
  if (/^av\d+$/i.test(input)) return { platform: 'bilibili', videoId: input };
  if (/^sm\d+$/i.test(input)) return { platform: 'niconico', videoId: input.toLowerCase() };

  let parsed: URL | null = null;
  try {
    parsed = new URL(input);
  } catch {
    const ytDirect = extractYouTubeVideoId(input);
    return ytDirect ? { platform: 'youtube', videoId: ytDirect } : { platform: '', videoId: '' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { platform: '', videoId: '' };
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  if (host.endsWith('bilibili.com') || host === 'b23.tv') {
    const bvMatch = input.match(/(BV[0-9A-Za-z]{10})/);
    const avMatch = input.match(/\/av(\d+)/i);
    return {
      platform: 'bilibili',
      videoId: bvMatch ? bvMatch[1] : avMatch ? `av${avMatch[1]}` : '',
      rawUrl: input
    };
  }
  if (host.endsWith('vimeo.com')) {
    const vm = pathname.match(/\/(?:video\/|channels\/[^/]+\/)?(\d+)/);
    return { platform: 'vimeo', videoId: vm ? vm[1] : '' };
  }
  if (host.endsWith('dailymotion.com') || host === 'dai.ly') {
    const dm =
      pathname.match(/\/(?:video\/)?([a-zA-Z0-9]+)$/) ||
      pathname.match(/\/video\/([a-zA-Z0-9]+)/);
    return { platform: 'dailymotion', videoId: dm ? dm[1] : '' };
  }
  if (host.endsWith('nicovideo.jp') || host === 'nico.ms') {
    const nm = pathname.match(/(?:watch\/)?((?:sm|nm|so)\d+)/i);
    return { platform: 'niconico', videoId: nm ? nm[1].toLowerCase() : '' };
  }
  if (host.endsWith('twitch.tv')) {
    const tw = pathname.match(/\/videos\/(\d+)/);
    return { platform: 'twitch', videoId: tw ? tw[1] : '' };
  }

  const ytId = extractYouTubeVideoId(input);
  return ytId ? { platform: 'youtube', videoId: ytId } : { platform: '', videoId: '' };
}

async function fetchYouTubeSubtitles(videoId: string, preferLang: string): Promise<SubtitleResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let playerResponse: any = null;

  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.android.youtube/19.09.37 (Linux; U; Android 14) gzip'
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: { clientName: 'ANDROID', clientVersion: '19.09.37', androidSdkVersion: 34, hl: 'en', gl: 'US' }
        }
      })
    });
    if (res.ok) playerResponse = await res.json();
  } catch {
    // ignore
  }

  const hasTracks = (pr: typeof playerResponse) =>
    Boolean(pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks?.length);

  if (!hasTracks(playerResponse)) {
    try {
      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`;
      const pageResp = await fetch(watchUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9,ja;q=0.8,zh-TW;q=0.7',
          Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+678'
        }
      });
      if (pageResp.ok) {
        const html = await pageResp.text();
        const scraped =
          extractBalancedJsonObject(html, 'ytInitialPlayerResponse = ') ||
          extractBalancedJsonObject(html, 'var ytInitialPlayerResponse = ');
        if (scraped) playerResponse = scraped;
      }
    } catch {
      // ignore
    }
  }

  const title = String(playerResponse?.videoDetails?.title || '').trim();
  const tracks = (playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks ||
    []) as Array<{ baseUrl?: string; languageCode?: string; kind?: string; name?: { simpleText?: string } }>;

  if (tracks.length === 0) {
    return {
      ok: false,
      platform: 'youtube',
      videoId,
      title,
      error: '此 YouTube 影片尚未提供內建字幕軌，建議使用「畫面字幕」或「語音字幕」模式'
    };
  }

  const sorted = [...tracks].sort(
    (a, b) => normalizeTrackLanguageScore(b, preferLang) - normalizeTrackLanguageScore(a, preferLang)
  );
  const chosen = sorted[0];
  const baseUrl = String(chosen.baseUrl || '');
  if (!baseUrl || !isAllowedCaptionUrl(baseUrl, ['youtube.com', 'googlevideo.com', 'youtube-nocookie.com'])) {
    return { ok: false, platform: 'youtube', videoId, title, error: '找不到有效的 YouTube 字幕連結' };
  }

  let cues: SubtitleCue[] = [];
  try {
    const json3Url = baseUrl.includes('fmt=') ? baseUrl : `${baseUrl}&fmt=json3`;
    const r = await fetch(json3Url, { headers: { 'User-Agent': 'Mozilla/5.0' }, redirect: 'manual' });
    if (r.ok) cues = parseJson3Captions((await r.json()) as { events?: [] });
  } catch {
    // fallback below
  }

  if (cues.length === 0) {
    try {
      const r = await fetch(baseUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, redirect: 'manual' });
      if (r.ok) {
        const txt = await r.text();
        cues = parseXmlCaptions(txt);
        if (cues.length === 0) cues = parseVttOrSrtCaptions(txt);
      }
    } catch {
      // ignore
    }
  }

  if (cues.length === 0) {
    return { ok: false, platform: 'youtube', videoId, title, error: 'YouTube 字幕軌內容為空' };
  }

  return {
    ok: true,
    platform: 'youtube',
    videoId,
    title,
    languageCode: chosen.languageCode || 'en',
    tracks: sorted.slice(0, 6).map((t) => ({
      languageCode: t.languageCode || '',
      name: t.name?.simpleText || t.languageCode || 'CC',
      kind: t.kind || ''
    })),
    cues: smoothCueTimelines(cues)
  };
}

async function fetchBilibiliSubtitles(videoId: string, preferLang: string): Promise<SubtitleResult> {
  const isAv = /^av(\d+)$/i.test(videoId);
  const queryParam = isAv
    ? `aid=${encodeURIComponent(videoId.replace(/^av/i, ''))}`
    : `bvid=${encodeURIComponent(videoId)}`;

  const viewRes = await fetch(`https://api.bilibili.com/x/web-interface/view?${queryParam}`, {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' }
  });
  if (!viewRes.ok) {
    return { ok: false, platform: 'bilibili', videoId, title: '', error: '無法讀取 Bilibili 影片資訊' };
  }
  const viewJson = (await viewRes.json()) as {
    data?: {
      bvid?: string;
      aid?: number;
      cid?: number;
      title?: string;
      subtitle?: { list?: Array<{ lan?: string; lan_doc?: string; ai_type?: number; subtitle_url?: string }> };
    };
  };
  const data = viewJson.data;
  if (!data?.cid) {
    return { ok: false, platform: 'bilibili', videoId, title: '', error: '找不到 Bilibili 影片 CID' };
  }
  const bvid = data.bvid || videoId;
  const title = String(data.title || '').trim();

  let tracks = data.subtitle?.list || [];
  try {
    const pRes = await fetch(
      `https://api.bilibili.com/x/player/v2?cid=${encodeURIComponent(data.cid)}&aid=${encodeURIComponent(data.aid || 0)}&bvid=${encodeURIComponent(bvid)}`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Referer: `https://www.bilibili.com/video/${bvid}` } }
    );
    if (pRes.ok) {
      const pJson = (await pRes.json()) as { data?: { subtitle?: { subtitles?: typeof tracks } } };
      if (Array.isArray(pJson.data?.subtitle?.subtitles) && pJson.data.subtitle.subtitles.length > 0) {
        tracks = pJson.data.subtitle.subtitles;
      }
    }
  } catch {
    // ignore
  }

  if (tracks.length === 0) {
    return {
      ok: false,
      platform: 'bilibili',
      videoId: bvid,
      title,
      error: '此 Bilibili 影片未提供開放 CC 字幕，建議切換「畫面字幕」模式'
    };
  }

  const sorted = [...tracks].sort(
    (a, b) =>
      normalizeTrackLanguageScore({ languageCode: b.lan, ai_type: b.ai_type }, preferLang) -
      normalizeTrackLanguageScore({ languageCode: a.lan, ai_type: a.ai_type }, preferLang)
  );
  const chosen = sorted[0];
  let subUrl = String(chosen.subtitle_url || '').trim();
  if (subUrl.startsWith('//')) subUrl = `https:${subUrl}`;
  if (!isAllowedCaptionUrl(subUrl, ['hdslb.com', 'bilivideo.com', 'bilibili.com'])) {
    return { ok: false, platform: 'bilibili', videoId: bvid, title, error: 'Bilibili 字幕網址無效' };
  }

  const subRes = await fetch(subUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, redirect: 'manual' });
  if (!subRes.ok) {
    return { ok: false, platform: 'bilibili', videoId: bvid, title, error: 'Bilibili 字幕下載失敗' };
  }
  const bcc = (await subRes.json()) as {
    body?: Array<{ from?: number; to?: number; content?: string }>;
  };
  const cues: SubtitleCue[] = [];
  for (const item of bcc.body || []) {
    const text = cleanCueText(item.content || '');
    if (!text) continue;
    const startMs = Math.max(0, Math.round((Number(item.from) || 0) * 1000));
    const endMs = Math.max(startMs + 600, Math.round((Number(item.to) || (Number(item.from) || 0) + 2.5) * 1000));
    cues.push({ startMs, endMs, text });
  }
  if (cues.length === 0) {
    return { ok: false, platform: 'bilibili', videoId: bvid, title, error: 'Bilibili 字幕內容為空' };
  }

  return {
    ok: true,
    platform: 'bilibili',
    videoId: bvid,
    title,
    languageCode: chosen.lan || 'zh-CN',
    tracks: sorted.slice(0, 6).map((t) => ({
      languageCode: t.lan || '',
      name: t.lan_doc || t.lan || 'CC',
      kind: t.ai_type === 1 ? 'asr' : ''
    })),
    cues: smoothCueTimelines(cues)
  };
}

export async function resolveVideoSubtitles(rawUrl: string, preferLang = ''): Promise<{
  cacheHit: boolean;
  result: SubtitleResult;
}> {
  const detected = detectVideoPlatform(rawUrl);
  if (!detected.platform || !detected.videoId) {
    return {
      cacheHit: false,
      result: {
        ok: false,
        platform: 'unknown',
        videoId: '',
        title: '',
        error: '無法辨識影片網址，支援 YouTube / Bilibili / Vimeo / Dailymotion / Niconico / Twitch。'
      }
    };
  }

  const cacheKey = `${detected.platform}:${detected.videoId}:${(preferLang || 'auto').toLowerCase()}`;
  const hit = subtitleCache.get(cacheKey);
  if (hit && hit.ok && Array.isArray(hit.cues) && hit.cues.length > 0) {
    return { cacheHit: true, result: hit };
  }

  let result: SubtitleResult;
  if (detected.platform === 'youtube') {
    result = await fetchYouTubeSubtitles(detected.videoId, preferLang);
  } else if (detected.platform === 'bilibili') {
    result = await fetchBilibiliSubtitles(detected.videoId, preferLang);
  } else {
    result = {
      ok: false,
      platform: detected.platform,
      videoId: detected.videoId,
      title: '',
      error: '此平台影片建議直接使用「畫面字幕」或「語音字幕」即時翻譯模式。'
    };
  }

  if (result.ok && Array.isArray(result.cues) && result.cues.length > 0) {
    subtitleCache.set(cacheKey, result);
  }
  return { cacheHit: false, result };
}

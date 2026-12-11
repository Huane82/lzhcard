/**
 * LZHCard v15.3 — 多角色情感神經網路語音引擎＋開源高擬真引擎（GPT-SoVITS / Fish Speech）串接 (js/audio-engine.js)
 *
 * 播放優先順序：
 *  1. 若使用者／管理員啟用了自架高擬真語音端點（GPT-SoVITS API v2 或 Fish Speech OpenAudio）→ 優先呼叫並快取
 *  2. 本機離線快取（CacheStorage `lzh-offline-audio-runtime`）→ 0 延遲離線播放
 *  3. 伺服器多角色免費微軟神經網路語音（/v1/tts/speak，依角色聲線與情緒精準配音，自動寫入離線快取）
 *  4. 無網路離線備援（篩選對應性別／語系之 Web Speech）
 */
(function (global) {
    'use strict';

    const RUNTIME_CACHE = 'lzh-offline-audio-runtime';
    const VOLUME_KEY = 'lzhcard_voice_volume';
    const CUSTOM_TTS_KEY = 'lzhcard_custom_tts_cfg_v1';
    let currentAudioEl = null;
    let playToken = 0;

    function getVolume() {
        try {
            const raw = localStorage.getItem(VOLUME_KEY);
            if (raw === null || raw === '') return 0.78;
            const n = parseFloat(raw);
            if (Number.isFinite(n)) return Math.max(0, Math.min(1, n));
        } catch (e) {}
        return 0.78;
    }

    function setVolume(val) {
        const v = Math.max(0, Math.min(1, Number(val)));
        try { localStorage.setItem(VOLUME_KEY, String(v)); } catch (e) {}
        if (currentAudioEl) {
            try { currentAudioEl.volume = v; } catch (e) {}
        }
        return v;
    }

    function getCustomTtsConfig() {
        try {
            const raw = localStorage.getItem(CUSTOM_TTS_KEY);
            if (!raw) {
                return {
                    enabled: false,
                    engine: 'gptsovits',
                    baseUrl: '',
                    apiKey: '',
                    defaultVoiceId: '',
                    defaultRefAudio: '',
                    defaultPromptText: '',
                    defaultPromptLang: 'zh'
                };
            }
            const p = JSON.parse(raw);
            return {
                enabled: Boolean(p && p.enabled),
                engine: (p && p.engine === 'fishspeech') ? 'fishspeech' : 'gptsovits',
                baseUrl: String((p && p.baseUrl) || '').trim().replace(/\/+$/, ''),
                apiKey: String((p && p.apiKey) || '').trim(),
                defaultVoiceId: String((p && p.defaultVoiceId) || '').trim(),
                defaultRefAudio: String((p && p.defaultRefAudio) || '').trim(),
                defaultPromptText: String((p && p.defaultPromptText) || '').trim(),
                defaultPromptLang: String((p && p.defaultPromptLang) || 'zh').trim()
            };
        } catch (e) {
            return {
                enabled: false,
                engine: 'gptsovits',
                baseUrl: '',
                apiKey: '',
                defaultVoiceId: '',
                defaultRefAudio: '',
                defaultPromptText: '',
                defaultPromptLang: 'zh'
            };
        }
    }

    function setCustomTtsConfig(patch) {
        const cur = getCustomTtsConfig();
        const next = {
            ...cur,
            ...(patch || {}),
            baseUrl: String((patch && patch.baseUrl !== undefined ? patch.baseUrl : cur.baseUrl) || '').trim().replace(/\/+$/, '')
        };
        try {
            localStorage.setItem(CUSTOM_TTS_KEY, JSON.stringify(next));
        } catch (e) {}
        return next;
    }

    function getApiBase() {
        if (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE) {
            return global.LZH_API_BASE.replace(/\/+$/, '');
        }
        if (global.LzhApi && typeof global.LzhApi.getBaseUrl === 'function') {
            return global.LzhApi.getBaseUrl().replace(/\/+$/, '');
        }
        return 'https://lzhcard-server.tailee5605.ts.net';
    }

    function slugifyWord(text) {
        return String(text || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 64);
    }

    function shortHash(str) {
        let h = 2166136261;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(16).padStart(8, '0');
    }

    function stop() {
        playToken += 1;
        if (currentAudioEl) {
            try {
                currentAudioEl.pause();
                currentAudioEl.currentTime = 0;
            } catch (e) {}
            currentAudioEl = null;
        }
        try {
            if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
        } catch (e) {}
    }

    async function findCachedBlobUrl(candidateUrls) {
        if (!('caches' in global)) return null;
        for (const u of candidateUrls) {
            try {
                const match = await caches.match(u);
                if (match && match.ok) {
                    const blob = await match.blob();
                    if (blob && blob.size > 100) {
                        return URL.createObjectURL(blob);
                    }
                }
            } catch (e) {}
        }
        return null;
    }

    async function fetchAndCacheAudio(url) {
        try {
            const res = await fetch(url);
            if (!res || !res.ok) return null;
            const ct = String(res.headers.get('content-type') || '').toLowerCase();
            if (!ct.includes('audio') && !ct.includes('octet-stream')) return null;
            const clone = res.clone();
            const blob = await res.blob();
            if (!blob || blob.size < 120) return null;
            if ('caches' in global) {
                caches.open(RUNTIME_CACHE).then((c) => c.put(url, clone)).catch(() => {});
            }
            return URL.createObjectURL(blob);
        } catch (e) {
            return null;
        }
    }

    async function fetchCustomEndpointAudio(text, langShort, charMeta) {
        const cfg = getCustomTtsConfig();
        if (!cfg.enabled || !cfg.baseUrl || navigator.onLine === false) return null;

        const meta = charMeta || {};
        const voiceId = String(meta.voiceId || cfg.defaultVoiceId || '').trim();
        const refAudio = String(meta.refAudio || cfg.defaultRefAudio || '').trim();
        const promptText = String(meta.promptText || cfg.defaultPromptText || '').trim();
        const promptLang = String(meta.promptLang || cfg.defaultPromptLang || langShort || 'zh').trim();

        const cacheKey = `https://lzh-custom-tts.local/${cfg.engine}/${shortHash(`${cfg.baseUrl}|${voiceId}|${refAudio}|${langShort}|${text}`)}`;
        const cached = await findCachedBlobUrl([cacheKey]);
        if (cached) return cached;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        try {
            const headers = { 'Content-Type': 'application/json' };
            if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;

            let res = null;
            if (cfg.engine === 'fishspeech') {
                const payload = { text, format: 'mp3' };
                if (voiceId) payload.reference_id = voiceId;
                res = await fetch(`${cfg.baseUrl}/v1/tts`, {
                    method: 'POST',
                    headers,
                    signal: controller.signal,
                    body: JSON.stringify(payload)
                });
            } else {
                if (!refAudio) return null;
                res = await fetch(`${cfg.baseUrl}/tts`, {
                    method: 'POST',
                    headers,
                    signal: controller.signal,
                    body: JSON.stringify({
                        text,
                        text_lang: langShort,
                        ref_audio_path: refAudio,
                        prompt_text: promptText,
                        prompt_lang: promptLang,
                        media_type: 'wav',
                        streaming_mode: false
                    })
                });
            }
            if (!res || !res.ok) return null;
            const blob = await res.blob();
            if (!blob || blob.size < 200) return null;
            if ('caches' in global) {
                const cacheRes = new Response(blob, {
                    headers: { 'Content-Type': blob.type || 'audio/wav' }
                });
                caches.open(RUNTIME_CACHE).then((c) => c.put(cacheKey, cacheRes)).catch(() => {});
            }
            return URL.createObjectURL(blob);
        } catch (e) {
            return null;
        } finally {
            clearTimeout(timer);
        }
    }

    function playObjectUrl(objUrl, seq, rate = 1.0) {
        return new Promise((resolve) => {
            if (seq !== playToken) {
                URL.revokeObjectURL(objUrl);
                return resolve(false);
            }
            const audio = new Audio(objUrl);
            audio.volume = getVolume();
            audio.playbackRate = Math.max(0.6, Math.min(1.6, Number(rate) || 1.0));
            currentAudioEl = audio;
            const cleanup = (ok) => {
                URL.revokeObjectURL(objUrl);
                if (currentAudioEl === audio) currentAudioEl = null;
                resolve(ok);
            };
            audio.onended = () => cleanup(true);
            audio.onerror = () => cleanup(false);
            audio.play().catch(() => cleanup(false));
        });
    }

    function pickConsistentVoice(lang, gender = 'female') {
        if (typeof speechSynthesis === 'undefined') return null;
        const voices = speechSynthesis.getVoices() || [];
        if (!voices.length) return null;
        const prefix = String(lang || 'en-US').toLowerCase().slice(0, 2);
        const langMatches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
        const pool = langMatches.length ? langMatches : voices;

        const isMale = gender === 'male';
        const preferredNames = isMale
            ? (prefix === 'ja'
                ? ['Keita', 'Otoya', 'Ichiro', 'Hattori']
                : prefix === 'zh'
                    ? ['YunJhe', 'Yunjian', 'Kangkang', 'Danny']
                    : ['Christopher', 'Daniel', 'Alex', 'Guy', 'David'])
            : (prefix === 'ja'
                ? ['Nanami', 'Kyoko', 'Haruka', 'Google 日本語', 'O-Ren']
                : prefix === 'zh'
                    ? ['HsiaoChen', 'HsiaoYu', 'Meijia', 'Google 國語', 'Yaoyao', 'Huihui']
                    : ['Jenny', 'Aria', 'Samantha', 'Ava', 'Google US English', 'Zira']);

        for (const name of preferredNames) {
            const hit = pool.find((v) => v.name && v.name.toLowerCase().includes(name.toLowerCase()));
            if (hit) return hit;
        }
        return pool[0] || null;
    }

    function speakWithConsistentWebSpeech(text, lang, seq, rate = 1.0, pitch = 1.04, gender = 'female') {
        return new Promise((resolve) => {
            if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
                return resolve(false);
            }
            if (seq !== playToken) return resolve(false);
            try {
                const u = new SpeechSynthesisUtterance(text);
                u.lang = lang || 'en-US';
                u.volume = getVolume();
                u.rate = Math.max(0.65, Math.min(1.5, Number(rate) || 0.98));
                u.pitch = gender === 'male' ? Math.min(1.0, pitch * 0.92) : pitch;
                const v = pickConsistentVoice(u.lang, gender);
                if (v) u.voice = v;
                let settled = false;
                const done = (ok) => {
                    if (settled) return;
                    settled = true;
                    resolve(ok);
                };
                u.onend = () => done(true);
                u.onerror = () => done(false);
                setTimeout(() => done(false), 12000);
                speechSynthesis.speak(u);
            } catch (e) {
                resolve(false);
            }
        });
    }

    function buildNeuralUrl(text, langPrefix, opts) {
        const o = opts || {};
        const params = new URLSearchParams();
        params.set('text', text);
        params.set('lang', langPrefix);
        if (o.style) params.set('style', o.style);
        if (o.character) params.set('character', o.character);
        if (o.voiceId) params.set('voiceId', o.voiceId);
        if (o.refAudio) params.set('refAudio', o.refAudio);
        if (o.promptText) params.set('promptText', o.promptText);
        if (o.promptLang) params.set('promptLang', o.promptLang);
        return `${getApiBase()}/v1/tts/speak?${params.toString()}`;
    }

    async function speak(text, langCode = 'en-US', options = {}) {
        const clean = String(text || '').trim();
        if (!clean) return false;
        if (!options.keepPrevious) stop();
        const seq = playToken;
        const rate = Number(options.rate) || 1.0;
        const style = String(options.style || '');
        const character = String(options.character || '');
        const gender = character === 'soma' || character === 'male' || style === 'male' ? 'male' : 'female';

        const langPrefix = String(langCode || 'en-US').toLowerCase().startsWith('ja')
            ? 'ja'
            : String(langCode || 'en-US').toLowerCase().startsWith('zh')
                ? 'zh'
                : 'en';
        const isSentence = clean.split(/\s+/).length >= 4 || clean.length > 26;
        const folder = isSentence ? 'sentences' : 'words';
        const key = isSentence ? shortHash(clean.toLowerCase()) : slugifyWord(clean);

        const neuralUrl = buildNeuralUrl(clean, langPrefix, { style, character });
        const localCandidates = [
            `audio/${langPrefix}/${folder}/${key}.opus`,
            `audio/${langPrefix}/${folder}/${key}.mp3`,
            neuralUrl
        ];

        // 1. 本地離線快取優先
        const cachedUrl = await findCachedBlobUrl(localCandidates);
        if (cachedUrl) {
            const ok = await playObjectUrl(cachedUrl, seq, rate);
            if (ok) return true;
        }
        if (seq !== playToken) return true;

        // 2. 線上免費多角色神經網路語音（自動寫入離線快取）
        if (navigator.onLine !== false) {
            const fetched = await fetchAndCacheAudio(neuralUrl);
            if (fetched) {
                const ok = await playObjectUrl(fetched, seq, rate);
                if (ok) return true;
            }
            if (seq !== playToken) return true;
        }

        // 3. 無網離線備援
        return await speakWithConsistentWebSpeech(clean, langCode, seq, rate, style === 'tease' ? 1.14 : 1.04, gender);
    }

    // v15.4.3：暫時全面停用伴侶／嚮導角色語音改純文字互動（單字卡／例句英文日文發音 speak() 維持開啟）
    const COMPANION_VOICE_ENABLED = false;

    async function speakGuideCue(cueId, fallbackText, voiceLang = 'zh-TW', style = '', charMeta = null) {
        if (!COMPANION_VOICE_ENABLED) {
            return false;
        }
        stop();
        const seq = playToken;
        const cleanText = String(fallbackText || '').trim();
        if (!cleanText) return false;
        const shortLang = String(voiceLang || 'zh').toLowerCase().slice(0, 2);

        const meta = charMeta || {};
        const character = String(meta.voiceProfile || meta.character || '').trim();
        const gender = (meta.gender === 'male' || character === 'soma' || character === 'male') ? 'male' : 'female';

        // 1. 若啟用本機／自架 GPU 高擬真語音引擎（GPT-SoVITS / Fish Speech），優先使用
        const customObjUrl = await fetchCustomEndpointAudio(cleanText, shortLang, meta);
        if (customObjUrl) {
            const ok = await playObjectUrl(customObjUrl, seq, 1.0);
            if (ok) return true;
        }
        if (seq !== playToken) return true;

        // 2. 多角色神經網路語音（優先讀快取，再向伺服器請求）
        const neuralUrl = buildNeuralUrl(cleanText, shortLang, {
            style: style || 'guide',
            character,
            voiceId: meta.voiceId,
            refAudio: meta.refAudio,
            promptText: meta.promptText,
            promptLang: meta.promptLang
        });
        const candidates = [
            `audio/guide/${shortLang}/${cueId}.opus`,
            `audio/guide/${shortLang}/${cueId}.mp3`,
            neuralUrl
        ];

        const cached = await findCachedBlobUrl(candidates);
        if (cached) {
            const ok = await playObjectUrl(cached, seq, 1.0);
            if (ok) return true;
        }
        if (navigator.onLine !== false) {
            const fetched = await fetchAndCacheAudio(neuralUrl);
            if (fetched) {
                const ok = await playObjectUrl(fetched, seq, 1.0);
                if (ok) return true;
            }
        }
        const locale = shortLang === 'ja' ? 'ja-JP' : shortLang === 'en' ? 'en-US' : 'zh-TW';
        return await speakWithConsistentWebSpeech(cleanText, locale, seq, 1.02, style === 'tease' ? 1.16 : 1.06, gender);
    }

    global.LZHAudioEngine = {
        speak,
        speakGuideCue,
        stop,
        getVolume,
        setVolume,
        isCompanionVoiceEnabled: () => COMPANION_VOICE_ENABLED,
        getCustomTtsConfig,
        setCustomTtsConfig,
        slugifyWord,
        shortHash
    };
})(typeof window !== 'undefined' ? window : globalThis);

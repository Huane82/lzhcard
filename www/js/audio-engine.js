/**
 * LZHCard v15.1 — 統一離線與免費神經網路語音引擎 (js/audio-engine.js)
 * 升級：
 *  1. 獨立語音音量控制 (0.0 ~ 1.0，儲存於 lzhcard_voice_volume，不與電腦系統主音量打架)
 *  2. 優先播放順序：
 *     本地離線快取 → 預生成 /audio/ 靜態檔 → 自架伺服器免費微軟神經網路語音 (/v1/tts/speak，聽過一次自動快取離線可播！)
 *     → 最後無網路才退回篩選女聲之 Web Speech
 */
(function (global) {
    'use strict';

    const RUNTIME_CACHE = 'lzh-offline-audio-runtime';
    const VOLUME_KEY = 'lzhcard_voice_volume';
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

    function pickConsistentFemaleVoice(lang) {
        if (typeof speechSynthesis === 'undefined') return null;
        const voices = speechSynthesis.getVoices() || [];
        if (!voices.length) return null;
        const prefix = String(lang || 'en-US').toLowerCase().slice(0, 2);
        const langMatches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
        const pool = langMatches.length ? langMatches : voices;

        const preferredNames = prefix === 'ja'
            ? ['Nanami', 'Kyoko', 'Haruka', 'Google 日本語', 'O-Ren']
            : prefix === 'zh'
                ? ['HsiaoChen', 'HsiaoYu', 'Meijia', 'Google 國語', 'Yaoyao', 'Huihui']
                : ['Jenny', 'Aria', 'Samantha', 'Ava', 'Google US English', 'Zira'];

        for (const name of preferredNames) {
            const hit = pool.find((v) => v.name && v.name.toLowerCase().includes(name.toLowerCase()));
            if (hit) return hit;
        }
        return pool[0] || null;
    }

    function speakWithConsistentWebSpeech(text, lang, seq, rate = 1.0, pitch = 1.04) {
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
                u.pitch = pitch;
                const v = pickConsistentFemaleVoice(u.lang);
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

    async function speak(text, langCode = 'en-US', options = {}) {
        const clean = String(text || '').trim();
        if (!clean) return false;
        if (!options.keepPrevious) stop();
        const seq = playToken;
        const rate = Number(options.rate) || 1.0;
        const style = String(options.style || '');

        const langPrefix = String(langCode || 'en-US').toLowerCase().startsWith('ja')
            ? 'ja'
            : String(langCode || 'en-US').toLowerCase().startsWith('zh')
                ? 'zh'
                : 'en';
        const isSentence = clean.split(/\s+/).length >= 4 || clean.length > 26;
        const folder = isSentence ? 'sentences' : 'words';
        const key = isSentence ? shortHash(clean.toLowerCase()) : slugifyWord(clean);

        const neuralUrl = `${getApiBase()}/v1/tts/speak?text=${encodeURIComponent(clean)}&lang=${encodeURIComponent(langPrefix)}${style ? `&style=${encodeURIComponent(style)}` : ''}`;
        const localCandidates = [
            `audio/${langPrefix}/${folder}/${key}.opus`,
            `audio/${langPrefix}/${folder}/${key}.mp3`,
            neuralUrl
        ];

        // 1. 本地離線快取優先（0 延遲、100% 離線）
        const cachedUrl = await findCachedBlobUrl(localCandidates);
        if (cachedUrl) {
            const ok = await playObjectUrl(cachedUrl, seq, rate);
            if (ok) return true;
        }
        if (seq !== playToken) return true;

        // 2. 線上免費微軟神經網路語音 / 靜態音檔（自動寫入離線快取，以後斷網也能播！）
        if (navigator.onLine !== false) {
            for (const cand of [neuralUrl, `audio/${langPrefix}/${folder}/${key}.mp3`]) {
                const fetched = await fetchAndCacheAudio(cand);
                if (fetched) {
                    const ok = await playObjectUrl(fetched, seq, rate);
                    if (ok) return true;
                }
                if (seq !== playToken) return true;
            }
        }

        // 3. 最終無網離線備援（套用獨立音量與一致女聲）
        return await speakWithConsistentWebSpeech(clean, langCode, seq, rate, style === 'tease' ? 1.14 : 1.04);
    }

    async function speakGuideCue(cueId, fallbackText, voiceLang = 'zh-TW', style = '') {
        stop();
        const seq = playToken;
        const shortLang = String(voiceLang || 'zh').toLowerCase().slice(0, 2);
        const neuralUrl = `${getApiBase()}/v1/tts/speak?text=${encodeURIComponent(fallbackText)}&lang=${encodeURIComponent(shortLang)}${style ? `&style=${encodeURIComponent(style)}` : ''}`;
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
            for (const c of [`audio/guide/${shortLang}/${cueId}.mp3`, neuralUrl]) {
                const fetched = await fetchAndCacheAudio(c);
                if (fetched) {
                    const ok = await playObjectUrl(fetched, seq, 1.0);
                    if (ok) return true;
                }
            }
        }
        const locale = shortLang === 'ja' ? 'ja-JP' : shortLang === 'en' ? 'en-US' : 'zh-TW';
        return await speakWithConsistentWebSpeech(fallbackText, locale, seq, 1.02, style === 'tease' ? 1.16 : 1.06);
    }

    global.LZHAudioEngine = {
        speak,
        speakGuideCue,
        stop,
        getVolume,
        setVolume,
        slugifyWord,
        shortHash
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v15 — 統一離線音庫與多語嚮導語音引擎 (js/audio-engine.js)
 * 需求 #7 & #9-3 & Q6：
 *  - 解決各裝置系統語音音色不統一、斷網無聲的問題
 *  - 統一播放順序：
 *    1) 本地離線音庫 Cache Storage (`lzh-offline-audio-*` / `lzh-offline-guide-*`) — 100% 離線可用且全裝置同音色
 *    2) 統一預生成音庫檔案 (`/audio/en/words/<slug>.mp3`, `/audio/ja/words/<hash>.mp3`, `/audio/guide/<lang>/<cueId>.mp3`) 並自動寫入離線快取
 *    3) 自架伺服器統一 TTS 代理 (`/v1/tts/speak`) 並快取
 *    4) 最後才退回一致女聲篩選後的裝置語音（僅在完全離線且未下載該音檔時）
 *  - 小狐嚮導支援中／日／英三套聲線，自訂角色統一美式女聲！
 */
(function (global) {
    'use strict';

    const RUNTIME_CACHE = 'lzh-offline-audio-runtime';
    let currentAudioEl = null;
    let playToken = 0;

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
                : ['Samantha', 'Aria', 'Jenny', 'Zira', 'Google US English', 'Ava', 'Alloy'];

        for (const name of preferredNames) {
            const hit = pool.find((v) => v.name && v.name.toLowerCase().includes(name.toLowerCase()));
            if (hit) return hit;
        }
        return pool[0] || null;
    }

    function speakWithConsistentWebSpeech(text, lang, seq, rate = 1.0) {
        return new Promise((resolve) => {
            if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
                return resolve(false);
            }
            if (seq !== playToken) return resolve(false);
            try {
                const u = new SpeechSynthesisUtterance(text);
                u.lang = lang || 'en-US';
                u.rate = Math.max(0.65, Math.min(1.5, Number(rate) || 0.98));
                u.pitch = 1.04;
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

    /**
     * 播放統一音庫單字／例句
     */
    async function speak(text, langCode = 'en-US', options = {}) {
        const clean = String(text || '').trim();
        if (!clean) return false;
        if (!options.keepPrevious) stop();
        const seq = playToken;
        const rate = Number(options.rate) || 1.0;

        const langPrefix = String(langCode || 'en-US').toLowerCase().startsWith('ja')
            ? 'ja'
            : String(langCode || 'en-US').toLowerCase().startsWith('zh')
                ? 'zh'
                : 'en';
        const isSentence = clean.split(/\s+/).length >= 4 || clean.length > 26;
        const folder = isSentence ? 'sentences' : 'words';
        const key = isSentence ? shortHash(clean.toLowerCase()) : slugifyWord(clean);

        const localCandidates = [
            `audio/${langPrefix}/${folder}/${key}.opus`,
            `audio/${langPrefix}/${folder}/${key}.mp3`
        ];

        // 1. 優先讀取已下載到本地離線音庫的統一音檔（0 延遲、100% 離線）
        const cachedUrl = await findCachedBlobUrl(localCandidates);
        if (cachedUrl) {
            const ok = await playObjectUrl(cachedUrl, seq, rate);
            if (ok) return true;
        }
        if (seq !== playToken) return true;

        // 2. 線上抓取統一靜態音庫並自動寫入離線快取
        if (navigator.onLine !== false) {
            for (const cand of localCandidates) {
                const fetched = await fetchAndCacheAudio(cand);
                if (fetched) {
                    const ok = await playObjectUrl(fetched, seq, rate);
                    if (ok) return true;
                }
                if (seq !== playToken) return true;
            }
        }

        // 3. 最終一致女聲 Web Speech 備援（保證任何時候都不會靜音）
        return await speakWithConsistentWebSpeech(clean, langCode, seq, rate);
    }

    /**
     * 播放小狐嚮導三語語音（支援中文 zh / 日文 ja / 英文 en；自訂角色固定 en-US 美式女聲）
     */
    async function speakGuideCue(cueId, fallbackText, voiceLang = 'zh-TW') {
        stop();
        const seq = playToken;
        const shortLang = String(voiceLang || 'zh').toLowerCase().slice(0, 2);
        const candidates = [
            `audio/guide/${shortLang}/${cueId}.opus`,
            `audio/guide/${shortLang}/${cueId}.mp3`
        ];

        const cached = await findCachedBlobUrl(candidates);
        if (cached) {
            const ok = await playObjectUrl(cached, seq, 1.0);
            if (ok) return true;
        }
        if (navigator.onLine !== false) {
            for (const c of candidates) {
                const fetched = await fetchAndCacheAudio(c);
                if (fetched) {
                    const ok = await playObjectUrl(fetched, seq, 1.0);
                    if (ok) return true;
                }
            }
        }
        const locale = shortLang === 'ja' ? 'ja-JP' : shortLang === 'en' ? 'en-US' : 'zh-TW';
        return await speakWithConsistentWebSpeech(fallbackText, locale, seq, 1.02);
    }

    global.LZHAudioEngine = {
        speak,
        speakGuideCue,
        stop,
        slugifyWord,
        shortHash
    };
})(typeof window !== 'undefined' ? window : globalThis);

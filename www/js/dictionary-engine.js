/**
 * LZHCard v15 — 內建離線辭典 + 社群 10 人自動收錄引擎 (js/dictionary-engine.js)
 * 需求 #9：
 *  1. 預載國中 2000 + 學測 7000 + 多益 TOEIC + 托福雅思 + GRE + 日文 JLPT N5–N1 預寫釋義與例句
 *  2. 玩家自動填入單字時「優先查內建離線辭典」，命中即秒填，0 AI 額度、斷網也能用
 *  3. 若本機未收錄，再查伺服器共享社群辭典（仍為 0 AI 額度）
 *  4. 玩家自行填入（或由 AI 填入後保存）字庫沒有的單字時，背景回報伺服器；
 *     只要累積 ≥ 10 位不同玩家填入同單字，伺服器自動收錄進共享辭典造福所有人！
 */
(function (global) {
    'use strict';

    const PACK_FILES = [
        'data/dict-en-core.json',
        'data/dict-en-gsat-adv.json',
        'data/dict-en-exams.json',
        'data/dict-ja-jlpt.json'
    ];

    const enMap = new Map();
    const jaMap = new Map();
    let loaded = false;
    let loadPromise = null;

    function normKey(word) {
        return String(word || '').trim().toLowerCase().replace(/\s+/g, ' ');
    }

    function indexEntries(entries, lang) {
        if (!Array.isArray(entries)) return;
        const target = lang === 'ja' ? jaMap : enMap;
        for (const item of entries) {
            if (!item || !item.w) continue;
            const entry = {
                word: String(item.w).trim(),
                pos: String(item.p || '').trim(),
                phonetic: String(item.ph || '').trim(),
                meaning: String(item.m || '').trim(),
                sentence: String(item.s || '').trim(),
                translation: String(item.t || '').trim(),
                level: item.lv || '',
                tags: Array.isArray(item.tags) ? item.tags : [],
                lang: lang || 'en',
                source: 'builtin'
            };
            const key = normKey(entry.word);
            if (key && !target.has(key)) {
                target.set(key, entry);
            }
            // 日文同時以平假名讀音建立副索引
            if (lang === 'ja' && entry.phonetic) {
                const phKey = normKey(entry.phonetic);
                if (phKey && !target.has(phKey)) {
                    target.set(phKey, entry);
                }
            }
        }
    }

    async function loadAllPacks(force = false) {
        if (loaded && !force) return { en: enMap.size, ja: jaMap.size };
        if (loadPromise && !force) return loadPromise;

        loadPromise = (async () => {
            if (force) {
                enMap.clear();
                jaMap.clear();
            }
            await Promise.all(PACK_FILES.map(async (file) => {
                try {
                    const res = await fetch(file);
                    if (!res.ok) return;
                    const json = await res.json();
                    indexEntries(json.entries, json.lang || 'en');
                } catch (e) {
                    // 個別進階包若未下載或離線略過即可
                }
            }));
            loaded = true;
            return { en: enMap.size, ja: jaMap.size };
        })();

        return loadPromise;
    }

    function lookupSync(word, lang = 'auto') {
        const key = normKey(word);
        if (!key) return null;
        const isJa = lang === 'ja' || (lang === 'auto' && /[\u3040-\u30ff\u4e00-\u9faf]/.test(key));
        if (isJa && jaMap.has(key)) return jaMap.get(key);
        if (enMap.has(key)) return enMap.get(key);
        if (jaMap.has(key)) return jaMap.get(key);
        // 常見英文詞形還原（-s / -es / -ed / -ing）
        if (!isJa && key.length > 4) {
            const stems = [];
            if (key.endsWith('ies')) stems.push(key.slice(0, -3) + 'y');
            if (key.endsWith('es')) stems.push(key.slice(0, -2));
            if (key.endsWith('s')) stems.push(key.slice(0, -1));
            if (key.endsWith('ied')) stems.push(key.slice(0, -3) + 'y');
            if (key.endsWith('ed')) { stems.push(key.slice(0, -2)); stems.push(key.slice(0, -1)); }
            if (key.endsWith('ing')) { stems.push(key.slice(0, -3)); stems.push(key.slice(0, -3) + 'e'); }
            for (const st of stems) {
                if (enMap.has(st)) return { ...enMap.get(st), word: String(word).trim() };
            }
        }
        return null;
    }

    async function lookup(word, lang = 'auto') {
        await loadAllPacks(false);
        const localHit = lookupSync(word, lang);
        if (localHit) return localHit;

        // 二次查詢：伺服器共享社群辭典（含 >=10 人自動收錄的單字，同樣不扣 AI 額度！）
        try {
            const base = (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE)
                ? global.LZH_API_BASE.replace(/\/+$/, '')
                : 'https://lzhcard-server.tailee5605.ts.net';
            const res = await fetch(`${base}/v1/dictionary/lookup?word=${encodeURIComponent(String(word).trim())}&lang=${encodeURIComponent(lang === 'auto' ? 'en' : lang)}`);
            if (res.ok) {
                const json = await res.json();
                if (json && json.ok && json.entry) {
                    const e = { ...json.entry, source: 'community' };
                    const map = e.lang === 'ja' ? jaMap : enMap;
                    map.set(normKey(e.word), e);
                    return e;
                }
            }
        } catch (e) {}
        return null;
    }

    /**
     * 當玩家填入內建辭典沒有的單字時，靜默提交給社群辭典統計；
     * 伺服器達 10 名不同玩家填入即自動收錄進共享辭典！
     */
    async function submitCommunityEntry(card) {
        if (!card || !card.word || !card.meaning) return;
        await loadAllPacks(false);
        const word = String(card.word).trim();
        if (!word || word.length > 80) return;
        if (lookupSync(word)) return; // 已經在內建辭典就不重複提交

        const lang = /[\u3040-\u30ff]/.test(word) ? 'ja' : 'en';
        try {
            if (global.LzhApi && typeof global.LzhApi.request === 'function') {
                await global.LzhApi.request('/v1/dictionary/submit', {
                    method: 'POST',
                    body: {
                        word,
                        lang,
                        pos: String(card.pos || '').trim().slice(0, 40),
                        phonetic: String(card.phonetic || '').trim().slice(0, 80),
                        meaning: String(card.meaning || '').trim().slice(0, 300),
                        sentence: String(card.sentence || '').trim().slice(0, 500),
                        translation: String(card.translation || '').trim().slice(0, 500)
                    }
                });
            }
        } catch (e) {}
    }

    function getStats() {
        return {
            loaded,
            enCount: enMap.size,
            jaCount: jaMap.size,
            totalCount: enMap.size + jaMap.size
        };
    }

    function getEntriesByTag(tag) {
        const t = String(tag || '').toLowerCase();
        const out = [];
        const collect = (map) => {
            map.forEach((v) => {
                if (!t || (Array.isArray(v.tags) && v.tags.some((x) => String(x).toLowerCase() === t))) {
                    out.push(v);
                }
            });
        };
        collect(enMap);
        collect(jaMap);
        return out;
    }

    async function getEntriesByLevel(level, lang = 'en') {
        await loadAllPacks(false);
        const map = lang === 'ja' ? jaMap : enMap;
        const target = String(level).trim().toUpperCase();
        const seenWords = new Set();
        const out = [];
        map.forEach((v) => {
            const vLv = String(v.level || '').trim().toUpperCase();
            if (vLv === target || (lang === 'ja' && vLv === `N${target}`)) {
                const key = normKey(v.word);
                if (!seenWords.has(key)) {
                    seenWords.add(key);
                    out.push(v);
                }
            }
        });
        return out;
    }

    // 啟動即非同步預載內建辭典
    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => { loadAllPacks(false); });
        } else {
            loadAllPacks(false);
        }
    }

    global.LZHDictionary = {
        loadAllPacks,
        reload: () => loadAllPacks(true),
        lookup,
        lookupSync,
        submitCommunityEntry,
        getStats,
        getEntriesByTag,
        getEntriesByLevel
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v15.4.3 — 三層超大 0 AI 額度辭典與片語引擎 (js/dictionary-engine.js)
 *  1. 第一層（本機離線超大字庫，共 24,000+ 英文單字＋1,600+ 英文片語＋日文 JLPT）：
 *     - 精編核心／學測／多益托福 GRE／日文 JLPT（含高品質預寫例句）
 *     - 核心高頻＋完整台灣高中 7000 單（dict-en-freq-1.json，首輪載入）
 *     - 進階新聞／日常／學術高頻詞庫（dict-en-freq-2.json，背景／按需載入，不拖慢首頁）
 *     - 常用英文片語與動詞片語（dict-en-phrases.json，供查字與圖片辨識自動片語成塊共用）
 *  2. 第二層（伺服器社群 10 人自動收錄辭典 ＋ 免費開源辭典 API 補查＋本機快取，仍為 0 AI 額度）
 *  3. 完整英文詞形還原（含 150+ 不規則動詞／複數／比較級＋規則詞尾＋片語首字詞形比對）
 */
(function (global) {
    'use strict';

    const CORE_PACK_FILES = [
        'data/dict-en-core.json',
        'data/dict-en-gsat-adv.json',
        'data/dict-en-exams.json',
        'data/dict-en-phrases.json',
        'data/dict-en-freq-1.json',
        'data/dict-ja-jlpt.json'
    ];

    const EXTENDED_PACK_FILES = [
        'data/dict-en-freq-2.json'
    ];

    const FREE_CACHE_KEY = 'lzh_free_dict_cache_v2';
    const FREE_CACHE_MAX = 400;

    // 常見英文不規則動詞／複數／比較級還原表
    const IRREGULAR_LEMMAS = {
        am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
        has: 'have', had: 'have', having: 'have',
        does: 'do', did: 'do', done: 'do', doing: 'do',
        went: 'go', gone: 'go', goes: 'go', going: 'go',
        came: 'come', coming: 'come',
        saw: 'see', seen: 'see',
        took: 'take', taken: 'take', taking: 'take',
        gave: 'give', given: 'give', giving: 'give',
        got: 'get', gotten: 'get', getting: 'get',
        made: 'make', making: 'make',
        said: 'say', says: 'say',
        told: 'tell',
        knew: 'know', known: 'know',
        thought: 'think',
        found: 'find',
        felt: 'feel',
        left: 'leave', leaving: 'leave',
        kept: 'keep',
        held: 'hold',
        brought: 'bring',
        bought: 'buy',
        caught: 'catch',
        taught: 'teach',
        fought: 'fight',
        sought: 'seek',
        wrote: 'write', written: 'write', writing: 'write',
        spoke: 'speak', spoken: 'speak',
        broke: 'break', broken: 'break',
        chose: 'choose', chosen: 'choose',
        drove: 'drive', driven: 'drive',
        ate: 'eat', eaten: 'eat',
        fell: 'fall', fallen: 'fall',
        flew: 'fly', flown: 'fly',
        forgot: 'forget', forgotten: 'forget',
        forgave: 'forgive', forgiven: 'forgive',
        froze: 'freeze', frozen: 'freeze',
        grew: 'grow', grown: 'grow',
        hid: 'hide', hidden: 'hide',
        lay: 'lie', lain: 'lie', lying: 'lie',
        laid: 'lay',
        led: 'lead',
        lent: 'lend',
        lost: 'lose', losing: 'lose',
        meant: 'mean',
        met: 'meet',
        paid: 'pay',
        ran: 'run', running: 'run',
        began: 'begin', begun: 'begin', beginning: 'begin',
        drank: 'drink', drunk: 'drink',
        rang: 'ring', rung: 'ring',
        sang: 'sing', sung: 'sing',
        sank: 'sink', sunk: 'sink',
        swam: 'swim', swum: 'swim', swimming: 'swim',
        rode: 'ride', ridden: 'ride',
        rose: 'rise', risen: 'rise',
        sent: 'send',
        spent: 'spend',
        built: 'build',
        burnt: 'burn',
        dealt: 'deal',
        dreamt: 'dream',
        heard: 'hear',
        hung: 'hang',
        lit: 'light',
        sat: 'sit', sitting: 'sit',
        shot: 'shoot',
        shook: 'shake', shaken: 'shake',
        shown: 'show',
        slept: 'sleep',
        slid: 'slide',
        sold: 'sell',
        stood: 'stand',
        stole: 'steal', stolen: 'steal',
        stuck: 'stick',
        struck: 'strike',
        swore: 'swear', sworn: 'swear',
        swept: 'sweep',
        threw: 'throw', thrown: 'throw',
        tore: 'tear', torn: 'tear',
        understood: 'understand',
        woke: 'wake', woken: 'wake',
        wore: 'wear', worn: 'wear',
        won: 'win', winning: 'win',
        withdrew: 'withdraw', withdrawn: 'withdraw',
        arose: 'arise', arisen: 'arise',
        awoke: 'awake', awoken: 'awake',
        bore: 'bear', borne: 'bear',
        beat: 'beat', beaten: 'beat',
        became: 'become',
        bent: 'bend',
        bit: 'bite', bitten: 'bite',
        blew: 'blow', blown: 'blow',
        bred: 'breed',
        clung: 'cling',
        crept: 'creep',
        dug: 'dig',
        drew: 'draw', drawn: 'draw',
        fed: 'feed',
        fled: 'flee',
        forbade: 'forbid', forbidden: 'forbid',
        lit: 'light',
        overcame: 'overcome',
        overtook: 'overtake', overtaken: 'overtake',
        proven: 'prove',
        shone: 'shine',
        shrank: 'shrink', shrunk: 'shrink',
        sought: 'seek',
        spun: 'spin',
        stung: 'sting',
        swung: 'swing',
        undergone: 'undergo', underwent: 'undergo',
        undertook: 'undertake', undertaken: 'undertake',
        // 常見不規則複數與比較級
        children: 'child',
        people: 'person',
        men: 'man',
        women: 'woman',
        teeth: 'tooth',
        feet: 'foot',
        mice: 'mouse',
        geese: 'goose',
        oxen: 'ox',
        leaves: 'leaf',
        knives: 'knife',
        wives: 'wife',
        lives: 'life',
        wolves: 'wolf',
        thieves: 'thief',
        shelves: 'shelf',
        halves: 'half',
        loaves: 'loaf',
        scarves: 'scarf',
        calves: 'calf',
        analyses: 'analysis',
        crises: 'crisis',
        bases: 'basis',
        theses: 'thesis',
        hypotheses: 'hypothesis',
        criteria: 'criterion',
        phenomena: 'phenomenon',
        better: 'good',
        best: 'good',
        worse: 'bad',
        worst: 'bad',
        farther: 'far',
        farthest: 'far',
        further: 'far',
        furthest: 'far',
        elder: 'old',
        eldest: 'old'
    };

    const enMap = new Map();
    const jaMap = new Map();
    const phraseMap = new Map();
    const phraseFirstWords = new Set();
    let maxPhraseWords = 4;

    let coreLoaded = false;
    let extLoaded = false;
    let coreLoadPromise = null;
    let extLoadPromise = null;
    const freeCacheMem = new Map();
    let freeCacheHydrated = false;

    function normKey(word) {
        return String(word || '')
            .trim()
            .toLowerCase()
            .replace(/[’‘]/g, "'")
            .replace(/\s+/g, ' ');
    }

    function getUiLangCode() {
        try {
            const raw = String(
                localStorage.getItem('lzhcard_native_lang') ||
                localStorage.getItem('lzhcard_ui_lang') ||
                'zh-TW'
            ).toLowerCase();
            if (raw.startsWith('en')) return 'en';
            if (raw.startsWith('ja')) return 'ja';
        } catch (e) {}
        return 'zh-TW';
    }

    function hydrateFreeCache() {
        if (freeCacheHydrated) return;
        freeCacheHydrated = true;
        try {
            const raw = localStorage.getItem(FREE_CACHE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                Object.keys(parsed).forEach((k) => {
                    const v = parsed[k];
                    if (v && v.meaning) freeCacheMem.set(k, v);
                });
            }
        } catch (e) {}
    }

    function persistFreeCache(key, entry) {
        if (!key || !entry || !entry.meaning) return;
        hydrateFreeCache();
        freeCacheMem.set(key, entry);
        if (freeCacheMem.size > FREE_CACHE_MAX) {
            const firstKey = freeCacheMem.keys().next().value;
            if (firstKey) freeCacheMem.delete(firstKey);
        }
        try {
            const obj = {};
            freeCacheMem.forEach((v, k) => { obj[k] = v; });
            localStorage.setItem(FREE_CACHE_KEY, JSON.stringify(obj));
        } catch (e) {}
    }

    function indexEntries(entries, lang, isPhrasePack = false) {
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
            if (!key) continue;

            const existing = target.get(key);
            if (!existing) {
                target.set(key, entry);
            } else if (!existing.sentence && entry.sentence) {
                // 優先保留含完整雙語例句的高品質版本
                target.set(key, { ...existing, ...entry });
            } else if (!existing.phonetic && entry.phonetic) {
                existing.phonetic = entry.phonetic;
            }

            if (lang === 'en' && (isPhrasePack || key.includes(' '))) {
                const parts = key.split(' ').filter(Boolean);
                if (parts.length >= 2 && parts.length <= 5) {
                    if (!phraseMap.has(key) || (!phraseMap.get(key).sentence && entry.sentence)) {
                        phraseMap.set(key, entry);
                    }
                    phraseFirstWords.add(parts[0]);
                    if (parts.length > maxPhraseWords) maxPhraseWords = Math.min(5, parts.length);
                }
            }

            if (lang === 'ja' && entry.phonetic) {
                const phKey = normKey(entry.phonetic);
                if (phKey && !target.has(phKey)) {
                    target.set(phKey, entry);
                }
            }
        }
    }

    async function loadPackFile(file) {
        try {
            const res = await fetch(file);
            if (!res.ok) return;
            const json = await res.json();
            indexEntries(json.entries, json.lang || 'en', file.includes('phrases'));
        } catch (e) {}
    }

    async function loadCorePacks(force = false) {
        if (coreLoaded && !force) return { en: enMap.size, ja: jaMap.size, phrases: phraseMap.size };
        if (coreLoadPromise && !force) return coreLoadPromise;

        coreLoadPromise = (async () => {
            hydrateFreeCache();
            if (force) {
                enMap.clear();
                jaMap.clear();
                phraseMap.clear();
                phraseFirstWords.clear();
                extLoaded = false;
                extLoadPromise = null;
            }
            await Promise.all(CORE_PACK_FILES.map(loadPackFile));
            coreLoaded = true;
            return { en: enMap.size, ja: jaMap.size, phrases: phraseMap.size };
        })();

        return coreLoadPromise;
    }

    async function loadExtendedPacks(force = false) {
        if (extLoaded && !force) return { en: enMap.size, ja: jaMap.size, phrases: phraseMap.size };
        if (extLoadPromise && !force) return extLoadPromise;

        extLoadPromise = (async () => {
            await loadCorePacks(false);
            await Promise.all(EXTENDED_PACK_FILES.map(loadPackFile));
            extLoaded = true;
            return { en: enMap.size, ja: jaMap.size, phrases: phraseMap.size };
        })();

        return extLoadPromise;
    }

    async function loadAllPacks(force = false) {
        await loadCorePacks(force);
        // 進階 13,000 字詞庫在背景非同步載入，或於首次未命中時即時載入
        if (force) {
            await loadExtendedPacks(true);
        }
        return { en: enMap.size, ja: jaMap.size, phrases: phraseMap.size };
    }

    /**
     * 產生英文單字所有合理詞形原形候選（含不規則動詞、雙寫輔音、-ies/-ied/-ing/-ed/-er/-est/-ly）
     */
    function getLemmaCandidates(rawWord) {
        const key = normKey(rawWord);
        if (!key) return [];
        const out = [key];
        const add = (w) => {
            if (w && w.length >= 2 && !out.includes(w)) out.push(w);
        };

        if (IRREGULAR_LEMMAS[key]) add(IRREGULAR_LEMMAS[key]);

        if (key.length > 3) {
            if (key.endsWith('ies') && key.length > 4) add(key.slice(0, -3) + 'y');
            if (key.endsWith('ves') && key.length > 4) {
                add(key.slice(0, -3) + 'f');
                add(key.slice(0, -3) + 'fe');
            }
            if (key.endsWith('es') && key.length > 4) add(key.slice(0, -2));
            if (key.endsWith('s') && !key.endsWith('ss') && !key.endsWith('us') && !key.endsWith('is')) {
                add(key.slice(0, -1));
            }
            if (key.endsWith('ied') && key.length > 4) add(key.slice(0, -3) + 'y');
            if (key.endsWith('ed') && key.length > 4) {
                const base = key.slice(0, -2);
                add(base);
                add(key.slice(0, -1)); // loved -> love
                if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
                    add(base.slice(0, -1)); // stopped -> stop
                }
            }
            if (key.endsWith('ing') && key.length > 5) {
                const base = key.slice(0, -3);
                add(base);
                add(base + 'e'); // making -> make
                if (base.endsWith('y')) add(base.slice(0, -1) + 'ie'); // dying -> die
                if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
                    add(base.slice(0, -1)); // running -> run
                }
            }
            if (key.endsWith('ier') && key.length > 4) add(key.slice(0, -3) + 'y');
            if (key.endsWith('iest') && key.length > 5) add(key.slice(0, -4) + 'y');
            if (key.endsWith('er') && key.length > 4) {
                const base = key.slice(0, -2);
                add(base);
                add(key.slice(0, -1));
                if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
                    add(base.slice(0, -1));
                }
            }
            if (key.endsWith('est') && key.length > 5) {
                const base = key.slice(0, -3);
                add(base);
                add(base + 'e');
                if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
                    add(base.slice(0, -1));
                }
            }
            if (key.endsWith('ily') && key.length > 5) add(key.slice(0, -3) + 'y');
            if (key.endsWith('ly') && key.length > 5) {
                add(key.slice(0, -2));
                add(key.slice(0, -2) + 'le');
            }
        }
        return out;
    }

    function lookupSync(word, lang = 'auto') {
        hydrateFreeCache();
        const key = normKey(word);
        if (!key) return null;

        const isJa = lang === 'ja' || (lang === 'auto' && /[\u3040-\u30ff\u4e00-\u9faf]/.test(key));
        if (isJa && jaMap.has(key)) return jaMap.get(key);
        if (phraseMap.has(key)) return phraseMap.get(key);
        if (enMap.has(key)) return enMap.get(key);
        if (jaMap.has(key)) return jaMap.get(key);
        if (freeCacheMem.has(key)) return freeCacheMem.get(key);

        // 片語首字詞形還原（例：looking forward to → look forward to；took care of → take care of）
        if (!isJa && key.includes(' ')) {
            const parts = key.split(' ');
            const firstCands = getLemmaCandidates(parts[0]);
            for (const fc of firstCands) {
                if (fc === parts[0]) continue;
                const rebuilt = [fc, ...parts.slice(1)].join(' ');
                if (phraseMap.has(rebuilt)) {
                    return { ...phraseMap.get(rebuilt), matchedForm: String(word).trim() };
                }
                if (enMap.has(rebuilt)) {
                    return { ...enMap.get(rebuilt), matchedForm: String(word).trim() };
                }
            }
            return null;
        }

        // 單字詞形還原
        if (!isJa) {
            const stems = getLemmaCandidates(key);
            for (let i = 1; i < stems.length; i++) {
                const st = stems[i];
                if (enMap.has(st)) {
                    return { ...enMap.get(st), matchedForm: String(word).trim() };
                }
            }
        }
        return null;
    }

    /**
     * 供 Photo OCR 與文章剖析使用：檢查相鄰英文單字陣列（從 startIndex 開始）是否組成已知片語
     * 採最長優先比對（最多 5 個字），並支援片語第一個動詞的時態／單複數詞形變化！
     */
    function matchPhraseAt(rawWordsArray, startIndex) {
        if (!Array.isArray(rawWordsArray) || startIndex < 0 || startIndex >= rawWordsArray.length) return null;
        if (phraseMap.size === 0) return null;

        const firstClean = normKey(rawWordsArray[startIndex]).replace(/^[^a-z]+|[^a-z']+$/g, '');
        if (!firstClean) return null;
        const firstCands = getLemmaCandidates(firstClean);
        const possibleStart = firstCands.some((c) => phraseFirstWords.has(c));
        if (!possibleStart) return null;

        const maxLen = Math.min(maxPhraseWords, rawWordsArray.length - startIndex);
        for (let len = maxLen; len >= 2; len--) {
            const slice = [];
            let valid = true;
            for (let k = 0; k < len; k++) {
                const cleaned = normKey(rawWordsArray[startIndex + k]).replace(/^[^a-z]+|[^a-z']+$/g, '');
                if (!cleaned) { valid = false; break; }
                slice.push(cleaned);
            }
            if (!valid) continue;

            const exactKey = slice.join(' ');
            if (phraseMap.has(exactKey)) {
                return { length: len, entry: phraseMap.get(exactKey), matchedText: rawWordsArray.slice(startIndex, startIndex + len).join(' ') };
            }

            // 嘗試首字還原（如 looking forward to / took care of / gave up / depends on）
            for (let c = 1; c < firstCands.length; c++) {
                const altKey = [firstCands[c], ...slice.slice(1)].join(' ');
                if (phraseMap.has(altKey)) {
                    return { length: len, entry: phraseMap.get(altKey), matchedText: rawWordsArray.slice(startIndex, startIndex + len).join(' ') };
                }
            }
        }
        return null;
    }

    /**
     * 第二層免費開源線上辭典補查（Free Dictionary API ＋ 公開翻譯端點，仍為 0 AI 額度並永久寫入本機快取）
     */
    async function lookupFreeOnlineDictionary(rawWord, lang = 'en') {
        const clean = normKey(rawWord);
        if (!clean || lang === 'ja') return null;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

        const uiLang = getUiLangCode();
        const gtxTarget = uiLang === 'ja' ? 'ja' : (uiLang === 'en' ? 'en' : 'zh-TW');
        const isPhrase = clean.includes(' ');

        const dictReq = !isPhrase
            ? fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`)
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null);

        // 優先使用完整支援 CORS (ACAO: *) 之 MyMemory 免費翻譯 API，避免瀏覽器遭遇第三方 CORS 警告
        const mmReq = uiLang !== 'en'
            ? fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=en|${encodeURIComponent(gtxTarget)}`)
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null);

        const [dictJson, mmJson] = await Promise.all([dictReq, mmReq]);

        let wordOut = String(rawWord || '').trim();
        let phonetic = '';
        let pos = isPhrase ? 'phr.' : '';
        let sentence = '';
        let enDef = '';

        if (Array.isArray(dictJson) && dictJson[0]) {
            const first = dictJson[0];
            if (first.word) wordOut = String(first.word).trim();
            if (first.phonetic) {
                phonetic = String(first.phonetic).trim();
            } else if (Array.isArray(first.phonetics)) {
                const phObj = first.phonetics.find((p) => p && p.text);
                if (phObj) phonetic = String(phObj.text).trim();
            }
            if (Array.isArray(first.meanings)) {
                const posMap = { noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.', preposition: 'prep.', conjunction: 'conj.', pronoun: 'pron.', interjection: 'int.' };
                const posList = [];
                for (const m of first.meanings) {
                    if (m && m.partOfSpeech) {
                        const shortPos = posMap[String(m.partOfSpeech).toLowerCase()] || m.partOfSpeech;
                        if (!posList.includes(shortPos)) posList.push(shortPos);
                    }
                    if (m && Array.isArray(m.definitions)) {
                        for (const d of m.definitions) {
                            if (!enDef && d && d.definition) enDef = String(d.definition).trim();
                            if (!sentence && d && d.example) sentence = String(d.example).trim();
                        }
                    }
                }
                if (posList.length > 0) pos = posList.slice(0, 3).join('/');
            }
        }

        let meaning = '';
        if (uiLang === 'en' && enDef) {
            meaning = enDef.slice(0, 120);
        } else if (mmJson && mmJson.responseData && mmJson.responseData.translatedText) {
            const txt = String(mmJson.responseData.translatedText).trim();
            if (txt && txt.toLowerCase() !== clean) meaning = txt;
        }

        if (!meaning && enDef) meaning = enDef.slice(0, 120);
        if (!meaning) return null;

        // 若取得英文例句，透過 CORS 安全的 MyMemory 免費翻譯例句
        let translation = '';
        if (sentence && uiLang !== 'en') {
            try {
                const sRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(sentence)}&langpair=en|${encodeURIComponent(gtxTarget)}`);
                if (sRes.ok) {
                    const sJson = await sRes.json();
                    const sTxt = sJson && sJson.responseData && sJson.responseData.translatedText
                        ? String(sJson.responseData.translatedText).trim()
                        : '';
                    if (sTxt && sTxt.toLowerCase() !== sentence.toLowerCase()) translation = sTxt;
                }
            } catch (e) {}
        }

        const entry = {
            word: wordOut,
            pos,
            phonetic,
            meaning,
            sentence,
            translation,
            level: '',
            tags: isPhrase ? ['phrase', 'free_api'] : ['free_api'],
            lang: 'en',
            source: 'free_api'
        };

        persistFreeCache(clean, entry);
        enMap.set(clean, entry);
        if (isPhrase) phraseMap.set(clean, entry);
        return entry;
    }

    /**
     * 若本機擴充字庫命中但尚未預寫例句，按需透過免費開源 API 補齊例句（仍 0 AI 額度，不阻擋秒填）
     */
    async function enrichExampleFree(entry) {
        if (!entry || entry.sentence || entry.lang === 'ja') return entry;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return entry;
        const clean = normKey(entry.word);
        if (!clean || clean.includes(' ')) return entry;

        try {
            const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`);
            if (!res.ok) return entry;
            const json = await res.json();
            if (!Array.isArray(json) || !json[0] || !Array.isArray(json[0].meanings)) return entry;

            let sentence = '';
            for (const m of json[0].meanings) {
                if (!m || !Array.isArray(m.definitions)) continue;
                const d = m.definitions.find((x) => x && x.example && String(x.example).trim().length >= 12);
                if (d) { sentence = String(d.example).trim(); break; }
            }
            if (!sentence) return entry;

            let translation = '';
            const uiLang = getUiLangCode();
            if (uiLang !== 'en') {
                const gtxTarget = uiLang === 'ja' ? 'ja' : 'zh-TW';
                const tRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(sentence)}&langpair=en|${encodeURIComponent(gtxTarget)}`).catch(() => null);
                if (tRes && tRes.ok) {
                    const tJson = await tRes.json();
                    const tTxt = tJson && tJson.responseData && tJson.responseData.translatedText
                        ? String(tJson.responseData.translatedText).trim()
                        : '';
                    if (tTxt && tTxt.toLowerCase() !== sentence.toLowerCase()) {
                        translation = tTxt;
                    }
                }
            }

            const enriched = { ...entry, sentence, translation };
            enMap.set(clean, enriched);
            persistFreeCache(clean, enriched);
            return enriched;
        } catch (e) {
            return entry;
        }
    }

    async function lookup(word, lang = 'auto', options = {}) {
        await loadCorePacks(false);

        // 1A. 本機核心＋學測 7000＋1,600 片語＋高頻第 1 冊
        let localHit = lookupSync(word, lang);

        // 1B. 若未命中，載入第 2 冊進階 13,000 字庫再查一次（總計 24,000+ 離線單字）
        if (!localHit && !extLoaded) {
            await loadExtendedPacks(false);
            localHit = lookupSync(word, lang);
        }

        if (localHit) {
            if (options && options.wantExample && !localHit.sentence && localHit.lang !== 'ja') {
                return await enrichExampleFree(localHit);
            }
            return localHit;
        }

        // 2. 伺服器共享社群辭典（僅在第一方後端已就緒時查詢，避免未部署端點產生 404/CORS 噪音）
        if (global.LzhApi && typeof global.LzhApi.isAuthenticated === 'function' && global.LzhApi.isAuthenticated()) {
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
        }

        // 3. 免費線上開源辭典 API 補查＋本機快取（仍為 0 AI 額度！）
        if (!(options && options.offlineOnly)) {
            const isJa = lang === 'ja' || (lang === 'auto' && /[\u3040-\u30ff\u4e00-\u9faf]/.test(String(word || '')));
            if (!isJa) {
                const onlineHit = await lookupFreeOnlineDictionary(word, 'en');
                if (onlineHit) return onlineHit;
            }
        }

        return null;
    }

    async function submitCommunityEntry(card) {
        if (!card || !card.word || !card.meaning) return;
        await loadCorePacks(false);
        const word = String(card.word).trim();
        if (!word || word.length > 80) return;
        const existing = lookupSync(word);
        if (existing && existing.source === 'builtin' && existing.sentence) return;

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
            loaded: coreLoaded,
            extLoaded,
            enCount: enMap.size,
            phraseCount: phraseMap.size,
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
        await loadCorePacks(false);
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

    // 啟動先載入核心＋高頻第 1 冊＋片語庫；待瀏覽器閒置後再背景預載第 2 冊（不拖慢首頁）
    if (typeof document !== 'undefined') {
        const boot = () => {
            loadCorePacks(false).then(() => {
                const scheduleIdle = global.requestIdleCallback || ((fn) => setTimeout(fn, 2600));
                scheduleIdle(() => { loadExtendedPacks(false); });
            });
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', boot);
        } else {
            boot();
        }
    }

    global.LZHDictionary = {
        loadAllPacks,
        loadCorePacks,
        loadExtendedPacks,
        reload: () => loadAllPacks(true),
        lookup,
        lookupSync,
        matchPhraseAt,
        getLemmaCandidates,
        submitCommunityEntry,
        getStats,
        getEntriesByTag,
        getEntriesByLevel
    };
})(typeof window !== 'undefined' ? window : globalThis);

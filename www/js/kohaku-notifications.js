/**
 * LZHCard v15.9.1 — 悸火每日 AI 通知排程引擎 (js/kohaku-notifications.js)
 *
 * 功能：
 * 1. 優先向後端拉取未來 14 天每日不重複的悸火通知（整合：管理員時事優先插播 + 當月 AI 台灣/日本節日 100 句 + 永久 100 句精選）。
 * 2. 離線或後端不可達時，自動讀取本地 data/kohaku-permanent-100.json 並搭配台灣與日本全年節日表，保證每日皆有不同句子、零 Emoji、三語原生支援。
 * 3. 供 Web/PWA、Android LocalNotifications、iOS UNUserNotificationCenter、Windows Electron 桌寵四大平台共同呼叫。
 */
(function (global) {
    'use strict';

    const CACHE_KEY = 'lzh_kohaku_daily_schedule_cache_v1';
    const SEEN_PRIORITY_KEY = 'lzh_seen_priority_notif_id_v1';
    const CACHE_TTL_MS = 15 * 60 * 1000; // 15 分鐘自動重刷，確保管理員優先插播能迅速生效
    let perm100Cache = null;

    const LOCAL_HOLIDAYS = [
        { month: 1, day: 1, tag: 'twjp:new_year', zh: '元旦與初詣正月', en: 'New Year’s Day', ja: '元旦・初詣' },
        { month: 2, day: 3, tag: 'jp:setsubun', zh: '日本節分撒豆', en: 'Setsubun', ja: '節分' },
        { month: 2, day: 14, tag: 'twjp:valentine', zh: '情人節', en: 'Valentine’s Day', ja: 'バレンタインデー' },
        { month: 2, day: 28, tag: 'tw:228_peace', zh: '二二八連假', en: 'Peace Memorial Holiday', ja: '連休' },
        { month: 3, day: 3, tag: 'jp:hinamatsuri', zh: '日本女兒節', en: 'Hinamatsuri', ja: 'ひな祭り' },
        { month: 3, day: 14, tag: 'twjp:white_day', zh: '白色情人節', en: 'White Day', ja: 'ホワイトデー' },
        { month: 3, day: 20, tag: 'jp:vernal_sakura', zh: '春分賞櫻季', en: 'Sakura Season', ja: '春分の日・桜開花' },
        { month: 4, day: 4, tag: 'tw:childrens_qingming', zh: '兒童節與清明連假', en: 'Children’s & Qingming Holiday', ja: 'こどもの日・清明節' },
        { month: 5, day: 1, tag: 'tw:labor_day', zh: '勞動節', en: 'Labor Day', ja: 'メーデー' },
        { month: 5, day: 5, tag: 'jp:golden_week_kodomo', zh: '日本黃金週兒童節', en: 'Japan Children’s Day', ja: 'こどもの日' },
        { month: 7, day: 7, tag: 'jp:tanabata', zh: '日本七夕許願日', en: 'Tanabata Star Festival', ja: '七夕' },
        { month: 8, day: 8, tag: 'tw:fathers_day', zh: '台灣父親節', en: 'Taiwan Father’s Day', ja: '台湾父の日' },
        { month: 8, day: 15, tag: 'jp:obon_hanabi', zh: '盂蘭盆節與夏夜花火', en: 'Obon & Summer Fireworks', ja: 'お盆・夏花火' },
        { month: 9, day: 28, tag: 'tw:teachers_day', zh: '教師節', en: 'Teachers’ Day', ja: '教師の日' },
        { month: 10, day: 10, tag: 'tw:double_ten', zh: '台灣雙十國慶日', en: 'Double Ten National Day', ja: '台湾双十節' },
        { month: 10, day: 31, tag: 'twjp:halloween', zh: '萬聖節', en: 'Halloween', ja: 'ハロウィン' },
        { month: 11, day: 3, tag: 'jp:culture_day', zh: '日本文化之日', en: 'Japan Culture Day', ja: '文化の日' },
        { month: 11, day: 15, tag: 'jp:shichigosan', zh: '日本七五三與楓紅', en: 'Shichi-Go-San', ja: '七五三' },
        { month: 12, day: 21, tag: 'twjp:winter_solstice', zh: '冬至湯圓與柚子湯', en: 'Winter Solstice', ja: '冬至' },
        { month: 12, day: 25, tag: 'twjp:christmas', zh: '聖誕節', en: 'Christmas', ja: 'クリスマス' },
        { month: 12, day: 31, tag: 'twjp:new_years_eve', zh: '跨年煙火與大晦日', en: 'New Year’s Eve', ja: '大晦日' }
    ];

    function getUiLang() {
        try {
            const raw = (typeof global.getCurrentLanguage === 'function' ? global.getCurrentLanguage() : '')
                || localStorage.getItem('lzhcard_native_lang')
                || localStorage.getItem('user_native_lang')
                || localStorage.getItem('lzhcard_ui_lang')
                || 'zh-TW';
            const low = String(raw || '').toLowerCase();
            if (low.startsWith('ja')) return 'ja';
            if (low.startsWith('en')) return 'en';
        } catch (_) {}
        return 'zh-TW';
    }

    function getApiBase() {
        if (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE) {
            return global.LZH_API_BASE.replace(/\/+$/, '');
        }
        if (typeof global.SHARED_BACKEND_URL === 'string' && global.SHARED_BACKEND_URL) {
            return global.SHARED_BACKEND_URL.replace(/\/+$/, '');
        }
        return 'https://lzhcard-server.tailee5605.ts.net';
    }

    function formatIsoDateLocal(dt) {
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const d = String(dt.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function deterministicHash(str) {
        let h = 2166136261;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    async function loadPermanent100Local() {
        if (Array.isArray(perm100Cache) && perm100Cache.length > 0) return perm100Cache;
        try {
            const res = await fetch('data/kohaku-permanent-100.json', { cache: 'default' });
            if (res.ok) {
                const json = await res.json();
                if (Array.isArray(json) && json.length > 0) {
                    perm100Cache = json;
                    return perm100Cache;
                }
            }
        } catch (_) {}
        return [
            {
                permanentKey: 'perm_fallback_01',
                titleZh: '狐安在等你回家背單字',
                bodyZh: '今天的單字卡還溫溫的，回來跟我一起刷 5 分鐘好不好？',
                titleEn: 'Hu-an Is Waiting for You',
                bodyEn: 'Your flashcards are still warm—come study with me for 5 minutes!',
                titleJa: 'こあんが復習を待ってるよ',
                bodyJa: '今日の単語カードがまだ温かいうちに、5分だけ一緒にやろう？'
            }
        ];
    }

    function readCache() {
        try {
            const raw = localStorage.getItem(CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
            const today = formatIsoDateLocal(new Date());
            const age = Date.now() - (Number(parsed.fetchedAt) || 0);
            if (age > CACHE_TTL_MS || parsed.today !== today) return null;
            return parsed.items;
        } catch (_) {
            return null;
        }
    }

    function writeCache(items) {
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify({
                fetchedAt: Date.now(),
                today: formatIsoDateLocal(new Date()),
                items
            }));
        } catch (_) {}
    }

    function applyNotificationPhrase(entry, options = {}) {
        if (!entry) return;
        const lang = options.lang || getUiLang();
        const loc = entry.title !== undefined && entry.body !== undefined ? entry : localizeEntry(entry, lang);
        const text = loc.body
            ? (loc.title && !loc.body.includes(loc.title) ? `${loc.title}：${loc.body}` : loc.body)
            : (loc.title || '');
        if (!text) return;
        const source = loc.isPriority ? 'priority_broadcast' : 'notification';
        if (global.LZHCompanion && typeof global.LZHCompanion.setPinnedLine === 'function') {
            global.LZHCompanion.setPinnedLine(text, source, { global: true, notifId: loc.id || '' });
        }
        if (loc.isPriority && loc.id) {
            try { localStorage.setItem(SEEN_PRIORITY_KEY, String(loc.id)); } catch (_) {}
        }
    }

    async function syncFromServer(force = false, days = 14) {
        if (!force) {
            const cached = readCache();
            if (cached && cached.length >= days) return cached;
        }
        try {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
            const resp = await fetch(`${getApiBase()}/v1/v15/notifications/schedule?days=${encodeURIComponent(days)}&_t=${Date.now()}`, {
                method: 'GET',
                cache: 'no-store',
                signal: controller ? controller.signal : undefined
            });
            if (timer) clearTimeout(timer);
            if (resp.ok) {
                const data = await resp.json();
                if (data && data.ok && Array.isArray(data.items) && data.items.length > 0) {
                    writeCache(data.items);
                    const latestPrio = data.latestPriority || (data.items[0] && data.items[0].poolType === 'current_event' && data.items[0].isPriority ? data.items[0] : null);
                    if (latestPrio && latestPrio.id) {
                        const prevSeen = (() => { try { return localStorage.getItem(SEEN_PRIORITY_KEY) || ''; } catch (_) { return ''; } })();
                        if (force || prevSeen !== String(latestPrio.id)) {
                            applyNotificationPhrase(latestPrio);
                        }
                    }
                    return data.items;
                }
            }
        } catch (_) {}
        return readCache();
    }

    function localizeEntry(item, lang) {
        const l = lang || getUiLang();
        const title = l === 'ja'
            ? (item.titleJa || item.title_ja || item.titleZh || item.title_zh || '')
            : (l === 'en'
                ? (item.titleEn || item.title_en || item.titleZh || item.title_zh || '')
                : (item.titleZh || item.title_zh || ''));
        const body = l === 'ja'
            ? (item.bodyJa || item.body_ja || item.bodyZh || item.body_zh || '')
            : (l === 'en'
                ? (item.bodyEn || item.body_en || item.bodyZh || item.body_zh || '')
                : (item.bodyZh || item.body_zh || ''));
        return {
            date: item.date || formatIsoDateLocal(new Date()),
            id: item.id || item.permanentKey || '',
            poolType: item.poolType || item.pool_type || 'permanent',
            holidayTag: item.holidayTag || item.holiday_tag || '',
            isPriority: Boolean(item.isPriority || item.is_priority),
            title,
            body
        };
    }

    /**
     * 取得未來 N 天「每日完全不重複」的悸火通知陣列（自動優先使用雲端 AI＋時事優先插播，離線自動無縫回退永久 100 句＋台日節日）
     */
    async function getDailySchedule(days = 14, options = {}) {
        const safeDays = Math.max(1, Math.min(30, Number(days) || 14));
        const lang = options.lang || getUiLang();
        const serverItems = await syncFromServer(Boolean(options.force), safeDays);
        if (Array.isArray(serverItems) && serverItems.length > 0) {
            return serverItems.slice(0, safeDays).map((it) => localizeEntry(it, lang));
        }

        // 離線回退：永久 100 句精選 ＋ 台日節日即時融入
        const permList = await loadPermanent100Local();
        const usedKeys = new Set();
        const out = [];
        const now = Date.now();
        for (let offset = 0; offset < safeDays; offset++) {
            const dt = new Date(now + offset * 86_400_000);
            const iso = formatIsoDateLocal(dt);
            const m = dt.getMonth() + 1;
            const d = dt.getDate();
            const hol = LOCAL_HOLIDAYS.find((h) => h.month === m && h.day === d);
            if (hol) {
                out.push(localizeEntry({
                    date: iso,
                    id: `local_hol_${iso}`,
                    poolType: 'monthly_ai',
                    holidayTag: hol.tag,
                    isPriority: true,
                    titleZh: `${hol.zh}・狐安陪你背單字`,
                    bodyZh: `迎接${hol.zh}！跟狐安一起花 3 分鐘複習單字，守住每天的小小進步吧！`,
                    titleEn: `${hol.en} · Hu-an Study Cheer`,
                    bodyEn: `Happy ${hol.en}! Take 3 quick minutes with Hu-an to keep your streak glowing!`,
                    titleJa: `${hol.ja}・こあんの応援便り`,
                    bodyJa: `${hol.ja}だね！こあんと3分だけ単語を復習して、今日の記録を守ろう！`
                }, lang));
                continue;
            }
            let idx = deterministicHash(`${iso}:kohaku_local`) % permList.length;
            for (let step = 0; step < permList.length; step++) {
                const cand = permList[(idx + step) % permList.length];
                if (!usedKeys.has(cand.permanentKey)) {
                    usedKeys.add(cand.permanentKey);
                    out.push(localizeEntry({ ...cand, date: iso, poolType: 'permanent' }, lang));
                    break;
                }
            }
        }
        return out;
    }

    async function getTodayPhrase(options = {}) {
        const list = await getDailySchedule(1, options);
        return list[0] || null;
    }

    function invalidateCache() {
        try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
        try { localStorage.removeItem(SEEN_PRIORITY_KEY); } catch (_) {}
    }

    // 進入前景或冷啟動時主動檢查最新優先插播並立即套用持久顯示
    if (typeof global.addEventListener === 'function') {
        setTimeout(() => { void syncFromServer(true, 14); }, 1800);
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden) void syncFromServer(false, 14);
            });
        }
    }

    global.LZHKohakuNotifications = {
        getDailySchedule,
        getTodayPhrase,
        syncFromServer,
        applyNotificationPhrase,
        invalidateCache,
        loadPermanent100Local,
        getLocalHolidays: () => LOCAL_HOLIDAYS.slice()
    };
})(typeof window !== 'undefined' ? window : globalThis);

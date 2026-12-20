/**
 * LZHCard v18.0.0 — 3D 大世界核心玩法系統引擎 (js/world3d/world-systems.js)
 * 統籌：
 *  1. 固定 9 碼純數字 UID、玩家自訂名稱／名片橫幅／展示角色／自訂角色頭像（與主程式 profile.js 雙向同步）
 *  2. 原創深曜黑互動全螢幕世界地圖（5 大傳送錨點＋即時雷達小地圖）
 *  3. 大世界收信系統（Firestore world3d_mail ＋ 本機快取雙軌，支援附件領取與管理員發信）
 *  4. 每日單字刷卡／隨堂答題領取大世界道具
 *  5. 原神風問答烹飪食物系統（答對 3/3 產出高品質「美味」料理，實際生效 HP 回復與戰鬥／體力 Buff）
 *  6. 世界等級突破考試（考官：狐安，完整 10 題突破試煉並埋設狐安與神明權能伏筆）
 *  7. 世界觀寓言書籍圖鑑（讀取 data/world3d/books.json，書架＋章節閱讀器）
 *
 * 視覺規範：深曜黑玻璃 (#0B0E17 / #141926) ＋ 蘋果系統冷藍 (#0A84FF) ＋ 銀白極細邊框，零 Emoji，三語完整支援。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});
    const MAIL_LOCAL_KEY = 'lzh_world3d_mail_v18';
    const PROFILE_CUSTOM_KEY = 'lzh_world3d_profile_v18';
    const ORIGINAL_AVATAR_KEY = 'lzh_original_account_avatar_v18';

    function isCharacterPresetAvatar(url) {
        const s = String(url || '').trim();
        return /^images\/(world3d|companions)\//i.test(s);
    }

    function getAuthOriginalPhotoUrl() {
        try {
            const authUser = (typeof global.firebase !== 'undefined' && global.firebase.auth && global.firebase.auth().currentUser)
                || global.currentAuthUser
                || null;
            const p = authUser && authUser.photoURL ? String(authUser.photoURL).trim() : '';
            if (p && !isCharacterPresetAvatar(p)) return p;
        } catch (_) {}
        return '';
    }

    function backupOriginalAccountAvatarIfNeeded() {
        try {
            const existing = localStorage.getItem(ORIGINAL_AVATAR_KEY);
            if (existing && !isCharacterPresetAvatar(existing)) return existing;
        } catch (_) {}
        const u = global.userData || {};
        const cand = getAuthOriginalPhotoUrl()
            || (u.originalPhotoURL && !isCharacterPresetAvatar(u.originalPhotoURL) ? String(u.originalPhotoURL).trim() : '')
            || (u.photoURL && !isCharacterPresetAvatar(u.photoURL) ? String(u.photoURL).trim() : '')
            || (u.avatar && !isCharacterPresetAvatar(u.avatar) ? String(u.avatar).trim() : '');
        if (cand) {
            if (global.userData) global.userData.originalPhotoURL = cand;
            try { localStorage.setItem(ORIGINAL_AVATAR_KEY, cand); } catch (_) {}
        }
        return cand;
    }

    function resolveOriginalAccountAvatar() {
        const u = global.userData || {};
        let stored = '';
        try { stored = localStorage.getItem(ORIGINAL_AVATAR_KEY) || ''; } catch (_) {}
        const cand = getAuthOriginalPhotoUrl()
            || (u.originalPhotoURL && !isCharacterPresetAvatar(u.originalPhotoURL) ? String(u.originalPhotoURL).trim() : '')
            || (stored && !isCharacterPresetAvatar(stored) ? stored.trim() : '')
            || (u.photoURL && !isCharacterPresetAvatar(u.photoURL) ? String(u.photoURL).trim() : '')
            || (u.avatar && !isCharacterPresetAvatar(u.avatar) ? String(u.avatar).trim() : '');
        if (cand) return cand;
        const seed = encodeURIComponent(String(u.uid || u.email || 'user'));
        return `https://api.dicebear.com/7.x/bottts/svg?seed=${seed}`;
    }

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

    function tr(zh, en, ja) {
        const l = getUiLang();
        if (l === 'en') return en;
        if (l === 'ja') return ja;
        return zh;
    }

    function esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    const SYS_SVG = {
        close: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        map: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>',
        pin: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
        mail: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>',
        flame: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c2.8 4 6 7 6 11a6 6 0 1 1-12 0c0-3 2-5.5 3.5-7.5.5 2 1.8 2.5 2.5-3.5z"/></svg>',
        book: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
        gift: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>',
        crown: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m2 18 2-10 5 4 3-7 3 7 5-4 2 10H2z"/></svg>',
        check: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        edit: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>'
    };

    // =========================================================================
    // 1. 固定 9 碼純數字 UID ＋ 玩家名片／自訂角色頭像／展示角色（雙向同步主程式）
    // =========================================================================

    const CHARACTER_AVATAR_PRESETS = [
        { id: 'lanyan', name: { 'zh-TW': '藍硯', en: 'Lan Yan', ja: '藍硯' }, url: 'images/world3d/lanyan_avatar.jpg' },
        { id: 'baiying', name: { 'zh-TW': '白影', en: 'Bai Ying', ja: '白影' }, url: 'images/world3d/baiying_avatar.jpg' },
        { id: 'kika', name: { 'zh-TW': '紅蓮 悸火', en: 'Guren Kika', ja: '紅蓮 悸火' }, url: 'images/companions/kohaku_happy.png' },
        { id: 'huan', name: { 'zh-TW': '嚮導・狐安', en: 'Hu-an', ja: 'こあん' }, url: 'images/companions/fox_pet_happy.png' }
    ];

    function computeNumericUid(rawSeed) {
        const src = String(rawSeed || (global.userData && (global.userData.uid || global.userData.email)) || 'guest_traveler_001');
        let h = 2166136261;
        for (let i = 0; i < src.length; i++) {
            h ^= src.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        const num = 100000000 + (Math.abs(h >>> 0) % 899999999);
        return String(num);
    }

    function loadProfileCustomization() {
        try {
            const raw = localStorage.getItem(PROFILE_CUSTOM_KEY);
            if (raw) return JSON.parse(raw) || {};
        } catch (_) {}
        return {};
    }

    function saveProfileCustomization(patch = {}) {
        const cur = loadProfileCustomization();
        const next = { ...cur, ...patch };
        const hasAvatarPatch = Object.prototype.hasOwnProperty.call(patch, 'customAvatarUrl');
        let resolvedAvatarForSync = '';
        if (hasAvatarPatch) {
            const cleanAv = String(patch.customAvatarUrl || '').trim();
            if (cleanAv) {
                backupOriginalAccountAvatarIfNeeded();
                next.customAvatarUrl = cleanAv;
                resolvedAvatarForSync = cleanAv;
            } else {
                delete next.customAvatarUrl;
                resolvedAvatarForSync = resolveOriginalAccountAvatar();
            }
        }
        try { localStorage.setItem(PROFILE_CUSTOM_KEY, JSON.stringify(next)); } catch (_) {}

        // 與主程式 userData 與個人檔案設定雙向同步（還原時徹底清掉角色預設頭像並還原原始帳號頭像）
        if (global.userData) {
            if (typeof patch.nickname === 'string' && patch.nickname.trim()) {
                global.userData.nickname = patch.nickname.trim();
                global.userData.displayName = patch.nickname.trim();
            }
            if (hasAvatarPatch) {
                const cleanAv = String(patch.customAvatarUrl || '').trim();
                global.userData.customCharacterAvatar = cleanAv;
                global.userData.avatar = resolvedAvatarForSync;
                global.userData.photoURL = resolvedAvatarForSync;
            }
            if (typeof patch.bannerId === 'string' && patch.bannerId) {
                if (!global.userData.profileCosmetics) global.userData.profileCosmetics = {};
                global.userData.profileCosmetics.banner = patch.bannerId;
                global.userData.equippedBanner = patch.bannerId;
            }
        }
        try { if (typeof global.saveStorage === 'function') global.saveStorage(); } catch (_) {}
        try {
            const uid = String((global.userData && global.userData.uid) || '').trim();
            if (uid && typeof global.db !== 'undefined' && global.db && typeof global.db.collection === 'function') {
                const fsPatch = { numericUid: computeNumericUid(uid) };
                if (patch.nickname) fsPatch.nickname = patch.nickname.trim();
                if (hasAvatarPatch) {
                    const cleanAv = String(patch.customAvatarUrl || '').trim();
                    fsPatch.customCharacterAvatar = cleanAv;
                    fsPatch.avatar = resolvedAvatarForSync;
                    fsPatch.photoURL = resolvedAvatarForSync;
                }
                if (patch.bannerId) fsPatch['profileCosmetics.banner'] = patch.bannerId;
                if (Array.isArray(patch.showcaseCharIds)) fsPatch.world3dShowcaseChars = patch.showcaseCharIds;
                global.db.collection('users').doc(uid).set(fsPatch, { merge: true }).catch(() => {});
            }
        } catch (_) {}
        try {
            if (typeof global.dispatchEvent === 'function') {
                global.dispatchEvent(new CustomEvent('lzh:state-updated'));
            }
        } catch (_) {}
        return next;
    }

    function getAvailableBanners() {
        const cat = global.PROFILE_COSMETIC_CATALOG;
        if (cat && Array.isArray(cat.banners) && cat.banners.length > 0) {
            return cat.banners;
        }
        return [
            { id: 'default', name: tr('深曜星藍', 'Obsidian Blue', 'オブシディアンブルー'), css: 'linear-gradient(135deg, #0D1B3E 0%, #102A63 55%, #0A84FF 100%)' },
            { id: 'aurora_mint', name: tr('極光翡翠', 'Aurora Mint', 'オーロラミント'), css: 'linear-gradient(135deg, #062825 0%, #0F524B 60%, #10B981 100%)' },
            { id: 'sunset_amber', name: tr('紅蓮晚霞', 'Crimson Dusk', '紅蓮の夕焼け'), css: 'linear-gradient(135deg, #2D0F18 0%, #7C1D2E 58%, #F97316 100%)' },
            { id: 'midnight_cosmos', name: tr('午夜星海', 'Midnight Cosmos', 'ミッドナイト星海'), css: 'linear-gradient(135deg, #090C18 0%, #1E1B4B 55%, #4F46E5 100%)' }
        ];
    }

    function getBannerCssById(bannerId) {
        const list = getAvailableBanners();
        const hit = list.find((b) => b.id === bannerId) || list[0];
        if (hit && hit.css) return hit.css;
        if (hit && hit.gradient) return hit.gradient;
        const map = {
            aurora_mint: 'linear-gradient(135deg, #062825 0%, #0F524B 60%, #10B981 100%)',
            sunset_amber: 'linear-gradient(135deg, #2D0F18 0%, #7C1D2E 58%, #F97316 100%)',
            midnight_cosmos: 'linear-gradient(135deg, #090C18 0%, #1E1B4B 55%, #4F46E5 100%)',
            sakura_dawn: 'linear-gradient(135deg, #2B1228 0%, #6D2856 58%, #EC4899 100%)'
        };
        return map[bannerId] || 'linear-gradient(135deg, #0B142B 0%, #112A5C 55%, #0A84FF 100%)';
    }

    function getPlayerCardMeta(save) {
        const custom = loadProfileCustomization();
        const u = global.userData || {};
        const name = String(custom.nickname || u.nickname || u.displayName || tr('異界旅者', 'Traveler', '旅人')).trim();
        const numericUid = computeNumericUid(u.uid || u.email || 'local');
        const defaultStarterAvatar = save && save.starterCharId === 'traveler_female'
            ? 'images/world3d/baiying_avatar.jpg'
            : 'images/world3d/lanyan_avatar.jpg';
        const customChosen = String(custom.customAvatarUrl || u.customCharacterAvatar || '').trim();
        const origAccountAvatar = resolveOriginalAccountAvatar();
        const avatarUrl = customChosen || origAccountAvatar || defaultStarterAvatar;
        const bannerId = custom.bannerId || (u.profileCosmetics && u.profileCosmetics.banner) || u.equippedBanner || 'default';
        const bannerCss = getBannerCssById(bannerId);
        const showcaseCharIds = Array.isArray(custom.showcaseCharIds) && custom.showcaseCharIds.length > 0
            ? custom.showcaseCharIds
            : (Array.isArray(save?.ownedChars) ? save.ownedChars.slice(0, 4) : []);
        const signature = String(custom.signature || '').trim();
        return { name, numericUid, avatarUrl, origAccountAvatar, hasCustomCharAvatar: Boolean(customChosen), bannerId, bannerCss, showcaseCharIds, signature };
    }

    // =========================================================================
    // 2. 互動全螢幕世界地圖與 8 大傳送錨點（對應 280m×280m 四方大世界，不暴露安全區界線）
    // =========================================================================

    const MAP_WAYPOINTS = [
        {
            id: 'wp_plaza',
            x: 0,
            z: 14,
            mapX: 50,
            mapY: 56,
            color: '#0A84FF',
            name: { 'zh-TW': '新手村中央廣場', en: 'Starter Village Plaza', ja: '始まりの村・中央広場' },
            desc: { 'zh-TW': '冒險者聚落的核心地標，微風與晨鐘交織的起點。', en: 'Heart of the beginner village and central hub.', ja: '冒険者たちが集う始まりの拠点。' }
        },
        {
            id: 'wp_library',
            x: -17,
            z: 5,
            mapX: 41,
            mapY: 52,
            color: '#38BDF8',
            enterLibrary: true,
            name: { 'zh-TW': '冒險者大圖書館', en: 'Grand Library', ja: '冒険者大図書館' },
            desc: { 'zh-TW': '收藏無數單字手札與異界典籍的宏偉書閣，傳送後可直接步入閱覽。', en: 'Grand repository of books and vocabulary scrolls.', ja: '無数の書物と単語記録が眠る大書庫。' }
        },
        {
            id: 'wp_cooking',
            x: 11,
            z: 8,
            mapX: 58,
            mapY: 54,
            color: '#F59E0B',
            openCooking: true,
            name: { 'zh-TW': '星火營火烹飪點', en: 'Starfire Cooking Camp', ja: '星火のキャンプ場' },
            desc: { 'zh-TW': '架設鐵鍋的暖爐營地，答對單字即可烹調高品質美味料理。', en: 'Warm campfire where quiz mastery crafts delicious dishes.', ja: '単語クイズで高品質な料理を作れる焚き火場。' }
        },
        {
            id: 'wp_sanctum',
            x: -11,
            z: -14,
            mapX: 44,
            mapY: 43,
            color: '#A78BFA',
            openAscension: true,
            name: { 'zh-TW': '狐安試煉神殿', en: 'Hu-an Ascension Sanctum', ja: 'こあん試練の神殿' },
            desc: { 'zh-TW': '嚮導「狐安」動用神秘權能開啟的世界等級突破考場。', en: 'Mystical sanctum where Examiner Hu-an hosts World Level exams.', ja: '試験官こあんが世界ランク突破試験を開く神殿。' }
        },
        {
            id: 'wp_south_meadow',
            x: 0,
            z: 62,
            mapX: 50,
            mapY: 80,
            color: '#34D399',
            name: { 'zh-TW': '南境翠風原野', en: 'South Emerald Meadow', ja: '南境・翠風の原野' },
            desc: { 'zh-TW': '陽光灑落的南側開闊草原，風靈與水韻元素魔物常於此徘徊。', en: 'Sunlit southern wilds inhabited by elemental slimes.', ja: '陽光あふれる南の草原。元素スライムが出没する。' }
        },
        {
            id: 'wp_east_valley',
            x: 62,
            z: 4,
            mapX: 79,
            mapY: 52,
            color: '#FB923C',
            name: { 'zh-TW': '東岸紅楓溪谷', en: 'East Autumn Valley', ja: '東岸・紅楓の渓谷' },
            desc: { 'zh-TW': '越過清溪與風車嶺後的金秋林谷，暗藏高階魔偶與烈炎魔物。', en: 'Autumn birch valley across the creek, guarded by flame & shadow foes.', ja: '小川と風車を超えた紅葉の渓谷。強敵が潜む。' }
        },
        {
            id: 'wp_west_forest',
            x: -64,
            z: 14,
            mapX: 21,
            mapY: 57,
            color: '#2DD4BF',
            name: { 'zh-TW': '西境古石林遺跡', en: 'West Stone Forest', ja: '西境・古石林遺跡' },
            desc: { 'zh-TW': '佇立著可攀爬巨石碑與松林的古老西境，散布著稀世記憶結晶。', en: 'Ancient western monolith woods dotted with memory crystals.', ja: '巨大な石碑と松林が連なる西の古遺跡。' }
        },
        {
            id: 'wp_abyss',
            x: 0,
            z: -62,
            mapX: 50,
            mapY: 19,
            color: '#FB7185',
            name: { 'zh-TW': '北境深淵遺跡高台', en: 'Abyss Ruins Plateau', ja: '北境・深淵遺跡の高台' },
            desc: { 'zh-TW': '北境高聳古遺跡，前方祭壇盤踞著蘊含高濃度魔石碎片的深淵魔王。', en: 'Northern plateau guarded by the Abyss Boss.', ja: '深淵ボスが待ち受ける北の古遺跡。' }
        }
    ];

    function renderWorldMapHtml(ctx) {
        const { playerPos, selectedWpId, worldLevel } = ctx;
        const px = playerPos ? Math.max(6, Math.min(94, 50 + (playerPos.x / 118) * 44)) : 50;
        const py = playerPos ? Math.max(6, Math.min(94, 50 + (playerPos.z / 118) * 44)) : 56;
        const selWp = MAP_WAYPOINTS.find((w) => w.id === selectedWpId) || MAP_WAYPOINTS[0];
        const pick = (o) => (o && (o[getUiLang()] || o['zh-TW'])) || '';

        return `
            <div class="w-full h-full flex flex-col bg-[#0B0E17]/95 text-white select-none overflow-hidden">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-[#0A84FF]/20 text-[#0A84FF] flex items-center justify-center">${SYS_SVG.map}</span>
                        <div>
                            <div class="text-sm font-extrabold tracking-tight">${tr('異界星圖・世界地圖', 'Realm Atlas · World Map', '異界マップ・ワープ')}</div>
                            <div class="text-[10.5px] text-slate-400">${tr(`世界等級 WL.${worldLevel || 1} · 點擊任一錨點進行傳送`, `World Level ${worldLevel || 1} · Select any waypoint to teleport`, `世界ランク ${worldLevel || 1}・アンカー選択でワープ`)}</div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dMapCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${SYS_SVG.close}</button>
                </header>

                <div class="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
                    <!-- 左側互動星圖畫布（僅呈現純粹地貌、道路與傳送錨點，絕不標示安全區） -->
                    <div class="flex-1 relative overflow-hidden bg-[#0D1322] p-4 flex items-center justify-center">
                        <div class="relative w-full h-full max-w-3xl max-h-[540px] rounded-3xl border border-white/15 overflow-hidden shadow-2xl"
                            style="background:radial-gradient(circle at 50% 52%, #162440 0%, #0E1729 58%, #090E1A 100%);">
                            <!-- 拓撲地形等高線、十字古道與東側溪流向量 -->
                            <svg class="absolute inset-0 w-full h-full opacity-45 pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                                <ellipse cx="50" cy="52" rx="42" ry="38" fill="none" stroke="#475569" stroke-width="0.28" stroke-dasharray="1.8 1.8"/>
                                <ellipse cx="50" cy="19" rx="20" ry="10" fill="none" stroke="#FB7185" stroke-width="0.35"/>
                                <path d="M50 84 L50 16 M18 52 L82 52" stroke="rgba(255,255,255,0.22)" stroke-width="0.55" fill="none"/>
                                <path d="M60 4 Q64 26 59 50 T62 96" stroke="rgba(56,189,248,0.45)" stroke-width="1.2" fill="none"/>
                            </svg>

                            <!-- 玩家目前所在藍點 -->
                            <div class="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10" style="left:${px}%;top:${py}%;">
                                <div class="w-4 h-4 rounded-full bg-[#0A84FF] border-2 border-white shadow-[0_0_16px_#0A84FF] animate-pulse"></div>
                            </div>

                            <!-- 5 大傳送錨點 -->
                            ${MAP_WAYPOINTS.map((wp) => {
                                const active = wp.id === selWp.id;
                                return `
                                    <button type="button" data-map-wp="${wp.id}"
                                        class="absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center gap-1 cursor-pointer z-20 transition"
                                        style="left:${wp.mapX}%;top:${wp.mapY}%;">
                                        <span class="w-9 h-9 rounded-full flex items-center justify-center border-2 transition ${active ? 'scale-115 shadow-lg' : 'opacity-85 hover:scale-110'}"
                                            style="background:${active ? wp.color : '#141926'};border-color:${active ? '#FFFFFF' : wp.color};color:#FFFFFF;box-shadow:0 0 14px ${wp.color}88;">
                                            ${SYS_SVG.pin}
                                        </span>
                                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap bg-[#0B0E17]/90 border ${active ? 'border-white/60 text-white' : 'border-white/15 text-slate-300'}">${esc(pick(wp.name))}</span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <!-- 右側選中錨點詳情與傳送面板 -->
                    <aside class="w-full sm:w-80 shrink-0 bg-[#141926]/95 border-t sm:border-t-0 sm:border-l border-white/10 p-5 flex flex-col justify-between gap-4">
                        <div class="space-y-3">
                            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#0A84FF]/15 text-[#38BDF8] border border-[#0A84FF]/35">
                                ${SYS_SVG.pin}<span>${tr('傳送錨點', 'Teleport Waypoint', 'ワープポイント')}</span>
                            </div>
                            <h3 class="text-lg font-extrabold text-white">${esc(pick(selWp.name))}</h3>
                            <p class="text-xs text-slate-300 leading-relaxed">${esc(pick(selWp.desc))}</p>
                            <div class="p-3 rounded-2xl bg-white/[0.04] border border-white/10 text-[11px] text-slate-400 font-mono">
                                X: ${selWp.x.toFixed(1)} · Z: ${selWp.z.toFixed(1)}
                            </div>
                        </div>
                        <div class="space-y-2">
                            <button type="button" id="lzhW3dMapTeleportBtn" data-wp-id="${selWp.id}"
                                class="w-full py-3 rounded-2xl bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-extrabold cursor-pointer transition shadow-lg">
                                ${tr('傳送至此錨點', 'Teleport Here', 'ここへワープ')}
                            </button>
                            ${selWp.openCooking ? `<button type="button" id="lzhW3dMapQuickCookBtn" class="w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-amber-300 text-xs font-bold cursor-pointer">${tr('直接開啟營火烹飪', 'Open Campfire Cooking', '料理を開く')}</button>` : ''}
                            ${selWp.openAscension ? `<button type="button" id="lzhW3dMapQuickAscendBtn" class="w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-purple-300 text-xs font-bold cursor-pointer">${tr('直接挑戰狐安突破考試', 'Start Hu-an Ascension Exam', '突破試験へ挑戦')}</button>` : ''}
                        </div>
                    </aside>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 3. 大世界收信系統（Firestore world3d_mail ＋ 本機快取雙軌）
    // =========================================================================

    function getDefaultWelcomeMail() {
        return {
            id: 'mail_welcome_huan_v18',
            sender: tr('嚮導・狐安', 'Guide · Hu-an', 'ガイド・こあん'),
            title: tr('歡迎來到全新的星曜大世界！', 'Welcome to the Obsidian Realm!', '新たな星曜ワールドへようこそ！'),
            body: tr(
                '嗷嗚！旅者你好呀～狐安悄悄替你拉開了全新的深曜黑介面，還幫你準備了一點旅行補給與食材！\n\n現在打怪可以像真正動作遊戲一樣爽快戰鬥；每天刷卡與答題能領補給道具，營火烹飪答對單字還能做出高品質「美味料理」喔！等你準備好突破世界等級時，記得來試煉神殿找狐安主考官～',
                'Yip! Welcome, Traveler! Hu-an pulled open the brand-new dark interface and prepared some travel supplies and cooking ingredients for you. Enjoy pure action combat, claim daily study supplies, cook delicious quiz dishes, and visit Hu-an’s Sanctum for World Level exams!',
                'こんっ！新たなダークUIと冒険補給品を用意したよ！魔物討伐は爽快アクションになり、毎日の学習や単語料理、そして世界ランク突破試験も待ってるからね！'
            ),
            createdAt: Date.now() - 3600000,
            targetUid: 'ALL',
            rewards: { ciyaStones: 320, coins: 500, ingredients: 6 }
        };
    }

    function loadMailLocalState() {
        try {
            const raw = localStorage.getItem(MAIL_LOCAL_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    return {
                        mails: Array.isArray(parsed.mails) ? parsed.mails : [getDefaultWelcomeMail()],
                        claimedIds: Array.isArray(parsed.claimedIds) ? parsed.claimedIds : [],
                        readIds: Array.isArray(parsed.readIds) ? parsed.readIds : []
                    };
                }
            }
        } catch (_) {}
        return { mails: [getDefaultWelcomeMail()], claimedIds: [], readIds: [] };
    }

    function saveMailLocalState(st) {
        try { localStorage.setItem(MAIL_LOCAL_KEY, JSON.stringify(st)); } catch (_) {}
    }

    async function syncWorldMailFromCloud() {
        const st = loadMailLocalState();
        const myUid = String((global.userData && global.userData.uid) || '').trim();
        const myNumUid = computeNumericUid(myUid || (global.userData && global.userData.email) || 'local');
        try {
            if (typeof global.db !== 'undefined' && global.db && typeof global.db.collection === 'function') {
                const snap = await global.db.collection('world3d_mail').orderBy('createdAt', 'desc').limit(40).get();
                const byId = new Map(st.mails.map((m) => [m.id, m]));
                snap.forEach((doc) => {
                    const d = doc.data() || {};
                    const tgt = String(d.targetUid || 'ALL').trim();
                    if (tgt === 'ALL' || tgt === myUid || tgt === myNumUid) {
                        byId.set(doc.id, {
                            id: doc.id,
                            sender: d.sender || 'LZHCard 官方',
                            title: d.title || '系統信件',
                            body: d.body || '',
                            createdAt: Number(d.createdAt) || Date.now(),
                            targetUid: tgt,
                            rewards: d.rewards && typeof d.rewards === 'object' ? d.rewards : {}
                        });
                    }
                });
                st.mails = Array.from(byId.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                saveMailLocalState(st);
            }
        } catch (_) {}
        return st;
    }

    async function sendAdminWorldMail(payload = {}) {
        const mailObj = {
            id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            sender: String(payload.sender || '嚮導・狐安').trim(),
            title: String(payload.title || '大世界補給通知').trim(),
            body: String(payload.body || '').trim(),
            targetUid: String(payload.targetUid || 'ALL').trim() || 'ALL',
            rewards: payload.rewards && typeof payload.rewards === 'object' ? payload.rewards : {},
            createdAt: Date.now()
        };
        // 1. 立即寫入本機（確保管理員自己切回大世界 0 延遲收到）
        const st = loadMailLocalState();
        st.mails.unshift(mailObj);
        saveMailLocalState(st);
        // 2. 同步寫入 Firestore world3d_mail 供全體／指定玩家跨裝置收取
        let cloudOk = false;
        try {
            if (typeof global.db !== 'undefined' && global.db && typeof global.db.collection === 'function') {
                await global.db.collection('world3d_mail').doc(mailObj.id).set(mailObj);
                cloudOk = true;
            }
        } catch (_) {}
        return { ok: true, mail: mailObj, cloudOk };
    }

    function getUnreadMailCount() {
        const st = loadMailLocalState();
        const readSet = new Set(st.readIds || []);
        const claimedSet = new Set(st.claimedIds || []);
        return (st.mails || []).filter((m) => {
            const hasRewards = m.rewards && Object.values(m.rewards).some((v) => Number(v) > 0);
            return !readSet.has(m.id) || (hasRewards && !claimedSet.has(m.id));
        }).length;
    }

    function claimMailRewards(mailId, save, persistSaveFn) {
        const st = loadMailLocalState();
        const mail = (st.mails || []).find((m) => m.id === mailId);
        if (!mail) return { ok: false };
        if (!st.readIds.includes(mailId)) st.readIds.push(mailId);
        if (st.claimedIds.includes(mailId)) {
            saveMailLocalState(st);
            return { ok: false, already: true };
        }
        const rw = mail.rewards || {};
        const gami = global.LZHGamification;
        if (gami) {
            if (Number(rw.ciyaStones) > 0) gami.addCurrency('ciyaStones', Number(rw.ciyaStones));
            if (Number(rw.crimsonBells) > 0) gami.addCurrency('crimsonBells', Number(rw.crimsonBells));
            if (Number(rw.azureBells) > 0) gami.addCurrency('azureBells', Number(rw.azureBells));
            if (Number(rw.omokageDew) > 0) gami.addCurrency('omokageDew', Number(rw.omokageDew));
            if (Number(rw.bellShards) > 0) gami.addCurrency('bellShards', Number(rw.bellShards));
            if (Number(rw.coins) > 0) gami.addCoins(Number(rw.coins));
        }
        if (Number(rw.ingredients) > 0 && save) {
            save.ingredients = (Number(save.ingredients) || 0) + Number(rw.ingredients);
            if (typeof persistSaveFn === 'function') persistSaveFn();
        }
        st.claimedIds.push(mailId);
        saveMailLocalState(st);
        return { ok: true, rewards: rw };
    }

    function renderMailboxHtml(ctx) {
        const st = loadMailLocalState();
        const mails = st.mails || [];
        const claimedSet = new Set(st.claimedIds || []);
        const readSet = new Set(st.readIds || []);
        const activeMail = mails.find((m) => m.id === ctx.selectedMailId) || mails[0] || null;
        if (activeMail && !readSet.has(activeMail.id)) {
            st.readIds.push(activeMail.id);
            saveMailLocalState(st);
        }

        const formatRewardsPills = (rw = {}) => {
            const labels = {
                ciyaStones: tr('次亞石', 'Ciya Stones', 'シア石'),
                crimsonBells: tr('緋焰百面鈴', 'Crimson Bell', '緋炎百面鈴'),
                azureBells: tr('湛藍百面鈴', 'Azure Bell', '湛藍百面鈴'),
                omokageDew: tr('面影露', 'Omokage Dew', '面影露'),
                bellShards: tr('碎片', 'Shards', '欠片'),
                coins: tr('金幣', 'Coins', 'コイン'),
                ingredients: tr('星界食材', 'Ingredients', '食材')
            };
            return Object.entries(rw)
                .filter(([, v]) => Number(v) > 0)
                .map(([k, v]) => `<span class="px-2.5 py-1 rounded-xl bg-[#0A84FF]/15 border border-[#0A84FF]/35 text-xs font-bold text-sky-200">${esc(labels[k] || k)} ×${Number(v)}</span>`)
                .join('');
        };

        const activeRwHtml = activeMail ? formatRewardsPills(activeMail.rewards) : '';
        const activeClaimed = activeMail ? claimedSet.has(activeMail.id) : false;

        return `
            <div class="w-full h-full flex flex-col bg-[#0B0E17]/95 text-white select-none overflow-hidden">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-[#0A84FF]/20 text-[#0A84FF] flex items-center justify-center">${SYS_SVG.mail}</span>
                        <div>
                            <div class="text-sm font-extrabold">${tr('大世界信箱', 'Realm Mailbox', 'ワールドメール')}</div>
                            <div class="text-[10.5px] text-slate-400">${tr(`共 ${mails.length} 封信件 · 支援雲端與管理員即時寄送獎勵`, `${mails.length} messages · Cloud & Admin mail sync`, `全 ${mails.length} 通のメール`)}</div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dMailCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${SYS_SVG.close}</button>
                </header>

                <div class="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[290px_1fr] overflow-hidden">
                    <aside class="border-b sm:border-b-0 sm:border-r border-white/10 bg-[#101421] overflow-y-auto p-3 space-y-2">
                        ${mails.map((m) => {
                            const sel = activeMail && m.id === activeMail.id;
                            const hasUnclaimed = m.rewards && Object.values(m.rewards).some((v) => Number(v) > 0) && !claimedSet.has(m.id);
                            return `
                                <button type="button" data-mail-pick="${esc(m.id)}"
                                    class="w-full p-3 rounded-2xl border text-left transition cursor-pointer ${sel ? 'bg-[#0A84FF]/15 border-[#0A84FF] text-white' : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'}">
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="text-xs font-bold truncate">${esc(m.title)}</span>
                                        ${hasUnclaimed ? `<span class="w-2 h-2 rounded-full bg-[#0A84FF] shrink-0"></span>` : ''}
                                    </div>
                                    <div class="text-[10.5px] text-slate-400 mt-1 flex items-center justify-between">
                                        <span class="truncate">${esc(m.sender)}</span>
                                        <span class="font-mono text-[9.5px]">${new Date(m.createdAt || Date.now()).toLocaleDateString()}</span>
                                    </div>
                                </button>
                            `;
                        }).join('')}
                    </aside>

                    <main class="p-5 sm:p-7 overflow-y-auto flex flex-col justify-between gap-5">
                        ${activeMail ? `
                            <div class="space-y-4">
                                <div class="border-b border-white/10 pb-3">
                                    <h3 class="text-lg font-extrabold text-white">${esc(activeMail.title)}</h3>
                                    <div class="text-xs text-slate-400 mt-1">${tr('寄件人：', 'From: ', '差出人：')}<span class="text-sky-300 font-semibold">${esc(activeMail.sender)}</span> · ${new Date(activeMail.createdAt || Date.now()).toLocaleString()}</div>
                                </div>
                                <div class="text-sm text-slate-200 leading-relaxed whitespace-pre-line">${esc(activeMail.body)}</div>
                                ${activeRwHtml ? `
                                    <div class="pt-3 border-t border-white/10 space-y-2">
                                        <div class="text-xs font-bold text-slate-400">${tr('附件補給獎勵', 'Attached Rewards', '添付アイテム')}</div>
                                        <div class="flex flex-wrap gap-2">${activeRwHtml}</div>
                                    </div>
                                ` : ''}
                            </div>
                            ${activeRwHtml ? `
                                <div class="flex justify-end">
                                    <button type="button" id="lzhW3dMailClaimBtn" data-mail-claim="${esc(activeMail.id)}" ${activeClaimed ? 'disabled' : ''}
                                        class="px-6 py-2.5 rounded-2xl text-xs font-extrabold transition ${activeClaimed ? 'bg-white/10 text-slate-400 cursor-default' : 'bg-[#0A84FF] hover:bg-[#0070E0] text-white cursor-pointer shadow-lg'}">
                                        ${activeClaimed ? tr('已領取附件', 'Claimed', '受取済み') : tr('領取附件獎勵', 'Claim Rewards', '添付を受け取る')}
                                    </button>
                                </div>
                            ` : ''}
                        ` : `<div class="text-center text-slate-400 my-auto text-sm">${tr('目前信箱內尚無信件', 'No messages yet', 'メールはありません')}</div>`}
                    </main>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 4. 每日單字刷卡／隨堂答題領取大世界道具
    // =========================================================================

    function todayDateKey() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function getDailySupplyMilestones() {
        const reviews = Number(global.LZHGamification?.getState?.()?.today?.reviews) || 0;
        return [
            {
                id: 'daily_rev_5',
                need: 5,
                cur: reviews,
                title: tr('每日刷卡 5 題', 'Review 5 Cards Today', '本日5枚復習'),
                desc: tr('次亞石 ×40 ＋ 星界食材 ×3', '40 Ciya Stones + 3 Ingredients', 'シア石×40＋食材×3'),
                rewards: { ciyaStones: 40, ingredients: 3 }
            },
            {
                id: 'daily_rev_15',
                need: 15,
                cur: reviews,
                title: tr('每日刷卡 15 題', 'Review 15 Cards Today', '本日15枚復習'),
                desc: tr('次亞石 ×80 ＋ 金幣 ×250 ＋ 星界食材 ×4', '80 Ciya + 250 Coins + 4 Ingredients', 'シア石×80＋コイン×250＋食材×4'),
                rewards: { ciyaStones: 80, coins: 250, ingredients: 4 }
            },
            {
                id: 'daily_rev_30',
                need: 30,
                cur: reviews,
                title: tr('每日刷卡 30 題', 'Review 30 Cards Today', '本日30枚復習'),
                desc: tr('緋焰百面鈴 ×1 ＋ 魔石耐久全滿', '1 Crimson Bell + Full Magic Stone', '緋炎百面鈴×1＋魔石全回復'),
                rewards: { crimsonBells: 1, fullStone: true }
            }
        ];
    }

    function renderDailySupplyHtml(ctx) {
        const { save, quizState } = ctx;
        const tKey = todayDateKey();
        const claimedMap = (save.dailySupplyClaimed && save.dailySupplyClaimed[tKey]) || {};
        const list = getDailySupplyMilestones();
        const quizClaimed = Boolean(claimedMap.daily_quiz_3);

        return `
            <div class="w-full h-full flex flex-col bg-[#0B0E17]/95 text-white select-none overflow-hidden">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-[#0A84FF]/20 text-[#0A84FF] flex items-center justify-center">${SYS_SVG.gift}</span>
                        <div>
                            <div class="text-sm font-extrabold">${tr('每日單字補給・大世界道具領取', 'Daily Word Supplies', '毎日単語補給・アイテム受取')}</div>
                            <div class="text-[10.5px] text-slate-400">${tr('將刷卡與答題成果直接化為次亞石、百面鈴與烹飪食材', 'Convert daily flashcard reviews & quizzes into world items', '毎日の学習成果をシア石・百面鈴・食材に変換')}</div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dSupplyCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${SYS_SVG.close}</button>
                </header>

                <div class="flex-1 min-h-0 overflow-y-auto p-5 max-w-3xl w-full mx-auto space-y-5">
                    <section class="space-y-2.5">
                        <div class="text-xs font-bold text-slate-400 uppercase tracking-wider">${tr('今日刷卡達標獎勵', 'Daily Flashcard Milestones', '本日のカード復習報酬')}</div>
                        ${list.map((m) => {
                            const done = Boolean(claimedMap[m.id]);
                            const ready = m.cur >= m.need;
                            return `
                                <div class="p-4 rounded-2xl bg-[#141926] border border-white/10 flex items-center justify-between gap-3">
                                    <div class="min-w-0">
                                        <div class="text-sm font-bold text-white">${esc(m.title)} <span class="font-mono text-xs text-sky-300">(${Math.min(m.cur, m.need)}/${m.need})</span></div>
                                        <div class="text-xs text-slate-400 mt-0.5">${esc(m.desc)}</div>
                                    </div>
                                    <button type="button" data-supply-claim="${m.id}" ${done || !ready ? 'disabled' : ''}
                                        class="px-4 py-2 rounded-xl text-xs font-bold shrink-0 transition ${done ? 'bg-white/10 text-slate-400' : (ready ? 'bg-[#0A84FF] hover:bg-[#0070E0] text-white cursor-pointer' : 'bg-white/5 text-slate-500')}">
                                        ${done ? tr('已領取', 'Claimed', '受取済') : (ready ? tr('立即領取', 'Claim', '受け取る') : tr('未達標', 'Locked', '未達成'))}
                                    </button>
                                </div>
                            `;
                        }).join('')}
                    </section>

                    <section class="p-5 rounded-3xl bg-[#141926] border border-white/10 space-y-3.5">
                        <div class="flex items-center justify-between gap-2">
                            <div>
                                <div class="text-sm font-extrabold text-white">${tr('每日大世界隨堂答題（3 題速答）', 'Daily Realm Quick Quiz (3Q)', '毎日3問ミニクイズ')}</div>
                                <div class="text-xs text-slate-400 mt-0.5">${tr('完成後立即獲得：星界食材 ×4 ＋ 金幣 ×300 ＋ 次亞石 ×60', 'Reward: 4 Ingredients + 300 Coins + 60 Ciya Stones', '報酬：食材×4＋コイン×300＋シア石×60')}</div>
                            </div>
                            ${!quizState && !quizClaimed ? `<button type="button" id="lzhW3dStartDailyQuizBtn" class="px-4 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-extrabold cursor-pointer shrink-0">${tr('開始答題', 'Start Quiz', '挑戦する')}</button>` : ''}
                            ${quizClaimed ? `<span class="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold">${tr('今日已完成', 'Done Today', '本日完了')}</span>` : ''}
                        </div>
                        ${quizState ? `
                            <div class="p-4 rounded-2xl bg-[#0B0E17] border border-white/10 space-y-3">
                                <div class="flex justify-between text-xs font-bold text-sky-300">
                                    <span>${tr(`第 ${quizState.idx + 1} / 3 題`, `Q ${quizState.idx + 1} / 3`, `第 ${quizState.idx + 1} / 3 問`)}</span>
                                    <span>${tr(`答對 ${quizState.correct} 題`, `Correct: ${quizState.correct}`, `正解 ${quizState.correct}`)}</span>
                                </div>
                                <div class="text-2xl font-black text-center text-white py-1">${esc(quizState.questions[quizState.idx].word)}</div>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    ${quizState.questions[quizState.idx].options.map((opt, idx) => `
                                        <button type="button" data-daily-quiz-opt="${idx}" class="p-3 rounded-xl bg-white/10 hover:bg-[#0A84FF] text-white text-xs font-bold text-left cursor-pointer transition">${esc(opt)}</button>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}
                    </section>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 5. 原神風問答烹飪食物系統（全對 3/3 → 高品質美味料理）
    // =========================================================================

    const COOK_RECIPES = [
        {
            id: 'dish_fox_skewer',
            costIng: 1,
            buffType: 'heal',
            baseVal: 60,
            name: { 'zh-TW': '狐安炙烤肉串', en: 'Hu-an Seared Skewers', ja: 'こあん特製焼き串' },
            effect: { 'zh-TW': '立即回復當前出戰角色生命值', en: 'Instantly restores active character HP', ja: '出撃キャラのHPを即時回復' }
        },
        {
            id: 'dish_flame_stew',
            costIng: 2,
            buffType: 'atk',
            baseVal: 25,
            durationSec: 180,
            name: { 'zh-TW': '烈炎香料燉肉', en: 'Blazing Spiced Stew', ja: '烈炎スパイスシチュー' },
            effect: { 'zh-TW': '全隊攻擊力提升（持續 180 秒）', en: 'Boosts party ATK for 180s', ja: 'チーム全体の攻撃力UP（180秒）' }
        },
        {
            id: 'dish_star_soup',
            costIng: 2,
            buffType: 'def',
            baseVal: 30,
            durationSec: 180,
            name: { 'zh-TW': '星海奶油濃湯', en: 'Starlight Cream Soup', ja: '星海クリームスープ' },
            effect: { 'zh-TW': '全隊防禦與減傷提升（持續 180 秒）', en: 'Boosts party DEF for 180s', ja: 'チーム全体の防御力UP（180秒）' }
        },
        {
            id: 'dish_cyan_crepe',
            costIng: 2,
            buffType: 'stamina',
            baseVal: 35,
            durationSec: 180,
            name: { 'zh-TW': '青光蜜露薄餅', en: 'Cyan Nectar Crepe', ja: '青光ハニークレープ' },
            effect: { 'zh-TW': '衝刺與攀爬體力消耗大幅降低（持續 180 秒）', en: 'Reduces Sprint & Climb stamina cost for 180s', ja: 'ダッシュ・登攀スタミナ消費軽減（180秒）' }
        }
    ];

    function renderCookingHtml(ctx) {
        const { save, cookSession, selectedRecipeId, lastCookResult } = ctx;
        const pick = (o) => (o && (o[getUiLang()] || o['zh-TW'])) || '';
        const ingCount = Number(save.ingredients) || 0;
        const bag = save.foodBag && typeof save.foodBag === 'object' ? save.foodBag : {};
        const selRec = COOK_RECIPES.find((r) => r.id === selectedRecipeId) || COOK_RECIPES[0];

        const qualityLabels = {
            delicious: { text: tr('美味（高品質）', 'Delicious (High)', '美味しそう（高品質）'), cls: 'text-amber-300 bg-amber-500/20 border-amber-400/40' },
            normal: { text: tr('普通', 'Normal', '普通'), cls: 'text-sky-300 bg-sky-500/20 border-sky-400/40' },
            suspicious: { text: tr('奇怪', 'Suspicious', '微妙'), cls: 'text-slate-300 bg-white/10 border-white/15' }
        };

        const bagEntries = [];
        for (const r of COOK_RECIPES) {
            for (const q of ['delicious', 'normal', 'suspicious']) {
                const key = `${r.id}:${q}`;
                const cnt = Number(bag[key]) || 0;
                if (cnt > 0) bagEntries.push({ key, recipe: r, quality: q, count: cnt });
            }
        }

        return `
            <div class="w-full h-full flex flex-col bg-[#0B0E17]/95 text-white select-none overflow-hidden">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">${SYS_SVG.flame}</span>
                        <div>
                            <div class="text-sm font-extrabold">${tr('星火烹飪・料理系統', 'Starfire Cooking', '星火の料理・クッキング')}</div>
                            <div class="text-[10.5px] text-slate-400">${tr(`持有星界食材：${ingCount} · 烹飪時答對全部 3 題單字即可產出「美味」高品質料理`, `Ingredients: ${ingCount} · Answer all 3 words right for Delicious quality`, `食材：${ingCount}・3問全問正解で高品質「美味しそう」完成`)}</div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dCookCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${SYS_SVG.close}</button>
                </header>

                <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
                    <!-- 左側食譜與烹飪問答區 -->
                    <div class="md:col-span-7 p-5 overflow-y-auto space-y-4 border-b md:border-b-0 md:border-r border-white/10">
                        ${lastCookResult ? `
                            <div class="p-3.5 rounded-2xl border ${qualityLabels[lastCookResult.quality].cls} flex items-center justify-between gap-2 text-xs font-bold">
                                <span>${tr(`烹飪完成！獲得「${qualityLabels[lastCookResult.quality].text}・${pick(lastCookResult.recipe.name)}」`, `Crafted ${qualityLabels[lastCookResult.quality].text} ${pick(lastCookResult.recipe.name)}!`, `${qualityLabels[lastCookResult.quality].text}・${pick(lastCookResult.recipe.name)} を作成！`)}</span>
                                <span class="font-mono">${lastCookResult.correct}/3</span>
                            </div>
                        ` : ''}

                        ${cookSession ? `
                            <div class="p-5 rounded-3xl bg-[#141926] border border-[#0A84FF]/45 space-y-4">
                                <div class="flex items-center justify-between text-xs font-bold">
                                    <span class="text-amber-300">${tr(`正在烹調：${pick(cookSession.recipe.name)}`, `Cooking: ${pick(cookSession.recipe.name)}`, `調理中：${pick(cookSession.recipe.name)}`)}</span>
                                    <span class="font-mono text-sky-300">${tr(`火候檢定 ${cookSession.idx + 1}/3 · 全對產出美味`, `Step ${cookSession.idx + 1}/3`, `火加減 ${cookSession.idx + 1}/3`)}</span>
                                </div>
                                <div class="text-2xl font-black text-center text-white py-2">${esc(cookSession.questions[cookSession.idx].word)}</div>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    ${cookSession.questions[cookSession.idx].options.map((opt, idx) => `
                                        <button type="button" data-cook-opt="${idx}" class="p-3 rounded-xl bg-white/10 hover:bg-[#0A84FF] text-white text-xs font-bold text-left cursor-pointer transition">${esc(opt)}</button>
                                    `).join('')}
                                </div>
                            </div>
                        ` : `
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                ${COOK_RECIPES.map((r) => {
                                    const active = r.id === selRec.id;
                                    return `
                                        <button type="button" data-cook-recipe="${r.id}"
                                            class="p-4 rounded-2xl border text-left space-y-1.5 cursor-pointer transition ${active ? 'bg-[#0A84FF]/15 border-[#0A84FF]' : 'bg-[#141926] border-white/10 hover:bg-white/[0.06]'}">
                                            <div class="flex items-center justify-between gap-2">
                                                <span class="text-sm font-bold text-white">${esc(pick(r.name))}</span>
                                                <span class="text-[10.5px] font-mono text-amber-300">${tr(`食材×${r.costIng}`, `Ing×${r.costIng}`, `食材×${r.costIng}`)}</span>
                                            </div>
                                            <div class="text-xs text-slate-400">${esc(pick(r.effect))}</div>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                            <button type="button" id="lzhW3dStartCookBtn" data-recipe-id="${selRec.id}" ${ingCount < selRec.costIng ? 'disabled' : ''}
                                class="w-full py-3 rounded-2xl text-xs font-extrabold transition ${ingCount >= selRec.costIng ? 'bg-[#0A84FF] hover:bg-[#0070E0] text-white cursor-pointer shadow-lg' : 'bg-white/10 text-slate-500 cursor-not-allowed'}">
                                ${ingCount >= selRec.costIng ? tr(`開始烹調「${pick(selRec.name)}」（答題 3 題決定品質）`, `Cook ${pick(selRec.name)} (3-Word Quality Quiz)`, `「${pick(selRec.name)}」を作る（3問クイズ）`) : tr('星界食材不足（打怪或領取每日單字補給可獲得）', 'Not enough Ingredients (defeat monsters or claim Daily Supply)', '食材不足（魔物討伐・毎日補給で入手）')}
                            </button>
                        `}
                    </div>

                    <!-- 右側隨身料理袋（立即食用回血／開啟 Buff） -->
                    <aside class="md:col-span-5 p-5 overflow-y-auto space-y-3 bg-[#101421]">
                        <div class="text-xs font-bold text-slate-400 uppercase tracking-wider">${tr('隨身料理背包（點擊食用）', 'Cooked Dishes (Tap to Eat)', '所持料理（タップで使用）')}</div>
                        ${bagEntries.length > 0 ? bagEntries.map((e) => {
                            const qm = qualityLabels[e.quality];
                            const mult = e.quality === 'delicious' ? 1.35 : (e.quality === 'suspicious' ? 0.65 : 1.0);
                            const val = Math.round(e.recipe.baseVal * mult);
                            return `
                                <div class="p-3.5 rounded-2xl bg-[#141926] border border-white/10 flex items-center justify-between gap-2">
                                    <div class="min-w-0">
                                        <div class="flex items-center gap-1.5">
                                            <span class="text-xs font-bold text-white truncate">${esc(pick(e.recipe.name))}</span>
                                            <span class="px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${qm.cls}">${qm.text}</span>
                                        </div>
                                        <div class="text-[11px] text-slate-400 mt-0.5">${e.recipe.buffType === 'heal' ? `HP +${val}` : `${e.recipe.buffType.toUpperCase()} +${val}%`} · ×${e.count}</div>
                                    </div>
                                    <button type="button" data-eat-dish="${esc(e.key)}" class="px-3 py-1.5 rounded-xl bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-bold cursor-pointer shrink-0">${tr('食用', 'Eat', '食べる')}</button>
                                </div>
                            `;
                        }).join('') : `<div class="py-10 text-center text-xs text-slate-500">${tr('背包尚無料理，快挑選食譜開始答題烹調吧！', 'No cooked dishes yet.', '料理はまだありません。')}</div>`}
                    </aside>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 6. 世界等級突破考試（考官：狐安 — 10 題完整試煉與神性權能劇情伏筆）
    // =========================================================================

    function renderWorldAscensionExamHtml(ctx) {
        const { save, exam } = ctx;
        const curWL = Math.max(1, Number(save.worldLevel) || 1);
        const nextWL = Math.min(9, curWL + 1);
        const maxed = curWL >= 9;

        return `
            <div class="w-full h-full flex flex-col bg-[#0B0E17]/95 text-white select-none overflow-hidden">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center">${SYS_SVG.crown}</span>
                        <div>
                            <div class="text-sm font-extrabold">${tr('世界等級突破考試 · 考官：狐安', 'World Ascension Exam · Examiner Hu-an', '世界ランク突破試験・試験官こあん')}</div>
                            <div class="text-[10.5px] text-slate-400">${tr(`目前世界等級 WL.${curWL} → 目標 WL.${nextWL}（需答對 8 / 10 題）`, `Current WL.${curWL} → Target WL.${nextWL} (Need 8/10)`, `現在 WL.${curWL} → 目標 WL.${nextWL}（8/10問正解で合格）`)}</div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dAscendCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${SYS_SVG.close}</button>
                </header>

                <div class="flex-1 min-h-0 overflow-y-auto p-5 flex items-center justify-center">
                    <div class="max-w-xl w-full p-6 rounded-3xl bg-[#141926] border border-white/15 space-y-5 shadow-2xl">
                        ${!exam ? `
                            <div class="flex items-center gap-4">
                                <img src="images/companions/fox_pet_happy_cutout.png" onerror="this.src='images/companions/fox_pet_happy.png'" alt="Hu-an" class="w-16 h-16 rounded-2xl object-contain p-1 border border-[#0A84FF]/45 shrink-0 bg-[#0B0E17]">
                                <div class="space-y-1">
                                    <div class="text-xs font-extrabold text-[#38BDF8]">${tr('主考官・狐安（隱匿權能）', 'Examiner · Hu-an (Veiled Authority)', '試験官・こあん（秘めた権能）')}</div>
                                    <p class="text-xs text-slate-200 leading-relaxed">
                                        ${tr(
                                            '「呼呼……別看我平常只是隻愛撒嬌的小狐狸，在『那位神明』留下的古老契約裡，只要你通過這場 10 題試煉，我便被允許動用一縷權能，替你撬開更高一層的世界境界！準備好迎接突破了嗎？」',
                                            '"Hehe... Don’t let my fluffy ears fool you! Under an ancient pact tied to the Deity above, once you pass these 10 trials, I’m permitted to invoke a sliver of authority to elevate your World Level!"',
                                            '「ふふ……普段はただの案内役に見えるけど、『あの神様』との古い契約により、この10問の試練を超えた旅人には、こあんの秘めた権能で上位の世界を開いてあげられるんだ！」'
                                        )}
                                    </p>
                                </div>
                            </div>
                            <div class="p-3.5 rounded-2xl bg-[#0B0E17] border border-white/10 text-xs text-slate-300 space-y-1">
                                <div>${tr('• 考試規則：共 10 題綜合單字，答對 8 題以上即刻晉升世界等級', '• Rules: 10 vocabulary questions, score 8/10+ to ascend', '• ルール：全10問、8問以上正解で世界ランク昇格')}</div>
                                <div>${tr('• 突破獎勵：次亞石 ×160 ＋ 緋焰百面鈴 ×1 ＋ 隨機認可一件新量子鎧', '• Rewards: 160 Ciya Stones + 1 Crimson Bell + Quantum Armor Recognition', '• 報酬：シア石×160＋緋炎百面鈴×1＋量子鎧認可')}</div>
                            </div>
                            <button type="button" id="lzhW3dStartAscendBtn" ${maxed ? 'disabled' : ''}
                                class="w-full py-3 rounded-2xl text-xs font-extrabold transition ${maxed ? 'bg-white/10 text-slate-400' : 'bg-[#0A84FF] hover:bg-[#0070E0] text-white cursor-pointer shadow-lg'}">
                                ${maxed ? tr('已達最高世界等級 WL.9', 'Max World Level 9 Reached', '最大世界ランク WL.9 到達') : tr(`開始 WL.${curWL} → WL.${nextWL} 突破考試`, `Begin WL.${curWL} → WL.${nextWL} Exam`, `WL.${curWL}→${nextWL} 突破試験を開始`)}
                            </button>
                        ` : (exam.finished ? `
                            <div class="text-center space-y-4">
                                <div class="text-xs font-bold tracking-wider uppercase ${exam.passed ? 'text-emerald-400' : 'text-rose-400'}">${exam.passed ? tr('權能共鳴・突破成功', 'ASCENSION PASSED', '突破成功') : tr('試煉未達標', 'TRY AGAIN', '再挑戦')}</div>
                                <div class="text-3xl font-black text-white">${exam.correct} / ${exam.questions.length}</div>
                                <p class="text-xs text-slate-300 leading-relaxed">
                                    ${exam.passed
                                        ? tr(`狐安輕點星塵，你周遭的世界境界躍升至 WL.${save.worldLevel}！獎勵已直接發放至背包與錢包。`, `Hu-an channels celestial authority—World Level ascended to WL.${save.worldLevel}!`, `こあんの権能が響き渡り、世界ランクが WL.${save.worldLevel} へ昇格した！`)
                                        : tr('狐安拍了拍你的肩膀：「沒關係，複習完錯題再來找我開考，我隨時都在神殿等你！」', 'Hu-an smiles warmly: "Review your words and come challenge me again anytime!"', 'こあん：「大丈夫！復習したらまたいつでも神殿に来てね！」')}
                                </p>
                                <button type="button" id="lzhW3dAscendDoneBtn" class="px-6 py-2.5 rounded-2xl bg-[#0A84FF] text-white text-xs font-extrabold cursor-pointer">${tr('返回大世界', 'Return to World', 'ワールドへ戻る')}</button>
                            </div>
                        ` : `
                            <div class="space-y-4">
                                <div class="flex items-center justify-between text-xs font-bold">
                                    <span class="text-[#38BDF8]">${tr(`突破試煉 第 ${exam.idx + 1} / ${exam.questions.length} 題`, `Trial Q ${exam.idx + 1} / ${exam.questions.length}`, `突破試練 第 ${exam.idx + 1} / ${exam.questions.length} 問`)}</span>
                                    <span class="font-mono text-emerald-300">${tr(`已答對 ${exam.correct}`, `Correct: ${exam.correct}`, `正解 ${exam.correct}`)}</span>
                                </div>
                                <div class="h-1.5 rounded-full bg-white/10 overflow-hidden"><div class="h-full bg-[#0A84FF] transition-all" style="width:${Math.round((exam.idx / exam.questions.length) * 100)}%"></div></div>
                                <div class="text-3xl font-black text-center text-white py-3">${esc(exam.questions[exam.idx].word)}</div>
                                <div class="grid grid-cols-1 gap-2">
                                    ${exam.questions[exam.idx].options.map((opt, idx) => `
                                        <button type="button" data-ascend-opt="${idx}" class="p-3.5 rounded-xl bg-white/10 hover:bg-[#0A84FF] text-white text-sm font-bold text-left cursor-pointer transition">${esc(opt)}</button>
                                    `).join('')}
                                </div>
                            </div>
                        `)}
                    </div>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 7. 世界觀寓言書籍圖鑑（讀取 data/world3d/books.json）
    // =========================================================================

    function renderBooksCodexHtml(ctx) {
        const wd = MODS.WorldData;
        const books = wd && typeof wd.getBooks === 'function' ? wd.getBooks() : [];
        const pick = (o) => (wd ? wd.pickLang(o) : (o && (o[getUiLang()] || o['zh-TW'])) || '');
        const selBook = books.find((b) => b.id === ctx.selectedBookId) || books[0] || null;
        const chIdx = Math.max(0, Math.min((selBook?.chapters?.length || 1) - 1, Number(ctx.selectedChapterIdx) || 0));
        const curChap = selBook && Array.isArray(selBook.chapters) ? selBook.chapters[chIdx] : null;

        return `
            <div class="w-full h-full flex flex-col bg-[#0B0E17]/95 text-white select-none overflow-hidden">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-[#0A84FF]/20 text-[#0A84FF] flex items-center justify-center">${SYS_SVG.book}</span>
                        <div>
                            <div class="text-sm font-extrabold">${tr('異界書籍圖鑑・寓言典藏', 'Realm Book Codex · Fables', '異界書籍図鑑・寓話コレクション')}</div>
                            <div class="text-[10.5px] text-slate-400">${tr(`收錄 ${books.length} 冊世界觀寓言典籍`, `${books.length} worldview fable volumes collected`, `世界観寓話 全${books.length}冊収録`)}</div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dBooksCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${SYS_SVG.close}</button>
                </header>

                <div class="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[280px_1fr] overflow-hidden">
                    <aside class="border-b sm:border-b-0 sm:border-r border-white/10 bg-[#101421] overflow-y-auto p-3.5 space-y-2.5">
                        ${books.map((b) => {
                            const active = selBook && b.id === selBook.id;
                            return `
                                <button type="button" data-book-pick="${esc(b.id)}"
                                    class="w-full p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${active ? 'bg-[#0A84FF]/15 border-[#0A84FF]' : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'}">
                                    <span class="w-1.5 self-stretch rounded-full shrink-0" style="background:${b.accent || '#0A84FF'};"></span>
                                    <div class="min-w-0">
                                        <div class="text-[10px] font-bold text-slate-400">${esc(pick(b.category))}</div>
                                        <div class="text-xs font-extrabold text-white mt-0.5">${esc(pick(b.title))}</div>
                                        <div class="text-[10.5px] text-slate-400 mt-0.5 line-clamp-1">${esc(pick(b.subtitle))}</div>
                                    </div>
                                </button>
                            `;
                        }).join('')}
                    </aside>

                    <main class="p-5 sm:p-8 overflow-y-auto">
                        ${selBook && curChap ? `
                            <div class="max-w-2xl mx-auto space-y-5">
                                <div class="space-y-1 border-b border-white/10 pb-4">
                                    <div class="text-[11px] font-bold tracking-wider" style="color:${selBook.accent || '#38BDF8'};">${esc(pick(selBook.category))}</div>
                                    <h2 class="text-2xl font-black text-white">${esc(pick(selBook.title))}</h2>
                                    <div class="text-xs text-slate-400">${esc(pick(selBook.subtitle))}</div>
                                </div>
                                ${selBook.chapters.length > 1 ? `
                                    <div class="flex flex-wrap gap-2">
                                        ${selBook.chapters.map((ch, idx) => `
                                            <button type="button" data-book-chap="${idx}"
                                                class="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${idx === chIdx ? 'bg-[#0A84FF] text-white' : 'bg-white/10 text-slate-300 hover:bg-white/15'}">
                                                ${esc(pick(ch.title))}
                                            </button>
                                        `).join('')}
                                    </div>
                                ` : ''}
                                <article class="p-6 rounded-3xl bg-[#141926] border border-white/10 space-y-3 shadow-xl">
                                    <h3 class="text-sm font-extrabold text-sky-300">${esc(pick(curChap.title))}</h3>
                                    <p class="text-sm text-slate-200 leading-8 whitespace-pre-line">${esc(pick(curChap.body))}</p>
                                </article>
                            </div>
                        ` : `<div class="text-center text-slate-500 mt-20">${tr('尚無收錄典籍', 'No books loaded', '書籍データなし')}</div>`}
                    </main>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 8. 個人名片、自訂名稱、名片橫幅、自訂角色頭像與展示角色編輯頁
    // =========================================================================

    function renderProfileCustomizeHtml(ctx) {
        const { save, charPool } = ctx;
        const meta = getPlayerCardMeta(save);
        const banners = getAvailableBanners();
        const ownedIds = (Array.isArray(save.ownedChars) ? save.ownedChars : []).filter((id) => charPool.some((c) => c.id === id));
        const showcaseSet = new Set(meta.showcaseCharIds || []);
        const wd = MODS.WorldData;

        return `
            <div class="w-full h-full flex flex-col bg-[#0B0E17]/95 text-white select-none overflow-hidden">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-[#0A84FF]/20 text-[#0A84FF] flex items-center justify-center">${SYS_SVG.edit}</span>
                        <div>
                            <div class="text-sm font-extrabold">${tr('旅者名片・自訂名稱、橫幅、角色頭像與展示櫥窗', 'Traveler Card · Name, Banner, Avatar & Showcase', '旅人プロフィール設定')}</div>
                            <div class="text-[10.5px] text-slate-400">UID ${meta.numericUid} · ${tr('與主程式個人檔案雙向即時同步', 'Synced with main app Profile', 'メインプロフィールと双方向同期')}</div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dProfCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${SYS_SVG.close}</button>
                </header>

                <div class="flex-1 min-h-0 overflow-y-auto p-5 max-w-3xl w-full mx-auto space-y-5">
                    <!-- 即時名片預覽 -->
                    <div class="p-5 rounded-3xl border border-white/15 shadow-2xl flex items-center gap-4" style="background:${meta.bannerCss};">
                        <img src="${esc(meta.avatarUrl)}" class="w-16 h-16 rounded-full object-cover object-top border-2 border-white/85 bg-slate-900 shrink-0">
                        <div class="min-w-0 flex-1">
                            <div class="text-lg font-black text-white truncate drop-shadow">${esc(meta.name)}</div>
                            <div class="text-xs font-mono text-white/85">UID ${meta.numericUid} · WL.${save.worldLevel || 1}</div>
                            ${meta.signature ? `<div class="text-xs text-white/80 mt-1 truncate">${esc(meta.signature)}</div>` : ''}
                        </div>
                    </div>

                    <!-- 名稱與簽名 -->
                    <section class="p-4 rounded-2xl bg-[#141926] border border-white/10 space-y-3">
                        <div class="text-xs font-bold text-slate-400">${tr('自訂名稱與旅者簽名', 'Display Name & Signature', '表示名・自己紹介')}</div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input id="lzhW3dProfNameInput" type="text" maxlength="20" value="${esc(meta.name)}" placeholder="${tr('輸入自訂暱稱...', 'Enter nickname...', 'ニックネーム入力...')}"
                                class="px-3.5 py-2.5 rounded-xl bg-[#0B0E17] border border-white/15 text-xs font-bold text-white outline-none focus:border-[#0A84FF]">
                            <input id="lzhW3dProfSigInput" type="text" maxlength="40" value="${esc(meta.signature)}" placeholder="${tr('輸入名片簽名（選填）...', 'Signature (optional)...', 'ひとこと（任意）...')}"
                                class="px-3.5 py-2.5 rounded-xl bg-[#0B0E17] border border-white/15 text-xs font-semibold text-white outline-none focus:border-[#0A84FF]">
                        </div>
                        <div class="flex justify-end">
                            <button type="button" id="lzhW3dProfSaveTextBtn" class="px-4 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-extrabold cursor-pointer">${tr('儲存名稱與簽名', 'Save Name', '名前を保存')}</button>
                        </div>
                    </section>

                    <!-- 自訂角色頭像（同步主程式，含一鍵恢復帳號原本頭像） -->
                    <section class="p-4 rounded-2xl bg-[#141926] border border-white/10 space-y-3">
                        <div class="text-xs font-bold text-slate-400">${tr('自訂頭像（換成指定角色立繪或恢復帳號原頭像）', 'Custom Character Avatar or Restore Account Avatar', 'キャラクターアイコン／元のアイコンに戻す')}</div>
                        <div class="flex flex-wrap gap-2.5">
                            ${CHARACTER_AVATAR_PRESETS.map((av) => {
                                const active = meta.hasCustomCharAvatar && meta.avatarUrl === av.url;
                                return `
                                    <button type="button" data-prof-avatar="${esc(av.url)}"
                                        class="px-3 py-2 rounded-2xl border flex items-center gap-2 text-xs font-bold cursor-pointer transition ${active ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#0B0E17] border-white/10 text-slate-300 hover:bg-white/10'}">
                                        <img src="${esc(av.url)}" class="w-8 h-8 rounded-full object-cover object-top bg-slate-900">
                                        <span>${esc(av.name[getUiLang()] || av.name['zh-TW'])}</span>
                                    </button>
                                `;
                            }).join('')}
                            <button type="button" data-prof-avatar=""
                                class="px-3 py-2 rounded-2xl border flex items-center gap-2 text-xs font-bold cursor-pointer transition ${!meta.hasCustomCharAvatar ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#0B0E17] border-white/15 text-slate-200 hover:bg-white/10'}">
                                <img src="${esc(meta.origAccountAvatar)}" class="w-8 h-8 rounded-full object-cover bg-slate-800">
                                <span>${tr('恢復原本頭像', 'Restore Original Avatar', '元のアイコンに戻す')}</span>
                            </button>
                        </div>
                    </section>

                    <!-- 名片橫幅（整合主程式外觀庫） -->
                    <section class="p-4 rounded-2xl bg-[#141926] border border-white/10 space-y-3">
                        <div class="text-xs font-bold text-slate-400">${tr('名片背景橫幅（與主程式個人檔案同步）', 'Profile Banner (Synced with Main App)', '名刺バナー（メインと同期）')}</div>
                        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            ${banners.slice(0, 8).map((b) => {
                                const active = meta.bannerId === b.id;
                                const bg = getBannerCssById(b.id);
                                return `
                                    <button type="button" data-prof-banner="${esc(b.id)}"
                                        class="h-14 rounded-xl border-2 p-2 flex items-end text-left cursor-pointer transition ${active ? 'border-white scale-[1.02] shadow-lg' : 'border-white/15 opacity-80 hover:opacity-100'}"
                                        style="background:${bg};">
                                        <span class="text-[10.5px] font-extrabold text-white drop-shadow truncate">${esc(b.name || b.id)}</span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </section>

                    <!-- 角色展示櫥窗 -->
                    <section class="p-4 rounded-2xl bg-[#141926] border border-white/10 space-y-3">
                        <div class="text-xs font-bold text-slate-400">${tr('名片展示角色櫥窗（點擊切換顯示，上限 8 位）', 'Character Showcase (Max 8)', 'キャラクター展覧（最大8名）')}</div>
                        <div class="flex flex-wrap gap-2">
                            ${ownedIds.map((cid) => {
                                const c = charPool.find((x) => x.id === cid);
                                if (!c) return '';
                                const cp = wd ? wd.getCharacterProfile(cid) : null;
                                const cName = (cp && wd) ? wd.pickLang(cp.name, c.name) : c.name;
                                const on = showcaseSet.has(cid);
                                return `
                                    <button type="button" data-prof-showcase="${esc(cid)}"
                                        class="px-3 py-2 rounded-xl border flex items-center gap-2 text-xs font-bold cursor-pointer transition ${on ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#0B0E17] border-white/10 text-slate-400'}">
                                        ${cp?.portrait ? `<img src="${esc(cp.portrait)}" class="w-6 h-6 rounded-full object-cover object-top">` : ''}
                                        <span>${esc(cName)}</span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </section>
                </div>
            </div>
        `;
    }

    MODS.WorldSystems = {
        SYS_SVG,
        MAP_WAYPOINTS,
        COOK_RECIPES,
        CHARACTER_AVATAR_PRESETS,
        computeNumericUid,
        isCharacterPresetAvatar,
        resolveOriginalAccountAvatar,
        backupOriginalAccountAvatarIfNeeded,
        getPlayerCardMeta,
        saveProfileCustomization,
        getAvailableBanners,
        getBannerCssById,
        renderWorldMapHtml,
        loadMailLocalState,
        syncWorldMailFromCloud,
        sendAdminWorldMail,
        getUnreadMailCount,
        claimMailRewards,
        renderMailboxHtml,
        todayDateKey,
        getDailySupplyMilestones,
        renderDailySupplyHtml,
        renderCookingHtml,
        renderWorldAscensionExamHtml,
        renderBooksCodexHtml,
        renderProfileCustomizeHtml
    };
})(typeof window !== 'undefined' ? window : globalThis);

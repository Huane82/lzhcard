/**
 * LZHCard v16.0.0 — 原神風 3D 冒險大世界主入口 (js/world-3d.js)
 * 統籌調度 Engine / MapVillage / CharacterLoader / Controller / HudUI 五大模組，
 * 支援紅蓮 悸火（Guren Kika）與全 8 位 CC0 角色高精度 GLB 模型、無敵幀閃避、自由空揮三連招與高中低畫質切換。
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'world3dModal';
    const SAVE_KEY = 'lzh_world3d_v15_1_save';
    const VIP_KOHAKU_OWNERS = new Set(['tomlin980415@gmail.com']);

    const MODS = global.LZHWorld3DModules || {};

    function normalizeQuality(q) {
        if (MODS.Engine && typeof MODS.Engine.normalizeQuality === 'function') {
            return MODS.Engine.normalizeQuality(q);
        }
        const s = String(q || 'high').toLowerCase();
        if (s === 'low') return 'low';
        if (s === 'mid' || s === 'medium') return 'medium';
        return 'high';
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
        const lang = getUiLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    function getCharPool() {
        return (MODS.CharacterLoader && MODS.CharacterLoader.CHAR_POOL) || [
            { id: 'traveler_female', name: '旅者・月（女主角）', rarity: 4, element: '星光', starter: true, atkBonus: 1.0, speedBonus: 1.0, skillName: '星辰斬擊' },
            { id: 'traveler_male', name: '旅者・星（男主角）', rarity: 4, element: '蒼穹', starter: true, atkBonus: 1.0, speedBonus: 1.0, skillName: '蒼穹突刺' },
            { id: 'kohaku_hanabi', name: '紅蓮 悸火', rarity: 5, element: '花火', starter: false, limited: true, atkBonus: 1.48, speedBonus: 1.16, skillName: '五芒花火・狐舞' }
        ];
    }

    function getWeaponPool() {
        return (MODS.CharacterLoader && MODS.CharacterLoader.WEAPON_POOL) || [
            { id: 'starter_sword', name: '旅者鐵劍', rarity: 3, atkAdd: 0, starter: true }
        ];
    }

    const STARTER_IDS = new Set(['traveler_female', 'traveler_male']);

    function getOtherStarterId(starterId) {
        if (starterId === 'traveler_female') return 'traveler_male';
        if (starterId === 'traveler_male') return 'traveler_female';
        return '';
    }

    function getPerUidStarterKey() {
        const uid = String((global.userData && global.userData.uid) || '').trim();
        return uid ? `lzh_world3d_starter_${uid}` : '';
    }

    function defaultSave() {
        const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent || '');
        return {
            pickedStarter: false,
            starterCharId: '',
            equippedCharId: '',
            equippedWeaponId: 'starter_sword',
            ownedChars: [],
            ownedWeapons: ['starter_sword'],
            examCombatMode: false,
            pityLimited5: 0,
            pityLimited4: 0,
            pityStandard5: 0,
            pityStandard4: 0,
            guaranteedUpLimited: false,
            charConstellations: {},
            charLevels: {},
            weaponLevels: { starter_sword: 1 },
            wishHistory: [],
            pity4: 0,
            pity5: 0,
            totalWishes: 0,
            quality: isMobile ? 'medium' : 'high',
            camSensitivity: 1.0
        };
    }

    function sanitizeStarterLock(s) {
        if (!s || typeof s !== 'object') return s;
        if (!Array.isArray(s.ownedChars)) s.ownedChars = [];
        try {
            const uidKey = getPerUidStarterKey();
            const backupStarter = uidKey ? localStorage.getItem(uidKey) : '';
            if (backupStarter && STARTER_IDS.has(backupStarter) && !s.starterCharId) {
                s.starterCharId = backupStarter;
                s.pickedStarter = true;
            }
        } catch (_) {}

        // 向下相容舊版已選角存檔：推斷原本選擇的單一主角，並移除未被選中的另一名初始主角
        if (!s.starterCharId && s.pickedStarter) {
            if (STARTER_IDS.has(s.equippedCharId)) {
                s.starterCharId = s.equippedCharId;
            } else {
                const onlyStarter = s.ownedChars.filter((id) => STARTER_IDS.has(id));
                s.starterCharId = onlyStarter.length === 1 ? onlyStarter[0] : 'traveler_female';
            }
        }

        if (STARTER_IDS.has(s.starterCharId)) {
            s.pickedStarter = true;
            const other = getOtherStarterId(s.starterCharId);
            const cleaned = [];
            const seen = new Set();
            cleaned.push(s.starterCharId);
            seen.add(s.starterCharId);
            for (const id of s.ownedChars) {
                if (!id || id === other || seen.has(id)) continue;
                cleaned.push(id);
                seen.add(id);
            }
            s.ownedChars = cleaned;
            if (!s.equippedCharId || s.equippedCharId === other || !s.ownedChars.includes(s.equippedCharId)) {
                s.equippedCharId = s.starterCharId;
            }
            if (!s.charLevels) s.charLevels = {};
            if (!s.charLevels[s.starterCharId]) s.charLevels[s.starterCharId] = 1;
            try {
                const uidKey = getPerUidStarterKey();
                if (uidKey) localStorage.setItem(uidKey, s.starterCharId);
            } catch (_) {}
        } else {
            s.pickedStarter = false;
            s.starterCharId = '';
            s.ownedChars = s.ownedChars.filter((id) => !STARTER_IDS.has(id));
        }
        return s;
    }

    function loadSave() {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (raw) {
                const parsedRaw = JSON.parse(raw);
                const def = defaultSave();
                const parsed = {
                    ...def,
                    ...parsedRaw,
                    charConstellations: { ...def.charConstellations, ...(parsedRaw.charConstellations || {}) },
                    charLevels: { ...def.charLevels, ...(parsedRaw.charLevels || {}) },
                    weaponLevels: { ...def.weaponLevels, ...(parsedRaw.weaponLevels || {}) },
                    wishHistory: Array.isArray(parsedRaw.wishHistory) ? parsedRaw.wishHistory.slice(0, 300) : []
                };
                if (!parsedRaw.pityStandard5 && parsedRaw.pity5) parsed.pityStandard5 = parsed.pity5;
                parsed.quality = normalizeQuality(parsed.quality);
                return sanitizeStarterLock(parsed);
            }
        } catch (_) {}
        return sanitizeStarterLock(defaultSave());
    }

    let save = loadSave();
    let cloudSyncInFlight = false;

    let engine = null;
    let mapData = null;
    let playerRig = null;
    let huanGuide = null;
    let controller = null;
    let animFrameId = null;
    let cleanupFns = [];
    let noticeTimer = null;
    let subPanel = '';
    let combatState = null;
    let lastWishResults = null;
    let lastByproducts = null;
    let activeWishPool = 'limited';
    let showWishHistory = false;
    let wishHistoryFilter = 'all';
    let wishHistoryPage = 1;
    let pendingWishConvert = null;
    let portraitDismissed = false;
    let resizeBound = false;
    let rigBuildSeq = 0;
    let worldBootSeq = 0;
    let lastKnownPlayerPos = null;
    let lastKnownPlayerRotY = Math.PI;
    let nearestInteractable = null;
    let lastPortalTriggerAt = 0;
    let examState = null;
    let examTickTimer = null;
    let landscapeSettleTimers = [];
    let vvResizeHandler = null;
    let cloudSyncPromise = null;

    const worldStats = { hp: 120, maxHp: 120, defeated: 0, crystals: 0, coinsEarned: 0 };

    /**
     * 確認帳號特殊權限（tomlin980415@gmail.com 永久擁有「紅蓮 悸火」3D 模型，且絕不強制覆蓋原本裝備角色）
     */
    function ensureVipAccountGrantsLocal() {
        try {
            const email = String((global.userData && global.userData.email) || '').trim().toLowerCase();
            if (!email || !VIP_KOHAKU_OWNERS.has(email)) return false;
            if (!Array.isArray(save.ownedChars)) save.ownedChars = [];
            if (!save.ownedChars.includes('kohaku_hanabi')) {
                save.ownedChars.push('kohaku_hanabi');
                sanitizeStarterLock(save);
                localStorage.setItem(SAVE_KEY, JSON.stringify(save));
                return true;
            }
        } catch (_) {}
        return false;
    }

    async function syncWorld3dWithCloud() {
        if (cloudSyncPromise) return cloudSyncPromise;
        const uid = String((global.userData && global.userData.uid) || '').trim();
        const email = String((global.userData && global.userData.email) || '').trim().toLowerCase();
        if (!email && !uid) return;
        cloudSyncInFlight = true;
        cloudSyncPromise = (async () => {
            try {
                if (uid && typeof global.db !== 'undefined' && global.db && typeof global.db.collection === 'function') {
                    try {
                        const snap = await global.db.collection('users').doc(uid).get();
                        const uDoc = snap && snap.exists ? (snap.data() || {}) : null;
                        const fsStarter = uDoc && uDoc.world3dStarter && STARTER_IDS.has(uDoc.world3dStarter) ? uDoc.world3dStarter : '';
                        if (fsStarter && !save.starterCharId) {
                            save.starterCharId = fsStarter;
                            save.pickedStarter = true;
                        }
                    } catch (_) {}
                }
                if (global.LzhApi && typeof global.LzhApi.request === 'function') {
                    const res = await global.LzhApi.request('/v1/v15/world3d', { method: 'GET' });
                    if (res && res.ok && res.world3d) {
                        const w = res.world3d;
                        const remoteOwned = Array.isArray(w.ownedChars) ? w.ownedChars : [];
                        const remoteStarter = STARTER_IDS.has(w.starterCharId)
                            ? w.starterCharId
                            : (STARTER_IDS.has(w.equippedCharId)
                                ? w.equippedCharId
                                : (remoteOwned.filter((id) => STARTER_IDS.has(id)).length === 1 ? remoteOwned.find((id) => STARTER_IDS.has(id)) : ''));
                        if (!save.starterCharId && remoteStarter) {
                            save.starterCharId = remoteStarter;
                            save.pickedStarter = true;
                        }
                        const mergedChars = new Set([...(save.ownedChars || []), ...remoteOwned]);
                        const mergedWeapons = new Set([...(save.ownedWeapons || []), ...(Array.isArray(w.ownedWeapons) ? w.ownedWeapons : [])]);
                        save.ownedChars = Array.from(mergedChars);
                        save.ownedWeapons = Array.from(mergedWeapons);
                        if (!save.equippedCharId && w.equippedCharId) save.equippedCharId = w.equippedCharId;
                        if (!save.equippedWeaponId && w.equippedWeaponId) save.equippedWeaponId = w.equippedWeaponId;
                    }
                }
                ensureVipAccountGrantsLocal();
                sanitizeStarterLock(save);
                try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
            } catch (_) {
            } finally {
                cloudSyncInFlight = false;
                cloudSyncPromise = null;
            }
        })();
        return cloudSyncPromise;
    }

    function persistSave() {
        ensureVipAccountGrantsLocal();
        sanitizeStarterLock(save);
        save.quality = normalizeQuality(save.quality);
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
        const uid = String((global.userData && global.userData.uid) || '').trim();
        if (uid && save.starterCharId && typeof global.db !== 'undefined' && global.db && typeof global.db.collection === 'function') {
            global.db.collection('users').doc(uid).set({ world3dStarter: save.starterCharId }, { merge: true }).catch(() => {});
        }
        if (global.LzhApi && typeof global.LzhApi.request === 'function') {
            global.LzhApi.request('/v1/v15/world3d', {
                method: 'PATCH',
                body: {
                    pickedStarter: Boolean(save.pickedStarter),
                    starterCharId: save.starterCharId || '',
                    ownedChars: save.ownedChars,
                    ownedWeapons: save.ownedWeapons,
                    equippedCharId: save.equippedCharId,
                    equippedWeaponId: save.equippedWeaponId
                }
            }).catch(() => {});
        }
    }

    function getEquippedChar() {
        const pool = getCharPool();
        return pool.find((c) => c.id === save.equippedCharId) || pool[0];
    }

    function getEquippedWeapon() {
        const pool = getWeaponPool();
        return pool.find((w) => w.id === save.equippedWeaponId) || pool[0];
    }

    function getRealAbyssBossWords() {
        try {
            const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
            return list.filter((w) => w && w.word && w.meaning && (Number(w.lapses) || 0) >= 3);
        } catch (_) {
            return [];
        }
    }

    function isNativeCapacitorApp() {
        try {
            const cap = global.Capacitor;
            return Boolean(cap && (typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.isNative));
        } catch (_) {
            return false;
        }
    }

    function clearLandscapeSettleTimers() {
        while (landscapeSettleTimers.length > 0) {
            clearTimeout(landscapeSettleTimers.pop());
        }
    }

    function readAccurateViewportSize() {
        const vv = global.visualViewport;
        const w = Math.round((vv && vv.width) ? vv.width : (global.innerWidth || document.documentElement?.clientWidth || 800));
        const h = Math.round((vv && vv.height) ? vv.height : (global.innerHeight || document.documentElement?.clientHeight || 480));
        return { w: Math.max(240, w), h: Math.max(240, h) };
    }

    function lockLandscapeIfSupported() {
        clearLandscapeSettleTimers();
        const isNative = isNativeCapacitorApp();
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.SystemOverlay && typeof global.Capacitor.Plugins.SystemOverlay.setScreenOrientation === 'function') {
                global.Capacitor.Plugins.SystemOverlay.setScreenOrientation({ orientation: 'landscape' }).catch(() => {});
            }
        } catch (_) {}
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.IosScreenTranslate && typeof global.Capacitor.Plugins.IosScreenTranslate.setScreenOrientation === 'function') {
                global.Capacitor.Plugins.IosScreenTranslate.setScreenOrientation({ orientation: 'landscape' }).catch(() => {});
            }
        } catch (_) {}
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.ScreenOrientation && typeof global.Capacitor.Plugins.ScreenOrientation.lock === 'function') {
                global.Capacitor.Plugins.ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => {});
            }
        } catch (_) {}
        if (!isNative) {
            try {
                const docEl = document.documentElement;
                if (docEl && typeof docEl.requestFullscreen === 'function' && !document.fullscreenElement) {
                    const p = docEl.requestFullscreen();
                    if (p && typeof p.then === 'function') {
                        p.then(() => {
                            try {
                                if (global.screen && global.screen.orientation && typeof global.screen.orientation.lock === 'function') {
                                    global.screen.orientation.lock('landscape').catch(() => {});
                                }
                            } catch (_) {}
                        }).catch(() => {});
                    }
                }
            } catch (_) {}
            try {
                if (global.screen && global.screen.orientation && typeof global.screen.orientation.lock === 'function') {
                    global.screen.orientation.lock('landscape').catch(() => {});
                }
            } catch (_) {}
        }

        syncForcedLandscapeCss({ deferFallback: isNative });
        [60, 180, 380, 620].forEach((ms) => {
            landscapeSettleTimers.push(setTimeout(() => {
                syncForcedLandscapeCss({ deferFallback: isNative && ms < 360 });
            }, ms));
        });
    }

    function unlockOrientationIfSupported() {
        clearLandscapeSettleTimers();
        if (document.body) document.body.classList.remove('lzh-w3d-css-landscape');
        if (document.documentElement) {
            document.documentElement.style.removeProperty('--lzh-w3d-w');
            document.documentElement.style.removeProperty('--lzh-w3d-h');
        }
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.SystemOverlay && typeof global.Capacitor.Plugins.SystemOverlay.setScreenOrientation === 'function') {
                global.Capacitor.Plugins.SystemOverlay.setScreenOrientation({ orientation: 'unspecified' }).catch(() => {});
            }
        } catch (_) {}
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.IosScreenTranslate && typeof global.Capacitor.Plugins.IosScreenTranslate.setScreenOrientation === 'function') {
                global.Capacitor.Plugins.IosScreenTranslate.setScreenOrientation({ orientation: 'unspecified' }).catch(() => {});
            }
        } catch (_) {}
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.ScreenOrientation && typeof global.Capacitor.Plugins.ScreenOrientation.unlock === 'function') {
                global.Capacitor.Plugins.ScreenOrientation.unlock().catch(() => {});
            }
        } catch (_) {}
        try {
            if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
                document.exitFullscreen().catch(() => {});
            }
        } catch (_) {}
        try {
            if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
                global.screen.orientation.unlock();
            }
        } catch (_) {}
    }

    /**
     * v16.5.0：精準寫入 visualViewport 尺寸並僅於「真實直向且系統拒絕橫鎖」時才啟用 CSS 90° 橫向保底；
     * 裝置若已橫放（w >= h）絕對移除 CSS 旋轉並對齊畫布比例，徹底根治橫著進入跑版問題。
     */
    function syncForcedLandscapeCss(opts = {}) {
        const isOpen = Boolean(document.body && document.body.classList.contains('lzh-w3d-open'));
        const { w, h } = readAccurateViewportSize();
        if (document.documentElement && isOpen) {
            document.documentElement.style.setProperty('--lzh-w3d-w', `${w}px`);
            document.documentElement.style.setProperty('--lzh-w3d-h', `${h}px`);
        }
        const isCurrentlyPortrait = h > w + 24;
        const needCssRotate = Boolean(isOpen && !opts.deferFallback && isCurrentlyPortrait && Math.min(w, h) < 920);
        if (document.body) {
            document.body.classList.toggle('lzh-w3d-css-landscape', needCssRotate);
        }
        const ov = document.getElementById('lzhW3dPortraitOverlay');
        if (ov) {
            ov.classList.add('hidden');
            ov.classList.remove('flex');
        }
        if (engine && typeof engine.handleResize === 'function') {
            engine.handleResize();
        }
    }

    function updatePortraitOverlayVisibility() {
        syncForcedLandscapeCss();
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.dataset.lzhFsIgnore = '1';
        el.className = 'hidden fixed inset-0 z-[84] bg-black flex items-center justify-center overflow-hidden';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhWorld3dHost" class="w-full h-full"></div>`;
        document.body.appendChild(el);
        return el;
    }

    function renderStarterPicker() {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        const SVG = (MODS.HudUI && MODS.HudUI.SVG) || { user: '' };
        host.innerHTML = `
            <div class="w-full h-full flex items-center justify-center p-5 bg-gradient-to-b from-slate-900 via-[#0C192C] to-slate-950 text-white">
                <div class="max-w-xl w-full space-y-6 text-center">
                    <div class="space-y-2.5">
                        <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-sky-200 text-xs font-bold border border-white/20">
                            <img src="images/companions/fox_pet_happy.png" onerror="this.src='images/logo-fox.svg'" class="w-5 h-5 rounded-full object-cover">
                            <span>${tr('嚮導「狐安」將在你開啟左上角選單時現身指引', 'Guide Hu-an pops out when you open the top-left menu', 'ガイド「こあん」は左上のメニューを開くと現れるよ')}</span>
                        </div>
                        <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">${tr('踏入異世界新手村・選擇冒險者', 'Enter Starter Village · Choose Adventurer', '異世界はじまりの村・主人公を選択')}</h2>
                        <p class="text-xs text-slate-300">${tr('初始冒險者選定後將永久鎖定，僅會獲得您所選的這一位主角（不可切換為另一位初始角）；後續仍可透過祈願結識新夥伴。', 'Your starter choice is permanent and exclusive—only your chosen traveler joins your roster (cannot switch to the other starter).', '初期主人公は決定後に固定され、選んだ1名のみ獲得します（もう一方への切替不可）。')}</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button type="button" data-pick-starter="traveler_female" class="p-6 rounded-3xl bg-white/8 hover:bg-white/15 border border-white/18 hover:border-white/50 transition text-center space-y-3 cursor-pointer">
                            <div class="w-16 h-16 mx-auto rounded-full bg-white/15 flex items-center justify-center text-white shadow-lg">${SVG.user}</div>
                            <div class="text-lg font-bold">${tr('旅者・月（女主角）', 'Traveler Luna (Female)', '旅人・ルナ（女性）')}</div>
                            <div class="text-xs text-slate-300">${tr('星光斗篷・CC0 綁骨冒險者', 'Starlight Cloak · Rigged Adventurer', '星光マント・3D冒険者')}</div>
                        </button>
                        <button type="button" data-pick-starter="traveler_male" class="p-6 rounded-3xl bg-white/8 hover:bg-white/15 border border-white/18 hover:border-white/50 transition text-center space-y-3 cursor-pointer">
                            <div class="w-16 h-16 mx-auto rounded-full bg-white/15 flex items-center justify-center text-white shadow-lg">${SVG.user}</div>
                            <div class="text-lg font-bold">${tr('旅者・星（男主角）', 'Traveler Nova (Male)', '旅人・ノヴァ（男性）')}</div>
                            <div class="text-xs text-slate-300">${tr('蒼穹披風・CC0 綁骨冒險者', 'Azure Cloak · Rigged Adventurer', '蒼穹マント・3D冒険者')}</div>
                        </button>
                    </div>
                    <button type="button" onclick="LZHWorld3D.close()" class="text-xs text-slate-400 hover:text-white cursor-pointer">${tr('先返回專業刷卡', 'Back to Study Mode', '学習モードに戻る')}</button>
                </div>
            </div>
        `;
        host.querySelectorAll('[data-pick-starter]').forEach((b) => {
            b.onclick = () => {
                const picked = b.getAttribute('data-pick-starter') === 'traveler_male' ? 'traveler_male' : 'traveler_female';
                const other = getOtherStarterId(picked);
                save.starterCharId = picked;
                save.equippedCharId = picked;
                save.pickedStarter = true;
                save.ownedChars = [picked, ...(save.ownedChars || []).filter((id) => id !== picked && id !== other)];
                persistSave();
                bootWorldView();
            };
        });
    }

    function renderGateOrDownload() {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        const SVG = (MODS.HudUI && MODS.HudUI.SVG) || { box: '' };
        host.innerHTML = `
            <div class="w-full h-full flex items-center justify-center p-6 bg-slate-950 text-white">
                <div class="max-w-md p-6 rounded-3xl bg-[#1C1C1E] border border-white/10 text-center space-y-4">
                    <div class="w-16 h-16 mx-auto rounded-2xl bg-white/10 text-white flex items-center justify-center">${SVG.box}</div>
                    <h3 class="text-lg font-bold">${tr('下載 3D 大世界擴充資源包', 'Download 3D World Pack', '3Dワールドパックをダウンロード')}</h3>
                    <p class="text-xs text-slate-400 leading-relaxed">${tr('離線遊玩需先快取 3D 資源包，連線狀態下可直接進入。', 'Download once for offline play, or connect online to enter directly.', 'オフライン再生には初回キャッシュが必要です。')}</p>
                    <div class="flex gap-2 justify-center">
                        <button type="button" onclick="LZHWorld3D.close()" class="px-4 py-2.5 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">${tr('返回', 'Back', '戻る')}</button>
                        <button type="button" id="lzhW3dDlNow" class="px-5 py-2.5 rounded-xl apple-btn-primary text-xs font-bold cursor-pointer">${tr('立即下載進入', 'Download & Enter', 'ダウンロードして開始')}</button>
                    </div>
                </div>
            </div>
        `;
        const btn = document.getElementById('lzhW3dDlNow');
        if (btn) {
            btn.onclick = async () => {
                btn.disabled = true;
                btn.textContent = tr('資源包下載中...', 'Downloading...', 'ダウンロード中...');
                if (global.LZHOfflineResources) await global.LZHOfflineResources.downloadPack('world-3d-pack');
                if (!save.pickedStarter) renderStarterPicker();
                else bootWorldView();
            };
        }
    }

    function showWorldNotice(text) {
        const el = document.getElementById('lzhW3dNotice');
        if (!el) return;
        el.textContent = text;
        el.classList.remove('hidden');
        el.style.opacity = '1';
        if (noticeTimer) clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => {
            el.style.opacity = '0';
            setTimeout(() => {
                if (el.style.opacity === '0') el.classList.add('hidden');
            }, 320);
        }, 2200);
    }

    function updateWorldHud() {
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const SVG = (MODS.HudUI && MODS.HudUI.SVG) || { swordSm: '', coin: '', boss: '' };
        const cl = document.getElementById('lzhW3dCharLabel');
        const hl = document.getElementById('lzhW3dHpLabel');
        const hb = document.getElementById('lzhW3dHpBar');
        const wl = document.getElementById('lzhW3dWeaponLabel');
        const badge = document.getElementById('lzhW3dAbyssBadge');

        if (cl) cl.textContent = (ch.nameI18n && tr(ch.nameI18n['zh-TW'], ch.nameI18n.en, ch.nameI18n.ja)) || ch.name;
        if (hl) hl.textContent = String(worldStats.hp);
        if (hb) hb.style.width = `${Math.max(0, Math.round((worldStats.hp / worldStats.maxHp) * 100))}%`;
        if (wl) {
            wl.innerHTML = `<span class="inline-flex items-center gap-1">${SVG.swordSm}<span>${wp.name}</span></span><span class="opacity-45">·</span><span class="inline-flex items-center gap-0.5 font-mono">${SVG.coin}<span>${worldStats.coinsEarned}</span></span>`;
        }
        const abyssCount = getRealAbyssBossWords().length;
        if (badge) {
            if (abyssCount > 0) {
                badge.textContent = String(abyssCount);
                badge.classList.remove('hidden');
                badge.className = 'absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500/85 text-white text-[9px] font-bold flex items-center justify-center';
            } else {
                badge.classList.add('hidden');
            }
        }
    }

    function updateDynamicHudControls(hudState) {
        const wrap = document.getElementById('lzhW3dStaminaWrap');
        const arc = document.getElementById('lzhW3dStaminaArc');
        const climbBadge = document.getElementById('lzhW3dClimbBadge');
        if (wrap && arc) {
            const pct = Math.max(0, Math.min(1, hudState.stamina / hudState.maxStamina));
            if (pct >= 0.995 && !hudState.isClimbing) {
                wrap.classList.add('hidden');
            } else {
                wrap.classList.remove('hidden');
                arc.setAttribute('stroke-dashoffset', (87.96 * (1 - pct)).toFixed(2));
                arc.setAttribute('stroke', pct < 0.25 ? '#FCD34D' : '#FFFFFF');
            }
        }
        if (climbBadge) climbBadge.classList.toggle('hidden', !hudState.isClimbing);

        const sprintBtn = document.getElementById('lzhW3dSprintBtn');
        if (sprintBtn) {
            sprintBtn.style.boxShadow = hudState.isInvuln
                ? '0 0 0 3px rgba(255,255,255,0.85), 0 6px 22px rgba(15,23,42,0.22)'
                : '0 6px 22px rgba(15,23,42,0.22)';
        }

        const skillCd = document.getElementById('lzhW3dSkillCdText');
        const skillBtn = document.getElementById('lzhW3dSkillBtn');
        if (skillCd && skillBtn) {
            if (hudState.skillRemainSec > 0) {
                skillCd.textContent = String(hudState.skillRemainSec);
                skillCd.classList.remove('hidden');
                skillBtn.classList.remove('border-rose-200/55');
            } else {
                skillCd.classList.add('hidden');
                skillBtn.classList.add('border-rose-200/55');
            }
        }
    }

    function buildExamQuestionPool(scope = 'all') {
        const userList = Array.isArray(global.wordList) ? global.wordList.filter((w) => w && w.word && w.meaning) : [];
        let pool = [];
        if (scope === 'mistakes') {
            pool = userList.filter((w) => (Number(w.lapses) || 0) >= 1);
        } else if (scope === 'current') {
            const cat = (typeof global.currentCategory === 'string' && global.currentCategory && global.currentCategory !== 'ALL') ? global.currentCategory : '';
            pool = cat ? userList.filter((w) => w.category === cat) : userList;
        } else {
            pool = userList;
        }
        let allFallback = [];
        try {
            if (global.LZHDictionary && typeof global.LZHDictionary.getEntriesByTag === 'function') {
                allFallback = global.LZHDictionary.getEntriesByTag('gsat').map((e) => ({ word: e.word, meaning: e.meaning }));
            }
        } catch (_) {}
        if (allFallback.length < 8) {
            allFallback = [
                { word: 'resilient', meaning: '有韌性的；能迅速復原的' },
                { word: 'strategy', meaning: '策略；計謀' },
                { word: 'achieve', meaning: '達成；實現' },
                { word: 'curious', meaning: '好奇的' },
                { word: 'efficient', meaning: '有效率的' },
                { word: 'ambition', meaning: '野心；抱負' },
                { word: 'collaborate', meaning: '合作；協作' },
                { word: 'persistent', meaning: '堅持不懈的' },
                { word: 'comprehend', meaning: '理解；領會' },
                { word: 'dedicate', meaning: '奉獻；致力於' }
            ];
        }
        const base = pool.length >= 4
            ? pool.map((w) => ({ w: w.word, m: w.meaning, refCard: w }))
            : [...pool.map((w) => ({ w: w.word, m: w.meaning, refCard: w })), ...allFallback.map((e) => ({ w: e.word, m: e.meaning, refCard: null }))];
        const distractorPool = [...userList.map((w) => ({ w: w.word, m: w.meaning })), ...allFallback.map((e) => ({ w: e.word, m: e.meaning }))];
        return { base, distractorPool };
    }

    function pickVocabQuestion(isBoss, scope = 'all') {
        const { base, distractorPool } = buildExamQuestionPool(isBoss ? 'mistakes' : scope);
        const target = base[Math.floor(Math.random() * base.length)];
        const seenM = new Set([target.m]);
        const distractors = [];
        for (const cand of distractorPool.slice().sort(() => Math.random() - 0.5)) {
            if (cand.w !== target.w && cand.m && !seenM.has(cand.m)) {
                seenM.add(cand.m);
                distractors.push(cand.m);
                if (distractors.length >= 3) break;
            }
        }
        const options = [target.m, ...distractors].sort(() => Math.random() - 0.5);
        return { word: target.w, answer: target.m, options, refCard: target.refCard || null };
    }

    function speakExamWord(word) {
        const clean = String(word || '').trim();
        if (!clean) return;
        const speechLang = /[\u3040-\u30ff]/.test(clean) ? 'ja-JP' : (/[\u4e00-\u9faf]/.test(clean) ? 'zh-TW' : 'en-US');
        try {
            if (typeof global.speakWord === 'function') { global.speakWord(clean, speechLang); return; }
        } catch (_) {}
        try {
            if (typeof speechSynthesis !== 'undefined') {
                speechSynthesis.cancel();
                const u = new SpeechSynthesisUtterance(clean);
                u.lang = speechLang;
                u.rate = 0.95;
                speechSynthesis.speak(u);
            }
        } catch (_) {}
    }

    function stopExamTimer() {
        if (examTickTimer) {
            clearInterval(examTickTimer);
            examTickTimer = null;
        }
    }

    function openExamHall() {
        stopExamTimer();
        examState = {
            phase: 'setup',
            scope: 'all',
            mode: 'mixed',
            totalCount: 10,
            secPerQ: 20,
            questions: [],
            idx: 0,
            correctCount: 0,
            streak: 0,
            maxStreak: 0,
            mistakes: [],
            remainSec: 20,
            startedAt: 0,
            finishedElapsedSec: 0,
            lastFeedback: null
        };
        subPanel = 'exam';
        renderSubOverlay();
    }

    function startExamSession() {
        if (!examState) return;
        stopExamTimer();
        const { base, distractorPool } = buildExamQuestionPool(examState.scope);
        const shuffled = base.slice().sort(() => Math.random() - 0.5);
        const count = Math.max(5, Math.min(20, Number(examState.totalCount) || 10));
        const qs = [];
        for (let i = 0; i < count; i++) {
            const item = shuffled[i % shuffled.length];
            const seenM = new Set([item.m]);
            const dists = [];
            for (const c of distractorPool.slice().sort(() => Math.random() - 0.5)) {
                if (c.w !== item.w && c.m && !seenM.has(c.m)) {
                    seenM.add(c.m);
                    dists.push(c.m);
                    if (dists.length >= 3) break;
                }
            }
            const options = [item.m, ...dists].sort(() => Math.random() - 0.5);
            let qKind = examState.mode;
            if (qKind === 'mixed') {
                const kinds = ['choice', 'listening', 'spelling'];
                qKind = kinds[i % kinds.length];
            }
            qs.push({ word: item.w, answer: item.m, options, refCard: item.refCard || null, kind: qKind });
        }
        examState.phase = 'running';
        examState.questions = qs;
        examState.idx = 0;
        examState.correctCount = 0;
        examState.streak = 0;
        examState.maxStreak = 0;
        examState.mistakes = [];
        examState.startedAt = Date.now();
        examState.remainSec = examState.secPerQ;
        examState.lastFeedback = null;
        if (qs[0] && qs[0].kind === 'listening') speakExamWord(qs[0].word);
        if (examState.secPerQ > 0) {
            examTickTimer = setInterval(() => {
                if (!examState || examState.phase !== 'running') { stopExamTimer(); return; }
                examState.remainSec -= 1;
                const bar = document.getElementById('lzhW3dExamTimerText');
                if (bar) bar.textContent = `${Math.max(0, examState.remainSec)}s`;
                if (examState.remainSec <= 0) {
                    submitExamAnswer('', true);
                }
            }, 1000);
        }
        renderSubOverlay();
    }

    function submitExamAnswer(userAnswer, timedOut = false) {
        if (!examState || examState.phase !== 'running') return;
        const cur = examState.questions[examState.idx];
        if (!cur) return;
        const isSpelling = cur.kind === 'spelling';
        const isRight = !timedOut && (isSpelling
            ? String(userAnswer || '').trim().toLowerCase() === String(cur.word || '').trim().toLowerCase()
            : String(userAnswer || '') === String(cur.answer || ''));

        if (isRight) {
            examState.correctCount += 1;
            examState.streak += 1;
            examState.maxStreak = Math.max(examState.maxStreak, examState.streak);
            if (playerRig && typeof playerRig.spawnSlashArc === 'function') {
                const ch = getEquippedChar();
                playerRig.spawnSlashArc((examState.streak % 3) + 1, ch.accentHex || 0x38BDF8);
            }
            if (cur.refCard && Number(cur.refCard.lapses) > 0) {
                cur.refCard.lapses = Math.max(0, Number(cur.refCard.lapses) - 1);
                if (typeof global.saveStorage === 'function') global.saveStorage();
            }
            if (global.LZHGamification) global.LZHGamification.onCardReviewed(true);
            examState.lastFeedback = { ok: true, text: tr(`答對！${cur.word} = ${cur.answer}`, `Correct! ${cur.word} = ${cur.answer}`, `正解！${cur.word} = ${cur.answer}`) };
        } else {
            examState.streak = 0;
            examState.mistakes.push({ word: cur.word, answer: cur.answer });
            if (cur.refCard) {
                cur.refCard.lapses = (Number(cur.refCard.lapses) || 0) + 1;
                if (typeof global.saveStorage === 'function') global.saveStorage();
            }
            if (global.LZHGamification) global.LZHGamification.onCardReviewed(false);
            examState.lastFeedback = {
                ok: false,
                text: timedOut
                    ? tr(`逾時！正解：${cur.word}（${cur.answer}）`, `Time up! ${cur.word} (${cur.answer})`, `時間切れ！正解：${cur.word}（${cur.answer}）`)
                    : tr(`答錯！正解：${cur.word}（${cur.answer}）`, `Missed! ${cur.word} (${cur.answer})`, `不正解！正解：${cur.word}（${cur.answer}）`)
            };
        }

        examState.idx += 1;
        if (examState.idx >= examState.questions.length) {
            stopExamTimer();
            examState.phase = 'result';
            examState.finishedElapsedSec = Math.max(1, Math.round((Date.now() - examState.startedAt) / 1000));
            const acc = Math.round((examState.correctCount / Math.max(1, examState.questions.length)) * 100);
            const coins = Math.max(15, examState.correctCount * 12 + (acc >= 90 ? 40 : 0));
            const ciya = acc >= 80 ? 15 : (acc >= 60 ? 8 : 3);
            examState.rewardCoins = coins;
            examState.rewardCiya = ciya;
            worldStats.coinsEarned += coins;
            if (global.LZHGamification) {
                global.LZHGamification.addCoins(coins, `3D 大世界考試 (${acc}%)`);
                global.LZHGamification.addCurrency('ciyaStones', ciya, '3D 大世界考試結算');
            }
            if (playerRig && typeof playerRig.spawnSkillBurst === 'function') {
                const ch = getEquippedChar();
                playerRig.spawnSkillBurst(ch.accentHex || 0x38BDF8);
            }
            updateWorldHud();
            renderSubOverlay();
            return;
        }
        examState.remainSec = examState.secPerQ;
        const nextQ = examState.questions[examState.idx];
        if (nextQ && nextQ.kind === 'listening') speakExamWord(nextQ.word);
        renderSubOverlay();
    }

    function renderExamHallOverlay(box) {
        if (!examState) openExamHall();
        const SVG = (MODS.HudUI && MODS.HudUI.SVG) || { exam: '' };
        const st = examState;
        if (st.phase === 'setup') {
            box.innerHTML = `
                <div class="w-full max-w-lg p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
                    <div class="flex items-center justify-between gap-2">
                        <div class="text-base font-extrabold flex items-center gap-2 text-[#007AFF]">${SVG.exam}<span class="text-slate-900 dark:text-white">${tr('大世界知識試煉大廳・考試模式', 'World Exam Trial Hall', 'ワールド知識試練・試験モード')}</span></div>
                        <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">${tr('返回', 'Back', '戻る')}</button>
                    </div>
                    <div class="space-y-3 text-xs">
                        <div class="space-y-1.5">
                            <div class="font-bold text-slate-500">${tr('測驗題庫範圍', 'Word Scope', '出題範囲')}</div>
                            <div class="grid grid-cols-3 gap-2">
                                ${[['all', tr('全部字庫', 'All Words', 'すべて')], ['current', tr('當前分類', 'Current Deck', '現在の単語帳')], ['mistakes', tr('錯題特訓', 'Mistakes', '苦手単語')]].map(([k, lbl]) => `
                                    <button type="button" data-exam-scope="${k}" class="py-2 rounded-xl font-bold border cursor-pointer ${st.scope === k ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">${lbl}</button>
                                `).join('')}
                            </div>
                        </div>
                        <div class="space-y-1.5">
                            <div class="font-bold text-slate-500">${tr('測驗題型', 'Question Type', '出題形式')}</div>
                            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                ${[['mixed', tr('綜合模擬', 'Mixed', '総合')], ['choice', tr('釋義選擇', 'Multiple Choice', '4択')], ['listening', tr('聽音辨義', 'Listening', 'リスニング')], ['spelling', tr('拼字填空', 'Spelling', 'スペル')]].map(([k, lbl]) => `
                                    <button type="button" data-exam-mode="${k}" class="py-2 rounded-xl font-bold border cursor-pointer ${st.mode === k ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">${lbl}</button>
                                `).join('')}
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div class="space-y-1.5">
                                <div class="font-bold text-slate-500">${tr('考試題數', 'Questions', '問題数')}</div>
                                <div class="grid grid-cols-3 gap-1.5">
                                    ${[5, 10, 20].map((n) => `<button type="button" data-exam-cnt="${n}" class="py-2 rounded-xl font-bold border cursor-pointer ${st.totalCount === n ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">${n}</button>`).join('')}
                                </div>
                            </div>
                            <div class="space-y-1.5">
                                <div class="font-bold text-slate-500">${tr('單題限時', 'Timer / Q', '制限時間')}</div>
                                <div class="grid grid-cols-3 gap-1.5">
                                    ${[[15, '15s'], [25, '25s'], [0, tr('無限', 'None', '無制限')]].map(([sec, lbl]) => `<button type="button" data-exam-sec="${sec}" class="py-2 rounded-xl font-bold border cursor-pointer ${st.secPerQ === sec ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">${lbl}</button>`).join('')}
                                </div>
                            </div>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dExamStartBtn" class="w-full py-3 rounded-2xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-sm font-extrabold shadow-md cursor-pointer">${tr('立即開始考試試煉', 'Start Exam Trial', '試験を開始する')}</button>
                </div>
            `;
            box.querySelectorAll('[data-exam-scope]').forEach((b) => { b.onclick = () => { st.scope = b.getAttribute('data-exam-scope'); renderSubOverlay(); }; });
            box.querySelectorAll('[data-exam-mode]').forEach((b) => { b.onclick = () => { st.mode = b.getAttribute('data-exam-mode'); renderSubOverlay(); }; });
            box.querySelectorAll('[data-exam-cnt]').forEach((b) => { b.onclick = () => { st.totalCount = Number(b.getAttribute('data-exam-cnt')) || 10; renderSubOverlay(); }; });
            box.querySelectorAll('[data-exam-sec]').forEach((b) => { b.onclick = () => { st.secPerQ = Number(b.getAttribute('data-exam-sec')) || 0; renderSubOverlay(); }; });
            const startBtn = document.getElementById('lzhW3dExamStartBtn');
            if (startBtn) startBtn.onclick = startExamSession;
            const cBtn = document.getElementById('lzhW3dSubClose');
            if (cBtn) cBtn.onclick = closeSubPanel;
            return;
        }

        if (st.phase === 'running') {
            const cur = st.questions[st.idx];
            const pct = Math.round(((st.idx) / Math.max(1, st.questions.length)) * 100);
            const isSpelling = cur.kind === 'spelling';
            const isListen = cur.kind === 'listening';
            box.innerHTML = `
                <div class="w-full max-w-lg p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                    <div class="flex items-center justify-between text-xs font-bold">
                        <span class="text-[#007AFF]">${tr(`第 ${st.idx + 1} / ${st.questions.length} 題`, `Q ${st.idx + 1} / ${st.questions.length}`, `第 ${st.idx + 1} / ${st.questions.length} 問`)} · ${tr('連勝', 'Streak', '連続')} ${st.streak}</span>
                        <div class="flex items-center gap-2">
                            ${st.secPerQ > 0 ? `<span id="lzhW3dExamTimerText" class="px-2 py-0.5 rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400 font-mono">${st.remainSec}s</span>` : ''}
                            <button type="button" id="lzhW3dExamAbortBtn" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-600 dark:text-slate-300 cursor-pointer">${tr('結束', 'Quit', '終了')}</button>
                        </div>
                    </div>
                    <div class="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div class="h-full bg-[#007AFF] transition-all" style="width:${pct}%"></div></div>
                    ${st.lastFeedback ? `<div class="px-3 py-1.5 rounded-xl text-[11px] font-bold ${st.lastFeedback.ok ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'}">${st.lastFeedback.text}</div>` : ''}
                    <div class="text-center py-2 space-y-2">
                        <div class="text-[11px] font-bold text-slate-400">${isSpelling ? tr('依釋義拼出完整單字', 'Type the exact word for this meaning', '意味に合う単語を入力') : (isListen ? tr('聆聽發音並選出正確釋義', 'Listen & pick the right meaning', '音声を聞いて正しい意味を選択') : tr('選出最符合此單字的釋義', 'Choose the matching meaning', '正しい意味を選択'))}</div>
                        ${isSpelling
                            ? `<div class="text-xl font-extrabold text-slate-900 dark:text-white">${cur.answer}</div><div class="text-xs font-mono text-slate-400">${cur.word[0]}${' _'.repeat(Math.max(0, cur.word.length - 1))} (${cur.word.length})</div>`
                            : (isListen
                                ? `<button type="button" id="lzhW3dExamSpeakBtn" class="px-5 py-2.5 rounded-2xl bg-[#007AFF]/12 hover:bg-[#007AFF]/20 text-[#007AFF] text-sm font-bold cursor-pointer">${tr('播放發音', 'Play Audio', '音声再生')}</button>`
                                : `<div class="text-3xl font-black text-slate-900 dark:text-white">${cur.word}</div><button type="button" id="lzhW3dExamSpeakBtn" class="text-[11px] font-bold text-[#007AFF] hover:underline cursor-pointer">${tr('朗讀發音', 'Pronounce', '発音する')}</button>`)}
                    </div>
                    ${isSpelling ? `
                        <div class="flex gap-2">
                            <input id="lzhW3dExamSpellInput" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${tr('輸入英文或日文單字...', 'Type your answer...', '答えを入力...')}" class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-sm font-semibold outline-none">
                            <button type="button" id="lzhW3dExamSpellSubmit" class="px-4 py-2.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer">${tr('送出', 'Submit', '回答')}</button>
                        </div>
                    ` : `
                        <div class="grid grid-cols-1 gap-2">
                            ${cur.options.map((opt, idx) => `<button type="button" data-exam-opt="${idx}" class="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-sm font-semibold text-left transition cursor-pointer">${opt}</button>`).join('')}
                        </div>
                    `}
                </div>
            `;
            const spBtn = document.getElementById('lzhW3dExamSpeakBtn');
            if (spBtn) spBtn.onclick = () => speakExamWord(cur.word);
            const abBtn = document.getElementById('lzhW3dExamAbortBtn');
            if (abBtn) abBtn.onclick = () => { stopExamTimer(); closeSubPanel(); };
            if (isSpelling) {
                const inp = document.getElementById('lzhW3dExamSpellInput');
                const sub = document.getElementById('lzhW3dExamSpellSubmit');
                const go = () => submitExamAnswer(inp ? inp.value : '', false);
                if (sub) sub.onclick = go;
                if (inp) {
                    inp.focus();
                    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
                }
            } else {
                box.querySelectorAll('[data-exam-opt]').forEach((b) => {
                    b.onclick = () => submitExamAnswer(cur.options[Number(b.getAttribute('data-exam-opt'))], false);
                });
            }
            return;
        }

        const total = Math.max(1, st.questions.length);
        const acc = Math.round((st.correctCount / total) * 100);
        const rank = acc >= 95 ? 'S' : (acc >= 80 ? 'A' : (acc >= 60 ? 'B' : 'C'));
        box.innerHTML = `
            <div class="w-full max-w-lg p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                <div class="text-center space-y-1.5">
                    <div class="inline-flex w-16 h-16 rounded-2xl bg-[#007AFF]/12 text-[#007AFF] items-center justify-center text-3xl font-black">${rank}</div>
                    <div class="text-lg font-extrabold">${tr('大世界考試試煉結算', 'Exam Trial Complete', 'ワールド試験結果')}</div>
                    <div class="text-xs text-slate-500 dark:text-slate-400">${tr(`答對 ${st.correctCount} / ${total} 題（正確率 ${acc}%）· 最高連勝 ${st.maxStreak} · 耗時 ${st.finishedElapsedSec} 秒`, `${st.correctCount}/${total} (${acc}%) · Max Streak ${st.maxStreak} · ${st.finishedElapsedSec}s`, `${st.correctCount}/${total}問正解（${acc}%）・最大連続 ${st.maxStreak}・${st.finishedElapsedSec}秒`)}</div>
                    <div class="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-bold">
                        <span>+${st.rewardCoins || 0} ${tr('金幣', 'Coins', 'コイン')}</span>
                        <span>+${st.rewardCiya || 0} ${tr('次亞石', 'Ciya', 'シア石')}</span>
                    </div>
                </div>
                ${st.mistakes.length > 0 ? `
                    <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] space-y-1.5">
                        <div class="text-[11px] font-bold text-rose-500">${tr(`本次錯題複習（共 ${st.mistakes.length} 題，已同步 FSRS 錯題記錄）`, `Missed Words (${st.mistakes.length} — synced to FSRS)`, `間違えた単語（${st.mistakes.length}件・復習へ同期）`)}</div>
                        <div class="max-h-36 overflow-y-auto divide-y divide-black/5 dark:divide-white/10 text-xs">
                            ${st.mistakes.map((m) => `<div class="py-1.5 flex items-center justify-between gap-2"><span class="font-bold">${m.word}</span><span class="text-slate-500 dark:text-slate-300 truncate">${m.answer}</span></div>`).join('')}
                        </div>
                    </div>
                ` : `<div class="p-3 rounded-2xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold text-center">${tr('全題滿分通關，零失誤！', 'Flawless 100% score!', '全問正解・パーフェクト！')}</div>`}
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" id="lzhW3dExamRetryBtn" class="py-2.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer">${tr('再考一場', 'Exam Again', 'もう一度試験')}</button>
                    <button type="button" id="lzhW3dSubClose" class="py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">${tr('返回大世界', 'Back to World', 'ワールドへ戻る')}</button>
                </div>
            </div>
        `;
        const retryBtn = document.getElementById('lzhW3dExamRetryBtn');
        if (retryBtn) retryBtn.onclick = openExamHall;
        const cBtn = document.getElementById('lzhW3dSubClose');
        if (cBtn) cBtn.onclick = closeSubPanel;
    }

    function collectCrystalEntity(ent) {
        ent.alive = false;
        ent.mesh.visible = false;
        worldStats.crystals += 1;
        const bonus = (ent.baseY || 1.4) > 3 ? 80 : 40;
        worldStats.coinsEarned += bonus;
        const q = pickVocabQuestion(false);
        if (global.LZHGamification) {
            global.LZHGamification.addCoins(bonus, `採集${ent.name}：${q.word}`);
            global.LZHGamification.addCurrency('ciyaStones', 5);
        }
        showWorldNotice(tr(`「${q.word}（${q.answer}）」＋ ${bonus} 金幣 · ＋5 次亞石`, `"${q.word}" +${bonus} Coins · +5 Ciya`, `「${q.word}」＋${bonus}コイン・＋5シア石`));
        updateWorldHud();
    }

    function startCombat(entity) {
        const isExamCombo = Boolean(save.examCombatMode);
        const examTotal = entity.type === 'boss' ? 10 : 5;
        combatState = {
            entity,
            question: pickVocabQuestion(entity.type === 'boss'),
            startedAt: Date.now(),
            isExamCombo,
            examTotal,
            examDone: 0,
            examCorrect: 0,
            examMistakes: []
        };
        if (global.LZHCompanion) global.LZHCompanion.speakCue('battle_start');
        renderCombatOverlay();
    }

    function enterLibraryInterior(jumpNearCounter = false) {
        if (!mapData || !controller) return;
        lastPortalTriggerAt = Date.now();
        if (jumpNearCounter) {
            controller.teleportTo(-11.8, 6.5);
        } else {
            controller.teleportTo(-4.6, 6.5);
        }
        if (playerRig && playerRig.playerGroup) {
            playerRig.playerGroup.rotation.y = -Math.PI / 2;
        }
        showWorldNotice(tr('大圖書館雙開木門已敞開 · 直接走進去與館員艾琳對話即可讀書、買單字書與寫書', 'Grand Library doors swing open automatically—walk right in to talk to Librarian Irene!', '大図書館のドアが自動で開きます・そのまま歩いて司書カウンターへどうぞ'));
    }

    function exitLibraryInterior() {
        if (!mapData || !controller) return;
        lastPortalTriggerAt = Date.now();
        controller.teleportTo(-4.4, 6.5);
        if (playerRig && playerRig.playerGroup) {
            playerRig.playerGroup.rotation.y = Math.PI / 2;
        }
        showWorldNotice(tr('已步出大圖書館回到新手村廣場', 'Stepped outside to Starter Village Plaza', 'はじまりの村の広場へ戻りました'));
    }

    function handleInteractWithEntity(ent) {
        if (!ent) return false;
        if (ent.type === 'exam_npc') {
            openExamHall();
            return true;
        }
        if (ent.type === 'library_door') {
            enterLibraryInterior(false);
            return true;
        }
        if (ent.type === 'library_exit') {
            exitLibraryInterior();
            return true;
        }
        if (ent.type === 'library_npc') {
            if (global.LZHLibrary && typeof global.LZHLibrary.open === 'function') {
                global.LZHLibrary.open({ fromWorld3d: true, tab: 'browse' });
            } else {
                showWorldNotice(tr('圖書館模組載入中...', 'Loading library...', '図書館を読み込み中...'));
            }
            return true;
        }
        return false;
    }

    function handleAttackHitEntity(ent, comboStep) {
        if (!ent || !ent.alive) return;
        if (handleInteractWithEntity(ent)) return;
        if (ent.type === 'crystal') {
            collectCrystalEntity(ent);
            return;
        }
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const cLv = Math.max(1, Number((save.charLevels && save.charLevels[ch.id]) || 1));
        const wLv = Math.max(1, Number((save.weaponLevels && save.weaponLevels[wp.id]) || 1));
        const atkScale = (ch.atkBonus || 1) * (1 + (cLv - 1) * 0.06);
        const effWpAdd = (wp.atkAdd || 0) + (wLv - 1) * 3;
        const swingDmg = Math.round((14 + effWpAdd * 0.5) * atkScale * (comboStep === 3 ? 1.45 : 1.0));
        ent.hp = Math.max(0, ent.hp - swingDmg);
        if (ent.hp <= 0) {
            ent.alive = false;
            ent.mesh.visible = false;
            worldStats.defeated += 1;
            const reward = ent.type === 'boss' ? 180 : 60;
            worldStats.coinsEarned += reward;
            if (global.LZHGamification) {
                global.LZHGamification.addCoins(reward, `斬殺 ${ent.name}`);
                if (ent.type === 'boss') global.LZHGamification.addCurrency('ciyaStones', 20, '擊敗深淵首領');
            }
            showWorldNotice(ent.type === 'boss'
                ? tr(`擊敗 ${ent.name} ＋${reward} 金幣 · ＋20 次亞石`, `Defeated ${ent.name} +${reward} Coins · +20 Ciya`, `${ent.name}撃破 ＋${reward}コイン・＋20シア石`)
                : tr(`擊敗 ${ent.name} ＋${reward} 金幣`, `Defeated ${ent.name} +${reward}`, `${ent.name}を撃破 ＋${reward}`));
            updateWorldHud();
            return;
        }
        startCombat(ent);
    }

    function handleSkillHitEntity(ent) {
        if (!ent || !ent.alive) return;
        if (ent.type === 'crystal') {
            collectCrystalEntity(ent);
            return;
        }
        startCombat(ent);
    }

    function renderCombatOverlay() {
        const box = document.getElementById('lzhW3dCombatOverlay');
        if (!box) return;
        if (!combatState) {
            box.classList.add('hidden');
            return;
        }
        const SVG = (MODS.HudUI && MODS.HudUI.SVG) || { swordSm: '' };
        const ent = combatState.entity;
        const q = combatState.question;
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const enemyPct = Math.max(0, Math.round((ent.hp / ent.maxHp) * 100));
        const isExam = Boolean(combatState.isExamCombo);

        box.classList.remove('hidden');
        box.innerHTML = `
            <div class="w-full max-w-md p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4">
                <div class="flex items-center justify-between gap-2 text-xs font-bold">
                    <span class="text-rose-500 inline-flex items-center gap-1.5 truncate">${SVG.swordSm}<span>${ent.name}</span></span>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" id="lzhCombatModeSwitchBtn" class="px-2 py-0.5 rounded-lg text-[10.5px] font-bold cursor-pointer ${isExam ? 'bg-[#007AFF] text-white' : 'bg-slate-100 dark:bg-[#2C2C2E] text-slate-600 dark:text-slate-300'}">
                            ${isExam ? tr(`連題考試 ${combatState.examDone + 1}/${combatState.examTotal}`, `Exam ${combatState.examDone + 1}/${combatState.examTotal}`, `試験 ${combatState.examDone + 1}/${combatState.examTotal}`) : tr('切換連題考試', 'Exam Combo', '連続試験へ')}
                        </button>
                        <span class="font-mono text-slate-500">HP ${ent.hp}/${ent.maxHp}</span>
                    </div>
                </div>
                <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div class="h-full ${isExam ? 'bg-[#007AFF]' : 'bg-rose-500'} transition-all" style="width:${enemyPct}%"></div>
                </div>
                <div class="text-center py-2 space-y-1">
                    <div class="text-[11px] font-bold text-[#007AFF]">${ch.name} · ${ch.skillName} · ${wp.name}</div>
                    <div class="text-3xl font-extrabold text-slate-900 dark:text-white">${q.word}</div>
                    ${q.refCard ? `<div class="text-[10px] font-bold text-rose-500">${tr('來自你的錯題本頑固單字，答對可淨化錯誤紀錄', 'From your tough mistakes list — answer correctly to purify', '苦手単語リストから出題・正解で浄化')}</div>` : ''}
                </div>
                <div class="grid grid-cols-1 gap-2">
                    ${q.options.map((opt, i) => `
                        <button type="button" data-combat-opt="${i}" class="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-sm font-semibold text-left transition cursor-pointer">
                            ${opt}
                        </button>
                    `).join('')}
                </div>
                <div class="flex justify-between items-center pt-1">
                    <span class="text-[11px] text-slate-400">${isExam ? tr(`已答對 ${combatState.examCorrect} 題 · 完成 ${combatState.examTotal} 連題領額外次亞石`, `${combatState.examCorrect} right · Finish ${combatState.examTotal}Q for bonus Ciya`, `${combatState.examCorrect}問正解・完走で追加報酬`) : tr('3 秒內答對觸發 1.5x 暴擊', 'Answer within 3s for 1.5x Crit', '3秒以内の正解で1.5倍会心')}</span>
                    <button type="button" id="lzhCombatFleeBtn" class="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">${tr('撤退', 'Retreat', '撤退')}</button>
                </div>
            </div>
        `;
        const modeSwitchBtn = document.getElementById('lzhCombatModeSwitchBtn');
        if (modeSwitchBtn) {
            modeSwitchBtn.onclick = () => {
                save.examCombatMode = !save.examCombatMode;
                combatState.isExamCombo = save.examCombatMode;
                persistSave();
                renderCombatOverlay();
            };
        }
        box.querySelectorAll('[data-combat-opt]').forEach((btn) => {
            btn.onclick = () => {
                const chosen = q.options[Number(btn.getAttribute('data-combat-opt'))];
                const elapsed = (Date.now() - combatState.startedAt) / 1000;
                const answeredRight = chosen === q.answer;
                if (combatState.isExamCombo) {
                    combatState.examDone += 1;
                    if (answeredRight) combatState.examCorrect += 1;
                    else combatState.examMistakes.push({ word: q.word, answer: q.answer });
                }
                if (answeredRight) {
                    const crit = elapsed <= 3.2 ? 1.5 : 1.0;
                    const dmg = Math.round((34 + ((wp.atkAdd || 0) + (Math.max(1, Number((save.weaponLevels && save.weaponLevels[wp.id]) || 1)) - 1) * 3)) * ((ch.atkBonus || 1) * (1 + (Math.max(1, Number((save.charLevels && save.charLevels[ch.id]) || 1)) - 1) * 0.06)) * crit);
                    ent.hp = Math.max(0, ent.hp - dmg);
                    if (q.refCard && Number(q.refCard.lapses) > 0) {
                        q.refCard.lapses = Math.max(0, Number(q.refCard.lapses) - 1);
                        if (typeof global.saveStorage === 'function') global.saveStorage();
                    }
                    if (global.LZHGamification) global.LZHGamification.onCardReviewed(true);
                    if (typeof global.showToast === 'function') {
                        global.showToast(crit > 1 ? tr(`${ch.skillName} 暴擊！造成 ${dmg} 傷害`, `${ch.skillName} Crit! ${dmg} DMG`, `${ch.skillName} 会心！${dmg} ダメージ`) : tr(`命中造成 ${dmg} 傷害`, `Hit for ${dmg} DMG`, `${dmg} ダメージ命中`), 'success');
                    }
                    const finishExamNow = combatState.isExamCombo && combatState.examDone >= combatState.examTotal;
                    if (ent.hp <= 0 || finishExamNow) {
                        if (ent.hp <= 0) {
                            ent.alive = false;
                            ent.mesh.visible = false;
                            worldStats.defeated += 1;
                        }
                        const examBonusCoins = combatState.isExamCombo ? combatState.examCorrect * 10 : 0;
                        const reward = (ent.hp <= 0 ? (ent.type === 'boss' ? 180 : 60) : 20) + examBonusCoins;
                        worldStats.coinsEarned += reward;
                        if (global.LZHGamification) {
                            global.LZHGamification.addCoins(reward, combatState.isExamCombo ? `連題考試擊破 ${ent.name}` : `擊敗 ${ent.name}`);
                            if (ent.type === 'boss' || combatState.isExamCombo) {
                                global.LZHGamification.addCurrency('ciyaStones', ent.type === 'boss' ? 20 : 8, combatState.isExamCombo ? '打怪連題考試結算' : '擊敗深淵首領');
                            }
                        }
                        if (combatState.isExamCombo) {
                            showWorldNotice(tr(`連題考試結算：答對 ${combatState.examCorrect}/${combatState.examDone} 題 · ＋${reward} 金幣 · ＋8 次亞石`, `Exam Combo: ${combatState.examCorrect}/${combatState.examDone} · +${reward} Coins · +8 Ciya`, `連続試験完了：${combatState.examCorrect}/${combatState.examDone}正解・＋${reward}コイン`));
                        }
                        if (ent.type === 'boss' && ent.hp <= 0 && global.LZHAchievements) global.LZHAchievements.unlock('abyss_slayer');
                        if (global.LZHCompanion) {
                            global.LZHCompanion.addAffection(ent.type === 'boss' ? 25 : 8, true);
                            global.LZHCompanion.speakCue('battle_win');
                        }
                        combatState = null;
                        updateWorldHud();
                        renderCombatOverlay();
                        return;
                    }
                } else {
                    if (controller && controller.isInvulnerable()) {
                        showWorldNotice(tr('無敵幀閃避成功，免疫反擊傷害！', 'Evaded counterattack with i-frames!', '無敵時間で反撃を回避！'));
                    } else {
                        worldStats.hp = Math.max(10, worldStats.hp - 15);
                        if (typeof global.showToast === 'function') global.showToast(tr(`答錯受到反擊，正解為「${q.answer}」`, `Wrong! Correct: "${q.answer}"`, `不正解！正解は「${q.answer}」`), 'error');
                    }
                    if (q.refCard) {
                        q.refCard.lapses = (Number(q.refCard.lapses) || 0) + 1;
                        if (typeof global.saveStorage === 'function') global.saveStorage();
                    }
                    if (global.LZHGamification) global.LZHGamification.onCardReviewed(false);
                    if (global.LZHTelemetry) global.LZHTelemetry.track('word_miss', { word: q.word });
                    if (combatState.isExamCombo && combatState.examDone >= combatState.examTotal) {
                        const examBonusCoins = Math.max(10, combatState.examCorrect * 10);
                        worldStats.coinsEarned += examBonusCoins;
                        if (global.LZHGamification) global.LZHGamification.addCoins(examBonusCoins, '連題考試結算');
                        showWorldNotice(tr(`連題考試結算：答對 ${combatState.examCorrect}/${combatState.examDone} 題 · 錯題已歸檔`, `Exam Combo finished: ${combatState.examCorrect}/${combatState.examDone}`, `連続試験終了：${combatState.examCorrect}/${combatState.examDone}正解`));
                        combatState = null;
                        updateWorldHud();
                        renderCombatOverlay();
                        return;
                    }
                }
                combatState.question = pickVocabQuestion(ent.type === 'boss');
                combatState.startedAt = Date.now();
                updateWorldHud();
                renderCombatOverlay();
            };
        });
        document.getElementById('lzhCombatFleeBtn').onclick = () => { combatState = null; renderCombatOverlay(); };
    }

    /* =========================================================================
       祈願抽卡（原神規格 90 硬保底 / 74 軟保底 / 雙池獨立百面鈴 / 歷史紀錄 / 角色武器強化）
       ========================================================================= */
    function rollSingleWish(poolType) {
        const isLimited = poolType === 'limited';
        const p5Key = isLimited ? 'pityLimited5' : 'pityStandard5';
        const p4Key = isLimited ? 'pityLimited4' : 'pityStandard4';
        save[p5Key] = (Number(save[p5Key]) || 0) + 1;
        save[p4Key] = (Number(save[p4Key]) || 0) + 1;
        save.totalWishes = (Number(save.totalWishes) || 0) + 1;

        const curP5 = save[p5Key];
        const curP4 = save[p4Key];
        const prob5 = curP5 >= 90 ? 1.0 : (curP5 >= 74 ? Math.min(1.0, 0.006 + (curP5 - 73) * 0.06) : 0.006);

        let rarity = 3;
        if (Math.random() < prob5) {
            rarity = 5;
            save[p5Key] = 0;
            save[p4Key] = 0;
        } else if (curP4 >= 10 || Math.random() < 0.051) {
            rarity = 4;
            save[p4Key] = 0;
        }

        const charPool = getCharPool();
        const weapPool = getWeaponPool();
        let picked = null;

        if (rarity === 5 && isLimited) {
            const winUp = Boolean(save.guaranteedUpLimited) || Math.random() < 0.5;
            if (winUp) {
                const upChar = charPool.find((c) => c.id === 'kohaku_hanabi');
                if (upChar) {
                    save.guaranteedUpLimited = false;
                    picked = { kind: 'char', item: upChar };
                }
            } else {
                save.guaranteedUpLimited = true;
            }
        }

        if (!picked) {
            const charCand = charPool.filter((c) => !c.starter && c.rarity === rarity && (isLimited || !c.limited));
            const weapCand = weapPool.filter((w) => !w.starter && w.rarity === rarity && (isLimited || !w.limited));
            const combined = [
                ...charCand.map((c) => ({ kind: 'char', item: c })),
                ...weapCand.map((w) => ({ kind: 'weapon', item: w }))
            ];
            if (combined.length > 0) {
                picked = combined[Math.floor(Math.random() * combined.length)];
            } else {
                picked = {
                    kind: 'weapon',
                    item: { id: 'refine_blade_3', name: tr('祭典精鋼鍛刀', 'Shrine Forged Blade', '祭典精鋼の太刀'), rarity: 3 }
                };
            }
        }

        let isNew = false;
        let dewBonus = 0;
        let shardBonus = 0;

        if (rarity === 3) {
            dewBonus = 15;
            if (picked.item.id === 'starter_sword' && !save.ownedWeapons.includes('starter_sword')) {
                save.ownedWeapons.push('starter_sword');
            }
        } else if (picked.kind === 'char') {
            const cid = picked.item.id;
            const prevCount = Number((save.charConstellations && save.charConstellations[cid]) || (save.ownedChars.includes(cid) ? 1 : 0));
            if (!save.charConstellations) save.charConstellations = {};
            save.charConstellations[cid] = prevCount + 1;
            if (!save.ownedChars.includes(cid)) {
                save.ownedChars.push(cid);
                if (!save.charLevels) save.charLevels = {};
                save.charLevels[cid] = save.charLevels[cid] || 1;
                isNew = true;
            } else {
                const maxed = prevCount >= 7;
                shardBonus = rarity === 5 ? (maxed ? 25 : 10) : (maxed ? 5 : 2);
            }
        } else if (picked.kind === 'weapon') {
            const wid = picked.item.id;
            const wasOwned = save.ownedWeapons.includes(wid);
            if (!wasOwned) {
                save.ownedWeapons.push(wid);
                if (!save.weaponLevels) save.weaponLevels = {};
                save.weaponLevels[wid] = save.weaponLevels[wid] || 1;
                isNew = true;
            } else {
                shardBonus = rarity === 5 ? 10 : 2;
            }
        }

        if (global.LZHGamification) {
            if (dewBonus > 0) global.LZHGamification.addCurrency('omokageDew', dewBonus);
            if (shardBonus > 0) global.LZHGamification.addCurrency('bellShards', shardBonus);
        }

        if (!Array.isArray(save.wishHistory)) save.wishHistory = [];
        save.wishHistory.unshift({
            pool: poolType,
            itemId: picked.item.id || '',
            name: picked.item.name,
            kind: picked.kind,
            rarity,
            ts: Date.now()
        });
        if (save.wishHistory.length > 300) save.wishHistory.length = 300;

        return { ...picked, rarity, isNew, dewBonus, shardBonus };
    }

    function executeWish(poolType, count, skipAutoPrompt = false) {
        const gami = global.LZHGamification;
        if (!gami) return false;
        const wallet = gami.getWallet();
        const bellKey = poolType === 'limited' ? 'crimsonBells' : 'azureBells';
        const curBells = Number(wallet[bellKey]) || 0;

        if (curBells < count) {
            const shortfall = count - curBells;
            const ciyaCost = shortfall * 160;
            if (!skipAutoPrompt && (wallet.ciyaStones || 0) >= ciyaCost) {
                pendingWishConvert = { poolType, count, shortfall, ciyaCost };
                renderSubOverlay();
                return false;
            }
            if (typeof global.showToast === 'function') {
                global.showToast(
                    tr(`百面鈴與次亞石不足（尚缺 ${shortfall} 顆百面鈴 / ${ciyaCost} 次亞石），請先至兌換所換算`, `Need ${shortfall} more Bells (${ciyaCost} Ciya Stones). Opening Exchange...`, `百面鈴が ${shortfall} 個不足しています`),
                    'warning'
                );
            }
            return false;
        }

        if (!gami.spendCurrency(bellKey, count)) return false;
        pendingWishConvert = null;
        const results = [];
        let dewSum = 0;
        let shardSum = 0;
        for (let i = 0; i < count; i++) {
            const r = rollSingleWish(poolType);
            dewSum += r.dewBonus || 0;
            shardSum += r.shardBonus || 0;
            results.push(r);
        }
        persistSave();
        lastWishResults = results;
        lastByproducts = { dew: dewSum, shards: shardSum };
        if (count >= 10 && global.LZHAchievements) global.LZHAchievements.unlock('wish_master');
        renderSubOverlay();
        return true;
    }

    function upgradeCharacter(charId) {
        const gami = global.LZHGamification;
        if (!gami || !save.ownedChars.includes(charId)) return false;
        if (!save.charLevels) save.charLevels = {};
        const lv = Math.max(1, Number(save.charLevels[charId]) || 1);
        if (lv >= 90) return false;
        const coinCost = lv * 200;
        const matNeed = 1 + Math.floor(lv / 3);
        const wallet = gami.getWallet();
        const hasMat = gami.getItemCount ? gami.getItemCount('char_exp_book') : 0;
        if (wallet.coins < coinCost || hasMat < matNeed) {
            if (typeof global.showToast === 'function') global.showToast(tr(`升級需 ${coinCost} 金幣與 ${matNeed} 本角色經驗書`, `Need ${coinCost} Coins & ${matNeed} EXP Tomes`, `強化にはコイン${coinCost}と経験値書${matNeed}冊が必要です`), 'warning');
            return false;
        }
        if (!gami.spendCurrency('coins', coinCost)) return false;
        if (!gami.consumeItem('char_exp_book', matNeed)) {
            gami.addCoins(coinCost);
            return false;
        }
        save.charLevels[charId] = lv + 1;
        persistSave();
        renderSubOverlay();
        return true;
    }

    function upgradeWeapon(wpId) {
        const gami = global.LZHGamification;
        if (!gami || !save.ownedWeapons.includes(wpId)) return false;
        if (!save.weaponLevels) save.weaponLevels = {};
        const lv = Math.max(1, Number(save.weaponLevels[wpId]) || 1);
        if (lv >= 90) return false;
        const coinCost = lv * 180;
        const matNeed = 1 + Math.floor(lv / 3);
        const wallet = gami.getWallet();
        const hasMat = gami.getItemCount ? gami.getItemCount('weapon_ore') : 0;
        if (wallet.coins < coinCost || hasMat < matNeed) {
            if (typeof global.showToast === 'function') global.showToast(tr(`強化需 ${coinCost} 金幣與 ${matNeed} 顆武器精鍛石`, `Need ${coinCost} Coins & ${matNeed} Forging Ore`, `強化にはコイン${coinCost}と鍛造鉱石${matNeed}個が必要です`), 'warning');
            return false;
        }
        if (!gami.spendCurrency('coins', coinCost)) return false;
        if (!gami.consumeItem('weapon_ore', matNeed)) {
            gami.addCoins(coinCost);
            return false;
        }
        save.weaponLevels[wpId] = lv + 1;
        persistSave();
        renderSubOverlay();
        return true;
    }

    function openSubPanel(name) {
        subPanel = name;
        lastWishResults = null;
        lastByproducts = null;
        pendingWishConvert = null;
        showWishHistory = false;
        if (huanGuide) huanGuide.visible = (name === 'settings');
        renderSubOverlay();
    }

    function closeSubPanel() {
        stopExamTimer();
        subPanel = '';
        if (huanGuide) huanGuide.visible = false;
        const box = document.getElementById('lzhW3dSubOverlay');
        if (box) box.classList.add('hidden');
    }

    function applyQualityEverywhere(q) {
        const norm = normalizeQuality(q);
        save.quality = norm;
        persistSave();
        if (engine) engine.applyQuality(norm);
        if (mapData) mapData.applyQuality(norm);
        return norm;
    }

    async function rebuildPlayerRig() {
        if (!engine || !MODS.CharacterLoader) return;
        const mySeq = ++rigBuildSeq;
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        if (playerRig) {
            if (playerRig.playerGroup) {
                lastKnownPlayerPos = playerRig.playerGroup.position.clone();
                lastKnownPlayerRotY = playerRig.playerGroup.rotation.y;
                engine.scene.remove(playerRig.playerGroup);
            }
            if (typeof playerRig.dispose === 'function') playerRig.dispose();
            playerRig = null;
        }
        const nextRig = await MODS.CharacterLoader.createPlayerRig(engine, ch, wp);
        // 連點防重入保護：若在非同步載入期間已有更新的切換／離開請求，立即銷毀過期模型絕不加入場景
        if (mySeq !== rigBuildSeq || !engine || !engine.scene) {
            if (nextRig && typeof nextRig.dispose === 'function') {
                try { nextRig.dispose(); } catch (_) {}
            }
            return;
        }
        // 二次防護：確保場景中絕不殘留任何舊玩家模型
        if (playerRig && playerRig !== nextRig) {
            if (playerRig.playerGroup) engine.scene.remove(playerRig.playerGroup);
            if (typeof playerRig.dispose === 'function') playerRig.dispose();
        }
        playerRig = nextRig;
        engine.scene.add(playerRig.playerGroup);
        if (controller) {
            controller.setRig(playerRig, huanGuide);
            if (lastKnownPlayerPos && playerRig.playerGroup) {
                playerRig.playerGroup.position.copy(lastKnownPlayerPos);
                playerRig.playerGroup.rotation.y = lastKnownPlayerRotY;
            }
        }
    }

    function renderSubOverlay() {
        const box = document.getElementById('lzhW3dSubOverlay');
        if (!box) return;
        if (!subPanel) {
            box.classList.add('hidden');
            return;
        }
        box.classList.remove('hidden');
        if (subPanel === 'exam') {
            renderExamHallOverlay(box);
            return;
        }
        const gami = global.LZHGamification;
        const wallet = gami ? gami.getWallet() : { coins: 0, ciyaStones: 0, crimsonBells: 0, azureBells: 0, omokageDew: 0, bellShards: 0 };
        const canTrialKika = save.ownedChars.includes('kohaku_hanabi') || isStagingEnvironment() || isCurrentUserAdmin();

        box.innerHTML = MODS.HudUI.renderSubOverlayHtml({
            subPanel,
            save,
            CHAR_POOL: getCharPool(),
            WEAPON_POOL: getWeaponPool(),
            wallet,
            expBooks: gami && gami.getItemCount ? gami.getItemCount('char_exp_book') : 0,
            weaponOres: gami && gami.getItemCount ? gami.getItemCount('weapon_ore') : 0,
            lastWishResults,
            lastByproducts,
            activeWishPool,
            showWishHistory,
            wishHistoryFilter,
            wishHistoryPage,
            pendingWishConvert,
            canTrialKika,
            qualityNorm: normalizeQuality(save.quality),
            volHtml: global.LZHAchievements ? global.LZHAchievements.buildVolumeSliderMarkup() : '',
            tr
        });

        if (subPanel === 'settings') {
            if (global.LZHAchievements) global.LZHAchievements.bindVolumeSliders(box);
            box.querySelectorAll('[data-quick-char]').forEach((b) => {
                b.onclick = () => {
                    const cid = b.getAttribute('data-quick-char');
                    if (cid === 'kohaku_hanabi' && !save.ownedChars.includes('kohaku_hanabi') && canTrialKika) {
                        save.ownedChars.push('kohaku_hanabi');
                        persistSave();
                    }
                    equipChar(cid);
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-w3d-q]').forEach((b) => {
                b.onclick = () => {
                    applyQualityEverywhere(b.getAttribute('data-w3d-q'));
                    renderSubOverlay();
                };
            });
            const goArm = document.getElementById('lzhW3dSubGoArmory');
            if (goArm) goArm.onclick = () => openSubPanel('armory');
            const toggleExamCombatBtn = document.getElementById('lzhW3dToggleExamCombatBtn');
            if (toggleExamCombatBtn) {
                toggleExamCombatBtn.onclick = () => {
                    save.examCombatMode = !save.examCombatMode;
                    persistSave();
                    renderSubOverlay();
                };
            }
            const openExamHallBtn = document.getElementById('lzhW3dSubOpenExamHall');
            if (openExamHallBtn) openExamHallBtn.onclick = openExamHall;
        } else if (subPanel === 'wish') {
            box.querySelectorAll('[data-wish-pool]').forEach((b) => {
                b.onclick = () => {
                    activeWishPool = b.getAttribute('data-wish-pool');
                    pendingWishConvert = null;
                    lastWishResults = null;
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-wish]').forEach((b) => {
                b.onclick = () => {
                    const [pool, cnt] = b.getAttribute('data-wish').split(':');
                    executeWish(pool, Number(cnt));
                };
            });
            const openShopBtn = document.getElementById('lzhW3dOpenBellShopBtn');
            if (openShopBtn) {
                openShopBtn.onclick = () => {
                    if (global.LZHGamification) global.LZHGamification.open('items', 'bells');
                };
            }
            const confConvBtn = document.getElementById('lzhW3dConfirmConvertBtn');
            if (confConvBtn && pendingWishConvert) {
                confConvBtn.onclick = () => {
                    const pc = pendingWishConvert;
                    const res = gami.exchangeCiyaForBells(pc.poolType, pc.shortfall);
                    if (res && res.ok) {
                        executeWish(pc.poolType, pc.count, true);
                    } else {
                        pendingWishConvert = null;
                        renderSubOverlay();
                    }
                };
            }
            const cancelConvBtn = document.getElementById('lzhW3dCancelConvertBtn');
            if (cancelConvBtn) {
                cancelConvBtn.onclick = () => { pendingWishConvert = null; renderSubOverlay(); };
            }
            const histOpenBtn = document.getElementById('lzhW3dHistOpenBtn');
            if (histOpenBtn) {
                histOpenBtn.onclick = () => { showWishHistory = true; wishHistoryPage = 1; renderSubOverlay(); };
            }
            const histCloseBtn = document.getElementById('lzhW3dHistCloseBtn');
            if (histCloseBtn) {
                histCloseBtn.onclick = () => { showWishHistory = false; renderSubOverlay(); };
            }
            box.querySelectorAll('[data-hist-filter]').forEach((b) => {
                b.onclick = () => { wishHistoryFilter = b.getAttribute('data-hist-filter'); wishHistoryPage = 1; renderSubOverlay(); };
            });
            box.querySelectorAll('[data-hist-page]').forEach((b) => {
                b.onclick = () => { wishHistoryPage = Math.max(1, Number(b.getAttribute('data-hist-page')) || 1); renderSubOverlay(); };
            });
        } else if (subPanel === 'armory') {
            box.querySelectorAll('[data-eq-char]').forEach((b) => {
                b.onclick = () => {
                    const cid = b.getAttribute('data-eq-char');
                    if (cid === 'kohaku_hanabi' && !save.ownedChars.includes('kohaku_hanabi') && canTrialKika) {
                        save.ownedChars.push('kohaku_hanabi');
                        persistSave();
                    }
                    equipChar(cid);
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-eq-wp]').forEach((b) => {
                b.onclick = () => {
                    equipWeapon(b.getAttribute('data-eq-wp'));
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-up-char]').forEach((b) => {
                b.onclick = () => upgradeCharacter(b.getAttribute('data-up-char'));
            });
            box.querySelectorAll('[data-up-wp]').forEach((b) => {
                b.onclick = () => upgradeWeapon(b.getAttribute('data-up-wp'));
            });
        }

        const closeBtn = document.getElementById('lzhW3dSubClose');
        if (closeBtn) closeBtn.onclick = closeSubPanel;
    }

    function equipChar(charId) {
        const blockedOtherStarter = getOtherStarterId(save.starterCharId);
        if (blockedOtherStarter && charId === blockedOtherStarter) return;
        if (!save.ownedChars.includes(charId)) return;
        save.equippedCharId = charId;
        persistSave();
        void rebuildPlayerRig();
        updateWorldHud();
    }

    function equipWeapon(wpId) {
        if (!save.ownedWeapons.includes(wpId)) return;
        save.equippedWeaponId = wpId;
        persistSave();
        void rebuildPlayerRig();
        updateWorldHud();
    }

    function teleportAndChallengeAbyssBoss() {
        if (!mapData || !controller) return;
        const boss = mapData.entities.find((e) => e.type === 'boss');
        if (!boss) return;
        boss.alive = true;
        boss.hp = boss.maxHp;
        boss.mesh.visible = true;
        controller.teleportTo(0, -24.5);
        startCombat(boss);
    }

    async function bootWorldView(initialFocus = '') {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        if (!MODS.Engine || !MODS.MapVillage || !MODS.CharacterLoader || !MODS.Controller || !MODS.HudUI) {
            showWorldNotice(tr('3D 核心模組尚未就緒', '3D modules missing', '3Dモジュール未読み込み'));
            return;
        }

        // 若前一次尚未完全清理或連點進入，先完整釋放再建立新序號，徹底杜絕重複場景與殘留模型
        disposeThree();
        const myBootSeq = ++worldBootSeq;
        lastKnownPlayerPos = null;
        lastKnownPlayerRotY = Math.PI;

        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const abyssCount = getRealAbyssBossWords().length;

        host.innerHTML = MODS.HudUI.renderWorldViewportMarkup({ ch, wp, abyssCount, worldStats, tr });

        document.getElementById('lzhW3dPaimonMenuBtn').onclick = () => openSubPanel('settings');
        document.getElementById('lzhW3dWishBtn').onclick = () => openSubPanel('wish');
        document.getElementById('lzhW3dArmoryBtn').onclick = () => openSubPanel('armory');
        const examHudBtn = document.getElementById('lzhW3dExamBtn');
        if (examHudBtn) examHudBtn.onclick = openExamHall;
        document.getElementById('lzhW3dAbyssBtn').onclick = () => {
            teleportAndChallengeAbyssBoss();
        };
        const libBtn = document.getElementById('lzhW3dLibraryBtn');
        if (libBtn) {
            libBtn.onclick = () => {
                const pPos = playerRig && playerRig.playerGroup ? playerRig.playerGroup.position : null;
                const insideNow = Boolean(pPos && mapData && typeof mapData.isInsideLibrary === 'function' && mapData.isInsideLibrary(pPos.x, pPos.z));
                if (insideNow) {
                    if (global.LZHLibrary && typeof global.LZHLibrary.open === 'function') {
                        global.LZHLibrary.open({ fromWorld3d: true, tab: 'browse' });
                    }
                } else {
                    enterLibraryInterior(false);
                }
            };
        }

        const contPortraitBtn = document.getElementById('lzhW3dContinuePortraitBtn');
        if (contPortraitBtn) {
            contPortraitBtn.onclick = () => {
                portraitDismissed = true;
                updatePortraitOverlayVisibility();
            };
        }

        updatePortraitOverlayVisibility();

        const mount = document.getElementById('lzhW3dCanvasMount');
        if (!mount) return;
        let createdEngine = null;
        try {
            createdEngine = await MODS.Engine.createEngine(mount, save.quality);
        } catch (err) {
            mount.innerHTML = `<div class="w-full h-full flex items-center justify-center p-6 text-center text-white bg-slate-900"><div><div class="text-lg font-bold mb-2">${tr('3D 引擎載入失敗', '3D Engine Error', '3Dエンジンエラー')}</div><div class="text-xs text-slate-300 mb-4">${err.message}</div><button type="button" onclick="LZHWorld3D.close()" class="px-4 py-2 rounded-xl bg-white/15 text-xs font-bold">${tr('返回主頁', 'Back', '戻る')}</button></div></div>`;
            return;
        }
        if (myBootSeq !== worldBootSeq) {
            try { createdEngine.dispose(); } catch (_) {}
            return;
        }
        engine = createdEngine;

        mapData = MODS.MapVillage.buildVillageMap(engine);
        huanGuide = MODS.CharacterLoader.createHuanGuideMesh(engine.THREE, engine.scene);

        controller = MODS.Controller.createWorldController({
            engine,
            mapData,
            getChar: getEquippedChar,
            initialSensitivity: save.camSensitivity || 1.0,
            onAttackHitEntity: handleAttackHitEntity,
            onSkillHitEntity: handleSkillHitEntity,
            onHudTick: updateDynamicHudControls,
            isModalBlocked: () => Boolean(combatState || subPanel || (global.LZHLibrary && global.LZHLibrary.isOpen && global.LZHLibrary.isOpen()))
        });

        await rebuildPlayerRig();
        if (myBootSeq !== worldBootSeq) return;

        const cleanupInput = controller.bindInputs(
            mount.parentElement || mount,
            document.getElementById('lzhW3dJoyZone'),
            document.getElementById('lzhW3dJoyBase'),
            document.getElementById('lzhW3dJoyKnob'),
            {
                jumpBtn: document.getElementById('lzhW3dJumpBtn'),
                dashBtn: document.getElementById('lzhW3dSprintBtn'),
                attackBtn: document.getElementById('lzhW3dAttackBtn'),
                skillBtn: document.getElementById('lzhW3dSkillBtn')
            }
        );
        cleanupFns.push(cleanupInput);

        const onResize = () => {
            syncForcedLandscapeCss();
            if (engine) engine.handleResize();
        };
        if (!resizeBound) {
            global.addEventListener('resize', onResize);
            global.addEventListener('orientationchange', onResize);
            if (global.visualViewport && typeof global.visualViewport.addEventListener === 'function') {
                vvResizeHandler = onResize;
                global.visualViewport.addEventListener('resize', vvResizeHandler);
            }
            resizeBound = true;
            cleanupFns.push(() => {
                global.removeEventListener('resize', onResize);
                global.removeEventListener('orientationchange', onResize);
                if (vvResizeHandler && global.visualViewport && typeof global.visualViewport.removeEventListener === 'function') {
                    global.visualViewport.removeEventListener('resize', vvResizeHandler);
                    vvResizeHandler = null;
                }
                resizeBound = false;
            });
        }

        const promptEl = document.getElementById('lzhW3dPrompt');
        if (promptEl) {
            promptEl.onclick = () => {
                if (nearestInteractable && handleInteractWithEntity(nearestInteractable)) {
                    return;
                }
                if (controller) controller.triggerAttack();
            };
        }

        let lastTime = performance.now();
        const tick = (now) => {
            animFrameId = requestAnimationFrame(tick);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
            const nowEpoch = Date.now();

            if (controller) controller.step(dt, nowEpoch);
            const pPos = (playerRig && playerRig.playerGroup) ? playerRig.playerGroup.position : null;
            if (mapData) mapData.update(dt, now, pPos);

            // 更新史萊姆、水晶、魔王與圖書館互動點 + 靠近提示
            let nearest = null;
            let bestDist = 4.9;
            const activeEnts = mapData && typeof mapData.getActiveEntities === 'function' ? mapData.getActiveEntities() : (mapData ? mapData.entities : []);
            if (mapData && pPos) {
                for (const ent of activeEnts) {
                    if (!ent.alive) continue;
                    ent.phase += dt * 2.4;
                    if (ent.type === 'slime') {
                        ent.mesh.position.y = ent.baseY + Math.abs(Math.sin(ent.phase)) * 0.42;
                    } else if (ent.type === 'crystal') {
                        ent.mesh.rotation.y += dt * 1.8;
                        ent.mesh.position.y = ent.baseY + Math.sin(ent.phase) * 0.22;
                    } else if (ent.type === 'boss') {
                        ent.mesh.rotation.y += dt * 0.55;
                        ent.mesh.position.y = ent.baseY + Math.sin(ent.phase * 0.7) * 0.30;
                    } else if (ent.type === 'library_door' && ent.emblemBook) {
                        ent.emblemBook.rotation.y += dt * 1.2;
                    }
                    const d = pPos.distanceTo(ent.mesh.position);
                    // 走進圖書館門口傳送環自動無縫進入／離開（附 1.6s 冷卻防反覆觸發）
                    if ((ent.type === 'library_door' || ent.type === 'library_exit') && d < 1.35 && (nowEpoch - lastPortalTriggerAt) > 1600) {
                        if (!combatState && !subPanel && !(global.LZHLibrary && global.LZHLibrary.isOpen && global.LZHLibrary.isOpen())) {
                            handleInteractWithEntity(ent);
                            break;
                        }
                    }
                    if (d < bestDist) {
                        bestDist = d;
                        nearest = ent;
                    }
                }
            }
            nearestInteractable = nearest;
            if (promptEl) {
                const blockedNow = Boolean(combatState || subPanel || (global.LZHLibrary && global.LZHLibrary.isOpen && global.LZHLibrary.isOpen()));
                if (nearest && !blockedNow) {
                    promptEl.textContent = nearest.name;
                    promptEl.classList.remove('hidden');
                } else {
                    promptEl.classList.add('hidden');
                }
            }

            if (engine) engine.renderFrame();
        };
        animFrameId = requestAnimationFrame(tick);

        if (initialFocus === 'abyss') {
            setTimeout(teleportAndChallengeAbyssBoss, 350);
        } else if (initialFocus === 'library') {
            setTimeout(() => enterLibraryInterior(true), 250);
        } else if (initialFocus === 'exam') {
            setTimeout(openExamHall, 250);
        }
    }

    function disposeThree() {
        stopExamTimer();
        rigBuildSeq += 1;
        worldBootSeq += 1;
        nearestInteractable = null;
        if (animFrameId) {
            cancelAnimationFrame(animFrameId);
            animFrameId = null;
        }
        if (noticeTimer) {
            clearTimeout(noticeTimer);
            noticeTimer = null;
        }
        while (cleanupFns.length > 0) {
            const fn = cleanupFns.pop();
            try { if (typeof fn === 'function') fn(); } catch (_) {}
        }
        if (playerRig && typeof playerRig.dispose === 'function') {
            try { playerRig.dispose(); } catch (_) {}
        }
        if (mapData && typeof mapData.dispose === 'function') {
            try { mapData.dispose(); } catch (_) {}
        }
        if (engine && typeof engine.dispose === 'function') {
            try { engine.dispose(); } catch (_) {}
        }
        engine = null;
        mapData = null;
        playerRig = null;
        huanGuide = null;
        controller = null;
        combatState = null;
        subPanel = '';
    }

    function isStagingEnvironment() {
        try {
            if (global.LZH_ENV === 'staging') return true;
            if (localStorage.getItem('lzh_env_mode') === 'staging') return true;
            const host = String(global.location ? global.location.hostname : '').toLowerCase();
            const port = String(global.location ? global.location.port : '');
            if (host.includes('--staging') || host.includes('staging.') || port === '8443' || port === '3001') return true;
        } catch (_) {}
        return false;
    }

    function isCurrentUserAdmin() {
        try {
            if (global.LZHEntitlements && typeof global.LZHEntitlements.isAdmin === 'function') {
                return Boolean(global.LZHEntitlements.isAdmin(global.userData));
            }
            const u = global.userData;
            return Boolean(u && (u.isAdmin === true || u.role === 'admin'));
        } catch (_) {
            return false;
        }
    }

    function isWorld3dEnabled() {
        if (isStagingEnvironment()) return true;
        return isCurrentUserAdmin();
    }

    function syncEntryVisibility() {
        try {
            const enabled = isWorld3dEnabled();
            const wrap = document.getElementById('homeCardWorld3dWrap');
            if (wrap) wrap.classList.toggle('hidden', !enabled);
            const storeLib3dBtn = document.getElementById('storeEnterWorld3dLibBtn');
            if (storeLib3dBtn) storeLib3dBtn.classList.toggle('hidden', !enabled);
            const envBadge = document.getElementById('homeCardWorld3dEnvBadge');
            if (envBadge && enabled) {
                envBadge.textContent = isStagingEnvironment()
                    ? tr('體驗服', 'Staging', 'テスト版')
                    : tr('管理員測試', 'Admin Preview', '管理者テスト');
            }
            if (global.LZHGamification && typeof global.LZHGamification.updateHomePortalSnippet === 'function') {
                global.LZHGamification.updateHomePortalSnippet();
            }
            if (global.LZHCompanionAnalytics && typeof global.LZHCompanionAnalytics.renderIntoStats === 'function') {
                const statsSec = document.getElementById('sec-stats');
                if (statsSec && !statsSec.classList.contains('hidden')) {
                    global.LZHCompanionAnalytics.renderIntoStats();
                }
            }
        } catch (_) {}
    }

    async function open(initialFocus = '') {
        if (!isWorld3dEnabled()) {
            if (typeof global.showToast === 'function') {
                global.showToast(
                    tr(
                        '3D 冒險大世界目前僅於體驗服（Staging）開放測試',
                        '3D Adventure World is currently available on Staging only',
                        '3Dアドベンチャーモードは現在テスト版（Staging）限定です'
                    ),
                    'info'
                );
            }
            return false;
        }
        portraitDismissed = false;
        ensureVipAccountGrantsLocal();
        sanitizeStarterLock(save);
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        if (document.body) document.body.classList.add('lzh-w3d-open');
        lockLandscapeIfSupported();
        if (global.LZHTelemetry) global.LZHTelemetry.track('world3d_enter', { focus: initialFocus || 'explore' });
        const installed = !global.LZHOfflineResources || global.LZHOfflineResources.isPackInstalled('world-3d-pack');
        if (!installed && typeof navigator !== 'undefined' && navigator.onLine === false) {
            renderGateOrDownload();
            return;
        }
        if (!save.pickedStarter && global.userData && (global.userData.uid || global.userData.email)) {
            const host = document.getElementById('lzhWorld3dHost');
            if (host) {
                host.innerHTML = `<div class="w-full h-full flex items-center justify-center bg-slate-950 text-white text-xs font-bold">${tr('正在同步冒險者檔案...', 'Syncing Adventurer Profile...', '冒険者データを同期中...')}</div>`;
            }
            await Promise.race([
                syncWorld3dWithCloud(),
                new Promise((r) => setTimeout(r, 1200))
            ]).catch(() => {});
            sanitizeStarterLock(save);
        } else {
            void syncWorld3dWithCloud();
        }
        if (!document.body || !document.body.classList.contains('lzh-w3d-open')) return;
        if (!save.pickedStarter) {
            renderStarterPicker();
            return;
        }
        bootWorldView(initialFocus);
    }

    function close() {
        disposeThree();
        unlockOrientationIfSupported();
        if (document.body) document.body.classList.remove('lzh-w3d-open');
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', syncEntryVisibility);
        } else {
            setTimeout(syncEntryVisibility, 0);
        }
    }
    if (typeof global.addEventListener === 'function') {
        global.addEventListener('lzh:state-updated', () => {
            ensureVipAccountGrantsLocal();
            syncEntryVisibility();
            void syncWorld3dWithCloud();
        });
        global.addEventListener('lzh:language-changed', syncEntryVisibility);
        global.addEventListener('lzh:gamification-updated', () => {
            if (subPanel === 'wish' || subPanel === 'armory') {
                renderSubOverlay();
            }
            updateWorldHud();
        });
    }
    ensureVipAccountGrantsLocal();
    setTimeout(() => { void syncWorld3dWithCloud(); }, 1200);

    global.LZHWorld3D = {
        open,
        close,
        isEnabled: isWorld3dEnabled,
        isStagingEnvironment,
        syncEntryVisibility,
        ensureVipAccountGrantsLocal,
        syncWorld3dWithCloud,
        setQuality: applyQualityEverywhere,
        jump: () => (controller ? controller.triggerJump() : false),
        attack: () => (controller ? controller.triggerAttack() : false),
        dash: () => (controller ? controller.triggerDashDown() : false),
        skill: () => (controller ? controller.triggerSkill() : false),
        setCamDist: (d) => (controller && controller.setCamDist ? controller.setCamDist(d) : 6.4),
        enterLibrary: (nearCounter = false) => enterLibraryInterior(nearCounter),
        exitLibrary: () => exitLibraryInterior(),
        openExamHall,
        getZone: () => (mapData && mapData.getZone ? mapData.getZone() : 'village'),
        getDoorOpenRatio: () => (mapData && mapData.getDoorOpenRatio ? mapData.getDoorOpenRatio() : 0),
        getSaveSnapshot: () => ({ ...save, ownedChars: [...(save.ownedChars || [])] }),
        getPhysicsDebug: () => {
            const st = controller ? controller.getDebugState() : {
                isGrounded: true,
                isClimbing: false,
                stamina: 100,
                invulnUntil: 0,
                isInvuln: false,
                comboStep: 0
            };
            return {
                ...st,
                quality: normalizeQuality(save.quality),
                climbablesCount: mapData ? mapData.climbables.length : 0,
                hasRiggedMixer: Boolean(playerRig && playerRig.hasMixer())
            };
        },
        getDebugInfo: () => ({
            activeCharId: save.equippedCharId,
            activeWeaponId: save.equippedWeaponId,
            boneNames: (playerRig && typeof playerRig.getBoneNames === 'function') ? playerRig.getBoneNames() : [],
            hasMixer: Boolean(playerRig && playerRig.hasMixer()),
            wishHistoryCount: Array.isArray(save.wishHistory) ? save.wishHistory.length : 0
        })
    };
})(typeof window !== 'undefined' ? window : globalThis);

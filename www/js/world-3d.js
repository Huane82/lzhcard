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
        const s = String(q || '').toLowerCase();
        if (s === 'ultra' || s === '4k' || s === 'ultra4k') return 'ultra';
        if (s === 'low') return 'low';
        if (s === 'mid' || s === 'medium') return 'medium';
        if (s === 'high') return 'high';
        const isMob = typeof navigator !== 'undefined' && /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent || '');
        return isMob ? 'high' : 'ultra';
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
            schemaVersion: 4,
            prologueDone: false,
            pickedStarter: false,
            starterCharId: '',
            equippedCharId: '',
            partyIds: [],
            equippedWeaponId: 'starter_sword',
            ownedChars: [],
            ownedWeapons: ['starter_sword'],
            worldLevel: 1,
            ingredients: 6,
            foodBag: {},
            activeFoodBuffs: {},
            dailySupplyClaimed: {},
            recognizedQuantumArmor: ['qa_head_horizon', 'qa_body_phase', 'qa_legs_flux', 'qa_bracelet_left', 'qa_bracelet_right', 'qa_necklace_prism'],
            equippedQuantumArmor: {},
            worldEntities: {},
            magicStone: { durability: 100, maxDurability: 100, spareStones: 3 },
            worldSettings: {
                camSensX: 1.0,
                camSensY: 1.0,
                autoRecenter: true,
                smartCombatCam: true,
                defaultCamDist: 6.4
            },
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
            quality: isMobile ? 'high' : 'ultra',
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
            // 同步清理 1–4 號出戰隊伍清單（僅保留已擁有角色，絕不殘留另一位主角）
            const rawParty = Array.isArray(s.partyIds) ? s.partyIds : [];
            const cleanParty = [];
            for (const pid of rawParty) {
                if (pid && pid !== other && s.ownedChars.includes(pid) && !cleanParty.includes(pid)) {
                    cleanParty.push(pid);
                    if (cleanParty.length >= 4) break;
                }
            }
            if (cleanParty.length === 0) {
                cleanParty.push(s.equippedCharId);
                for (const oid of s.ownedChars) {
                    if (!cleanParty.includes(oid) && cleanParty.length < 4) cleanParty.push(oid);
                }
            } else if (!cleanParty.includes(s.equippedCharId)) {
                if (cleanParty.length < 4) cleanParty.push(s.equippedCharId);
                else cleanParty[0] = s.equippedCharId;
            }
            s.partyIds = cleanParty;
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
                const isMob = typeof navigator !== 'undefined' && /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent || '');
                const parsed = {
                    ...def,
                    ...parsedRaw,
                    schemaVersion: 4,
                    prologueDone: typeof parsedRaw.prologueDone === 'boolean' ? parsedRaw.prologueDone : Boolean(parsedRaw.pickedStarter),
                    partyIds: Array.isArray(parsedRaw.partyIds) ? parsedRaw.partyIds.slice(0, 4) : [],
                    worldLevel: Math.max(1, Math.min(9, Number(parsedRaw.worldLevel) || 1)),
                    ingredients: Number.isFinite(Number(parsedRaw.ingredients)) ? Math.max(0, Number(parsedRaw.ingredients)) : 6,
                    foodBag: parsedRaw.foodBag && typeof parsedRaw.foodBag === 'object' ? parsedRaw.foodBag : {},
                    activeFoodBuffs: parsedRaw.activeFoodBuffs && typeof parsedRaw.activeFoodBuffs === 'object' ? parsedRaw.activeFoodBuffs : {},
                    dailySupplyClaimed: parsedRaw.dailySupplyClaimed && typeof parsedRaw.dailySupplyClaimed === 'object' ? parsedRaw.dailySupplyClaimed : {},
                    recognizedQuantumArmor: Array.isArray(parsedRaw.recognizedQuantumArmor)
                        ? parsedRaw.recognizedQuantumArmor
                        : [...def.recognizedQuantumArmor],
                    equippedQuantumArmor: parsedRaw.equippedQuantumArmor && typeof parsedRaw.equippedQuantumArmor === 'object' ? parsedRaw.equippedQuantumArmor : {},
                    worldEntities: parsedRaw.worldEntities && typeof parsedRaw.worldEntities === 'object' ? parsedRaw.worldEntities : {},
                    magicStone: { ...def.magicStone, ...(parsedRaw.magicStone || {}) },
                    worldSettings: { ...def.worldSettings, ...(parsedRaw.worldSettings || {}) },
                    charConstellations: { ...def.charConstellations, ...(parsedRaw.charConstellations || {}) },
                    charLevels: { ...def.charLevels, ...(parsedRaw.charLevels || {}) },
                    weaponLevels: { ...def.weaponLevels, ...(parsedRaw.weaponLevels || {}) },
                    wishHistory: Array.isArray(parsedRaw.wishHistory) ? parsedRaw.wishHistory.slice(0, 300) : []
                };
                if (!parsedRaw.pityStandard5 && parsedRaw.pity5) parsed.pityStandard5 = parsed.pity5;
                // v19.0 升級遷移：舊存檔（schemaVersion < 4）於桌面端自動無縫升級為「極致 4K」畫質！
                if ((Number(parsedRaw.schemaVersion) || 0) < 4 && !isMob && (!parsedRaw.quality || parsedRaw.quality === 'high')) {
                    parsed.quality = 'ultra';
                }
                parsed.quality = normalizeQuality(parsed.quality);
                return sanitizeStarterLock(parsed);
            }
        } catch (_) {}
        return sanitizeStarterLock(defaultSave());
    }

    let save = loadSave();
    let cloudSyncInFlight = false;

    let engine = null;
    let activePrologueEngine = null;
    let isTeleporting = false;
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
    let interactionMgr = null;
    let lastPortalTriggerAt = 0;
    let examState = null;
    let examTickTimer = null;
    let landscapeSettleTimers = [];
    let vvResizeHandler = null;
    let modalViewportBound = false;
    let modalViewportListener = null;
    let cloudSyncPromise = null;
    let worldTimeStopped = false;
    let gcharSelectedId = '';
    let gcharActiveTab = 'attributes';
    let gcharSelectedQaSlot = 'head';
    let gcharSelectedQaItemId = '';
    let gcharSelectedReconTier = 0;
    let enemyProjectiles = [];
    let playerHitInvulnUntil = 0;
    let damageFlashTimer = null;
    let gcharSelectedTalentIdx = -1;
    let gcharTalentSubTab = 'intro';
    let gcharSelectedProfileTopic = '';
    let gcharQaFeedback = '';
    let sysSettingsTab = 'control';
    let selectedMapWpId = 'wp_plaza';
    let selectedMailId = '';
    let selectedRecipeId = 'dish_fox_skewer';
    let cookSession = null;
    let lastCookResult = null;
    let dailyQuizState = null;
    let ascensionExamState = null;
    let selectedBookId = '';
    let selectedBookChapIdx = 0;
    let partySelectedSlotIdx = 0;
    let partyShowQuickRoster = false;
    let menuAvatarTapCount = 0;
    let menuAvatarTapTimer = null;

    const worldStats = { hp: 120, maxHp: 120, defeated: 0, crystals: 0, coinsEarned: 0 };

    function spawnFloatingDmg(text, colorCss = '#FFFFFF') {
        const layer = document.getElementById('lzhW3dFloatDmgLayer');
        if (!layer) return;
        const el = document.createElement('div');
        const rx = 44 + Math.random() * 16;
        const ry = 36 + Math.random() * 12;
        el.className = 'lzh-dmg-float absolute font-black text-lg sm:text-xl tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]';
        el.style.left = `${rx}%`;
        el.style.top = `${ry}%`;
        el.style.color = colorCss;
        el.textContent = text;
        layer.appendChild(el);
        setTimeout(() => { try { el.remove(); } catch (_) {} }, 960);
    }

    function getActiveFoodBuffMultipliers() {
        const now = Date.now();
        const buffs = save.activeFoodBuffs && typeof save.activeFoodBuffs === 'object' ? save.activeFoodBuffs : {};
        let atkMult = 1.0, defMult = 1.0, staminaMult = 1.0;
        const activeList = [];
        for (const [k, b] of Object.entries(buffs)) {
            if (!b || Number(b.expiresAt) <= now) {
                delete buffs[k];
                continue;
            }
            const pct = Number(b.val) || 0;
            if (k === 'atk') atkMult += pct / 100;
            if (k === 'def') defMult += pct / 100;
            if (k === 'stamina') staminaMult = Math.max(0.45, 1 - pct / 100);
            activeList.push({ type: k, val: pct, remainSec: Math.ceil((b.expiresAt - now) / 1000) });
        }
        return { atkMult, defMult, staminaMult, activeList };
    }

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

    function bindModalViewportListeners() {
        if (modalViewportBound) return;
        modalViewportListener = () => syncForcedLandscapeCss({ deferFallback: false });
        global.addEventListener('resize', modalViewportListener);
        global.addEventListener('orientationchange', modalViewportListener);
        if (global.visualViewport && typeof global.visualViewport.addEventListener === 'function') {
            global.visualViewport.addEventListener('resize', modalViewportListener);
        }
        modalViewportBound = true;
    }

    function unbindModalViewportListeners() {
        if (!modalViewportBound || !modalViewportListener) return;
        global.removeEventListener('resize', modalViewportListener);
        global.removeEventListener('orientationchange', modalViewportListener);
        if (global.visualViewport && typeof global.visualViewport.removeEventListener === 'function') {
            global.visualViewport.removeEventListener('resize', modalViewportListener);
        }
        modalViewportListener = null;
        modalViewportBound = false;
    }

    function readAccurateViewportSize() {
        const vv = global.visualViewport;
        const rawIw = global.innerWidth || document.documentElement?.clientWidth || 800;
        const rawIh = global.innerHeight || document.documentElement?.clientHeight || 480;
        const cw = document.documentElement?.clientWidth || rawIw;
        const ch = document.documentElement?.clientHeight || rawIh;
        const w = Math.round((vv && vv.width) ? Math.min(vv.width, cw) : Math.min(rawIw, cw));
        const h = Math.round((vv && vv.height) ? Math.min(vv.height, ch) : Math.min(rawIh, ch));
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
        if (activePrologueEngine && typeof activePrologueEngine.handleResize === 'function') {
            activePrologueEngine.handleResize();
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
        el.className = 'hidden fixed inset-0 z-[84] bg-black overflow-hidden';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhWorld3dHost" tabindex="-1" class="w-full h-full outline-none"></div>`;
        document.body.appendChild(el);
        return el;
    }

    function focusWorldViewport() {
        try {
            if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }
            const host = document.getElementById('lzhWorld3dHost');
            if (host && typeof host.focus === 'function') host.focus({ preventScroll: true });
        } catch (_) {}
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
        const lvEl = document.getElementById('lzhW3dCharLvLabel');
        const hl = document.getElementById('lzhW3dHpLabel');
        const hb = document.getElementById('lzhW3dHpBar');
        const wl = document.getElementById('lzhW3dWeaponLabel');
        const badge = document.getElementById('lzhW3dAbyssBadge');

        const charLv = Math.max(1, Number((save.charLevels && save.charLevels[ch.id]) || 1));
        const hpCur = Math.max(0, Math.round(Number(worldStats.hp) || 0));
        const hpMax = Math.max(1, Math.round(Number(worldStats.maxHp) || 120));
        const hpPct = Math.max(0, Math.min(100, Math.round((hpCur / hpMax) * 100)));

        if (cl) cl.textContent = (ch.nameI18n && tr(ch.nameI18n['zh-TW'], ch.nameI18n.en, ch.nameI18n.ja)) || ch.name;
        if (lvEl) lvEl.textContent = `Lv.${charLv}`;
        if (hl) hl.textContent = `${hpCur} / ${hpMax}`;
        if (hb) {
            hb.style.width = `${hpPct}%`;
            hb.className = `h-full transition-all duration-150 ${hpPct <= 25 ? 'bg-rose-500' : (hpPct <= 55 ? 'bg-amber-400' : 'bg-emerald-400')}`;
        }
        const sb = document.getElementById('lzhW3dStoneBar');
        const sl = document.getElementById('lzhW3dStoneLabel');
        const stDur = Math.max(0, Math.min(100, Number(save.magicStone?.durability ?? 100)));
        if (sb) {
            sb.style.width = `${stDur}%`;
            sb.className = `h-full transition-all ${stDur < 25 ? 'bg-amber-400' : 'bg-sky-300'}`;
        }
        if (sl) sl.textContent = `${Math.round(stDur)}%`;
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
        const ws = MODS.WorldSystems;
        const mailDot = document.getElementById('lzhW3dMailDot');
        if (mailDot && ws) {
            mailDot.classList.toggle('hidden', ws.getUnreadMailCount() <= 0);
        }
        const buffBar = document.getElementById('lzhW3dFoodBuffBar');
        if (buffBar) {
            const { activeList } = getActiveFoodBuffMultipliers();
            buffBar.innerHTML = activeList.map((b) => `
                <span class="px-2 py-0.5 rounded-full bg-[#0B0E17]/80 border border-amber-400/45 text-[9.5px] font-bold text-amber-300 backdrop-blur-sm">
                    ${b.type.toUpperCase()} +${b.val}% · ${b.remainSec}s
                </span>
            `).join('');
        }
        refreshHudPartyRail();
    }

    function getActivePartyChars() {
        const pool = getCharPool();
        const ids = Array.isArray(save.partyIds) && save.partyIds.length > 0 ? save.partyIds : [save.equippedCharId];
        const list = ids
            .filter((id) => save.ownedChars.includes(id))
            .map((id) => pool.find((c) => c.id === id))
            .filter(Boolean)
            .slice(0, 4);
        return list.length > 0 ? list : [getEquippedChar()];
    }

    function refreshHudPartyRail() {
        const rail = document.getElementById('lzhW3dPartyRail');
        if (!rail || !MODS.HudUI || typeof MODS.HudUI.renderPartyQuickRailHtml !== 'function') return;
        const partyMembers = getActivePartyChars();
        rail.innerHTML = MODS.HudUI.renderPartyQuickRailHtml(partyMembers, save.equippedCharId, tr);
        rail.querySelectorAll('[data-hud-party-char]').forEach((btn) => {
            btn.onclick = (e) => {
                e.stopPropagation();
                const cid = btn.getAttribute('data-hud-party-char');
                if (cid && cid !== save.equippedCharId) equipChar(cid);
            };
        });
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
            if (acc >= 75) grantDungeonQuantumArmorRecognition('知識試煉');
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

    function handleActionDamageToEntity(ent, dmgMultiplier = 1.0, isSkill = false) {
        if (!ent || !ent.alive) return;
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const wd = MODS.WorldData;
        const effStats = wd ? wd.computeCharacterEffectiveStats(ch.id, save, ch, wp) : { atk: 120, critRate: 0.15 };
        const { atkMult } = getActiveFoodBuffMultipliers();
        const isCrit = Math.random() < Math.min(0.85, Number(effStats.critRate) || 0.15);
        const rawDmg = Math.round(((effStats.atk || 110) * 0.24) * dmgMultiplier * atkMult * (isCrit ? 1.65 : 1.0));
        const finalDmg = Math.max(12, rawDmg);
        ent.hp = Math.max(0, ent.hp - finalDmg);

        // 純動作打擊回饋：飄浮傷害數字＋受擊擊退彈跳，絕不中斷戰鬥彈出單字視窗！
        const dmgColor = isCrit ? '#FBBF24' : (isSkill ? '#FB7185' : (ch.weaponType === 'catalyst' ? '#FF7B47' : '#FFFFFF'));
        spawnFloatingDmg(isCrit ? `CRIT -${finalDmg}` : `-${finalDmg}`, dmgColor);
        if (ent.mesh) {
            ent.mesh.position.y = (ent.baseY || 0.6) + 0.35;
            if (playerRig && playerRig.playerGroup) {
                const dx = ent.mesh.position.x - playerRig.playerGroup.position.x;
                const dz = ent.mesh.position.z - playerRig.playerGroup.position.z;
                const len = Math.hypot(dx, dz) || 1;
                if (ent.type === 'slime') {
                    const kbX = ent.mesh.position.x + (dx / len) * 0.52;
                    const kbZ = ent.mesh.position.z + (dz / len) * 0.52;
                    const safeKb = mapData && typeof mapData.resolveMonsterCollisions === 'function'
                        ? mapData.resolveMonsterCollisions(kbX, kbZ, ent.radius || 1.05)
                        : { x: kbX, z: kbZ };
                    ent.mesh.position.x = safeKb.x;
                    ent.mesh.position.z = safeKb.z;
                    ent.baseY = mapData ? mapData.getTerrainHeightAt(safeKb.x, safeKb.z) : ent.baseY;
                }
            }
            if (ent.hpGroup && ent.hpFill) {
                const ratio = Math.max(0.01, ent.hp / Math.max(1, ent.maxHp));
                ent.hpGroup.visible = ent.hp > 0 && ent.hp < ent.maxHp;
                ent.hpFill.scale.x = ratio;
                ent.hpFill.position.x = -(1 - ratio) * 0.64;
            }
            // 受擊後立刻轉入警戒反擊狀態
            if (ent.aiState === 'idle') ent.aiState = 'chase';
        }

        if (ent.hp <= 0) {
            ent.alive = false;
            ent.aiState = 'idle';
            if (ent.teleGroup) ent.teleGroup.visible = false;
            if (ent.hpGroup) ent.hpGroup.visible = false;
            if (ent.mesh) ent.mesh.visible = false;
            worldStats.defeated += 1;
            const wlMult = 1 + (Math.max(1, Number(save.worldLevel) || 1) - 1) * 0.15;
            const rewardCoins = Math.round((ent.type === 'boss' ? 200 : 65) * wlMult);
            const dropIng = ent.type === 'boss' ? 3 : 1;
            const dropX = ent.mesh ? ent.mesh.position.x : 0;
            const dropZ = ent.mesh ? ent.mesh.position.z : 0;
            const dropY = ent.mesh ? ent.mesh.position.y + 0.8 : 0.8;

            // 原神式實體 3D 掉落物：怪物擊倒後噴出發光 3D 道具與稀有度光柱，玩家走近透過右側統一互動清單拾取！
            if (interactionMgr && typeof interactionMgr.spawnLootDrop === 'function') {
                interactionMgr.spawnLootDrop({
                    kind: 'coin',
                    rarity: ent.type === 'boss' ? 5 : 3,
                    x: dropX,
                    y: dropY,
                    z: dropZ,
                    label: tr(`拾取 金幣 ×${rewardCoins}`, `Pick up Coins ×${rewardCoins}`, `拾う コイン ×${rewardCoins}`),
                    onCollect: () => {
                        worldStats.coinsEarned += rewardCoins;
                        if (global.LZHGamification) global.LZHGamification.addCoins(rewardCoins, `動作討伐 ${ent.name}`);
                        if (playerRig && playerRig.triggerPickupAnim) playerRig.triggerPickupAnim();
                        updateWorldHud();
                    }
                });
                interactionMgr.spawnLootDrop({
                    kind: 'potion',
                    rarity: ent.type === 'boss' ? 4 : 3,
                    x: dropX + 0.35,
                    y: dropY,
                    z: dropZ - 0.25,
                    label: tr(`拾取 星界食材 ×${dropIng}`, `Pick up Ingredients ×${dropIng}`, `拾う 星界食材 ×${dropIng}`),
                    onCollect: () => {
                        save.ingredients = (Number(save.ingredients) || 0) + dropIng;
                        persistSave();
                        if (playerRig && playerRig.triggerPickupAnim) playerRig.triggerPickupAnim();
                        updateWorldHud();
                    }
                });
                if (ent.type === 'boss') {
                    interactionMgr.spawnLootDrop({
                        kind: 'crystal',
                        rarity: 5,
                        x: dropX - 0.35,
                        y: dropY,
                        z: dropZ + 0.3,
                        label: tr('拾取 次亞石 ×25（首領戰利品）', 'Pick up Ciya Stones ×25', '拾う 次亜石 ×25'),
                        onCollect: () => {
                            if (global.LZHGamification) global.LZHGamification.addCurrency('ciyaStones', 25, '擊敗深淵首領');
                            grantDungeonQuantumArmorRecognition('深淵首領');
                            if (global.LZHAchievements) global.LZHAchievements.unlock('abyss_slayer');
                            if (playerRig && playerRig.triggerPickupAnim) playerRig.triggerPickupAnim();
                            persistSave();
                            updateWorldHud();
                        }
                    });
                }
            } else {
                worldStats.coinsEarned += rewardCoins;
                save.ingredients = (Number(save.ingredients) || 0) + dropIng;
                if (global.LZHGamification) {
                    global.LZHGamification.addCoins(rewardCoins, `動作討伐 ${ent.name}`);
                    if (ent.type === 'boss') global.LZHGamification.addCurrency('ciyaStones', 25, '擊敗深淵首領');
                }
                if (ent.type === 'boss') {
                    grantDungeonQuantumArmorRecognition('深淵首領');
                    if (global.LZHAchievements) global.LZHAchievements.unlock('abyss_slayer');
                }
            }
            if (ent.id) {
                if (!save.worldEntities) save.worldEntities = {};
                save.worldEntities[ent.id] = { defeatedAt: Date.now(), count: ((save.worldEntities[ent.id]?.count) || 0) + 1 };
            }
            persistSave();
            spawnFloatingDmg(tr('掉落戰利品！', 'LOOT DROPPED!', 'ドロップ！'), '#FDE047');
            showWorldNotice(tr(`擊敗 ${ent.name}！靠近發光掉落物即可拾取戰利品`, `Defeated ${ent.name}! Walk close to glowing drops to pick up.`, `${ent.name}を撃破！近くのドロップアイテムを拾おう`));
            // 16~30 秒後於安全原點重生怪物，確保不重疊建築
            const respawnRef = ent;
            setTimeout(() => {
                if (respawnRef && respawnRef.mesh) {
                    respawnRef.hp = respawnRef.maxHp;
                    respawnRef.alive = true;
                    respawnRef.aiState = 'idle';
                    respawnRef.aiTimer = 0;
                    if (typeof respawnRef.homeX === 'number' && typeof respawnRef.homeZ === 'number') {
                        respawnRef.baseY = mapData ? mapData.getTerrainHeightAt(respawnRef.homeX, respawnRef.homeZ) : respawnRef.baseY;
                        respawnRef.mesh.position.set(respawnRef.homeX, respawnRef.baseY, respawnRef.homeZ);
                    }
                    if (respawnRef.teleGroup) respawnRef.teleGroup.visible = false;
                    if (respawnRef.hpGroup) respawnRef.hpGroup.visible = false;
                    respawnRef.mesh.visible = true;
                }
            }, ent.type === 'boss' ? 30000 : 16000);
            updateWorldHud();
            return;
        }
        showWorldNotice(`${ent.name}  HP ${ent.hp} / ${ent.maxHp}`);
        updateWorldHud();
    }

    function clearEnemyProjectiles() {
        if (engine && engine.scene) {
            for (const pr of enemyProjectiles) {
                try { engine.scene.remove(pr.mesh); } catch (_) {}
            }
        }
        enemyProjectiles = [];
    }

    function applyPlayerDamage(rawDmg, attackerName, nowEpoch) {
        const now = nowEpoch || Date.now();
        if (controller && typeof controller.isInvulnerable === 'function' && controller.isInvulnerable(now)) {
            spawnFloatingDmg(tr('閃避！', 'DODGE!', '回避！'), '#FDE047');
            return false;
        }
        if (now < playerHitInvulnUntil) return false;
        playerHitInvulnUntil = now + 760;

        const { defMult } = getActiveFoodBuffMultipliers();
        const finalDmg = Math.max(5, Math.round((Number(rawDmg) || 14) / Math.max(0.8, defMult || 1)));
        worldStats.hp = Math.max(0, Math.round((Number(worldStats.hp) || 0) - finalDmg));
        spawnFloatingDmg(`-${finalDmg}`, '#FB7185');

        const flash = document.getElementById('lzhW3dDamageFlash');
        if (flash) {
            flash.style.opacity = '1';
            if (damageFlashTimer) clearTimeout(damageFlashTimer);
            damageFlashTimer = setTimeout(() => { flash.style.opacity = '0'; }, 220);
        }

        if (worldStats.hp <= 0) {
            // 免費回新手村中央廣場滿血復活（零道具／金幣懲罰）
            worldStats.hp = worldStats.maxHp;
            clearEnemyProjectiles();
            if (controller && typeof controller.teleportTo === 'function') {
                controller.teleportTo(0, 12);
            }
            const activeEnts = mapData && typeof mapData.getActiveEntities === 'function' ? mapData.getActiveEntities() : [];
            for (const m of activeEnts) {
                if ((m.type === 'slime' || m.type === 'boss') && m.alive) {
                    m.aiState = 'idle';
                    m.aiTimer = 0;
                    m.aiCooldownUntil = now + 2200;
                    if (m.teleGroup) m.teleGroup.visible = false;
                    if (typeof m.homeX === 'number' && typeof m.homeZ === 'number' && m.mesh) {
                        m.baseY = mapData ? mapData.getTerrainHeightAt(m.homeX, m.homeZ) : m.baseY;
                        m.mesh.position.set(m.homeX, m.baseY, m.homeZ);
                    }
                }
            }
            showWorldNotice(tr('生命值歸零 · 已由狐安護送回新手村中央廣場並免費滿血復活！', 'HP depleted — Hu-an escorted you back to Village Plaza with full HP!', 'HPが0になりました・こあんが村の中央広場へ送り全回復しました！'));
        } else if (attackerName) {
            showWorldNotice(tr(`受到「${attackerName}」反擊 -${finalDmg} HP（按 Shift 或右鍵衝刺可無敵閃避）`, `Hit by ${attackerName} -${finalDmg} HP (Dash to dodge!)`, `${attackerName}の反撃 -${finalDmg} HP（回避ダッシュで無敵回避）`));
        }
        updateWorldHud();
        return true;
    }

    function spawnEnemyProjectile(ent, targetPos) {
        if (!engine || !engine.scene || !ent || !ent.mesh) return;
        const { THREE, scene } = engine;
        const start = ent.mesh.position.clone();
        start.y += ent.type === 'boss' ? 2.2 : 1.05;
        const dx = targetPos.x - start.x;
        const dz = targetPos.z - start.z;
        const dy = (targetPos.y + 0.95) - start.y;
        const len = Math.hypot(dx, dy, dz) || 1;
        const speed = ent.type === 'boss' ? 11.2 : 9.6;

        const grp = new THREE.Group();
        const col = ent.accentColor || 0xFB7185;
        const core = new THREE.Mesh(
            new THREE.SphereGeometry(ent.type === 'boss' ? 0.34 : 0.24, 12, 10),
            new THREE.MeshBasicMaterial({ color: 0xFFF1F2 })
        );
        const halo = new THREE.Mesh(
            new THREE.SphereGeometry(ent.type === 'boss' ? 0.54 : 0.38, 12, 10),
            new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.58, depthWrite: false })
        );
        grp.add(core, halo);
        grp.position.copy(start);
        scene.add(grp);

        enemyProjectiles.push({
            mesh: grp,
            vx: (dx / len) * speed,
            vy: (dy / len) * speed,
            vz: (dz / len) * speed,
            dmg: ent.atkDmg || 16,
            attackerName: ent.name,
            age: 0,
            maxAge: 2.6,
            hitRadius: ent.type === 'boss' ? 1.15 : 0.92
        });
    }

    function updateMonsterCombatAI(dt, nowEpoch, pPos) {
        if (!mapData || !pPos || !engine) return;
        const blocked = Boolean(worldTimeStopped || combatState || subPanel || (global.LZHLibrary && global.LZHLibrary.isOpen && global.LZHLibrary.isOpen()));
        const activeEnts = typeof mapData.getActiveEntities === 'function' ? mapData.getActiveEntities() : (mapData.entities || []);
        const cam = engine.camera;

        for (const ent of activeEnts) {
            if (!ent.alive || (ent.type !== 'slime' && ent.type !== 'boss') || !ent.mesh) continue;

            // 怪物旋轉光核與頭頂血條朝向鏡頭
            if (ent.mesh.userData?.coreMesh) ent.mesh.userData.coreMesh.rotation.y += dt * 2.4;
            if (ent.mesh.userData?.ring1) ent.mesh.userData.ring1.rotation.z += dt * 1.4;
            if (ent.mesh.userData?.ring2) ent.mesh.userData.ring2.rotation.x -= dt * 1.1;
            if (ent.hpGroup && ent.hpGroup.visible && cam) ent.hpGroup.lookAt(cam.position);

            if (blocked) {
                if (ent.teleGroup) ent.teleGroup.visible = false;
                continue;
            }

            const mx = ent.mesh.position.x;
            const mz = ent.mesh.position.z;
            const toPlayerX = pPos.x - mx;
            const toPlayerZ = pPos.z - mz;
            const distPlayer = Math.hypot(toPlayerX, toPlayerZ);
            const homeX = typeof ent.homeX === 'number' ? ent.homeX : mx;
            const homeZ = typeof ent.homeZ === 'number' ? ent.homeZ : mz;
            const distHome = Math.hypot(mx - homeX, mz - homeZ);

            // 若玩家在城鎮隱形安全區內、圖書館內，或離開怪物領地，怪物立刻停止追擊並退回野外原點（絕不進城、不向玩家提示安全區）
            const insideLib = typeof mapData.isInsideLibrary === 'function' && mapData.isInsideLibrary(pPos.x, pPos.z);
            const playerInSafeZone = typeof mapData.isInsideSafeZone === 'function' && mapData.isInsideSafeZone(pPos.x, pPos.z, 0);
            if (insideLib || playerInSafeZone || distHome > 24.0 || (distPlayer > (ent.aggroRange || 11) + 6.0 && ent.aiState !== 'windup')) {
                ent.aiState = 'idle';
                if (ent.teleGroup) ent.teleGroup.visible = false;
                if (distHome > 0.45 && ent.type === 'slime') {
                    const hx = (homeX - mx) / distHome;
                    const hz = (homeZ - mz) / distHome;
                    const step = Math.min(distHome, 3.6 * dt);
                    const safePos = mapData.resolveMonsterCollisions(mx + hx * step, mz + hz * step, ent.radius || 1.05);
                    ent.mesh.position.x = safePos.x;
                    ent.mesh.position.z = safePos.z;
                    ent.baseY = mapData.getTerrainHeightAt(safePos.x, safePos.z);
                    ent.mesh.rotation.y = Math.atan2(hx, hz);
                    // 脫戰返回過程中自然回復血量
                    if (ent.hp < ent.maxHp) {
                        ent.hp = Math.min(ent.maxHp, ent.hp + ent.maxHp * 0.16 * dt);
                        if (ent.hp >= ent.maxHp && ent.hpGroup) ent.hpGroup.visible = false;
                    }
                }
                continue;
            }

            if (ent.aiState === 'idle') {
                if (ent.teleGroup) ent.teleGroup.visible = false;
                if (distPlayer <= (ent.aggroRange || 10.5)) {
                    ent.aiState = 'chase';
                }
                continue;
            }

            if (ent.aiState === 'chase') {
                if (ent.teleGroup) ent.teleGroup.visible = false;
                if (distPlayer > 0.05) {
                    const dirX = toPlayerX / distPlayer;
                    const dirZ = toPlayerZ / distPlayer;
                    ent.mesh.rotation.y = Math.atan2(dirX, dirZ);
                    if (distPlayer <= (ent.atkRange || 2.8) && nowEpoch >= (ent.aiCooldownUntil || 0)) {
                        // 進入 0.8 秒紅色預警反擊前搖！
                        ent.aiState = 'windup';
                        ent.aiTimer = 0.80;
                        ent.lungeDirX = dirX;
                        ent.lungeDirZ = dirZ;
                        ent.hitAppliedThisStrike = false;
                        if (ent.teleGroup) {
                            ent.teleGroup.visible = true;
                            if (ent.teleInner) ent.teleInner.scale.setScalar(0.12);
                        }
                    } else if (ent.type === 'slime' && distPlayer > Math.max(1.85, (ent.atkRange || 2.8) * 0.72)) {
                        const spd = (ent.moveSpeed || 3.4) * dt;
                        const safePos = mapData.resolveMonsterCollisions(mx + dirX * spd, mz + dirZ * spd, ent.radius || 1.05);
                        ent.mesh.position.x = safePos.x;
                        ent.mesh.position.z = safePos.z;
                        ent.baseY = mapData.getTerrainHeightAt(safePos.x, safePos.z);
                    }
                }
                continue;
            }

            if (ent.aiState === 'windup') {
                ent.aiTimer = Math.max(0, (ent.aiTimer || 0) - dt);
                const prog = 1 - Math.min(1, ent.aiTimer / 0.80);
                if (ent.teleGroup) {
                    ent.teleGroup.visible = true;
                    if (ent.teleInner) ent.teleInner.scale.setScalar(0.14 + prog * 0.86);
                }
                if (distPlayer > 0.05 && prog < 0.72) {
                    ent.lungeDirX = toPlayerX / distPlayer;
                    ent.lungeDirZ = toPlayerZ / distPlayer;
                    ent.mesh.rotation.y = Math.atan2(ent.lungeDirX, ent.lungeDirZ);
                }
                // 前搖蓄力壓縮動畫
                if (ent.mesh.userData?.bodyMesh) {
                    ent.mesh.userData.bodyMesh.scale.set(1.16 + prog * 0.16, 0.78 - prog * 0.22, 1.16 + prog * 0.16);
                }
                if (ent.mesh.userData?.bladeMesh) {
                    ent.mesh.userData.bladeMesh.rotation.x = 0.45 - prog * 1.45;
                }
                if (ent.aiTimer <= 0) {
                    if (ent.teleGroup) ent.teleGroup.visible = false;
                    if (ent.mesh.userData?.bodyMesh) ent.mesh.userData.bodyMesh.scale.set(1.16, 0.78, 1.16);
                    if (ent.ranged) {
                        spawnEnemyProjectile(ent, pPos);
                        ent.aiState = 'recover';
                        ent.aiTimer = 0.55;
                        ent.aiCooldownUntil = nowEpoch + (ent.type === 'boss' ? 2200 : 1950);
                    } else {
                        ent.aiState = 'strike';
                        ent.aiTimer = 0.28;
                    }
                }
                continue;
            }

            if (ent.aiState === 'strike') {
                ent.aiTimer = Math.max(0, (ent.aiTimer || 0) - dt);
                const lungeSpd = (ent.monsterKind === 'sentinel' ? 13.5 : 11.2) * dt;
                const safePos = mapData.resolveMonsterCollisions(mx + ent.lungeDirX * lungeSpd, mz + ent.lungeDirZ * lungeSpd, ent.radius || 1.05);
                ent.mesh.position.x = safePos.x;
                ent.mesh.position.z = safePos.z;
                ent.baseY = mapData.getTerrainHeightAt(safePos.x, safePos.z);
                if (ent.mesh.userData?.bladeMesh) {
                    ent.mesh.userData.bladeMesh.rotation.x = 1.65;
                }
                const hitDist = Math.hypot(pPos.x - safePos.x, pPos.z - safePos.z);
                if (!ent.hitAppliedThisStrike && hitDist <= (ent.radius || 1.05) + 1.15) {
                    ent.hitAppliedThisStrike = true;
                    applyPlayerDamage(ent.atkDmg || 14, ent.name, nowEpoch);
                }
                if (ent.aiTimer <= 0) {
                    if (ent.mesh.userData?.bladeMesh) ent.mesh.userData.bladeMesh.rotation.x = 0.45;
                    ent.aiState = 'recover';
                    ent.aiTimer = 0.55;
                    ent.aiCooldownUntil = nowEpoch + 1650;
                }
                continue;
            }

            if (ent.aiState === 'recover') {
                ent.aiTimer = Math.max(0, (ent.aiTimer || 0) - dt);
                if (ent.aiTimer <= 0) ent.aiState = 'chase';
            }
        }

        // 更新遠程怪物能量彈投射物與命中／閃避判定
        for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
            const pr = enemyProjectiles[i];
            pr.age += dt;
            pr.mesh.position.x += pr.vx * dt;
            pr.mesh.position.y += pr.vy * dt;
            pr.mesh.position.z += pr.vz * dt;
            pr.mesh.rotation.y += dt * 5;
            const dHit = Math.hypot(pr.mesh.position.x - pPos.x, pr.mesh.position.z - pPos.z);
            const yOk = Math.abs(pr.mesh.position.y - (pPos.y + 0.95)) < 1.35;
            const projInSafeZone = typeof mapData.isInsideSafeZone === 'function' && mapData.isInsideSafeZone(pr.mesh.position.x, pr.mesh.position.z, 0);
            if (projInSafeZone) {
                try { engine.scene.remove(pr.mesh); } catch (_) {}
                enemyProjectiles.splice(i, 1);
                continue;
            }
            if (!blocked && dHit <= pr.hitRadius && yOk) {
                applyPlayerDamage(pr.dmg, pr.attackerName, nowEpoch);
                try { engine.scene.remove(pr.mesh); } catch (_) {}
                enemyProjectiles.splice(i, 1);
                continue;
            }
            if (pr.age >= pr.maxAge) {
                try { engine.scene.remove(pr.mesh); } catch (_) {}
                enemyProjectiles.splice(i, 1);
            }
        }
    }

    function handleAttackHitEntity(ent, comboStep) {
        if (!ent || !ent.alive) return;
        if (handleInteractWithEntity(ent)) return;
        if (ent.type === 'crystal') {
            collectCrystalEntity(ent);
            return;
        }
        const mult = comboStep === 3 ? 1.55 : (comboStep === 2 ? 1.15 : 1.0);
        handleActionDamageToEntity(ent, mult, false);
    }

    function triggerMagicStoneRepair() {
        if (!save.magicStone) save.magicStone = { durability: 100, maxDurability: 100, spareStones: 3 };
        const ch = getEquippedChar();
        const wd = MODS.WorldData;
        const prof = wd ? wd.getCharacterProfile(ch.id) : null;
        const elMeta = wd ? wd.getElementMeta(prof?.elementId || ch.elementId || 'none') : null;
        if (save.magicStone.durability <= 8) {
            save.magicStone.durability = 100;
            save.magicStone.spareStones = Math.max(0, (Number(save.magicStone.spareStones) || 3) - 1);
            if (save.magicStone.spareStones === 0) save.magicStone.spareStones = 3;
            persistSave();
            updateWorldHud();
            showWorldNotice(tr('魔石已碎裂 · 已現場替換全新備用魔石（100%）', 'Stone shattered — swapped in a fresh Magic Stone (100%)', '魔石が砕けた・予備魔石へ換装（100%）'));
            return save.magicStone;
        }
        const repairGain = elMeta && elMeta.hasHeatDrainRepair === false
            ? 14
            : Math.round(28 * (Number(elMeta?.repairRate) || 1.0));
        save.magicStone.durability = Math.min(100, (Number(save.magicStone.durability) || 0) + repairGain);
        if (playerRig) playerRig.spawnSkillBurst(0x38BDF8);
        persistSave();
        updateWorldHud();
        showWorldNotice(tr(`吸熱逆向修補魔石 +${repairGain}%（目前 ${Math.round(save.magicStone.durability)}%）`, `Heat-drain stone repair +${repairGain}% (${Math.round(save.magicStone.durability)}%)`, `吸熱修復 +${repairGain}%（現在 ${Math.round(save.magicStone.durability)}%）`));
        return save.magicStone;
    }

    function consumeMagicStoneOnSkill() {
        if (!save.magicStone) save.magicStone = { durability: 100, maxDurability: 100, spareStones: 3 };
        const ch = getEquippedChar();
        const wd = MODS.WorldData;
        const prof = wd ? wd.getCharacterProfile(ch.id) : null;
        const elMeta = wd ? wd.getElementMeta(prof?.elementId || ch.elementId || 'none') : null;
        const eff = wd ? (wd.computeCharacterEffectiveStats(ch.id, save, ch, getEquippedWeapon()).stoneEfficiency || 1) : 1;
        const cost = Math.max(6, Math.round((16 * (Number(elMeta?.consumeRate) || 1.0)) / Math.max(0.6, eff)));
        save.magicStone.durability = Math.max(0, (Number(save.magicStone.durability) || 100) - cost);
        if (save.magicStone.durability <= 0) {
            showWorldNotice(tr('魔石耐久耗盡碎裂！按 R 或點右側魔石鍵立即吸熱修補／換石', 'Magic Stone depleted! Press R or tap Stone button to swap/repair', '魔石耐久が枯渇！Rキーまたは魔石ボタンで換装・修復'));
        }
        persistSave();
        updateWorldHud();
    }

    function grantDungeonQuantumArmorRecognition(sourceLabel) {
        if (!MODS.WorldData) return null;
        const drop = MODS.WorldData.rollDungeonQuantumArmorDrop(save);
        if (!drop) return null;
        if (!Array.isArray(save.recognizedQuantumArmor)) save.recognizedQuantumArmor = [];
        if (!save.recognizedQuantumArmor.includes(drop.id)) {
            save.recognizedQuantumArmor.push(drop.id);
            persistSave();
            const nm = MODS.WorldData.pickLang(drop.name);
            showWorldNotice(tr(`獲得量子鎧器具認可：【${nm}】（可於角色→量子鎧隨時意識穿脫）`, `Quantum Armor Recognized: [${nm}]`, `量子鎧認可獲得：【${nm}】`));
        }
        return drop;
    }

    function equipQuantumArmorPiece(charId, slotId, itemId) {
        if (!MODS.WorldData) return { ok: false, message: 'WorldData missing' };
        if (!save.equippedQuantumArmor) save.equippedQuantumArmor = {};
        if (!save.equippedQuantumArmor[charId]) save.equippedQuantumArmor[charId] = {};
        if (!itemId) {
            delete save.equippedQuantumArmor[charId][slotId];
            persistSave();
            updateWorldHud();
            return { ok: true };
        }
        const check = MODS.WorldData.validateQuantumArmorEquip(
            save.equippedQuantumArmor[charId],
            slotId,
            itemId,
            save.recognizedQuantumArmor || []
        );
        if (!check.ok) return check;
        save.equippedQuantumArmor[charId][slotId] = itemId;
        persistSave();
        updateWorldHud();
        return { ok: true, item: check.item };
    }

    function handleSkillHitEntity(ent) {
        consumeMagicStoneOnSkill();
        if (!ent || !ent.alive) return;
        if (ent.type === 'crystal') {
            collectCrystalEntity(ent);
            return;
        }
        handleActionDamageToEntity(ent, 2.35, true);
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
        const host = document.getElementById('lzhWorld3dHost');
        if (host && MODS.Cutscenes && typeof MODS.Cutscenes.playWishAnimation === 'function') {
            void MODS.Cutscenes.playWishAnimation(host, results, {
                poolType,
                byproducts: lastByproducts
            });
        }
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

    function openSubPanel(name, tabOpt = '') {
        if (MODS.GenshinUI && typeof MODS.GenshinUI.disposeActiveStage === 'function') {
            MODS.GenshinUI.disposeActiveStage();
        }
        subPanel = name;
        if (name === 'character') {
            gcharSelectedId = save.equippedCharId || save.starterCharId || 'traveler_male';
            gcharActiveTab = tabOpt || 'attributes';
            gcharSelectedQaItemId = '';
            gcharSelectedReconTier = 0;
            gcharSelectedTalentIdx = -1;
            gcharTalentSubTab = 'intro';
            gcharSelectedProfileTopic = '';
            gcharQaFeedback = '';
        } else if (name === 'sys_settings') {
            sysSettingsTab = tabOpt || 'control';
        }
        lastWishResults = null;
        lastByproducts = null;
        pendingWishConvert = null;
        showWishHistory = false;
        if (huanGuide) huanGuide.visible = true;
        if (controller && typeof controller.setPauseMenuMode === 'function') {
            controller.setPauseMenuMode(name === 'settings');
        }
        // 開啟暫停選單時暫時隱藏底部戰鬥 HUD 按鈕，讓右側 4K 實景與 3D 狐安氣泡完全清爽零重疊！
        for (const hid of ['lzhW3dActionDock', 'lzhW3dJoyZone', 'lzhW3dBottomHpDock']) {
            const el = document.getElementById(hid);
            if (el) el.style.visibility = (name === 'settings') ? 'hidden' : '';
        }
        renderSubOverlay();
    }

    function closeSubPanel() {
        stopExamTimer();
        if (MODS.GenshinUI && typeof MODS.GenshinUI.disposeActiveStage === 'function') {
            MODS.GenshinUI.disposeActiveStage();
        }
        subPanel = '';
        if (huanGuide) huanGuide.visible = true;
        if (controller && typeof controller.setPauseMenuMode === 'function') {
            controller.setPauseMenuMode(false);
        }
        for (const hid of ['lzhW3dActionDock', 'lzhW3dJoyZone', 'lzhW3dBottomHpDock']) {
            const el = document.getElementById(hid);
            if (el) el.style.visibility = '';
        }
        const box = document.getElementById('lzhW3dSubOverlay');
        if (box) {
            box.classList.add('hidden');
            box.classList.remove('p-0', 'bg-transparent');
            box.classList.add('p-4', 'bg-black/60', 'backdrop-blur-sm');
        }
        focusWorldViewport();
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
        if (subPanel === 'party' && MODS.GenshinUI && typeof MODS.GenshinUI.renderPartySetupHtml === 'function') {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            const charPool = getCharPool();
            box.innerHTML = MODS.GenshinUI.renderPartySetupHtml({
                save,
                charPool,
                selectedSlotIdx: partySelectedSlotIdx,
                showQuickRoster: partyShowQuickRoster
            });
            const partyStageEl = document.getElementById('lzhW3dParty3dStage');
            const ownedIds = (Array.isArray(save.ownedChars) ? save.ownedChars : []).filter((id) => charPool.some((c) => c.id === id));
            const rawParty = Array.isArray(save.partyIds) && save.partyIds.length > 0 ? save.partyIds : [save.equippedCharId || ownedIds[0]];
            const partyChars = rawParty.filter((id) => ownedIds.includes(id)).slice(0, 4).map((id) => charPool.find((c) => c.id === id) || null);
            if (partyStageEl && typeof MODS.GenshinUI.mountParty3dStage === 'function') {
                void MODS.GenshinUI.mountParty3dStage(partyStageEl, partyChars, partySelectedSlotIdx);
            }
            const closeP = document.getElementById('lzhW3dPartyCloseBtn');
            if (closeP) closeP.onclick = () => { partyShowQuickRoster = false; closeSubPanel(); };
            box.querySelectorAll('[data-party-slot]').forEach((b) => {
                b.onclick = () => {
                    partySelectedSlotIdx = Number(b.getAttribute('data-party-slot')) || 0;
                    renderSubOverlay();
                };
            });
            const quickBtn = document.getElementById('lzhPartyQuickSetupBtn');
            if (quickBtn) quickBtn.onclick = () => { partyShowQuickRoster = !partyShowQuickRoster; renderSubOverlay(); };
            const quickClose = document.getElementById('lzhPartyQuickCloseBtn');
            if (quickClose) quickClose.onclick = () => { partyShowQuickRoster = false; renderSubOverlay(); };
            box.querySelectorAll('[data-party-deploy]').forEach((b) => {
                b.onclick = () => {
                    const cid = b.getAttribute('data-party-deploy');
                    if (cid) {
                        equipChar(cid);
                        partyShowQuickRoster = false;
                        renderSubOverlay();
                    }
                };
            });
            box.querySelectorAll('[data-party-remove]').forEach((b) => {
                b.onclick = () => {
                    const cid = b.getAttribute('data-party-remove');
                    if (!cid || !Array.isArray(save.partyIds) || save.partyIds.length <= 1) return;
                    save.partyIds = save.partyIds.filter((id) => id !== cid);
                    if (save.equippedCharId === cid && save.partyIds[0]) {
                        equipChar(save.partyIds[0]);
                    } else {
                        persistSave();
                        updateWorldHud();
                    }
                    partySelectedSlotIdx = 0;
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-party-toggle]').forEach((b) => {
                b.onclick = () => {
                    const cid = b.getAttribute('data-party-toggle');
                    if (!cid || !save.ownedChars.includes(cid)) return;
                    if (!Array.isArray(save.partyIds)) save.partyIds = [save.equippedCharId];
                    if (save.partyIds.includes(cid)) {
                        if (save.partyIds.length > 1) {
                            save.partyIds = save.partyIds.filter((id) => id !== cid);
                            if (save.equippedCharId === cid) equipChar(save.partyIds[0]);
                        }
                    } else if (save.partyIds.length < 4) {
                        save.partyIds.push(cid);
                    } else if (typeof global.showToast === 'function') {
                        global.showToast(tr('隊伍上限為 4 人，請先移出一名隊員', 'Party full (max 4). Remove a member first.', 'チーム上限は4人です'), 'info');
                    }
                    persistSave();
                    updateWorldHud();
                    renderSubOverlay();
                };
            });
            return;
        }
        if (subPanel === 'map' && MODS.WorldSystems) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            const pPos = (playerRig && playerRig.playerGroup) ? playerRig.playerGroup.position : null;
            box.innerHTML = MODS.WorldSystems.renderWorldMapHtml({
                playerPos: pPos,
                selectedWpId: selectedMapWpId,
                worldLevel: save.worldLevel || 1
            });
            const closeM = document.getElementById('lzhW3dMapCloseBtn');
            if (closeM) closeM.onclick = closeSubPanel;
            box.querySelectorAll('[data-map-wp]').forEach((b) => {
                b.onclick = () => { selectedMapWpId = b.getAttribute('data-map-wp') || 'wp_plaza'; renderSubOverlay(); };
            });
            const tpBtn = document.getElementById('lzhW3dMapTeleportBtn');
            if (tpBtn) {
                tpBtn.onclick = () => {
                    const wpId = tpBtn.getAttribute('data-wp-id');
                    const wpObj = MODS.WorldSystems.MAP_WAYPOINTS.find((w) => w.id === wpId);
                    closeSubPanel();
                    if (!wpObj) return;
                    const destName = (wpObj.name && (wpObj.name[getUiLang()] || wpObj.name['zh-TW'])) || '';
                    if (wpObj.enterLibrary) {
                        void performWorldTeleport(-4.6, 6.5, {
                            destinationName: destName,
                            onArrived: () => { enterLibraryInterior(false); }
                        });
                        return;
                    }
                    void performWorldTeleport(wpObj.x, wpObj.z, {
                        destinationName: destName,
                        noticeText: tr(`已傳送至：${wpObj.name['zh-TW']}`, `Teleported to ${wpObj.name.en}`, `${wpObj.name.ja}へワープしました`)
                    });
                };
            }
            const quickCook = document.getElementById('lzhW3dMapQuickCookBtn');
            if (quickCook) quickCook.onclick = () => openSubPanel('cooking');
            const quickAsc = document.getElementById('lzhW3dMapQuickAscendBtn');
            if (quickAsc) quickAsc.onclick = () => openSubPanel('ascension');
            return;
        }
        if (subPanel === 'mail' && MODS.WorldSystems) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            box.innerHTML = MODS.WorldSystems.renderMailboxHtml({ selectedMailId });
            const closeMail = document.getElementById('lzhW3dMailCloseBtn');
            if (closeMail) closeMail.onclick = closeSubPanel;
            box.querySelectorAll('[data-mail-pick]').forEach((b) => {
                b.onclick = () => { selectedMailId = b.getAttribute('data-mail-pick') || ''; renderSubOverlay(); };
            });
            const claimBtn = document.getElementById('lzhW3dMailClaimBtn');
            if (claimBtn) {
                claimBtn.onclick = () => {
                    const mid = claimBtn.getAttribute('data-mail-claim');
                    const res = MODS.WorldSystems.claimMailRewards(mid, save, persistSave);
                    if (res && res.ok) {
                        if (typeof global.showToast === 'function') global.showToast(tr('已領取信件附件獎勵！', 'Mail rewards claimed!', '添付アイテムを受け取りました！'), 'success');
                        updateWorldHud();
                        renderSubOverlay();
                    }
                };
            }
            return;
        }
        if (subPanel === 'daily_supply' && MODS.WorldSystems) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            box.innerHTML = MODS.WorldSystems.renderDailySupplyHtml({ save, quizState: dailyQuizState });
            const closeSup = document.getElementById('lzhW3dSupplyCloseBtn');
            if (closeSup) closeSup.onclick = () => { dailyQuizState = null; closeSubPanel(); };
            box.querySelectorAll('[data-supply-claim]').forEach((b) => {
                b.onclick = () => {
                    const id = b.getAttribute('data-supply-claim');
                    const m = MODS.WorldSystems.getDailySupplyMilestones().find((x) => x.id === id);
                    if (!m || m.cur < m.need) return;
                    const tKey = MODS.WorldSystems.todayDateKey();
                    if (!save.dailySupplyClaimed) save.dailySupplyClaimed = {};
                    if (!save.dailySupplyClaimed[tKey]) save.dailySupplyClaimed[tKey] = {};
                    if (save.dailySupplyClaimed[tKey][id]) return;
                    const rw = m.rewards || {};
                    if (global.LZHGamification) {
                        if (rw.ciyaStones) global.LZHGamification.addCurrency('ciyaStones', rw.ciyaStones);
                        if (rw.crimsonBells) global.LZHGamification.addCurrency('crimsonBells', rw.crimsonBells);
                        if (rw.coins) global.LZHGamification.addCoins(rw.coins, '每日刷卡補給');
                    }
                    if (rw.ingredients) save.ingredients = (Number(save.ingredients) || 0) + rw.ingredients;
                    if (rw.fullStone && save.magicStone) save.magicStone.durability = 100;
                    save.dailySupplyClaimed[tKey][id] = true;
                    persistSave();
                    updateWorldHud();
                    if (typeof global.showToast === 'function') global.showToast(tr('已領取每日刷卡補給！', 'Daily supply claimed!', '毎日補給を受け取りました！'), 'success');
                    renderSubOverlay();
                };
            });
            const startQuizBtn = document.getElementById('lzhW3dStartDailyQuizBtn');
            if (startQuizBtn) {
                startQuizBtn.onclick = () => {
                    dailyQuizState = { idx: 0, correct: 0, questions: [pickVocabQuestion(false), pickVocabQuestion(false), pickVocabQuestion(false)] };
                    renderSubOverlay();
                };
            }
            box.querySelectorAll('[data-daily-quiz-opt]').forEach((b) => {
                b.onclick = () => {
                    if (!dailyQuizState) return;
                    const q = dailyQuizState.questions[dailyQuizState.idx];
                    const chosen = q.options[Number(b.getAttribute('data-daily-quiz-opt'))];
                    if (chosen === q.answer) dailyQuizState.correct += 1;
                    dailyQuizState.idx += 1;
                    if (dailyQuizState.idx >= dailyQuizState.questions.length) {
                        const tKey = MODS.WorldSystems.todayDateKey();
                        if (!save.dailySupplyClaimed) save.dailySupplyClaimed = {};
                        if (!save.dailySupplyClaimed[tKey]) save.dailySupplyClaimed[tKey] = {};
                        save.dailySupplyClaimed[tKey].daily_quiz_3 = true;
                        save.ingredients = (Number(save.ingredients) || 0) + 4;
                        if (global.LZHGamification) {
                            global.LZHGamification.addCoins(300, '每日大世界答題補給');
                            global.LZHGamification.addCurrency('ciyaStones', 60);
                        }
                        const rightCnt = dailyQuizState.correct;
                        dailyQuizState = null;
                        persistSave();
                        updateWorldHud();
                        if (typeof global.showToast === 'function') {
                            global.showToast(tr(`隨堂答題完成（答對 ${rightCnt}/3）！獲得食材 ×4、金幣 ×300、次亞石 ×60`, `Daily quiz done (${rightCnt}/3)! +4 Ingredients, +300 Coins, +60 Ciya`, `クイズ完了（${rightCnt}/3正解）！報酬獲得！`), 'success');
                        }
                    }
                    renderSubOverlay();
                };
            });
            return;
        }
        if (subPanel === 'cooking' && MODS.WorldSystems) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            box.innerHTML = MODS.WorldSystems.renderCookingHtml({
                save,
                cookSession,
                selectedRecipeId,
                lastCookResult
            });
            const closeCook = document.getElementById('lzhW3dCookCloseBtn');
            if (closeCook) closeCook.onclick = () => { cookSession = null; lastCookResult = null; closeSubPanel(); };
            box.querySelectorAll('[data-cook-recipe]').forEach((b) => {
                b.onclick = () => { selectedRecipeId = b.getAttribute('data-cook-recipe') || 'dish_fox_skewer'; lastCookResult = null; renderSubOverlay(); };
            });
            const startCook = document.getElementById('lzhW3dStartCookBtn');
            if (startCook) {
                startCook.onclick = () => {
                    const rid = startCook.getAttribute('data-recipe-id');
                    const rec = MODS.WorldSystems.COOK_RECIPES.find((r) => r.id === rid);
                    if (!rec || (Number(save.ingredients) || 0) < rec.costIng) return;
                    save.ingredients = Math.max(0, (Number(save.ingredients) || 0) - rec.costIng);
                    persistSave();
                    lastCookResult = null;
                    cookSession = {
                        recipe: rec,
                        idx: 0,
                        correct: 0,
                        questions: [pickVocabQuestion(false), pickVocabQuestion(false), pickVocabQuestion(false)]
                    };
                    renderSubOverlay();
                };
            }
            box.querySelectorAll('[data-cook-opt]').forEach((b) => {
                b.onclick = () => {
                    if (!cookSession) return;
                    const q = cookSession.questions[cookSession.idx];
                    const chosen = q.options[Number(b.getAttribute('data-cook-opt'))];
                    if (chosen === q.answer) cookSession.correct += 1;
                    cookSession.idx += 1;
                    if (cookSession.idx >= cookSession.questions.length) {
                        const quality = cookSession.correct === 3 ? 'delicious' : (cookSession.correct === 2 ? 'normal' : 'suspicious');
                        const key = `${cookSession.recipe.id}:${quality}`;
                        if (!save.foodBag) save.foodBag = {};
                        save.foodBag[key] = (Number(save.foodBag[key]) || 0) + 1;
                        lastCookResult = { recipe: cookSession.recipe, quality, correct: cookSession.correct };
                        cookSession = null;
                        persistSave();
                    }
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-eat-dish]').forEach((b) => {
                b.onclick = () => {
                    const key = b.getAttribute('data-eat-dish');
                    if (!key || !save.foodBag || (Number(save.foodBag[key]) || 0) <= 0) return;
                    const [rid, quality] = key.split(':');
                    const rec = MODS.WorldSystems.COOK_RECIPES.find((r) => r.id === rid);
                    if (!rec) return;
                    save.foodBag[key] = Math.max(0, Number(save.foodBag[key]) - 1);
                    const mult = quality === 'delicious' ? 1.35 : (quality === 'suspicious' ? 0.65 : 1.0);
                    const val = Math.round(rec.baseVal * mult);
                    if (rec.buffType === 'heal') {
                        worldStats.hp = Math.min(worldStats.maxHp, worldStats.hp + val);
                    } else {
                        if (!save.activeFoodBuffs) save.activeFoodBuffs = {};
                        save.activeFoodBuffs[rec.buffType] = { val, expiresAt: Date.now() + (rec.durationSec || 180) * 1000 };
                    }
                    persistSave();
                    updateWorldHud();
                    if (typeof global.showToast === 'function') {
                        global.showToast(rec.buffType === 'heal'
                            ? tr(`食用料理成功，生命回復 +${val}！`, `Ate dish: HP +${val}!`, `HP +${val} 回復！`)
                            : tr(`食用料理成功，${rec.buffType.toUpperCase()} +${val}% 已生效！`, `Ate dish: ${rec.buffType.toUpperCase()} +${val}% active!`, `${rec.buffType.toUpperCase()} +${val}% 発動！`), 'success');
                    }
                    renderSubOverlay();
                };
            });
            return;
        }
        if (subPanel === 'ascension' && MODS.WorldSystems) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            box.innerHTML = MODS.WorldSystems.renderWorldAscensionExamHtml({ save, exam: ascensionExamState });
            const closeAsc = document.getElementById('lzhW3dAscendCloseBtn');
            if (closeAsc) closeAsc.onclick = () => { ascensionExamState = null; closeSubPanel(); };
            const doneAsc = document.getElementById('lzhW3dAscendDoneBtn');
            if (doneAsc) doneAsc.onclick = () => { ascensionExamState = null; closeSubPanel(); };
            const startAsc = document.getElementById('lzhW3dStartAscendBtn');
            if (startAsc) {
                startAsc.onclick = () => {
                    const qs = [];
                    for (let i = 0; i < 10; i++) qs.push(pickVocabQuestion(false));
                    ascensionExamState = { idx: 0, correct: 0, questions: qs, finished: false, passed: false };
                    renderSubOverlay();
                };
            }
            box.querySelectorAll('[data-ascend-opt]').forEach((b) => {
                b.onclick = () => {
                    if (!ascensionExamState || ascensionExamState.finished) return;
                    const q = ascensionExamState.questions[ascensionExamState.idx];
                    const chosen = q.options[Number(b.getAttribute('data-ascend-opt'))];
                    if (chosen === q.answer) ascensionExamState.correct += 1;
                    ascensionExamState.idx += 1;
                    if (ascensionExamState.idx >= ascensionExamState.questions.length) {
                        ascensionExamState.finished = true;
                        ascensionExamState.passed = ascensionExamState.correct >= 8;
                        if (ascensionExamState.passed) {
                            save.worldLevel = Math.min(9, (Number(save.worldLevel) || 1) + 1);
                            if (global.LZHGamification) {
                                global.LZHGamification.addCurrency('ciyaStones', 160);
                                global.LZHGamification.addCurrency('crimsonBells', 1);
                            }
                            grantDungeonQuantumArmorRecognition('狐安突破試煉');
                            persistSave();
                            updateWorldHud();
                        }
                    }
                    renderSubOverlay();
                };
            });
            return;
        }
        if (subPanel === 'books' && MODS.WorldSystems) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            box.innerHTML = MODS.WorldSystems.renderBooksCodexHtml({ selectedBookId, selectedChapterIdx: selectedBookChapIdx });
            const closeB = document.getElementById('lzhW3dBooksCloseBtn');
            if (closeB) closeB.onclick = closeSubPanel;
            box.querySelectorAll('[data-book-pick]').forEach((b) => {
                b.onclick = () => { selectedBookId = b.getAttribute('data-book-pick') || ''; selectedBookChapIdx = 0; renderSubOverlay(); };
            });
            box.querySelectorAll('[data-book-chap]').forEach((b) => {
                b.onclick = () => { selectedBookChapIdx = Number(b.getAttribute('data-book-chap')) || 0; renderSubOverlay(); };
            });
            return;
        }
        if (subPanel === 'profile_edit' && MODS.WorldSystems) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            const charPool = getCharPool();
            box.innerHTML = MODS.WorldSystems.renderProfileCustomizeHtml({ save, charPool });
            const closeProf = document.getElementById('lzhW3dProfCloseBtn');
            if (closeProf) closeProf.onclick = closeSubPanel;
            const saveTextBtn = document.getElementById('lzhW3dProfSaveTextBtn');
            if (saveTextBtn) {
                saveTextBtn.onclick = () => {
                    const nm = (document.getElementById('lzhW3dProfNameInput')?.value || '').trim();
                    const sig = (document.getElementById('lzhW3dProfSigInput')?.value || '').trim();
                    MODS.WorldSystems.saveProfileCustomization({ nickname: nm, signature: sig });
                    if (typeof global.showToast === 'function') global.showToast(tr('旅者名片已更新並同步！', 'Traveler card updated!', 'プロフィールを更新しました！'), 'success');
                    renderSubOverlay();
                };
            }
            box.querySelectorAll('[data-prof-avatar]').forEach((b) => {
                b.onclick = () => {
                    const nextUrl = b.getAttribute('data-prof-avatar') || '';
                    if (typeof global.selectProfileCharacterAvatar === 'function') {
                        global.selectProfileCharacterAvatar(nextUrl);
                    } else {
                        MODS.WorldSystems.saveProfileCustomization({ customAvatarUrl: nextUrl });
                        if (typeof global.showToast === 'function') {
                            global.showToast(nextUrl
                                ? tr('已更換角色頭像並同步主程式！', 'Character avatar synced!', 'アイコンを変更・同期しました！')
                                : tr('已成功換回原本的帳號頭像！', 'Restored your original account avatar!', '元のアイコンに戻しました！'), 'success');
                        }
                    }
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-prof-banner]').forEach((b) => {
                b.onclick = () => {
                    MODS.WorldSystems.saveProfileCustomization({ bannerId: b.getAttribute('data-prof-banner') || 'default' });
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-prof-showcase]').forEach((b) => {
                b.onclick = () => {
                    const cid = b.getAttribute('data-prof-showcase');
                    const cur = new Set(MODS.WorldSystems.getPlayerCardMeta(save).showcaseCharIds || []);
                    if (cur.has(cid)) cur.delete(cid);
                    else if (cur.size < 8) cur.add(cid);
                    MODS.WorldSystems.saveProfileCustomization({ showcaseCharIds: Array.from(cur) });
                    renderSubOverlay();
                };
            });
            return;
        }
        if (subPanel === 'character' && MODS.GenshinUI) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            const gami = global.LZHGamification;
            const wallet = gami ? gami.getWallet() : { coins: 0 };
            const charPool = getCharPool();
            const weaponPool = getWeaponPool();
            box.innerHTML = MODS.GenshinUI.renderCharacterDetailHtml({
                save,
                charPool,
                weaponPool,
                selectedCharId: gcharSelectedId || save.equippedCharId,
                activeTab: gcharActiveTab,
                selectedQaSlot: gcharSelectedQaSlot,
                selectedQaItemId: gcharSelectedQaItemId,
                selectedReconTier: gcharSelectedReconTier,
                selectedTalentIdx: gcharSelectedTalentIdx,
                talentSubTab: gcharTalentSubTab,
                selectedProfileTopic: gcharSelectedProfileTopic,
                qaFeedbackMsg: gcharQaFeedback,
                coins: wallet.coins || 0
            });
            const stageEl = document.getElementById('lzhGchar3dStage');
            const selChar = charPool.find((c) => c.id === (gcharSelectedId || save.equippedCharId)) || getEquippedChar();
            if (stageEl) void MODS.GenshinUI.mountCharacter3dTurntable(stageEl, selChar);
            else if (typeof MODS.GenshinUI.pauseActiveStage === 'function') MODS.GenshinUI.pauseActiveStage();

            const closeG = document.getElementById('lzhGcharCloseBtn');
            if (closeG) closeG.onclick = closeSubPanel;
            const closeDrawer = document.getElementById('lzhGcharCloseDetailDrawer');
            if (closeDrawer) {
                closeDrawer.onclick = () => {
                    gcharSelectedQaItemId = '';
                    gcharSelectedReconTier = 0;
                    gcharSelectedTalentIdx = -1;
                    gcharSelectedProfileTopic = '';
                    renderSubOverlay();
                };
            }
            box.querySelectorAll('[data-gchar-select]').forEach((b) => {
                b.onclick = () => {
                    gcharSelectedId = b.getAttribute('data-gchar-select') || gcharSelectedId;
                    gcharSelectedQaItemId = '';
                    gcharSelectedReconTier = 0;
                    gcharSelectedTalentIdx = -1;
                    gcharSelectedProfileTopic = '';
                    gcharQaFeedback = '';
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-gchar-tab]').forEach((b) => {
                b.onclick = () => {
                    gcharActiveTab = b.getAttribute('data-gchar-tab') || 'attributes';
                    gcharSelectedQaItemId = '';
                    gcharSelectedReconTier = 0;
                    gcharSelectedTalentIdx = -1;
                    gcharSelectedProfileTopic = '';
                    gcharQaFeedback = '';
                    renderSubOverlay();
                };
            });
            const lvBtn = document.getElementById('lzhGcharLevelUpBtn');
            if (lvBtn) {
                lvBtn.onclick = () => {
                    const lv = Math.max(1, Number(save.charLevels?.[selChar.id]) || 1);
                    const cost = 60 + lv * 25;
                    if (gami && gami.spendCurrency && gami.spendCurrency('coins', cost)) {
                        if (!save.charLevels) save.charLevels = {};
                        save.charLevels[selChar.id] = Math.min(90, lv + 1);
                        persistSave();
                        renderSubOverlay();
                    } else if (typeof global.showToast === 'function') {
                        global.showToast(tr(`金幣不足（需要 ${cost} 金幣）`, `Need ${cost} Coins`, `コインが不足しています（${cost}必要）`), 'warning');
                    }
                };
            }
            const partyJumpBtn = document.getElementById('lzhGcharOpenPartyBtn');
            if (partyJumpBtn) {
                partyJumpBtn.onclick = () => openSubPanel('party');
            }
            box.querySelectorAll('[data-gchar-equip-wp]').forEach((b) => {
                b.onclick = () => {
                    equipWeapon(b.getAttribute('data-gchar-equip-wp'));
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-qa-slot]').forEach((b) => {
                b.onclick = () => {
                    gcharSelectedQaSlot = b.getAttribute('data-qa-slot') || 'head';
                    gcharSelectedQaItemId = '';
                    gcharQaFeedback = '';
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-qa-inspect]').forEach((b) => {
                b.onclick = () => {
                    const id = b.getAttribute('data-qa-inspect') || '';
                    gcharSelectedQaItemId = gcharSelectedQaItemId === id ? '' : id;
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-qa-equip-item]').forEach((b) => {
                b.onclick = () => {
                    const itemId = b.getAttribute('data-qa-equip-item');
                    const res = equipQuantumArmorPiece(selChar.id, gcharSelectedQaSlot, itemId);
                    gcharQaFeedback = res.ok ? '' : (res.message || '');
                    renderSubOverlay();
                };
            });
            const unqBtn = document.getElementById('lzhQaUnequipSlotBtn');
            if (unqBtn) {
                unqBtn.onclick = () => {
                    equipQuantumArmorPiece(selChar.id, gcharSelectedQaSlot, '');
                    gcharQaFeedback = '';
                    renderSubOverlay();
                };
            }
            box.querySelectorAll('[data-recon-pick]').forEach((b) => {
                b.onclick = () => {
                    const tier = Number(b.getAttribute('data-recon-pick')) || 0;
                    gcharSelectedReconTier = gcharSelectedReconTier === tier ? 0 : tier;
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-talent-pick]').forEach((b) => {
                b.onclick = () => {
                    const idx = Number(b.getAttribute('data-talent-pick'));
                    gcharSelectedTalentIdx = gcharSelectedTalentIdx === idx ? -1 : idx;
                    gcharTalentSubTab = 'intro';
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-talent-subtab]').forEach((b) => {
                b.onclick = () => {
                    gcharTalentSubTab = b.getAttribute('data-talent-subtab') === 'stats' ? 'stats' : 'intro';
                    renderSubOverlay();
                };
            });
            box.querySelectorAll('[data-profile-topic]').forEach((b) => {
                b.onclick = () => {
                    const topic = b.getAttribute('data-profile-topic') || '';
                    gcharSelectedProfileTopic = gcharSelectedProfileTopic === topic ? '' : topic;
                    renderSubOverlay();
                };
            });
            const openBooksBtn = document.getElementById('lzhGcharOpenBooksBtn');
            if (openBooksBtn) openBooksBtn.onclick = () => openSubPanel('books');
            const wishJump = document.getElementById('lzhGcharGotoWishBtn');
            if (wishJump) wishJump.onclick = () => openSubPanel('wish');
            return;
        }
        if (subPanel === 'sys_settings' && MODS.GenshinUI) {
            box.classList.remove('p-4');
            box.classList.add('p-0');
            box.innerHTML = MODS.GenshinUI.renderSystemSettingsHtml({
                save,
                settingsTab: sysSettingsTab,
                volHtml: global.LZHAchievements ? global.LZHAchievements.buildVolumeSliderMarkup() : ''
            });
            if (global.LZHAchievements) global.LZHAchievements.bindVolumeSliders(box);
            const closeS = document.getElementById('lzhW3dSysSetCloseBtn');
            if (closeS) closeS.onclick = closeSubPanel;
            box.querySelectorAll('[data-w3d-set-tab]').forEach((b) => {
                b.onclick = () => { sysSettingsTab = b.getAttribute('data-w3d-set-tab') || 'control'; renderSubOverlay(); };
            });
            const examTog = document.getElementById('lzhSetToggleExamCombatBtn');
            if (examTog) {
                examTog.onclick = () => {
                    save.examCombatMode = !save.examCombatMode;
                    persistSave();
                    renderSubOverlay();
                };
            }
            const applyCamCfg = () => {
                if (!save.worldSettings) save.worldSettings = {};
                persistSave();
                if (controller && controller.setCameraConfig) {
                    controller.setCameraConfig({
                        sensX: save.worldSettings.camSensX,
                        sensY: save.worldSettings.camSensY,
                        autoRecenter: save.worldSettings.autoRecenter,
                        defaultCamDist: save.worldSettings.defaultCamDist
                    });
                }
            };
            const sx = document.getElementById('lzhSetSensX');
            if (sx) sx.oninput = () => { save.worldSettings.camSensX = Number(sx.value); save.camSensitivity = Number(sx.value); const v = document.getElementById('lzhSetSensXVal'); if (v) v.textContent = Number(sx.value).toFixed(1); applyCamCfg(); };
            const sy = document.getElementById('lzhSetSensY');
            if (sy) sy.oninput = () => { save.worldSettings.camSensY = Number(sy.value); const v = document.getElementById('lzhSetSensYVal'); if (v) v.textContent = Number(sy.value).toFixed(1); applyCamCfg(); };
            const cd = document.getElementById('lzhSetCamDist');
            if (cd) cd.oninput = () => { save.worldSettings.defaultCamDist = Number(cd.value); const v = document.getElementById('lzhSetCamDistVal'); if (v) v.textContent = Number(cd.value).toFixed(1); applyCamCfg(); };
            const arBtn = document.getElementById('lzhSetAutoRecenter');
            if (arBtn) arBtn.onclick = () => { save.worldSettings.autoRecenter = !(save.worldSettings.autoRecenter !== false); applyCamCfg(); renderSubOverlay(); };
            const scBtn = document.getElementById('lzhSetSmartCam');
            if (scBtn) scBtn.onclick = () => { save.worldSettings.smartCombatCam = !(save.worldSettings.smartCombatCam !== false); applyCamCfg(); renderSubOverlay(); };
            box.querySelectorAll('[data-w3d-set-quality]').forEach((b) => {
                b.onclick = () => { applyQualityEverywhere(b.getAttribute('data-w3d-set-quality')); renderSubOverlay(); };
            });
            const repBtn = document.getElementById('lzhSetReplayPrologueBtn');
            if (repBtn) repBtn.onclick = () => { closeSubPanel(); void startPrologueFlow(true); };
            const descBtn = document.getElementById('lzhSetPreviewDescentBtn');
            if (descBtn) descBtn.onclick = () => { closeSubPanel(); if (MODS.Cutscenes && engine && playerRig) void MODS.Cutscenes.playReEntrySoulDescent(engine, playerRig, document.getElementById('lzhWorld3dHost'), (v) => { worldTimeStopped = Boolean(v); }); };
            const unstuckBtn = document.getElementById('lzhSetUnstuckBtn');
            if (unstuckBtn) unstuckBtn.onclick = () => {
                closeSubPanel();
                void performWorldTeleport(0, 10, {
                    destinationName: tr('新手村中央廣場', 'Starter Village Plaza', '始まりの村・中央広場'),
                    noticeText: tr('已脫困並傳送回新手村中央廣場', 'Teleported to Village Plaza', '始まりの村広場へ戻りました')
                });
            };
            return;
        }
        if (subPanel === 'settings') {
            box.classList.remove('p-4', 'bg-black/60', 'backdrop-blur-sm');
            box.classList.add('p-0', 'bg-transparent');
        } else {
            box.classList.remove('p-0', 'bg-transparent');
            box.classList.add('p-4', 'bg-black/60', 'backdrop-blur-sm');
        }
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
            const bindClick = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
            bindClick('lzhW3dPauseBackdropClose', closeSubPanel);
            bindClick('lzhW3dMenuEditProfileBtn', () => openSubPanel('profile_edit'));
            bindClick('lzhW3dMenuWorldLvBtn', () => openSubPanel('ascension'));
            bindClick('lzhW3dMenuAvatarTap', () => {
                if (!isCurrentUserAdmin() && !isStagingEnvironment()) return;
                menuAvatarTapCount += 1;
                if (menuAvatarTapTimer) clearTimeout(menuAvatarTapTimer);
                menuAvatarTapTimer = setTimeout(() => { menuAvatarTapCount = 0; }, 2400);
                if (menuAvatarTapCount >= 5) {
                    menuAvatarTapCount = 0;
                    closeSubPanel();
                    if (global.AdminConsole && typeof global.AdminConsole.open === 'function') {
                        void global.AdminConsole.open({ fromWorld3d: true, allowStagingBypass: isStagingEnvironment() });
                    } else if (typeof global.openAdminConsole === 'function') {
                        global.openAdminConsole();
                    }
                } else if (menuAvatarTapCount >= 3 && typeof global.showToast === 'function') {
                    global.showToast(tr(`再點擊頭像 ${5 - menuAvatarTapCount} 次開啟管理員面板`, `Tap ${5 - menuAvatarTapCount} more times for Admin Console`, `あと${5 - menuAvatarTapCount}回タップで管理パネル`), 'info');
                }
            });
            bindClick('lzhW3dSubGoParty', () => openSubPanel('party'));
            bindClick('lzhW3dRailParty', () => openSubPanel('party'));
            bindClick('lzhW3dSubGoCharDetail', () => openSubPanel('character', 'attributes'));
            bindClick('lzhW3dSubGoQuantumArmor', () => openSubPanel('character', 'quantum_armor'));
            bindClick('lzhW3dSubGoMap', () => openSubPanel('map'));
            bindClick('lzhW3dRailMap', () => openSubPanel('map'));
            bindClick('lzhW3dSubGoWish', () => openSubPanel('wish'));
            bindClick('lzhW3dSubGoMail', () => {
                if (MODS.WorldSystems) void MODS.WorldSystems.syncWorldMailFromCloud().then(() => { if (subPanel === 'mail') renderSubOverlay(); });
                openSubPanel('mail');
            });
            bindClick('lzhW3dRailMail', () => openSubPanel('mail'));
            bindClick('lzhW3dSubGoCook', () => openSubPanel('cooking'));
            bindClick('lzhW3dSubGoDailySupply', () => openSubPanel('daily_supply'));
            bindClick('lzhW3dSubGoAchievements', () => {
                closeSubPanel();
                if (global.LZHAchievements && typeof global.LZHAchievements.open === 'function') {
                    global.LZHAchievements.open();
                    setTimeout(() => {
                        const achMod = document.getElementById('achievementsModal') || document.getElementById('lzhAchievementsModal');
                        if (achMod) achMod.style.zIndex = '220';
                    }, 30);
                }
            });
            bindClick('lzhW3dSubGoBooks', () => openSubPanel('books'));
            bindClick('lzhW3dSubGoAscension', () => openSubPanel('ascension'));
            bindClick('lzhW3dSubOpenSysSettings', () => openSubPanel('sys_settings', 'control'));
            bindClick('lzhW3dRailSettings', () => openSubPanel('sys_settings', 'control'));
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

    async function performWorldTeleport(x, z, opts = {}) {
        if (isTeleporting || !controller || !engine) return false;
        isTeleporting = true;
        const host = document.getElementById('lzhWorld3dHost');
        const destName = opts.destinationName || tr('目標錨點', 'Destination', '目的地');
        const prevStopped = worldTimeStopped;
        worldTimeStopped = true;
        clearEnemyProjectiles();

        try {
            if (playerRig && typeof playerRig.spawnSkillBurst === 'function') {
                playerRig.spawnSkillBurst(0x0A84FF);
            }
            const doSyncMove = async (setStatus) => {
                if (typeof setStatus === 'function') {
                    setStatus(tr('正在等待目標區地圖與 3D 建築資源載入...', 'Waiting for target area models & terrain...', '移動先マップと建築を読み込み中...'));
                }
                if (mapData && typeof mapData.whenReady === 'function') {
                    await mapData.whenReady(2600);
                }
                if (!controller || !engine) return;
                controller.teleportTo(x, z);
                if (mapData && typeof mapData.forceSyncArea === 'function') {
                    mapData.forceSyncArea(x, z);
                }
                if (engine && typeof engine.updateShadowFocus === 'function') {
                    engine.updateShadowFocus(x, z);
                }
                // 推進 3 幀 WebGL 預熱，確保目標區域鏡頭、光照與貼圖完全穩定後才淡出過場
                if (typeof setStatus === 'function') {
                    setStatus(tr('正在同步視角與光照渲染...', 'Warming up destination shaders...', 'カメラとライティングを同期中...'));
                }
                for (let f = 0; f < 3; f++) {
                    await new Promise((r) => requestAnimationFrame(r));
                    try {
                        if (controller && typeof controller.step === 'function') {
                            controller.step(0.016, performance.now(), { locked: true });
                        }
                        if (mapData && typeof mapData.forceSyncArea === 'function') {
                            mapData.forceSyncArea(x, z);
                        }
                        if (engine && typeof engine.renderFrame === 'function') {
                            engine.renderFrame();
                        }
                    } catch (_) {}
                }
            };

            if (MODS.Cutscenes && typeof MODS.Cutscenes.playTeleportTransition === 'function' && host) {
                await MODS.Cutscenes.playTeleportTransition(host, {
                    destinationName: destName,
                    minHoldMs: Number(opts.minHoldMs) || 680,
                    onMidpoint: doSyncMove
                });
            } else {
                await doSyncMove();
            }

            if (playerRig && typeof playerRig.spawnSkillBurst === 'function') {
                playerRig.spawnSkillBurst(0x38BDF8);
            }
            if (opts.noticeText) showWorldNotice(opts.noticeText);
            if (typeof opts.onArrived === 'function') opts.onArrived();
            return true;
        } finally {
            worldTimeStopped = prevStopped;
            isTeleporting = false;
        }
    }

    function teleportAndChallengeAbyssBoss() {
        if (!mapData || !controller) return;
        const boss = mapData.entities.find((e) => e.type === 'boss');
        if (!boss) return;
        boss.alive = true;
        boss.hp = boss.maxHp;
        boss.mesh.visible = true;
        void performWorldTeleport(0, -62, {
            destinationName: tr('北境深淵遺跡高台', 'Abyss Ruins Plateau', '北境・深淵遺跡の高台'),
            onArrived: () => { startCombat(boss); }
        });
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

        host.innerHTML = MODS.HudUI.renderWorldViewportMarkup({ ch, wp, abyssCount, worldStats, magicStone: save.magicStone, partyMembers: getActivePartyChars(), save, tr });
        refreshHudPartyRail();
        if (MODS.WorldSystems) {
            void MODS.WorldSystems.syncWorldMailFromCloud().then(() => updateWorldHud());
        }
        const onPartyKey = (e) => {
            if (!document.body || !document.body.classList.contains('lzh-w3d-open')) return;
            const tTag = String(e.target?.tagName || '').toUpperCase();
            if (tTag === 'INPUT' || tTag === 'TEXTAREA' || tTag === 'SELECT' || e.target?.isContentEditable) return;
            if (e.code === 'Escape' || e.key === 'Escape') {
                if (global.AdminConsole && typeof global.AdminConsole.isOpen === 'function' && global.AdminConsole.isOpen()) return;
                e.preventDefault();
                if (subPanel) { closeSubPanel(); return; }
                if (!worldTimeStopped && !combatState) openSubPanel('settings');
                return;
            }
            if (worldTimeStopped || combatState || subPanel) return;
            const kLow = String(e.key || '').toLowerCase();
            if (e.code === 'KeyM' || kLow === 'm') {
                e.preventDefault();
                openSubPanel('map');
                return;
            }
            if (e.code === 'KeyC' || kLow === 'c') {
                e.preventDefault();
                openSubPanel('character', 'attributes');
                return;
            }
            if (e.code === 'KeyL' || kLow === 'l') {
                e.preventDefault();
                openSubPanel('party');
                return;
            }
            const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
            if (idx >= 0) {
                e.preventDefault();
                const party = getActivePartyChars();
                if (party[idx] && party[idx].id !== save.equippedCharId) equipChar(party[idx].id);
            }
        };
        document.addEventListener('keydown', onPartyKey, true);
        cleanupFns.push(() => document.removeEventListener('keydown', onPartyKey, true));
        if (MODS.Cutscenes) MODS.Cutscenes.showElementalLoader(host, tr('正在構築異界新手村', 'Loading Starter Village', '始まりの村を構築中'));

        const bindHud = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
        bindHud('lzhW3dPaimonMenuBtn', () => openSubPanel('settings'));
        bindHud('lzhW3dMiniMapBtn', () => openSubPanel('map'));
        bindHud('lzhW3dMailHudBtn', () => {
            if (MODS.WorldSystems) void MODS.WorldSystems.syncWorldMailFromCloud().then(() => { if (subPanel === 'mail') renderSubOverlay(); updateWorldHud(); });
            openSubPanel('mail');
        });
        bindHud('lzhW3dSupplyHudBtn', () => openSubPanel('daily_supply'));
        bindHud('lzhW3dCookHudBtn', () => openSubPanel('cooking'));
        bindHud('lzhW3dWishBtn', () => openSubPanel('wish'));
        bindHud('lzhW3dArmoryBtn', () => openSubPanel('character', 'attributes'));
        bindHud('lzhW3dStoneRepairBtn', triggerMagicStoneRepair);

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
        huanGuide = MODS.CharacterLoader.createHuanGuideMesh(engine.THREE, engine.scene, engine);

        // 全遊戲統一原神式右側靠近拾取與互動清單（涵蓋怪物掉落物、寶箱、NPC、水晶、圖書館與考試廳）
        interactionMgr = MODS.InteractionSystem
            ? MODS.InteractionSystem.createInteractionManager({
                mountEl: host,
                engine,
                getTerrainHeight: (x, z) => (mapData ? mapData.getTerrainHeightAt(x, z) : 0),
                onLootToast: (label) => showWorldNotice(label)
            })
            : null;

        if (interactionMgr && mapData && Array.isArray(mapData.entities)) {
            for (const ent of mapData.entities) {
                if (ent.type === 'slime' || ent.type === 'boss') continue;
                const icon = ent.type === 'chest' ? 'chest'
                    : (ent.type === 'crystal' ? 'crystal'
                        : (ent.type === 'library_npc' || ent.type === 'library_door' ? 'book' : 'talk'));
                interactionMgr.register({
                    id: 'ent_' + (ent.id || Math.random()),
                    getPos: () => ent.mesh && ent.mesh.position,
                    radius: ent.type === 'chest' ? 2.9 : 3.6,
                    priority: ent.type === 'chest' ? 12 : 4,
                    icon,
                    rarity: ent.rarity || (ent.type === 'crystal' ? 4 : 3),
                    label: ent.type === 'chest' ? tr(`開啟 ${ent.name}`, `Open ${ent.name}`, `${ent.name}を開く`) : ent.name,
                    isEnabled: () => Boolean(ent.alive && !(ent.type === 'chest' && ent.opened) && !combatState && !subPanel && !(global.LZHLibrary && global.LZHLibrary.isOpen && global.LZHLibrary.isOpen())),
                    onInteract: () => {
                        if (ent.type === 'chest' && !ent.opened) {
                            ent.opened = true;
                            if (typeof ent.setOpenedVisual === 'function') ent.setOpenedVisual();
                            if (playerRig && playerRig.triggerPickupAnim) playerRig.triggerPickupAnim();
                            const cPos = ent.mesh.position;
                            const coins = ent.rarity >= 5 ? 180 : 95;
                            const stones = ent.rarity >= 5 ? 40 : 20;
                            interactionMgr.spawnLootDrop({
                                kind: 'crystal',
                                rarity: ent.rarity || 4,
                                x: cPos.x + 0.4,
                                y: cPos.y + 0.9,
                                z: cPos.z + 0.3,
                                label: tr(`拾取 次亞石 ×${stones}`, `Pick up Ciya Stones ×${stones}`, `拾う 次亜石 ×${stones}`),
                                onCollect: () => {
                                    if (global.LZHGamification) global.LZHGamification.addCurrency('ciyaStones', stones, `開啟寶箱 ${ent.name}`);
                                    updateWorldHud();
                                }
                            });
                            interactionMgr.spawnLootDrop({
                                kind: 'coin',
                                rarity: 4,
                                x: cPos.x - 0.4,
                                y: cPos.y + 0.9,
                                z: cPos.z - 0.2,
                                label: tr(`拾取 金幣 ×${coins}`, `Pick up Coins ×${coins}`, `拾う コイン ×${coins}`),
                                onCollect: () => {
                                    if (global.LZHGamification) global.LZHGamification.addCoins(coins, `開啟寶箱 ${ent.name}`);
                                    updateWorldHud();
                                }
                            });
                            showWorldNotice(tr(`已開啟 ${ent.name}！靠近發光戰利品拾取獎勵`, `Opened ${ent.name}! Walk close to loot.`, `${ent.name}を開封！戦利品を拾おう`));
                            return;
                        }
                        handleInteractWithEntity(ent);
                    }
                });
            }
        }

        controller = MODS.Controller.createWorldController({
            engine,
            mapData,
            getChar: getEquippedChar,
            initialSensitivity: save.camSensitivity || 1.0,
            initialSensX: save.worldSettings?.camSensX ?? save.camSensitivity ?? 1.0,
            initialSensY: save.worldSettings?.camSensY ?? save.camSensitivity ?? 1.0,
            initialAutoRecenter: save.worldSettings?.autoRecenter !== false,
            onAttackHitEntity: handleAttackHitEntity,
            onSkillHitEntity: handleSkillHitEntity,
            onMagicStoneRepair: triggerMagicStoneRepair,
            onInteractKey: () => {
                if (interactionMgr && interactionMgr.triggerPrimary()) return true;
                if (nearestInteractable && handleInteractWithEntity(nearestInteractable)) return true;
                return false;
            },
            onHudTick: updateDynamicHudControls,
            isModalBlocked: () => Boolean(worldTimeStopped || combatState || subPanel || (global.LZHLibrary && global.LZHLibrary.isOpen && global.LZHLibrary.isOpen()))
        });
        if (save.worldSettings?.defaultCamDist) controller.setCamDist(save.worldSettings.defaultCamDist);

        await rebuildPlayerRig();
        if (myBootSeq !== worldBootSeq) return;
        if (MODS.Cutscenes) MODS.Cutscenes.hideElementalLoader(host);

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

            // 徹底杜絕雙 WebGL 同時滿載當機：開啟全螢幕子面板（角色詳情／隊伍配置／地圖／烹飪／書籍等）時暫停背景大世界渲染！
            const fullscreenOverlayOpen = Boolean(subPanel && subPanel !== 'settings');
            if (fullscreenOverlayOpen) return;

            if (!worldTimeStopped) {
                if (controller) controller.step(dt, nowEpoch);
                const pPos = (playerRig && playerRig.playerGroup) ? playerRig.playerGroup.position : null;
                if (mapData) mapData.update(dt, now, pPos);
                if (pPos) {
                    const mmDot = document.getElementById('lzhW3dMiniMapPlayer');
                    if (mmDot) {
                        mmDot.style.left = `${Math.max(8, Math.min(92, 50 + (pPos.x / 118) * 44)).toFixed(1)}%`;
                        mmDot.style.top = `${Math.max(8, Math.min(92, 50 + (pPos.z / 118) * 44)).toFixed(1)}%`;
                    }
                }

                // 更新史萊姆、深淵魔偶、魔王反擊 AI、水晶與圖書館互動點 + 靠近提示
                updateMonsterCombatAI(dt, nowEpoch, pPos);
                let nearest = null;
                let bestDist = 4.9;
                const activeEnts = mapData && typeof mapData.getActiveEntities === 'function' ? mapData.getActiveEntities() : (mapData ? mapData.entities : []);
                if (mapData && pPos) {
                    for (const ent of activeEnts) {
                        if (!ent.alive) continue;
                        ent.phase += dt * 2.4;
                        if (ent.type === 'slime') {
                            const bounce = ent.aiState === 'windup' ? 0.08 : (ent.monsterKind === 'sentinel' ? 0.16 : 0.36);
                            ent.mesh.position.y = ent.baseY + Math.abs(Math.sin(ent.phase)) * bounce;
                        } else if (ent.type === 'crystal') {
                            ent.mesh.rotation.y += dt * 1.8;
                            ent.mesh.position.y = ent.baseY + Math.sin(ent.phase) * 0.22;
                        } else if (ent.type === 'boss') {
                            if (ent.aiState === 'idle') ent.mesh.rotation.y += dt * 0.55;
                            ent.mesh.position.y = ent.baseY + Math.sin(ent.phase * 0.7) * 0.30;
                        } else if (ent.type === 'library_door' && ent.emblemBook) {
                            ent.emblemBook.rotation.y += dt * 1.2;
                        }
                        const d = pPos.distanceTo(ent.mesh.position);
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
                // 統一由原神式右側靠近互動清單接管所有拾取／NPC／寶箱／掉落物顯示，隱藏舊版底部膠囊鈕
                if (interactionMgr && pPos) {
                    const blockedNow = Boolean(combatState || subPanel || (global.LZHLibrary && global.LZHLibrary.isOpen && global.LZHLibrary.isOpen()));
                    interactionMgr.update(dt, blockedNow ? null : pPos, now / 1000);
                }
                if (promptEl) {
                    promptEl.classList.add('hidden');
                }
            }

            if (engine) engine.renderFrame();
        };
        animFrameId = requestAnimationFrame(tick);

        // 第二次起進場演出：天界降魂回主角身上（期間周圍萬物時間停止，加裝 3.5s 保險絲防卡死！）
        if (MODS.Cutscenes && !initialFocus && save.prologueDone && !global.__lzhSkipReEntryDescentOnce) {
            const safetyRelease = setTimeout(() => { worldTimeStopped = false; focusWorldViewport(); }, 3500);
            void MODS.Cutscenes.playReEntrySoulDescent(engine, playerRig, host, (stopped) => {
                worldTimeStopped = Boolean(stopped);
                if (!stopped) {
                    clearTimeout(safetyRelease);
                    focusWorldViewport();
                }
            }).finally(() => {
                clearTimeout(safetyRelease);
                worldTimeStopped = false;
                focusWorldViewport();
            });
        } else {
            worldTimeStopped = false;
            focusWorldViewport();
        }
        global.__lzhSkipReEntryDescentOnce = false;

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
        worldTimeStopped = false;
        rigBuildSeq += 1;
        worldBootSeq += 1;
        nearestInteractable = null;
        if (interactionMgr) {
            try { interactionMgr.dispose(); } catch (_) {}
            interactionMgr = null;
        }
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
        clearEnemyProjectiles();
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

    async function startPrologueFlow(isReplay = false, initialFocus = '') {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        disposeThree();
        if (!MODS.Cutscenes) {
            if (!save.pickedStarter) { renderStarterPicker(); return; }
            bootWorldView(initialFocus);
            return;
        }
        syncForcedLandscapeCss({ deferFallback: false });
        await MODS.Cutscenes.playFirstTimePrologue(host, {
            forcedCharId: isReplay ? (save.starterCharId || save.equippedCharId || 'traveler_male') : '',
            quality: save.quality || 'medium',
            onEngineReady: (pe) => {
                activePrologueEngine = pe || null;
                if (activePrologueEngine) syncForcedLandscapeCss({ deferFallback: false });
            },
            onChooseStarter: (picked) => {
                if (save.pickedStarter && save.starterCharId) return;
                const other = getOtherStarterId(picked);
                save.starterCharId = picked;
                save.equippedCharId = picked;
                save.pickedStarter = true;
                save.ownedChars = [picked, ...(save.ownedChars || []).filter((id) => id !== picked && id !== other)];
                persistSave();
            },
            onComplete: (picked) => {
                if (!save.pickedStarter && picked) {
                    const other = getOtherStarterId(picked);
                    save.starterCharId = picked;
                    save.equippedCharId = picked;
                    save.pickedStarter = true;
                    save.ownedChars = [picked, ...(save.ownedChars || []).filter((id) => id !== picked && id !== other)];
                }
                save.prologueDone = true;
                persistSave();
                global.__lzhSkipReEntryDescentOnce = true;
                bootWorldView(initialFocus);
            }
        });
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
        el.classList.add('block');
        if (document.documentElement) document.documentElement.classList.add('lzh-w3d-open-html');
        if (document.body) document.body.classList.add('lzh-w3d-open');
        bindModalViewportListeners();
        lockLandscapeIfSupported();
        if (global.LZHTelemetry) global.LZHTelemetry.track('world3d_enter', { focus: initialFocus || 'explore' });
        const installed = !global.LZHOfflineResources || global.LZHOfflineResources.isPackInstalled('world-3d-pack');
        if (!installed && typeof navigator !== 'undefined' && navigator.onLine === false) {
            renderGateOrDownload();
            return;
        }
        const host = document.getElementById('lzhWorld3dHost');
        if (host && MODS.Cutscenes) {
            MODS.Cutscenes.showElementalLoader(host, tr('正在同步異界檔案與七大屬性', 'Syncing World Data...', '異界データを同期中...'));
        }
        const dataLoadP = MODS.WorldData ? MODS.WorldData.loadAllData() : Promise.resolve();
        if (!save.pickedStarter && global.userData && (global.userData.uid || global.userData.email)) {
            await Promise.all([
                dataLoadP,
                Promise.race([syncWorld3dWithCloud(), new Promise((r) => setTimeout(r, 1200))]).catch(() => {})
            ]);
            sanitizeStarterLock(save);
        } else {
            await dataLoadP;
            void syncWorld3dWithCloud();
        }
        if (!document.body || !document.body.classList.contains('lzh-w3d-open')) return;
        if (!save.pickedStarter || !save.prologueDone) {
            void startPrologueFlow(false, initialFocus);
            return;
        }
        bootWorldView(initialFocus);
    }

    function close() {
        disposeThree();
        unbindModalViewportListeners();
        unlockOrientationIfSupported();
        if (document.documentElement) document.documentElement.classList.remove('lzh-w3d-open-html');
        if (document.body) document.body.classList.remove('lzh-w3d-open');
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('block', 'flex');
        }
        activePrologueEngine = null;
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

    /**
     * 管理員特權介面：允許於管理員面板自由切換藍硯／白影、重設序章、調整全角色等級／重構率與量子鎧認可
     */
    function adminSwitchStarter(targetStarterId) {
        if (!STARTER_IDS.has(targetStarterId)) return false;
        const other = getOtherStarterId(targetStarterId);
        save.starterCharId = targetStarterId;
        save.pickedStarter = true;
        save.ownedChars = [targetStarterId, ...(save.ownedChars || []).filter((id) => id !== targetStarterId && id !== other)];
        if (save.equippedCharId === other || !save.ownedChars.includes(save.equippedCharId)) {
            save.equippedCharId = targetStarterId;
        }
        save.partyIds = [targetStarterId, ...(save.partyIds || []).filter((id) => id !== targetStarterId && id !== other && save.ownedChars.includes(id))].slice(0, 4);
        try {
            const uidKey = getPerUidStarterKey();
            if (uidKey) localStorage.setItem(uidKey, targetStarterId);
        } catch (_) {}
        persistSave();
        if (engine) void rebuildPlayerRig();
        updateWorldHud();
        return true;
    }

    function adminSetPrologueDone(doneBool) {
        save.prologueDone = Boolean(doneBool);
        persistSave();
        return save.prologueDone;
    }

    function adminUpdateCharacterState(charId, patch = {}) {
        if (!charId) return false;
        const otherStarter = getOtherStarterId(save.starterCharId);
        if (STARTER_IDS.has(charId) && charId === otherStarter && patch.owned === true) {
            adminSwitchStarter(charId);
        }
        if (typeof patch.owned === 'boolean' && !STARTER_IDS.has(charId)) {
            if (patch.owned) {
                if (!save.ownedChars.includes(charId)) save.ownedChars.push(charId);
            } else {
                save.ownedChars = save.ownedChars.filter((id) => id !== charId);
                save.partyIds = (save.partyIds || []).filter((id) => id !== charId);
                if (save.equippedCharId === charId) save.equippedCharId = save.starterCharId || save.ownedChars[0] || 'traveler_male';
            }
        }
        if (patch.level !== undefined) {
            if (!save.charLevels) save.charLevels = {};
            save.charLevels[charId] = Math.max(1, Math.min(90, Math.round(Number(patch.level) || 1)));
        }
        if (patch.reconTier !== undefined) {
            if (!save.charConstellations) save.charConstellations = {};
            save.charConstellations[charId] = Math.max(0, Math.min(6, Math.round(Number(patch.reconTier) || 0)));
        }
        persistSave();
        if (engine) void rebuildPlayerRig();
        updateWorldHud();
        return true;
    }

    function adminSetQuantumArmorRecognized(ids) {
        save.recognizedQuantumArmor = Array.isArray(ids) ? Array.from(new Set(ids.filter(Boolean))) : [];
        persistSave();
        return [...save.recognizedQuantumArmor];
    }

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
        openPartySetup: () => openSubPanel('party'),
        openCharacterDetail: (tab = 'attributes') => openSubPanel('character', tab),
        openSystemSettings: (tab = 'control') => openSubPanel('sys_settings', tab),
        openMap: () => openSubPanel('map'),
        openMailbox: () => openSubPanel('mail'),
        openCooking: () => openSubPanel('cooking'),
        openDailySupply: () => openSubPanel('daily_supply'),
        openBooksCodex: () => openSubPanel('books'),
        openAscensionExam: () => openSubPanel('ascension'),
        openProfileCustomize: () => openSubPanel('profile_edit'),
        openPauseMenu: () => openSubPanel('settings'),
        replayPrologue: () => startPrologueFlow(true),
        previewSoulDescent: () => (MODS.Cutscenes && engine && playerRig ? MODS.Cutscenes.playReEntrySoulDescent(engine, playerRig, document.getElementById('lzhWorld3dHost'), (v) => { worldTimeStopped = Boolean(v); }) : null),
        triggerMagicStoneRepair,
        equipQuantumArmor: equipQuantumArmorPiece,
        adminSwitchStarter,
        adminSetPrologueDone,
        adminUpdateCharacterState,
        adminSetQuantumArmorRecognized,
        getCharPool,
        getMagicStoneState: () => ({ ...(save.magicStone || { durability: 100, maxDurability: 100, spareStones: 3 }) }),
        isTimeStopped: () => worldTimeStopped,
        getZone: () => (mapData && mapData.getZone ? mapData.getZone() : 'village'),
        getDoorOpenRatio: () => (mapData && mapData.getDoorOpenRatio ? mapData.getDoorOpenRatio() : 0),
        getSaveSnapshot: () => ({
            ...save,
            ownedChars: [...(save.ownedChars || [])],
            partyIds: [...(save.partyIds || [])],
            recognizedQuantumArmor: [...(save.recognizedQuantumArmor || [])],
            charLevels: { ...(save.charLevels || {}) },
            charConstellations: { ...(save.charConstellations || {}) }
        }),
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
        }),
        getMonstersDebug: () => {
            const ents = mapData && typeof mapData.getActiveEntities === 'function' ? mapData.getActiveEntities() : [];
            return ents.filter((e) => e.type === 'slime' || e.type === 'boss').map((e) => ({
                id: e.id,
                name: e.name,
                kind: e.monsterKind || e.type,
                x: +(e.mesh?.position?.x || 0).toFixed(2),
                z: +(e.mesh?.position?.z || 0).toFixed(2),
                hp: e.hp,
                maxHp: e.maxHp,
                aiState: e.aiState || 'idle',
                overlapsBuilding: mapData && typeof mapData.isPointBlockedForMonster === 'function'
                    ? mapData.isPointBlockedForMonster(e.mesh?.position?.x || 0, e.mesh?.position?.z || 0, 0.45)
                    : false
            }));
        },
        getPlayerHpState: () => ({ hp: worldStats.hp, maxHp: worldStats.maxHp }),
        teleportTo: (x, z) => (controller && controller.teleportTo ? controller.teleportTo(x, z) : false),
        teleportWithAnim: (x, z, name) => performWorldTeleport(x, z, { destinationName: name || '' }),
        previewWishAnim: (rarity = 5, count = 10) => {
            const host = document.getElementById('lzhWorld3dHost');
            if (!host || !MODS.Cutscenes || typeof MODS.Cutscenes.playWishAnimation !== 'function') return false;
            const charPool = getCharPool();
            const kika = charPool.find((c) => c.id === 'kohaku_hanabi') || { id: 'kohaku_hanabi', name: '紅蓮 悸火', rarity: 5 };
            const sample = [];
            for (let i = 0; i < Math.max(1, Number(count) || 1); i++) {
                if (i === 0 && rarity >= 5) sample.push({ kind: 'char', item: kika, rarity: 5, isNew: true, dewBonus: 0, shardBonus: 0 });
                else if (i === 1 && rarity >= 4) sample.push({ kind: 'weapon', item: { id: 'crimson_catalyst_4', name: tr('星焰琉璃法典', 'Starflame Codex', '星焔の法典'), rarity: 4 }, rarity: 4, isNew: true, dewBonus: 0, shardBonus: 2 });
                else sample.push({ kind: 'weapon', item: { id: 'refine_blade_3', name: tr('祭典精鋼鍛刀', 'Shrine Forged Blade', '祭典精鋼の太刀'), rarity: 3 }, rarity: 3, isNew: false, dewBonus: 15, shardBonus: 0 });
            }
            return MODS.Cutscenes.playWishAnimation(host, sample, { poolType: 'limited', byproducts: { dew: 120, shards: 2 } });
        },
        getMapInfo: () => ({
            worldRadius: mapData && mapData.getWorldRadius ? mapData.getWorldRadius() : 118,
            isMapReady: Boolean(mapData && mapData.isMapReady && mapData.isMapReady()),
            isInsideSafeZone: (x, z) => Boolean(mapData && mapData.isInsideSafeZone && mapData.isInsideSafeZone(x, z, 0)),
            monsters: mapData && mapData.entities ? mapData.entities.filter((e) => e.type === 'slime' || e.type === 'boss').map((e) => ({
                id: e.id,
                name: e.name,
                type: e.type,
                x: Number(e.homeX ?? e.mesh?.position?.x ?? 0),
                z: Number(e.homeZ ?? e.mesh?.position?.z ?? 0),
                inSafeZone: Boolean(mapData.isInsideSafeZone && mapData.isInsideSafeZone(e.homeX ?? 0, e.homeZ ?? 0, 0))
            })) : []
        })
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v15.3 — 原神風格 3D 卡通渲染單字大世界冒險模式 (js/world-3d.js)
 *
 * v15.3 五大核心升級：
 *  1. 橫向顯示鎖定與視角防偏移：進入大世界自動鎖定橫屏（含直向旋轉引導提示），徹底修復 resize / 轉向後鏡頭偏移。
 *  2. 動態懸浮虛擬搖桿：左半螢幕任意位置按下即於指尖生成 360° 類比搖桿，放開淡出回歸角落，與右半螢幕視角拖曳零衝突。
 *  3. 真實 3D 重力跳躍物理：新增跳躍鍵（Space / ⬆️ 跳躍）與地形／高台高低落差碰撞。
 *  4. 原神風體力條攀爬系統：新增多座可攀爬遺跡岩壁與觀景石柱，貼壁攀爬、跳躍攀爬加速、登頂自動翻越與圓形體力環 HUD。
 *  5. 開源骨骼人形 3D 模型：整合 Three.js 官方 MIT 授權骨骼人形 GLB（GLTFLoader + AnimationMixer 待機／走路／奔跑骨骼動畫），
 *     離線或載入中無縫使用四肢可動人形模型退回方案，確保 0 錯誤流暢運行。
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'world3dModal';
    const SAVE_KEY = 'lzh_world3d_v15_1_save';
    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';
    const GLTF_LOADER_SPEC = 'three/addons/loaders/GLTFLoader.js';
    const GLTF_LOADER_CDN = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js';

    const HUMANOID_GLB_URLS = {
        female: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/models/gltf/Michelle.glb',
        male: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/models/gltf/Xbot.glb'
    };

    // 可操控 3D 角色資料庫（含男女主角與祈願可抽 4★ / 5★ 角色）
    const CHAR_POOL = [
        { id: 'traveler_female', name: '旅者・月（女主角）', gender: 'female', rarity: 4, element: '星光', starter: true, bodyHex: 0xF8FAFC, accentHex: 0x007AFF, hairHex: 0xF3D08B, haloHex: 0x60A5FA, atkBonus: 1.0, speedBonus: 1.0, skillName: '星辰斬擊' },
        { id: 'traveler_male', name: '旅者・星（男主角）', gender: 'male', rarity: 4, element: '蒼穹', starter: true, bodyHex: 0x1E293B, accentHex: 0x38BDF8, hairHex: 0x94A3B8, haloHex: 0x38BDF8, atkBonus: 1.0, speedBonus: 1.0, skillName: '蒼穹突刺' },
        { id: 'aria_frost', name: '冰霜劍姬・艾莉雅', gender: 'female', rarity: 5, element: '冰', starter: false, limited: true, bodyHex: 0xE0F2FE, accentHex: 0x0284C7, hairHex: 0xBAE6FD, haloHex: 0x7DD3FC, atkBonus: 1.35, speedBonus: 1.08, skillName: '極寒絕影' },
        { id: 'ren_thunder', name: '雷鳴浪人・蓮', gender: 'male', rarity: 5, element: '雷', starter: false, limited: true, bodyHex: 0x312E81, accentHex: 0xA855F7, hairHex: 0xC4B5FD, haloHex: 0xC084FC, atkBonus: 1.4, speedBonus: 1.15, skillName: '紫電一閃' },
        { id: 'lumina_star', name: '星海聖女・露米娜', gender: 'female', rarity: 5, element: '光', starter: false, limited: false, bodyHex: 0xFFFBEB, accentHex: 0xF59E0B, hairHex: 0xFDE68A, haloHex: 0xFBBF24, atkBonus: 1.3, speedBonus: 1.05, skillName: '天星裁決' },
        { id: 'kaito_wind', name: '疾風遊俠・海斗', gender: 'male', rarity: 4, element: '風', starter: false, limited: false, bodyHex: 0x064E3B, accentHex: 0x34D399, hairHex: 0x6EE7B7, haloHex: 0x34D399, atkBonus: 1.15, speedBonus: 1.25, skillName: '翠風連斬' },
        { id: 'mika_flame', name: '熾焰魔導・美佳', gender: 'female', rarity: 4, element: '火', starter: false, limited: false, bodyHex: 0x7F1D1D, accentHex: 0xF97316, hairHex: 0xFCA5A5, haloHex: 0xFB923C, atkBonus: 1.22, speedBonus: 1.05, skillName: '紅蓮爆焰' }
    ];

    const WEAPON_POOL = [
        { id: 'starter_sword', name: '旅者鐵劍', rarity: 3, shape: 'sword', colorHex: 0xCBD5E1, atkAdd: 0, starter: true },
        { id: 'skyward_blade', name: '天空之刃', rarity: 5, shape: 'sword', colorHex: 0x38BDF8, atkAdd: 18, limited: true },
        { id: 'crimson_claymore', name: '赤炎狼末大劍', rarity: 5, shape: 'claymore', colorHex: 0xEF4444, atkAdd: 22, limited: true },
        { id: 'astral_staff', name: '星穹巡禮法杖', rarity: 5, shape: 'staff', colorHex: 0xF59E0B, atkAdd: 20, limited: false },
        { id: 'emerald_spear', name: '蒼翠破風槍', rarity: 4, shape: 'spear', colorHex: 0x10B981, atkAdd: 10, limited: false },
        { id: 'frost_saber', name: '寒霜太刀', rarity: 4, shape: 'sword', colorHex: 0x93C5FD, atkAdd: 10, limited: false }
    ];

    const KOHAKU_BANTER = [
        '小狐：「試著跳上那座古老遺跡岩壁吧！頂端藏著稀有知識水晶喔！」',
        '小狐：「左半邊任意處按下就能滑出動態搖桿，右半邊滑動自由轉視角～」',
        '小狐：「提醒你，北邊高台的深淵魔王正拿著你的錯題本在笑你耶！」',
        '小狐：「攀爬時按跳躍鍵可以加速往上蹬，但要注意右邊的體力條喔！」',
        '小狐：「右上角可以去祈願抽卡！萬一抽到五星神兵記得請我吃烤魚～」'
    ];

    function defaultSave() {
        return {
            pickedStarter: false,
            equippedCharId: 'traveler_female',
            equippedWeaponId: 'starter_sword',
            ownedChars: ['traveler_female', 'traveler_male'],
            ownedWeapons: ['starter_sword'],
            pity4: 0,
            pity5: 0,
            totalWishes: 0,
            quality: 'high',
            camSensitivity: 1.0
        };
    }

    let save = loadSave();
    let THREE_MOD = null;
    let GLTF_LOADER_CLASS = null;
    const glbModelCache = new Map();

    let renderer = null, scene = null, camera = null;
    let playerGroup = null, kohakuFloatGroup = null;
    let playerMixer = null;
    let playerActions = { idle: null, walk: null, run: null, active: null };
    let playerFallbackLimbs = null;
    let animFrameId = null;
    let entities = [];
    let climbables = [];
    let keys = {};
    let joyVec = { x: 0, z: 0 };
    let yaw = 0, pitch = 0.28;
    let sprintUntil = 0;
    let combatState = null;
    let subPanel = '';
    let lastWishResults = null;
    let worldStats = { hp: 100, maxHp: 100, defeated: 0, crystals: 0, coinsEarned: 0 };
    let portraitDismissed = false;

    // 3D 跳躍與攀爬物理狀態
    let playerVy = 0;
    let isGrounded = true;
    let isClimbing = false;
    let climbBox = null;
    let climbNormal = { x: 0, z: 1 }; // 從牆面指向玩家的法線
    let stamina = 100;
    const MAX_STAMINA = 100;
    const GRAVITY = -26;
    const JUMP_IMPULSE = 10.6;
    const PLAYER_RADIUS = 0.48;

    let toonFactory = null;
    let activeCamPointerId = null;

    function getUiLang() {
        const raw = String(localStorage.getItem('lzhcard_native_lang') || localStorage.getItem('lzhcard_ui_lang') || 'zh-TW').toLowerCase();
        if (raw.startsWith('en')) return 'en';
        if (raw.startsWith('ja')) return 'ja';
        return 'zh-TW';
    }

    function tr(zh, en, ja) {
        const l = getUiLang();
        if (l === 'en') return en;
        if (l === 'ja') return ja;
        return zh;
    }

    function loadSave() {
        try {
            const parsed = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
            const def = defaultSave();
            return {
                ...def,
                ...parsed,
                ownedChars: Array.isArray(parsed.ownedChars) ? parsed.ownedChars : def.ownedChars,
                ownedWeapons: Array.isArray(parsed.ownedWeapons) ? parsed.ownedWeapons : def.ownedWeapons
            };
        } catch (e) {
            return defaultSave();
        }
    }

    function persistSave() {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
    }

    function getEquippedChar() {
        return CHAR_POOL.find((c) => c.id === save.equippedCharId) || CHAR_POOL[0];
    }

    function getEquippedWeapon() {
        return WEAPON_POOL.find((w) => w.id === save.equippedWeaponId) || WEAPON_POOL[0];
    }

    function getRealAbyssBossWords() {
        try {
            const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
            return list.filter((w) => w && w.word && w.meaning && (Number(w.lapses) || 0) >= 3);
        } catch (e) {
            return [];
        }
    }

    function lockLandscapeIfSupported() {
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.ScreenOrientation && typeof global.Capacitor.Plugins.ScreenOrientation.lock === 'function') {
                global.Capacitor.Plugins.ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => {});
            }
        } catch (e) {}
        try {
            if (global.screen && global.screen.orientation && typeof global.screen.orientation.lock === 'function') {
                global.screen.orientation.lock('landscape').catch(() => {});
            }
        } catch (e) {}
    }

    function unlockOrientationIfSupported() {
        try {
            if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.ScreenOrientation && typeof global.Capacitor.Plugins.ScreenOrientation.unlock === 'function') {
                global.Capacitor.Plugins.ScreenOrientation.unlock().catch(() => {});
            }
        } catch (e) {}
        try {
            if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
                global.screen.orientation.unlock();
            }
        } catch (e) {}
    }

    function updatePortraitOverlayVisibility() {
        const ov = document.getElementById('lzhW3dPortraitOverlay');
        if (!ov) return;
        const w = global.innerWidth || 0;
        const h = global.innerHeight || 0;
        const isMobilePortrait = h > w && Math.min(w, h) < 760;
        if (isMobilePortrait && !portraitDismissed) {
            ov.classList.remove('hidden');
            ov.classList.add('flex');
        } else {
            ov.classList.add('hidden');
            ov.classList.remove('flex');
        }
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.className = 'hidden fixed inset-0 z-[84] bg-black flex items-center justify-center';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhWorld3dHost" class="w-full h-full"></div>`;
        document.body.appendChild(el);
        if (global.LZHFullScreenSheet && typeof global.LZHFullScreenSheet.enhance === 'function') {
            global.LZHFullScreenSheet.enhance(el);
        }
        return el;
    }

    function renderStarterPicker() {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        host.innerHTML = `
            <div class="w-full h-full flex items-center justify-center p-5 bg-gradient-to-b from-slate-900 via-[#0C192C] to-slate-950 text-white">
                <div class="max-w-xl w-full space-y-6 text-center">
                    <div class="space-y-2">
                        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#007AFF]/20 text-[#64D2FF] text-xs font-bold">
                            🦊 ${tr('小狐嚮導將全程漂浮在你身旁伴飛！', 'Kohaku floats alongside you as your guide!', '小狐ガイドがずっとそばを飛んで応援してくれるよ！')}
                        </div>
                        <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">${tr('選擇你的大世界主角形象', 'Choose Your 3D Adventurer', '3Dワールドの主人公を選択')}</h2>
                        <p class="text-xs text-slate-300">${tr('支援跳躍、攀爬、骨骼人形動畫與祈願抽卡，隨時可在左上角設定選單切換男女主角', 'Supports jumping, climbing, rigged humanoid models & wishes. Switch anytime in settings.', 'ジャンプ・壁登り・3Dボーンモデル・ガチャ対応。いつでも切替可能。')}</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button type="button" data-pick-starter="traveler_female" class="p-6 rounded-3xl bg-white/8 hover:bg-[#007AFF]/20 border border-white/15 hover:border-[#007AFF] transition text-center space-y-3 cursor-pointer">
                            <div class="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-sky-300 to-[#007AFF] flex items-center justify-center text-4xl shadow-lg">👧</div>
                            <div class="text-lg font-bold">${tr('旅者・月（女主角）', 'Traveler Luna (Female)', '旅人・ルナ（女性）')}</div>
                            <div class="text-xs text-slate-300">${tr('星光白金斗篷・骨骼人形旅者', 'Starlight Cloak · Rigged Adventurer', '星光マント・3D冒険者')}</div>
                        </button>
                        <button type="button" data-pick-starter="traveler_male" class="p-6 rounded-3xl bg-white/8 hover:bg-[#007AFF]/20 border border-white/15 hover:border-[#007AFF] transition text-center space-y-3 cursor-pointer">
                            <div class="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-slate-500 to-sky-500 flex items-center justify-center text-4xl shadow-lg">🧑</div>
                            <div class="text-lg font-bold">${tr('旅者・星（男主角）', 'Traveler Nova (Male)', '旅人・ノヴァ（男性）')}</div>
                            <div class="text-xs text-slate-300">${tr('蒼穹深藍披風・骨骼人形旅者', 'Azure Cloak · Rigged Adventurer', '蒼穹マント・3D冒険者')}</div>
                        </button>
                    </div>
                    <button type="button" onclick="LZHWorld3D.close()" class="text-xs text-slate-400 hover:text-white cursor-pointer">${tr('先返回專業刷卡', 'Back to Study Mode', '学習モードに戻る')}</button>
                </div>
            </div>
        `;
        host.querySelectorAll('[data-pick-starter]').forEach((b) => {
            b.onclick = () => {
                save.equippedCharId = b.getAttribute('data-pick-starter');
                save.pickedStarter = true;
                persistSave();
                bootWorldView();
            };
        });
    }

    function renderGateOrDownload() {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        host.innerHTML = `
            <div class="w-full h-full flex items-center justify-center p-6 bg-slate-950 text-white">
                <div class="max-w-md p-6 rounded-3xl bg-[#1C1C1E] border border-white/10 text-center space-y-4">
                    <div class="text-4xl">📦</div>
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

    async function bootWorldView(initialFocus = '') {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const abyssCount = getRealAbyssBossWords().length;

        host.innerHTML = `
            <div class="relative w-full h-full overflow-hidden bg-sky-300 select-none" style="touch-action:none;">
                <div id="lzhW3dCanvasMount" class="w-full h-full"></div>

                <!-- 左上角：派蒙風設定按鈕 + 主角血量條 -->
                <div class="absolute top-3 left-3 flex items-center gap-2.5 z-10" style="padding-top:env(safe-area-inset-top,0px); padding-left:env(safe-area-inset-left,0px);">
                    <button type="button" id="lzhW3dPaimonMenuBtn" title="${tr('系統設定與主角選單', 'System Settings & Menu', 'システム設定メニュー')}"
                        class="w-12 h-12 rounded-full bg-white/90 dark:bg-[#1C1C1E]/90 backdrop-blur-md border-2 border-[#007AFF] shadow-lg overflow-hidden flex items-center justify-center cursor-pointer active:scale-95">
                        <img src="images/companions/kohaku_happy.png" onerror="this.src='images/logo-fox.svg'" class="w-full h-full object-cover">
                    </button>
                    <div class="px-3.5 py-2 rounded-2xl bg-black/50 backdrop-blur-md text-white border border-white/15 space-y-1 min-w-[155px]">
                        <div class="flex items-center justify-between gap-2 text-xs font-bold">
                            <span id="lzhW3dCharLabel" class="truncate">${ch.name}</span>
                            <span id="lzhW3dHpLabel" class="font-mono text-emerald-400">HP ${worldStats.hp}</span>
                        </div>
                        <div class="h-1.5 rounded-full bg-white/20 overflow-hidden">
                            <div id="lzhW3dHpBar" class="h-full bg-emerald-400 transition-all" style="width:100%"></div>
                        </div>
                        <div id="lzhW3dWeaponLabel" class="text-[10px] text-sky-200 truncate">⚔️ ${wp.name} · 🪙 +${worldStats.coinsEarned}</div>
                    </div>
                </div>

                <!-- 右上角：祈願抽卡 + 角色武器庫 -->
                <div class="absolute top-3 right-3 flex items-center gap-2 z-10" style="padding-top:env(safe-area-inset-top,0px); padding-right:env(safe-area-inset-right,0px);">
                    <button type="button" id="lzhW3dWishBtn" class="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-extrabold shadow-lg border border-amber-200/50 flex items-center gap-1.5 cursor-pointer">
                        <span>✨</span><span>${tr('祈願抽卡', 'Wish', '祈願')}</span>
                    </button>
                    <button type="button" id="lzhW3dArmoryBtn" class="px-3 py-2.5 rounded-2xl bg-black/55 backdrop-blur-md text-white text-xs font-bold border border-white/20 flex items-center gap-1.5 cursor-pointer">
                        <span>🎒</span><span class="hidden sm:inline">${tr('角色武器', 'Armory', '装備')}</span>
                    </button>
                </div>

                <!-- 小狐伴飛搞笑吐槽浮動氣泡 -->
                <div id="lzhW3dKohakuTalk" class="absolute top-20 left-3 max-w-[270px] px-3.5 py-2 rounded-2xl bg-white/88 dark:bg-[#1C1C1E]/88 backdrop-blur-md text-[11px] font-semibold text-slate-800 dark:text-slate-100 border border-black/10 dark:border-white/15 shadow-md pointer-events-none transition-opacity duration-300 z-10">
                    ${KOHAKU_BANTER[0]}
                </div>

                <!-- 原神風圓形體力環（攀爬／衝刺時顯示，滿體力自動淡出） -->
                <div id="lzhW3dStaminaWrap" class="hidden absolute top-1/2 left-[58%] -translate-y-1/2 z-10 pointer-events-none flex items-center gap-1.5 bg-black/40 backdrop-blur-md px-2 py-1.5 rounded-full border border-white/20">
                    <svg class="w-9 h-9 -rotate-90" viewBox="0 0 36 36">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="4" />
                        <circle id="lzhW3dStaminaArc" cx="18" cy="18" r="14" fill="none" stroke="#34C759" stroke-width="4" stroke-linecap="round" stroke-dasharray="87.96" stroke-dashoffset="0" />
                    </svg>
                    <span id="lzhW3dClimbBadge" class="hidden text-[10px] font-extrabold text-white pr-1">🧗 ${tr('攀爬中', 'Climbing', '登攀中')}</span>
                </div>

                <!-- 靠近怪物／水晶互動提示 -->
                <div id="lzhW3dPrompt" class="hidden absolute bottom-28 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[#007AFF] text-white text-xs font-bold shadow-xl cursor-pointer z-10">
                    ${tr('靠近目標—點擊互動！', 'Tap to interact!', 'タップでアクション！')}
                </div>

                <!-- 左半螢幕：動態懸浮虛擬搖桿觸控區（任意處按下指尖生成！） -->
                <div id="lzhW3dJoyZone" class="absolute left-0 top-20 bottom-0 w-[48%] z-[8]" style="touch-action:none;">
                    <div id="lzhW3dJoyBase" class="absolute w-32 h-32 rounded-full bg-black/28 backdrop-blur-sm border-2 border-white/35 flex items-center justify-center pointer-events-none transition-opacity duration-150" style="left:28px; bottom:24px; opacity:0.48;">
                        <div id="lzhW3dJoyKnob" class="w-14 h-14 rounded-full bg-white/88 shadow-lg border-2 border-[#007AFF] pointer-events-none"></div>
                    </div>
                </div>

                <!-- 右下角：原神風扇形操作群（跳躍 + 衝刺 + 普攻互動 + 深淵魔王） -->
                <div class="absolute bottom-5 right-5 flex items-end gap-2.5 z-10" style="padding-bottom:env(safe-area-inset-bottom,0px); padding-right:env(safe-area-inset-right,0px);">
                    <div class="flex flex-col items-end gap-2">
                        <button type="button" id="lzhW3dAbyssBtn" class="px-3 py-1.5 rounded-2xl bg-rose-600/90 backdrop-blur-md text-white text-[11px] font-extrabold shadow-lg border border-rose-300/40 flex items-center gap-1.5 cursor-pointer">
                            <span>🐉</span><span>${tr('深淵魔王', 'Abyss Boss', '深淵ボス')} (${abyssCount})</span>
                        </button>
                        <div class="flex items-center gap-2.5">
                            <button type="button" id="lzhW3dSprintBtn" class="w-14 h-14 rounded-full bg-black/50 backdrop-blur-md text-white border-2 border-sky-300/60 shadow-lg flex flex-col items-center justify-center text-[10px] font-bold cursor-pointer active:scale-95">
                                <span class="text-base leading-none">💨</span><span>${tr('衝刺', 'Dash', 'ダッシュ')}</span>
                            </button>
                            <button type="button" id="lzhW3dJumpBtn" class="w-14 h-14 rounded-full bg-emerald-600/85 backdrop-blur-md text-white border-2 border-emerald-200/70 shadow-lg flex flex-col items-center justify-center text-[10px] font-bold cursor-pointer active:scale-95">
                                <span class="text-base leading-none">⬆️</span><span>${tr('跳躍', 'Jump', 'ジャンプ')}</span>
                            </button>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dAttackBtn" class="w-20 h-20 rounded-full bg-[#007AFF]/90 backdrop-blur-md text-white border-4 border-white/60 shadow-2xl flex flex-col items-center justify-center font-extrabold text-xs cursor-pointer active:scale-95">
                        <span class="text-2xl leading-none">⚔️</span><span class="mt-0.5">${tr('戰鬥/互動', 'Action', '攻撃')}</span>
                    </button>
                </div>

                <!-- 直向旋轉建議覆蓋層（橫放後自動消失，也可手動略過） -->
                <div id="lzhW3dPortraitOverlay" class="hidden absolute inset-0 z-25 bg-slate-950/85 backdrop-blur-md items-center justify-center p-6 text-white text-center">
                    <div class="max-w-xs space-y-4">
                        <div class="text-5xl animate-bounce">📱🔄</div>
                        <div class="text-lg font-extrabold">${tr('建議將裝置橫放遊玩', 'Rotate to Landscape', '横画面でのプレイがおすすめです')}</div>
                        <p class="text-xs text-slate-300 leading-relaxed">${tr('橫向視野更開闊，動態搖桿與跳躍／攀爬按鈕雙手操作最流暢！', 'Wider 3D view with comfortable two-thumb controls.', '広い視野でジョイスティックやジャンプ操作が快適になります。')}</p>
                        <button type="button" id="lzhW3dContinuePortraitBtn" class="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer">${tr('仍以直向繼續', 'Continue in Portrait', 'このまま縦画面で続ける')}</button>
                    </div>
                </div>

                <!-- 子面板 -->
                <div id="lzhW3dSubOverlay" class="hidden absolute inset-0 z-30 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"></div>
                <!-- 戰鬥答題覆蓋層 -->
                <div id="lzhW3dCombatOverlay" class="hidden absolute inset-0 z-20 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"></div>
            </div>
        `;

        bindDynamicJoystick();
        document.getElementById('lzhW3dPaimonMenuBtn').onclick = () => openSubPanel('settings');
        document.getElementById('lzhW3dWishBtn').onclick = () => openSubPanel('wish');
        document.getElementById('lzhW3dArmoryBtn').onclick = () => openSubPanel('armory');
        document.getElementById('lzhW3dAttackBtn').onclick = tryInteractNearest;
        document.getElementById('lzhW3dPrompt').onclick = tryInteractNearest;
        document.getElementById('lzhW3dJumpBtn').onclick = triggerPlayerJump;
        document.getElementById('lzhW3dSprintBtn').onclick = () => {
            if (isClimbing) {
                isClimbing = false;
                climbBox = null;
                showKohakuLine('小狐：「鬆手跳下來囉！小心落地～」');
                return;
            }
            if (stamina < 12) return;
            sprintUntil = Date.now() + 2600;
            showKohakuLine('小狐：「衝刺加速！小心別撞到史萊姆臉上喔～」');
        };
        document.getElementById('lzhW3dAbyssBtn').onclick = teleportAndChallengeAbyssBoss;
        const contPortraitBtn = document.getElementById('lzhW3dContinuePortraitBtn');
        if (contPortraitBtn) {
            contPortraitBtn.onclick = () => {
                portraitDismissed = true;
                updatePortraitOverlayVisibility();
            };
        }

        updatePortraitOverlayVisibility();
        await initThreeScene();
        if (initialFocus === 'abyss') {
            setTimeout(teleportAndChallengeAbyssBoss, 350);
        }
    }

    function showKohakuLine(text) {
        const el = document.getElementById('lzhW3dKohakuTalk');
        if (!el) return;
        el.textContent = text;
        el.style.opacity = '1';
    }

    function triggerPlayerJump() {
        if (!playerGroup || combatState || subPanel) return;
        if (isClimbing && climbBox) {
            if (stamina >= 18) {
                stamina = Math.max(0, stamina - 18);
                playerGroup.position.y = Math.min(climbBox.maxY, playerGroup.position.y + 1.35);
                if (playerGroup.position.y >= climbBox.maxY - 0.35) {
                    completeClimbMantle();
                }
            }
            return;
        }
        if (isGrounded) {
            playerVy = JUMP_IMPULSE;
            isGrounded = false;
        }
    }

    function completeClimbMantle() {
        if (!playerGroup || !climbBox) return;
        playerGroup.position.y = climbBox.maxY;
        // 往平台內側推入半步，穩穩站上頂端
        playerGroup.position.x -= climbNormal.x * 0.72;
        playerGroup.position.z -= climbNormal.z * 0.72;
        isClimbing = false;
        climbBox = null;
        playerVy = 0;
        isGrounded = true;
        showKohakuLine('小狐：「漂亮翻越登頂！站高高看風景真爽～」');
    }

    /**
     * 左半螢幕動態懸浮虛擬搖桿（指尖落點即圓心，放開平滑回歸角落）
     */
    function bindDynamicJoystick() {
        const zone = document.getElementById('lzhW3dJoyZone');
        const base = document.getElementById('lzhW3dJoyBase');
        const knob = document.getElementById('lzhW3dJoyKnob');
        if (!zone || !base || !knob) return;

        let activeId = null;
        let originX = 0;
        let originY = 0;
        const maxR = 46;

        const resetVisualToCorner = () => {
            base.style.left = '28px';
            base.style.top = 'auto';
            base.style.bottom = '24px';
            base.style.opacity = '0.48';
            knob.style.transform = 'translate(0px, 0px)';
        };

        const updateFromPointer = (clientX, clientY) => {
            let dx = clientX - originX;
            let dy = clientY - originY;
            const dist = Math.hypot(dx, dy);
            if (dist > maxR) {
                dx = (dx / dist) * maxR;
                dy = (dy / dist) * maxR;
            }
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
            joyVec.x = dx / maxR;
            joyVec.z = dy / maxR;
        };

        zone.addEventListener('pointerdown', (e) => {
            if (activeId !== null || combatState || subPanel) return;
            e.stopPropagation();
            activeId = e.pointerId;
            try { zone.setPointerCapture(e.pointerId); } catch (err) {}

            const zRect = zone.getBoundingClientRect();
            const halfW = 64;
            const localX = Math.min(Math.max(halfW, e.clientX - zRect.left), Math.max(halfW, zRect.width - halfW));
            const localY = Math.min(Math.max(halfW, e.clientY - zRect.top), Math.max(halfW, zRect.height - halfW));
            originX = zRect.left + localX;
            originY = zRect.top + localY;

            base.style.left = `${Math.round(localX - halfW)}px`;
            base.style.top = `${Math.round(localY - halfW)}px`;
            base.style.bottom = 'auto';
            base.style.opacity = '0.96';
            updateFromPointer(e.clientX, e.clientY);
        });

        zone.addEventListener('pointermove', (e) => {
            if (e.pointerId !== activeId) return;
            e.stopPropagation();
            updateFromPointer(e.clientX, e.clientY);
        });

        const endStick = (e) => {
            if (e.pointerId !== activeId) return;
            activeId = null;
            joyVec.x = 0;
            joyVec.z = 0;
            resetVisualToCorner();
        };
        zone.addEventListener('pointerup', endStick);
        zone.addEventListener('pointercancel', endStick);
    }

    /* =========================================================================
       ✨ 3D 角色與武器祈願抽卡系統
       ========================================================================= */
    function rollSingleWish(poolType) {
        save.pity4 += 1;
        save.pity5 += 1;
        save.totalWishes += 1;

        let rarity = 3;
        const fiveChance = save.pity5 >= 80 ? 1.0 : (save.pity5 >= 65 ? 0.18 : 0.03);
        if (Math.random() < fiveChance) {
            rarity = 5;
            save.pity5 = 0;
            save.pity4 = 0;
        } else if (save.pity4 >= 10 || Math.random() < 0.14) {
            rarity = 4;
            save.pity4 = 0;
        }

        const isLimited = poolType === 'limited';
        const charCand = CHAR_POOL.filter((c) => !c.starter && c.rarity === rarity && (isLimited || !c.limited));
        const weapCand = WEAPON_POOL.filter((w) => !w.starter && w.rarity === rarity && (isLimited || !w.limited));
        const combined = [
            ...charCand.map((c) => ({ kind: 'char', item: c })),
            ...weapCand.map((w) => ({ kind: 'weapon', item: w }))
        ];

        if (combined.length > 0) {
            const picked = combined[Math.floor(Math.random() * combined.length)];
            let isNew = false;
            if (picked.kind === 'char') {
                if (!save.ownedChars.includes(picked.item.id)) {
                    save.ownedChars.push(picked.item.id);
                    isNew = true;
                }
            } else {
                if (!save.ownedWeapons.includes(picked.item.id)) {
                    save.ownedWeapons.push(picked.item.id);
                    isNew = true;
                }
            }
            return { ...picked, rarity, isNew };
        }
        if (global.LZHGamification) global.LZHGamification.addCoins(30, '');
        return { kind: 'ore', item: { name: '星光鍛造原石（轉化 🪙+30）' }, rarity: 3, isNew: false };
    }

    function executeWish(poolType, count) {
        const currency = poolType === 'limited' ? 'crystals' : 'coins';
        const cost = count === 10 ? 1500 : 160;
        if (!global.LZHGamification || !global.LZHGamification.spendCurrency(currency, cost)) {
            const msg = currency === 'crystals'
                ? `💎 星光晶石不足（需要 ${cost} 晶石，此為儲值限定 UP 池）`
                : `🪙 金幣不足（需要 ${cost} 金幣，刷單字或討伐怪物即可免費獲得！）`;
            if (typeof global.showToast === 'function') global.showToast(msg, 'warning');
            return;
        }
        const results = [];
        for (let i = 0; i < count; i++) results.push(rollSingleWish(poolType));
        persistSave();
        lastWishResults = results;
        if (count >= 10 && global.LZHAchievements) global.LZHAchievements.unlock('wish_master');
        renderSubOverlay();
    }

    function openSubPanel(name) {
        subPanel = name;
        lastWishResults = null;
        renderSubOverlay();
    }

    function closeSubPanel() {
        subPanel = '';
        const box = document.getElementById('lzhW3dSubOverlay');
        if (box) box.classList.add('hidden');
    }

    function renderSubOverlay() {
        const box = document.getElementById('lzhW3dSubOverlay');
        if (!box) return;
        if (!subPanel) {
            box.classList.add('hidden');
            return;
        }
        box.classList.remove('hidden');
        const wallet = global.LZHGamification ? global.LZHGamification.getWallet() : { coins: 0, crystals: 0 };

        if (subPanel === 'settings') {
            const volHtml = global.LZHAchievements ? global.LZHAchievements.buildVolumeSliderMarkup() : '';
            box.innerHTML = `
                <div class="w-full max-w-md p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
                    <div class="flex items-center justify-between">
                        <div class="text-base font-extrabold flex items-center gap-2">⚙️ ${tr('大世界系統選單', 'World Settings', 'ワールド設定')}</div>
                        <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">${tr('繼續冒險', 'Resume', '冒険を再開')}</button>
                    </div>
                    <div class="space-y-2">
                        <div class="text-xs font-bold text-slate-500">${tr('快速切換主角性別（骨骼人形模型）', 'Switch Protagonist', '主人公の切替')}</div>
                        <div class="grid grid-cols-2 gap-2">
                            <button type="button" data-quick-char="traveler_female" class="py-2 rounded-xl border text-xs font-bold cursor-pointer ${save.equippedCharId === 'traveler_female' ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">👧 女主角・月</button>
                            <button type="button" data-quick-char="traveler_male" class="py-2 rounded-xl border text-xs font-bold cursor-pointer ${save.equippedCharId === 'traveler_male' ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">🧑 男主角・星</button>
                        </div>
                    </div>
                    <div class="space-y-2">
                        <div class="text-xs font-bold text-slate-500">${tr('畫面品質', 'Graphics Quality', '画質設定')}</div>
                        <div class="apple-segmented w-full grid grid-cols-3">
                            <button type="button" data-w3d-q="low" class="${save.quality === 'low' ? 'active' : ''} cursor-pointer">${tr('流暢', 'Smooth', '軽量')}</button>
                            <button type="button" data-w3d-q="mid" class="${save.quality === 'mid' ? 'active' : ''} cursor-pointer">${tr('標準', 'Balanced', '標準')}</button>
                            <button type="button" data-w3d-q="high" class="${save.quality === 'high' ? 'active' : ''} cursor-pointer">${tr('高畫質', 'High', '高画質')}</button>
                        </div>
                    </div>
                    ${volHtml}
                    <div class="text-[11px] text-slate-500 dark:text-slate-400 p-2.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                        💡 操作提示：WASD / 左半螢幕動態搖桿移動 · Space / ⬆️ 跳躍 · 貼近岩壁自動攀爬 · E / ⚔️ 互動戰鬥
                    </div>
                    <div class="grid grid-cols-2 gap-2 pt-1">
                        <button type="button" id="lzhW3dSubGoArmory" class="py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">🎒 ${tr('角色與武器', 'Armory', '装備')}</button>
                        <button type="button" onclick="LZHWorld3D.close()" class="py-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer">${tr('離開大世界', 'Exit World', 'ワールドを終了')}</button>
                    </div>
                </div>
            `;
            if (global.LZHAchievements) global.LZHAchievements.bindVolumeSliders(box);
            box.querySelectorAll('[data-quick-char]').forEach((b) => {
                b.onclick = () => { equipChar(b.getAttribute('data-quick-char')); renderSubOverlay(); };
            });
            box.querySelectorAll('[data-w3d-q]').forEach((b) => {
                b.onclick = () => {
                    save.quality = b.getAttribute('data-w3d-q');
                    persistSave();
                    applyQualityToRenderer();
                    renderSubOverlay();
                };
            });
            document.getElementById('lzhW3dSubGoArmory').onclick = () => openSubPanel('armory');
            document.getElementById('lzhW3dSubClose').onclick = closeSubPanel;
        } else if (subPanel === 'wish') {
            box.innerHTML = `
                <div class="w-full max-w-xl p-5 rounded-3xl bg-[#111827] text-white border border-amber-400/30 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <div class="text-base font-extrabold text-amber-300">✨ 星海祈願（3D 新角色＆武器池）</div>
                            <div class="text-[11px] text-slate-400">10 連保底 4★ · 80 抽必得 5★（目前大保底計數 ${save.pity5}/80）</div>
                        </div>
                        <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">返回</button>
                    </div>
                    <div class="flex items-center gap-3 text-xs font-bold">
                        <span class="px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-300">🪙 金幣：${wallet.coins.toLocaleString()}</span>
                        <span class="px-3 py-1.5 rounded-xl bg-[#007AFF]/25 text-sky-300">💎 星光晶石：${wallet.crystals.toLocaleString()}</span>
                    </div>

                    ${lastWishResults ? `
                        <div class="p-4 rounded-2xl bg-white/8 border border-amber-400/40 space-y-2">
                            <div class="text-xs font-extrabold text-amber-300">🌟 祈願開獎結果（共 ${lastWishResults.length} 抽）</div>
                            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                ${lastWishResults.map((r) => `
                                    <div class="p-2 rounded-xl text-center border ${r.rarity === 5 ? 'bg-amber-500/25 border-amber-400 text-amber-200' : r.rarity === 4 ? 'bg-purple-500/25 border-purple-400 text-purple-200' : 'bg-white/5 border-white/10 text-slate-300'}">
                                        <div class="text-[10px] font-black">${'★'.repeat(r.rarity)}</div>
                                        <div class="text-[11px] font-bold truncate mt-0.5">${r.item.name}</div>
                                        ${r.isNew ? '<div class="text-[9px] text-emerald-300 font-bold">NEW!</div>' : ''}
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div class="p-4 rounded-2xl bg-white/5 border border-white/15 space-y-3">
                            <div class="text-sm font-extrabold text-amber-300">常駐冒險祈願（金幣免費抽）</div>
                            <p class="text-[11px] text-slate-300">可抽出 5★ 星海聖女・星穹法杖，以及 4★ 疾風遊俠、熾焰魔導、蒼翠長槍、寒霜太刀！</p>
                            <div class="flex gap-2">
                                <button type="button" data-wish="standard:1" class="flex-1 py-2 rounded-xl bg-amber-500/25 hover:bg-amber-500/40 text-amber-200 text-xs font-bold cursor-pointer">單抽 🪙160</button>
                                <button type="button" data-wish="standard:10" class="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer">十連 🪙1500</button>
                            </div>
                        </div>
                        <div class="p-4 rounded-2xl bg-[#007AFF]/15 border border-[#007AFF]/45 space-y-3">
                            <div class="text-sm font-extrabold text-sky-300">限定 UP 祈願（儲值星光晶石）</div>
                            <p class="text-[11px] text-slate-200">機率大幅提升：5★ 冰霜劍姬・艾莉雅、雷鳴浪人・蓮、天空之刃、赤炎狼末大劍！</p>
                            <div class="flex gap-2">
                                <button type="button" data-wish="limited:1" class="flex-1 py-2 rounded-xl bg-[#007AFF]/40 hover:bg-[#007AFF]/60 text-white text-xs font-bold cursor-pointer">單抽 💎160</button>
                                <button type="button" data-wish="limited:10" class="flex-1 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-extrabold cursor-pointer">十連 💎1500</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            box.querySelectorAll('[data-wish]').forEach((b) => {
                b.onclick = () => {
                    const [pool, cnt] = b.getAttribute('data-wish').split(':');
                    executeWish(pool, Number(cnt));
                };
            });
            document.getElementById('lzhW3dSubClose').onclick = closeSubPanel;
        } else if (subPanel === 'armory') {
            box.innerHTML = `
                <div class="w-full max-w-xl p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
                    <div class="flex items-center justify-between">
                        <div class="text-base font-extrabold">🎒 可操控 3D 角色與武器庫</div>
                        <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">返回</button>
                    </div>
                    <div class="space-y-2">
                        <div class="text-xs font-bold text-slate-500">已擁有 3D 角色（點選立即上場操作）</div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            ${CHAR_POOL.map((c) => {
                                const owned = save.ownedChars.includes(c.id);
                                const eq = save.equippedCharId === c.id;
                                return `
                                    <button type="button" data-eq-char="${c.id}" ${owned ? '' : 'disabled'} class="p-3 rounded-2xl border text-left transition cursor-pointer ${eq ? 'border-[#007AFF] bg-[#007AFF]/10' : owned ? 'border-slate-200 dark:border-slate-700' : 'border-slate-200/50 dark:border-slate-800 opacity-45 cursor-not-allowed'}">
                                        <div class="flex items-center justify-between text-xs font-bold">
                                            <span>${c.name}</span>
                                            <span class="text-amber-500">${'★'.repeat(c.rarity)}</span>
                                        </div>
                                        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${c.element}屬性 · 攻擊 ×${c.atkBonus} · ${eq ? '上場中' : owned ? '點擊切換' : '祈願解鎖'}</div>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                    <div class="space-y-2">
                        <div class="text-xs font-bold text-slate-500">已擁有 3D 武器（裝備後直接呈現在主角手中）</div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            ${WEAPON_POOL.map((w) => {
                                const owned = save.ownedWeapons.includes(w.id);
                                const eq = save.equippedWeaponId === w.id;
                                return `
                                    <button type="button" data-eq-wp="${w.id}" ${owned ? '' : 'disabled'} class="p-3 rounded-2xl border text-left transition cursor-pointer ${eq ? 'border-[#007AFF] bg-[#007AFF]/10' : owned ? 'border-slate-200 dark:border-slate-700' : 'border-slate-200/50 dark:border-slate-800 opacity-45 cursor-not-allowed'}">
                                        <div class="flex items-center justify-between text-xs font-bold">
                                            <span>⚔️ ${w.name}</span>
                                            <span class="text-amber-500">${'★'.repeat(w.rarity)}</span>
                                        </div>
                                        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">傷害 +${w.atkAdd} · ${eq ? '裝備中' : owned ? '點擊裝備' : '祈願解鎖'}</div>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                </div>
            `;
            box.querySelectorAll('[data-eq-char]').forEach((b) => {
                b.onclick = () => { equipChar(b.getAttribute('data-eq-char')); renderSubOverlay(); };
            });
            box.querySelectorAll('[data-eq-wp]').forEach((b) => {
                b.onclick = () => { equipWeapon(b.getAttribute('data-eq-wp')); renderSubOverlay(); };
            });
            document.getElementById('lzhW3dSubClose').onclick = closeSubPanel;
        }
    }

    function equipChar(charId) {
        if (!save.ownedChars.includes(charId)) return;
        save.equippedCharId = charId;
        persistSave();
        rebuildPlayer3DMesh();
        updateWorldHud();
    }

    function equipWeapon(wpId) {
        if (!save.ownedWeapons.includes(wpId)) return;
        save.equippedWeaponId = wpId;
        persistSave();
        rebuildPlayer3DMesh();
        updateWorldHud();
    }

    function applyQualityToRenderer() {
        if (!renderer) return;
        const maxDpr = save.quality === 'low' ? 1.0 : save.quality === 'mid' ? 1.25 : 1.6;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    }

    /* =========================================================================
       Three.js 3D 武器、四肢可動人形退回模型、以及開源骨骼 GLB 人形載入器
       ========================================================================= */
    function buildWeaponMesh(THREE, toon, wp) {
        const wpGroup = new THREE.Group();
        const wpMat = toon(wp.colorHex);
        if (wp.shape === 'claymore') {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 0.07), wpMat);
            blade.position.y = 0.82;
            wpGroup.add(blade);
        } else if (wp.shape === 'staff') {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.85, 8), wpMat);
            rod.position.y = 0.85;
            const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), toon(0xFDE047));
            orb.position.y = 1.85;
            wpGroup.add(rod, orb);
        } else if (wp.shape === 'spear') {
            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.05, 8), wpMat);
            shaft.position.y = 0.95;
            const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.38, 6), toon(0xFFFFFF));
            tip.position.y = 2.1;
            wpGroup.add(shaft, tip);
        } else {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.35, 0.045), wpMat);
            blade.position.y = 0.68;
            const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.10), toon(0xF59E0B));
            guard.position.y = 0.04;
            wpGroup.add(blade, guard);
        }
        return wpGroup;
    }

    /**
     * 四肢可動人形退回模型（載入 GLB 期間或離線環境顯示，具備手腳擺動與武器）
     */
    function buildArticulatedHumanoidFallback(THREE, toon, ch, wp) {
        const g = new THREE.Group();
        const skinMat = toon(0xFFE7D1);
        const bodyMat = toon(ch.bodyHex);
        const accentMat = toon(ch.accentHex);
        const hairMat = toon(ch.hairHex);

        // 軀幹與裙擺/披風
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.68, 10), bodyMat);
        torso.position.y = 1.18;
        const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.40, 0.56, 10, 1, true), accentMat);
        skirt.position.set(0, 0.82, -0.02);
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 14), accentMat);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 1.48;

        // 頭與動漫瀏海髮型
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.30, 16, 14), skinMat);
        head.position.y = 1.78;
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.66), hairMat);
        hair.position.y = 1.82;
        const eyeGeo = new THREE.SphereGeometry(0.036, 8, 8);
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1E293B });
        const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.10, 1.77, 0.27);
        const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.10, 1.77, 0.27);

        // 四肢樞紐（走路／跑步／攀爬自然擺動）
        const legGeo = new THREE.CapsuleGeometry(0.10, 0.56, 6, 8);
        const armGeo = new THREE.CapsuleGeometry(0.08, 0.46, 6, 8);

        const leftLegPivot = new THREE.Group(); leftLegPivot.position.set(-0.14, 0.82, 0);
        const leftLegMesh = new THREE.Mesh(legGeo, bodyMat); leftLegMesh.position.y = -0.38;
        leftLegPivot.add(leftLegMesh);

        const rightLegPivot = new THREE.Group(); rightLegPivot.position.set(0.14, 0.82, 0);
        const rightLegMesh = new THREE.Mesh(legGeo, bodyMat); rightLegMesh.position.y = -0.38;
        rightLegPivot.add(rightLegMesh);

        const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.34, 1.42, 0);
        const leftArmMesh = new THREE.Mesh(armGeo, skinMat); leftArmMesh.position.y = -0.28;
        leftArmPivot.add(leftArmMesh);

        const rightArmPivot = new THREE.Group(); rightArmPivot.position.set(0.34, 1.42, 0);
        const rightArmMesh = new THREE.Mesh(armGeo, skinMat); rightArmMesh.position.y = -0.28;
        const wpGroup = buildWeaponMesh(THREE, toon, wp);
        wpGroup.position.set(0.04, -0.52, 0.14);
        wpGroup.rotation.x = 0.85;
        rightArmPivot.add(rightArmMesh, wpGroup);

        g.add(torso, skirt, scarf, head, hair, eyeL, eyeR, leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot);

        if (ch.rarity >= 5) {
            const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 24), toon(ch.haloHex));
            halo.position.set(0, 1.45, -0.38);
            g.add(halo);
        }

        return {
            group: g,
            limbs: { leftLeg: leftLegPivot, rightLeg: rightLegPivot, leftArm: leftArmPivot, rightArm: rightArmPivot }
        };
    }

    async function loadGltfLoaderClass() {
        if (GLTF_LOADER_CLASS) return GLTF_LOADER_CLASS;
        try {
            const mod = await import(GLTF_LOADER_SPEC);
            GLTF_LOADER_CLASS = mod.GLTFLoader || null;
            return GLTF_LOADER_CLASS;
        } catch (e1) {
            try {
                const mod2 = await import(GLTF_LOADER_CDN);
                GLTF_LOADER_CLASS = mod2.GLTFLoader || null;
                return GLTF_LOADER_CLASS;
            } catch (e2) {
                return null;
            }
        }
    }

    function playSkeletalAction(kind) {
        if (!playerMixer) return;
        const nextAction = playerActions[kind] || playerActions.walk || playerActions.idle;
        if (!nextAction || playerActions.active === nextAction) return;
        if (playerActions.active) {
            playerActions.active.fadeOut(0.18);
        }
        nextAction.reset().fadeIn(0.18).play();
        playerActions.active = nextAction;
    }

    async function upgradePlayerToRiggedHumanoid(THREE, toon, ch, wp, targetGroup) {
        if (navigator.onLine === false) return;
        const LoaderCls = await loadGltfLoaderClass();
        if (!LoaderCls) return;

        const genderKey = ch.gender === 'male' ? 'male' : 'female';
        const url = HUMANOID_GLB_URLS[genderKey];

        const applyGltfToGroup = (gltf) => {
            if (!targetGroup || targetGroup !== playerGroup || !scene) return;
            const modelRoot = gltf.scene;
            // 自動測量包圍盒並統一縮放為 1.88m 身高、腳底對齊 y = 0
            modelRoot.scale.set(1, 1, 1);
            modelRoot.position.set(0, 0, 0);
            modelRoot.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(modelRoot);
            const sizeY = Math.max(0.1, box.max.y - box.min.y);
            const scaleFactor = 1.88 / sizeY;
            modelRoot.scale.setScalar(scaleFactor);
            modelRoot.updateMatrixWorld(true);
            const scaledBox = new THREE.Box3().setFromObject(modelRoot);
            modelRoot.position.y = -scaledBox.min.y;

            // 清空退回模型並掛入骨骼人形模型 + 武器 + 五星光環
            while (targetGroup.children.length > 0) {
                targetGroup.remove(targetGroup.children[0]);
            }
            playerFallbackLimbs = null;
            targetGroup.add(modelRoot);

            // 掛載 3D 武器於右手骨架或手側錨點
            let rightHandBone = null;
            modelRoot.traverse((obj) => {
                if (obj.isMesh && obj.material) {
                    obj.castShadow = false;
                    obj.receiveShadow = false;
                }
                if (!rightHandBone && obj.isBone && /righthand|hand_r|r_hand/i.test(obj.name || '')) {
                    rightHandBone = obj;
                }
            });

            const wpMesh = buildWeaponMesh(THREE, toon, wp);
            if (rightHandBone) {
                wpMesh.scale.setScalar(1 / scaleFactor * 0.72);
                wpMesh.rotation.set(Math.PI / 2, 0, 0);
                rightHandBone.add(wpMesh);
            } else {
                wpMesh.position.set(0.46, 0.95, 0.22);
                wpMesh.rotation.x = 0.6;
                targetGroup.add(wpMesh);
            }

            if (ch.rarity >= 5) {
                const halo = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.042, 8, 24), toon(ch.haloHex));
                halo.position.set(0, 1.48, -0.40);
                targetGroup.add(halo);
            }

            // 建立骨骼動畫播放器（Idle / Walk / Run）
            if (Array.isArray(gltf.animations) && gltf.animations.length > 0) {
                playerMixer = new THREE.AnimationMixer(modelRoot);
                const clips = gltf.animations;
                const findClip = (re) => clips.find((c) => re.test(c.name || ''));
                const idleClip = findClip(/idle|stand/i) || clips[0];
                const walkClip = findClip(/walk/i) || clips[Math.min(1, clips.length - 1)] || idleClip;
                const runClip = findClip(/run|sprint|samba|jog/i) || walkClip;
                playerActions = {
                    idle: playerMixer.clipAction(idleClip),
                    walk: playerMixer.clipAction(walkClip),
                    run: playerMixer.clipAction(runClip),
                    active: null
                };
                playSkeletalAction('idle');
            }
        };

        try {
            const loader = new LoaderCls();
            loader.load(
                url,
                (gltf) => {
                    glbModelCache.set(genderKey, true);
                    applyGltfToGroup(gltf);
                },
                undefined,
                () => {
                    // 網路受限時靜默維持四肢可動人形模型
                }
            );
        } catch (e) {}
    }

    function buildFloatingKohakuGuide(THREE, toon) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.32, 6, 10), toon(0x60A5FA));
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), toon(0xFFE7D1));
        head.position.y = 0.46;
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), toon(0xF59E0B));
        hair.position.y = 0.49;
        const earGeo = new THREE.ConeGeometry(0.1, 0.26, 6);
        const earMat = toon(0xFB923C);
        const earL = new THREE.Mesh(earGeo, earMat); earL.position.set(-0.16, 0.78, 0); earL.rotation.z = 0.25;
        const earR = new THREE.Mesh(earGeo, earMat); earR.position.set(0.16, 0.78, 0); earR.rotation.z = -0.25;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 6, 18), toon(0xFDE047));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.88;
        g.add(body, head, hair, earL, earR, ring);
        return g;
    }

    function spawnPlayerRig(THREE, toon, pos, rotY) {
        if (playerGroup && scene) {
            scene.remove(playerGroup);
        }
        playerMixer = null;
        playerActions = { idle: null, walk: null, run: null, active: null };

        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const fb = buildArticulatedHumanoidFallback(THREE, toon, ch, wp);
        playerGroup = fb.group;
        playerFallbackLimbs = fb.limbs;
        playerGroup.position.copy(pos);
        playerGroup.rotation.y = rotY;
        scene.add(playerGroup);

        // 非同步無縫升級成 Three.js MIT 開源骨骼人形 GLB 模型
        upgradePlayerToRiggedHumanoid(THREE, toon, ch, wp, playerGroup);
    }

    function rebuildPlayer3DMesh() {
        if (!THREE_MOD || !scene || !toonFactory || !playerGroup) return;
        const pos = playerGroup.position.clone();
        const rotY = playerGroup.rotation.y;
        spawnPlayerRig(THREE_MOD, toonFactory, pos, rotY);
    }

    function updateStaminaHud() {
        const wrap = document.getElementById('lzhW3dStaminaWrap');
        const arc = document.getElementById('lzhW3dStaminaArc');
        const badge = document.getElementById('lzhW3dClimbBadge');
        if (!wrap || !arc) return;
        const show = isClimbing || stamina < MAX_STAMINA - 0.5;
        wrap.classList.toggle('hidden', !show);
        if (badge) badge.classList.toggle('hidden', !isClimbing);
        if (!show) return;
        const pct = Math.max(0, Math.min(1, stamina / MAX_STAMINA));
        const circ = 87.96;
        arc.setAttribute('stroke-dashoffset', String((circ * (1 - pct)).toFixed(2)));
        arc.setAttribute('stroke', pct < 0.25 ? '#FF3B30' : pct < 0.55 ? '#FF9500' : '#34C759');
    }

    function getSurfaceHeightAt(x, z, curY) {
        let h = 0;
        for (const box of climbables) {
            if (x >= box.minX - 0.25 && x <= box.maxX + 0.25 && z >= box.minZ - 0.25 && z <= box.maxZ + 0.25) {
                if (curY >= box.maxY - 0.55) {
                    h = Math.max(h, box.maxY);
                }
            }
        }
        return h;
    }

    async function initThreeScene() {
        const mount = document.getElementById('lzhW3dCanvasMount');
        if (!mount) return;
        disposeThree();
        try {
            THREE_MOD = THREE_MOD || await import('three').catch(() => import(THREE_CDN));
        } catch (err) {
            mount.innerHTML = `<div class="p-8 text-center text-sm text-white">首次載入 3D 引擎需網路連線，載入一次後會快取於本機。</div>`;
            return;
        }

        const THREE = THREE_MOD;
        const rect0 = mount.getBoundingClientRect();
        const w = Math.max(320, Math.round(rect0.width || window.innerWidth));
        const h = Math.max(240, Math.round(rect0.height || window.innerHeight));

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x88D0FF);
        scene.fog = new THREE.Fog(0xC2EAFF, 36, 105);
        camera = new THREE.PerspectiveCamera(56, w / h, 0.1, 180);

        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        applyQualityToRenderer();
        renderer.setSize(w, h, true);
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        mount.innerHTML = '';
        mount.appendChild(renderer.domElement);

        scene.add(new THREE.HemisphereLight(0xFFFDF5, 0x5FB86B, 1.25));
        const sun = new THREE.DirectionalLight(0xFFF3D4, 1.35);
        sun.position.set(24, 38, 18);
        scene.add(sun);

        const gradData = new Uint8Array([95, 95, 95, 255, 180, 180, 180, 255, 255, 255, 255, 255]);
        const gradTex = new THREE.DataTexture(gradData, 3, 1, THREE.RGBAFormat);
        gradTex.minFilter = THREE.NearestFilter;
        gradTex.magFilter = THREE.NearestFilter;
        gradTex.needsUpdate = true;
        toonFactory = (hex) => new THREE.MeshToonMaterial({ color: hex, gradientMap: gradTex });
        const toon = toonFactory;

        const ground = new THREE.Mesh(new THREE.CylinderGeometry(52, 56, 2, 48), toon(0x6FD277));
        ground.position.y = -1;
        scene.add(ground);

        const plaza = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.5, 0.16, 24), toon(0xEFECE1));
        plaza.position.y = 0.06;
        scene.add(plaza);

        // 卡通林木
        const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.3, 8);
        const crownGeo = new THREE.ConeGeometry(1.75, 3.6, 8);
        const trunkMat = toon(0x8B5A3C);
        const leafMat = toon(0x36B36B);
        for (let i = 0; i < 26; i++) {
            const ang = (i / 26) * Math.PI * 2;
            const r = 22 + (i % 4) * 5.6;
            const g = new THREE.Group();
            const trMesh = new THREE.Mesh(trunkGeo, trunkMat); trMesh.position.y = 1.15;
            const lfMesh = new THREE.Mesh(crownGeo, leafMat); lfMesh.position.y = 3.3;
            g.add(trMesh, lfMesh);
            g.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
            scene.add(g);
        }

        // 可攀爬的遺跡高台與岩壁（頂端配置草地層與稀有知識水晶！）
        climbables = [];
        const addClimbableCliff = (cx, cz, width, depth, height, rockHex, capHex) => {
            const rock = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), toon(rockHex));
            rock.position.set(cx, height / 2, cz);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, 0.28, depth + 0.18), toon(capHex));
            cap.position.set(cx, height + 0.06, cz);
            scene.add(rock, cap);
            climbables.push({
                cx, cz, width, depth, maxY: height + 0.2,
                minX: cx - width / 2, maxX: cx + width / 2,
                minZ: cz - depth / 2, maxZ: cz + depth / 2
            });
        };
        addClimbableCliff(-14, -12, 6.2, 5.2, 4.6, 0x94A3B8, 0x5AC868);
        addClimbableCliff(14, -10, 5.4, 5.4, 5.8, 0x8D7B68, 0x6FD277);
        addClimbableCliff(-15, 13, 4.8, 4.8, 3.8, 0x78716C, 0x34C759);
        addClimbableCliff(15, 13, 5.6, 4.4, 4.4, 0x94A3B8, 0x5AC868);

        // 主角 + 漂浮伴飛小狐
        playerVy = 0;
        isGrounded = true;
        isClimbing = false;
        climbBox = null;
        stamina = MAX_STAMINA;
        spawnPlayerRig(THREE, toon, new THREE.Vector3(0, 0, 5), 0);

        kohakuFloatGroup = buildFloatingKohakuGuide(THREE, toon);
        kohakuFloatGroup.position.set(1.2, 2.4, 4.4);
        scene.add(kohakuFloatGroup);

        // 生成單字史萊姆、深淵魔王、地面與高台知識水晶
        entities = [];
        const spawnSlime = (x, z, name, color) => {
            const mesh = new THREE.Group();
            const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 14), toon(color));
            body.scale.set(1.1, 0.78, 1.1); body.position.y = 0.72;
            const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0x111111 }));
            eyeL.position.set(-0.28, 0.85, 0.82);
            const eyeR = eyeL.clone(); eyeR.position.x = 0.28;
            mesh.add(body, eyeL, eyeR);
            mesh.position.set(x, 0, z);
            scene.add(mesh);
            entities.push({ type: 'slime', name, mesh, hp: 70, maxHp: 70, alive: true, phase: Math.random() * 6 });
        };
        spawnSlime(-9, -4, '草元素單字史萊姆', 0x34C759);
        spawnSlime(9, -3, '水元素單字史萊姆', 0x007AFF);
        spawnSlime(-9, 9, '雷元素單字史萊姆', 0xAF52DE);
        spawnSlime(10, 9, '火元素單字史萊姆', 0xFF9500);

        const bossGroup = new THREE.Group();
        const bBody = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), toon(0xE11D48));
        bBody.position.y = 2.7;
        const bCrown = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.17, 8, 22), toon(0xFACC15));
        bCrown.rotation.x = Math.PI / 2; bCrown.position.y = 4.6;
        bossGroup.add(bBody, bCrown);
        bossGroup.position.set(0, 0, -24);
        scene.add(bossGroup);
        entities.push({ type: 'boss', name: '深淵魔王・遺忘巨龍（討伐頑固錯字）', mesh: bossGroup, hp: 150, maxHp: 150, alive: true, phase: 0 });

        // 地面＋岩壁頂端寶藏水晶（鼓勵攀爬探索！）
        [
            [-6, 1.4, 13, '知識水晶 #1（草原）'],
            [7, 1.4, 14, '知識水晶 #2（草原）'],
            [-14, 6.0, -12, '高台秘寶水晶（攀爬獎勵）'],
            [14, 7.2, -10, '遺跡之巔水晶（攀爬獎勵）']
        ].forEach(([x, baseY, z, cname], idx) => {
            const cMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), toon(idx >= 2 ? 0xFACC15 : 0x38BDF8));
            cMesh.position.set(x, baseY, z);
            scene.add(cMesh);
            entities.push({ type: 'crystal', name: cname, mesh: cMesh, baseY, alive: true, phase: idx });
        });

        // 立即計算並鎖定第三人稱攝影機位置（徹底杜絕轉向偏移！）
        const snapCameraToPlayer = () => {
            if (!camera || !playerGroup) return;
            const camDist = 9.4;
            const tx = playerGroup.position.x + Math.sin(yaw) * Math.cos(pitch) * camDist;
            const tz = playerGroup.position.z + Math.cos(yaw) * Math.cos(pitch) * camDist;
            const ty = playerGroup.position.y + 1.85 + Math.sin(pitch) * camDist;
            camera.position.set(tx, ty, tz);
            camera.lookAt(playerGroup.position.x, playerGroup.position.y + 1.45, playerGroup.position.z);
        };
        snapCameraToPlayer();

        // 獨立右半螢幕觸控旋轉視角（嚴格排除左搖桿區與按鈕）
        activeCamPointerId = null;
        let prevX = 0, prevY = 0;
        const onCanvasPointerDown = (e) => {
            if (activeCamPointerId !== null || combatState || subPanel) return;
            if (e.target && e.target.closest && e.target.closest('button, #lzhW3dJoyZone')) return;
            activeCamPointerId = e.pointerId;
            prevX = e.clientX;
            prevY = e.clientY;
        };
        const onWinPointerMove = (e) => {
            if (e.pointerId !== activeCamPointerId) return;
            yaw -= (e.clientX - prevX) * 0.0065 * (save.camSensitivity || 1);
            pitch = Math.max(0.12, Math.min(0.72, pitch + (e.clientY - prevY) * 0.0042));
            prevX = e.clientX;
            prevY = e.clientY;
        };
        const onWinPointerEnd = (e) => {
            if (e.pointerId === activeCamPointerId) activeCamPointerId = null;
        };
        renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
        window.addEventListener('pointermove', onWinPointerMove);
        window.addEventListener('pointerup', onWinPointerEnd);
        window.addEventListener('pointercancel', onWinPointerEnd);

        // 徹底修復旋轉螢幕／縮放視窗導致的鏡頭偏移
        const syncCanvasAndCameraImmediate = () => {
            if (!renderer || !camera || !mount) return;
            activeCamPointerId = null;
            const r = mount.getBoundingClientRect();
            const nw = Math.max(240, Math.round(r.width || window.innerWidth));
            const nh = Math.max(200, Math.round(r.height || window.innerHeight));
            camera.aspect = nw / nh;
            camera.updateProjectionMatrix();
            renderer.setSize(nw, nh, true);
            snapCameraToPlayer();
            updatePortraitOverlayVisibility();
        };
        const onOrientationChange = () => {
            syncCanvasAndCameraImmediate();
            setTimeout(syncCanvasAndCameraImmediate, 120);
            setTimeout(syncCanvasAndCameraImmediate, 320);
        };
        window.addEventListener('resize', syncCanvasAndCameraImmediate);
        window.addEventListener('orientationchange', onOrientationChange);

        let resizeObs = null;
        if (typeof ResizeObserver !== 'undefined') {
            resizeObs = new ResizeObserver(() => syncCanvasAndCameraImmediate());
            resizeObs.observe(mount);
        }

        const onKeyDown = (e) => {
            keys[e.code] = true;
            if (e.code === 'KeyE' && !combatState && !subPanel) tryInteractNearest();
            if (e.code === 'Space' && !combatState && !subPanel) {
                e.preventDefault();
                triggerPlayerJump();
            }
        };
        const onKeyUp = (e) => { keys[e.code] = false; };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);

        renderer._cleanupListeners = () => {
            window.removeEventListener('pointermove', onWinPointerMove);
            window.removeEventListener('pointerup', onWinPointerEnd);
            window.removeEventListener('pointercancel', onWinPointerEnd);
            window.removeEventListener('resize', syncCanvasAndCameraImmediate);
            window.removeEventListener('orientationchange', onOrientationChange);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            if (resizeObs) resizeObs.disconnect();
        };

        let lastTime = performance.now();
        let banterTimer = 0;
        const tick = (now) => {
            animFrameId = requestAnimationFrame(tick);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            if (playerMixer) {
                playerMixer.update(dt);
            }

            banterTimer += dt;
            if (banterTimer > 16 && !combatState && !subPanel) {
                banterTimer = 0;
                showKohakuLine(KOHAKU_BANTER[Math.floor(Math.random() * KOHAKU_BANTER.length)]);
            }

            if (!combatState && !subPanel && playerGroup) {
                let ix = joyVec.x, iz = joyVec.z;
                if (keys.KeyW || keys.ArrowUp) iz -= 1;
                if (keys.KeyS || keys.ArrowDown) iz += 1;
                if (keys.KeyA || keys.ArrowLeft) ix -= 1;
                if (keys.KeyD || keys.ArrowRight) ix += 1;
                const len = Math.hypot(ix, iz);
                const isMoving = len > 0.06;
                const isSprinting = isMoving && !isClimbing && Date.now() < sprintUntil && stamina > 2;

                if (isClimbing && climbBox) {
                    // 攀爬狀態物理：上下攀爬與沿牆橫移
                    const climbSpeed = 3.8;
                    const upInput = isMoving ? (-iz / len) * Math.min(1, len) : 0;
                    const sideInput = isMoving ? (ix / len) * Math.min(1, len) : 0;

                    playerGroup.position.y += upInput * climbSpeed * dt;
                    // 沿牆切線橫移（垂直於 climbNormal）
                    const tanX = -climbNormal.z;
                    const tanZ = climbNormal.x;
                    playerGroup.position.x += tanX * sideInput * (climbSpeed * 0.7) * dt;
                    playerGroup.position.z += tanZ * sideInput * (climbSpeed * 0.7) * dt;
                    playerGroup.rotation.y = Math.atan2(-climbNormal.x, -climbNormal.z);

                    // 消耗體力
                    const drain = isMoving ? 15 * dt : 3.2 * dt;
                    stamina = Math.max(0, stamina - drain);

                    // 檢查是否登頂翻越、觸地鬆手、滑出牆緣或體力耗盡
                    if (playerGroup.position.y >= climbBox.maxY - 0.35 && upInput > 0.1) {
                        completeClimbMantle();
                    } else if (playerGroup.position.y <= 0.08 && upInput < -0.1) {
                        playerGroup.position.y = 0;
                        isClimbing = false;
                        climbBox = null;
                        isGrounded = true;
                    } else {
                        const outX = playerGroup.position.x < climbBox.minX - PLAYER_RADIUS - 0.2 || playerGroup.position.x > climbBox.maxX + PLAYER_RADIUS + 0.2;
                        const outZ = playerGroup.position.z < climbBox.minZ - PLAYER_RADIUS - 0.2 || playerGroup.position.z > climbBox.maxZ + PLAYER_RADIUS + 0.2;
                        if (outX || outZ || stamina <= 0.1) {
                            if (stamina <= 0.1) showKohakuLine('小狐：「哎呀沒體力滑下來了！先歇口氣回滿再爬～」');
                            isClimbing = false;
                            climbBox = null;
                            isGrounded = false;
                            playerVy = 0;
                        }
                    }

                    if (playerMixer) playSkeletalAction(isMoving ? 'walk' : 'idle');
                    if (playerFallbackLimbs) {
                        const t = isMoving ? now * 0.012 : 0;
                        playerFallbackLimbs.leftArm.rotation.x = -2.2 + Math.sin(t) * 0.35;
                        playerFallbackLimbs.rightArm.rotation.x = -2.2 - Math.sin(t) * 0.35;
                        playerFallbackLimbs.leftLeg.rotation.x = Math.sin(t) * 0.3;
                        playerFallbackLimbs.rightLeg.rotation.x = -Math.sin(t) * 0.3;
                    }
                } else {
                    // 正常行走／衝刺／跳躍物理
                    if (isSprinting) {
                        stamina = Math.max(0, stamina - 18 * dt);
                    } else if (isGrounded) {
                        stamina = Math.min(MAX_STAMINA, stamina + 24 * dt);
                    }

                    if (isMoving) {
                        const clampLen = Math.min(1, len);
                        const nx = (ix / len) * clampLen;
                        const nz = (iz / len) * clampLen;
                        const ch = getEquippedChar();
                        const speed = 9.0 * (ch.speedBonus || 1) * (isSprinting ? 1.52 : 1.0);
                        const sin = Math.sin(yaw), cos = Math.cos(yaw);
                        const mx = nx * cos + nz * sin;
                        const mz = -nx * sin + nz * cos;

                        let nextX = Math.max(-44, Math.min(44, playerGroup.position.x + mx * speed * dt));
                        let nextZ = Math.max(-44, Math.min(44, playerGroup.position.z + mz * speed * dt));

                        // 檢測是否撞到可攀爬岩壁側面
                        for (const box of climbables) {
                            if (playerGroup.position.y < box.maxY - 0.4) {
                                const insideX = nextX > box.minX - PLAYER_RADIUS && nextX < box.maxX + PLAYER_RADIUS;
                                const insideZ = nextZ > box.minZ - PLAYER_RADIUS && nextZ < box.maxZ + PLAYER_RADIUS;
                                if (insideX && insideZ) {
                                    // 計算最接近哪一面牆
                                    const dLeft = Math.abs(playerGroup.position.x - (box.minX - PLAYER_RADIUS));
                                    const dRight = Math.abs(playerGroup.position.x - (box.maxX + PLAYER_RADIUS));
                                    const dFront = Math.abs(playerGroup.position.z - (box.maxZ + PLAYER_RADIUS));
                                    const dBack = Math.abs(playerGroup.position.z - (box.minZ - PLAYER_RADIUS));
                                    const minD = Math.min(dLeft, dRight, dFront, dBack);

                                    if (minD === dLeft) { nextX = box.minX - PLAYER_RADIUS; climbNormal = { x: -1, z: 0 }; }
                                    else if (minD === dRight) { nextX = box.maxX + PLAYER_RADIUS; climbNormal = { x: 1, z: 0 }; }
                                    else if (minD === dFront) { nextZ = box.maxZ + PLAYER_RADIUS; climbNormal = { x: 0, z: 1 }; }
                                    else { nextZ = box.minZ - PLAYER_RADIUS; climbNormal = { x: 0, z: -1 }; }

                                    if (stamina > 10 && nz < -0.15) {
                                        isClimbing = true;
                                        climbBox = box;
                                        isGrounded = false;
                                        playerVy = 0;
                                        playerGroup.position.y = Math.max(0.35, playerGroup.position.y);
                                        showKohakuLine('小狐：「貼上岩壁開始攀爬啦！向上推直達山頂～」');
                                    }
                                    break;
                                }
                            }
                        }

                        playerGroup.position.x = nextX;
                        playerGroup.position.z = nextZ;
                        playerGroup.rotation.y = Math.atan2(mx, mz);

                        if (playerMixer) playSkeletalAction(isSprinting ? 'run' : 'walk');
                        if (playerFallbackLimbs) {
                            const freq = isSprinting ? 0.017 : 0.012;
                            const swing = isGrounded ? Math.sin(now * freq) * (isSprinting ? 0.8 : 0.55) : 0.35;
                            playerFallbackLimbs.leftLeg.rotation.x = swing;
                            playerFallbackLimbs.rightLeg.rotation.x = -swing;
                            playerFallbackLimbs.leftArm.rotation.x = -swing * 0.85;
                            playerFallbackLimbs.rightArm.rotation.x = swing * 0.65;
                        }
                    } else {
                        if (playerMixer) playSkeletalAction('idle');
                        if (playerFallbackLimbs) {
                            playerFallbackLimbs.leftLeg.rotation.x *= 0.82;
                            playerFallbackLimbs.rightLeg.rotation.x *= 0.82;
                            playerFallbackLimbs.leftArm.rotation.x *= 0.82;
                            playerFallbackLimbs.rightArm.rotation.x *= 0.82;
                        }
                    }

                    // 垂直重力與地面／高台落差碰撞
                    const surfaceY = getSurfaceHeightAt(playerGroup.position.x, playerGroup.position.z, playerGroup.position.y);
                    if (!isClimbing) {
                        if (!isGrounded || playerGroup.position.y > surfaceY + 0.02) {
                            playerVy += GRAVITY * dt;
                            playerGroup.position.y += playerVy * dt;
                            if (playerGroup.position.y <= surfaceY) {
                                playerGroup.position.y = surfaceY;
                                playerVy = 0;
                                isGrounded = true;
                            } else {
                                isGrounded = false;
                            }
                        } else {
                            playerGroup.position.y = surfaceY;
                            playerVy = 0;
                            isGrounded = true;
                        }
                    }
                }

                updateStaminaHud();

                // 漂浮伴飛小狐平滑跟隨在主角右後方肩膀上空
                if (kohakuFloatGroup) {
                    const ang = playerGroup.rotation.y;
                    const targetKx = playerGroup.position.x + Math.cos(ang) * 1.15 - Math.sin(ang) * 0.85;
                    const targetKz = playerGroup.position.z - Math.sin(ang) * 1.15 - Math.cos(ang) * 0.85;
                    const targetKy = playerGroup.position.y + 2.25 + Math.sin(now * 0.004) * 0.24;
                    kohakuFloatGroup.position.lerp(new THREE.Vector3(targetKx, targetKy, targetKz), 0.12);
                    kohakuFloatGroup.rotation.y = playerGroup.rotation.y;
                }

                const camDist = 9.4;
                const targetX = playerGroup.position.x + Math.sin(yaw) * Math.cos(pitch) * camDist;
                const targetZ = playerGroup.position.z + Math.cos(yaw) * Math.cos(pitch) * camDist;
                const targetY = playerGroup.position.y + 1.85 + Math.sin(pitch) * camDist;
                camera.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), 0.18);
                camera.lookAt(playerGroup.position.x, playerGroup.position.y + 1.45, playerGroup.position.z);
            }

            let nearest = null, nearestDist = 5.2;
            for (const ent of entities) {
                if (!ent.alive) continue;
                ent.phase += dt * 2.4;
                if (ent.type === 'slime') ent.mesh.position.y = Math.abs(Math.sin(ent.phase)) * 0.45;
                else if (ent.type === 'crystal') {
                    ent.mesh.rotation.y += dt * 1.8;
                    ent.mesh.position.y = (ent.baseY || 1.4) + Math.sin(ent.phase) * 0.25;
                } else if (ent.type === 'boss') {
                    ent.mesh.rotation.y += dt * 0.55;
                    ent.mesh.position.y = Math.sin(ent.phase * 0.7) * 0.35;
                }
                if (playerGroup) {
                    const d = playerGroup.position.distanceTo(ent.mesh.position);
                    if (d < nearestDist) { nearestDist = d; nearest = ent; }
                }
            }

            const promptEl = document.getElementById('lzhW3dPrompt');
            if (promptEl) {
                if (nearest && !combatState && !subPanel) {
                    promptEl.textContent = `靠近「${nearest.name}」— 點此或按 E 互動`;
                    promptEl.classList.remove('hidden');
                } else {
                    promptEl.classList.add('hidden');
                }
            }
            renderer.render(scene, camera);
        };
        animFrameId = requestAnimationFrame(tick);
    }

    function teleportAndChallengeAbyssBoss() {
        const boss = entities.find((e) => e.type === 'boss');
        if (!boss) return;
        boss.alive = true;
        boss.hp = boss.maxHp;
        boss.mesh.visible = true;
        isClimbing = false;
        climbBox = null;
        if (playerGroup) {
            playerGroup.position.set(0, 0, -19);
            playerVy = 0;
            isGrounded = true;
        }
        startCombat(boss);
    }

    function pickVocabQuestion(isBoss) {
        let pool = [];
        if (isBoss) {
            const abyss = getRealAbyssBossWords();
            if (abyss.length > 0) {
                pool = abyss.map((w) => ({ w: w.word, m: w.meaning, refCard: w }));
            }
        }
        let allFallback = [];
        try {
            if (global.LZHDictionary && typeof global.LZHDictionary.getEntriesByTag === 'function') {
                allFallback = global.LZHDictionary.getEntriesByTag('gsat').map((e) => ({ w: e.word, m: e.meaning }));
            }
        } catch (e) {}
        if (allFallback.length < 4) {
            allFallback = [
                { w: 'resilient', m: '有韌性的；能迅速復原的' },
                { w: 'strategy', m: '策略；計謀' },
                { w: 'achieve', m: '達成；實現' },
                { w: 'curious', m: '好奇的' },
                { w: 'efficient', m: '有效率的' },
                { w: 'ambition', m: '野心；抱負' }
            ];
        }
        const src = pool.length > 0 ? pool : allFallback;
        const target = src[Math.floor(Math.random() * src.length)];
        const distractors = allFallback.filter((x) => x.w !== target.w).sort(() => Math.random() - 0.5).slice(0, 3).map((x) => x.m);
        const options = [target.m, ...distractors].sort(() => Math.random() - 0.5);
        return { word: target.w, answer: target.m, options, refCard: target.refCard || null };
    }

    function startCombat(entity) {
        combatState = {
            entity,
            question: pickVocabQuestion(entity.type === 'boss'),
            startedAt: Date.now()
        };
        if (global.LZHCompanion) global.LZHCompanion.speakCue('battle_start');
        renderCombatOverlay();
    }

    function tryInteractNearest() {
        if (!playerGroup || combatState || subPanel) return;
        let nearest = null, best = 5.4;
        for (const e of entities) {
            if (!e.alive) continue;
            const d = playerGroup.position.distanceTo(e.mesh.position);
            if (d < best) { best = d; nearest = e; }
        }
        if (!nearest) {
            showKohakuLine('小狐：「揮空啦！靠近一點史萊姆或知識水晶再打嘛～」');
            return;
        }
        if (nearest.type === 'crystal') {
            nearest.alive = false;
            nearest.mesh.visible = false;
            worldStats.crystals += 1;
            const bonus = (nearest.baseY || 1.4) > 3 ? 80 : 40;
            worldStats.coinsEarned += bonus;
            const q = pickVocabQuestion(false);
            if (global.LZHGamification) global.LZHGamification.addCoins(bonus, `採集${nearest.name}：${q.word}`);
            showKohakuLine(`小狐：「讚喔！採集到「${q.word}（${q.answer}）」＋ 🪙 ${bonus} 金幣！」`);
            updateWorldHud();
            return;
        }
        startCombat(nearest);
    }

    function updateWorldHud() {
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const cl = document.getElementById('lzhW3dCharLabel');
        const hl = document.getElementById('lzhW3dHpLabel');
        const hb = document.getElementById('lzhW3dHpBar');
        const wl = document.getElementById('lzhW3dWeaponLabel');
        const ab = document.getElementById('lzhW3dAbyssBtn');
        if (cl) cl.textContent = ch.name;
        if (hl) hl.textContent = `HP ${worldStats.hp}`;
        if (hb) hb.style.width = `${Math.max(0, Math.round((worldStats.hp / worldStats.maxHp) * 100))}%`;
        if (wl) wl.textContent = `⚔️ ${wp.name} · 🪙 +${worldStats.coinsEarned}`;
        if (ab) ab.innerHTML = `<span>🐉</span><span>${tr('深淵魔王', 'Abyss Boss', '深淵ボス')} (${getRealAbyssBossWords().length})</span>`;
    }

    function renderCombatOverlay() {
        const box = document.getElementById('lzhW3dCombatOverlay');
        if (!box) return;
        if (!combatState) {
            box.classList.add('hidden');
            return;
        }
        const ent = combatState.entity;
        const q = combatState.question;
        const ch = getEquippedChar();
        const wp = getEquippedWeapon();
        const enemyPct = Math.max(0, Math.round((ent.hp / ent.maxHp) * 100));
        box.classList.remove('hidden');
        box.innerHTML = `
            <div class="w-full max-w-md p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4">
                <div class="flex items-center justify-between text-xs font-bold">
                    <span class="text-rose-500">⚔️ ${ent.name}</span>
                    <span class="font-mono text-slate-500">HP ${ent.hp}/${ent.maxHp}</span>
                </div>
                <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div class="h-full bg-rose-500 transition-all" style="width:${enemyPct}%"></div>
                </div>
                <div class="text-center py-2 space-y-1">
                    <div class="text-[11px] font-bold text-[#007AFF]">${ch.name} 施展【${ch.skillName}】・${wp.name} 加成</div>
                    <div class="text-3xl font-extrabold text-slate-900 dark:text-white">${q.word}</div>
                    ${q.refCard ? '<div class="text-[10px] font-bold text-rose-500">🔥 來自你的錯題本頑固單字！答對可淨化錯誤紀錄</div>' : ''}
                </div>
                <div class="grid grid-cols-1 gap-2">
                    ${q.options.map((opt, i) => `
                        <button type="button" data-combat-opt="${i}" class="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-sm font-semibold text-left transition cursor-pointer">
                            ${opt}
                        </button>
                    `).join('')}
                </div>
                <div class="flex justify-between items-center pt-1">
                    <span class="text-[11px] text-slate-400">3 秒內秒答觸發 1.5x 暴擊！</span>
                    <button type="button" id="lzhCombatFleeBtn" class="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">撤退</button>
                </div>
            </div>
        `;
        box.querySelectorAll('[data-combat-opt]').forEach((btn) => {
            btn.onclick = () => {
                const chosen = q.options[Number(btn.getAttribute('data-combat-opt'))];
                const elapsed = (Date.now() - combatState.startedAt) / 1000;
                if (chosen === q.answer) {
                    const crit = elapsed <= 3.2 ? 1.5 : 1.0;
                    const dmg = Math.round((32 + (wp.atkAdd || 0)) * (ch.atkBonus || 1) * crit);
                    ent.hp = Math.max(0, ent.hp - dmg);
                    if (q.refCard && Number(q.refCard.lapses) > 0) {
                        q.refCard.lapses = Math.max(0, Number(q.refCard.lapses) - 1);
                        if (typeof global.saveStorage === 'function') global.saveStorage();
                    }
                    if (global.LZHGamification) global.LZHGamification.onCardReviewed(true);
                    if (typeof global.showToast === 'function') {
                        global.showToast(crit > 1 ? `⚡ ${ch.skillName}秒答暴擊！造成 ${dmg} 傷害！` : `⚔️ 命中造成 ${dmg} 傷害！`, 'success');
                    }
                    if (ent.hp <= 0) {
                        ent.alive = false;
                        ent.mesh.visible = false;
                        worldStats.defeated += 1;
                        const reward = ent.type === 'boss' ? 180 : 60;
                        worldStats.coinsEarned += reward;
                        if (global.LZHGamification) global.LZHGamification.addCoins(reward, `擊敗 ${ent.name}`);
                        if (ent.type === 'boss' && global.LZHAchievements) global.LZHAchievements.unlock('abyss_slayer');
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
                    worldStats.hp = Math.max(10, worldStats.hp - 15);
                    if (global.LZHGamification) global.LZHGamification.onCardReviewed(false);
                    if (global.LZHTelemetry) global.LZHTelemetry.track('word_miss', { word: q.word });
                    if (typeof global.showToast === 'function') global.showToast(`💥 答錯被反擊！正確是「${q.answer}」`, 'error');
                }
                combatState.question = pickVocabQuestion(ent.type === 'boss');
                combatState.startedAt = Date.now();
                updateWorldHud();
                renderCombatOverlay();
            };
        });
        document.getElementById('lzhCombatFleeBtn').onclick = () => { combatState = null; renderCombatOverlay(); };
    }

    function disposeThree() {
        if (animFrameId) { cancelAnimationFrame(animFrameId); animFrameId = null; }
        if (renderer) {
            if (typeof renderer._cleanupListeners === 'function') renderer._cleanupListeners();
            try { renderer.dispose(); } catch (e) {}
            renderer = null;
        }
        scene = null; camera = null; playerGroup = null; kohakuFloatGroup = null;
        playerMixer = null; playerActions = { idle: null, walk: null, run: null, active: null };
        playerFallbackLimbs = null; activeCamPointerId = null;
        entities = []; climbables = []; combatState = null; subPanel = '';
        keys = {}; joyVec = { x: 0, z: 0 };
        isClimbing = false; climbBox = null; playerVy = 0; isGrounded = true;
    }

    function isStagingEnvironment() {
        try {
            if (global.LZH_ENV === 'staging') return true;
            if (localStorage.getItem('lzh_env_mode') === 'staging') return true;
            const host = String(global.location ? global.location.hostname : '').toLowerCase();
            const port = String(global.location ? global.location.port : '');
            if (host.includes('--staging') || host.includes('staging.') || port === '8443' || port === '3001') return true;
        } catch (e) {}
        return false;
    }

    function isCurrentUserAdmin() {
        try {
            if (global.LZHEntitlements && typeof global.LZHEntitlements.isAdmin === 'function') {
                return Boolean(global.LZHEntitlements.isAdmin(global.userData));
            }
            const u = global.userData;
            return Boolean(u && (u.isAdmin === true || u.role === 'admin'));
        } catch (e) {
            return false;
        }
    }

    /**
     * 3D 冒險大世界開放閘道：
     * - 體驗服（Staging）：對所有使用者開放
     * - 正式服（Production）：對一般玩家與訪客全面隱藏，僅保留給管理員帳號（isAdmin）測試
     */
    function isWorld3dEnabled() {
        if (isStagingEnvironment()) return true;
        return isCurrentUserAdmin();
    }

    function syncEntryVisibility() {
        try {
            const enabled = isWorld3dEnabled();
            const wrap = document.getElementById('homeCardWorld3dWrap');
            if (wrap) {
                wrap.classList.toggle('hidden', !enabled);
            }
            const envBadge = document.getElementById('homeCardWorld3dEnvBadge');
            if (envBadge && enabled) {
                envBadge.textContent = isStagingEnvironment()
                    ? tr('🧪 體驗服', '🧪 Staging', '🧪 テスト版')
                    : tr('🔐 管理員測試', '🔐 Admin Preview', '🔐 管理者テスト');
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
        } catch (e) {}
    }

    function open(initialFocus = '') {
        if (!isWorld3dEnabled()) {
            if (typeof global.showToast === 'function') {
                global.showToast(
                    tr(
                        '🧪 3D 冒險大世界目前僅於體驗服（Staging）開放測試',
                        '🧪 3D Adventure World is currently available on Staging only',
                        '🧪 3Dアドベンチャーモードは現在テスト版（Staging）限定です'
                    ),
                    'info'
                );
            }
            return false;
        }
        portraitDismissed = false;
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
        if (!save.pickedStarter) { renderStarterPicker(); return; }
        bootWorldView(initialFocus);
    }

    function close() {
        disposeThree();
        unlockOrientationIfSupported();
        if (document.body) document.body.classList.remove('lzh-w3d-open');
        const el = document.getElementById(MODAL_ID);
        if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', syncEntryVisibility);
        } else {
            setTimeout(syncEntryVisibility, 0);
        }
    }
    if (typeof global.addEventListener === 'function') {
        global.addEventListener('lzh:state-updated', syncEntryVisibility);
        global.addEventListener('lzh:language-changed', syncEntryVisibility);
    }

    global.LZHWorld3D = {
        open,
        close,
        isEnabled: isWorld3dEnabled,
        isStagingEnvironment,
        syncEntryVisibility,
        jump: triggerPlayerJump,
        getPhysicsDebug: () => ({
            isGrounded,
            isClimbing,
            stamina: Math.round(stamina),
            climbablesCount: climbables.length,
            hasRiggedMixer: Boolean(playerMixer)
        })
    };
})(typeof window !== 'undefined' ? window : globalThis);

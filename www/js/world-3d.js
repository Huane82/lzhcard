/**
 * LZHCard v15.1 — 原神風格 3D 卡通渲染單字大世界冒險模式 (js/world-3d.js)
 * 全面重製亮點：
 *  1. 玩家主角系統（男主角「旅者・星」 / 女主角「旅者・月」，首次可選、隨時切換）
 *  2. 常駐漂浮伴飛小狐嚮導（像派蒙一樣飛在主角肩旁吐槽打氣，不再讓小狐當操作角色）
 *  3. 平板與手機雙手最佳化 HUD：
 *     - 左上角：派蒙風設定與系統選單（畫質、搖桿靈敏度、獨立語音音量、切換角色／武器、離開大世界）
 *     - 右上角：祈願抽卡介面（抽可操控 3D 新角色與 3D 武器，含常駐金幣池與限定星光晶石池、10 連保底）＋裝備庫
 *     - 左下角：真 360° 類比觸控虛擬搖桿（滑順拖曳）
 *     - 右下角：扇形普攻／元素互動／衝刺／深淵魔王按鈕
 *     - 右半螢幕拖曳自由旋轉 3D 視角（不與左搖桿衝突）
 *  4. 完整整合「深淵魔王懸賞」（自動鎖定使用者錯 3 次以上頑固單字作為大世界魔王副本，擊敗清除頑固紀錄！）
 *  5. 介面純淨無多餘「匯入 3D 角色」按鈕
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'world3dModal';
    const SAVE_KEY = 'lzh_world3d_v15_1_save';
    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';

    // 可操控 3D 角色資料庫（含男女主角與祈願可抽 4★ / 5★ 角色）
    const CHAR_POOL = [
        { id: 'traveler_female', name: '旅者・月（女主角）', rarity: 4, element: '星光', starter: true, bodyHex: 0xF8FAFC, accentHex: 0x007AFF, hairHex: 0xF3D08B, haloHex: 0x60A5FA, atkBonus: 1.0, speedBonus: 1.0, skillName: '星辰斬擊' },
        { id: 'traveler_male', name: '旅者・星（男主角）', rarity: 4, element: '蒼穹', starter: true, bodyHex: 0x1E293B, accentHex: 0x38BDF8, hairHex: 0x94A3B8, haloHex: 0x38BDF8, atkBonus: 1.0, speedBonus: 1.0, skillName: '蒼穹突刺' },
        { id: 'aria_frost', name: '冰霜劍姬・艾莉雅', rarity: 5, element: '冰', starter: false, limited: true, bodyHex: 0xE0F2FE, accentHex: 0x0284C7, hairHex: 0xBAE6FD, haloHex: 0x7DD3FC, atkBonus: 1.35, speedBonus: 1.08, skillName: '極寒絕影' },
        { id: 'ren_thunder', name: '雷鳴浪人・蓮', rarity: 5, element: '雷', starter: false, limited: true, bodyHex: 0x312E81, accentHex: 0xA855F7, hairHex: 0xC4B5FD, haloHex: 0xC084FC, atkBonus: 1.4, speedBonus: 1.15, skillName: '紫電一閃' },
        { id: 'lumina_star', name: '星海聖女・露米娜', rarity: 5, element: '光', starter: false, limited: false, bodyHex: 0xFFFBEB, accentHex: 0xF59E0B, hairHex: 0xFDE68A, haloHex: 0xFBBF24, atkBonus: 1.3, speedBonus: 1.05, skillName: '天星裁決' },
        { id: 'kaito_wind', name: '疾風遊俠・海斗', rarity: 4, element: '風', starter: false, limited: false, bodyHex: 0x064E3B, accentHex: 0x34D399, hairHex: 0x6EE7B7, haloHex: 0x34D399, atkBonus: 1.15, speedBonus: 1.25, skillName: '翠風連斬' },
        { id: 'mika_flame', name: '熾焰魔導・美佳', rarity: 4, element: '火', starter: false, limited: false, bodyHex: 0x7F1D1D, accentHex: 0xF97316, hairHex: 0xFCA5A5, haloHex: 0xFB923C, atkBonus: 1.22, speedBonus: 1.05, skillName: '紅蓮爆焰' }
    ];

    // 可裝備 3D 武器資料庫（實際呈現在 3D 主角手中並強化戰鬥數值）
    const WEAPON_POOL = [
        { id: 'starter_sword', name: '旅者鐵劍', rarity: 3, shape: 'sword', colorHex: 0xCBD5E1, atkAdd: 0, starter: true },
        { id: 'skyward_blade', name: '天空之刃', rarity: 5, shape: 'sword', colorHex: 0x38BDF8, atkAdd: 18, limited: true },
        { id: 'crimson_claymore', name: '赤炎狼末大劍', rarity: 5, shape: 'claymore', colorHex: 0xEF4444, atkAdd: 22, limited: true },
        { id: 'astral_staff', name: '星穹巡禮法杖', rarity: 5, shape: 'staff', colorHex: 0xF59E0B, atkAdd: 20, limited: false },
        { id: 'emerald_spear', name: '蒼翠破風槍', rarity: 4, shape: 'spear', colorHex: 0x10B981, atkAdd: 10, limited: false },
        { id: 'frost_saber', name: '寒霜太刀', rarity: 4, shape: 'sword', colorHex: 0x93C5FD, atkAdd: 10, limited: false }
    ];

    const KOHAKU_BANTER = [
        '小狐：「前面的史萊姆看起來比我還圓，快用單字扁牠！」',
        '小狐：「跑這麼快是要去搶特價便當嗎？記得順手採集知識水晶喔！」',
        '小狐：「提醒你，北邊高台的深淵魔王正拿著你的錯題本在笑你耶！」',
        '小狐：「右上角可以去祈願抽卡喔！萬一抽到五星神兵記得請我吃烤魚～」',
        '小狐：「操作手感不錯吧？這套雙手搖桿可是為了平板特別調教的！」'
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
            quality: 'high', // 'low' | 'mid' | 'high'
            camSensitivity: 1.0
        };
    }

    let save = loadSave();
    let THREE_MOD = null;
    let renderer = null, scene = null, camera = null;
    let playerGroup = null, kohakuFloatGroup = null;
    let animFrameId = null;
    let entities = [];
    let keys = {};
    let joyVec = { x: 0, z: 0 };
    let yaw = 0, pitch = 0.28;
    let sprintUntil = 0;
    let combatState = null;
    let subPanel = ''; // '' | 'settings' | 'wish' | 'armory'
    let lastWishResults = null;
    let worldStats = { hp: 100, maxHp: 100, defeated: 0, crystals: 0, coinsEarned: 0 };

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

    function canEnter3DWorld() {
        // v15.1：電腦網頁版、Electron 電腦版、平板與手機 App 皆可直接暢玩 3D 大世界
        return true;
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
                            🦊 小狐嚮導將全程漂浮在你身旁伴飛！
                        </div>
                        <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">選擇你的大世界主角形象</h2>
                        <p class="text-xs text-slate-300">日後隨時都能在左上角設定選單切換男女主角，或透過右上角祈願抽取新 3D 角色與武器</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button type="button" data-pick-starter="traveler_female" class="p-6 rounded-3xl bg-white/8 hover:bg-[#007AFF]/20 border border-white/15 hover:border-[#007AFF] transition text-center space-y-3 cursor-pointer">
                            <div class="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-sky-300 to-[#007AFF] flex items-center justify-center text-4xl shadow-lg">👧</div>
                            <div class="text-lg font-bold">旅者・月（女主角）</div>
                            <div class="text-xs text-slate-300">星光白金斗篷・雙馬尾旅者</div>
                        </button>
                        <button type="button" data-pick-starter="traveler_male" class="p-6 rounded-3xl bg-white/8 hover:bg-[#007AFF]/20 border border-white/15 hover:border-[#007AFF] transition text-center space-y-3 cursor-pointer">
                            <div class="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-slate-500 to-sky-500 flex items-center justify-center text-4xl shadow-lg">🧑</div>
                            <div class="text-lg font-bold">旅者・星（男主角）</div>
                            <div class="text-xs text-slate-300">蒼穹深藍披風・銀藍短髮旅者</div>
                        </button>
                    </div>
                    <button type="button" onclick="LZHWorld3D.close()" class="text-xs text-slate-400 hover:text-white cursor-pointer">先返回專業刷卡</button>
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

    function renderGateOrDownload(reason) {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        if (reason === 'web_only') {
            host.innerHTML = `
                <div class="w-full h-full flex items-center justify-center p-6 bg-slate-950 text-white">
                    <div class="max-w-md p-6 rounded-3xl bg-[#1C1C1E] border border-white/10 text-center space-y-4">
                        <div class="text-4xl">🌍</div>
                        <h3 class="text-lg font-bold">3D 冒險大世界為 App／電腦版限定</h3>
                        <p class="text-xs text-slate-400 leading-relaxed">請於 iOS / Android App 或 Windows 電腦版開啟大世界模式，享受流暢 60fps 卡通渲染、平板雙手搖桿與祈願抽卡體驗。</p>
                        <button type="button" onclick="LZHWorld3D.close()" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">返回首頁</button>
                    </div>
                </div>
            `;
            return;
        }
        host.innerHTML = `
            <div class="w-full h-full flex items-center justify-center p-6 bg-slate-950 text-white">
                <div class="max-w-md p-6 rounded-3xl bg-[#1C1C1E] border border-white/10 text-center space-y-4">
                    <div class="text-4xl">📦</div>
                    <h3 class="text-lg font-bold">下載 3D 大世界擴充資源包</h3>
                    <p class="text-xs text-slate-400 leading-relaxed">主程式保持極輕量，下載一次即可暢玩 3D 大世界，不玩時隨時可在設定頁刪除釋放空間。</p>
                    <div class="flex gap-2 justify-center">
                        <button type="button" onclick="LZHWorld3D.close()" class="px-4 py-2.5 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">返回</button>
                        <button type="button" id="lzhW3dDlNow" class="px-5 py-2.5 rounded-xl apple-btn-primary text-xs font-bold cursor-pointer">立即下載進入（約 28 MB）</button>
                    </div>
                </div>
            </div>
        `;
        const btn = document.getElementById('lzhW3dDlNow');
        if (btn) {
            btn.onclick = async () => {
                btn.disabled = true;
                btn.textContent = '資源包下載中...';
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

                <!-- 左上角：原神派蒙風設定按鈕 + 主角血量條 -->
                <div class="absolute top-3 left-3 flex items-center gap-2.5 z-10" style="padding-top:env(safe-area-inset-top,0px);">
                    <button type="button" id="lzhW3dPaimonMenuBtn" title="系統設定與主角選單"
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

                <!-- 右上角：原神風祈願抽卡 + 角色武器庫 + 離開 -->
                <div class="absolute top-3 right-3 flex items-center gap-2 z-10" style="padding-top:env(safe-area-inset-top,0px);">
                    <button type="button" id="lzhW3dWishBtn" class="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-extrabold shadow-lg border border-amber-200/50 flex items-center gap-1.5 cursor-pointer">
                        <span>✨</span><span>祈願抽卡</span>
                    </button>
                    <button type="button" id="lzhW3dArmoryBtn" class="px-3 py-2.5 rounded-2xl bg-black/55 backdrop-blur-md text-white text-xs font-bold border border-white/20 flex items-center gap-1.5 cursor-pointer">
                        <span>🎒</span><span class="hidden sm:inline">角色武器</span>
                    </button>
                </div>

                <!-- 小狐伴飛搞笑吐槽浮動氣泡 -->
                <div id="lzhW3dKohakuTalk" class="absolute top-20 left-3 max-w-[270px] px-3.5 py-2 rounded-2xl bg-white/88 dark:bg-[#1C1C1E]/88 backdrop-blur-md text-[11px] font-semibold text-slate-800 dark:text-slate-100 border border-black/10 dark:border-white/15 shadow-md pointer-events-none transition-opacity duration-300 z-10">
                    ${KOHAKU_BANTER[0]}
                </div>

                <!-- 靠近怪物／水晶互動提示 -->
                <div id="lzhW3dPrompt" class="hidden absolute bottom-28 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[#007AFF] text-white text-xs font-bold shadow-xl cursor-pointer z-10">
                    靠近目標—點擊互動！
                </div>

                <!-- 左下角：真 360° 類比觸控虛擬搖桿（平板雙手握持超順手！） -->
                <div id="lzhW3dJoyBase" class="absolute bottom-6 left-6 w-32 h-32 rounded-full bg-black/30 backdrop-blur-sm border-2 border-white/30 flex items-center justify-center z-10" style="touch-action:none;">
                    <div id="lzhW3dJoyKnob" class="w-14 h-14 rounded-full bg-white/85 shadow-lg border-2 border-[#007AFF] pointer-events-none transition-transform duration-75"></div>
                </div>

                <!-- 右下角：原神風扇形技能／普攻／衝刺／深淵魔王群 -->
                <div class="absolute bottom-6 right-6 flex items-end gap-3 z-10">
                    <div class="flex flex-col gap-2.5">
                        <button type="button" id="lzhW3dAbyssBtn" class="px-3 py-2 rounded-2xl bg-rose-600/90 backdrop-blur-md text-white text-[11px] font-extrabold shadow-lg border border-rose-300/40 flex items-center gap-1.5 cursor-pointer">
                            <span>🐉</span><span>深淵魔王 (${abyssCount})</span>
                        </button>
                        <button type="button" id="lzhW3dSprintBtn" class="w-14 h-14 ml-auto rounded-full bg-black/50 backdrop-blur-md text-white border-2 border-sky-300/60 shadow-lg flex flex-col items-center justify-center text-[10px] font-bold cursor-pointer">
                            <span class="text-base">💨</span><span>衝刺</span>
                        </button>
                    </div>
                    <button type="button" id="lzhW3dAttackBtn" class="w-20 h-20 rounded-full bg-[#007AFF]/90 backdrop-blur-md text-white border-4 border-white/60 shadow-2xl flex flex-col items-center justify-center font-extrabold text-xs cursor-pointer">
                        <span class="text-2xl">⚔️</span><span>戰鬥/互動</span>
                    </button>
                </div>

                <!-- 子面板（左上設定選單 / 右上祈願抽卡 / 角色武器裝備庫） -->
                <div id="lzhW3dSubOverlay" class="hidden absolute inset-0 z-30 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"></div>
                <!-- 戰鬥答題覆蓋層 -->
                <div id="lzhW3dCombatOverlay" class="hidden absolute inset-0 z-20 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"></div>
            </div>
        `;

        bindAnalogJoystick();
        document.getElementById('lzhW3dPaimonMenuBtn').onclick = () => openSubPanel('settings');
        document.getElementById('lzhW3dWishBtn').onclick = () => openSubPanel('wish');
        document.getElementById('lzhW3dArmoryBtn').onclick = () => openSubPanel('armory');
        document.getElementById('lzhW3dAttackBtn').onclick = tryInteractNearest;
        document.getElementById('lzhW3dPrompt').onclick = tryInteractNearest;
        document.getElementById('lzhW3dSprintBtn').onclick = () => {
            sprintUntil = Date.now() + 2600;
            showKohakuLine('小狐：「衝刺加速！小心別撞到史萊姆臉上喔～」');
        };
        document.getElementById('lzhW3dAbyssBtn').onclick = teleportAndChallengeAbyssBoss;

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

    function bindAnalogJoystick() {
        const base = document.getElementById('lzhW3dJoyBase');
        const knob = document.getElementById('lzhW3dJoyKnob');
        if (!base || !knob) return;
        let activeId = null;
        const maxR = 42;

        const updateFromPointer = (clientX, clientY) => {
            const rect = base.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            let dx = clientX - cx;
            let dy = clientY - cy;
            const dist = Math.hypot(dx, dy);
            if (dist > maxR) {
                dx = (dx / dist) * maxR;
                dy = (dy / dist) * maxR;
            }
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
            joyVec.x = dx / maxR;
            joyVec.z = dy / maxR;
        };

        base.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            activeId = e.pointerId;
            base.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX, e.clientY);
        });
        base.addEventListener('pointermove', (e) => {
            if (e.pointerId !== activeId) return;
            e.stopPropagation();
            updateFromPointer(e.clientX, e.clientY);
        });
        const endStick = (e) => {
            if (e.pointerId !== activeId) return;
            activeId = null;
            knob.style.transform = 'translate(0px, 0px)';
            joyVec.x = 0;
            joyVec.z = 0;
        };
        base.addEventListener('pointerup', endStick);
        base.addEventListener('pointercancel', endStick);
    }

    /* =========================================================================
       ✨ 3D 角色與武器祈願抽卡系統（常駐金幣池 + 限定星光晶石 UP 池）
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
        // 3★ 保底獎勵武器鍛造礦（轉成金幣返還）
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
                <div class="w-full max-w-md p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl">
                    <div class="flex items-center justify-between">
                        <div class="text-base font-extrabold flex items-center gap-2">⚙️ 大世界系統選單</div>
                        <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">繼續冒險</button>
                    </div>
                    <div class="space-y-2">
                        <div class="text-xs font-bold text-slate-500">快速切換主角性別</div>
                        <div class="grid grid-cols-2 gap-2">
                            <button type="button" data-quick-char="traveler_female" class="py-2 rounded-xl border text-xs font-bold cursor-pointer ${save.equippedCharId === 'traveler_female' ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">👧 女主角・月</button>
                            <button type="button" data-quick-char="traveler_male" class="py-2 rounded-xl border text-xs font-bold cursor-pointer ${save.equippedCharId === 'traveler_male' ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]' : 'border-slate-200 dark:border-slate-700'}">🧑 男主角・星</button>
                        </div>
                    </div>
                    <div class="space-y-2">
                        <div class="text-xs font-bold text-slate-500">畫面品質（平板推薦「標準」最省電）</div>
                        <div class="apple-segmented w-full grid grid-cols-3">
                            <button type="button" data-w3d-q="low" class="${save.quality === 'low' ? 'active' : ''} cursor-pointer">流暢</button>
                            <button type="button" data-w3d-q="mid" class="${save.quality === 'mid' ? 'active' : ''} cursor-pointer">標準</button>
                            <button type="button" data-w3d-q="high" class="${save.quality === 'high' ? 'active' : ''} cursor-pointer">高畫質</button>
                        </div>
                    </div>
                    ${volHtml}
                    <div class="grid grid-cols-2 gap-2 pt-1">
                        <button type="button" id="lzhW3dSubGoArmory" class="py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">🎒 角色與武器</button>
                        <button type="button" onclick="LZHWorld3D.close()" class="py-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer">離開大世界</button>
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
                <div class="w-full max-w-xl p-5 rounded-3xl bg-[#111827] text-white border border-amber-400/30 space-y-4 shadow-2xl">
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
       Three.js 卡通渲染場景（主角 + 武器 + 漂浮伴飛小狐 + 怪物 + 深淵魔王）
       ========================================================================= */
    let toonFactory = null;

    function buildPlayableCharacterMesh(THREE, toon, ch, wp) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.85, 6, 12), toon(ch.bodyHex));
        body.position.y = 1.05;
        const cape = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.05, 8, 1, true), toon(ch.accentHex));
        cape.position.set(0, 0.92, -0.14);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), toon(0xFFE7D1));
        head.position.y = 1.96;
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), toon(ch.hairHex));
        hair.position.y = 2.02;
        g.add(body, cape, head, hair);

        // 5★ 專屬元素背環光環
        if (ch.rarity >= 5) {
            const halo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 8, 24), toon(ch.haloHex));
            halo.position.set(0, 1.55, -0.42);
            g.add(halo);
        }

        // 右手 3D 武器
        const wpGroup = new THREE.Group();
        const wpMat = toon(wp.colorHex);
        if (wp.shape === 'claymore') {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, 0.08), wpMat);
            blade.position.y = 0.9;
            wpGroup.add(blade);
        } else if (wp.shape === 'staff') {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8), wpMat);
            rod.position.y = 0.9;
            const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), toon(0xFDE047));
            orb.position.y = 1.95;
            wpGroup.add(rod, orb);
        } else if (wp.shape === 'spear') {
            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 8), wpMat);
            shaft.position.y = 1.0;
            const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 6), toon(0xFFFFFF));
            tip.position.y = 2.25;
            wpGroup.add(shaft, tip);
        } else {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.45, 0.05), wpMat);
            blade.position.y = 0.72;
            const guard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.12), toon(0xF59E0B));
            guard.position.y = 0.05;
            wpGroup.add(blade, guard);
        }
        wpGroup.position.set(0.58, 0.95, 0.28);
        wpGroup.rotation.x = 0.55;
        g.add(wpGroup);
        return g;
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

    function rebuildPlayer3DMesh() {
        if (!THREE_MOD || !scene || !toonFactory || !playerGroup) return;
        const pos = playerGroup.position.clone();
        const rotY = playerGroup.rotation.y;
        scene.remove(playerGroup);
        playerGroup = buildPlayableCharacterMesh(THREE_MOD, toonFactory, getEquippedChar(), getEquippedWeapon());
        playerGroup.position.copy(pos);
        playerGroup.rotation.y = rotY;
        scene.add(playerGroup);
    }

    async function initThreeScene() {
        const mount = document.getElementById('lzhW3dCanvasMount');
        if (!mount) return;
        disposeThree();
        try {
            THREE_MOD = THREE_MOD || await import(THREE_CDN);
        } catch (err) {
            mount.innerHTML = `<div class="p-8 text-center text-sm text-white">首次載入 3D 引擎需網路連線，載入一次後會快取於本機。</div>`;
            return;
        }

        const THREE = THREE_MOD;
        const w = mount.clientWidth || window.innerWidth;
        const h = mount.clientHeight || window.innerHeight;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x88D0FF);
        scene.fog = new THREE.Fog(0xC2EAFF, 32, 95);
        camera = new THREE.PerspectiveCamera(56, w / h, 0.1, 160);

        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        applyQualityToRenderer();
        renderer.setSize(w, h);
        mount.innerHTML = '';
        mount.appendChild(renderer.domElement);

        scene.add(new THREE.HemisphereLight(0xFFFDF5, 0x5FB86B, 1.2));
        const sun = new THREE.DirectionalLight(0xFFF3D4, 1.3);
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

        // 卡通林木與古遺跡石柱
        const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.3, 8);
        const crownGeo = new THREE.ConeGeometry(1.75, 3.6, 8);
        const trunkMat = toon(0x8B5A3C);
        const leafMat = toon(0x36B36B);
        for (let i = 0; i < 26; i++) {
            const ang = (i / 26) * Math.PI * 2;
            const r = 19 + (i % 4) * 5.8;
            const g = new THREE.Group();
            const tr = new THREE.Mesh(trunkGeo, trunkMat); tr.position.y = 1.15;
            const lf = new THREE.Mesh(crownGeo, leafMat); lf.position.y = 3.3;
            g.add(tr, lf);
            g.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
            scene.add(g);
        }

        // 主角 + 漂浮伴飛小狐
        playerGroup = buildPlayableCharacterMesh(THREE, toon, getEquippedChar(), getEquippedWeapon());
        playerGroup.position.set(0, 0, 5);
        scene.add(playerGroup);

        kohakuFloatGroup = buildFloatingKohakuGuide(THREE, toon);
        kohakuFloatGroup.position.set(1.2, 2.4, 4.4);
        scene.add(kohakuFloatGroup);

        // 生成單字史萊姆、深淵魔王（整合頑固單字！）、知識水晶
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
        spawnSlime(-9, -5, '草元素單字史萊姆', 0x34C759);
        spawnSlime(10, -4, '水元素單字史萊姆', 0x007AFF);
        spawnSlime(-12, 9, '雷元素單字史萊姆', 0xAF52DE);
        spawnSlime(12, 10, '火元素單字史萊姆', 0xFF9500);

        const bossGroup = new THREE.Group();
        const bBody = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), toon(0xE11D48));
        bBody.position.y = 2.7;
        const bCrown = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.17, 8, 22), toon(0xFACC15));
        bCrown.rotation.x = Math.PI / 2; bCrown.position.y = 4.6;
        bossGroup.add(bBody, bCrown);
        bossGroup.position.set(0, 0, -24);
        scene.add(bossGroup);
        entities.push({ type: 'boss', name: '深淵魔王・遺忘巨龍（討伐頑固錯字）', mesh: bossGroup, hp: 150, maxHp: 150, alive: true, phase: 0 });

        [[-6, 13], [7, 14], [0, -11]].forEach(([x, z], idx) => {
            const cMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), toon(0x38BDF8));
            cMesh.position.set(x, 1.4, z);
            scene.add(cMesh);
            entities.push({ type: 'crystal', name: `知識水晶 #${idx + 1}（採集新單字）`, mesh: cMesh, alive: true, phase: idx });
        });

        // 獨立右半螢幕觸控旋轉視角（支援平板多點觸控與滑鼠拖曳！）
        let camPointerId = null, prevX = 0, prevY = 0;
        renderer.domElement.addEventListener('pointerdown', (e) => {
            if (camPointerId !== null) return;
            camPointerId = e.pointerId;
            prevX = e.clientX; prevY = e.clientY;
        });
        window.addEventListener('pointermove', (e) => {
            if (e.pointerId !== camPointerId) return;
            yaw -= (e.clientX - prevX) * 0.0065 * (save.camSensitivity || 1);
            pitch = Math.max(0.12, Math.min(0.68, pitch + (e.clientY - prevY) * 0.004));
            prevX = e.clientX; prevY = e.clientY;
        });
        const endCam = (e) => { if (e.pointerId === camPointerId) camPointerId = null; };
        window.addEventListener('pointerup', endCam);
        window.addEventListener('pointercancel', endCam);

        const onResize = () => {
            if (!renderer || !camera || !mount) return;
            const nw = mount.clientWidth || window.innerWidth;
            const nh = mount.clientHeight || window.innerHeight;
            camera.aspect = nw / nh;
            camera.updateProjectionMatrix();
            renderer.setSize(nw, nh);
        };
        window.addEventListener('resize', onResize);

        const onKeyDown = (e) => {
            keys[e.code] = true;
            if (e.code === 'KeyE' && !combatState && !subPanel) tryInteractNearest();
        };
        const onKeyUp = (e) => { keys[e.code] = false; };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        renderer._cleanupListeners = () => {
            window.removeEventListener('resize', onResize);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };

        let lastTime = performance.now();
        let banterTimer = 0;
        const tick = (now) => {
            animFrameId = requestAnimationFrame(tick);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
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
                if (len > 0.06) {
                    const clampLen = Math.min(1, len);
                    ix = (ix / len) * clampLen;
                    iz = (iz / len) * clampLen;
                    const ch = getEquippedChar();
                    const sprinting = Date.now() < sprintUntil ? 1.55 : 1.0;
                    const speed = 9.2 * (ch.speedBonus || 1) * sprinting;
                    const sin = Math.sin(yaw), cos = Math.cos(yaw);
                    const mx = ix * cos + iz * sin;
                    const mz = -ix * sin + iz * cos;
                    playerGroup.position.x = Math.max(-44, Math.min(44, playerGroup.position.x + mx * speed * dt));
                    playerGroup.position.z = Math.max(-44, Math.min(44, playerGroup.position.z + mz * speed * dt));
                    playerGroup.rotation.y = Math.atan2(mx, mz);
                    playerGroup.position.y = Math.abs(Math.sin(now * 0.013)) * 0.22;
                } else {
                    playerGroup.position.y *= 0.85;
                }

                // 漂浮伴飛小狐平滑跟隨在主角右後方肩膀上空！
                if (kohakuFloatGroup) {
                    const ang = playerGroup.rotation.y;
                    const targetKx = playerGroup.position.x + Math.cos(ang) * 1.15 - Math.sin(ang) * 0.85;
                    const targetKz = playerGroup.position.z - Math.sin(ang) * 1.15 - Math.cos(ang) * 0.85;
                    const targetKy = playerGroup.position.y + 2.25 + Math.sin(now * 0.004) * 0.24;
                    kohakuFloatGroup.position.lerp(new THREE.Vector3(targetKx, targetKy, targetKz), 0.1);
                    kohakuFloatGroup.rotation.y = playerGroup.rotation.y;
                }

                const camDist = 9.6;
                const targetX = playerGroup.position.x + Math.sin(yaw) * Math.cos(pitch) * camDist;
                const targetZ = playerGroup.position.z + Math.cos(yaw) * Math.cos(pitch) * camDist;
                const targetY = playerGroup.position.y + 1.8 + Math.sin(pitch) * camDist;
                camera.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), 0.14);
                camera.lookAt(playerGroup.position.x, playerGroup.position.y + 1.5, playerGroup.position.z);
            }

            let nearest = null, nearestDist = 5.2;
            for (const ent of entities) {
                if (!ent.alive) continue;
                ent.phase += dt * 2.4;
                if (ent.type === 'slime') ent.mesh.position.y = Math.abs(Math.sin(ent.phase)) * 0.45;
                else if (ent.type === 'crystal') { ent.mesh.rotation.y += dt * 1.8; ent.mesh.position.y = 1.4 + Math.sin(ent.phase) * 0.25; }
                else if (ent.type === 'boss') { ent.mesh.rotation.y += dt * 0.55; ent.mesh.position.y = Math.sin(ent.phase * 0.7) * 0.35; }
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
        if (playerGroup) {
            playerGroup.position.set(0, 0, -19);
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
            worldStats.coinsEarned += 40;
            const q = pickVocabQuestion(false);
            if (global.LZHGamification) global.LZHGamification.addCoins(40, `採集知識水晶：${q.word}`);
            showKohakuLine(`小狐：「讚喔！採集到「${q.word}（${q.answer}）」＋ 🪙 40 金幣！」`);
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
        if (ab) ab.innerHTML = `<span>🐉</span><span>深淵魔王 (${getRealAbyssBossWords().length})</span>`;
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
        entities = []; combatState = null; subPanel = ''; keys = {}; joyVec = { x: 0, z: 0 };
    }

    function open(initialFocus = '') {
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        if (global.LZHTelemetry) global.LZHTelemetry.track('world3d_enter', { focus: initialFocus || 'explore' });
        if (!canEnter3DWorld()) { renderGateOrDownload('web_only'); return; }
        // 若處於離線且尚未下載資源包，才提示下載；連線時直接無縫進入大世界
        const installed = !global.LZHOfflineResources || global.LZHOfflineResources.isPackInstalled('world-3d-pack');
        if (!installed && typeof navigator !== 'undefined' && navigator.onLine === false) {
            renderGateOrDownload('need_pack');
            return;
        }
        if (!save.pickedStarter) { renderStarterPicker(); return; }
        bootWorldView(initialFocus);
    }

    function close() {
        disposeThree();
        const el = document.getElementById(MODAL_ID);
        if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    }

    global.LZHWorld3D = { open, close };
})(typeof window !== 'undefined' ? window : globalThis);

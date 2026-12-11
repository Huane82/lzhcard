/**
 * LZHCard v16.0.0 — 極簡純白透明圖示 3D HUD、狐安嚮導選單、高／中／低畫質與祈願武庫介面 (js/world3d/hud-ui.js)
 * 嚴格遵守：
 *  1. 零 Emoji，所有操作按鈕統一採單色線條 SVG 圖示（不含文字標籤）。
 *  2. 全部操作鈕採純白低不透明毛玻璃質感（極微克制高光點綴，絕不搶走 3D 畫面視覺焦點）。
 *  3. 左上角為派蒙式嚮導「狐安」選單（平時隱藏，點開才跳出），內含高／中／低三段即時畫質切換。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});

    const SVG = {
        menu: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01"/><path d="M9.5 14.5c1.5 1.2 3.5 1.2 5 0"/></svg>',
        star: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>',
        bag: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
        sword: '<svg class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>',
        swordSm: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/></svg>',
        dash: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/><path d="M3 8h6M3 16h5" opacity="0.65"/></svg>',
        jump: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/><path d="M8 19l4-4 4 4" opacity="0.55"/></svg>',
        skill: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 14.9 8.6 22 9.3 16.6 14 18.2 21 12 17.3 5.8 21 7.4 14 2 9.3 9.1 8.6 12 2"/></svg>',
        boss: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 6v6c0 5.5 3.8 9.7 8 10 4.2-.3 8-4.5 8-10V6l-8-4Z"/><path d="M9.5 11h.01M14.5 11h.01"/><path d="M9.5 15.5c1 .7 2 .7 2.5.7s1.5 0 2.5-.7"/></svg>',
        climb: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
        gear: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        coin: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10"/></svg>',
        gem: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l4 6-10 13L2 9Z"/></svg>',
        rotate: '<svg class="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>',
        user: '<svg class="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/></svg>',
        box: '<svg class="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
        book: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/></svg>',
        exam: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8"/><path d="M8 12h5"/><path d="m14.5 16.5 1.5 1.5 3-3"/></svg>',
        door: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'
    };

    const HUAN_MENU_LINES = [
        { zh: '嗷嗚！狐安報到～需要切換角色、調整高／中／低畫質，還是找紅蓮 悸火出來跑跑？', en: 'Yip! Hu-an here—switch characters, adjust quality, or bring Guren Kika out!', ja: 'こんっ！こあん参上〜キャラ切替や画質設定はいつでも言ってね！' },
        { zh: '北邊遺跡高台的深淵魔王藏著你的錯題本，點右上小盾就能瞬移挑戰！', en: 'The Abyss Boss up north guards your missed words—tap the shield icon to challenge!', ja: '北の高台にいる深淵ボスが苦手単語を守ってるよ！' },
        { zh: '現在點按衝刺有 0.38 秒無敵閃避和殘影，還能一邊奔跑一邊跳躍與自由揮劍！', en: 'Tap Dash for 0.38s i-frame evasion, run-jump smoothly, and swing freely anytime!', ja: 'ダッシュは無敵時間付き、走りながらのジャンプも自由自在だよ！' }
    ];

    // 統一純白高透明毛玻璃按鈕基底樣式（加上極細陰影外框提升亮面背景下的可視度）
    const GLASS_BTN_BASE =
        'backdrop-blur-md bg-white/16 hover:bg-white/26 active:scale-95 text-white border border-white/45 shadow-[0_4px_16px_rgba(15,23,42,0.28)] [&_svg]:drop-shadow-[0_1px_2px_rgba(15,23,42,0.55)] flex items-center justify-center cursor-pointer transition-all select-none';

    function renderWorldViewportMarkup(ctx) {
        const { ch, wp, abyssCount, worldStats, tr } = ctx;
        const charLabel = (ch.nameI18n && tr(ch.nameI18n['zh-TW'], ch.nameI18n.en, ch.nameI18n.ja)) || ch.name;

        return `
            <div class="relative w-full h-full overflow-hidden bg-sky-300 select-none" style="touch-action:none;">
                <div id="lzhW3dCanvasMount" class="w-full h-full"></div>

                <!-- 左上角：狐安選單圓鈕（純圖示）＋ 極簡純白透明角色狀態小膠囊 -->
                <div class="absolute top-3 left-3 flex items-center gap-2.5 z-10" style="padding-top:env(safe-area-inset-top,0px); padding-left:env(safe-area-inset-left,0px);">
                    <button type="button" id="lzhW3dPaimonMenuBtn" title="${tr('嚮導狐安與系統設定', 'Guide Hu-an & Settings', 'ガイドこあん・設定')}"
                        class="w-11 h-11 rounded-full ${GLASS_BTN_BASE} overflow-hidden p-0.5">
                        <img src="images/companions/fox_pet_happy.png" onerror="this.src='images/logo-fox.svg'" class="w-full h-full rounded-full object-cover opacity-95">
                    </button>
                    <div class="px-3.5 py-2 rounded-2xl bg-slate-900/24 backdrop-blur-md text-white border border-white/35 shadow-sm space-y-1 min-w-[144px]">
                        <div class="flex items-center justify-between gap-2 text-[11.5px] font-semibold tracking-tight">
                            <span id="lzhW3dCharLabel" class="truncate drop-shadow-sm">${charLabel}</span>
                            <span id="lzhW3dHpLabel" class="font-mono text-[10.5px] text-white/90">${worldStats.hp}</span>
                        </div>
                        <div class="h-1 rounded-full bg-white/20 overflow-hidden">
                            <div id="lzhW3dHpBar" class="h-full bg-white/90 transition-all" style="width:100%"></div>
                        </div>
                        <div id="lzhW3dWeaponLabel" class="text-[10px] text-white/80 truncate flex items-center gap-1.5">
                            <span class="inline-flex items-center gap-1">${SVG.swordSm}<span>${wp.name}</span></span>
                            <span class="opacity-45">·</span>
                            <span class="inline-flex items-center gap-0.5 font-mono">${SVG.coin}<span>${worldStats.coinsEarned}</span></span>
                        </div>
                    </div>
                </div>

                <!-- 右上角：純白透明圓形圖示鈕（考試大廳／圖書館／祈願／角色武器庫，零文字） -->
                <div class="absolute top-3 right-3 flex items-center gap-2 z-10" style="padding-top:env(safe-area-inset-top,0px); padding-right:env(safe-area-inset-right,0px);">
                    <button type="button" id="lzhW3dExamBtn" title="${tr('大世界考試試煉大廳', 'World Exam Trial Hall', 'ワールド試験ホール')}"
                        class="w-11 h-11 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.exam}
                    </button>
                    <button type="button" id="lzhW3dLibraryBtn" title="${tr('冒險者大圖書館（靠近自動開門走入）', 'Grand Library (Walk-In Doors)', '大図書館（自動ドアで入室）')}"
                        class="w-11 h-11 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.book}
                    </button>
                    <button type="button" id="lzhW3dWishBtn" title="${tr('星海祈願', 'Wish', '祈願')}"
                        class="w-11 h-11 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.star}
                    </button>
                    <button type="button" id="lzhW3dArmoryBtn" title="${tr('角色與武器庫', 'Characters & Armory', 'キャラ＆武器')}"
                        class="w-11 h-11 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.bag}
                    </button>
                </div>

                <!-- 短暫提示膠囊 -->
                <div id="lzhW3dNotice" class="hidden absolute top-16 left-1/2 -translate-x-1/2 max-w-[300px] px-4 py-1.5 rounded-full bg-white/22 backdrop-blur-md text-white text-[11px] font-semibold border border-white/35 shadow-sm pointer-events-none transition-opacity duration-300 z-10"></div>

                <!-- 原神風超簡約純白體力弧環（僅消耗時顯示，滿體力自動隱身） -->
                <div id="lzhW3dStaminaWrap" class="hidden absolute top-1/2 left-[57%] -translate-y-1/2 z-10 pointer-events-none flex items-center gap-1 bg-white/12 backdrop-blur-sm p-1 rounded-full border border-white/25">
                    <svg class="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3.2" />
                        <circle id="lzhW3dStaminaArc" cx="18" cy="18" r="14" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="87.96" stroke-dashoffset="0" />
                    </svg>
                    <span id="lzhW3dClimbBadge" class="hidden text-white pr-1">${SVG.climb}</span>
                </div>

                <!-- 靠近怪物、水晶、圖書館大門或館員櫃檯互動提示 -->
                <button type="button" id="lzhW3dPrompt" class="hidden absolute bottom-28 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-slate-900/55 backdrop-blur-md text-white text-xs font-bold border border-white/45 shadow-lg cursor-pointer z-10 hover:bg-slate-900/75 transition"></button>

                <!-- 左半螢幕：高透純白懸浮動態搖桿 -->
                <div id="lzhW3dJoyZone" class="absolute left-0 top-20 bottom-0 w-[46%] z-[8]" style="touch-action:none;">
                    <div id="lzhW3dJoyBase" class="absolute w-[120px] h-[120px] rounded-full bg-white/18 backdrop-blur-sm border border-white/55 shadow-[0_2px_12px_rgba(15,23,42,0.2)] flex items-center justify-center pointer-events-none transition-opacity duration-150" style="left:24px; bottom:24px; opacity:0.55;">
                        <div id="lzhW3dJoyKnob" class="w-12 h-12 rounded-full bg-white/80 border border-white shadow-[0_2px_8px_rgba(15,23,42,0.25)] pointer-events-none"></div>
                    </div>
                </div>

                <!-- 右下角：純圖示零文字、純白高透毛玻璃操作群 -->
                <div class="absolute bottom-5 right-5 flex items-end gap-3 z-10" style="padding-bottom:env(safe-area-inset-bottom,0px); padding-right:env(safe-area-inset-right,0px);">
                    <div class="flex flex-col items-end gap-2.5">
                        <div class="flex items-center gap-2.5">
                            <!-- 深淵魔王傳送鈕（純圖示＋右上極小數字徽章） -->
                            <button type="button" id="lzhW3dAbyssBtn" title="${tr('深淵魔王', 'Abyss Boss', '深淵ボス')}"
                                class="relative w-11 h-11 rounded-full ${GLASS_BTN_BASE}">
                                ${SVG.boss}
                                ${abyssCount > 0 ? `<span id="lzhW3dAbyssBadge" class="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500/85 text-white text-[9px] font-bold flex items-center justify-center">${abyssCount}</span>` : '<span id="lzhW3dAbyssBadge" class="hidden"></span>'}
                            </button>
                            <!-- 元素戰技（純圖示，就緒時僅細微淡緋框點綴） -->
                            <button type="button" id="lzhW3dSkillBtn" title="${ch.skillName || tr('元素戰技', 'Elemental Skill', '元素スキル')}"
                                class="relative w-[52px] h-[52px] rounded-full ${GLASS_BTN_BASE} border-rose-200/55">
                                ${SVG.skill}
                                <span id="lzhW3dSkillCdText" class="hidden absolute inset-0 rounded-full bg-black/45 text-[11px] font-mono font-bold flex items-center justify-center"></span>
                            </button>
                        </div>
                        <div class="flex items-center gap-3">
                            <!-- 點按無敵閃避／長按衝刺（純圖示，無敵幀亮起極簡白環） -->
                            <button type="button" id="lzhW3dSprintBtn" title="${tr('衝刺閃避（含無敵幀）', 'Dash (i-frames) / Sprint', '回避ダッシュ（無敵付き）')}"
                                class="w-[52px] h-[52px] rounded-full ${GLASS_BTN_BASE}">
                                ${SVG.dash}
                            </button>
                            <!-- 跳躍（純圖示，支持邊跑邊跳） -->
                            <button type="button" id="lzhW3dJumpBtn" title="${tr('跳躍', 'Jump', 'ジャンプ')}"
                                class="w-[52px] h-[52px] rounded-full ${GLASS_BTN_BASE}">
                                ${SVG.jump}
                            </button>
                        </div>
                    </div>
                    <!-- 普攻主鈕（純圖示，隨時可自由空揮三段連招） -->
                    <button type="button" id="lzhW3dAttackBtn" title="${tr('揮砍連招', 'Attack Combo', '通常攻撃')}"
                        class="w-[72px] h-[72px] rounded-full backdrop-blur-md bg-white/20 hover:bg-white/30 active:scale-95 text-white border-2 border-white/55 shadow-[0_6px_22px_rgba(15,23,42,0.28)] [&_svg]:drop-shadow-[0_1px_3px_rgba(15,23,42,0.55)] flex items-center justify-center cursor-pointer transition-all select-none">
                        ${SVG.sword}
                    </button>
                </div>

                <!-- 直向提示遮罩 -->
                <div id="lzhW3dPortraitOverlay" class="hidden absolute inset-0 z-25 bg-slate-950/85 backdrop-blur-md items-center justify-center p-6 text-white text-center">
                    <div class="max-w-xs space-y-4">
                        <div class="w-16 h-16 mx-auto rounded-2xl bg-white/10 text-white flex items-center justify-center animate-pulse">${SVG.rotate}</div>
                        <div class="text-lg font-extrabold">${tr('建議將裝置橫放遊玩', 'Rotate to Landscape', '横画面でのプレイがおすすめです')}</div>
                        <p class="text-xs text-slate-300 leading-relaxed">${tr('橫向視野更開闊，動態搖桿與無敵閃避、邊跑邊跳手感最流暢。', 'Wider 3D view with crisp twin-thumb controls.', '広い視野で快適に操作できます。')}</p>
                        <button type="button" id="lzhW3dContinuePortraitBtn" class="px-4 py-2 rounded-full bg-white/18 hover:bg-white/28 text-xs font-bold cursor-pointer">${tr('仍以直向繼續', 'Continue in Portrait', 'このまま縦画面で続ける')}</button>
                    </div>
                </div>

                <!-- 子面板 & 單字戰鬥視窗 -->
                <div id="lzhW3dSubOverlay" data-w3d-no-cam="1" class="hidden absolute inset-0 z-30 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"></div>
                <div id="lzhW3dCombatOverlay" data-w3d-no-cam="1" class="hidden absolute inset-0 z-20 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"></div>
            </div>
        `;
    }

    function renderSubOverlayHtml(ctx) {
        const {
            subPanel,
            save,
            CHAR_POOL,
            WEAPON_POOL,
            wallet,
            lastWishResults,
            canTrialKika,
            qualityNorm,
            volHtml,
            tr
        } = ctx;

        if (subPanel === 'settings') {
            const hLine = HUAN_MENU_LINES[Math.floor(Math.random() * HUAN_MENU_LINES.length)];
            const huanText = tr(hLine.zh, hLine.en, hLine.ja);
            const otherStarterId = save.starterCharId === 'traveler_male' ? 'traveler_female' : (save.starterCharId === 'traveler_female' ? 'traveler_male' : '');
            const quickChars = CHAR_POOL.filter((c) => {
                if (otherStarterId && c.id === otherStarterId) return false;
                return (Array.isArray(save.ownedChars) && save.ownedChars.includes(c.id)) || (c.id === 'kohaku_hanabi' && canTrialKika);
            });
            const examCombatOn = Boolean(save.examCombatMode);
            return `
                <div class="w-full max-w-2xl flex flex-col sm:flex-row items-center sm:items-end justify-center gap-4">
                    <div class="lzh-paimon-pop flex sm:flex-col items-center gap-3 sm:w-44 shrink-0 text-center">
                        <div class="w-24 h-24 sm:w-32 sm:h-32 flex items-center justify-center">
                            <img src="images/companions/fox_pet_happy_cutout.png" onerror="this.src='images/companions/fox_pet_happy.png'" alt="Hu-an" class="w-full h-full object-contain drop-shadow-2xl lzh-kohaku-breathe">
                        </div>
                        <div class="px-3.5 py-2.5 rounded-2xl bg-white/95 dark:bg-[#1C1C1E]/95 border border-white/25 text-slate-800 dark:text-slate-100 text-[11px] font-semibold leading-relaxed shadow-xl text-left sm:text-center">
                            <div class="text-[10px] font-extrabold text-[#007AFF] mb-0.5">${tr('嚮導・狐安', 'Guide · Hu-an', 'ガイド・こあん')}</div>
                            <div>${huanText}</div>
                        </div>
                    </div>

                    <div class="w-full max-w-md p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl max-h-[86vh] overflow-y-auto">
                        <div class="flex items-center justify-between">
                            <div class="text-base font-extrabold flex items-center gap-2">${SVG.gear}<span>${tr('大世界系統選單', 'World Menu', 'ワールド設定')}</span></div>
                            <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">${tr('繼續冒險', 'Resume', '冒険を再開')}</button>
                        </div>
                        <div class="space-y-2">
                            <div class="text-xs font-bold text-slate-500">${tr('已擁有角色切換（初始主角選定後永久鎖定）', 'Owned Characters (Starter Permanently Locked)', '所持キャラクター切替（初期キャラ固定）')}</div>
                            <div class="grid ${quickChars.length >= 3 ? 'grid-cols-3' : (quickChars.length === 2 ? 'grid-cols-2' : 'grid-cols-1')} gap-2">
                                ${quickChars.map((c) => {
                                    const active = save.equippedCharId === c.id;
                                    const isKika = c.id === 'kohaku_hanabi';
                                    const label = (c.nameI18n && tr(c.nameI18n['zh-TW'], c.nameI18n.en, c.nameI18n.ja)) || c.name;
                                    return `<button type="button" data-quick-char="${c.id}" class="py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer truncate ${active ? (isKika ? 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400' : 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]') : 'border-slate-200 dark:border-slate-700'}">${label}</button>`;
                                }).join('')}
                            </div>
                        </div>
                        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] space-y-2.5">
                            <div class="flex items-center justify-between gap-2">
                                <div>
                                    <div class="text-xs font-bold text-slate-900 dark:text-white">${tr('大世界考試模式', '3D World Exam Mode', 'ワールド試験モード')}</div>
                                    <div class="text-[10.5px] text-slate-500 dark:text-slate-400">${tr('開啟打怪連題考試（5 連題／魔王 10 連題），或前往試煉大廳', '5-question exam rounds on monsters (10 on Boss), or enter Exam Hall', '討伐時に連続試験モード（5問／ボス10問）を実行')}</div>
                                </div>
                                <button type="button" id="lzhW3dToggleExamCombatBtn" class="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${examCombatOn ? 'bg-[#007AFF] text-white' : 'bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200'}">
                                    ${examCombatOn ? tr('連題考試：開', 'Combo: ON', '連続試験：ON') : tr('連題考試：關', 'Combo: OFF', '連続試験：OFF')}
                                </button>
                            </div>
                            <button type="button" id="lzhW3dSubOpenExamHall" class="w-full py-2 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                                ${SVG.exam}<span>${tr('進入考試試煉大廳（自訂題型／限時）', 'Enter Exam Trial Hall (Custom / Timed)', '試験ホールへ入る（出題形式・制限時間）')}</span>
                            </button>
                        </div>
                        <div class="space-y-2">
                            <div class="text-xs font-bold text-slate-500">${tr('畫面品質（高／中／低即時切換）', 'Graphics Quality', '画質設定')}</div>
                            <div class="apple-segmented w-full grid grid-cols-3">
                                <button type="button" data-w3d-q="low" class="${qualityNorm === 'low' ? 'active' : ''} cursor-pointer">${tr('低（極速）', 'Low', '低（軽量）')}</button>
                                <button type="button" data-w3d-q="medium" class="${qualityNorm === 'medium' ? 'active' : ''} cursor-pointer">${tr('中（標準）', 'Medium', '中（標準）')}</button>
                                <button type="button" data-w3d-q="high" class="${qualityNorm === 'high' ? 'active' : ''} cursor-pointer">${tr('高（光影全開）', 'High', '高（最高）')}</button>
                            </div>
                        </div>
                        ${volHtml}
                        <div class="text-[11px] text-slate-500 dark:text-slate-400 p-2.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] leading-relaxed">
                            ${tr('操作：WASD / 左搖桿移動 · 雙指捏合／滾輪縮放視角 · Space 跳躍 · Shift 閃避 · J 三連斬 · E 元素戰技 · 靠近西側大圖書館自動開門直接走入 · 東側涼亭找考試官測驗', 'Controls: WASD/Joystick · Pinch/Wheel Zoom · Space Jump · Dash · J Combo · E Skill · Walk straight through the auto-opening Grand Library doors · Visit east pavilion for Exams', '操作：WASD/スティック移動・Space ジャンプ・Shift 回避・J 連撃・E スキル・西の大図書館は自動ドアでそのまま入室・東の試験ホールで単語試験')}
                        </div>
                        <div class="grid grid-cols-2 gap-2 pt-1">
                            <button type="button" id="lzhW3dSubGoArmory" class="py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">${SVG.bag}<span>${tr('角色與武器', 'Armory', '装備')}</span></button>
                            <button type="button" onclick="LZHWorld3D.close()" class="py-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer">${tr('離開大世界', 'Exit World', 'ワールドを終了')}</button>
                        </div>
                    </div>
                </div>
            `;
        }

        if (subPanel === 'wish') {
            const activePool = ctx.activeWishPool || 'limited';
            const isLimited = activePool === 'limited';
            const bannerImg = isLimited ? 'images/gacha/banner_limited_kika.jpg' : 'images/gacha/banner_standard_village.jpg';
            const orbImg = isLimited ? 'images/gacha/orb_crimson_bell.png' : 'images/gacha/orb_azure_bell.png';
            const orbName = isLimited ? tr('緋焰百面鈴', 'Crimson Bell', '緋炎百面鈴') : tr('湛藍百面鈴', 'Azure Bell', '湛藍百面鈴');
            const orbCount = isLimited ? (wallet.crimsonBells || 0) : (wallet.azureBells || 0);
            const curPity5 = isLimited ? (save.pityLimited5 || 0) : (save.pityStandard5 || 0);
            const guaranteedText = isLimited && save.guaranteedUpLimited
                ? tr('本次 5★ 必中 UP 紅蓮 悸火', 'Next 5★ Guaranteed: Guren Kika', '次回5★で紅蓮 悸火確定')
                : tr('第 74 抽起軟保底機率提升 · 第 90 抽硬保底', 'Soft pity 74+ · Hard pity 90', '74連以降確率上昇・90連天井');
            const pendingConv = ctx.pendingWishConvert || null;
            const showHist = Boolean(ctx.showWishHistory);
            const histFilter = ctx.wishHistoryFilter || 'all';
            const histPage = Math.max(1, Number(ctx.wishHistoryPage) || 1);
            const allHist = Array.isArray(save.wishHistory) ? save.wishHistory : [];
            const filteredHist = histFilter === 'all' ? allHist : allHist.filter((h) => h.pool === histFilter);
            const pageSize = 10;
            const totalPages = Math.max(1, Math.ceil(filteredHist.length / pageSize));
            const safePage = Math.min(totalPages, histPage);
            const pageSlice = filteredHist.slice((safePage - 1) * pageSize, safePage * pageSize);

            const histPanelHtml = `
                <div class="p-4 sm:p-5 rounded-2xl bg-[#0B1020]/90 border border-white/15 space-y-3">
                    <div class="flex items-center justify-between flex-wrap gap-2">
                        <div class="text-sm font-extrabold text-white">${tr(`祈願歷史紀錄（共 ${filteredHist.length} 筆）`, `Wish History (${filteredHist.length})`, `祈願履歴（全 ${filteredHist.length} 件）`)}</div>
                        <div class="flex items-center gap-1.5">
                            <button type="button" data-hist-filter="all" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${histFilter === 'all' ? 'bg-white text-slate-950' : 'bg-white/10 text-slate-300'}">${tr('全部', 'All', 'すべて')}</button>
                            <button type="button" data-hist-filter="limited" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${histFilter === 'limited' ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'}">${tr('限定池', 'Limited', '限定')}</button>
                            <button type="button" data-hist-filter="standard" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${histFilter === 'standard' ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-300'}">${tr('常駐池', 'Standard', '恒常')}</button>
                            <button type="button" id="lzhW3dHistCloseBtn" class="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-bold cursor-pointer">${tr('返回祈願', 'Back to Banner', '戻る')}</button>
                        </div>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left text-xs">
                            <thead>
                                <tr class="text-slate-400 border-b border-white/10">
                                    <th class="py-2 pr-2">${tr('星級', 'Rarity', 'レア度')}</th>
                                    <th class="py-2 pr-2">${tr('名稱', 'Item', '名称')}</th>
                                    <th class="py-2 pr-2">${tr('卡池', 'Banner', 'ガチャ')}</th>
                                    <th class="py-2">${tr('祈願時間', 'Time', '時刻')}</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-white/8">
                                ${pageSlice.length > 0 ? pageSlice.map((row) => {
                                    const colCls = row.rarity === 5 ? 'text-amber-300 font-extrabold' : (row.rarity === 4 ? 'text-purple-300 font-bold' : 'text-sky-200');
                                    const poolLabel = row.pool === 'limited' ? tr('緋焰限定 UP', 'Limited UP', '限定PU') : tr('櫻風常駐池', 'Standard', '恒常');
                                    const dtStr = row.ts ? new Date(row.ts).toLocaleString() : '-';
                                    return `
                                        <tr>
                                            <td class="py-2 pr-2 ${colCls}">${'★'.repeat(row.rarity)}</td>
                                            <td class="py-2 pr-2 ${colCls}">${row.name}</td>
                                            <td class="py-2 pr-2 text-slate-300">${poolLabel}</td>
                                            <td class="py-2 text-slate-400 font-mono text-[11px]">${dtStr}</td>
                                        </tr>
                                    `;
                                }).join('') : `<tr><td colspan="4" class="py-8 text-center text-slate-400">${tr('尚無祈願紀錄，快去試試手氣吧！', 'No wish records yet.', 'まだ祈願履歴がありません。')}</td></tr>`}
                            </tbody>
                        </table>
                    </div>
                    <div class="flex items-center justify-between pt-1 text-xs">
                        <button type="button" data-hist-page="${Math.max(1, safePage - 1)}" ${safePage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-white/10 text-white disabled:opacity-40 cursor-pointer">${tr('上一頁', 'Prev', '前へ')}</button>
                        <span class="text-slate-300 font-mono">${safePage} / ${totalPages}</span>
                        <button type="button" data-hist-page="${Math.min(totalPages, safePage + 1)}" ${safePage >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-white/10 text-white disabled:opacity-40 cursor-pointer">${tr('下一頁', 'Next', '次へ')}</button>
                    </div>
                </div>
            `;

            return `
                <div class="w-full max-w-4xl p-4 sm:p-5 rounded-3xl bg-[#0D1323]/96 text-white border border-white/15 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="flex items-center gap-2.5">
                            <div class="w-9 h-9 rounded-2xl ${isLimited ? 'bg-rose-500/20 text-rose-300' : 'bg-sky-500/20 text-sky-300'} flex items-center justify-center">${SVG.star}</div>
                            <div>
                                <div class="text-base font-extrabold tracking-tight">${tr('星海祈願殿堂', 'Starlight Wish Hall', '星海祈願ホール')}</div>
                                <div class="text-[11px] text-slate-300">${guaranteedText} · ${tr(`保底進度 ${curPity5}/90`, `Pity ${curPity5}/90`, `天井 ${curPity5}/90`)}</div>
                            </div>
                        </div>
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="px-2.5 py-1 rounded-xl bg-white/10 text-sky-200 text-xs font-bold">${tr('次亞石', 'Ciya', 'シア石')}: ${(wallet.ciyaStones || 0).toLocaleString()}</span>
                            <span class="px-2.5 py-1 rounded-xl ${isLimited ? 'bg-rose-500/20 text-rose-200' : 'bg-sky-500/20 text-sky-200'} text-xs font-bold inline-flex items-center gap-1.5">
                                <img src="${orbImg}" alt="bell" class="w-4 h-4 object-contain">
                                <span>${orbName}: ${orbCount}</span>
                            </span>
                            <span class="px-2.5 py-1 rounded-xl bg-purple-500/20 text-purple-200 text-[11px] font-bold">${tr('面影露', 'Dew', '面影露')}: ${wallet.omokageDew || 0}</span>
                            <span class="px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-200 text-[11px] font-bold">${tr('碎片', 'Shards', '欠片')}: ${wallet.bellShards || 0}</span>
                            <button type="button" id="lzhW3dOpenBellShopBtn" class="px-3 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold cursor-pointer">${tr('兌換百面鈴', 'Exchange', '交換所')}</button>
                            <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">${tr('返回', 'Back', '戻る')}</button>
                        </div>
                    </div>

                    ${showHist ? histPanelHtml : `
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                            <div class="md:col-span-3 flex md:flex-col gap-2">
                                <button type="button" data-wish-pool="limited" class="flex-1 p-3 rounded-2xl border text-left transition cursor-pointer ${isLimited ? 'bg-rose-500/20 border-rose-400 shadow-lg' : 'bg-white/5 border-white/10 hover:bg-white/10'}">
                                    <div class="flex items-center gap-2">
                                        <img src="images/gacha/orb_crimson_bell.png" class="w-7 h-7 object-contain shrink-0">
                                        <div class="min-w-0">
                                            <div class="text-xs font-extrabold text-rose-200 truncate">${tr('緋焰花舞 UP', 'Guren Kika UP', '紅蓮 悸火 PU')}</div>
                                            <div class="text-[10px] text-slate-300 truncate">${tr('限定角色活動祈願', 'Limited Event Wish', '限定イベント祈願')}</div>
                                        </div>
                                    </div>
                                </button>
                                <button type="button" data-wish-pool="standard" class="flex-1 p-3 rounded-2xl border text-left transition cursor-pointer ${!isLimited ? 'bg-sky-500/20 border-sky-400 shadow-lg' : 'bg-white/5 border-white/10 hover:bg-white/10'}">
                                    <div class="flex items-center gap-2">
                                        <img src="images/gacha/orb_azure_bell.png" class="w-7 h-7 object-contain shrink-0">
                                        <div class="min-w-0">
                                            <div class="text-xs font-extrabold text-sky-200 truncate">${tr('櫻風狐社常駐', 'Shrine Standard', '恒常・桜風狐社')}</div>
                                            <div class="text-[10px] text-slate-300 truncate">${tr('常駐夥伴與武器', 'Standard Pool', '恒常キャラ＆武器')}</div>
                                        </div>
                                    </div>
                                </button>
                            </div>

                            <div class="md:col-span-9 space-y-3">
                                <div class="relative rounded-2xl overflow-hidden border border-white/15 aspect-[16/9] bg-slate-950 shadow-xl">
                                    <img src="${bannerImg}" alt="gacha banner" class="w-full h-full object-cover">
                                    <div class="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/45 to-transparent flex flex-col justify-between p-4 sm:p-5">
                                        <div class="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full text-[10px] font-extrabold ${isLimited ? 'bg-rose-500/90 text-white' : 'bg-sky-500/90 text-white'}">
                                            ${isLimited ? tr('限定機率 UP · 5★ 紅蓮 悸火', 'Rate UP · 5★ Guren Kika', '確率UP・5★ 紅蓮 悸火') : tr('常駐祈願 · 5★ 星海聖女與神兵', 'Standard Wish · 5★ Companions', '恒常祈願・仲間と神兵')}
                                        </div>
                                        <div class="max-w-xs space-y-1.5">
                                            <h3 class="text-lg sm:text-xl font-black tracking-tight text-white drop-shadow">${isLimited ? tr('紅蓮 悸火・五芒花火舞', 'Guren Kika · Crimson Hanabi', '紅蓮 悸火・五芒花火舞') : tr('櫻風狐社・常駐百景', 'Sakura Fox Shrine · Standard', '桜風狐社・恒常百景')}</h3>
                                            <p class="text-[11px] text-slate-200 leading-relaxed">${isLimited ? tr('消費緋焰百面鈴進行祈願。5★ 含 50% 大保底機制，第 90 抽必出 5★；4★／5★ 重複轉換「百面鈴的碎片」。', 'Uses Crimson Bells. 50/50 UP guarantee at 90 hard pity; duplicates award Bell Shards.', '緋炎百面鈴を使用。90連天井＆ピックアップ確定機能付き。') : tr('消費湛藍百面鈴探索異世界夥伴與神兵。每次 3★ 回饋 15 面影露，可至商店兌換獎勵。', 'Uses Azure Bells to summon standard companions & weapons. 3★ returns +15 Omokage Dew.', '湛藍百面鈴を使用。3★毎に面影の露+15獲得。')}</p>
                                        </div>
                                    </div>
                                </div>

                                ${pendingConv ? `
                                    <div class="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-between gap-3 flex-wrap">
                                        <div class="text-xs text-amber-100">
                                            <span class="font-extrabold">${orbName}</span> ${tr(`尚缺 ${pendingConv.shortfall} 顆，是否花費`, `short by ${pendingConv.shortfall}; convert`, `が ${pendingConv.shortfall} 個不足しています。`)} <span class="font-extrabold text-amber-300">${pendingConv.ciyaCost.toLocaleString()} ${tr('次亞石', 'Ciya Stones', 'シア石')}</span> ${tr('自動兌換並立刻祈願？', 'and wish immediately?', 'で即時交換して祈願しますか？')}
                                        </div>
                                        <div class="flex items-center gap-2">
                                            <button type="button" id="lzhW3dConfirmConvertBtn" class="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer">${tr('確認兌換並祈願', 'Convert & Wish', '交換して祈願')}</button>
                                            <button type="button" id="lzhW3dCancelConvertBtn" class="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-bold cursor-pointer">${tr('取消', 'Cancel', 'キャンセル')}</button>
                                        </div>
                                    </div>
                                ` : ''}

                                ${lastWishResults ? `
                                    <div class="p-4 rounded-2xl bg-white/8 border border-amber-400/40 space-y-2">
                                        <div class="flex items-center justify-between flex-wrap gap-2">
                                            <div class="text-xs font-extrabold text-amber-300">${tr(`本次祈願結果（共 ${lastWishResults.length} 抽）`, `Wish Results (${lastWishResults.length})`, `祈願結果（${lastWishResults.length}回）`)}</div>
                                            <div class="text-[11px] font-bold text-slate-200">
                                                ${ctx.lastByproducts ? `${ctx.lastByproducts.dew ? `+${ctx.lastByproducts.dew} ${tr('面影露', 'Dew', '面影露')} ` : ''}${ctx.lastByproducts.shards ? `+${ctx.lastByproducts.shards} ${tr('碎片', 'Shards', '欠片')}` : ''}` : ''}
                                            </div>
                                        </div>
                                        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                            ${lastWishResults.map((r) => `
                                                <div class="p-2 rounded-xl text-center border ${r.rarity === 5 ? 'bg-amber-500/25 border-amber-400 text-amber-200' : r.rarity === 4 ? 'bg-purple-500/25 border-purple-400 text-purple-200' : 'bg-white/5 border-white/10 text-slate-300'}">
                                                    <div class="text-[10px] font-black">${'★'.repeat(r.rarity)}</div>
                                                    <div class="text-[11px] font-bold truncate mt-0.5">${r.item.name}</div>
                                                    ${r.isNew ? '<div class="text-[9px] text-emerald-300 font-bold">NEW</div>' : (r.shardBonus ? `<div class="text-[9px] text-amber-300 font-bold">+${r.shardBonus} ${tr('碎片', 'Shard', '欠片')}</div>` : '')}
                                                </div>
                                            `).join('')}
                                        </div>
                                    </div>
                                ` : ''}

                                <div class="flex items-center justify-between gap-2 flex-wrap">
                                    <button type="button" id="lzhW3dHistOpenBtn" class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">${tr(`抽獎歷史紀錄 (${allHist.length})`, `History (${allHist.length})`, `祈願履歴 (${allHist.length})`)}</button>
                                    <div class="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                                        <button type="button" data-wish="${activePool}:1" class="px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
                                            <img src="${orbImg}" class="w-4 h-4 object-contain">
                                            <span>${tr('祈願 ×1', 'Wish ×1', '1回祈願')}</span>
                                        </button>
                                        <button type="button" data-wish="${activePool}:10" class="px-5 py-2.5 rounded-xl ${isLimited ? 'bg-rose-600 hover:bg-rose-500' : 'bg-[#007AFF] hover:bg-[#0066D6]'} text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer">
                                            <img src="${orbImg}" class="w-4 h-4 object-contain">
                                            <span>${tr('祈願 ×10', 'Wish ×10', '10回祈願')}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `}
                </div>
            `;
        }

        const expBooks = ctx.expBooks || 0;
        const weaponOres = ctx.weaponOres || 0;
        const otherStarterId = save.starterCharId === 'traveler_male' ? 'traveler_female' : (save.starterCharId === 'traveler_female' ? 'traveler_male' : '');
        const visibleChars = CHAR_POOL.filter((c) => !otherStarterId || c.id !== otherStarterId);
        return `
            <div class="w-full max-w-2xl p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                <div class="flex items-center justify-between flex-wrap gap-2">
                    <div class="text-base font-extrabold flex items-center gap-2">${SVG.bag}<span>${tr('可操控 3D 角色與武器庫', '3D Characters & Armory', '3Dキャラクター＆武器')}</span></div>
                    <div class="flex items-center gap-2 text-[11px] font-bold">
                        <span class="px-2.5 py-1 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300">${tr('金幣', 'Coins', 'コイン')}: ${wallet.coins.toLocaleString()}</span>
                        <span class="px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">${tr('角色經驗書', 'EXP Tome', '経験値書')}: ${expBooks}</span>
                        <span class="px-2.5 py-1 rounded-lg bg-sky-500/12 text-sky-700 dark:text-sky-300">${tr('精鍛石', 'Ore', '鍛造鉱石')}: ${weaponOres}</span>
                        <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">${tr('返回', 'Back', '戻る')}</button>
                    </div>
                </div>
                <div class="space-y-2">
                    <div class="text-xs font-bold text-slate-500">${tr('3D 角色清單（金幣＋經驗書升級 · 點選上場）', '3D Characters (Upgrade with Coins + EXP Tomes)', '3Dキャラクター')}</div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        ${visibleChars.map((c) => {
                            const owned = save.ownedChars.includes(c.id) || (c.id === 'kohaku_hanabi' && canTrialKika);
                            const eq = save.equippedCharId === c.id;
                            const lv = (save.charLevels && save.charLevels[c.id]) || 1;
                            const upCoin = lv * 200;
                            const upMat = 1 + Math.floor(lv / 3);
                            const effectiveAtk = (c.atkBonus * (1 + (lv - 1) * 0.06)).toFixed(2);
                            return `
                                <div class="p-3 rounded-2xl border transition ${eq ? 'border-[#007AFF] bg-[#007AFF]/10' : owned ? 'border-slate-200 dark:border-slate-700' : 'border-slate-200/50 dark:border-slate-800 opacity-50'}">
                                    <button type="button" data-eq-char="${c.id}" ${owned ? '' : 'disabled'} class="w-full text-left cursor-pointer disabled:cursor-not-allowed">
                                        <div class="flex items-center justify-between text-xs font-bold">
                                            <span>${c.name} <span class="text-[#007AFF] font-mono">Lv.${lv}</span></span>
                                            <span class="text-amber-500">${'★'.repeat(c.rarity)}</span>
                                        </div>
                                        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${c.element} · ATK ×${effectiveAtk} · ${eq ? tr('上場中', 'Active', '出撃中') : owned ? tr('點擊切換', 'Select', '切替') : tr('祈願解鎖', 'Wish to Unlock', '祈願で解放')}</div>
                                    </button>
                                    ${owned && lv < 90 ? `
                                        <button type="button" data-up-char="${c.id}" class="mt-2 w-full py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-[11px] font-bold transition cursor-pointer">
                                            ${tr(`升級 (${upCoin} 金幣 + ${upMat} 經驗書)`, `Level Up (${upCoin} Coins + ${upMat} Tome)`, `強化 (${upCoin} コイン + ${upMat} 冊)`)}
                                        </button>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
                <div class="space-y-2">
                    <div class="text-xs font-bold text-slate-500">${tr('3D 武器裝備（金幣＋武器精鍛石強化）', '3D Weapons (Forge with Coins + Ore)', '3D武器')}</div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        ${WEAPON_POOL.map((w) => {
                            const owned = save.ownedWeapons.includes(w.id);
                            const eq = save.equippedWeaponId === w.id;
                            const lv = (save.weaponLevels && save.weaponLevels[w.id]) || 1;
                            const upCoin = lv * 180;
                            const upOre = 1 + Math.floor(lv / 3);
                            const effectiveAdd = w.atkAdd + (lv - 1) * 3;
                            return `
                                <div class="p-3 rounded-2xl border transition ${eq ? 'border-[#007AFF] bg-[#007AFF]/10' : owned ? 'border-slate-200 dark:border-slate-700' : 'border-slate-200/50 dark:border-slate-800 opacity-50'}">
                                    <button type="button" data-eq-wp="${w.id}" ${owned ? '' : 'disabled'} class="w-full text-left cursor-pointer disabled:cursor-not-allowed">
                                        <div class="flex items-center justify-between text-xs font-bold">
                                            <span class="inline-flex items-center gap-1.5">${SVG.swordSm}<span>${w.name} <span class="text-[#007AFF] font-mono">Lv.${lv}</span></span></span>
                                            <span class="text-amber-500">${'★'.repeat(w.rarity)}</span>
                                        </div>
                                        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">ATK +${effectiveAdd} · ${eq ? tr('裝備中', 'Equipped', '装備中') : owned ? tr('點擊裝備', 'Equip', '装備') : tr('祈願解鎖', 'Wish to Unlock', '祈願で解放')}</div>
                                    </button>
                                    ${owned && lv < 90 ? `
                                        <button type="button" data-up-wp="${w.id}" class="mt-2 w-full py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-[11px] font-bold transition cursor-pointer">
                                            ${tr(`強化 (${upCoin} 金幣 + ${upOre} 精鍛石)`, `Forge (${upCoin} Coins + ${upOre} Ore)`, `鍛造 (${upCoin} コイン + ${upOre} 石)`)}
                                        </button>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    MODS.HudUI = {
        SVG,
        renderWorldViewportMarkup,
        renderSubOverlayHtml
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v18.0.0 — 原創深曜黑玻璃 3D HUD、即時雷達小地圖、狐安拉出式左側選單與祈願介面
 * (js/world3d/hud-ui.js)
 * 嚴格遵守：
 *  1. 零 Emoji，所有操作按鈕統一採單色線條 SVG 圖示。
 *  2. 原創深曜黑玻璃 (#0B0E17 / #141926) ＋ 蘋果系統冷藍 (#0A84FF) ＋ 銀白極細邊框，拒絕抄襲原神象牙色。
 *  3. 左上角為即時雷達小地圖（點擊展開全螢幕互動世界地圖）＋ 狐安選單圓鈕（點擊後狐安親自將暗黑面板拉出）。
 *  4. 移除右上角與右下角傳送按鈕（全部收納至互動世界地圖）；右側角色頭像去除不透明圓框背景。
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
        climb: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
        gear: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        coin: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10"/></svg>',
        rotate: '<svg class="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>',
        user: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/></svg>',
        book: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/></svg>',
        exam: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8"/><path d="M8 12h5"/><path d="m14.5 16.5 1.5 1.5 3-3"/></svg>',
        stone: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 19 8 16 21 8 21 5 8 12 2"/><path d="M12 2v19"/></svg>',
        door: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
        party: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        back: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
        map: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>',
        mail: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>',
        flame: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c2.8 4 6 7 6 11a6 6 0 1 1-12 0c0-3 2-5.5 3.5-7.5.5 2 1.8 2.5 2.5-3.5z"/></svg>',
        gift: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>',
        trophy: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
        crown: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m2 18 2-10 5 4 3-7 3 7 5-4 2 10H2z"/></svg>',
        edit: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>'
    };

    const HUAN_MENU_LINES = [
        { zh: '嗷嗚！狐安幫你把暗曜面板拉出來啦～想看世界地圖、收信還是試試營火烹飪？', en: 'Yip! Hu-an pulled open the Obsidian panel—check the World Map, Mailbox, or Cooking!', ja: 'こんっ！こあんがパネルを引き出したよ〜マップやメール、料理もここからどうぞ！' },
        { zh: '現在打怪直接爽快動作連招，單字會幫你做出高品質美味料理，也能領每日補給喔！', en: 'Combat is pure action now! Use vocabulary to craft Delicious dishes and claim daily supplies!', ja: '戦闘は爽快アクション！単語力は料理や毎日補給、世界突破試験で発揮してね！' },
        { zh: '只要準備好突破世界等級，隨時來試煉神殿找狐安主考官，我會動用一點秘密權能幫你喔！', en: 'Ready to raise your World Level? Visit Examiner Hu-an at the Sanctum anytime!', ja: '世界ランク突破の準備ができたら、いつでも試験官こあんを呼んでね！' }
    ];

    function ensureHudStyles() {
        if (typeof document === 'undefined' || document.getElementById('lzhW3dHudV18Styles')) return;
        const st = document.createElement('style');
        st.id = 'lzhW3dHudV18Styles';
        st.textContent = `
            @keyframes lzhHuanPullDrawer {
                0% { transform: translateX(-105%); opacity: 0.25; }
                72% { transform: translateX(6px); opacity: 1; }
                100% { transform: translateX(0); opacity: 1; }
            }
            @keyframes lzhHuanPullFox {
                0% { transform: translate(-280px, 14px) scale(0.86) rotate(-10deg); opacity: 0; }
                30% { opacity: 1; }
                70% { transform: translate(12px, -6px) scale(1.04) rotate(5deg); opacity: 1; }
                100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; }
            }
            @keyframes lzhDmgPop {
                0% { transform: translate(-50%, 0) scale(0.75); opacity: 0; }
                18% { transform: translate(-50%, -14px) scale(1.12); opacity: 1; }
                100% { transform: translate(-50%, -56px) scale(0.95); opacity: 0; }
            }
            .lzh-huan-drawer-enter {
                animation: lzhHuanPullDrawer 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .lzh-huan-fox-pull {
                animation: lzhHuanPullFox 0.56s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .lzh-dmg-float {
                animation: lzhDmgPop 0.92s cubic-bezier(0.16, 1, 0.3, 1) forwards;
            }
        `;
        document.head.appendChild(st);
    }

    const GLASS_BTN_BASE =
        'backdrop-blur-md bg-[#0B0E17]/55 hover:bg-[#141926]/80 active:scale-95 text-white border border-white/25 shadow-[0_4px_16px_rgba(0,0,0,0.38)] [&_svg]:drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] flex items-center justify-center cursor-pointer transition-all select-none';

    /**
     * 右側極簡出戰隊伍速切列（嚴格去除頭像不透明圓底背景，呈現透明去背浮空質感）
     */
    const HUD_CUTOUT_MAP = {
        traveler_male: 'images/world3d/lanyan_hud_cutout.png',
        traveler_female: 'images/world3d/baiying_hud_cutout.png',
        kohaku_hanabi: 'images/world3d/kika_hud_cutout.png'
    };

    function renderPartyQuickRailHtml(partyMembers, activeCharId, tr) {
        if (!Array.isArray(partyMembers) || partyMembers.length === 0) return '';
        const wd = MODS.WorldData;
        return partyMembers.slice(0, 4).map((c, idx) => {
            const active = c.id === activeCharId;
            const prof = wd ? wd.getCharacterProfile(c.id) : null;
            const label = (c.nameI18n && tr(c.nameI18n['zh-TW'], c.nameI18n.en, c.nameI18n.ja)) || c.name;
            const cutoutUrl = HUD_CUTOUT_MAP[c.id] || prof?.portrait || '';
            const thumb = cutoutUrl
                ? `<img src="${cutoutUrl}" alt="" class="w-full h-full object-contain object-top" style="filter:drop-shadow(0 3px 8px rgba(0,0,0,0.72));">`
                : `<span class="text-xs font-extrabold text-white drop-shadow">${String(label).slice(0, 1)}</span>`;
            return `
                <button type="button" data-hud-party-char="${c.id}"
                    class="group flex items-center justify-end gap-2 pl-2.5 pr-1 py-0.5 rounded-l-full transition cursor-pointer ${active ? 'bg-gradient-to-l from-[#0A84FF]/35 via-[#0A84FF]/15 to-transparent' : 'hover:bg-white/10'}">
                    <div class="text-right min-w-[62px]">
                        <div class="text-[11px] font-bold leading-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] ${active ? 'text-white' : 'text-white/80'}">${label}</div>
                        <div class="mt-0.5 w-14 h-1 rounded-full bg-black/45 overflow-hidden ml-auto">
                            <div class="h-full ${active ? 'bg-[#38BDF8]' : 'bg-emerald-400/85'}" style="width:100%"></div>
                        </div>
                    </div>
                    <div class="relative w-12 h-12 shrink-0 bg-transparent flex items-center justify-center overflow-visible ${active ? 'scale-110' : 'opacity-90 group-hover:opacity-100'} transition-transform">
                        ${thumb}
                    </div>
                    <span class="w-4 h-4 rounded text-[9.5px] font-mono font-bold flex items-center justify-center ${active ? 'bg-[#0A84FF] text-white shadow' : 'bg-[#0B0E17]/75 text-white/80 border border-white/20'}">${idx + 1}</span>
                </button>
            `;
        }).join('');
    }

    function renderWorldViewportMarkup(ctx) {
        ensureHudStyles();
        const { ch, worldStats, partyMembers, tr, save } = ctx;
        const ws = MODS.WorldSystems;
        const meta = ws ? ws.getPlayerCardMeta(save) : { numericUid: '800000001' };
        const unreadMail = ws ? ws.getUnreadMailCount() : 0;
        const waypoints = ws ? ws.MAP_WAYPOINTS : [];
        const charLv = Math.max(1, Number((save && save.charLevels && save.charLevels[ch.id]) || 1));
        const hpCur = Math.max(0, Math.round(Number(worldStats.hp) || 0));
        const hpMax = Math.max(1, Math.round(Number(worldStats.maxHp) || 120));
        const hpPct = Math.max(0, Math.min(100, Math.round((hpCur / hpMax) * 100)));

        return `
            <div class="relative w-full h-full overflow-hidden bg-[#0B0E17] select-none" style="touch-action:none;">
                <div id="lzhW3dCanvasMount" class="w-full h-full"></div>

                <!-- 受擊邊緣暗紅閃爍視覺回饋層（怪物反擊命中時短暫脈動） -->
                <div id="lzhW3dDamageFlash" class="pointer-events-none absolute inset-0 z-[11] opacity-0 transition-opacity duration-200" style="box-shadow: inset 0 0 90px 24px rgba(244,63,94,0.68);"></div>

                <!-- 動作 RPG 即時飄浮傷害數字與掉落提示層 -->
                <div id="lzhW3dFloatDmgLayer" class="pointer-events-none absolute inset-0 z-[12] overflow-hidden"></div>

                <!-- 左上角：獨立分離「狐安選單鈕」與「圓形雷達小地圖」（完全不重疊，且不顯示屬性面板） -->
                <div class="absolute top-3 left-3 flex flex-col items-start gap-2 z-10" style="padding-top:env(safe-area-inset-top,0px); padding-left:env(safe-area-inset-left,0px);">
                    <div class="flex items-start gap-3">
                        <!-- 狐安選單圓鈕（獨立置於小地圖左側，零重疊） -->
                        <button type="button" id="lzhW3dPaimonMenuBtn" title="${tr('開啟狐安主選單 (Esc)', 'Open Hu-an Menu (Esc)', 'こあんメニューを開く (Esc)')}"
                            class="w-11 h-11 mt-1 rounded-full bg-[#141926]/95 border-2 border-[#0A84FF]/85 hover:border-white shadow-[0_6px_18px_rgba(0,0,0,0.48)] overflow-hidden p-0.5 cursor-pointer transition active:scale-95 shrink-0">
                            <img src="images/companions/fox_pet_happy.png" onerror="this.src='images/logo-fox.svg'" class="w-full h-full rounded-full object-cover">
                        </button>
                        <!-- 圓形互動雷達小地圖（獨立置於右側，點擊展開全螢幕世界地圖） -->
                        <button type="button" id="lzhW3dMiniMapBtn" title="${tr('點擊開啟世界地圖與傳送 (M)', 'Open World Map & Teleport (M)', 'ワールドマップ・ワープを開く (M)')}"
                            class="relative w-20 h-20 rounded-full bg-[#0B0E17]/80 backdrop-blur-md border-2 border-white/30 hover:border-[#0A84FF] shadow-[0_6px_22px_rgba(0,0,0,0.5)] overflow-hidden cursor-pointer transition group shrink-0">
                            <svg class="absolute inset-0 w-full h-full opacity-55 pointer-events-none" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="32" fill="none" stroke="#38BDF8" stroke-width="0.8" stroke-dasharray="3 3"/>
                                <path d="M50 66 L50 18 M50 66 L28 54 M50 66 L68 58 M50 45 L35 32" stroke="rgba(255,255,255,0.28)" stroke-width="1.2" fill="none"/>
                                ${waypoints.map((w) => `<circle cx="${w.mapX}" cy="${w.mapY}" r="2.8" fill="${w.color}"/>`).join('')}
                            </svg>
                            <div id="lzhW3dMiniMapPlayer" class="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0A84FF] border border-white shadow-[0_0_8px_#0A84FF]" style="left:50%;top:66%;"></div>
                            <span class="absolute bottom-1 inset-x-0 text-center text-[8px] font-bold text-white/75 tracking-wider pointer-events-none">${tr('地圖', 'MAP', '地図')}</span>
                        </button>
                    </div>
                    <div id="lzhW3dFoodBuffBar" class="flex flex-wrap gap-1 empty:hidden"></div>
                </div>

                <!-- 右上角：極簡暗黑毛玻璃功能鈕（已全面移除傳送鈕！僅留信箱／每日補給／烹飪／祈願／角色） -->
                <div class="absolute top-3 right-3 flex items-center gap-2 z-10" style="padding-top:env(safe-area-inset-top,0px); padding-right:env(safe-area-inset-right,0px);">
                    <button type="button" id="lzhW3dMailHudBtn" title="${tr('大世界信箱', 'Mailbox', 'メール')}"
                        class="relative w-10 h-10 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.mail}
                        <span id="lzhW3dMailDot" class="${unreadMail > 0 ? '' : 'hidden'} absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#0A84FF] ring-2 ring-[#0B0E17]"></span>
                    </button>
                    <button type="button" id="lzhW3dSupplyHudBtn" title="${tr('每日單字補給', 'Daily Word Supplies', '毎日単語補給')}"
                        class="w-10 h-10 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.gift}
                    </button>
                    <button type="button" id="lzhW3dCookHudBtn" title="${tr('星火烹飪料理', 'Starfire Cooking', '料理')}"
                        class="w-10 h-10 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.flame}
                    </button>
                    <button type="button" id="lzhW3dWishBtn" title="${tr('星海祈願', 'Wish', '祈願')}"
                        class="w-10 h-10 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.star}
                    </button>
                    <button type="button" id="lzhW3dArmoryBtn" title="${tr('角色詳情・量子鎧・重構率', 'Character Details', 'キャラクター')}"
                        class="w-10 h-10 rounded-full ${GLASS_BTN_BASE}">
                        ${SVG.user}
                    </button>
                </div>

                <!-- 右側出戰隊伍速切列（透明去背質感，無暗色圓底框） -->
                <div id="lzhW3dPartyRail" class="absolute right-2.5 top-[46%] -translate-y-1/2 z-10 flex flex-col items-end gap-1.5" style="padding-right:env(safe-area-inset-right,0px);">
                    ${renderPartyQuickRailHtml(partyMembers || [ch], ch.id, tr)}
                </div>

                <!-- 短暫提示膠囊 -->
                <div id="lzhW3dNotice" class="hidden absolute top-16 left-1/2 -translate-x-1/2 max-w-[340px] px-4 py-1.5 rounded-full bg-[#0B0E17]/85 backdrop-blur-md text-white text-[11px] font-semibold border border-white/20 shadow-xl pointer-events-none transition-opacity duration-300 z-10"></div>

                <!-- 純白體力弧環（僅消耗時顯示） -->
                <div id="lzhW3dStaminaWrap" class="hidden absolute top-1/2 left-[57%] -translate-y-1/2 z-10 pointer-events-none flex items-center gap-1 bg-[#0B0E17]/55 backdrop-blur-sm p-1 rounded-full border border-white/20">
                    <svg class="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
                        <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3.2" />
                        <circle id="lzhW3dStaminaArc" cx="18" cy="18" r="14" fill="none" stroke="#38BDF8" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="87.96" stroke-dashoffset="0" />
                    </svg>
                    <span id="lzhW3dClimbBadge" class="hidden text-white pr-1">${SVG.climb}</span>
                </div>

                <!-- 互動提示膠囊 -->
                <button type="button" id="lzhW3dPrompt" class="hidden absolute bottom-28 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[#0B0E17]/85 backdrop-blur-md text-white text-xs font-bold border border-[#0A84FF]/60 shadow-lg cursor-pointer z-10 hover:bg-[#141926] transition"></button>

                <!-- 左半螢幕：懸浮動態搖桿 -->
                <div id="lzhW3dJoyZone" class="absolute left-0 top-24 bottom-0 w-[44%] z-[8]" style="touch-action:none;">
                    <div id="lzhW3dJoyBase" class="absolute w-[118px] h-[118px] rounded-full bg-white/15 backdrop-blur-sm border border-white/40 shadow-[0_2px_12px_rgba(0,0,0,0.3)] flex items-center justify-center pointer-events-none transition-opacity duration-150" style="left:24px; bottom:24px; opacity:0.55;">
                        <div id="lzhW3dJoyKnob" class="w-12 h-12 rounded-full bg-white/85 border border-white shadow-md pointer-events-none"></div>
                    </div>
                </div>

                <!-- 右下角：純圖示動作操作群（已移除傳送鈕，純動作 RPG 揮砍／法器／戰技／衝刺／跳躍／魔石） -->
                <div class="absolute bottom-6 right-5 flex items-end gap-3 z-10" style="padding-bottom:env(safe-area-inset-bottom,0px); padding-right:env(safe-area-inset-right,0px);">
                    <div class="flex flex-col items-end gap-2.5">
                        <div class="flex items-center gap-2.5">
                            <button type="button" id="lzhW3dStoneRepairBtn" title="${tr('吸熱修補魔石／更換備用魔石 (R)', 'Heat-Drain Stone Repair (R)', '魔石吸熱修復 (R)')}"
                                class="w-11 h-11 rounded-full ${GLASS_BTN_BASE} border-sky-400/50">
                                ${SVG.stone}
                            </button>
                            <button type="button" id="lzhW3dSkillBtn" title="${ch.skillName || tr('元素戰技', 'Elemental Skill', '元素スキル')}"
                                class="relative w-[52px] h-[52px] rounded-full ${GLASS_BTN_BASE} border-[#0A84FF]/60">
                                ${SVG.skill}
                                <span id="lzhW3dSkillCdText" class="hidden absolute inset-0 rounded-full bg-black/60 text-[11px] font-mono font-bold flex items-center justify-center"></span>
                            </button>
                        </div>
                        <div class="flex items-center gap-3">
                            <button type="button" id="lzhW3dSprintBtn" title="${tr('衝刺閃避（含無敵幀）', 'Dash / Sprint', '回避ダッシュ')}"
                                class="w-[52px] h-[52px] rounded-full ${GLASS_BTN_BASE}">
                                ${SVG.dash}
                            </button>
                            <button type="button" id="lzhW3dJumpBtn" title="${tr('跳躍', 'Jump', 'ジャンプ')}"
                                class="w-[52px] h-[52px] rounded-full ${GLASS_BTN_BASE}">
                                ${SVG.jump}
                            </button>
                        </div>
                    </div>
                    <button type="button" id="lzhW3dAttackBtn" title="${tr('普通攻擊（三段連招／法器彈幕）', 'Normal Attack', '通常攻撃')}"
                        class="w-[72px] h-[72px] rounded-full backdrop-blur-md bg-[#0A84FF]/30 hover:bg-[#0A84FF]/50 active:scale-95 text-white border-2 border-white/60 shadow-[0_6px_24px_rgba(10,132,255,0.35)] flex items-center justify-center cursor-pointer transition-all select-none">
                        ${SVG.sword}
                    </button>
                </div>

                <!-- 正下方極簡細血條（原神風：僅顯示 Lv 與精簡血條，不佔視野；魔石與武器收納至面板） -->
                <div id="lzhW3dBottomHpDock" class="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2.5 px-3 py-1 rounded-full bg-[#0B0E17]/45 backdrop-blur-xs border border-white/10" style="margin-bottom:env(safe-area-inset-bottom,0px);">
                    <span id="lzhW3dCharLvLabel" class="text-[11px] font-mono font-extrabold text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">Lv.${charLv}</span>
                    <div class="relative w-44 sm:w-56 h-2 rounded-full bg-black/55 border border-white/15 overflow-hidden shadow-inner">
                        <div id="lzhW3dHpBar" class="h-full bg-emerald-400 transition-all duration-150" style="width:${hpPct}%"></div>
                    </div>
                    <span id="lzhW3dHpLabel" class="text-[10.5px] font-mono font-bold text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums">${hpCur} / ${hpMax}</span>
                </div>

                <!-- 右下角純數字 UID 浮水印 -->
                <div id="lzhW3dUidWatermark" class="pointer-events-none absolute bottom-1.5 right-4 z-10 text-[10px] font-mono font-semibold text-white/65 tracking-wider drop-shadow">
                    UID ${meta.numericUid}
                </div>

                <!-- 直向提示遮罩 -->
                <div id="lzhW3dPortraitOverlay" class="hidden absolute inset-0 z-25 bg-[#0B0E17]/90 backdrop-blur-md items-center justify-center p-6 text-white text-center">
                    <div class="max-w-xs space-y-4">
                        <div class="w-16 h-16 mx-auto rounded-2xl bg-white/10 text-white flex items-center justify-center animate-pulse">${SVG.rotate}</div>
                        <div class="text-lg font-extrabold">${tr('建議將裝置橫放遊玩', 'Rotate to Landscape', '横画面でのプレイがおすすめです')}</div>
                        <p class="text-xs text-slate-300 leading-relaxed">${tr('橫向視野更開闊，動態搖桿與動作戰鬥操控最流暢。', 'Wider 3D view with crisp twin-thumb controls.', '広い視野で快適に操作できます。')}</p>
                        <button type="button" id="lzhW3dContinuePortraitBtn" class="px-4 py-2 rounded-full bg-[#0A84FF] hover:bg-[#0070E0] text-xs font-bold cursor-pointer">${tr('仍以直向繼續', 'Continue in Portrait', 'このまま縦画面で続ける')}</button>
                    </div>
                </div>

                <!-- 子面板與覆蓋層 -->
                <div id="lzhW3dSubOverlay" data-w3d-no-cam="1" class="hidden absolute inset-0 z-30 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"></div>
                <div id="lzhW3dCombatOverlay" data-w3d-no-cam="1" class="hidden absolute inset-0 z-20 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"></div>
            </div>
        `;
    }

    function renderSubOverlayHtml(ctx) {
        ensureHudStyles();
        const {
            subPanel,
            save,
            CHAR_POOL,
            WEAPON_POOL,
            wallet,
            lastWishResults,
            canTrialKika,
            tr
        } = ctx;

        if (subPanel === 'settings') {
            const hLine = HUAN_MENU_LINES[Math.floor(Math.random() * HUAN_MENU_LINES.length)];
            const huanText = tr(hLine.zh, hLine.en, hLine.ja);
            const ws = MODS.WorldSystems;
            const meta = ws ? ws.getPlayerCardMeta(save) : {
                name: tr('異界旅者', 'Traveler', '旅人'),
                numericUid: '800000001',
                avatarUrl: save.starterCharId === 'traveler_female' ? 'images/world3d/baiying_avatar.jpg' : 'images/world3d/lanyan_avatar.jpg',
                bannerCss: 'linear-gradient(135deg, #0D1B3E 0%, #102A63 55%, #0A84FF 100%)'
            };
            const advRank = Math.max(1, Number((global.userData && global.userData.progression && global.userData.progression.level) || 1));
            const worldLv = Math.max(1, Math.min(9, Number(save.worldLevel) || 1));
            const expPct = Math.max(12, Math.min(100, Number((global.userData && global.userData.progression && global.userData.progression.xpPct) || 68)));
            const unreadMail = ws ? ws.getUnreadMailCount() : 0;

            const menuTiles = [
                { id: 'lzhW3dSubGoParty', icon: SVG.party, label: tr('隊伍配置', 'Party Setup', 'チーム編成') },
                { id: 'lzhW3dSubGoCharDetail', icon: SVG.user, label: tr('角色', 'Character', 'キャラ') },
                { id: 'lzhW3dSubGoQuantumArmor', icon: SVG.stone, label: tr('量子鎧', 'Quantum Armor', '量子鎧') },
                { id: 'lzhW3dSubGoMap', icon: SVG.map, label: tr('世界地圖', 'World Map', '世界地図') },
                { id: 'lzhW3dSubGoWish', icon: SVG.star, label: tr('祈願', 'Wish', '祈願') },
                { id: 'lzhW3dSubGoMail', icon: SVG.mail, label: tr('信箱', 'Mailbox', 'メール'), badge: unreadMail },
                { id: 'lzhW3dSubGoCook', icon: SVG.flame, label: tr('烹飪料理', 'Cooking', '料理') },
                { id: 'lzhW3dSubGoDailySupply', icon: SVG.gift, label: tr('每日補給', 'Daily Supply', '毎日補給') },
                { id: 'lzhW3dSubGoAchievements', icon: SVG.trophy, label: tr('成就', 'Achievements', 'アチーブメント') },
                { id: 'lzhW3dSubGoBooks', icon: SVG.book, label: tr('書籍圖鑑', 'Book Codex', '書籍図鑑') },
                { id: 'lzhW3dSubGoAscension', icon: SVG.crown, label: tr('突破考試', 'WL Exam', '突破試験') },
                { id: 'lzhW3dSubOpenSysSettings', icon: SVG.gear, label: tr('系統設定', 'Settings', '設定') }
            ];

            return `
                <div class="w-full h-full flex items-stretch justify-between select-none overflow-hidden">
                    <!-- 原創深曜黑玻璃左側滑出面板（由狐安拉出！） -->
                    <div class="lzh-huan-drawer-enter flex items-stretch h-full shrink-0 shadow-[16px_0_48px_rgba(0,0,0,0.72)] border-r border-white/10">
                        <!-- 最左極細功能工具直列 -->
                        <div class="w-12 sm:w-14 bg-[#070A12]/95 border-r border-white/10 flex flex-col items-center justify-between py-3.5 text-slate-300">
                            <button type="button" id="lzhW3dSubClose" title="${tr('返回大世界', 'Resume', '戻る')}"
                                class="w-9 h-9 rounded-full bg-white/10 hover:bg-[#0A84FF] text-white flex items-center justify-center shadow cursor-pointer transition active:scale-95">
                                ${SVG.back}
                            </button>
                            <div class="flex flex-col items-center gap-3">
                                <button type="button" id="lzhW3dRailParty" title="${tr('隊伍配置', 'Party', '編成')}" class="w-9 h-9 rounded-xl hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer transition">${SVG.party}</button>
                                <button type="button" id="lzhW3dRailMap" title="${tr('世界地圖', 'Map', '地図')}" class="w-9 h-9 rounded-xl hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer transition">${SVG.map}</button>
                                <button type="button" id="lzhW3dRailMail" title="${tr('信箱', 'Mailbox', 'メール')}" class="relative w-9 h-9 rounded-xl hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer transition">
                                    ${SVG.mail}
                                    ${unreadMail > 0 ? '<span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#0A84FF]"></span>' : ''}
                                </button>
                                <button type="button" id="lzhW3dRailSettings" title="${tr('系統設定', 'Settings', '設定')}" class="w-9 h-9 rounded-xl hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer transition">${SVG.gear}</button>
                            </div>
                            <button type="button" onclick="LZHWorld3D.close()" title="${tr('離開大世界', 'Exit World', 'ワールド終了')}"
                                class="w-9 h-9 rounded-xl hover:bg-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer transition">
                                ${SVG.door}
                            </button>
                        </div>

                        <!-- 主面板（純粹深曜黑玻璃 #0B0E17 / #141926 ＋ 蘋果冷藍 #0A84FF） -->
                        <div class="w-[286px] sm:w-[344px] h-full bg-[#0B0E17]/95 backdrop-blur-2xl text-white flex flex-col overflow-hidden">
                            <!-- 頂部旅者自訂名片卡（橫幅、自訂名稱、純數字 UID、頭像連點五次開管理員面板） -->
                            <div class="shrink-0 p-4 text-white relative overflow-hidden border-b border-white/10" style="background:${meta.bannerCss};">
                                <div class="absolute inset-0 bg-gradient-to-t from-[#0B0E17]/75 via-[#0B0E17]/20 to-transparent pointer-events-none"></div>
                                <div class="relative z-10 flex items-center gap-3.5">
                                    <div class="flex flex-col items-center gap-1.5 shrink-0">
                                        <button type="button" id="lzhW3dMenuAvatarTap" title="${tr('點擊檢視頭像（測試服／管理員連點五次開啟管理員面板）', 'Avatar (Tap 5x for Admin Console on Admin/Staging)', 'アイコン（管理者・テスト版は5連打で管理画面）')}"
                                            class="w-14 h-14 rounded-full overflow-hidden border-2 border-white/85 shadow-lg bg-[#0B0E17] cursor-pointer active:scale-95 transition">
                                            <img src="${meta.avatarUrl}" class="w-full h-full object-cover object-top">
                                        </button>
                                        <span class="px-2 py-0.5 rounded-full bg-black/55 border border-white/15 text-[9.5px] font-mono text-white/95 tracking-tight">UID ${meta.numericUid}</span>
                                    </div>
                                    <div class="flex-1 min-w-0 space-y-1.5">
                                        <div class="flex items-center justify-between gap-1.5">
                                            <div class="text-sm font-black tracking-tight truncate drop-shadow">${meta.name}</div>
                                            <button type="button" id="lzhW3dMenuEditProfileBtn" title="${tr('編輯名片、名稱、橫幅與角色頭像', 'Edit Name, Banner & Avatar', 'プロフィール編集')}"
                                                class="w-7 h-7 rounded-lg bg-black/40 hover:bg-[#0A84FF] border border-white/20 text-white flex items-center justify-center cursor-pointer transition shrink-0">
                                                ${SVG.edit}
                                            </button>
                                        </div>
                                        <div class="flex items-center justify-between text-[10.5px] font-bold text-white/90">
                                            <span>${tr('冒險等階', 'Adventure Rank', '冒険ランク')}</span>
                                            <span class="font-mono text-xs">${advRank}</span>
                                        </div>
                                        <div class="h-1.5 rounded-full bg-black/45 overflow-hidden">
                                            <div class="h-full bg-[#0A84FF]" style="width:${expPct}%"></div>
                                        </div>
                                        <div class="flex items-center justify-between text-[10.5px] pt-0.5">
                                            <span class="text-white/80 font-semibold">${tr('世界等級', 'World Level', '世界ランク')}</span>
                                            <button type="button" id="lzhW3dMenuWorldLvBtn" class="px-2 py-0.5 rounded-full bg-black/45 hover:bg-[#0A84FF] border border-white/20 font-mono text-[10px] font-bold text-sky-200 hover:text-white cursor-pointer transition">
                                                WL.${worldLv} · ${tr('突破', 'Exam', '突破')}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- 深曜黑極簡 3 欄方塊網格（12 項核心獨立全螢幕功能） -->
                            <div class="flex-1 min-h-0 overflow-y-auto p-3.5">
                                <div class="grid grid-cols-3 gap-2">
                                    ${menuTiles.map((tile) => `
                                        <button type="button" id="${tile.id}"
                                            class="relative aspect-square rounded-2xl bg-[#141926] hover:bg-[#1B2235] active:scale-95 text-slate-100 border border-white/10 hover:border-[#0A84FF]/65 flex flex-col items-center justify-center gap-1.5 p-2 shadow-sm cursor-pointer transition">
                                            ${tile.badge > 0 ? `<span class="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#0A84FF] text-white text-[9px] font-bold flex items-center justify-center">${tile.badge}</span>` : ''}
                                            <span class="text-sky-300 [&_svg]:w-5 [&_svg]:h-5">${tile.icon}</span>
                                            <span class="text-[10.5px] font-bold leading-tight text-center truncate w-full">${tile.label}</span>
                                        </button>
                                    `).join('')}
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- 右側開放空間：狐安拉出面板後的靈動浮空登場與氣泡（點擊空白返回大世界） -->
                    <div id="lzhW3dPauseBackdropClose" class="flex-1 h-full flex items-center justify-start pl-4 sm:pl-8 cursor-pointer">
                        <div class="lzh-huan-fox-pull hidden sm:flex flex-col items-center justify-center gap-3 w-52 text-center pointer-events-none">
                            <div class="w-32 h-32 flex items-center justify-center">
                                <img src="images/companions/fox_pet_happy_cutout.png" onerror="this.src='images/companions/fox_pet_happy.png'" alt="Hu-an" class="w-full h-full object-contain drop-shadow-[0_12px_28px_rgba(10,132,255,0.35)] lzh-kohaku-breathe">
                            </div>
                            <div class="px-3.5 py-2.5 rounded-2xl bg-[#0B0E17]/90 backdrop-blur-xl border border-white/15 text-slate-100 text-[11px] font-semibold leading-relaxed shadow-2xl">
                                <div class="text-[10px] font-extrabold text-[#38BDF8] mb-0.5">${tr('嚮導・狐安', 'Guide · Hu-an', 'ガイド・こあん')}</div>
                                <div>${huanText}</div>
                            </div>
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
                <div class="p-4 sm:p-5 rounded-2xl bg-[#141926] border border-white/10 space-y-3">
                    <div class="flex items-center justify-between flex-wrap gap-2">
                        <div class="text-sm font-extrabold text-white">${tr(`祈願歷史紀錄（共 ${filteredHist.length} 筆）`, `Wish History (${filteredHist.length})`, `祈願履歴（全 ${filteredHist.length} 件）`)}</div>
                        <div class="flex items-center gap-1.5">
                            <button type="button" data-hist-filter="all" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${histFilter === 'all' ? 'bg-[#0A84FF] text-white' : 'bg-white/10 text-slate-300'}">${tr('全部', 'All', 'すべて')}</button>
                            <button type="button" data-hist-filter="limited" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${histFilter === 'limited' ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'}">${tr('限定池', 'Limited', '限定')}</button>
                            <button type="button" data-hist-filter="standard" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${histFilter === 'standard' ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-300'}">${tr('常駐池', 'Standard', '恒常')}</button>
                            <button type="button" id="lzhW3dHistCloseBtn" class="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-bold cursor-pointer">${tr('返回祈願', 'Back', '戻る')}</button>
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
                            <tbody class="divide-y divide-white/10">
                                ${pageSlice.length > 0 ? pageSlice.map((row) => {
                                    const colCls = row.rarity === 5 ? 'text-amber-300 font-extrabold' : (row.rarity === 4 ? 'text-purple-300 font-bold' : 'text-sky-200');
                                    const poolLabel = row.pool === 'limited' ? tr('緋焰限定 UP', 'Limited UP', '限定PU') : tr('櫻風常駐池', 'Standard', '恒常');
                                    return `<tr><td class="py-2 pr-2 ${colCls}">${'★'.repeat(row.rarity)}</td><td class="py-2 pr-2 ${colCls}">${row.name}</td><td class="py-2 pr-2 text-slate-300">${poolLabel}</td><td class="py-2 text-slate-400 font-mono text-[11px]">${row.ts ? new Date(row.ts).toLocaleString() : '-'}</td></tr>`;
                                }).join('') : `<tr><td colspan="4" class="py-8 text-center text-slate-400">${tr('尚無祈願紀錄', 'No wish records yet.', 'まだ履歴がありません。')}</td></tr>`}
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
                <div class="w-full max-w-4xl p-4 sm:p-5 rounded-3xl bg-[#0B0E17]/95 text-white border border-white/15 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="flex items-center gap-2.5">
                            <div class="w-9 h-9 rounded-2xl ${isLimited ? 'bg-rose-500/20 text-rose-300' : 'bg-[#0A84FF]/20 text-[#38BDF8]'} flex items-center justify-center">${SVG.star}</div>
                            <div>
                                <div class="text-base font-extrabold tracking-tight">${tr('星海祈願殿堂', 'Starlight Wish Hall', '星海祈願ホール')}</div>
                                <div class="text-[11px] text-slate-400">${guaranteedText} · ${tr(`保底進度 ${curPity5}/90`, `Pity ${curPity5}/90`, `天井 ${curPity5}/90`)}</div>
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
                            <button type="button" id="lzhW3dOpenBellShopBtn" class="px-3 py-1.5 rounded-xl bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-bold cursor-pointer">${tr('兌換百面鈴', 'Exchange', '交換所')}</button>
                            <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">${tr('返回', 'Back', '戻る')}</button>
                        </div>
                    </div>
                    ${showHist ? histPanelHtml : `
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                            <div class="md:col-span-3 flex md:flex-col gap-2">
                                <button type="button" data-wish-pool="limited" class="flex-1 p-3 rounded-2xl border text-left transition cursor-pointer ${isLimited ? 'bg-rose-500/20 border-rose-400 shadow-lg' : 'bg-[#141926] border-white/10 hover:bg-white/10'}">
                                    <div class="flex items-center gap-2">
                                        <img src="images/gacha/orb_crimson_bell.png" class="w-7 h-7 object-contain shrink-0">
                                        <div class="min-w-0">
                                            <div class="text-xs font-extrabold text-rose-200 truncate">${tr('緋焰法師 UP', 'Guren Kika UP', '紅蓮 悸火 PU')}</div>
                                            <div class="text-[10px] text-slate-400 truncate">${tr('限定角色活動祈願', 'Limited Event Wish', '限定イベント祈願')}</div>
                                        </div>
                                    </div>
                                </button>
                                <button type="button" data-wish-pool="standard" class="flex-1 p-3 rounded-2xl border text-left transition cursor-pointer ${!isLimited ? 'bg-[#0A84FF]/20 border-[#0A84FF] shadow-lg' : 'bg-[#141926] border-white/10 hover:bg-white/10'}">
                                    <div class="flex items-center gap-2">
                                        <img src="images/gacha/orb_azure_bell.png" class="w-7 h-7 object-contain shrink-0">
                                        <div class="min-w-0">
                                            <div class="text-xs font-extrabold text-sky-200 truncate">${tr('櫻風狐社常駐', 'Shrine Standard', '恒常・桜風狐社')}</div>
                                            <div class="text-[10px] text-slate-400 truncate">${tr('常駐夥伴與武器', 'Standard Pool', '恒常キャラ＆武器')}</div>
                                        </div>
                                    </div>
                                </button>
                            </div>
                            <div class="md:col-span-9 space-y-3">
                                <div class="relative rounded-2xl overflow-hidden border border-white/15 aspect-[16/9] bg-[#141926] shadow-xl">
                                    <img src="${bannerImg}" alt="gacha banner" class="w-full h-full object-cover">
                                    <div class="absolute inset-0 bg-gradient-to-r from-[#0B0E17]/90 via-[#0B0E17]/45 to-transparent flex flex-col justify-between p-4 sm:p-5">
                                        <div class="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full text-[10px] font-extrabold ${isLimited ? 'bg-rose-500/90 text-white' : 'bg-[#0A84FF]/90 text-white'}">
                                            ${isLimited ? tr('限定 UP · 5★ 烈炎法師・紅蓮 悸火', 'Rate UP · 5★ Flame Mage Guren Kika', '確率UP・5★ 烈炎魔導師 紅蓮 悸火') : tr('常駐祈願 · 5★ 夥伴與神兵', 'Standard Wish', '恒常祈願')}
                                        </div>
                                        <div class="max-w-xs space-y-1.5">
                                            <h3 class="text-lg sm:text-xl font-black tracking-tight text-white drop-shadow">${isLimited ? tr('紅蓮 悸火・烈炎法器之舞', 'Guren Kika · Blazing Catalyst', '紅蓮 悸火・烈炎法器の舞') : tr('櫻風狐社・常駐百景', 'Sakura Fox Shrine · Standard', '桜風狐社・恒常百景')}</h3>
                                            <p class="text-[11px] text-slate-200 leading-relaxed">${isLimited ? tr('消費緋焰百面鈴進行祈願。5★ 含 50% 大保底機制，第 90 抽必出 5★。', 'Uses Crimson Bells. 50/50 UP guarantee at 90 hard pity.', '緋炎百面鈴を使用。90連天井付き。') : tr('消費湛藍百面鈴探索異世界夥伴與神兵。', 'Uses Azure Bells to summon companions & weapons.', '湛藍百面鈴を使用。')}</p>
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
                                            <button type="button" id="lzhW3dCancelConvertBtn" class="px-3.5 py-1.5 rounded-xl bg-white/15 text-xs font-bold cursor-pointer">${tr('取消', 'Cancel', 'キャンセル')}</button>
                                        </div>
                                    </div>
                                ` : ''}
                                ${lastWishResults ? `
                                    <div class="p-4 rounded-2xl bg-[#141926] border border-amber-400/40 space-y-2">
                                        <div class="flex items-center justify-between flex-wrap gap-2">
                                            <div class="text-xs font-extrabold text-amber-300">${tr(`本次祈願結果（共 ${lastWishResults.length} 抽）`, `Wish Results (${lastWishResults.length})`, `祈願結果（${lastWishResults.length}回）`)}</div>
                                            <div class="text-[11px] font-bold text-slate-200">${ctx.lastByproducts ? `${ctx.lastByproducts.dew ? `+${ctx.lastByproducts.dew} ${tr('面影露', 'Dew', '面影露')} ` : ''}${ctx.lastByproducts.shards ? `+${ctx.lastByproducts.shards} ${tr('碎片', 'Shards', '欠片')}` : ''}` : ''}</div>
                                        </div>
                                        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                            ${lastWishResults.map((r) => `
                                                <div class="p-2 rounded-xl text-center border ${r.rarity === 5 ? 'bg-amber-500/25 border-amber-400 text-amber-200' : r.rarity === 4 ? 'bg-purple-500/25 border-purple-400 text-purple-200' : 'bg-white/5 border-white/10 text-slate-300'}">
                                                    <div class="text-[10px] font-black">${'★'.repeat(r.rarity)}</div>
                                                    <div class="text-[11px] font-bold truncate mt-0.5">${r.item.name}</div>
                                                    ${r.isNew ? '<div class="text-[9px] text-emerald-300 font-bold">NEW</div>' : (r.shardBonus ? `<div class="text-[9px] text-amber-300 font-bold">+${r.shardBonus}</div>` : '')}
                                                </div>
                                            `).join('')}
                                        </div>
                                    </div>
                                ` : ''}
                                <div class="flex items-center justify-between gap-2 flex-wrap">
                                    <button type="button" id="lzhW3dHistOpenBtn" class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">${tr(`抽獎歷史紀錄 (${allHist.length})`, `History (${allHist.length})`, `祈願履歴 (${allHist.length})`)}</button>
                                    <div class="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                                        <button type="button" data-wish="${activePool}:1" class="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
                                            <img src="${orbImg}" class="w-4 h-4 object-contain">
                                            <span>${tr('祈願 ×1', 'Wish ×1', '1回祈願')}</span>
                                        </button>
                                        <button type="button" data-wish="${activePool}:10" class="px-5 py-2.5 rounded-xl ${isLimited ? 'bg-rose-600 hover:bg-rose-500' : 'bg-[#0A84FF] hover:bg-[#0070E0]'} text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer">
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

        const otherStarterId = save.starterCharId === 'traveler_male' ? 'traveler_female' : (save.starterCharId === 'traveler_female' ? 'traveler_male' : '');
        const visibleChars = CHAR_POOL.filter((c) => !otherStarterId || c.id !== otherStarterId);
        return `
            <div class="w-full max-w-2xl p-5 rounded-3xl bg-[#0B0E17] border border-white/15 text-white space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                <div class="flex items-center justify-between flex-wrap gap-2">
                    <div class="text-base font-extrabold flex items-center gap-2">${SVG.bag}<span>${tr('可操控 3D 角色與武器庫', '3D Characters & Armory', '3Dキャラクター＆武器')}</span></div>
                    <button type="button" id="lzhW3dSubClose" class="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">${tr('返回', 'Back', '戻る')}</button>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${visibleChars.map((c) => {
                        const owned = save.ownedChars.includes(c.id) || (c.id === 'kohaku_hanabi' && canTrialKika);
                        const eq = save.equippedCharId === c.id;
                        return `<button type="button" data-eq-char="${c.id}" ${owned ? '' : 'disabled'} class="p-3 rounded-2xl border text-left transition cursor-pointer ${eq ? 'border-[#0A84FF] bg-[#0A84FF]/15' : 'border-white/10 bg-[#141926]'}">${c.name}</button>`;
                    }).join('')}
                </div>
            </div>
        `;
    }

    MODS.HudUI = {
        SVG,
        renderWorldViewportMarkup,
        renderPartyQuickRailHtml,
        renderSubOverlayHtml
    };
})(typeof window !== 'undefined' ? window : globalThis);

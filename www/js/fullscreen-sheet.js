/**
 * LZHCard v15 — 全螢幕彈窗管理器 (js/fullscreen-sheet.js)
 * 需求 #3：將所有主要功能彈窗（聊天室、商店、設定、統計、管理員、字庫、製卡、遊戲等）
 * 統一升級為 Apple 風格全螢幕頁面，並在左上角提供固定「‹ 返回」按鈕，同時支援：
 *  - iOS 左緣右滑返回手勢
 *  - Escape 快捷鍵關閉最上層彈窗
 *  - Android 硬體返回鍵優先關閉彈窗
 * 確認對話框與緊急警示視窗維持精巧置中 Alert，避免破壞操作直覺。
 */
(function (global) {
    'use strict';

    // 維持小彈窗的 Alert / 確認對話框白名單，以及自帶完整全螢幕導覽列之獨立頁面
    const COMPACT_ALERT_IDS = new Set([
        'firstLaunchLangModal',
        'welcomeModal',
        'onboardingSetupModal',
        'lzhConfirmModal',
        'lzhGuestHandoverModal',
        'lzhGuestWeeklyLoginModal',
        'chatDeleteConfirmModal',
        'deleteAccountModal',
        'sessionKickedModal',
        'aiPrivacyConsentModal',
        'ugcReportModal',
        'banNoticeModal',
        'lzhKohakuFullscreenStage',
        'lzhKohakuEatOverlay',
        'lzhAdminFullscreenShell',
        'lzhLearningWorkspaceModal',
        'lzhPersonalizationModal',
        'lzhLearningReviewModal'
    ]);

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
        } catch (e) {}
        return 'zh-TW';
    }

    function pickTitle(entry) {
        if (!entry) return '';
        if (typeof entry === 'string') return entry;
        const lang = getUiLang();
        return entry[lang] || entry['zh-TW'] || entry.en || '';
    }

    function getBackLabel() {
        const lang = getUiLang();
        if (lang === 'en') return 'Back';
        if (lang === 'ja') return '戻る';
        return '返回';
    }

    // 抽屜結構（含背景遮罩 + 滑出面板）
    const DRAWER_TITLES = {
        chatDrawer: { 'zh-TW': '好友與聊天室', en: 'Friends & Chat', ja: 'フレンド・チャット' },
        settingsDrawer: { 'zh-TW': '設定', en: 'Settings', ja: '設定' },
        storeDrawer: { 'zh-TW': '社群字庫商店', en: 'Deck Store', ja: '単語帳ストア' }
    };

    // 主要全螢幕 Modal 與標題對應
    const FULLSCREEN_TITLES = {
        cardModal: { 'zh-TW': '編輯單字卡', en: 'Edit Flashcard', ja: 'カード編集' },
        batchModal: { 'zh-TW': '批次匯入單字', en: 'Batch Import', ja: '一括インポート' },
        backupModal: { 'zh-TW': '備份與還原', en: 'Backup & Restore', ja: 'バックアップと復元' },
        splitModal: { 'zh-TW': '字庫整理與拆分', en: 'Split & Organize Decks', ja: '単語帳の分割・整理' },
        quickAddModal: { 'zh-TW': '快速新增單字', en: 'Quick Add Words', ja: 'クイック追加' },
        publishModal: { 'zh-TW': '發佈字庫至商店', en: 'Publish to Store', ja: 'ストアへ公開' },
        authorModal: { 'zh-TW': '創作者主頁', en: 'Creator Profile', ja: '作成者プロフィール' },
        playerProfileModal: { 'zh-TW': '個人檔案', en: 'Player Profile', ja: 'プロフィール' },
        announceModal: { 'zh-TW': '系統公告', en: 'Announcements', ja: 'お知らせ' },
        announcementDetailModal: { 'zh-TW': '公告詳情', en: 'Announcement', ja: 'お知らせ詳細' },
        membershipModal: { 'zh-TW': '會員與晶石方案', en: 'Membership & Plans', ja: 'メンバーシップ・プラン' },
        overlayPermissionGuideModal: { 'zh-TW': '系統懸浮翻譯設定', en: 'Overlay Translation Setup', ja: 'オーバーレイ翻訳設定' },
        desktopWidgetGuideModal: { 'zh-TW': '電腦版狐狸桌寵', en: 'Desktop Fox Pet', ja: 'PC デスクトップペット' },
        helpManualModal: { 'zh-TW': '使用說明與教學', en: 'Help & Guide', ja: 'ヘルプ・ガイド' },
        storePreviewModal: { 'zh-TW': '字庫預覽', en: 'Deck Preview', ja: '単語帳プレビュー' },
        gameArenaModal: { 'zh-TW': '冒險挑戰中心', en: 'Adventure Arena', ja: 'チャレンジアリーナ' },
        multiplayerModal: { 'zh-TW': '多人對戰與好友競技', en: 'Multiplayer Arena', ja: 'マルチプレイ対戦' },
        privacyPolicyModal: { 'zh-TW': '隱私權政策', en: 'Privacy Policy', ja: 'プライバシーポリシー' },
        teamInviteFriendsModal: { 'zh-TW': '邀請好友加入團隊', en: 'Invite Friends', ja: 'フレンド招待' },
        photoOcrModal: { 'zh-TW': '拍照快速收入字庫', en: 'Photo OCR & Capture', ja: '写真 OCR・単語取込' },
        learningStudioWorkspaceModal: { 'zh-TW': '專業學習工坊', en: 'Study Studio', ja: '専門学習スタジオ' },
        lzhLearningWorkspaceModal: { 'zh-TW': '專業學習工坊', en: 'Study Studio', ja: '専門学習スタジオ' },
        learningStudioWizardModal: { 'zh-TW': '個人化學習偏好', en: 'Study Preferences', ja: '学習プリファレンス' },
        lzhPersonalizationModal: { 'zh-TW': '個人化學習偏好', en: 'Study Preferences', ja: '学習プリファレンス' },
        companionModal: { 'zh-TW': '夥伴中心', en: 'Partner Center', ja: 'パートナーセンター' },
        dialogueModal: { 'zh-TW': '情境對話練習', en: 'Dialogue Practice', ja: 'シチュエーション会話' },
        world3dModal: { 'zh-TW': '3D 單字冒險世界', en: '3D Adventure World', ja: '3D アドベンチャー' },
        dailyMissionsModal: { 'zh-TW': '每日目標、任務與道具', en: 'Daily Goals, Missions & Items', ja: 'デイリー目標・ミッション' },
        resourceManagerModal: { 'zh-TW': '離線資源與語音包管理', en: 'Offline Packs & Resources', ja: 'オフラインリソース管理' },
        interactiveTourModal: { 'zh-TW': '快速上手互動教學', en: 'Quick Interactive Guide', ja: 'インタラクティブガイド' }
    };

    function getCustomCloseAction(id, modalEl) {
        if (id === 'chatDrawer' && typeof global.closeChatDrawer === 'function') return () => global.closeChatDrawer();
        if (id === 'settingsDrawer' && typeof global.closeSettingsDrawer === 'function') return () => global.closeSettingsDrawer();
        if (id === 'storeDrawer' && typeof global.closeStoreDrawer === 'function') return () => global.closeStoreDrawer();
        if (id === 'photoOcrModal' && global.PhotoOcrImporter && typeof global.PhotoOcrImporter.close === 'function') return () => global.PhotoOcrImporter.close();
        if (id === 'learningStudioWorkspaceModal' && global.LearningStudio && typeof global.LearningStudio.closeWorkspace === 'function') return () => global.LearningStudio.closeWorkspace();
        if (id === 'learningStudioWizardModal' && global.LearningStudio && typeof global.LearningStudio.closePersonalizationWizard === 'function') return () => global.LearningStudio.closePersonalizationWizard();
        if (id === 'companionModal' && global.LZHCompanion && typeof global.LZHCompanion.close === 'function') return () => global.LZHCompanion.close();
        if (id === 'dialogueModal' && global.LZHDialogueMode && typeof global.LZHDialogueMode.close === 'function') return () => global.LZHDialogueMode.close();
        if (id === 'world3dModal' && global.LZHWorld3D && typeof global.LZHWorld3D.close === 'function') return () => global.LZHWorld3D.close();
        if (id === 'dailyMissionsModal' && global.LZHGamification && typeof global.LZHGamification.close === 'function') return () => global.LZHGamification.close();
        if (id === 'resourceManagerModal' && global.LZHOfflineResources && typeof global.LZHOfflineResources.close === 'function') return () => global.LZHOfflineResources.close();
        if (id === 'interactiveTourModal' && global.LZHInteractiveTour && typeof global.LZHInteractiveTour.close === 'function') return () => global.LZHInteractiveTour.close();

        return () => {
            if (typeof global.closeModal === 'function' && id) {
                global.closeModal(id);
            } else if (modalEl) {
                modalEl.classList.add('hidden');
                modalEl.classList.remove('flex');
            }
        };
    }

    function createTopBar(title, onBack, ownerId = '') {
        const bar = document.createElement('div');
        bar.className = 'lzh-fs-topbar';
        bar.setAttribute('data-lzh-fs-topbar', '1');
        if (ownerId) bar.setAttribute('data-lzh-fs-owner', ownerId);

        const backLabel = getBackLabel();
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'lzh-fs-back-btn';
        backBtn.setAttribute('aria-label', backLabel);
        backBtn.innerHTML = `<i class="fa-solid fa-chevron-left text-base"></i><span class="lzh-fs-back-text">${backLabel}</span>`;
        backBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            onBack();
        });

        const titleEl = document.createElement('div');
        titleEl.className = 'lzh-fs-title';
        titleEl.textContent = title || '';

        const spacer = document.createElement('div');
        spacer.className = 'w-14 shrink-0';

        bar.appendChild(backBtn);
        bar.appendChild(titleEl);
        bar.appendChild(spacer);
        return bar;
    }

    function refreshTopBars() {
        const backLabel = getBackLabel();
        document.querySelectorAll('[data-lzh-fs-topbar="1"]').forEach((bar) => {
            const backBtn = bar.querySelector('.lzh-fs-back-btn');
            if (backBtn) backBtn.setAttribute('aria-label', backLabel);
            const backText = bar.querySelector('.lzh-fs-back-text');
            if (backText) backText.textContent = backLabel;
            const ownerId = bar.getAttribute('data-lzh-fs-owner') || '';
            const titleEl = bar.querySelector('.lzh-fs-title');
            if (ownerId && titleEl) {
                const mapped = pickTitle(DRAWER_TITLES[ownerId] || FULLSCREEN_TITLES[ownerId]);
                if (mapped) titleEl.textContent = mapped;
            }
        });
    }

    function inferModalTitle(modalEl, fallback) {
        if (fallback) return fallback;
        const heading = modalEl.querySelector('h1, h2, h3');
        if (heading && heading.textContent) {
            return heading.textContent.trim().slice(0, 28);
        }
        return getBackLabel();
    }

    function enhanceDrawer(el) {
        if (!el || el.dataset.lzhFsEnhanced === '1') return;
        const id = el.id;
        el.dataset.lzhFsEnhanced = '1';
        el.classList.add('lzh-fs-drawer');

        const children = Array.from(el.children);
        let backdrop = null;
        let wrapper = null;

        for (const ch of children) {
            const cls = String(ch.className || '');
            if (!backdrop && cls.includes('inset-0') && (cls.includes('bg-slate-900') || cls.includes('bg-black') || cls.includes('backdrop'))) {
                backdrop = ch;
            } else if (!wrapper) {
                wrapper = ch;
            }
        }
        if (backdrop) backdrop.classList.add('lzh-drawer-backdrop');
        if (!wrapper) return;

        // 尋找真正的 flex-col 內部面板（如 #chatDrawerPanel / #settingsDrawerPanel / #storeDrawerPanel）
        const innerPanel = wrapper.querySelector('[id$="DrawerPanel"]') || wrapper.firstElementChild || wrapper;
        if (wrapper !== innerPanel) {
            wrapper.classList.add('lzh-drawer-wrap');
            wrapper.classList.remove('pr-10', 'pl-2', 'sm:pl-6', 'pointer-events-none');
        }
        innerPanel.classList.add('lzh-drawer-panel');
        innerPanel.classList.remove('max-w-xs', 'max-w-sm', 'max-w-md', 'max-w-xl', 'lg:max-w-2xl', 'w-[85vw]', 'w-[88vw]');

        // 若面板頂部尚未有統一「‹ 返回」列，於真正的 flex-col 面板最上方插入
        if (!innerPanel.querySelector('[data-lzh-fs-topbar="1"]')) {
            const title = pickTitle(DRAWER_TITLES[id]) || inferModalTitle(innerPanel, '');
            const topBar = createTopBar(title, () => getCustomCloseAction(id, el)(), id);
            innerPanel.insertBefore(topBar, innerPanel.firstChild);
        }
    }

    function stripBoxConstraints(node) {
        if (!node || node.nodeType !== 1 || !node.classList) return;
        Array.from(node.classList).forEach((c) => {
            if (/^(sm:|md:|lg:)?(max-w-|max-h-|shadow-|rounded-)/.test(c)) {
                node.classList.remove(c);
            }
        });
        node.classList.add('w-full');
    }

    function enhanceModal(el) {
        if (!el || el.dataset.lzhFsEnhanced === '1' || el.dataset.lzhFsIgnore === '1') return;
        const id = el.id || '';
        if (COMPACT_ALERT_IDS.has(id)) return;
        if (DRAWER_TITLES[id]) {
            enhanceDrawer(el);
            return;
        }
        // 只升級固定全屏遮罩型彈窗（含 known ID 或 fixed inset-0 modal）
        const isKnown = Boolean(FULLSCREEN_TITLES[id]);
        const cls = String(el.className || '');
        const looksLikeModal = cls.includes('fixed') && cls.includes('inset-0') && (id.endsWith('Modal') || el.getAttribute('role') === 'dialog');
        if (!isKnown && !looksLikeModal) return;

        el.dataset.lzhFsEnhanced = '1';
        el.classList.add('lzh-fs-sheet');
        if (id === 'learningStudioWorkspaceModal') {
            el.classList.add('lzh-fs-wide');
        }

        // 避免覆寫動態渲染 host（如 #lzhCompanionHost / #lzhGamiHost / #lzhWorld3dHost），
        // 統一建立獨立外層 .lzh-fs-panel 殼層，確保左上角「‹ 返回」永不被內部 renderModal 洗掉！
        if (!el.querySelector(':scope > .lzh-fs-panel')) {
            const isFullBleedGame = id === 'world3dModal';
            const title = pickTitle(FULLSCREEN_TITLES[id]) || inferModalTitle(el, '');
            const shell = document.createElement('div');
            shell.className = isFullBleedGame ? 'lzh-fs-panel lzh-fs-fullbleed' : 'lzh-fs-panel';

            const existingNodes = Array.from(el.childNodes);
            el.innerHTML = '';

            if (!isFullBleedGame) {
                const topBar = createTopBar(title, () => getCustomCloseAction(id, el)(), id);
                const scrollWrap = document.createElement('div');
                scrollWrap.className = 'lzh-fs-body-scroll';
                const inner = document.createElement('div');
                inner.className = 'lzh-fs-body-inner';
                existingNodes.forEach((n) => {
                    stripBoxConstraints(n);
                    inner.appendChild(n);
                });
                scrollWrap.appendChild(inner);
                shell.appendChild(topBar);
                shell.appendChild(scrollWrap);
            } else {
                // 3D 大世界採全螢幕滿版遊戲畫面（左上角改由遊戲內派蒙風設定選單控制）
                existingNodes.forEach((n) => shell.appendChild(n));
            }
            el.appendChild(shell);
        }
    }

    function getTopmostOpenSheet() {
        // v16.5.0：同步納管自帶全螢幕頂列的獨立介面（閱讀器、圖書館、書籍工作室），防止按 Esc／返回鍵／左緣滑動誤關底層 3D 大世界
        const customIds = ['lzhBookReaderFullscreenModal', 'lzhBookStudioModal', 'lzhLibraryFullscreenModal'];
        const customEls = customIds
            .map((id) => document.getElementById(id))
            .filter((el) => {
                if (!el || el.classList.contains('hidden')) return false;
                const st = window.getComputedStyle(el);
                return st.display !== 'none' && st.visibility !== 'hidden';
            });
        const sheets = Array.from(document.querySelectorAll('.lzh-fs-sheet, .lzh-fs-drawer')).filter((el) => {
            if (el.classList.contains('hidden')) return false;
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden';
        });
        const all = [...customEls, ...sheets];
        if (all.length === 0) return null;
        all.sort((a, b) => {
            const za = parseInt(window.getComputedStyle(a).zIndex, 10) || 0;
            const zb = parseInt(window.getComputedStyle(b).zIndex, 10) || 0;
            return zb - za;
        });
        return all[0];
    }

    function closeTopmostSheet() {
        const top = getTopmostOpenSheet();
        if (!top) return false;
        if (top.id === 'lzhBookReaderFullscreenModal' && global.LZHBookReader && typeof global.LZHBookReader.close === 'function') {
            global.LZHBookReader.close();
            return true;
        }
        if (top.id === 'lzhBookStudioModal' && global.LZHBookStudio && typeof global.LZHBookStudio.close === 'function') {
            global.LZHBookStudio.close();
            return true;
        }
        if (top.id === 'lzhLibraryFullscreenModal' && global.LZHLibrary && typeof global.LZHLibrary.close === 'function') {
            global.LZHLibrary.close();
            return true;
        }
        // v15.4.3：若聊天室正開啟單一全螢幕對話視窗，返回手勢／Esc 優先退回聊天列表
        if (top.id === 'chatDrawer' && top.classList.contains('lzh-chat-room-open') && typeof global.backToChatThreads === 'function') {
            global.backToChatThreads();
            return true;
        }
        getCustomCloseAction(top.id, top)();
        return true;
    }

    function scanAll() {
        Object.keys(DRAWER_TITLES).forEach((id) => {
            const el = document.getElementById(id);
            if (el) enhanceDrawer(el);
        });
        Object.keys(FULLSCREEN_TITLES).forEach((id) => {
            const el = document.getElementById(id);
            if (el) enhanceModal(el);
        });
        document.querySelectorAll('[id$="Modal"]').forEach((el) => {
            if (!COMPACT_ALERT_IDS.has(el.id)) enhanceModal(el);
        });
    }

    function setupGesturesAndBackKeys() {
        // 1. iOS 左緣右滑返回手勢
        let startX = 0;
        let startY = 0;
        let tracking = false;
        document.addEventListener('touchstart', (e) => {
            if (!e.touches || e.touches.length !== 1) return;
            // 在 3D 大世界開啟中且無上層一般彈窗時，停用左緣滑動返回，避免推搖桿誤退出遊戲
            const top = getTopmostOpenSheet();
            if (!top || top.id === 'world3dModal') {
                tracking = false;
                return;
            }
            const t = e.touches[0];
            if (t.clientX <= 34) {
                tracking = true;
                startX = t.clientX;
                startY = t.clientY;
            } else {
                tracking = false;
            }
        }, { passive: true });

        document.addEventListener('touchend', (e) => {
            if (!tracking || !e.changedTouches || !e.changedTouches[0]) return;
            tracking = false;
            const t = e.changedTouches[0];
            const dx = t.clientX - startX;
            const dy = Math.abs(t.clientY - startY);
            if (dx > 76 && dy < 60) {
                closeTopmostSheet();
            }
        }, { passive: true });

        // 2. Escape 鍵關閉最上層全螢幕彈窗
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const top = getTopmostOpenSheet();
                if (top) {
                    e.preventDefault();
                    closeTopmostSheet();
                }
            }
        });

        // 3. Android 硬體返回鍵
        try {
            const capApp = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.App;
            if (capApp && typeof capApp.addListener === 'function') {
                capApp.addListener('backButton', () => {
                    closeTopmostSheet();
                });
            }
        } catch (e) {}
    }

    function init() {
        scanAll();
        setupGesturesAndBackKeys();

        // 監聽動態插入的彈窗（例如 LearningStudio、PhotoOcr、Classroom 等）
        if (typeof MutationObserver !== 'undefined' && document.body) {
            const obs = new MutationObserver((mutations) => {
                for (const m of mutations) {
                    for (const node of m.addedNodes) {
                        if (node && node.nodeType === 1) {
                            enhanceModal(node);
                            if (node.querySelectorAll) {
                                node.querySelectorAll('[id$="Modal"], [id$="Drawer"]').forEach(enhanceModal);
                            }
                        }
                    }
                }
            });
            obs.observe(document.body, { childList: true, subtree: false });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    if (typeof global.addEventListener === 'function') {
        global.addEventListener('lzh:language-changed', refreshTopBars);
    }

    global.LZHFullScreenSheet = {
        enhance: enhanceModal,
        scanAll,
        refreshTopBars,
        closeTopmost: closeTopmostSheet,
        registerTitle(id, title) {
            FULLSCREEN_TITLES[id] = title;
            const el = document.getElementById(id);
            if (el) enhanceModal(el);
            refreshTopBars();
        }
    };
})(typeof window !== 'undefined' ? window : globalThis);

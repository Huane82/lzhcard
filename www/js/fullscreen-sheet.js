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

    // 維持小彈窗的 Alert / 確認對話框白名單
    const COMPACT_ALERT_IDS = new Set([
        'welcomeModal',
        'onboardingSetupModal',
        'lzhConfirmModal',
        'chatDeleteConfirmModal',
        'deleteAccountModal',
        'sessionKickedModal',
        'aiPrivacyConsentModal',
        'ugcReportModal',
        'banNoticeModal'
    ]);

    // 抽屜結構（含背景遮罩 + 滑出面板）
    const DRAWER_TITLES = {
        chatDrawer: '好友與聊天室',
        settingsDrawer: '設定',
        storeDrawer: '社群字庫商店'
    };

    // 主要全螢幕 Modal 與標題對應
    const FULLSCREEN_TITLES = {
        cardModal: '編輯單字卡',
        batchModal: '批次匯入單字',
        backupModal: '備份與還原',
        splitModal: '字庫整理與拆分',
        quickAddModal: '快速新增單字',
        publishModal: '發佈字庫至商店',
        authorModal: '創作者主頁',
        playerProfileModal: '個人檔案',
        announceModal: '系統公告',
        announcementDetailModal: '公告詳情',
        membershipModal: '會員與晶石方案',
        overlayPermissionGuideModal: '系統懸浮翻譯設定',
        desktopWidgetGuideModal: '電腦版狐狸桌寵',
        helpManualModal: '使用說明與教學',
        storePreviewModal: '字庫預覽',
        gameArenaModal: '冒險挑戰中心',
        multiplayerModal: '多人對戰與好友競技',
        privacyPolicyModal: '隱私權政策',
        adminConsoleModal: '管理員控制台',
        teamInviteFriendsModal: '邀請好友加入團隊',
        photoOcrModal: '拍照快速收入字庫',
        learningStudioWorkspaceModal: '專業學習工坊',
        learningStudioWizardModal: '個人化學習偏好',
        companionModal: '嚮導與伴侶中心',
        dialogueModal: '情境對話練習',
        world3dModal: '3D 單字冒險世界',
        dailyMissionsModal: '每日目標、任務與道具',
        resourceManagerModal: '離線資源與語音包管理',
        interactiveTourModal: '快速上手互動教學'
    };

    function getCustomCloseAction(id, modalEl) {
        if (id === 'chatDrawer' && typeof global.closeChatDrawer === 'function') return () => global.closeChatDrawer();
        if (id === 'settingsDrawer' && typeof global.closeSettingsDrawer === 'function') return () => global.closeSettingsDrawer();
        if (id === 'storeDrawer' && typeof global.closeStoreDrawer === 'function') return () => global.closeStoreDrawer();
        if (id === 'adminConsoleModal' && global.AdminConsole && typeof global.AdminConsole.close === 'function') return () => global.AdminConsole.close();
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

    function createTopBar(title, onBack) {
        const bar = document.createElement('div');
        bar.className = 'lzh-fs-topbar';
        bar.setAttribute('data-lzh-fs-topbar', '1');

        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'lzh-fs-back-btn';
        backBtn.setAttribute('aria-label', '返回');
        backBtn.innerHTML = '<i class="fa-solid fa-chevron-left text-base"></i><span>返回</span>';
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

    function inferModalTitle(modalEl, fallback) {
        if (fallback) return fallback;
        const heading = modalEl.querySelector('h1, h2, h3');
        if (heading && heading.textContent) {
            return heading.textContent.trim().slice(0, 28);
        }
        return '返回';
    }

    function enhanceDrawer(el) {
        if (!el || el.dataset.lzhFsEnhanced === '1') return;
        const id = el.id;
        el.dataset.lzhFsEnhanced = '1';
        el.classList.add('lzh-fs-drawer');

        const children = Array.from(el.children);
        let backdrop = null;
        let panel = null;

        for (const ch of children) {
            const cls = ch.className || '';
            if (!backdrop && (cls.includes('inset-0') && (cls.includes('bg-slate-900') || cls.includes('bg-black') || cls.includes('backdrop')))) {
                backdrop = ch;
            } else if (!panel) {
                panel = ch;
            }
        }
        if (backdrop) backdrop.classList.add('lzh-drawer-backdrop');
        if (!panel) return;
        panel.classList.add('lzh-drawer-panel');

        // 若面板頂部尚未有統一「‹ 返回」列，於最上方插入
        if (!panel.querySelector('[data-lzh-fs-topbar="1"]')) {
            const title = DRAWER_TITLES[id] || inferModalTitle(panel, '');
            const topBar = createTopBar(title, () => getCustomCloseAction(id, el)());
            panel.insertBefore(topBar, panel.firstChild);
        }
    }

    function enhanceModal(el) {
        if (!el || el.dataset.lzhFsEnhanced === '1') return;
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

        // 找到內層主卡片容器
        const panel = el.firstElementChild;
        if (!panel) return;
        panel.classList.add('lzh-fs-panel');

        // 確保主容器內可捲動，同時加上統一左上角「‹ 返回」列
        if (!panel.querySelector('[data-lzh-fs-topbar="1"]')) {
            const title = FULLSCREEN_TITLES[id] || inferModalTitle(panel, '');
            const topBar = createTopBar(title, () => getCustomCloseAction(id, el)());

            // 若內部內容不是 flex-col 結構，將原本子元素包進捲動容器
            const existingChildren = Array.from(panel.childNodes);
            const scrollWrap = document.createElement('div');
            scrollWrap.className = 'lzh-fs-body-scroll';
            const inner = document.createElement('div');
            inner.className = 'lzh-fs-body-inner';
            existingChildren.forEach((n) => inner.appendChild(n));
            scrollWrap.appendChild(inner);

            panel.innerHTML = '';
            panel.appendChild(topBar);
            panel.appendChild(scrollWrap);
        }
    }

    function getTopmostOpenSheet() {
        const sheets = Array.from(document.querySelectorAll('.lzh-fs-sheet, .lzh-fs-drawer')).filter((el) => {
            if (el.classList.contains('hidden')) return false;
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden';
        });
        if (sheets.length === 0) return null;
        sheets.sort((a, b) => {
            const za = parseInt(window.getComputedStyle(a).zIndex, 10) || 0;
            const zb = parseInt(window.getComputedStyle(b).zIndex, 10) || 0;
            return zb - za;
        });
        return sheets[0];
    }

    function closeTopmostSheet() {
        const top = getTopmostOpenSheet();
        if (!top) return false;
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
            const t = e.touches[0];
            if (t.clientX <= 34 && getTopmostOpenSheet()) {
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

    global.LZHFullScreenSheet = {
        enhance: enhanceModal,
        scanAll,
        closeTopmost: closeTopmostSheet,
        registerTitle(id, title) {
            FULLSCREEN_TITLES[id] = title;
            const el = document.getElementById(id);
            if (el) enhanceModal(el);
        }
    };
})(typeof window !== 'undefined' ? window : globalThis);

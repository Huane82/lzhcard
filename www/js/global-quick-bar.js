/**
 * LZHCard v15.3 — 可拖曳、可貼邊收合之「App 內點詞全域翻譯」極簡懸浮球 (js/global-quick-bar.js)
 *
 * 設計規範：
 *  1. 僅負責切換「App 內全域點詞翻譯」（字卡例句、頁面單字一點即查），絕不觸發 iOS 子母畫面 PiP（子母畫面保留於首頁專屬按鈕）。
 *  2. 仿 Apple AssistiveTouch 互動手感：支援觸控／滑鼠任意拖曳、放開自動平滑貼齊左／右螢幕邊緣、記憶停靠位置與展開／收合狀態。
 *  3. 支援一鍵收合至螢幕邊緣半透明標籤，避免任何情況下遮擋字卡或按鈕。
 *  4. 完整支援繁體中文（zh-TW）、英文（en）、日文（ja）三語介面。
 */
(function (global) {
    'use strict';

    const BAR_ID = 'lzhQuickGlobalBar';
    const STORAGE_TAP_KEY = 'lzhcard_ft_screen_tap_v1';
    const STORAGE_INAPP_KEY = 'lzhcard_inapp_tap_translate';
    const STORAGE_POS_KEY = 'lzhcard_qgb_pos_v2';
    const STORAGE_COLLAPSED_KEY = 'lzhcard_qgb_collapsed_v2';

    let barEl = null;
    let posState = { side: 'right', topRatio: 0.72 };
    let isCollapsed = false;
    let dragState = null;
    let suppressClickUntil = 0;

    function isDesktopWidget() {
        try {
            return document.documentElement.getAttribute('data-widget-mode') === 'desktop';
        } catch (e) {
            return false;
        }
    }

    function getQgbLang() {
        const raw = String(
            (typeof global.getCurrentLanguage === 'function' ? global.getCurrentLanguage() : '') ||
            localStorage.getItem('lzhcard_native_lang') ||
            localStorage.getItem('user_native_lang') ||
            localStorage.getItem('lzhcard_ui_lang') ||
            'zh-TW'
        ).toLowerCase();
        if (raw.startsWith('ja')) return 'ja';
        if (raw.startsWith('en')) return 'en';
        return 'zh-TW';
    }

    function getQgbTexts() {
        const lang = getQgbLang();
        if (lang === 'en') {
            return {
                regionLabel: 'In-app tap-to-translate floating ball',
                on: 'Tap Translate: ON',
                off: 'Tap Translate: OFF',
                shortOn: 'Translate ON',
                shortOff: 'Translate OFF',
                toggleTitle: 'Tap to toggle in-app word translation; drag to move',
                collapseTitle: 'Collapse to screen edge',
                expandTitle: 'Expand tap-translate button',
                dockCamera: 'Photo Scan',
                toastOn: 'In-app tap translation ON (tap any word in card examples to translate)',
                toastOff: 'In-app tap translation OFF'
            };
        }
        if (lang === 'ja') {
            return {
                regionLabel: 'アプリ内タップ翻訳フローティングボール',
                on: 'タップ翻訳：ON',
                off: 'タップ翻訳：OFF',
                shortOn: '翻訳 ON',
                shortOff: '翻訳 OFF',
                toggleTitle: 'タップでアプリ内単語翻訳を切替・ドラッグで移動',
                collapseTitle: '画面端に折りたたむ',
                expandTitle: '翻訳ボタンを展開',
                dockCamera: '写真読取',
                toastOn: 'アプリ内タップ翻訳をオンにしました（例文の単語をタップして即翻訳）',
                toastOff: 'アプリ内タップ翻訳をオフにしました'
            };
        }
        return {
            regionLabel: 'App 內點詞翻譯懸浮球',
            on: '點詞翻譯：開',
            off: '點詞翻譯：關',
            shortOn: '譯 開',
            shortOff: '譯 關',
            toggleTitle: '點擊切換 App 內點詞翻譯，拖曳可任意移動位置',
            collapseTitle: '收合至螢幕邊緣',
            expandTitle: '展開 App 內點詞翻譯懸浮球',
            dockCamera: '拍照收字',
            toastOn: '已開啟 App 內點詞翻譯（字卡例句單字一點即查）',
            toastOff: '已關閉 App 內點詞翻譯'
        };
    }

    function isInAppTapTranslateOn() {
        try {
            if (global.FloatingTranslator && typeof global.FloatingTranslator.isScreenTapEnabled === 'function') {
                return Boolean(global.FloatingTranslator.isScreenTapEnabled());
            }
        } catch (e) {}
        try {
            const v1 = localStorage.getItem(STORAGE_INAPP_KEY);
            if (v1 !== null) return v1 !== 'false';
            const v2 = localStorage.getItem(STORAGE_TAP_KEY);
            if (v2 !== null) return v2 !== 'false';
        } catch (e) {}
        return true;
    }

    function loadPersistedLayout() {
        try {
            const rawPos = localStorage.getItem(STORAGE_POS_KEY);
            if (rawPos) {
                const parsed = JSON.parse(rawPos);
                if (parsed && (parsed.side === 'left' || parsed.side === 'right')) {
                    posState.side = parsed.side;
                }
                if (parsed && Number.isFinite(Number(parsed.topRatio))) {
                    posState.topRatio = Math.min(0.88, Math.max(0.10, Number(parsed.topRatio)));
                }
            }
            isCollapsed = localStorage.getItem(STORAGE_COLLAPSED_KEY) === 'true';
        } catch (e) {}
    }

    function savePersistedLayout() {
        try {
            localStorage.setItem(STORAGE_POS_KEY, JSON.stringify({
                side: posState.side,
                topRatio: Number(posState.topRatio.toFixed(4))
            }));
            localStorage.setItem(STORAGE_COLLAPSED_KEY, isCollapsed ? 'true' : 'false');
        } catch (e) {}
    }

    function getViewportBounds(elWidth, elHeight) {
        const vw = Math.max(320, global.innerWidth || document.documentElement.clientWidth || 390);
        const vh = Math.max(400, global.innerHeight || document.documentElement.clientHeight || 844);
        const safeTop = 58;
        const safeBottom = 92;
        const minTop = Math.min(safeTop, Math.max(12, vh - elHeight - safeBottom));
        const maxTop = Math.max(minTop, vh - elHeight - safeBottom);
        const marginX = isCollapsed ? 0 : 12;
        const minLeft = marginX;
        const maxLeft = Math.max(minLeft, vw - elWidth - marginX);
        return { vw, vh, minTop, maxTop, minLeft, maxLeft };
    }

    function applyPosition(animate) {
        if (!barEl) return;
        const rect = barEl.getBoundingClientRect();
        const w = Math.max(26, rect.width || (isCollapsed ? 28 : 146));
        const h = Math.max(36, rect.height || 44);
        const bounds = getViewportBounds(w, h);
        const rawTop = bounds.minTop + (bounds.maxTop - bounds.minTop) * posState.topRatio;
        const clampedTop = Math.round(Math.min(bounds.maxTop, Math.max(bounds.minTop, rawTop)));
        const targetLeft = posState.side === 'left' ? bounds.minLeft : bounds.maxLeft;

        barEl.style.transition = animate
            ? 'left 0.28s cubic-bezier(0.22, 1, 0.36, 1), top 0.24s cubic-bezier(0.22, 1, 0.36, 1), width 0.22s ease, opacity 0.2s ease, border-radius 0.22s ease'
            : 'none';
        barEl.style.left = `${Math.round(targetLeft)}px`;
        barEl.style.top = `${clampedTop}px`;
        barEl.style.right = 'auto';
        barEl.style.bottom = 'auto';

        barEl.dataset.side = posState.side;
        barEl.dataset.collapsed = isCollapsed ? 'true' : 'false';
        barEl.classList.toggle('lzh-qgb-collapsed', isCollapsed);
        barEl.classList.toggle('lzh-qgb-side-left', posState.side === 'left');
        barEl.classList.toggle('lzh-qgb-side-right', posState.side === 'right');
    }

    function updateBarUI() {
        const texts = getQgbTexts();
        const on = isInAppTapTranslateOn();

        if (barEl) {
            barEl.setAttribute('aria-label', texts.regionLabel);
            barEl.classList.toggle('lzh-qgb-state-on', on);
            barEl.classList.toggle('lzh-qgb-state-off', !on);
        }

        const toggleBtn = document.getElementById('lzhQgbToggleBtn');
        const labelEl = document.getElementById('lzhQgbToggleLabel');
        const collapseBtn = document.getElementById('lzhQgbCollapseBtn');
        const collapseIcon = document.getElementById('lzhQgbCollapseIcon');
        const expandTab = document.getElementById('lzhQgbExpandTab');
        const expandIcon = document.getElementById('lzhQgbExpandIcon');

        if (toggleBtn && labelEl) {
            toggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
            toggleBtn.setAttribute('title', texts.toggleTitle);
            toggleBtn.className = `lzh-qgb-btn ${on ? 'lzh-qgb-toggle-on' : 'lzh-qgb-toggle-off'}`;
            labelEl.textContent = on ? texts.shortOn : texts.shortOff;
        }

        if (collapseBtn) {
            collapseBtn.setAttribute('title', texts.collapseTitle);
            collapseBtn.setAttribute('aria-label', texts.collapseTitle);
        }
        if (collapseIcon) {
            collapseIcon.className = posState.side === 'left'
                ? 'fa-solid fa-chevron-left text-[10px]'
                : 'fa-solid fa-chevron-right text-[10px]';
        }
        if (expandTab) {
            expandTab.setAttribute('title', texts.expandTitle);
            expandTab.setAttribute('aria-label', texts.expandTitle);
        }
        if (expandIcon) {
            expandIcon.className = posState.side === 'left'
                ? 'fa-solid fa-chevron-right text-[10px]'
                : 'fa-solid fa-chevron-left text-[10px]';
        }

        // 同步更新首頁「拍照收字」按鈕三語文案
        const dockCamBtn = document.getElementById('quickActionTranslateBtn');
        const dockCamSpan = dockCamBtn ? dockCamBtn.querySelector('span > span:last-child') : null;
        if (dockCamSpan) dockCamSpan.textContent = texts.dockCamera;

        requestAnimationFrame(() => applyPosition(false));
    }

    function setInAppTranslateState(next, options) {
        const opts = options || {};
        const enabled = Boolean(next);
        try {
            localStorage.setItem(STORAGE_TAP_KEY, enabled ? 'true' : 'false');
            localStorage.setItem(STORAGE_INAPP_KEY, enabled ? 'true' : 'false');
        } catch (e) {}

        // 僅控制 App 內點詞翻譯，絕對不呼叫 handleFloatingTranslatorChange / openIosScreenTranslate
        try {
            if (global.FloatingTranslator && typeof global.FloatingTranslator.setScreenTapEnabled === 'function') {
                global.FloatingTranslator.setScreenTapEnabled(enabled);
            }
        } catch (e) {}

        updateBarUI();
        if (!opts.silent && typeof global.showToast === 'function') {
            const texts = getQgbTexts();
            global.showToast(enabled ? texts.toastOn : texts.toastOff, enabled ? 'success' : 'info');
        }
        return enabled;
    }

    function handleToggleInAppTranslate(e) {
        if (e) e.stopPropagation();
        if (Date.now() < suppressClickUntil) return;
        const next = !isInAppTapTranslateOn();
        setInAppTranslateState(next, { silent: false });
    }

    function setCollapsedState(collapsed, animate) {
        isCollapsed = Boolean(collapsed);
        savePersistedLayout();
        updateBarUI();
        requestAnimationFrame(() => applyPosition(animate !== false));
    }

    function handleToggleCollapse(e) {
        if (e) e.stopPropagation();
        if (Date.now() < suppressClickUntil) return;
        setCollapsedState(!isCollapsed, true);
    }

    function handleQuickPhotoCapture() {
        if (global.PhotoOcrImporter && typeof global.PhotoOcrImporter.open === 'function') {
            global.PhotoOcrImporter.open();
            return;
        }
        if (global.FloatingTranslator && typeof global.FloatingTranslator.openCameraTranslator === 'function') {
            global.FloatingTranslator.openCameraTranslator();
            return;
        }
        if (typeof global.openModal === 'function') {
            global.openModal('batchModal');
        }
    }

    function bindDragHandlers(el) {
        const onPointerDown = (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            const rect = el.getBoundingClientRect();
            dragState = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                origLeft: rect.left,
                origTop: rect.top,
                width: rect.width,
                height: rect.height,
                moved: false
            };
            try {
                el.setPointerCapture(e.pointerId);
            } catch (err) {}
        };

        const onPointerMove = (e) => {
            if (!dragState || e.pointerId !== dragState.pointerId) return;
            const dx = e.clientX - dragState.startX;
            const dy = e.clientY - dragState.startY;
            if (!dragState.moved && Math.hypot(dx, dy) < 6) {
                return;
            }
            if (!dragState.moved) {
                dragState.moved = true;
                el.classList.add('lzh-qgb-dragging');
                el.style.transition = 'none';
            }

            const vw = Math.max(320, global.innerWidth || 390);
            const vh = Math.max(400, global.innerHeight || 844);
            const nextLeft = Math.min(Math.max(4, dragState.origLeft + dx), Math.max(4, vw - dragState.width - 4));
            const nextTop = Math.min(Math.max(46, dragState.origTop + dy), Math.max(46, vh - dragState.height - 64));

            el.style.left = `${Math.round(nextLeft)}px`;
            el.style.top = `${Math.round(nextTop)}px`;
            el.style.right = 'auto';
            el.style.bottom = 'auto';
        };

        const finishDrag = (e) => {
            if (!dragState || (e.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return;
            const wasMoved = dragState.moved;
            try {
                if (e.pointerId !== undefined && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
                    el.releasePointerCapture(e.pointerId);
                }
            } catch (err) {}
            dragState = null;
            el.classList.remove('lzh-qgb-dragging');

            if (wasMoved) {
                suppressClickUntil = Date.now() + 260;
                const rect = el.getBoundingClientRect();
                const vw = Math.max(320, global.innerWidth || 390);
                const centerX = rect.left + rect.width / 2;
                posState.side = centerX < vw / 2 ? 'left' : 'right';

                const bounds = getViewportBounds(rect.width, rect.height);
                const span = Math.max(1, bounds.maxTop - bounds.minTop);
                posState.topRatio = Math.min(1, Math.max(0, (rect.top - bounds.minTop) / span));

                savePersistedLayout();
                updateBarUI();
                requestAnimationFrame(() => applyPosition(true));
            }
        };

        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('pointermove', onPointerMove);
        el.addEventListener('pointerup', finishDrag);
        el.addEventListener('pointercancel', finishDrag);
    }

    function mount() {
        if (isDesktopWidget()) return;
        loadPersistedLayout();

        const existing = document.getElementById(BAR_ID);
        if (existing) {
            barEl = existing;
            updateBarUI();
            return;
        }

        const bar = document.createElement('div');
        bar.id = BAR_ID;
        bar.setAttribute('role', 'region');
        bar.setAttribute('aria-label', 'App 內點詞翻譯懸浮球');

        bar.innerHTML = `
            <div class="lzh-qgb-expanded-wrap">
                <button type="button" id="lzhQgbToggleBtn" class="lzh-qgb-btn lzh-qgb-toggle-on" aria-pressed="true">
                    <span class="lzh-qgb-dot"></span>
                    <i class="fa-solid fa-language text-sm"></i>
                    <span id="lzhQgbToggleLabel">譯 開</span>
                </button>
                <button type="button" id="lzhQgbCollapseBtn" class="lzh-qgb-collapse-btn" aria-label="收合至邊緣">
                    <i id="lzhQgbCollapseIcon" class="fa-solid fa-chevron-right text-[10px]"></i>
                </button>
            </div>
            <button type="button" id="lzhQgbExpandTab" class="lzh-qgb-expand-tab" aria-label="展開懸浮翻譯球">
                <span class="lzh-qgb-dot"></span>
                <i id="lzhQgbExpandIcon" class="fa-solid fa-chevron-left text-[10px]"></i>
            </button>
        `;

        document.body.appendChild(bar);
        barEl = bar;

        document.getElementById('lzhQgbToggleBtn').addEventListener('click', handleToggleInAppTranslate);
        document.getElementById('lzhQgbCollapseBtn').addEventListener('click', handleToggleCollapse);
        document.getElementById('lzhQgbExpandTab').addEventListener('click', (e) => {
            if (e) e.stopPropagation();
            if (Date.now() < suppressClickUntil) return;
            setCollapsedState(false, true);
        });

        bindDragHandlers(bar);

        global.addEventListener('resize', () => applyPosition(false));
        global.addEventListener('orientationchange', () => setTimeout(() => applyPosition(false), 120));
        global.addEventListener('lzh:inapp-tap-translate-changed', () => updateBarUI());
        global.addEventListener('lzh:language-changed', () => updateBarUI());

        updateBarUI();
        requestAnimationFrame(() => applyPosition(false));
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mount);
    } else {
        mount();
    }

    global.LZHGlobalQuickBar = {
        mount,
        refresh: updateBarUI,
        toggleTranslate: handleToggleInAppTranslate,
        setTranslateEnabled: setInAppTranslateState,
        isTranslateEnabled: isInAppTapTranslateOn,
        setCollapsed: setCollapsedState,
        isCollapsed: () => isCollapsed,
        getPosition: () => ({ ...posState }),
        openPhotoCapture: handleQuickPhotoCapture
    };
})(typeof window !== 'undefined' ? window : globalThis);

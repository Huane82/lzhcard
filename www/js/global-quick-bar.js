/**
 * LZHCard v15 — 極簡「全域翻譯開關 + 快速拍照收入字庫」浮動列 (js/global-quick-bar.js)
 * 需求 #4：
 *  - 移除 App 內不直覺、佔畫面的多頁籤懸浮視窗
 *  - 只保留一組清清楚楚的浮動控制條：
 *     1) 「全域翻譯：開 / 關」狀態清楚一目了然，一鍵切換全域翻譯（劃詞點詞查字＋Android 系統懸浮翻譯）
 *     2) 「拍照收字」按鈕，一鍵啟動拍照 OCR 直接收入單字庫
 */
(function (global) {
    'use strict';

    const BAR_ID = 'lzhQuickGlobalBar';

    function isDesktopWidget() {
        try {
            return document.documentElement.getAttribute('data-widget-mode') === 'desktop';
        } catch (e) {
            return false;
        }
    }

    function isGlobalTranslateOn() {
        if (typeof global.getMasterFloatingEnabledState === 'function') {
            return Boolean(global.getMasterFloatingEnabledState());
        }
        return localStorage.getItem('lzhcard_floating_translator_enabled') !== 'false';
    }

    function updateBarUI() {
        const toggleBtn = document.getElementById('lzhQgbToggleBtn');
        const labelEl = document.getElementById('lzhQgbToggleLabel');
        if (!toggleBtn || !labelEl) return;

        const on = isGlobalTranslateOn();
        toggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
        toggleBtn.className = `lzh-qgb-btn ${on ? 'lzh-qgb-toggle-on' : 'lzh-qgb-toggle-off'}`;
        labelEl.textContent = on ? '全域翻譯：開' : '全域翻譯：關';
    }

    async function handleToggleGlobalTranslate() {
        const next = !isGlobalTranslateOn();
        try {
            if (typeof global.handleFloatingTranslatorChange === 'function') {
                await global.handleFloatingTranslatorChange(next);
            } else if (global.FloatingTranslator && typeof global.FloatingTranslator.setEnabled === 'function') {
                global.FloatingTranslator.setEnabled(next);
            } else {
                localStorage.setItem('lzhcard_floating_translator_enabled', next ? 'true' : 'false');
            }
        } catch (e) {
            localStorage.setItem('lzhcard_floating_translator_enabled', next ? 'true' : 'false');
        }
        // 同步啟用／關閉字卡例句點字翻譯（確保電腦與手機點擊例句單字立刻跳翻譯）
        try {
            if (global.FloatingTranslator && typeof global.FloatingTranslator.setScreenTapEnabled === 'function') {
                global.FloatingTranslator.setScreenTapEnabled(next);
            }
            if (global.FloatingTranslator && typeof global.FloatingTranslator.closePanel === 'function') {
                global.FloatingTranslator.closePanel();
            }
        } catch (e) {}

        updateBarUI();
        if (typeof global.showToast === 'function') {
            global.showToast(
                next ? '已開啟全域翻譯（點字或選取單字即可即時翻譯）' : '已關閉全域翻譯',
                next ? 'success' : 'info'
            );
        }
    }

    function handleQuickPhotoCapture() {
        if (global.PhotoOcrImporter && typeof global.PhotoOcrImporter.open === 'function') {
            global.PhotoOcrImporter.open();
            return;
        }
        if (global.FloatingTranslator && typeof global.FloatingTranslator.openPanel === 'function') {
            global.FloatingTranslator.openPanel('camera', 'translator');
            return;
        }
        if (typeof global.openModal === 'function') {
            global.openModal('batchModal');
        }
    }

    function mount() {
        if (isDesktopWidget()) return;
        if (document.getElementById(BAR_ID)) {
            updateBarUI();
            return;
        }

        const bar = document.createElement('div');
        bar.id = BAR_ID;
        bar.setAttribute('role', 'region');
        bar.setAttribute('aria-label', '全域翻譯與快速拍照收字');

        const isElectronApp = Boolean(global.LZHDesktopWidget && global.LZHDesktopWidget.isElectron);

        bar.innerHTML = `
            <button type="button" id="lzhQgbToggleBtn" class="lzh-qgb-btn lzh-qgb-toggle-on" title="點擊切換全域翻譯開關">
                <span class="lzh-qgb-dot"></span>
                <i class="fa-solid fa-language text-sm"></i>
                <span id="lzhQgbToggleLabel">全域翻譯：開</span>
            </button>
            <button type="button" id="lzhQgbCameraBtn" class="lzh-qgb-btn lzh-qgb-camera" title="拍照快速辨識單字並收入字庫">
                <i class="fa-solid fa-camera text-sm"></i>
                <span>拍照收字</span>
            </button>
            ${isElectronApp ? `
            <button type="button" id="lzhQgbDesktopFloatBtn" class="lzh-qgb-btn lzh-qgb-camera" title="開啟或隱藏電腦桌面懸浮翻譯小視窗 (Alt+T)">
                <i class="fa-solid fa-window-restore text-sm text-[#007AFF]"></i>
                <span>懸浮視窗</span>
            </button>
            <button type="button" id="lzhQgbDesktopPetBtn" class="lzh-qgb-btn lzh-qgb-camera" title="顯示或隱藏桌面狐狸桌寵">
                <span>🦊 桌寵</span>
            </button>
            ` : ''}
        `;

        document.body.appendChild(bar);

        document.getElementById('lzhQgbToggleBtn').addEventListener('click', handleToggleGlobalTranslate);
        document.getElementById('lzhQgbCameraBtn').addEventListener('click', handleQuickPhotoCapture);
        const deskFloatBtn = document.getElementById('lzhQgbDesktopFloatBtn');
        if (deskFloatBtn && global.LZHDesktopWidget && typeof global.LZHDesktopWidget.toggleFloatingWidgetWindow === 'function') {
            deskFloatBtn.addEventListener('click', () => global.LZHDesktopWidget.toggleFloatingWidgetWindow());
        }
        const deskPetBtn = document.getElementById('lzhQgbDesktopPetBtn');
        if (deskPetBtn && global.LZHDesktopWidget && typeof global.LZHDesktopWidget.togglePetWindow === 'function') {
            deskPetBtn.addEventListener('click', () => global.LZHDesktopWidget.togglePetWindow());
        }

        // 勾掛現有 updateFloatingMasterSwitchUI 保持同步
        const origSync = global.updateFloatingMasterSwitchUI;
        if (typeof origSync === 'function' && !origSync._lzhQgbWrapped) {
            const wrapped = function () {
                const res = origSync.apply(this, arguments);
                updateBarUI();
                return res;
            };
            wrapped._lzhQgbWrapped = true;
            global.updateFloatingMasterSwitchUI = wrapped;
        }

        updateBarUI();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mount);
    } else {
        mount();
    }

    global.LZHGlobalQuickBar = {
        mount,
        refresh: updateBarUI,
        toggleTranslate: handleToggleGlobalTranslate,
        openPhotoCapture: handleQuickPhotoCapture
    };
})(typeof window !== 'undefined' ? window : globalThis);

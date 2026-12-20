/**
 * LZHCard v19.0.0 — 全遊戲統一原神／視覺小說式「嚴格逐句點擊推進」對話引擎 (js/world3d/dialogue-runner.js)
 *
 * 設計規範：
 *  1. 每一句台詞與每一個動作細分節點皆採平滑打字機顯字，打字中點擊立刻補全全文；
 *     打字完成後顯示右下脈動向量提示「點擊螢幕繼續 / Tap to continue / タップして続ける」，
 *     必須等待玩家主動點擊螢幕（或空白鍵／Enter）才會推進至下一句，絕不自動跳過！
 *  2. 等待點擊期間持續驅動 onIdleTick(sec, dt) 與 engine.renderFrame()，3D 場景保持 100% 動態運轉。
 *  3. 深曜黑高對比毛玻璃卡片、零 Emoji、三語完整支援、完整回收所有事件監聽防止重複 resolve 或卡死。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});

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
        const l = getUiLang();
        if (l === 'en') return en;
        if (l === 'ja') return ja;
        return zh;
    }

    function playSoftTapChime() {
        try {
            const Ctx = global.AudioContext || global.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(680, now);
            osc.frequency.exponentialRampToValueAtTime(980, now + 0.055);
            gain.gain.setValueAtTime(0.032, now);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.08);
            setTimeout(() => { try { ctx.close(); } catch (_) {} }, 250);
        } catch (_) {}
    }

    function createDialogueRunner(opts) {
        const {
            rootEl,
            uiLayer,
            engine,
            badgeText = '',
            skipBtnHtml = '',
            isDisposed = () => false
        } = opts;

        let activeCancel = null;

        function renderFrame(speaker, shownText, showTapHint, customTopBadge = '') {
            const badge = customTopBadge || badgeText || tr('序章 · 異界轉生', 'PROLOGUE · REINCARNATION', 'プロローグ・異界転生');
            uiLayer.innerHTML = `
                <div class="flex items-center justify-between gap-2 pointer-events-auto">
                    <div class="px-3.5 py-1 rounded-full backdrop-blur-md text-[10.5px] font-semibold text-white/90 tracking-wider shadow-lg" style="background:rgba(8,12,24,0.78);border:1px solid rgba(255,255,255,0.2);">
                        ${badge}
                    </div>
                    <div class="flex items-center gap-2">${skipBtnHtml}</div>
                </div>
                <div class="max-w-2xl w-full mx-auto mb-2 px-5 py-4 rounded-2xl backdrop-blur-xl text-center shadow-2xl select-none" style="background:rgba(8,12,24,0.90);border:1px solid rgba(255,255,255,0.22);">
                    ${speaker ? `<div class="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-sky-300 mb-1.5"><span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span><span>${speaker}</span></div>` : ''}
                    <div id="lzhDlgBodyText" class="text-xs sm:text-sm font-medium text-white leading-relaxed min-h-[1.5rem]">${shownText}</div>
                    <div id="lzhTapContinueHint" class="mt-2.5 flex items-center justify-end gap-1 text-[10.5px] font-bold tracking-wider text-sky-300 transition-opacity duration-200 ${showTapHint ? 'opacity-100 animate-pulse' : 'opacity-0'}">
                        <span>${tr('點擊螢幕繼續', 'Tap to continue', 'タップして続ける')}</span>
                        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                    </div>
                </div>
            `;
        }

        /**
         * 嚴格顯示單句台詞並等待玩家點擊螢幕（或 Space / Enter）才 resolve。
         * 打字中點擊 → 瞬間補全整句；已顯完點擊 → 播放輕脆音效並推進！
         */
        function say(speaker, fullLine, onIdleTick, options = {}) {
            if (activeCancel) {
                try { activeCancel(); } catch (_) {}
                activeCancel = null;
            }
            const text = String(fullLine || '');
            const chars = Array.from(text);
            const charMs = Math.max(12, Number(options.charMs) || 24);
            const customBadge = options.badge || '';

            return new Promise((resolve) => {
                let done = false;
                let raf = 0;
                let typingDone = chars.length === 0;
                let revealedCount = typingDone ? chars.length : 1;
                let finishedTypingAt = typingDone ? performance.now() : 0;
                const startedAt = performance.now();
                let prevNow = startedAt;

                renderFrame(speaker, typingDone ? text : chars.slice(0, 1).join(''), typingDone, customBadge);

                const cleanup = () => {
                    if (raf) cancelAnimationFrame(raf);
                    rootEl.removeEventListener('pointerdown', onPointerDown, true);
                    document.removeEventListener('keydown', onKeyDown, true);
                };

                const finish = (playSound = true, skipped = false) => {
                    if (done) return;
                    done = true;
                    cleanup();
                    if (activeCancel === cancelSelf) activeCancel = null;
                    if (playSound) playSoftTapChime();
                    resolve({ skipped });
                };

                const cancelSelf = () => finish(false, true);
                activeCancel = cancelSelf;

                const handleUserAdvance = (fromSkipBtn = false) => {
                    if (fromSkipBtn) {
                        finish(false, true);
                        return;
                    }
                    const now = performance.now();
                    if (!typingDone) {
                        if (now - startedAt < 120) return;
                        typingDone = true;
                        revealedCount = chars.length;
                        finishedTypingAt = now;
                        const bodyEl = uiLayer.querySelector('#lzhDlgBodyText');
                        const hintEl = uiLayer.querySelector('#lzhTapContinueHint');
                        if (bodyEl) bodyEl.textContent = text;
                        if (hintEl) {
                            hintEl.classList.remove('opacity-0');
                            hintEl.classList.add('opacity-100', 'animate-pulse');
                        }
                        return;
                    }
                    if (now - finishedTypingAt < 180) return;
                    finish(true, false);
                };

                const onPointerDown = (e) => {
                    if (e.target && e.target.closest && e.target.closest('button')) {
                        if (e.target.closest('#lzhPrologueSkipActBtn')) {
                            e.preventDefault();
                            e.stopPropagation();
                            handleUserAdvance(true);
                        }
                        return;
                    }
                    handleUserAdvance(false);
                };

                const onKeyDown = (e) => {
                    if (e.code === 'Space' || e.code === 'Enter') {
                        e.preventDefault();
                        handleUserAdvance(false);
                    }
                };

                rootEl.addEventListener('pointerdown', onPointerDown, true);
                document.addEventListener('keydown', onKeyDown, true);

                const step = (now) => {
                    if (done || isDisposed()) {
                        finish(false, true);
                        return;
                    }
                    const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
                    prevNow = now;

                    if (!typingDone) {
                        const want = Math.min(chars.length, Math.max(1, Math.floor((now - startedAt) / charMs) + 1));
                        if (want !== revealedCount) {
                            revealedCount = want;
                            const bodyEl = uiLayer.querySelector('#lzhDlgBodyText');
                            if (bodyEl) bodyEl.textContent = chars.slice(0, revealedCount).join('');
                        }
                        if (revealedCount >= chars.length) {
                            typingDone = true;
                            finishedTypingAt = now;
                            const hintEl = uiLayer.querySelector('#lzhTapContinueHint');
                            if (hintEl) {
                                hintEl.classList.remove('opacity-0');
                                hintEl.classList.add('opacity-100', 'animate-pulse');
                            }
                        }
                    }

                    if (typeof onIdleTick === 'function') {
                        onIdleTick(now / 1000, dt);
                    }
                    try { engine.renderFrame(); } catch (_) {}
                    raf = requestAnimationFrame(step);
                };
                raf = requestAnimationFrame(step);
            });
        }

        /**
         * 連續播放多句台詞陣列，確保「每一句話都嚴格停下來等待玩家點擊」！
         */
        async function saySequence(entries, onIdleTick) {
            for (const item of entries) {
                if (isDisposed()) return { skipped: true };
                const res = await say(item.speaker || '', item.text || '', item.onIdleTick || onIdleTick, item.options || {});
                if (res && res.skipped) return res;
            }
            return { skipped: false };
        }

        /**
         * 顯示過場進行中字幕（不帶點擊提示，待動作結束後立即接 say() 停格等點擊）
         */
        function showActionBanner(speaker, text, customBadge = '') {
            renderFrame(speaker, text, false, customBadge);
        }

        function dispose() {
            if (activeCancel) {
                try { activeCancel(); } catch (_) {}
                activeCancel = null;
            }
        }

        return {
            say,
            saySequence,
            showActionBanner,
            dispose
        };
    }

    MODS.DialogueRunner = {
        createDialogueRunner
    };
})(typeof window !== 'undefined' ? window : globalThis);

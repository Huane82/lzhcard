/**
 * LZHCard v15 — 三步驟互動式「做中學」新手引導 (js/interactive-tour.js)
 * 需求 #6：解決原本教學讓人看不懂要幹嘛的問題
 * 特色：
 *  - 由狐耳嚮導「小狐」以幽默活潑的口吻帶你親手做完 3 件核心操作：
 *    步驟 1：點一下翻轉示範字卡（看正面例句 → 翻面看中文）
 *    步驟 2：試按下方 4 顆記憶評分按鈕，體驗系統自動排程
 *    步驟 3：一鍵收錄一個單字（免 AI 額度秒填！）
 *  - 每一步只有一句白話說明＋實際互動＋明確「跳過教學」按鈕
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'interactiveTourModal';
    const DONE_KEY = 'lzhcard_tour_v15_done';

    let step = 1;
    let demoFlipped = false;
    let demoRated = '';
    let demoAdded = false;

    function getGuideAvatar() {
        if (global.LZHCompanion && typeof global.LZHCompanion.getGuideAvatarUrl === 'function') {
            return global.LZHCompanion.getGuideAvatarUrl();
        }
        return 'images/logo-fox.svg';
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.className = 'hidden fixed inset-0 z-[92] bg-slate-900/60 flex items-center justify-center p-4';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhTourHost" class="w-full max-w-lg mx-auto"></div>`;
        document.body.appendChild(el);
        if (global.LZHFullScreenSheet && typeof global.LZHFullScreenSheet.enhance === 'function') {
            global.LZHFullScreenSheet.enhance(el);
        }
        return el;
    }

    function render() {
        const host = document.getElementById('lzhTourHost');
        if (!host) return;

        const progressDots = [1, 2, 3].map((i) => `
            <div class="h-1.5 flex-1 rounded-full transition-all ${i <= step ? 'bg-[#007AFF]' : 'bg-slate-200 dark:bg-slate-700'}"></div>
        `).join('');

        let guideLine = '';
        let bodyHtml = '';

        if (step === 1) {
            guideLine = demoFlipped
                ? '答對啦～背面有中文釋義和完整翻譯！按「下一步」來試試記憶評分吧！'
                : '嗨！我是你的嚮導「小狐」🦊 別看一大堆說明了，直接動手最快！點一下下面這張字卡翻面看看吧～';
            bodyHtml = `
                <div class="space-y-4">
                    <div class="text-xs font-semibold uppercase tracking-wider text-[#007AFF]">步驟 1 / 3 · 認識字卡</div>
                    <h3 class="text-xl font-bold text-slate-900 dark:text-white">點一下字卡翻面看答案</h3>
                    <div id="lzhTourDemoCard" role="button" tabindex="0" class="cursor-pointer select-none rounded-2xl p-6 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C1C1E] shadow-md transition-all hover:shadow-lg text-center space-y-3">
                        ${!demoFlipped ? `
                            <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/10 text-[#007AFF]">正面 · 點此翻面</div>
                            <div class="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">serendipity</div>
                            <div class="text-sm text-slate-500 font-mono">/ˌser.ənˈdɪp.ə.ti/</div>
                            <div class="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#2C2C2E] rounded-xl px-3.5 py-2.5 text-left">
                                "Finding this quiet café was pure <strong>serendipity</strong>."
                            </div>
                        ` : `
                            <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">背面 · 已翻面 ✓</div>
                            <div class="text-2xl font-bold text-[#007AFF] dark:text-[#64D2FF]">意外發現美好事物的幸運</div>
                            <div class="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#2C2C2E] rounded-xl px-3.5 py-2.5 text-left space-y-1">
                                <div>"Finding this quiet café was pure serendipity."</div>
                                <div class="text-slate-400">找到這間安靜的咖啡廳真是意外的幸運。</div>
                            </div>
                        `}
                    </div>
                </div>
            `;
        } else if (step === 2) {
            guideLine = demoRated
                ? `讚喔！你選了「${demoRated}」，系統會用 FSRS 記憶演算法在你快忘記前剛剛好提醒你複習，完全不用自己排時間！`
                : '翻完面後，只要誠實告訴系統你對這字的熟悉度就好。隨便點一顆下面的按鈕試試手感！';
            const btns = [
                { id: '不熟悉', sub: '10 分鐘後', cls: 'bg-rose-500 text-white' },
                { id: '模糊', sub: '1 天後', cls: 'bg-amber-500 text-white' },
                { id: '已掌握', sub: '4 天後', cls: 'bg-emerald-500 text-white' },
                { id: '秒答', sub: '12 天後', cls: 'bg-[#007AFF] text-white' }
            ];
            bodyHtml = `
                <div class="space-y-4">
                    <div class="text-xs font-semibold uppercase tracking-wider text-[#007AFF]">步驟 2 / 3 · 記憶評分</div>
                    <h3 class="text-xl font-bold text-slate-900 dark:text-white">依記憶程度點一顆按鈕</h3>
                    <div class="grid grid-cols-2 gap-2.5">
                        ${btns.map((b) => `
                            <button type="button" data-tour-rate="${b.id}" class="p-3.5 rounded-2xl font-bold ${b.cls} ${demoRated === b.id ? 'ring-4 ring-offset-2 ring-[#007AFF]/50 scale-[1.02]' : 'opacity-90 hover:opacity-100'} transition flex flex-col items-center cursor-pointer">
                                <span class="text-sm">${b.id}</span>
                                <span class="text-[11px] opacity-85 mt-0.5">${b.sub}</span>
                            </button>
                        `).join('')}
                    </div>
                    ${demoRated ? `<div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold text-center">✓ 已體驗記憶排程！準備進入最後一步</div>` : ''}
                </div>
            `;
        } else {
            guideLine = demoAdded
                ? '太有效率了！內建辭典直接秒填，零等待也不消耗 AI 額度！現在就開始你的第一輪刷卡吧～'
                : '最後一招：加單字！點一下「一鍵加入示範單字」，感受不用打釋義也不耗 AI 額度的秒填速度！';
            bodyHtml = `
                <div class="space-y-4">
                    <div class="text-xs font-semibold uppercase tracking-wider text-[#007AFF]">步驟 3 / 3 · 秒速收錄單字</div>
                    <h3 class="text-xl font-bold text-slate-900 dark:text-white">內建辭典免額度自動填入</h3>
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 space-y-3">
                        <div class="flex items-center gap-2">
                            <input id="lzhTourWordInput" type="text" value="resilient" class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-semibold" placeholder="輸入英文單字，例如 resilient">
                            <button type="button" id="lzhTourAddBtn" class="px-4 py-2.5 rounded-xl apple-btn-primary text-sm shrink-0 cursor-pointer">
                                ${demoAdded ? '✓ 已收錄' : '一鍵加入'}
                            </button>
                        </div>
                        <div id="lzhTourPreview" class="${demoAdded ? '' : 'hidden'} p-3 rounded-xl bg-[#007AFF]/8 text-xs space-y-1">
                            <div class="font-bold text-[#007AFF]">✓ 已從內建辭典自動填入（0 AI 額度）</div>
                            <div class="text-slate-700 dark:text-slate-200"><strong>resilient</strong> (adj.) 有彈性的；能迅速復原的</div>
                            <div class="text-slate-500 dark:text-slate-400">"She remained resilient despite all the challenges."</div>
                        </div>
                    </div>
                </div>
            `;
        }

        const canNext = (step === 1 && demoFlipped) || (step === 2 && Boolean(demoRated)) || (step === 3 && demoAdded);

        host.innerHTML = `
            <div class="space-y-5 py-2">
                <div class="flex items-center gap-2">${progressDots}</div>

                <!-- 狐耳嚮導對話氣泡 -->
                <div class="flex items-start gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 shadow-xs">
                    <img src="${getGuideAvatar()}" alt="小狐嚮導" class="w-12 h-12 rounded-2xl object-cover shrink-0 bg-[#007AFF]/10">
                    <div class="min-w-0">
                        <div class="text-xs font-bold text-[#007AFF]">小狐 · 專屬嚮導</div>
                        <p class="text-sm text-slate-700 dark:text-slate-200 leading-relaxed mt-0.5">${guideLine}</p>
                    </div>
                </div>

                ${bodyHtml}

                <div class="flex items-center justify-between pt-2 gap-3">
                    <button type="button" id="lzhTourSkipBtn" class="px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer">
                        跳過教學
                    </button>
                    <div class="flex items-center gap-2">
                        ${step > 1 ? `<button type="button" id="lzhTourPrevBtn" class="px-4 py-2.5 rounded-xl bg-slate-200/80 dark:bg-slate-700 text-sm font-semibold cursor-pointer">上一步</button>` : ''}
                        <button type="button" id="lzhTourNextBtn" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer ${canNext ? '' : 'opacity-60'}">
                            ${step < 3 ? '下一步' : '開始學習！'}
                        </button>
                    </div>
                </div>
            </div>
        `;

        // Bind events
        const demoCard = document.getElementById('lzhTourDemoCard');
        if (demoCard) {
            demoCard.addEventListener('click', () => {
                demoFlipped = !demoFlipped;
                render();
            });
        }
        host.querySelectorAll('[data-tour-rate]').forEach((btn) => {
            btn.addEventListener('click', () => {
                demoRated = btn.getAttribute('data-tour-rate') || '已掌握';
                render();
            });
        });
        const addBtn = document.getElementById('lzhTourAddBtn');
        if (addBtn) {
            addBtn.addEventListener('click', () => {
                const inp = document.getElementById('lzhTourWordInput');
                const w = (inp && inp.value ? inp.value.trim() : 'resilient') || 'resilient';
                demoAdded = true;
                try {
                    if (global.LZHDictionary && typeof global.LZHDictionary.lookup === 'function') {
                        const hit = global.LZHDictionary.lookup(w);
                        if (hit && typeof global.words !== 'undefined' && Array.isArray(global.words)) {
                            const exists = global.words.some((c) => String(c.word || '').toLowerCase() === w.toLowerCase());
                            if (!exists && typeof global.createDefaultCard === 'function') {
                                global.words.unshift(global.createDefaultCard({
                                    word: hit.word || w,
                                    pos: hit.pos || 'adj.',
                                    meaning: hit.meaning || '有彈性的；能迅速復原的',
                                    phonetic: hit.phonetic || '/rɪˈzɪl.jənt/',
                                    sentence: hit.sentence || 'She remained resilient despite all the challenges.',
                                    translation: hit.translation || '儘管面臨重重挑戰，她依然保持韌性。',
                                    category: '預設字庫'
                                }));
                                if (typeof global.saveStorage === 'function') global.saveStorage();
                            }
                        }
                    }
                } catch (e) {}
                render();
            });
        }

        const skipBtn = document.getElementById('lzhTourSkipBtn');
        if (skipBtn) skipBtn.addEventListener('click', () => close(true));
        const prevBtn = document.getElementById('lzhTourPrevBtn');
        if (prevBtn) prevBtn.addEventListener('click', () => { step = Math.max(1, step - 1); render(); });
        const nextBtn = document.getElementById('lzhTourNextBtn');
        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                if (step < 3) {
                    step += 1;
                    render();
                } else {
                    close(true);
                    if (typeof global.showToast === 'function') {
                        global.showToast('新手教學完成！點「開始刷卡」就能立即背單字', 'success');
                    }
                }
            });
        }
    }

    function open(opts = {}) {
        step = 1;
        demoFlipped = false;
        demoRated = '';
        demoAdded = false;
        const modal = ensureModal();
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        render();
        if (opts && opts.replay) {
            try { localStorage.removeItem(DONE_KEY); } catch (e) {}
        }
    }

    function close(markDone = true) {
        const modal = document.getElementById(MODAL_ID);
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
        if (markDone) {
            try {
                localStorage.setItem(DONE_KEY, 'true');
                localStorage.setItem('lzhcard_onboarding_v2_done', 'true');
            } catch (e) {}
        }
    }

    // 覆蓋舊版複雜難懂的引導入口，改用 3 步驟互動教學
    function hookLegacyTour() {
        global.LZHInteractiveTour = { open, close };
        global.startInteractiveTour = (opts) => open(opts || { replay: true });
        if (global.OnboardingTour) {
            global.OnboardingTour.start = (opts) => open(opts || {});
            global.OnboardingTour.replay = () => open({ replay: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', hookLegacyTour);
    } else {
        hookLegacyTour();
    }

    global.LZHInteractiveTour = { open, close };
})(typeof window !== 'undefined' ? window : globalThis);

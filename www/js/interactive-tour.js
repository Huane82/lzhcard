/**
 * LZHCard v15.4.2 — 四步驟主動回想互動式「做中學」新手引導 (js/interactive-tour.js)
 * 符合記憶科學的主動回想流程（支援繁體中文 / 英文 / 日文三語）：
 *  - 步驟 1 / 4：看單字與例句，先在腦中回想中文意思，想好後按「下一步」
 *  - 步驟 2 / 4：點一下字卡翻面揭曉答案，小狐提問「跟你想的一樣嗎？」（絕不說答對啦）
 *  - 步驟 3 / 4：依真實記憶程度按下四顆 FSRS 評分按鈕，體驗智慧自動排程
 *  - 步驟 4 / 4：內建辭典一鍵秒收錄單字（0 AI 額度）
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'interactiveTourModal';
    const DONE_KEY = 'lzhcard_tour_v15_done';
    const TOTAL_STEPS = 4;

    let isOpen = false;
    let step = 1;
    let step1Nudged = false;
    let demoFlipped = false;
    let demoRated = '';
    let demoAdded = false;

    function getTourLang() {
        try {
            const raw = String(
                localStorage.getItem('lzhcard_native_lang') ||
                localStorage.getItem('lzhcard_ui_lang') ||
                'zh-TW'
            ).toLowerCase();
            if (raw.startsWith('en')) return 'en';
            if (raw.startsWith('ja')) return 'ja';
        } catch (e) {}
        return 'zh-TW';
    }

    function getCopy() {
        const lang = getTourLang();
        if (lang === 'en') {
            return {
                guideName: 'Kohaku · Your Study Guide',
                guideAlt: 'Kohaku Guide',
                skip: 'Skip Tour',
                prev: 'Back',
                next: 'Next',
                flipAction: 'Flip to Reveal',
                finish: 'Start Learning!',
                pronounce: 'Listen',
                toastDone: 'Tour complete! Tap "Start Studying" to begin your first review.',
                demoMeaning: 'Finding something wonderful by chance',
                demoTranslation: 'Finding this quiet café was pure serendipity.',
                step1Tag: 'Step 1 / 4 · Active Recall',
                step1Title: 'Think of the meaning first',
                step1Badge: 'Front · Think First',
                step1Guide: 'Hi! I’m Kohaku 🦊 The secret to lasting memory is active recall. Read the word and sentence below, think of its meaning in your head, then tap "Next" to flip!',
                step1Nudge: 'Hold on! Try picturing the meaning in your head first, then tap "Next" below to flip and check.',
                step2Tag: 'Step 2 / 4 · Flip & Check',
                step2TitleBefore: 'Tap the card to reveal the answer',
                step2TitleAfter: 'Did it match what you had in mind?',
                step2BadgeFront: 'Front · Tap Here to Flip',
                step2BadgeBack: 'Back · Answer Revealed ✓',
                step2CheckPrompt: '🤔 Did it match what you had in mind?',
                step2GuideBefore: 'Got a meaning in mind? Tap the flashcard below to flip it over and check!',
                step2GuideAfter: 'Revealed! Did it match what you had in mind? Either way is great progress — tap "Next" to try the 4 memory buttons!',
                step3Tag: 'Step 3 / 4 · Memory Rating',
                step3Title: 'Tap one of the 4 recall buttons',
                step3SubPrompt: 'Did it match what you had in mind? Pick the button that best reflects your memory:',
                step3GuideBefore: 'Did it match what you thought? Tap one of the 4 buttons honestly — FSRS will automatically schedule your next optimal review!',
                step3GuideAfter: (label, sub) => `Awesome! You tapped "${label}" (next review: ${sub}). FSRS reminds you right before you forget — tap "Next" for the final tip!`,
                step3Confirmed: '✓ FSRS schedule set! Ready for the last step.',
                step4Tag: 'Step 4 / 4 · Instant Word Capture',
                step4Title: 'Auto-fill from built-in dictionary (0 AI quota)',
                step4GuideBefore: 'Last trick: adding words! Tap "Quick Add" to see how our built-in dictionary fills everything instantly with 0 AI quota.',
                step4GuideAfter: 'Super fast! Built-in dictionary fills meanings and examples with 0 AI quota. Let’s start your first study round!',
                step4Placeholder: 'Type an English word, e.g. resilient',
                step4BtnAdd: 'Quick Add',
                step4BtnAdded: '✓ Added',
                step4PreviewBadge: '✓ Auto-filled from built-in dictionary (0 AI quota)',
                step4PreviewMeaning: 'able to recover quickly from difficulties',
                buttons: [
                    { key: 'again', label: 'Again', sub: '10 min', cls: 'bg-rose-500 text-white' },
                    { key: 'hard', label: 'Hard', sub: '1 day', cls: 'bg-amber-500 text-white' },
                    { key: 'good', label: 'Good', sub: '4 days', cls: 'bg-emerald-500 text-white' },
                    { key: 'easy', label: 'Easy', sub: '12 days', cls: 'bg-[#007AFF] text-white' }
                ]
            };
        }
        if (lang === 'ja') {
            return {
                guideName: '小狐 · 専属ガイド',
                guideAlt: '小狐ガイド',
                skip: 'スキップ',
                prev: '戻る',
                next: '次へ',
                flipAction: 'めくって確認',
                finish: '学習を始める！',
                pronounce: '発音を聴く',
                toastDone: 'チュートリアル完了！「学習開始」からすぐに単語帳を始められます。',
                demoMeaning: '思いがけない素敵な偶然の幸運',
                demoTranslation: 'この静かなカフェを見つけたのは本当に素敵な偶然だった。',
                step1Tag: 'ステップ 1 / 4 · まず思い出す',
                step1Title: 'まず頭の中で意味を思い出してみよう',
                step1Badge: '表面 · まず考えてみよう',
                step1Guide: 'こんにちは！案内役の「小狐」だよ🦊 記憶に定着させるコツは「思い出すこと」！下の単語と例文を見て頭の中で意味を想像したら、「次へ」を押してね！',
                step1Nudge: 'ちょっと待って！先に頭の中で意味を思い出してから、下の「次へ」を押してめくろうね～',
                step2Tag: 'ステップ 2 / 4 · めくって確認',
                step2TitleBefore: 'カードをタップして答えをめくろう',
                step2TitleAfter: '思っていた意味と同じだった？',
                step2BadgeFront: '表面 · ここをタップしてめくる',
                step2BadgeBack: '裏面 · 答えをチェック ✓',
                step2CheckPrompt: '🤔 思っていた意味と同じだった？',
                step2GuideBefore: '意味は浮かんだかな？下のカードをタップして裏返し、答えを確認してみよう！',
                step2GuideAfter: '答えが出たよ！思っていた意味と同じだった？合っても外れても大丈夫、「次へ」を押して下の4つの記憶ボタンを試してみよう！',
                step3Tag: 'ステップ 3 / 4 · 記憶度を評価',
                step3Title: '4つの記憶ボタンから1つ選ぼう',
                step3SubPrompt: '思っていた意味と同じだった？今の記憶度に一番近いボタンを選んでね：',
                step3GuideBefore: '思っていた通りだったかな？下の4つのボタンを正直にタップするだけで、FSRSが最適な復習タイミングを自動計算してくれるよ！',
                step3GuideAfter: (label, sub) => `いいね！「${label}」（次回：${sub}）を選んだよ。忘れる直前に自動でリマインドしてくれるよ！「次へ」で最後のステップへ！`,
                step3Confirmed: '✓ 復習スケジュールを体験しました！最後のステップへ進みましょう',
                step4Tag: 'ステップ 4 / 4 · 単語を一瞬登録',
                step4Title: '内蔵辞書でAI枠消費ゼロの自動入力',
                step4GuideBefore: '最後のコツ：単語登録！「ワンタップ追加」を押して、AI枠を使わずに一瞬で意味と例文が入る速さを体験してね！',
                step4GuideAfter: 'すごく速いでしょ！内蔵辞書なら待ち時間なし＆AI枠消費ゼロ！さっそく最初の学習を始めよう～',
                step4Placeholder: '英単語を入力（例：resilient）',
                step4BtnAdd: 'ワンタップ追加',
                step4BtnAdded: '✓ 追加済み',
                step4PreviewBadge: '✓ 内蔵辞書から自動入力しました（AI枠消費 0）',
                step4PreviewMeaning: '回復力のある、しなやかで強い',
                buttons: [
                    { key: 'again', label: 'まだ', sub: '10分後', cls: 'bg-rose-500 text-white' },
                    { key: 'hard', label: 'あいまい', sub: '1日後', cls: 'bg-amber-500 text-white' },
                    { key: 'good', label: '覚えた', sub: '4日後', cls: 'bg-emerald-500 text-white' },
                    { key: 'easy', label: '瞬答', sub: '12日後', cls: 'bg-[#007AFF] text-white' }
                ]
            };
        }
        return {
            guideName: '小狐 · 專屬嚮導',
            guideAlt: '小狐嚮導',
            skip: '跳過教學',
            prev: '上一步',
            next: '下一步',
            flipAction: '翻面看答案',
            finish: '開始學習！',
            pronounce: '聽發音',
            toastDone: '新手教學完成！點「開始刷卡」就能立即背單字',
            demoMeaning: '意外發現美好事物的幸運',
            demoTranslation: '找到這間安靜的咖啡廳真是意外的幸運。',
            step1Tag: '步驟 1 / 4 · 先想中文意思',
            step1Title: '先在腦中想想這個單字的中文意思',
            step1Badge: '正面 · 先想意思',
            step1Guide: '嗨！我是你的嚮導「小狐」🦊 背單字最有效的方法是先自己回想！先看看下面這個單字與例句，在腦中想想它的中文意思，想好後按「下一步」再翻面喔！',
            step1Nudge: '先別急著翻面喔！在腦中想一下中文意思，想好後點下方「下一步」就能翻面揭曉答案～',
            step2Tag: '步驟 2 / 4 · 翻面核對答案',
            step2TitleBefore: '點一下字卡翻面揭曉答案',
            step2TitleAfter: '跟你想的一樣嗎？',
            step2BadgeFront: '正面 · 點此翻面揭曉答案',
            step2BadgeBack: '背面 · 解答揭曉 ✓',
            step2CheckPrompt: '🤔 跟你想的一樣嗎？',
            step2GuideBefore: '想好意思了嗎？現在點一下這張字卡，翻面來核對答案吧！',
            step2GuideAfter: '翻面揭曉！跟你想的一樣嗎？不管有沒有想對都很棒，感受一下剛才的熟悉度，按「下一步」來點記憶評分按鈕吧！',
            step3Tag: '步驟 3 / 4 · 記憶評分按鈕',
            step3Title: '依剛剛回想的結果，按下面四顆按鈕之一',
            step3SubPrompt: '跟你想的一樣嗎？誠實點選最符合你現在熟悉度的按鈕：',
            step3GuideBefore: '跟剛剛想的一樣嗎？只要誠實點下面四顆按鈕之一，系統會用 FSRS 記憶演算法自動算好下次最佳複習時間！',
            step3GuideAfter: (label, sub) => `讚喔！你選了「${label}」（${sub}再複習），系統會在快忘記前剛剛好提醒你，完全不用自己排時間！按「下一步」看最後一招～`,
            step3Confirmed: '✓ 已體驗智慧記憶排程！準備進入最後一步',
            step4Tag: '步驟 4 / 4 · 秒速收錄單字',
            step4Title: '內建辭典免額度自動填入',
            step4GuideBefore: '最後一招：加單字！點一下「一鍵加入」，感受內建辭典不用打釋義、也不消耗 AI 額度的秒填速度！',
            step4GuideAfter: '太有效率了！內建辭典直接秒填，零等待也不消耗 AI 額度！現在就開始你的第一輪刷卡吧～',
            step4Placeholder: '輸入英文單字，例如 resilient',
            step4BtnAdd: '一鍵加入',
            step4BtnAdded: '✓ 已收錄',
            step4PreviewBadge: '✓ 已從內建辭典自動填入（0 AI 額度）',
            step4PreviewMeaning: '有彈性的；能迅速復原的',
            buttons: [
                { key: 'again', label: '不熟悉', sub: '10 分鐘後', cls: 'bg-rose-500 text-white' },
                { key: 'hard', label: '模糊', sub: '1 天後', cls: 'bg-amber-500 text-white' },
                { key: 'good', label: '已掌握', sub: '4 天後', cls: 'bg-emerald-500 text-white' },
                { key: 'easy', label: '秒答', sub: '12 天後', cls: 'bg-[#007AFF] text-white' }
            ]
        };
    }

    function getGuideAvatar() {
        if (global.LZHCompanion && typeof global.LZHCompanion.getGuideAvatarUrl === 'function') {
            return global.LZHCompanion.getGuideAvatarUrl();
        }
        return 'images/companions/kohaku_happy.png';
    }

    function speakDemoWord(word) {
        try {
            if (global.LZHAudioEngine && typeof global.LZHAudioEngine.speak === 'function') {
                global.LZHAudioEngine.speak(word, 'en-US');
                return;
            }
            if ('speechSynthesis' in global && typeof SpeechSynthesisUtterance !== 'undefined') {
                const u = new SpeechSynthesisUtterance(word);
                u.lang = 'en-US';
                global.speechSynthesis.cancel();
                global.speechSynthesis.speak(u);
            }
        } catch (e) {}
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
        const c = getCopy();

        const progressDots = [1, 2, 3, 4].map((i) => `
            <div class="h-1.5 flex-1 rounded-full transition-all duration-300 ${i <= step ? 'bg-[#007AFF]' : 'bg-slate-200 dark:bg-slate-700'}"></div>
        `).join('');

        let guideLine = '';
        let bodyHtml = '';

        if (step === 1) {
            guideLine = step1Nudged ? c.step1Nudge : c.step1Guide;
            bodyHtml = `
                <div class="space-y-4">
                    <div class="text-xs font-semibold uppercase tracking-wider text-[#007AFF]">${c.step1Tag}</div>
                    <h3 class="text-xl font-bold text-slate-900 dark:text-white">${c.step1Title}</h3>
                    <div id="lzhTourDemoCard" role="button" tabindex="0" class="cursor-pointer select-none rounded-2xl p-6 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C1C1E] shadow-sm transition-all text-center space-y-3">
                        <div class="flex items-center justify-center gap-2">
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/10 text-[#007AFF]">${c.step1Badge}</span>
                            <button type="button" id="lzhTourSpeakBtn" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer">
                                🔊 ${c.pronounce}
                            </button>
                        </div>
                        <div class="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">serendipity</div>
                        <div class="text-sm text-slate-500 font-mono">/ˌser.ənˈdɪp.ə.ti/</div>
                        <div class="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#2C2C2E] rounded-xl px-3.5 py-2.5 text-left">
                            "Finding this quiet café was pure <strong>serendipity</strong>."
                        </div>
                    </div>
                    ${step1Nudged ? `
                        <div class="p-3 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs font-semibold text-center">
                            ${c.step1Nudge}
                        </div>
                    ` : ''}
                </div>
            `;
        } else if (step === 2) {
            guideLine = demoFlipped ? c.step2GuideAfter : c.step2GuideBefore;
            bodyHtml = `
                <div class="space-y-4">
                    <div class="text-xs font-semibold uppercase tracking-wider text-[#007AFF]">${c.step2Tag}</div>
                    <h3 class="text-xl font-bold text-slate-900 dark:text-white">${demoFlipped ? c.step2TitleAfter : c.step2TitleBefore}</h3>
                    <div id="lzhTourDemoCard" role="button" tabindex="0" class="cursor-pointer select-none rounded-2xl p-6 border ${demoFlipped ? 'border-[#007AFF]/40' : 'border-slate-200 dark:border-slate-700'} bg-white dark:bg-[#1C1C1E] shadow-md transition-all hover:shadow-lg text-center space-y-3">
                        ${!demoFlipped ? `
                            <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#007AFF] text-white shadow-xs">${c.step2BadgeFront}</div>
                            <div class="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">serendipity</div>
                            <div class="text-sm text-slate-500 font-mono">/ˌser.ənˈdɪp.ə.ti/</div>
                            <div class="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#2C2C2E] rounded-xl px-3.5 py-2.5 text-left">
                                "Finding this quiet café was pure <strong>serendipity</strong>."
                            </div>
                        ` : `
                            <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">${c.step2BadgeBack}</div>
                            <div class="text-sm font-bold text-slate-500 dark:text-slate-400">serendipity</div>
                            <div class="text-2xl font-bold text-[#007AFF] dark:text-[#64D2FF]">${c.demoMeaning}</div>
                            <div class="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#2C2C2E] rounded-xl px-3.5 py-2.5 text-left space-y-1">
                                <div>"Finding this quiet café was pure serendipity."</div>
                                <div class="text-slate-500 dark:text-slate-400">${c.demoTranslation}</div>
                            </div>
                            <div class="pt-1">
                                <span class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#007AFF]/10 text-[#007AFF] dark:text-[#64D2FF] text-sm font-bold">
                                    ${c.step2CheckPrompt}
                                </span>
                            </div>
                        `}
                    </div>
                </div>
            `;
        } else if (step === 3) {
            const selectedBtn = c.buttons.find((b) => b.key === demoRated);
            guideLine = selectedBtn ? c.step3GuideAfter(selectedBtn.label, selectedBtn.sub) : c.step3GuideBefore;
            bodyHtml = `
                <div class="space-y-4">
                    <div class="text-xs font-semibold uppercase tracking-wider text-[#007AFF]">${c.step3Tag}</div>
                    <h3 class="text-xl font-bold text-slate-900 dark:text-white">${c.step3Title}</h3>
                    <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
                        <div class="min-w-0">
                            <div class="text-xs font-semibold text-slate-500 dark:text-slate-400">serendipity</div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${c.demoMeaning}</div>
                        </div>
                        <span class="text-xs font-bold text-[#007AFF] shrink-0">${c.step2CheckPrompt}</span>
                    </div>
                    <p class="text-xs font-medium text-slate-500 dark:text-slate-400">${c.step3SubPrompt}</p>
                    <div class="grid grid-cols-2 gap-2.5">
                        ${c.buttons.map((b) => `
                            <button type="button" data-tour-rate="${b.key}" class="p-3.5 rounded-2xl font-bold ${b.cls} ${demoRated === b.key ? 'ring-4 ring-offset-2 ring-[#007AFF]/50 scale-[1.02]' : 'opacity-90 hover:opacity-100'} transition flex flex-col items-center cursor-pointer">
                                <span class="text-sm">${b.label}</span>
                                <span class="text-[11px] opacity-85 mt-0.5">${b.sub}</span>
                            </button>
                        `).join('')}
                    </div>
                    ${selectedBtn ? `<div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold text-center">${c.step3Confirmed}</div>` : ''}
                </div>
            `;
        } else {
            guideLine = demoAdded ? c.step4GuideAfter : c.step4GuideBefore;
            bodyHtml = `
                <div class="space-y-4">
                    <div class="text-xs font-semibold uppercase tracking-wider text-[#007AFF]">${c.step4Tag}</div>
                    <h3 class="text-xl font-bold text-slate-900 dark:text-white">${c.step4Title}</h3>
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 space-y-3">
                        <div class="flex items-center gap-2">
                            <input id="lzhTourWordInput" type="text" value="resilient" class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white" placeholder="${c.step4Placeholder}">
                            <button type="button" id="lzhTourAddBtn" class="px-4 py-2.5 rounded-xl apple-btn-primary text-sm shrink-0 cursor-pointer">
                                ${demoAdded ? c.step4BtnAdded : c.step4BtnAdd}
                            </button>
                        </div>
                        <div id="lzhTourPreview" class="${demoAdded ? '' : 'hidden'} p-3 rounded-xl bg-[#007AFF]/8 text-xs space-y-1">
                            <div class="font-bold text-[#007AFF]">${c.step4PreviewBadge}</div>
                            <div class="text-slate-700 dark:text-slate-200"><strong>resilient</strong> (adj.) ${c.step4PreviewMeaning}</div>
                            <div class="text-slate-500 dark:text-slate-400">"She remained resilient despite all the challenges."</div>
                        </div>
                    </div>
                </div>
            `;
        }

        const nextLabel = step === 2 && !demoFlipped
            ? c.flipAction
            : (step < TOTAL_STEPS ? c.next : c.finish);

        const isNextReady = step === 1 || (step === 2) || (step === 3 && Boolean(demoRated)) || (step === 4 && demoAdded);

        host.innerHTML = `
            <div class="space-y-5 py-2">
                <div class="flex items-center gap-2">${progressDots}</div>

                <!-- 狐耳嚮導對話氣泡 -->
                <div class="flex items-start gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 shadow-xs">
                    <img src="${getGuideAvatar()}" alt="${c.guideAlt}" class="w-12 h-12 rounded-2xl object-cover shrink-0 bg-[#007AFF]/10">
                    <div class="min-w-0">
                        <div class="text-xs font-bold text-[#007AFF]">${c.guideName}</div>
                        <p class="text-sm text-slate-700 dark:text-slate-200 leading-relaxed mt-0.5">${guideLine}</p>
                    </div>
                </div>

                ${bodyHtml}

                <div class="flex items-center justify-between pt-2 gap-3">
                    <button type="button" id="lzhTourSkipBtn" class="px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer">
                        ${c.skip}
                    </button>
                    <div class="flex items-center gap-2">
                        ${step > 1 ? `<button type="button" id="lzhTourPrevBtn" class="px-4 py-2.5 rounded-xl bg-slate-200/80 dark:bg-slate-700 text-slate-800 dark:text-white text-sm font-semibold cursor-pointer">${c.prev}</button>` : ''}
                        <button type="button" id="lzhTourNextBtn" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer ${isNextReady ? '' : 'opacity-65'}">
                            ${nextLabel}
                        </button>
                    </div>
                </div>
            </div>
        `;

        // Bind events
        const speakBtn = document.getElementById('lzhTourSpeakBtn');
        if (speakBtn) {
            speakBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                speakDemoWord('serendipity');
            });
        }

        const demoCard = document.getElementById('lzhTourDemoCard');
        if (demoCard) {
            const onCardActivate = () => {
                if (step === 1) {
                    step1Nudged = true;
                    render();
                    return;
                }
                if (step === 2) {
                    demoFlipped = !demoFlipped;
                    render();
                }
            };
            demoCard.addEventListener('click', onCardActivate);
            demoCard.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    onCardActivate();
                }
            });
        }

        host.querySelectorAll('[data-tour-rate]').forEach((btn) => {
            btn.addEventListener('click', () => {
                demoRated = btn.getAttribute('data-tour-rate') || 'good';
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
                            const exists = global.words.some((item) => String(item.word || '').toLowerCase() === w.toLowerCase());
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
        if (prevBtn) {
            prevBtn.addEventListener('click', () => {
                step = Math.max(1, step - 1);
                if (step === 1) step1Nudged = false;
                render();
            });
        }

        const nextBtn = document.getElementById('lzhTourNextBtn');
        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                if (step === 1) {
                    step = 2;
                    demoFlipped = false;
                    render();
                    return;
                }
                if (step === 2) {
                    if (!demoFlipped) {
                        demoFlipped = true;
                        render();
                        return;
                    }
                    step = 3;
                    render();
                    return;
                }
                if (step === 3) {
                    step = 4;
                    render();
                    return;
                }
                close(true);
                if (typeof global.showToast === 'function') {
                    global.showToast(c.toastDone, 'success');
                }
            });
        }
    }

    function open(opts = {}) {
        isOpen = true;
        step = 1;
        step1Nudged = false;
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
        isOpen = false;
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
            try {
                if (typeof global.markOnboardingTourSeen === 'function') {
                    global.markOnboardingTourSeen(true);
                }
            } catch (e) {}
        }
    }

    // 覆蓋舊版引導入口，統一使用 4 步驟主動回想互動教學
    function hookLegacyTour() {
        global.LZHInteractiveTour = { open, close };
        global.startInteractiveTour = (opts) => open(opts || { replay: true });
        if (global.OnboardingTour) {
            global.OnboardingTour.start = (opts) => open(opts || {});
            global.OnboardingTour.replay = () => open({ replay: true });
        }
    }

    global.addEventListener('lzh:language-changed', () => {
        const modal = document.getElementById(MODAL_ID);
        if (isOpen || (modal && !modal.classList.contains('hidden'))) {
            render();
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', hookLegacyTour);
    } else {
        hookLegacyTour();
    }

    global.LZHInteractiveTour = { open, close };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v15 — 新模式：伴侶情境對話練習 (js/dialogue-mode.js)
 * 需求 #10（Q1 已確認）：
 *  - 用英文（或日文）與小狐／櫻奈／蒼真／自訂伴侶角色聊天練習
 *  - 即時自然文法修正建議 + 繁體中文翻譯 + 生字一鍵收入字庫（優先查內建辭典 0 AI 額度）
 *  - 線上呼叫現有 Gemini 通道，離線亦內建情境對話腳本可照常練習
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'dialogueModal';

    const SCENARIOS = [
        {
            id: 'cafe',
            icon: '☕',
            title: '街角咖啡廳點餐',
            lang: 'en',
            opening: {
                text: "Welcome! What can I get started for you today? Our iced caramel latte is super popular!",
                zh: "歡迎光臨！今天想點些什麼呢？我們的冰焦糖拿鐵超人氣喔！",
                vocab: ['popular', 'beverage', 'recommend']
            },
            offlineReplies: [
                { text: "Great choice! Would you like that hot or iced, and what size works best for you?", zh: "很棒的選擇！想要熱的還是冰的？杯子要什麼尺寸呢？", vocab: ['prefer', 'medium', 'extra'] },
                { text: "Awesome, I'll prepare that right away! Do you want any freshly baked pastry to go with it?", zh: "好的馬上幫你準備！要搭配剛出爐的點心嗎？", vocab: ['freshly', 'pastry', 'receipt'] },
                { text: "Here is your drink! Enjoy your relaxing afternoon—come back anytime!", zh: "這是你的飲料！祝你有個愜意的下午，歡迎隨時再來！", vocab: ['relaxing', 'flavor', 'atmosphere'] }
            ]
        },
        {
            id: 'airport',
            icon: '✈️',
            title: '機場海關與問路',
            lang: 'en',
            opening: {
                text: "Good morning! May I see your passport and boarding pass? What is the purpose of your visit?",
                zh: "早安！可以看一下你的護照和登機證嗎？請問這次造訪的目的是什麼？",
                vocab: ['passport', 'purpose', 'itinerary']
            },
            offlineReplies: [
                { text: "Sounds exciting! How long are you planning to stay, and where will you be staying?", zh: "聽起來很棒！你預計停留多久？會住在哪裡呢？", vocab: ['accommodation', 'duration', 'schedule'] },
                { text: "Everything looks good! Go straight past gate B12 and turn left for baggage claim.", zh: "資料都沒問題！直走經過 B12 登機門左轉就是行李提領處喔。", vocab: ['baggage', 'terminal', 'customs'] },
                { text: "Have a wonderful trip! Don't hesitate to ask if you need directions.", zh: "祝你旅途愉快！如果需要問路隨時可以問我喔。", vocab: ['hesitate', 'destination', 'journey'] }
            ]
        },
        {
            id: 'campus',
            icon: '🏫',
            title: '校園交友與閒聊',
            lang: 'en',
            opening: {
                text: "Hey! I don't think we've met before. Are you new to this class? What hobbies are you into?",
                zh: "嗨！我們好像還沒見過面耶。你是新來的同學嗎？平常有什麼興趣？",
                vocab: ['hobby', 'curious', 'enthusiastic']
            },
            offlineReplies: [
                { text: "No way, I love that too! We should totally study together at the library after class.", zh: "真的假的，我也超喜歡！下課後我們一起去圖書館念書吧！", vocab: ['collaborate', 'library', 'favorite'] },
                { text: "By the way, how are you preparing for the upcoming exam? Any secret tips?", zh: "對了，你都怎麼準備快到的考試？有沒有什麼私房訣竅？", vocab: ['strategy', 'efficient', 'consistent'] },
                { text: "That's inspiring! Let's stay in touch and keep motivating each other!", zh: "太鼓舞人心了！我們保持聯絡互相加油吧！", vocab: ['inspire', 'motivate', 'progress'] }
            ]
        },
        {
            id: 'interview',
            icon: '💼',
            title: '英文面試與職場',
            lang: 'en',
            opening: {
                text: "Thank you for joining us today. Could you briefly introduce yourself and share your biggest strength?",
                zh: "感謝你今天前來面試。可以簡短自我介紹並分享你最大的優勢嗎？",
                vocab: ['strength', 'accomplish', 'professional']
            },
            offlineReplies: [
                { text: "Impressive! Tell me about a challenge you faced recently and how you resolved it.", zh: "令人印象深刻！能分享一次你最近遇到的挑戰以及如何解決的嗎？", vocab: ['resolve', 'resilient', 'obstacle'] },
                { text: "Great problem-solving mindset. Why are you interested in working with our team?", zh: "很棒的解題思維。為什麼會想加入我們團隊呢？", vocab: ['contribute', 'innovative', 'vision'] },
                { text: "You did wonderfully today! We'll get back to you very soon with good news.", zh: "你今天的表現非常出色！我們很快就會通知你好消息。", vocab: ['feedback', 'opportunity', 'potential'] }
            ]
        },
        {
            id: 'tokyo_ja',
            icon: '🗼',
            title: '東京旅遊日文會話',
            lang: 'ja',
            opening: {
                text: "いらっしゃいませ！東京へようこそ！今日はどこへ遊びに行きたいですか？",
                zh: "歡迎光臨！歡迎來到東京！今天想去哪裡玩呢？",
                vocab: ['食べる', '行く', '楽しい']
            },
            offlineReplies: [
                { text: "いいですね！そこから電車で15分くらいですよ。おすすめのラーメン屋さんもあります！", zh: "太棒了！從這裡搭電車大概 15 分鐘喔。還有推薦的拉麵店！", vocab: ['電車', '美味しい', '場所'] },
                { text: "日本語がとても上手ですね！毎日勉強しているんですか？", zh: "你的日文說得真好呢！你每天都有在練習嗎？", vocab: ['上手', '毎日', '勉強'] },
                { text: "素敵な旅になりますように！またいつでも話しかけてくださいね！", zh: "祝你有趟美好的旅程！隨時歡迎再來找我聊天喔！", vocab: ['素敵', '旅行', '友達'] }
            ]
        }
    ];

    let activeScenario = SCENARIOS[0];
    let focusWordsList = [];
    let messages = [];
    let isThinking = false;
    let userTurns = 0;

    function getCompanionInfo() {
        if (global.LZHCompanion && typeof global.LZHCompanion.getEffectiveChar === 'function') {
            const ch = global.LZHCompanion.getEffectiveChar();
            return { name: ch.shortName || '小狐', avatar: global.LZHCompanion.getActiveAvatarUrl() };
        }
        return { name: '小狐', avatar: 'images/companions/kohaku_happy.png' };
    }

    function startScenario(scenarioId) {
        activeScenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
        userTurns = 0;
        messages = [
            {
                role: 'assistant',
                text: activeScenario.opening.text,
                zh: activeScenario.opening.zh,
                correction: '',
                vocab: activeScenario.opening.vocab || []
            }
        ];
        render();
        speakLine(activeScenario.opening.text, activeScenario.lang);
    }

    function speakLine(text, lang) {
        const locale = lang === 'ja' ? 'ja-JP' : 'en-US';
        if (global.LZHAudioEngine && typeof global.LZHAudioEngine.speak === 'function') {
            global.LZHAudioEngine.speak(text, locale);
        } else if (typeof global.speakText === 'function') {
            global.speakText(text, locale);
        }
    }

    async function collectWordToDeck(word) {
        const clean = String(word || '').trim();
        if (!clean) return;
        let entry = null;
        if (global.LZHDictionary && typeof global.LZHDictionary.lookup === 'function') {
            entry = await global.LZHDictionary.lookup(clean, activeScenario.lang);
        }
        const list = global.wordList || global.words;
        if (Array.isArray(list)) {
            const exists = list.some((w) => String(w.word || '').toLowerCase() === clean.toLowerCase());
            if (exists) {
                if (typeof global.showToast === 'function') global.showToast(`「${clean}」已經在你的字庫裡囉！`, 'info');
                return;
            }
            const cardObj = (typeof global.createDefaultCard === 'function')
                ? global.createDefaultCard({
                    word: (entry && entry.word) || clean,
                    pos: (entry && entry.pos) || (activeScenario.lang === 'ja' ? '詞彙' : 'n./v.'),
                    phonetic: (entry && entry.phonetic) || '',
                    meaning: (entry && entry.meaning) || '情境對話收錄生字',
                    sentence: (entry && entry.sentence) || '',
                    translation: (entry && entry.translation) || '',
                    category: '情境對話生字'
                })
                : {
                    id: 'dlg_' + Date.now(),
                    word: (entry && entry.word) || clean,
                    pos: (entry && entry.pos) || '',
                    phonetic: (entry && entry.phonetic) || '',
                    meaning: (entry && entry.meaning) || '情境對話收錄生字',
                    sentence: (entry && entry.sentence) || '',
                    translation: (entry && entry.translation) || '',
                    category: '情境對話生字',
                    createdAt: Date.now()
                };
            list.unshift(cardObj);
            if (typeof global.saveStorage === 'function') global.saveStorage();
            if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
            if (global.LZHGamification) global.LZHGamification.onNewWordAdded(1);
            if (typeof global.showToast === 'function') {
                global.showToast(`✓ 已收入「${clean}」至「情境對話生字」${entry ? '（內建辭典秒填，0 AI 額度）' : ''}`, 'success');
            }
        }
    }

    async function sendUserMessage(rawText) {
        const text = String(rawText || '').trim();
        if (!text || isThinking) return;

        messages.push({ role: 'user', text });
        userTurns += 1;
        isThinking = true;
        render();

        const comp = getCompanionInfo();
        let replyObj = null;

        // 嘗試使用現有雲端 AI 產生角色自然對話與文法修正
        if (navigator.onLine !== false && typeof global.callGeminiApi === 'function' && typeof global.safeParseJSON === 'function') {
            try {
                const targetLangName = activeScenario.lang === 'ja' ? 'Japanese' : 'English';
                const recent = messages.slice(-6).map((m) => `${m.role === 'user' ? 'Learner' : comp.name}: ${m.text}`).join('\n');
                const prompt = `You are "${comp.name}", an encouraging, lively anime learning companion roleplaying the scenario: "${activeScenario.title}".
Conversation so far:
${recent}

Respond naturally in ${targetLangName} (1-2 concise sentences). Also gently provide a Traditional Chinese (Taiwan) grammar/phrasing tip if the learner made a mistake (empty string if already great), and pick 2-3 useful single vocabulary words from your reply.
Return ONLY valid JSON:
{
  "text": "Your in-character reply in ${targetLangName}",
  "zh": "Natural Traditional Chinese translation of your reply",
  "correction": "Optional gentle Traditional Chinese tip or better phrasing (or empty string)",
  "vocab": ["word1", "word2"]
}`;
                const raw = await global.callGeminiApi(prompt, { feature: 'dialogue_chat' });
                const parsed = global.safeParseJSON(raw);
                if (parsed && parsed.text) {
                    replyObj = {
                        role: 'assistant',
                        text: String(parsed.text).trim(),
                        zh: String(parsed.zh || '').trim(),
                        correction: String(parsed.correction || '').trim(),
                        vocab: Array.isArray(parsed.vocab) ? parsed.vocab.slice(0, 4) : []
                    };
                }
            } catch (e) {}
        }

        // 離線或未登入時自動啟用順暢的內建情境回應（並做簡易英文大小寫／標點提示）
        if (!replyObj) {
            const idx = Math.min(activeScenario.offlineReplies.length - 1, Math.max(0, userTurns - 1));
            const fb = activeScenario.offlineReplies[idx];
            let tip = '';
            if (activeScenario.lang === 'en' && text.length > 2 && /^[a-z]/.test(text)) {
                tip = `小提醒：英文句首記得大寫喔！（例：${text[0].toUpperCase() + text.slice(1)}）`;
            }
            replyObj = {
                role: 'assistant',
                text: fb.text,
                zh: fb.zh,
                correction: tip,
                vocab: fb.vocab
            };
        }

        isThinking = false;
        messages.push(replyObj);

        if (userTurns === 3 && global.LZHGamification) {
            global.LZHGamification.onDialogueCompleted();
            if (global.LZHCompanion) global.LZHCompanion.addAffection(12, false);
        }

        render();
        speakLine(replyObj.text, activeScenario.lang);
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.className = 'hidden fixed inset-0 z-[82] bg-slate-900/60 flex items-center justify-center p-4';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhDialogueHost" class="w-full max-w-2xl mx-auto"></div>`;
        document.body.appendChild(el);
        if (global.LZHFullScreenSheet && typeof global.LZHFullScreenSheet.enhance === 'function') {
            global.LZHFullScreenSheet.enhance(el);
        }
        return el;
    }

    function render() {
        const host = document.getElementById('lzhDialogueHost');
        if (!host) return;
        const comp = getCompanionInfo();

        host.innerHTML = `
            <div class="space-y-4">
                <!-- 情境選擇列 -->
                <div class="flex items-center gap-2 overflow-x-auto pb-1">
                    ${SCENARIOS.map((s) => `
                        <button type="button" data-dlg-scene="${s.id}" class="px-3 py-2 rounded-xl text-xs font-semibold shrink-0 border transition cursor-pointer ${s.id === activeScenario.id ? 'bg-[#007AFF] text-white border-[#007AFF]' : 'bg-white dark:bg-[#1C1C1E] border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200'}">
                            ${s.icon} ${s.title}
                        </button>
                    `).join('')}
                </div>

                <!-- 對話氣泡區 -->
                <div id="lzhDlgFeed" class="space-y-3 min-h-[280px] max-h-[54vh] overflow-y-auto p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80">
                    ${messages.map((m, idx) => {
                        if (m.role === 'user') {
                            return `
                                <div class="flex justify-end">
                                    <div class="max-w-[82%] px-3.5 py-2.5 rounded-2xl rounded-br-md bg-[#007AFF] text-white text-sm leading-relaxed">${m.text}</div>
                                </div>
                            `;
                        }
                        return `
                            <div class="flex items-start gap-2.5">
                                <img src="${comp.avatar}" onerror="this.src='images/logo-fox.svg'" class="w-9 h-9 rounded-full object-cover shrink-0 bg-slate-100">
                                <div class="max-w-[86%] space-y-1.5">
                                    <div class="px-3.5 py-2.5 rounded-2xl rounded-tl-md bg-slate-100 dark:bg-[#2C2C2E] text-slate-900 dark:text-white space-y-1">
                                        <div class="flex items-start justify-between gap-2">
                                            <div class="text-sm font-medium leading-relaxed">${m.text}</div>
                                            <button type="button" data-dlg-speak="${idx}" class="w-7 h-7 rounded-full bg-white/80 dark:bg-slate-700 text-[#007AFF] flex items-center justify-center shrink-0 cursor-pointer" title="朗讀這句">
                                                <i class="fa-solid fa-volume-high text-xs"></i>
                                            </button>
                                        </div>
                                        ${m.zh ? `<div class="text-xs text-slate-500 dark:text-slate-400">${m.zh}</div>` : ''}
                                    </div>
                                    ${m.correction ? `<div class="px-3 py-1.5 rounded-xl bg-amber-500/12 text-amber-800 dark:text-amber-300 text-xs">✨ ${m.correction}</div>` : ''}
                                    ${Array.isArray(m.vocab) && m.vocab.length ? `
                                        <div class="flex items-center gap-1.5 flex-wrap">
                                            ${m.vocab.map((w) => `<button type="button" data-dlg-add="${w}" class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF] hover:text-white transition cursor-pointer">+ 收錄 ${w}</button>`).join('')}
                                        </div>
                                    ` : ''}
                                </div>
                            </div>
                        `;
                    }).join('')}
                    ${isThinking ? `<div class="text-xs text-slate-400 pl-11">${comp.name} 正在回覆中...</div>` : ''}
                </div>

                <!-- 訊息輸入區 -->
                <form id="lzhDlgForm" class="flex items-center gap-2">
                    <input id="lzhDlgInput" type="text" autocomplete="off" placeholder="${activeScenario.lang === 'ja' ? '試著用日文回覆（例如：渋谷に行きたいです）...' : '試著用英文回覆（例如：I would like an iced latte, please.）...'}" class="flex-1 px-4 py-3 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-sm">
                    <button type="submit" ${isThinking ? 'disabled' : ''} class="px-5 py-3 rounded-2xl apple-btn-primary text-sm shrink-0 cursor-pointer">送出</button>
                </form>
                <div class="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                    完成 3 輪對話即可獲得 🪙 +35 金幣、❤️ +12 好感度與每日任務進度！點對話下方單字可免 AI 額度收入字庫。
                </div>
            </div>
        `;

        const feed = document.getElementById('lzhDlgFeed');
        if (feed) feed.scrollTop = feed.scrollHeight;

        host.querySelectorAll('[data-dlg-scene]').forEach((b) => {
            b.onclick = () => startScenario(b.getAttribute('data-dlg-scene'));
        });
        host.querySelectorAll('[data-dlg-speak]').forEach((b) => {
            b.onclick = () => {
                const m = messages[Number(b.getAttribute('data-dlg-speak'))];
                if (m) speakLine(m.text, activeScenario.lang);
            };
        });
        host.querySelectorAll('[data-dlg-add]').forEach((b) => {
            b.onclick = () => collectWordToDeck(b.getAttribute('data-dlg-add'));
        });
        const form = document.getElementById('lzhDlgForm');
        if (form) {
            form.onsubmit = (e) => {
                e.preventDefault();
                const inp = document.getElementById('lzhDlgInput');
                const val = inp ? inp.value : '';
                if (inp) inp.value = '';
                sendUserMessage(val);
            };
        }
    }

    function open(scenarioId) {
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        if (messages.length === 0 || scenarioId) {
            startScenario(scenarioId || activeScenario.id);
        } else {
            render();
        }
    }

    function close() {
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    function openWithFocusWords(words) {
        focusWordsList = Array.isArray(words) ? words.map((w) => String(w || '').trim()).filter(Boolean).slice(0, 6) : [];
        const comp = getCompanionInfo();
        activeScenario = SCENARIOS[2];
        userTurns = 0;
        const wordStr = focusWordsList.join(', ') || 'resilient, strategy';
        messages = [
            {
                role: 'assistant',
                text: `Hey! I checked your stats—let's conquer these tricky words together in a fun chat: ${wordStr}! Try making a sentence using "${focusWordsList[0] || 'resilient'}"!`,
                zh: `${comp.name}把你的弱點單字帶來特訓啦（${wordStr}）！試著用「${focusWordsList[0] || 'resilient'}」造個句子跟我聊聊吧，講歪了我也會搞笑幫你修好！`,
                correction: '',
                vocab: focusWordsList.slice(0, 4)
            }
        ];
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        render();
        speakLine(messages[0].text, 'en');
    }

    global.LZHDialogueMode = {
        open,
        openWithFocusWords,
        close,
        startScenario,
        SCENARIOS
    };
})(typeof window !== 'undefined' ? window : globalThis);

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

    function tr(zh, en, ja) {
        const lang = getUiLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    function getScenarioTitle(s) {
        if (!s) return '';
        if (s.titleI18n) {
            const lang = getUiLang();
            return s.titleI18n[lang] || s.titleI18n['zh-TW'] || s.title;
        }
        return s.title;
    }

    function getMsgSubtext(obj) {
        if (!obj) return '';
        const lang = getUiLang();
        if (lang === 'en') return obj.en || '';
        if (lang === 'ja') return obj.ja || obj.zh || '';
        return obj.zh || '';
    }

    const SCENARIOS = [
        {
            id: 'cafe',
            icon: '☕',
            title: '街角咖啡廳點餐',
            titleI18n: { 'zh-TW': '街角咖啡廳點餐', en: 'Corner Café Order', ja: '街角カフェで注文' },
            lang: 'en',
            opening: {
                text: "Welcome! What can I get started for you today? Our iced caramel latte is super popular!",
                zh: "歡迎光臨！今天想點些什麼呢？我們的冰焦糖拿鐵超人氣喔！",
                ja: "いらっしゃいませ！今日は何になさいますか？アイスキャラメルラテが大人気ですよ！",
                vocab: ['popular', 'beverage', 'recommend']
            },
            offlineReplies: [
                { text: "Great choice! Would you like that hot or iced, and what size works best for you?", zh: "很棒的選擇！想要熱的還是冰的？杯子要什麼尺寸呢？", ja: "素敵な選択ですね！ホットとアイスどちらにしますか？サイズはいかがでしょう？", vocab: ['prefer', 'medium', 'extra'] },
                { text: "Awesome, I'll prepare that right away! Do you want any freshly baked pastry to go with it?", zh: "好的馬上幫你準備！要搭配剛出爐的點心嗎？", ja: "かしこまりました、すぐご用意します！焼きたてのペストリーもいかがですか？", vocab: ['freshly', 'pastry', 'receipt'] },
                { text: "Here is your drink! Enjoy your relaxing afternoon—come back anytime!", zh: "這是你的飲料！祝你有個愜意的下午，歡迎隨時再來！", ja: "お待たせしました！素敵な午後をお過ごしください。またいつでもどうぞ！", vocab: ['relaxing', 'flavor', 'atmosphere'] }
            ]
        },
        {
            id: 'airport',
            icon: '✈️',
            title: '機場海關與問路',
            titleI18n: { 'zh-TW': '機場海關與問路', en: 'Airport & Customs', ja: '空港の入国審査と道案内' },
            lang: 'en',
            opening: {
                text: "Good morning! May I see your passport and boarding pass? What is the purpose of your visit?",
                zh: "早安！可以看一下你的護照和登機證嗎？請問這次造訪的目的是什麼？",
                ja: "おはようございます！パスポートと搭乗券を拝見できますか？ご滞在の目的は何ですか？",
                vocab: ['passport', 'purpose', 'itinerary']
            },
            offlineReplies: [
                { text: "Sounds exciting! How long are you planning to stay, and where will you be staying?", zh: "聽起來很棒！你預計停留多久？會住在哪裡呢？", ja: "楽しそうですね！どのくらい滞在される予定ですか？宿泊先はどちらですか？", vocab: ['accommodation', 'duration', 'schedule'] },
                { text: "Everything looks good! Go straight past gate B12 and turn left for baggage claim.", zh: "資料都沒問題！直走經過 B12 登機門左轉就是行李提領處喔。", ja: "問題ありません！B12ゲートをまっすぐ進んで左に曲がると手荷物受取所です。", vocab: ['baggage', 'terminal', 'customs'] },
                { text: "Have a wonderful trip! Don't hesitate to ask if you need directions.", zh: "祝你旅途愉快！如果需要問路隨時可以問我喔。", ja: "良い旅を！道に迷ったらいつでも声をかけてくださいね。", vocab: ['hesitate', 'destination', 'journey'] }
            ]
        },
        {
            id: 'campus',
            icon: '🏫',
            title: '校園交友與閒聊',
            titleI18n: { 'zh-TW': '校園交友與閒聊', en: 'Campus Chat', ja: 'キャンパス雑談' },
            lang: 'en',
            opening: {
                text: "Hey! I don't think we've met before. Are you new to this class? What hobbies are you into?",
                zh: "嗨！我們好像還沒見過面耶。你是新來的同學嗎？平常有什麼興趣？",
                ja: "やあ！初めましてだよね。このクラスは初めて？普段どんな趣味があるの？",
                vocab: ['hobby', 'curious', 'enthusiastic']
            },
            offlineReplies: [
                { text: "No way, I love that too! We should totally study together at the library after class.", zh: "真的假的，我也超喜歡！下課後我們一起去圖書館念書吧！", ja: "うそ、私も大好き！放課後に図書館で一緒に勉強しようよ！", vocab: ['collaborate', 'library', 'favorite'] },
                { text: "By the way, how are you preparing for the upcoming exam? Any secret tips?", zh: "對了，你都怎麼準備快到的考試？有沒有什麼私房訣竅？", ja: "そういえば次の試験どうやって対策してる？コツとかある？", vocab: ['strategy', 'efficient', 'consistent'] },
                { text: "That's inspiring! Let's stay in touch and keep motivating each other!", zh: "太鼓舞人心了！我們保持聯絡互相加油吧！", ja: "刺激になるね！これからも連絡取り合ってお互い頑張ろう！", vocab: ['inspire', 'motivate', 'progress'] }
            ]
        },
        {
            id: 'interview',
            icon: '💼',
            title: '英文面試與職場',
            titleI18n: { 'zh-TW': '英文面試與職場', en: 'Job Interview', ja: '英語面接・ビジネス' },
            lang: 'en',
            opening: {
                text: "Thank you for joining us today. Could you briefly introduce yourself and share your biggest strength?",
                zh: "感謝你今天前來面試。可以簡短自我介紹並分享你最大的優勢嗎？",
                ja: "本日は面接にお越しいただきありがとうございます。簡単に自己紹介とご自身の最大の強みを教えてください。",
                vocab: ['strength', 'accomplish', 'professional']
            },
            offlineReplies: [
                { text: "Impressive! Tell me about a challenge you faced recently and how you resolved it.", zh: "令人印象深刻！能分享一次你最近遇到的挑戰以及如何解決的嗎？", ja: "素晴らしいですね！最近直面した課題とそれをどう解決したか教えてください。", vocab: ['resolve', 'resilient', 'obstacle'] },
                { text: "Great problem-solving mindset. Why are you interested in working with our team?", zh: "很棒的解題思維。為什麼會想加入我們團隊呢？", ja: "素晴らしい問題解決力ですね。当チームに興味を持った理由は何ですか？", vocab: ['contribute', 'innovative', 'vision'] },
                { text: "You did wonderfully today! We'll get back to you very soon with good news.", zh: "你今天的表現非常出色！我們很快就會通知你好消息。", ja: "本日は素晴らしい面接でした！近いうちに良いお知らせができると思います。", vocab: ['feedback', 'opportunity', 'potential'] }
            ]
        },
        {
            id: 'tokyo_ja',
            icon: '🗼',
            title: '東京旅遊日文會話',
            titleI18n: { 'zh-TW': '東京旅遊日文會話', en: 'Tokyo Travel (JP)', ja: '東京観光（日本語会話）' },
            lang: 'ja',
            opening: {
                text: "いらっしゃいませ！東京へようこそ！今日はどこへ遊びに行きたいですか？",
                zh: "歡迎光臨！歡迎來到東京！今天想去哪裡玩呢？",
                en: "Welcome to Tokyo! Where would you like to explore today?",
                vocab: ['食べる', '行く', '楽しい']
            },
            offlineReplies: [
                { text: "いいですね！そこから電車で15分くらいですよ。おすすめのラーメン屋さんもあります！", zh: "太棒了！從這裡搭電車大概 15 分鐘喔。還有推薦的拉麵店！", en: "Sounds great! It's about 15 minutes by train from here, and there's an awesome ramen shop nearby!", vocab: ['電車', '美味しい', '場所'] },
                { text: "日本語がとても上手ですね！毎日勉強しているんですか？", zh: "你的日文說得真好呢！你每天都有在練習嗎？", en: "Your Japanese is really good! Do you study every day?", vocab: ['上手', '毎日', '勉強'] },
                { text: "素敵な旅になりますように！またいつでも話しかけてくださいね！", zh: "祝你有趟美好的旅程！隨時歡迎再來找我聊天喔！", en: "Hope you have a wonderful trip! Come chat with me anytime!", vocab: ['素敵', '旅行', '友達'] }
            ]
        }
    ];

    let activeScenario = SCENARIOS[0];
    let focusWordsList = [];
    let messages = [];
    let isThinking = false;
    let userTurns = 0;

    function getCompanionInfo() {
        const fallbackName = tr('小狐', 'Kohaku', 'こはく');
        if (global.LZHCompanion && typeof global.LZHCompanion.getEffectiveChar === 'function') {
            const ch = global.LZHCompanion.getEffectiveChar();
            return { name: ch.shortName || fallbackName, avatar: global.LZHCompanion.getActiveAvatarUrl() };
        }
        return { name: fallbackName, avatar: 'images/companions/kohaku_happy.png' };
    }

    function startScenario(scenarioId) {
        activeScenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
        userTurns = 0;
        messages = [
            {
                role: 'assistant',
                text: activeScenario.opening.text,
                zh: activeScenario.opening.zh || '',
                en: activeScenario.opening.en || '',
                ja: activeScenario.opening.ja || '',
                correction: '',
                vocab: activeScenario.opening.vocab || []
            }
        ];
        render();
        // v15.4.3：情境對話改採純文字為主，不再自動播報伴侶語音（仍保留點擊英文／日文例句喇叭手動聽發音）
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
                if (typeof global.showToast === 'function') {
                    global.showToast(tr(`「${clean}」已經在你的字庫裡囉！`, `"${clean}" is already in your deck!`, `「${clean}」はすでに単語帳にあります！`), 'info');
                }
                return;
            }
            const deckCat = tr('情境對話生字', 'Dialogue Vocab', '会話フレーズ単語');
            const fallbackMeaning = tr('情境對話收錄生字', 'Saved from dialogue practice', 'シチュエーション会話から保存');
            const cardObj = (typeof global.createDefaultCard === 'function')
                ? global.createDefaultCard({
                    word: (entry && entry.word) || clean,
                    pos: (entry && entry.pos) || (activeScenario.lang === 'ja' ? tr('詞彙', 'word', '語彙') : 'n./v.'),
                    phonetic: (entry && entry.phonetic) || '',
                    meaning: (entry && entry.meaning) || fallbackMeaning,
                    sentence: (entry && entry.sentence) || '',
                    translation: (entry && entry.translation) || '',
                    category: deckCat
                })
                : {
                    id: 'dlg_' + Date.now(),
                    word: (entry && entry.word) || clean,
                    pos: (entry && entry.pos) || '',
                    phonetic: (entry && entry.phonetic) || '',
                    meaning: (entry && entry.meaning) || fallbackMeaning,
                    sentence: (entry && entry.sentence) || '',
                    translation: (entry && entry.translation) || '',
                    category: deckCat,
                    createdAt: Date.now()
                };
            list.unshift(cardObj);
            if (typeof global.saveStorage === 'function') global.saveStorage();
            if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
            if (global.LZHGamification) global.LZHGamification.onNewWordAdded(1);
            if (typeof global.showToast === 'function') {
                global.showToast(
                    tr(
                        `✓ 已收入「${clean}」至「${deckCat}」${entry ? '（內建辭典秒填，0 AI 額度）' : ''}`,
                        `✓ Saved "${clean}" to "${deckCat}"${entry ? ' (Free dictionary · 0 AI quota)' : ''}`,
                        `✓ 「${clean}」を「${deckCat}」に保存しました${entry ? '（内蔵辞書・AI枠消費0）' : ''}`
                    ),
                    'success'
                );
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
        const uiLang = getUiLang();
        const nativeLangName = uiLang === 'en' ? 'English' : (uiLang === 'ja' ? 'Japanese' : 'Traditional Chinese (Taiwan)');

        // 嘗試使用現有雲端 AI 產生角色自然對話與文法修正
        if (navigator.onLine !== false && typeof global.callGeminiApi === 'function' && typeof global.safeParseJSON === 'function') {
            try {
                const targetLangName = activeScenario.lang === 'ja' ? 'Japanese' : 'English';
                const recent = messages.slice(-6).map((m) => `${m.role === 'user' ? 'Learner' : comp.name}: ${m.text}`).join('\n');
                const prompt = `You are "${comp.name}", an encouraging, lively anime learning companion roleplaying the scenario: "${getScenarioTitle(activeScenario)}".
Conversation so far:
${recent}

Respond naturally in ${targetLangName} (1-2 concise sentences). Also gently provide a ${nativeLangName} grammar/phrasing tip if the learner made a mistake (empty string if already great), and pick 2-3 useful single vocabulary words from your reply.
Return ONLY valid JSON:
{
  "text": "Your in-character reply in ${targetLangName}",
  "zh": "${uiLang === 'en' && activeScenario.lang === 'en' ? '' : `Natural ${nativeLangName} translation of your reply`}",
  "correction": "Optional gentle ${nativeLangName} tip or better phrasing (or empty string)",
  "vocab": ["word1", "word2"]
}`;
                const raw = await global.callGeminiApi(prompt, { feature: 'dialogue_chat' });
                const parsed = global.safeParseJSON(raw);
                if (parsed && parsed.text) {
                    const trans = String(parsed.zh || '').trim();
                    replyObj = {
                        role: 'assistant',
                        text: String(parsed.text).trim(),
                        zh: uiLang === 'zh-TW' ? trans : '',
                        en: uiLang === 'en' ? trans : '',
                        ja: uiLang === 'ja' ? trans : '',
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
                const cap = text[0].toUpperCase() + text.slice(1);
                tip = tr(
                    `小提醒：英文句首記得大寫喔！（例：${cap}）`,
                    `Tip: Remember to capitalize the first letter of an English sentence! (e.g., ${cap})`,
                    `ヒント：英文の最初の文字は大文字にしましょう！（例：${cap}）`
                );
            }
            replyObj = {
                role: 'assistant',
                text: fb.text,
                zh: fb.zh || '',
                en: fb.en || '',
                ja: fb.ja || '',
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
                            ${s.icon} ${getScenarioTitle(s)}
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
                        const subLine = getMsgSubtext(m);
                        return `
                            <div class="flex items-start gap-2.5">
                                <img src="${comp.avatar}" onerror="this.src='images/logo-fox.svg'" class="w-9 h-9 rounded-full object-cover shrink-0 bg-slate-100">
                                <div class="max-w-[86%] space-y-1.5">
                                    <div class="px-3.5 py-2.5 rounded-2xl rounded-tl-md bg-slate-100 dark:bg-[#2C2C2E] text-slate-900 dark:text-white space-y-1">
                                        <div class="flex items-start justify-between gap-2">
                                            <div class="text-sm font-medium leading-relaxed">${m.text}</div>
                                            <button type="button" data-dlg-speak="${idx}" class="w-7 h-7 rounded-full bg-white/80 dark:bg-slate-700 text-[#007AFF] flex items-center justify-center shrink-0 cursor-pointer" title="${tr('朗讀這句', 'Pronounce sentence', 'この文を読み上げ')}">
                                                <i class="fa-solid fa-volume-high text-xs"></i>
                                            </button>
                                        </div>
                                        ${subLine ? `<div class="text-xs text-slate-500 dark:text-slate-400">${subLine}</div>` : ''}
                                    </div>
                                    ${m.correction ? `<div class="px-3 py-1.5 rounded-xl bg-amber-500/12 text-amber-800 dark:text-amber-300 text-xs">✨ ${m.correction}</div>` : ''}
                                    ${Array.isArray(m.vocab) && m.vocab.length ? `
                                        <div class="flex items-center gap-1.5 flex-wrap">
                                            ${m.vocab.map((w) => `<button type="button" data-dlg-add="${w}" class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF] hover:text-white transition cursor-pointer">${tr('+ 收錄', '+ Save', '+ 登録')} ${w}</button>`).join('')}
                                        </div>
                                    ` : ''}
                                </div>
                            </div>
                        `;
                    }).join('')}
                    ${isThinking ? `<div class="text-xs text-slate-400 pl-11">${tr(`${comp.name} 正在回覆中...`, `${comp.name} is replying...`, `${comp.name}が返信中...`)}</div>` : ''}
                </div>

                <!-- 訊息輸入區 -->
                <form id="lzhDlgForm" class="flex items-center gap-2">
                    <input id="lzhDlgInput" type="text" autocomplete="off" placeholder="${activeScenario.lang === 'ja' ? tr('試著用日文回覆（例如：渋谷に行きたいです）...', 'Reply in Japanese (e.g., 渋谷に行きたいです)...', '日本語で返信してみよう（例：渋谷に行きたいです）...') : tr('試著用英文回覆（例如：I would like an iced latte, please.）...', 'Reply in English (e.g., I would like an iced latte, please.)...', '英語で返信してみよう（例：I would like an iced latte, please.）...')}" class="flex-1 px-4 py-3 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-sm">
                    <button type="submit" ${isThinking ? 'disabled' : ''} class="px-5 py-3 rounded-2xl apple-btn-primary text-sm shrink-0 cursor-pointer">${tr('送出', 'Send', '送信')}</button>
                </form>
                <div class="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                    ${tr('完成 3 輪對話即可獲得 🪙 +35 金幣、❤️ +12 好感度與每日任務進度！點對話下方單字可免 AI 額度收入字庫。', 'Complete 3 turns to earn 🪙 +35 Coins, ❤️ +12 Bond & Daily Mission progress! Tap words below to save for free (0 AI quota).', '3ターン会話すると 🪙 +35コイン、❤️ +12好感度＆デイリー任務進捗を獲得！下の単語をタップするとAI枠消費0で保存できます。')}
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
        const leadWord = focusWordsList[0] || 'resilient';
        messages = [
            {
                role: 'assistant',
                text: `Hey! I checked your stats—let's conquer these tricky words together in a fun chat: ${wordStr}! Try making a sentence using "${leadWord}"!`,
                zh: `${comp.name}把你的弱點單字帶來特訓啦（${wordStr}）！試著用「${leadWord}」造個句子跟我聊聊吧，講歪了我也會搞笑幫你修好！`,
                ja: `${comp.name}が苦手単語（${wordStr}）を持ってきたよ！「${leadWord}」を使って例文を作って話しかけてみてね！`,
                correction: '',
                vocab: focusWordsList.slice(0, 4)
            }
        ];
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        render();
        // v15.4.4：保持純文字互動，不自動播放機械合成語音
    }

    if (typeof global.addEventListener === 'function') {
        global.addEventListener('lzh:language-changed', () => {
            const el = document.getElementById(MODAL_ID);
            if (el && !el.classList.contains('hidden')) render();
        });
    }

    global.LZHDialogueMode = {
        open,
        openWithFocusWords,
        close,
        startScenario,
        SCENARIOS
    };
})(typeof window !== 'undefined' ? window : globalThis);

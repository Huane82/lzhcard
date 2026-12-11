/**
 * LZHCard v16.2.0 — 冒險者圖書館、玩家撰寫書籍與共享發行系統 (js/library-system.js)
 *
 * 功能亮點（Apple HIG 極簡無 Emoji、三語 zh-TW / en / ja、雙入口互通）：
 *  1. 支援玩家撰寫「自創文章／故事／學習筆記／語言攻略／文法手冊（多分章）」與「單字書（一鍵由字庫製書）」。
 *  2. 發行模式二選一：免費捐贈至圖書館（0 版費，全體免費讀領），或支付 100 金幣版費發行販售（自訂 10~5000 金幣，作者實得 80% 分潤）。
 *  3. 與原「字庫商店（storeDecks）」無縫整併為「單字書」分類，同時在 3D 大世界室內圖書館櫃檯 NPC 與 App 底部「圖書館」分頁雙入口互通。
 *  4. 嚴格防重複購買：前後端雙重檢查（DB UNIQUE 約束 + 本地已擁有集合），已購買／已領取／作者本人直接解鎖閱讀與匯入，絕不重複扣款。
 *  5. 沉浸式閱讀器內建「點字即查＋一鍵收錄至字庫」與 UGC 檢舉機制（符合 Apple App Store Guideline 1.2）。
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'lzhLibraryFullscreenModal';
    const LOCAL_BOOKS_KEY = 'lzh_library_local_books_v1';
    const LOCAL_OWNED_KEY = 'lzh_library_local_owned_v1';
    const PUBLISH_FEE_COINS = 100;
    const MIN_PRICE_COINS = 10;
    const MAX_PRICE_COINS = 5000;

    const COVER_PALETTES = {
        classic_navy: { bg: '#1E3A5F', text: '#FFFFFF', labelZh: '典雅藏青', labelEn: 'Classic Navy', labelJa: 'ネイビー' },
        warm_parchment: { bg: '#D6C7AE', text: '#1C1917', labelZh: '暖羊皮紙', labelEn: 'Parchment', labelJa: '羊皮紙' },
        forest_linen: { bg: '#274C3E', text: '#FFFFFF', labelZh: '森林亞麻', labelEn: 'Forest Linen', labelJa: 'フォレスト' },
        crimson_foil: { bg: '#7F1D2C', text: '#FFFFFF', labelZh: '紅蓮書封', labelEn: 'Crimson Foil', labelJa: '紅蓮' },
        slate_mono: { bg: '#1F2937', text: '#FFFFFF', labelZh: '極簡墨黑', labelEn: 'Slate Mono', labelJa: 'モノクロ' },
        indigo_night: { bg: '#312E81', text: '#FFFFFF', labelZh: '星夜靛藍', labelEn: 'Indigo Night', labelJa: '夜空インディゴ' }
    };

    const SVG = {
        back: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
        book: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/></svg>',
        pen: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        shelf: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/></svg>',
        search: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
        coin: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10"/></svg>',
        check: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        plus: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
        trash: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
        flag: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
        download: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
    };

    function getLang() {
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
        const l = getLang();
        if (l === 'ja') return ja || en || zh;
        if (l === 'en') return en || zh;
        return zh;
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getBookTypeLabel(t) {
        const map = {
            vocab_book: tr('單字書', 'Vocab Book', '単語書'),
            story: tr('故事／小說', 'Story', '物語・小説'),
            notes: tr('學習筆記', 'Study Notes', '学習ノート'),
            guide: tr('語言攻略', 'Language Guide', '攻略本'),
            grammar: tr('文法手冊', 'Grammar', '文法ハンドブック'),
            essay: tr('隨筆散文', 'Essay', 'エッセイ')
        };
        return map[t] || tr('書籍', 'Book', '書籍');
    }

    function getCurrentCoins() {
        const gamiCoins = (global.LZHGamification && typeof global.LZHGamification.getWallet === 'function')
            ? Number(global.LZHGamification.getWallet().coins || 0)
            : 0;
        const userCoins = Number(global.userData && global.userData.coins) || 0;
        return Math.max(gamiCoins, userCoins);
    }

    function syncCoinsAfterTx(newBalance) {
        if (!Number.isFinite(Number(newBalance))) return;
        const bal = Math.max(0, Math.trunc(Number(newBalance)));
        if (global.userData) global.userData.coins = bal;
        const coinEl = document.getElementById('userCoinsDisplay');
        if (coinEl) coinEl.textContent = String(bal);
        try {
            if (global.LZHGamification && typeof global.LZHGamification.getWallet === 'function') {
                const st = global.LZHGamification.getState();
                if (st) st.coins = bal;
            }
        } catch (_) {}
    }

    function loadLocalBooks() {
        try {
            const raw = localStorage.getItem(LOCAL_BOOKS_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function saveLocalBooks(arr) {
        try {
            localStorage.setItem(LOCAL_BOOKS_KEY, JSON.stringify((arr || []).slice(0, 80)));
        } catch (_) {}
    }

    function loadLocalOwnedSet() {
        try {
            const raw = localStorage.getItem(LOCAL_OWNED_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return new Set(Array.isArray(arr) ? arr : []);
        } catch (_) {
            return new Set();
        }
    }

    function saveLocalOwnedSet(setObj) {
        try {
            localStorage.setItem(LOCAL_OWNED_KEY, JSON.stringify(Array.from(setObj || [])));
        } catch (_) {}
    }

    function getPurchasedStoreDeckIds() {
        const u = global.userData || {};
        const arr = Array.isArray(u.purchasedDeckIds) ? u.purchasedDeckIds
            : (Array.isArray(u.purchasedDecks) ? u.purchasedDecks : []);
        return new Set(arr.map((x) => String(x)));
    }

    async function apiFetch(path, options = {}) {
        const base = (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE)
            ? global.LZH_API_BASE.replace(/\/+$/, '')
            : 'https://lzhcard-server.tailee5605.ts.net';
        let token = '';
        try {
            if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
                token = await firebase.auth().currentUser.getIdToken(false);
            }
        } catch (_) {}
        if (!token && global.LzhApi && typeof global.LzhApi.getAccessToken === 'function') {
            token = global.LzhApi.getAccessToken() || '';
        }
        const headers = { ...(options.headers || {}) };
        if (token) headers.Authorization = `Bearer ${token}`;
        if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutMs = Number(options.timeoutMs) || 3500;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        let resp;
        try {
            resp = await fetch(`${base}${path}`, {
                method: options.method || 'GET',
                headers,
                body: options.body ? JSON.stringify(options.body) : undefined,
                signal: controller ? controller.signal : undefined
            });
        } finally {
            if (timer) clearTimeout(timer);
        }
        let data = {};
        try { data = await resp.json(); } catch (_) {}
        if (!resp.ok || data.ok === false) {
            const err = new Error(data.error || `HTTP ${resp.status}`);
            err.code = data.code || '';
            err.status = resp.status;
            err.alreadyOwned = Boolean(data.alreadyOwned);
            throw err;
        }
        return data;
    }

    // 預設館藏示範書（離線或尚無社群藏書時仍提供優質閱讀體驗）
    function getStarterCuratedBooks() {
        return [
            {
                id: 'curated_guide_fsrs',
                source: 'curated',
                authorName: tr('圖書館館長', 'Head Librarian', '図書館長'),
                bookType: 'guide',
                publishMode: 'donate',
                title: tr('記憶曲線與情境閱讀法', 'Spaced Repetition & Contextual Reading', '忘却曲線と文脈リーディング入門'),
                subtitle: tr('館藏免費推薦指南', 'Free Curated Library Guide', '図書館おすすめ無料ガイド'),
                summary: tr('教你如何結合 FSRS 記憶演算法與短篇閱讀，一邊看故事一邊點字收錄，記憶效率翻倍。', 'Learn how to combine FSRS reviews with short stories and tap-to-save words.', 'FSRS復習と短編リーディングを組み合わせて記憶効率を高める実践ガイド。'),
                coverStyle: 'classic_navy',
                languageTag: 'en',
                priceCoins: 0,
                isFree: true,
                isOwned: true,
                isAuthor: false,
                chapterCount: 2,
                vocabCount: 0,
                purchasesCount: 128,
                chapters: [
                    {
                        title: tr('第一章：為什麼語境比死背更有效', 'Chapter 1: Why Context Beats Rote Memory', '第1章：なぜ文脈が丸暗記より強いのか'),
                        body: 'When you encounter a resilient traveler exploring a luminous village, your brain links the word resilient to a vivid scene rather than an isolated line. Tap any English word in this paragraph to inspect its meaning and add it straight into your personal vocabulary deck.\n\nConsistent daily reviews build neural bridges. Even five minutes of curiosity each evening turns unfamiliar vocabulary into effortless intuition.'
                    },
                    {
                        title: tr('第二章：打造屬於自己的創作與單字書', 'Chapter 2: Publishing Your Own Books', '第2章：自分の本と単語書を出版しよう'),
                        body: 'Every learner can become an author in the Grand Library. Write bilingual stories, exam notes, or package your curated deck into a Vocabulary Book. Donate it freely to help fellow travelers, or pay the 100-coin publishing royalty to sell your work and earn 80% of every sale.'
                    }
                ],
                vocabCards: []
            }
        ];
    }

    // 狀態管理
    let isOpenFlag = false;
    let openedFromWorld3d = false;
    let activeTab = 'browse'; // 'browse' | 'shelf' | 'write' | 'reader'
    let filterType = 'all';   // 'all' | 'vocab_book' | 'story' | 'notes' | 'guide' | 'grammar' | 'donated'
    let sortMode = 'popular';
    let searchQuery = '';
    let loadingList = false;
    let serverBooks = [];
    let ownedBookIds = loadLocalOwnedSet();
    let myAuthoredBooks = [];
    let myShelfBooks = [];
    let activeReaderBook = null;
    let activeChapterIdx = 0;
    let readerFontSize = 15;
    let wordLookupPopup = null;

    // 寫作表單狀態
    let draft = {
        bookType: 'story',
        publishMode: 'donate',
        title: '',
        subtitle: '',
        summary: '',
        priceCoins: 50,
        coverStyle: 'classic_navy',
        languageTag: 'zh-TW',
        chapters: [{ title: tr('第一章', 'Chapter 1', '第1章'), body: '' }],
        selectedDeckCategory: ''
    };

    function getLocalDeckCategories() {
        const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
        const map = new Map();
        for (const w of list) {
            if (!w || !w.word) continue;
            const cat = String(w.category || tr('預設字庫', 'Default Deck', 'デフォルト単語帳')).trim();
            if (!map.has(cat)) map.set(cat, []);
            map.get(cat).push({
                word: String(w.word || ''),
                meaning: String(w.meaning || ''),
                phonetic: String(w.phonetic || ''),
                pos: String(w.pos || ''),
                sentence: String(w.sentence || ''),
                translation: String(w.translation || '')
            });
        }
        return map;
    }

    function normalizeStoreDecksAsVocabBooks() {
        const decks = Array.isArray(global.storeDecks) ? global.storeDecks : [];
        const boughtStoreIds = getPurchasedStoreDeckIds();
        const myUid = (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser)
            ? firebase.auth().currentUser.uid
            : (global.userData && global.userData.uid) || '';
        return decks.filter((d) => d && d.id && d.title).map((d) => {
            const price = Math.max(0, Number(d.price) || 0);
            const isAuthor = Boolean(myUid && (d.authorId === myUid || d.authorUid === myUid));
            const isOwned = isAuthor || boughtStoreIds.has(String(d.id)) || ownedBookIds.has(`store:${d.id}`);
            const cards = Array.isArray(d.words) ? d.words : (Array.isArray(d.cardsPreview) ? d.cardsPreview : []);
            return {
                id: `store:${d.id}`,
                storeDeckId: String(d.id),
                source: 'store_deck',
                authorName: d.author || d.authorName || tr('社群作者', 'Community Author', 'コミュニティ作者'),
                bookType: 'vocab_book',
                publishMode: price > 0 ? 'sell' : 'donate',
                title: d.title,
                subtitle: d.category || tr('社群單字書', 'Community Vocab Book', 'コミュニティ単語書'),
                summary: d.description || '',
                coverStyle: price > 0 ? 'crimson_foil' : 'forest_linen',
                languageTag: d.targetLang || 'en',
                priceCoins: price,
                isFree: price <= 0,
                isOwned,
                isAuthor,
                chapterCount: 0,
                vocabCount: Number(d.wordCount || d.cardCount || cards.length) || 0,
                purchasesCount: Number(d.downloads ?? d.downloadCount ?? d.downloadsCount) || 0,
                previewExcerpt: cards.slice(0, 4).map((c) => c.word).filter(Boolean).join(' · '),
                vocabCards: cards,
                chapters: []
            };
        });
    }

    function getCombinedCatalog() {
        const localBooks = loadLocalBooks().map((b) => ({
            ...b,
            isOwned: true
        }));
        const storeBooks = normalizeStoreDecksAsVocabBooks();
        const curated = getStarterCuratedBooks();
        const byId = new Map();
        for (const b of [...serverBooks, ...localBooks, ...storeBooks, ...curated]) {
            if (!b || !b.id) continue;
            if (!byId.has(b.id)) {
                byId.set(b.id, {
                    ...b,
                    isOwned: Boolean(b.isOwned || b.isAuthor || ownedBookIds.has(b.id))
                });
            }
        }
        let arr = Array.from(byId.values());
        if (filterType === 'donated') {
            arr = arr.filter((b) => b.publishMode === 'donate' || b.isFree);
        } else if (filterType !== 'all') {
            arr = arr.filter((b) => b.bookType === filterType);
        }
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            arr = arr.filter((b) =>
                String(b.title || '').toLowerCase().includes(q)
                || String(b.subtitle || '').toLowerCase().includes(q)
                || String(b.summary || '').toLowerCase().includes(q)
                || String(b.authorName || '').toLowerCase().includes(q)
            );
        }
        arr.sort((a, b) => {
            if (sortMode === 'newest') return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
            if (sortMode === 'price_asc') return (Number(a.priceCoins) || 0) - (Number(b.priceCoins) || 0);
            return (Number(b.purchasesCount) || 0) - (Number(a.purchasesCount) || 0);
        });
        return arr;
    }

    async function refreshData() {
        loadingList = true;
        render();
        // 同步觸發原本 storeDecks 載入（如果尚未載入）
        try {
            if ((!Array.isArray(global.storeDecks) || global.storeDecks.length === 0) && typeof global.renderStore === 'function') {
                void global.renderStore({ skipFetch: false });
            }
        } catch (_) {}

        try {
            const [booksRes, myRes] = await Promise.allSettled([
                apiFetch('/v1/library/books?limit=80', { timeoutMs: 3200 }),
                apiFetch('/v1/library/my', { timeoutMs: 3200 })
            ]);
            if (booksRes.status === 'fulfilled' && booksRes.value) {
                const res = booksRes.value;
                if (Array.isArray(res.books)) serverBooks = res.books;
                if (Array.isArray(res.ownedBookIds)) {
                    res.ownedBookIds.forEach((id) => ownedBookIds.add(id));
                    saveLocalOwnedSet(ownedBookIds);
                }
            }
            if (myRes.status === 'fulfilled' && myRes.value) {
                const myVal = myRes.value;
                myAuthoredBooks = Array.isArray(myVal.authored) ? myVal.authored : [];
                myShelfBooks = Array.isArray(myVal.shelf) ? myVal.shelf : [];
                myShelfBooks.forEach((b) => ownedBookIds.add(b.id));
                myAuthoredBooks.forEach((b) => ownedBookIds.add(b.id));
                saveLocalOwnedSet(ownedBookIds);
            }
        } catch (_) {
            // 離線或測試服後端未啟動時，無縫顯示本地＋館藏精選＋單字書
        } finally {
            loadingList = false;
            render();
        }
    }

    function importVocabCardsIntoUserDeck(bookTitle, cards) {
        if (!Array.isArray(cards) || cards.length === 0) {
            if (typeof global.showToast === 'function') {
                global.showToast(tr('此單字書內尚無可匯入的單字條目', 'No vocabulary entries found in this book', 'インポート可能な単語がありません'), 'warning');
            }
            return 0;
        }
        const deckName = String(bookTitle || tr('圖書館單字書', 'Library Vocab Book', '図書館単語書')).slice(0, 48);
        const list = Array.isArray(global.wordList) ? global.wordList : [];
        const existingSet = new Set(list.filter((w) => w && w.category === deckName).map((w) => String(w.word || '').toLowerCase()));
        let added = 0;
        for (const c of cards) {
            const wText = String(c.word || '').trim();
            if (!wText || existingSet.has(wText.toLowerCase())) continue;
            existingSet.add(wText.toLowerCase());
            list.push({
                id: `lib_${Date.now()}_${added}_${Math.random().toString(36).slice(2, 6)}`,
                word: wText,
                meaning: String(c.meaning || '').trim(),
                phonetic: String(c.phonetic || '').trim(),
                pos: String(c.pos || '').trim(),
                sentence: String(c.sentence || '').trim(),
                translation: String(c.translation || '').trim(),
                category: deckName,
                state: 'new',
                createdAt: Date.now()
            });
            added += 1;
        }
        if (added > 0) {
            if (typeof global.saveStorage === 'function') global.saveStorage();
            if (typeof global.renderCategoryDropdown === 'function') global.renderCategoryDropdown();
        }
        if (typeof global.showToast === 'function') {
            global.showToast(
                added > 0
                    ? tr(`已將「${deckName}」共 ${added} 個單字收錄進您的單字庫！`, `Imported ${added} words from "${deckName}" into your deck!`, `「${deckName}」から ${added} 語を単語帳へ追加しました！`)
                    : tr(`「${deckName}」中的單字都已存在於您的字庫中`, `All words from "${deckName}" are already in your deck`, `「${deckName}」の単語はすでに登録済みです`),
                'success'
            );
        }
        return added;
    }

    function launchBookReader(bookObj) {
        if (!bookObj) return;
        if (global.LZHBookReader && typeof global.LZHBookReader.open === 'function') {
            global.LZHBookReader.open(bookObj, {
                onAcquire: async (target) => {
                    const ok = await acquireBook(target, { stayInBookReader: true });
                    return ok ? activeReaderBook : null;
                },
                onImportVocab: (title, cards) => importVocabCardsIntoUserDeck(title, cards),
                onReport: (id) => reportBook(id),
                onEdit: (target) => openBookStudioForEdit(target)
            });
            return;
        }
        activeReaderBook = bookObj;
        activeChapterIdx = 0;
        wordLookupPopup = null;
        activeTab = 'reader';
        render();
    }

    async function openBookStudioForEdit(bookItem) {
        if (!global.LZHBookStudio || typeof global.LZHBookStudio.open !== 'function') {
            activeTab = 'write';
            render();
            return;
        }
        let target = bookItem || null;
        if (target && target.id && target.source !== 'curated' && target.source !== 'local' && target.source !== 'store_deck') {
            try {
                const res = await apiFetch(`/v1/library/books/${encodeURIComponent(target.id)}`);
                if (res && res.book) target = res.book;
            } catch (_) {}
        }
        global.LZHBookStudio.open({
            editBook: target,
            onPublished: async (res) => {
                if (res && res.coinsBalance !== undefined) syncCoinsAfterTx(res.coinsBalance);
                if (res && res.book && res.book.id) {
                    ownedBookIds.add(res.book.id);
                    saveLocalOwnedSet(ownedBookIds);
                }
                activeTab = 'browse';
                await refreshData();
            }
        });
    }

    function openBookStudioNew(fresh = false) {
        if (!global.LZHBookStudio || typeof global.LZHBookStudio.open !== 'function') {
            activeTab = 'write';
            render();
            return;
        }
        global.LZHBookStudio.open({
            fresh: Boolean(fresh),
            onPublished: async (res) => {
                if (res && res.coinsBalance !== undefined) syncCoinsAfterTx(res.coinsBalance);
                if (res && res.book && res.book.id) {
                    ownedBookIds.add(res.book.id);
                    saveLocalOwnedSet(ownedBookIds);
                }
                activeTab = 'browse';
                await refreshData();
            }
        });
    }

    async function openBookDetailOrReader(bookItem) {
        if (!bookItem) return;
        if (bookItem.source === 'store_deck') {
            activeReaderBook = { ...bookItem };
            launchBookReader(activeReaderBook);
            return;
        }
        if (bookItem.source === 'curated' || bookItem.source === 'local') {
            activeReaderBook = { ...bookItem, locked: false };
            launchBookReader(activeReaderBook);
            return;
        }
        try {
            const res = await apiFetch(`/v1/library/books/${encodeURIComponent(bookItem.id)}`);
            if (res && res.book) {
                activeReaderBook = res.book;
                launchBookReader(activeReaderBook);
                return;
            }
        } catch (err) {
            if (typeof global.showToast === 'function') global.showToast(err.message || tr('載入書籍失敗', 'Failed to load book', '読み込み失敗'), 'error');
        }
    }

    async function acquireBook(book, opts = {}) {
        if (!book) return false;
        // 雙重前端防呆：已擁有或作者本人絕不觸發重複扣款
        if (book.isAuthor || book.isOwned || ownedBookIds.has(book.id)) {
            if (typeof global.showToast === 'function') {
                global.showToast(tr('您已擁有此書，無需重複購買！已為您直接開啟閱讀', 'Already owned — opening directly without charging!', 'すでに所持済みのため重複購入せずに開きます'), 'info');
            }
            await openBookDetailOrReader(book);
            return true;
        }

        // 若是整合進來的社群字庫商店「單字書」
        if (book.source === 'store_deck' && book.storeDeckId) {
            if (openedFromWorld3d) {
                // v16.5.0：於 3D 大世界內直接於閱讀器檢視／免費領取單字書，絕不關閉圖書館或跳出遊戲至外部預覽彈窗
                if (book.isFree) {
                    ownedBookIds.add(book.id);
                    saveLocalOwnedSet(ownedBookIds);
                    book.isOwned = true;
                    importVocabCardsIntoUserDeck(book.title, book.vocabCards || []);
                    render();
                }
                await openBookDetailOrReader(book);
                return true;
            }
            if (typeof global.previewStoreDeck === 'function') {
                close();
                global.previewStoreDeck(book.storeDeckId);
                return true;
            }
            if (book.isFree) {
                ownedBookIds.add(book.id);
                saveLocalOwnedSet(ownedBookIds);
                importVocabCardsIntoUserDeck(book.title, book.vocabCards || []);
                render();
                return true;
            }
        }

        if (book.source === 'curated' || book.source === 'local') {
            ownedBookIds.add(book.id);
            saveLocalOwnedSet(ownedBookIds);
            book.isOwned = true;
            if (typeof global.showToast === 'function') global.showToast(tr(`已收藏「${book.title}」至我的書櫃`, `Saved "${book.title}" to your shelf`, `「${book.title}」を本棚に追加しました`), 'success');
            await openBookDetailOrReader(book);
            return true;
        }

        try {
            const res = await apiFetch(`/v1/library/books/${encodeURIComponent(book.id)}/acquire`, { method: 'POST' });
            if (res && res.ok) {
                ownedBookIds.add(book.id);
                saveLocalOwnedSet(ownedBookIds);
                if (res.coinsBalance !== undefined) syncCoinsAfterTx(res.coinsBalance);
                const fullBook = res.book || { ...book, isOwned: true, locked: false };
                activeReaderBook = fullBook;
                if (typeof global.showToast === 'function') {
                    global.showToast(
                        res.pricePaid > 0
                            ? tr(`購買成功（-${res.pricePaid} 金幣）！已收錄於您的書櫃`, `Purchased (-${res.pricePaid} Coins)! Added to your shelf.`, `購入完了（-${res.pricePaid} コイン）！本棚に追加されました。`)
                            : tr(`已免費領取館藏「${fullBook.title}」並加入書櫃！`, `Claimed free library book "${fullBook.title}"!`, `無料蔵書「${fullBook.title}」を受け取りました！`),
                        'success'
                    );
                }
                if (fullBook.bookType === 'vocab_book' && Array.isArray(fullBook.vocabCards) && fullBook.vocabCards.length > 0) {
                    importVocabCardsIntoUserDeck(fullBook.title, fullBook.vocabCards);
                }
                void refreshData();
                if (!opts.stayInBookReader) {
                    launchBookReader(fullBook);
                }
                return true;
            }
        } catch (err) {
            if (err && (err.alreadyOwned || err.code === 'ALREADY_OWNED')) {
                ownedBookIds.add(book.id);
                saveLocalOwnedSet(ownedBookIds);
                if (typeof global.showToast === 'function') {
                    global.showToast(tr('您已經購買或領取過此書籍，已防止重複扣款！', 'You already own this book — duplicate charge prevented!', 'すでに所持済みのため重複決済を防止しました！'), 'info');
                }
                await openBookDetailOrReader(book);
                return true;
            }
            if (typeof global.showToast === 'function') {
                global.showToast((err && err.message) || tr('取得書籍失敗（請確認已登入且金幣充足）', 'Failed to acquire book (please sign in and check coins)', '取得に失敗しました'), 'error');
            }
            return false;
        }
        return false;
    }

    async function publishDraftBook() {
        const title = String(draft.title || '').trim();
        if (!title) {
            if (typeof global.showToast === 'function') global.showToast(tr('請輸入書名', 'Please enter a book title', '書名を入力してください'), 'warning');
            return false;
        }

        const isVocab = draft.bookType === 'vocab_book';
        let vocabCards = [];
        let cleanChapters = [];

        if (isVocab) {
            const deckMap = getLocalDeckCategories();
            const cat = draft.selectedDeckCategory || Array.from(deckMap.keys())[0] || '';
            vocabCards = deckMap.get(cat) || [];
            if (vocabCards.length === 0) {
                if (typeof global.showToast === 'function') global.showToast(tr('請先選擇一個有單字的字庫來製作單字書', 'Select a non-empty vocabulary deck', '単語が入った単語帳を選択してください'), 'warning');
                return false;
            }
        } else {
            cleanChapters = (draft.chapters || [])
                .map((c, idx) => ({
                    title: String(c.title || '').trim() || tr(`第 ${idx + 1} 章`, `Chapter ${idx + 1}`, `第${idx + 1}章`),
                    body: String(c.body || '').trim()
                }))
                .filter((c) => c.body.length > 0);
            if (cleanChapters.length === 0) {
                if (typeof global.showToast === 'function') global.showToast(tr('請至少撰寫一個章節的內文', 'Please write at least one chapter', '少なくとも1章の本文を入力してください'), 'warning');
                return false;
            }
        }

        const isSell = draft.publishMode === 'sell';
        const priceCoins = isSell ? Math.max(MIN_PRICE_COINS, Math.min(MAX_PRICE_COINS, Math.trunc(Number(draft.priceCoins) || 50))) : 0;

        if (isSell && getCurrentCoins() < PUBLISH_FEE_COINS) {
            if (typeof global.showToast === 'function') {
                global.showToast(tr(`發行販售需支付 ${PUBLISH_FEE_COINS} 金幣版費，您目前金幣不足（可選擇免費捐贈至圖書館）`, `Need ${PUBLISH_FEE_COINS} coins publishing royalty fee (or donate freely to the library)`, `出版には版権料 ${PUBLISH_FEE_COINS} コインが必要です（図書館への無料寄贈も可能です）`), 'warning');
            }
            return false;
        }

        const payload = {
            title,
            subtitle: String(draft.subtitle || '').trim(),
            summary: String(draft.summary || '').trim(),
            bookType: draft.bookType,
            publishMode: draft.publishMode,
            priceCoins,
            coverStyle: draft.coverStyle || 'classic_navy',
            languageTag: draft.languageTag || getLang(),
            chapters: cleanChapters,
            vocabCards
        };

        try {
            const res = await apiFetch('/v1/library/books', { method: 'POST', body: payload });
            if (res && res.ok) {
                if (res.coinsBalance !== undefined) syncCoinsAfterTx(res.coinsBalance);
                if (res.book && res.book.id) {
                    ownedBookIds.add(res.book.id);
                    saveLocalOwnedSet(ownedBookIds);
                }
                if (typeof global.showToast === 'function') {
                    global.showToast(
                        isSell
                            ? tr(`已支付 ${PUBLISH_FEE_COINS} 金幣版費，成功發行販售「${title}」（售出可享 80% 分潤）！`, `Published "${title}" for sale (-${PUBLISH_FEE_COINS} fee, 80% author share)!`, `版権料 ${PUBLISH_FEE_COINS} コインで「${title}」を出版しました（売上の80%還元）！`)
                            : tr(`感謝捐贈！「${title}」已免費上架至圖書館館藏供所有旅者閱讀！`, `Donated "${title}" freely to the Grand Library!`, `「${title}」を図書館へ無料寄贈しました！`),
                        'success'
                    );
                }
                draft.title = '';
                draft.subtitle = '';
                draft.summary = '';
                draft.chapters = [{ title: tr('第一章', 'Chapter 1', '第1章'), body: '' }];
                activeTab = 'browse';
                await refreshData();
                return true;
            }
        } catch (err) {
            // 若為訪客未登入，給予明確登入提示；若純離線則暫存本機書稿
            const isGuest = typeof global.isGuestUser === 'function' ? global.isGuestUser() : false;
            if (isGuest) {
                if (typeof global.showToast === 'function') {
                    global.showToast(tr('請先登入帳號才能公開發行書籍或捐贈至雲端圖書館', 'Please sign in to publish or donate books to the cloud library', 'クラウド図書館へ出版・寄贈するにはログインしてください'), 'warning');
                }
                return false;
            }
            if (typeof global.showToast === 'function') {
                global.showToast((err && err.message) || tr('發行失敗，請稍後重試', 'Failed to publish book', '出版に失敗しました'), 'error');
            }
            return false;
        }
        return false;
    }

    async function deleteMyBook(bookId) {
        if (!bookId) return;
        try {
            await apiFetch(`/v1/library/books/${encodeURIComponent(bookId)}`, { method: 'DELETE' });
            if (typeof global.showToast === 'function') global.showToast(tr('已下架您的書籍', 'Book unpublished', '書籍を取り下げました'), 'success');
            await refreshData();
        } catch (err) {
            if (typeof global.showToast === 'function') global.showToast((err && err.message) || tr('下架失敗', 'Failed to unpublish', '削除に失敗しました'), 'error');
        }
    }

    async function reportBook(bookId) {
        if (!bookId) return;
        const reason = global.prompt(tr('請輸入檢舉原因（例如：不當內容、侵權或垃圾資訊）', 'Enter report reason:', '通報理由を入力してください：'));
        if (!reason || reason.trim().length < 2) return;
        try {
            await apiFetch(`/v1/library/books/${encodeURIComponent(bookId)}/report`, {
                method: 'POST',
                body: { reason: reason.trim() }
            });
            if (typeof global.showToast === 'function') global.showToast(tr('已送出檢舉，感謝維護圖書館秩序', 'Report submitted. Thank you!', '通報を送信しました'), 'success');
        } catch (err) {
            if (typeof global.showToast === 'function') global.showToast((err && err.message) || tr('檢舉失敗，請先登入', 'Sign in to submit a report', '送信失敗'), 'error');
        }
    }

    function lookupWordInReader(rawWord) {
        const clean = String(rawWord || '').replace(/[^a-zA-Z\u3040-\u30ff\u4e00-\u9faf'-]/g, '').trim();
        if (!clean || clean.length < 2) return;
        let meaning = '';
        let phonetic = '';
        try {
            if (global.LZHDictionary && typeof global.LZHDictionary.lookup === 'function') {
                const hit = global.LZHDictionary.lookup(clean.toLowerCase());
                if (hit) {
                    meaning = hit.meaning || hit.zh || '';
                    phonetic = hit.phonetic || '';
                }
            }
        } catch (_) {}
        wordLookupPopup = {
            word: clean,
            meaning: meaning || tr('尚未在離線詞典收錄，仍可直接加入單字本稍後 AI 補全釋義', 'Not in offline dict yet — save to deck and auto-fill later', 'オフライン辞書未登録（単語帳に追加可能）'),
            phonetic
        };
        render();
    }

    function renderInteractiveParagraph(bodyText) {
        const safeParas = String(bodyText || '').split(/\n+/).filter((p) => p.trim().length > 0);
        return safeParas.map((para) => {
            const tokenized = esc(para).replace(/([A-Za-z][A-Za-z'-]{1,})/g, '<button type="button" data-lib-word="$1" class="inline p-0 m-0 bg-transparent border-0 border-b border-dotted border-slate-400/70 hover:border-[#007AFF] hover:text-[#007AFF] cursor-pointer font-inherit text-inherit">$1</button>');
            return `<p class="mb-4 leading-8">${tokenized}</p>`;
        }).join('');
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.dataset.lzhFsIgnore = '1';
        el.className = 'hidden fixed inset-0 z-[94] bg-[#F2F2F7] dark:bg-black flex-col overflow-hidden';
        el.style.height = '100dvh';
        el.style.maxHeight = '100dvh';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        document.body.appendChild(el);
        return el;
    }

    function renderBookCardHtml(b) {
        const pal = COVER_PALETTES[b.coverStyle] || COVER_PALETTES.classic_navy;
        const owned = Boolean(b.isOwned || b.isAuthor || ownedBookIds.has(b.id));
        const priceLabel = b.isFree
            ? tr('免費捐贈館藏', 'Free Donation', '無料蔵書')
            : `${b.priceCoins} ${tr('金幣', 'Coins', 'コイン')}`;
        const metaCount = b.bookType === 'vocab_book'
            ? tr(`${b.vocabCount || 0} 個單字${b.pageCount > 0 ? ` · ${b.pageCount} 頁` : ''}`, `${b.vocabCount || 0} words${b.pageCount > 0 ? ` · ${b.pageCount}p` : ''}`, `${b.vocabCount || 0} 語`)
            : (b.pageCount > 0
                ? tr(`共 ${b.pageCount} 頁`, `${b.pageCount} pages`, `全 ${b.pageCount} ページ`)
                : tr(`${b.chapterCount || 1} 章`, `${b.chapterCount || 1} ch.`, `${b.chapterCount || 1} 章`));

        const hasCustomCover = Boolean(b.coverPage && global.LZHBookReader && typeof global.LZHBookReader.renderScaledThumbnailHtml === 'function');
        const coverThumbHtml = hasCustomCover
            ? `<div class="w-16 h-22 rounded-r-xl rounded-l-[3px] shrink-0 overflow-hidden shadow-xs border border-black/15 relative">
                   <div class="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/25 to-transparent z-10"></div>
                   ${global.LZHBookReader.renderScaledThumbnailHtml(b.coverPage, 64, 88)}
               </div>`
            : `<div class="w-16 h-22 rounded-r-xl rounded-l-[3px] shrink-0 p-2 flex flex-col justify-between shadow-xs border border-black/15 relative" style="background:${pal.bg};color:${pal.text};">
                   <div class="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-black/20 rounded-l-[3px]"></div>
                   <div class="text-[8.5px] font-bold uppercase tracking-wider opacity-80 truncate pl-1">${esc(getBookTypeLabel(b.bookType))}</div>
                   <div class="text-[10.5px] font-extrabold leading-tight line-clamp-3 pl-1">${esc(b.title)}</div>
               </div>`;

        return `
            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] flex gap-3.5 transition hover:border-[#007AFF]/60">
                ${coverThumbHtml}
                <div class="min-w-0 flex-1 flex flex-col justify-between gap-2">
                    <div class="space-y-1">
                        <div class="flex items-start justify-between gap-2">
                            <h4 class="text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-1">${esc(b.title)}</h4>
                            ${owned ? `<span class="px-2 py-0.5 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-[10px] font-bold shrink-0 inline-flex items-center gap-1">${SVG.check}<span>${tr('已擁有', 'Owned', '所持済')}</span></span>` : ''}
                        </div>
                        <div class="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                            <span>${esc(b.authorName || tr('旅者', 'Traveler', '旅人'))}</span>
                            <span>·</span>
                            <span>${esc(getBookTypeLabel(b.bookType))}</span>
                            <span>·</span>
                            <span>${esc(metaCount)}</span>
                        </div>
                        <p class="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">${esc(b.summary || b.previewExcerpt || b.subtitle || '')}</p>
                    </div>
                    <div class="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.06] dark:border-white/[0.08]">
                        <span class="text-xs font-bold ${b.isFree ? 'text-slate-600 dark:text-slate-300' : 'text-slate-900 dark:text-white'} inline-flex items-center gap-1">
                            ${!b.isFree ? SVG.coin : ''}<span>${esc(priceLabel)}</span>
                        </span>
                        <div class="flex items-center gap-1.5">
                            <button type="button" data-lib-open="${esc(b.id)}" class="px-3 py-1.5 rounded-xl border border-black/[0.1] dark:border-white/[0.14] text-slate-900 dark:text-white text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">
                                ${owned || b.isFree ? tr('閱讀', 'Read', '読む') : tr('試閱', 'Preview', '試し読み')}
                            </button>
                            ${owned ? '' : `
                                <button type="button" data-lib-acquire="${esc(b.id)}" class="px-3 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold cursor-pointer">
                                    ${b.isFree ? tr('免費領取', 'Claim', '無料取得') : tr('購買', 'Buy', '購入')}
                                </button>
                            `}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function renderBrowseTab() {
        const categories = [
            { id: 'all', label: tr('全部館藏', 'All Books', 'すべて') },
            { id: 'vocab_book', label: tr('單字書（字庫商店）', 'Vocab Books', '単語書') },
            { id: 'story', label: tr('故事／小說', 'Stories', '物語') },
            { id: 'notes', label: tr('學習筆記', 'Notes', 'ノート') },
            { id: 'guide', label: tr('語言攻略', 'Guides', '攻略') },
            { id: 'grammar', label: tr('文法手冊', 'Grammar', '文法') },
            { id: 'donated', label: tr('免費捐贈', 'Free Donations', '無料寄贈') }
        ];
        const list = getCombinedCatalog();

        return `
            <div class="max-w-4xl mx-auto space-y-4">
                ${openedFromWorld3d ? `
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-3">
                        <div class="space-y-0.5">
                            <div class="text-xs font-bold text-[#007AFF]">${tr('冒險者大圖書館 · 館員艾琳櫃檯', 'Grand Library · Reception Counter', '大図書館・司書カウンター')}</div>
                            <div class="text-xs text-slate-600 dark:text-slate-300">${tr('歡迎光臨！這裡匯集了旅人們捐贈與發行的原創書籍以及全部「單字書」。已購買的書都會自動鎖定，絕不會重複扣款喔。', 'Welcome! Browse traveler-written books & Vocab Books here. Owned titles are automatically protected against duplicate purchase.', 'ようこそ！旅人たちの書籍とすべての「単語書」を閲覧・購入・出版できます。所持済みの本は重複購入を防ぎます。')}</div>
                        </div>
                        <button type="button" id="lzhLibQuickWriteBtn" class="px-3.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer">
                            ${SVG.pen}<span>${tr('撰寫發行', 'Write', '執筆')}</span>
                        </button>
                    </div>
                ` : ''}

                <div class="flex flex-col sm:flex-row gap-2">
                    <div class="relative flex-1">
                        <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400">${SVG.search}</span>
                        <input id="lzhLibSearchInput" type="text" value="${esc(searchQuery)}" placeholder="${tr('搜尋書名、單字書、作者或關鍵字...', 'Search books, vocab decks, or authors...', '書名・単語書・作者を検索...')}" class="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] text-sm text-slate-900 dark:text-white outline-none focus:border-[#007AFF]">
                    </div>
                    <select id="lzhLibSortSelect" class="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] text-xs font-semibold text-slate-900 dark:text-white outline-none">
                        <option value="popular" ${sortMode === 'popular' ? 'selected' : ''}>${tr('熱門收藏', 'Popular', '人気順')}</option>
                        <option value="newest" ${sortMode === 'newest' ? 'selected' : ''}>${tr('最新上架', 'Newest', '新着順')}</option>
                        <option value="price_asc" ${sortMode === 'price_asc' ? 'selected' : ''}>${tr('免費／低價優先', 'Free & Lowest Price', '無料・安い順')}</option>
                    </select>
                </div>

                <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
                    ${categories.map((c) => `
                        <button type="button" data-lib-cat="${c.id}" class="px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${filterType === c.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] text-slate-700 dark:text-slate-300'}">
                            ${esc(c.label)}
                        </button>
                    `).join('')}
                </div>

                ${list.length > 0
                    ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">${list.map(renderBookCardHtml).join('')}</div>`
                    : (loadingList
                        ? `<div class="py-12 text-center text-xs text-slate-500">${tr('正在整理圖書館書架...', 'Loading library catalog...', '蔵書を読み込み中...')}</div>`
                        : `<div class="p-10 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] text-center space-y-2">
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('找不到符合條件的館藏', 'No matching books found', '該当する本が見つかりません')}</div>
                            <p class="text-xs text-slate-500">${tr('換個關鍵字試試，或成為第一位撰寫此類別書籍的作者！', 'Try another keyword or publish the first book in this category.', '別のキーワードを試すか、最初の本を執筆してみましょう。')}</p>
                        </div>`)
                }
            </div>
        `;
    }

    function renderShelfTab() {
        const allCatalog = getCombinedCatalog();
        const shelfMap = new Map();
        for (const b of myShelfBooks) shelfMap.set(b.id, b);
        for (const b of allCatalog) {
            if (b.isOwned && !shelfMap.has(b.id)) shelfMap.set(b.id, b);
        }
        const shelfArr = Array.from(shelfMap.values());

        return `
            <div class="max-w-4xl mx-auto space-y-6">
                <div class="space-y-3">
                    <div class="flex items-center justify-between">
                        <h3 class="text-sm font-bold text-slate-900 dark:text-white">${tr(`我的已購與館藏書櫃（${shelfArr.length}）`, `My Owned & Claimed Books (${shelfArr.length})`, `マイ本棚（${shelfArr.length}）`)}</h3>
                    </div>
                    ${shelfArr.length > 0
                        ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">${shelfArr.map(renderBookCardHtml).join('')}</div>`
                        : `<div class="p-8 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] text-center text-xs text-slate-500">${tr('書櫃還是空的，快去館藏尋書挑本好書或單字書吧！', 'Your shelf is empty — browse the library to collect books!', '本棚はまだ空です。図書館で本を探してみましょう！')}</div>`
                    }
                </div>

                <div class="space-y-3">
                    <div class="flex items-center justify-between">
                        <h3 class="text-sm font-bold text-slate-900 dark:text-white">${tr(`我撰寫發行的著作（${myAuthoredBooks.length}）`, `Books I Published (${myAuthoredBooks.length})`, `自分の出版作品（${myAuthoredBooks.length}）`)}</h3>
                        <button type="button" id="lzhLibShelfWriteBtn" class="px-3 py-1.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">${SVG.pen}<span>${tr('撰寫新書', 'New Book', '新規執筆')}</span></button>
                    </div>
                    ${myAuthoredBooks.length > 0 ? `
                        <div class="space-y-2.5">
                            ${myAuthoredBooks.map((b) => `
                                <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-3">
                                    <div class="min-w-0 flex-1">
                                        <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${esc(b.title)}</div>
                                        <div class="text-[11px] text-slate-500 mt-0.5">${esc(getBookTypeLabel(b.bookType))} · ${b.isFree ? tr('免費捐贈', 'Donated', '無料寄贈') : `${b.priceCoins} ${tr('金幣（80% 分潤）', 'Coins (80% share)', 'コイン')}`} · ${tr(`收藏/售出 ${b.purchasesCount || 0} 次`, `${b.purchasesCount || 0} acquired`, `${b.purchasesCount || 0} 件取得`)}</div>
                                    </div>
                                    <div class="flex items-center gap-1.5 shrink-0">
                                        <button type="button" data-lib-open="${esc(b.id)}" class="px-3 py-1.5 rounded-xl border border-black/[0.1] dark:border-white/[0.14] text-xs font-semibold text-slate-900 dark:text-white cursor-pointer">${tr('翻閱', 'Read', '読む')}</button>
                                        <button type="button" data-lib-edit="${esc(b.id)}" class="px-3 py-1.5 rounded-xl bg-[#007AFF]/12 text-[#007AFF] text-xs font-bold cursor-pointer">${tr('編輯', 'Edit', '編集')}</button>
                                        <button type="button" data-lib-delete="${esc(b.id)}" class="p-2 rounded-xl border border-black/[0.1] dark:border-white/[0.14] text-rose-500 hover:bg-rose-500/10 cursor-pointer" title="${tr('下架書籍', 'Unpublish', '取り下げ')}">${SVG.trash}</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    ` : `<div class="p-6 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] text-center text-xs text-slate-500">${tr('尚未發行任何著作，撰寫故事、筆記或單字書與社群共享吧！', 'No published books yet.', 'まだ出版した作品はありません。')}</div>`}
                </div>
            </div>
        `;
    }

    function renderWriteTab() {
        const deckMap = getLocalDeckCategories();
        const deckNames = Array.from(deckMap.keys());
        if (!draft.selectedDeckCategory && deckNames.length > 0) draft.selectedDeckCategory = deckNames[0];
        const isVocab = draft.bookType === 'vocab_book';
        const isSell = draft.publishMode === 'sell';
        const curCoins = getCurrentCoins();
        const estShare = Math.max(1, Math.floor((Number(draft.priceCoins) || 50) * 0.8));

        return `
            <div class="max-w-2xl mx-auto space-y-4">
                <!-- Canva 風格全螢幕書籍工作室主入口 -->
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#007AFF]/35 space-y-4 shadow-2xs">
                    <div class="space-y-1">
                        <div class="text-[11px] font-bold uppercase tracking-wider text-[#007AFF]">Book Studio</div>
                        <h3 class="text-base font-extrabold text-slate-900 dark:text-white">${tr('專業圖文與手繪書籍工作室（類 Canva 全螢幕排版）', 'Visual Book Studio (Canva-style Layout & Drawing)', 'ビジュアル書籍スタジオ（Canva風レイアウト＆手描き）')}</h3>
                        <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                            ${tr('支援最多 120 頁自由畫布、8 款一鍵套用範本、拖曳縮放旋轉文字／插圖（自動壓縮 WebP ≤ 1.2MB）、內建手繪插畫畫筆、6 種紙張材質、互動單字卡區塊、自訂付費試閱頁數（1~5 頁）與草稿自動雲端同步。', 'Up to 120 pages, 8 instant templates, drag/resize/rotate text & illustrations (WebP ≤ 1.2MB), freehand drawing brush, 6 paper textures, interactive vocab cards, custom 1–5 preview pages, and cloud drafts.', '最大120ページ、8種テンプレート、自由レイアウト、挿絵自動圧縮（1.2MB以下）、手描きイラストペン、6種紙質、単語カード挿入、試し読みページ設定に対応。')}
                        </p>
                    </div>
                    <div class="flex flex-col sm:flex-row gap-2.5">
                        <button type="button" id="lzhLibOpenStudioResumeBtn" class="flex-1 py-3 px-4 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold cursor-pointer">
                            ${tr('開啟全螢幕書籍工作室（繼續草稿）', 'Open Fullscreen Book Studio', '書籍スタジオを開く（下書き続行）')}
                        </button>
                        <button type="button" id="lzhLibOpenStudioFreshBtn" class="px-4 py-3 rounded-xl border border-black/[0.1] dark:border-white/[0.14] text-slate-900 dark:text-white text-xs font-bold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">
                            ${tr('建立全新空白書籍', 'New Blank Book', '新規作成')}
                        </button>
                    </div>
                </div>

                <details class="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] overflow-hidden">
                    <summary class="px-5 py-3.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                        ${tr('快速純文字章節／單字書簡易發行表單（選用）', 'Quick Plain-Text / Deck Publishing Form (Optional)', '簡易テキスト・単語書出版フォーム（任意）')}
                    </summary>
                <div class="p-5 pt-2 space-y-4">
                    <div>
                        <h3 class="text-base font-bold text-slate-900 dark:text-white">${tr('撰寫與發行新書', 'Write & Publish a Book', '本を執筆して出版・寄贈')}</h3>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${tr('支援多分章故事／學習筆記／文法攻略，或直接將自己的字庫打包成「單字書」上架至大世界圖書館。', 'Author multi-chapter books or package any of your decks into a Vocabulary Book.', '複数章の物語・学習ノート、または自分の単語帳を「単語書」として図書館へ出版できます。')}</p>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <span>${tr('書籍類別', 'Book Category', 'カテゴリ')}</span>
                            <select id="lzhLibDraftType" class="w-full px-3 py-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm text-slate-900 dark:text-white outline-none">
                                <option value="story" ${draft.bookType === 'story' ? 'selected' : ''}>${tr('故事／小說', 'Story / Fiction', '物語・小説')}</option>
                                <option value="notes" ${draft.bookType === 'notes' ? 'selected' : ''}>${tr('學習筆記', 'Study Notes', '学習ノート')}</option>
                                <option value="guide" ${draft.bookType === 'guide' ? 'selected' : ''}>${tr('語言攻略', 'Language Guide', '攻略本')}</option>
                                <option value="grammar" ${draft.bookType === 'grammar' ? 'selected' : ''}>${tr('文法手冊', 'Grammar Handbook', '文法ハンドブック')}</option>
                                <option value="essay" ${draft.bookType === 'essay' ? 'selected' : ''}>${tr('隨筆散文', 'Essay', 'エッセイ')}</option>
                                <option value="vocab_book" ${draft.bookType === 'vocab_book' ? 'selected' : ''}>${tr('單字書（匯入我的字庫）', 'Vocab Book (From My Deck)', '単語書（単語帳から作成）')}</option>
                            </select>
                        </label>
                        <label class="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <span>${tr('書封風格', 'Cover Style', '表紙カラー')}</span>
                            <select id="lzhLibDraftCover" class="w-full px-3 py-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm text-slate-900 dark:text-white outline-none">
                                ${Object.entries(COVER_PALETTES).map(([k, v]) => `<option value="${k}" ${draft.coverStyle === k ? 'selected' : ''}>${tr(v.labelZh, v.labelEn, v.labelJa)}</option>`).join('')}
                            </select>
                        </label>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <span>${tr('書名', 'Book Title', '書名')}</span>
                            <input id="lzhLibDraftTitle" type="text" maxlength="80" value="${esc(draft.title)}" placeholder="${tr('例：異世界單字旅行手記', 'e.g., Traveler’s Bilingual Diary', '例：異世界の単語旅日記')}" class="w-full px-3 py-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm text-slate-900 dark:text-white outline-none">
                        </label>
                        <label class="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <span>${tr('副標（選填）', 'Subtitle (Optional)', 'サブタイトル（任意）')}</span>
                            <input id="lzhLibDraftSubtitle" type="text" maxlength="120" value="${esc(draft.subtitle)}" placeholder="${tr('簡短標語或適用程度', 'Short tagline or level', '対象レベルや一言')}" class="w-full px-3 py-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm text-slate-900 dark:text-white outline-none">
                        </label>
                    </div>

                    <label class="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <span>${tr('書籍簡介', 'Summary', 'あらすじ・紹介')}</span>
                        <textarea id="lzhLibDraftSummary" rows="2" maxlength="600" placeholder="${tr('向圖書館讀者介紹這本書的精華內容...', 'Describe what readers will learn or enjoy...', 'この本の見どころを紹介してください...')}" class="w-full p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-sm text-slate-900 dark:text-white outline-none">${esc(draft.summary)}</textarea>
                    </label>

                    ${isVocab ? `
                        <div class="p-4 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] space-y-2">
                            <div class="text-xs font-bold text-slate-900 dark:text-white">${tr('選擇要封裝成「單字書」的字庫', 'Choose Deck to Package as Vocab Book', '単語書にする単語帳を選択')}</div>
                            ${deckNames.length > 0 ? `
                                <select id="lzhLibDraftDeckCat" class="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] text-sm text-slate-900 dark:text-white">
                                    ${deckNames.map((name) => `<option value="${esc(name)}" ${draft.selectedDeckCategory === name ? 'selected' : ''}>${esc(name)}（${(deckMap.get(name) || []).length} ${tr('字', 'words', '語')}）</option>`).join('')}
                                </select>
                            ` : `<div class="text-xs text-slate-500">${tr('您目前字庫尚無單字，請先至字庫管理新增單字。', 'No decks with words found yet.', '単語帳にまだ単語がありません。')}</div>`}
                        </div>
                    ` : `
                        <div class="space-y-3">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-bold text-slate-900 dark:text-white">${tr(`章節內容（共 ${draft.chapters.length} 章）`, `Chapters (${draft.chapters.length})`, `章の内容（全 ${draft.chapters.length} 章）`)}</span>
                                <button type="button" id="lzhLibAddChapterBtn" class="px-3 py-1.5 rounded-xl border border-black/[0.1] dark:border-white/[0.14] text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 cursor-pointer">${SVG.plus}<span>${tr('新增章節', 'Add Chapter', '章を追加')}</span></button>
                            </div>
                            ${draft.chapters.map((ch, idx) => `
                                <div class="p-3.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] space-y-2">
                                    <div class="flex items-center gap-2">
                                        <input type="text" data-draft-ch-title="${idx}" value="${esc(ch.title)}" placeholder="${tr(`第 ${idx + 1} 章標題`, `Chapter ${idx + 1} Title`, `第${idx + 1}章タイトル`)}" class="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#1C1C1E] text-xs font-bold text-slate-900 dark:text-white outline-none">
                                        ${draft.chapters.length > 1 ? `<button type="button" data-draft-ch-del="${idx}" class="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer">${SVG.trash}</button>` : ''}
                                    </div>
                                    <textarea rows="5" data-draft-ch-body="${idx}" placeholder="${tr('輸入本章正文（支援中英日混排；讀者閱讀英文單字時可直接點字查詞收錄）...', 'Write chapter content here...', '本文を入力してください...')}" class="w-full p-3 rounded-lg bg-white dark:bg-[#1C1C1E] text-sm text-slate-900 dark:text-white outline-none leading-relaxed">${esc(ch.body)}</textarea>
                                </div>
                            `).join('')}
                        </div>
                    `}

                    <!-- 發行方式：免費捐贈 vs 支付 100 金幣版費發行販售 -->
                    <div class="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
                        <div class="text-xs font-bold text-slate-900 dark:text-white">${tr('發行與共享方式', 'Publishing Mode', '公開・販売方式')}</div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button type="button" data-draft-pub="donate" class="p-3.5 rounded-xl border text-left transition cursor-pointer ${!isSell ? 'border-[#007AFF] bg-[#007AFF]/6' : 'border-black/[0.08] dark:border-white/[0.12]'}">
                                <div class="text-xs font-bold text-slate-900 dark:text-white">${tr('免費捐贈至圖書館（版費 0 金幣）', 'Donate Freely to Library (0 Fee)', '図書館へ無料寄贈（版権料 0）')}</div>
                                <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${tr('所有玩家可於館內免費閱讀與領取，分享知識零門檻。', 'Free for every traveler to read and claim.', '誰でも無料で閲覧・取得できます。')}</div>
                            </button>
                            <button type="button" data-draft-pub="sell" class="p-3.5 rounded-xl border text-left transition cursor-pointer ${isSell ? 'border-[#007AFF] bg-[#007AFF]/6' : 'border-black/[0.08] dark:border-white/[0.12]'}">
                                <div class="text-xs font-bold text-slate-900 dark:text-white">${tr(`支付 ${PUBLISH_FEE_COINS} 金幣版費發行販售`, `Publish for Sale (${PUBLISH_FEE_COINS} Coin Fee)`, `${PUBLISH_FEE_COINS} コイン版権料で販売出版`)}</div>
                                <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${tr('自訂售價 10~5000 金幣，每售出一本作者實得 80% 分潤。', 'Set price 10–5,000 coins; earn 80% on every sale.', '10〜5000コインで販売、売上の80%が還元されます。')}</div>
                            </button>
                        </div>

                        ${isSell ? `
                            <div class="p-3.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] flex flex-wrap items-center justify-between gap-3">
                                <label class="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                                    <span>${tr('販售定價（金幣）', 'Sale Price (Coins)', '販売価格（コイン）')}</span>
                                    <input id="lzhLibDraftPrice" type="number" min="${MIN_PRICE_COINS}" max="${MAX_PRICE_COINS}" value="${draft.priceCoins}" class="w-24 px-3 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] font-mono text-sm">
                                </label>
                                <div class="text-[11px] text-slate-600 dark:text-slate-300">
                                    ${tr(`版費：${PUBLISH_FEE_COINS} 金幣 · 每售出實得 +${estShare} 金幣 · 目前餘額 ${curCoins}`, `Fee: ${PUBLISH_FEE_COINS} · Author earns +${estShare}/sale · Balance: ${curCoins}`, `版権料：${PUBLISH_FEE_COINS}・1冊あたり +${estShare} 還元・残高 ${curCoins}`)}
                                </div>
                            </div>
                        ` : ''}

                        <button type="button" id="lzhLibPublishSubmitBtn" class="w-full py-3 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-sm font-bold cursor-pointer transition">
                            ${isSell ? tr(`支付 ${PUBLISH_FEE_COINS} 金幣版費並正式上架販售`, `Pay ${PUBLISH_FEE_COINS} Coins & Publish for Sale`, `${PUBLISH_FEE_COINS} コインを支払って出版する`) : tr('免費捐贈上架至冒險者圖書館', 'Donate & Publish to Library', '図書館へ無料寄贈する')}
                        </button>
                    </div>
                </div>
                </details>
            </div>
        `;
    }

    function renderReaderTab() {
        const b = activeReaderBook;
        if (!b) return renderBrowseTab();
        const owned = Boolean(b.isOwned || b.isAuthor || ownedBookIds.has(b.id));
        const locked = Boolean(b.locked && !owned && !b.isFree);
        const chapters = Array.isArray(b.chapters) ? b.chapters : [];
        const vocabCards = Array.isArray(b.vocabCards) ? b.vocabCards : [];
        const curCh = chapters[Math.min(activeChapterIdx, Math.max(0, chapters.length - 1))] || null;

        return `
            <div class="max-w-3xl mx-auto space-y-4">
                <div class="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] space-y-3">
                    <div class="flex items-start justify-between gap-3 flex-wrap">
                        <div class="space-y-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 text-[10px] font-bold">${esc(getBookTypeLabel(b.bookType))}</span>
                                ${owned ? `<span class="px-2 py-0.5 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-[10px] font-bold inline-flex items-center gap-1">${SVG.check}<span>${tr('已擁有（免重複購買）', 'Owned', '所持済')}</span></span>` : ''}
                            </div>
                            <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${esc(b.title)}</h3>
                            <div class="text-xs text-slate-500 dark:text-slate-400">${tr('作者', 'Author', '作者')}：${esc(b.authorName || tr('旅者', 'Traveler', '旅人'))}${b.subtitle ? ` · ${esc(b.subtitle)}` : ''}</div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            ${b.bookType !== 'vocab_book' ? `
                                <button type="button" id="lzhReaderFontMinus" class="px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.14] text-xs font-bold text-slate-900 dark:text-white cursor-pointer">A-</button>
                                <button type="button" id="lzhReaderFontPlus" class="px-2.5 py-1.5 rounded-lg border border-black/[0.1] dark:border-white/[0.14] text-xs font-bold text-slate-900 dark:text-white cursor-pointer">A+</button>
                            ` : ''}
                            ${!b.isAuthor && b.source !== 'curated' ? `<button type="button" id="lzhReaderReportBtn" class="p-2 rounded-lg border border-black/[0.1] dark:border-white/[0.14] text-slate-500 hover:text-rose-500 cursor-pointer" title="${tr('檢舉不當內容', 'Report', '通報')}">${SVG.flag}</button>` : ''}
                        </div>
                    </div>

                    ${b.bookType === 'vocab_book' ? `
                        <div class="space-y-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                            <div class="flex items-center justify-between gap-2 flex-wrap">
                                <span class="text-xs font-semibold text-slate-500">${tr(`收錄單字（${locked ? `試閱前 ${vocabCards.length} 字` : `共 ${vocabCards.length} 字`}）`, `Vocabulary (${vocabCards.length})`, `収録単語（${vocabCards.length} 語）`)}</span>
                                ${!locked ? `<button type="button" id="lzhReaderImportVocabBtn" class="px-3.5 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">${SVG.download}<span>${tr('一鍵匯入我的單字庫', 'Import to My Decks', '単語帳へ一括追加')}</span></button>` : ''}
                            </div>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                ${vocabCards.slice(0, locked ? 5 : 200).map((c) => `
                                    <div class="p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] space-y-0.5">
                                        <div class="flex items-baseline justify-between gap-2">
                                            <span class="text-sm font-bold text-slate-900 dark:text-white">${esc(c.word)}</span>
                                            ${c.phonetic ? `<span class="text-[11px] font-mono text-slate-400">${esc(c.phonetic)}</span>` : ''}
                                        </div>
                                        <div class="text-xs text-slate-600 dark:text-slate-300">${esc(c.meaning)}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : `
                        ${chapters.length > 1 ? `
                            <div class="flex items-center gap-1.5 overflow-x-auto pb-1 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                                ${chapters.map((ch, idx) => `
                                    <button type="button" data-reader-ch="${idx}" class="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${idx === activeChapterIdx ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-600 dark:text-slate-300'}">${esc(ch.title)}</button>
                                `).join('')}
                            </div>
                        ` : ''}
                        <div class="pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                            ${curCh ? `
                                <h4 class="text-base font-bold text-slate-900 dark:text-white mb-3">${esc(curCh.title)}</h4>
                                <div class="text-slate-800 dark:text-slate-100" style="font-size:${readerFontSize}px;">
                                    ${renderInteractiveParagraph(curCh.body)}
                                </div>
                            ` : `<div class="text-xs text-slate-500">${tr('尚無正文內容', 'No chapter content', '本文がありません')}</div>`}
                            <div class="text-[11px] text-slate-400 pt-2">${tr('提示：點擊內文中任一英文單字可即時查詞並一鍵收錄進單字本。', 'Tip: Tap any English word to look up its definition and save to your deck.', 'ヒント：本文中の英単語をタップすると意味を確認して単語帳に追加できます。')}</div>
                        </div>
                    `}

                    ${wordLookupPopup ? `
                        <div class="p-3.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] border border-[#007AFF]/40 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                                <div class="text-sm font-bold text-slate-900 dark:text-white">${esc(wordLookupPopup.word)} ${wordLookupPopup.phonetic ? `<span class="text-xs font-mono text-slate-400">${esc(wordLookupPopup.phonetic)}</span>` : ''}</div>
                                <div class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">${esc(wordLookupPopup.meaning)}</div>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                <button type="button" id="lzhReaderSaveWordBtn" class="px-3 py-1.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer">${tr('收錄單字', 'Save Word', '単語帳へ')}</button>
                                <button type="button" id="lzhReaderCloseLookupBtn" class="px-2.5 py-1.5 rounded-xl border border-black/[0.1] dark:border-white/[0.14] text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">${tr('關閉', 'Close', '閉じる')}</button>
                            </div>
                        </div>
                    ` : ''}

                    ${locked ? `
                        <div class="p-4 rounded-2xl bg-[#F2F2F7] dark:bg-[#2C2C2E] border border-black/[0.08] dark:border-white/[0.12] flex flex-col sm:flex-row items-center justify-between gap-3">
                            <div>
                                <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('試閱結束 · 買下這本書即可永久閱讀全文', 'Preview ended · Purchase to unlock full access forever', '試し読み終了・購入すると全文を無期限で読めます')}</div>
                                <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${tr('購買後自動收錄於您的書櫃並鎖定重複購買，80% 金幣將直接支持原作者。', 'Saved permanently to your shelf (duplicate-buy protected); 80% supports the author.', '購入後は本棚へ保存され重複購入を防止。売上の80%が作者へ還元されます。')}</div>
                            </div>
                            <button type="button" id="lzhReaderUnlockBuyBtn" class="px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer">
                                ${SVG.coin}<span>${tr(`以 ${b.priceCoins} 金幣購買`, `Buy for ${b.priceCoins} Coins`, `${b.priceCoins} コインで購入`)}</span>
                            </button>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }

    function render() {
        const el = document.getElementById(MODAL_ID);
        if (!el || !isOpenFlag) return;
        const coins = getCurrentCoins();
        const bodyHtml = activeTab === 'shelf'
            ? renderShelfTab()
            : (activeTab === 'write'
                ? renderWriteTab()
                : (activeTab === 'reader' ? renderReaderTab() : renderBrowseTab()));

        el.innerHTML = `
            <header class="px-4 h-14 bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-md border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-2 shrink-0" style="padding-top:env(safe-area-inset-top,0px);">
                <button type="button" id="lzhLibBackBtn" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-sm font-semibold text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer">
                    ${SVG.back}<span>${activeTab === 'reader' ? tr('返回館藏', 'Back', '戻る') : (openedFromWorld3d ? tr('返回櫃檯', 'Back to 3D', '大世界へ戻る') : tr('返回', 'Back', '戻る'))}</span>
                </button>
                <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${tr('冒險者圖書館', 'Grand Library', '冒険者の大図書館')}</div>
                <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-black/[0.09] dark:border-white/[0.12] text-xs font-bold text-slate-900 dark:text-white shrink-0">
                    ${SVG.coin}<span class="font-mono">${coins.toLocaleString()}</span>
                </div>
            </header>
            <div class="px-4 py-2 bg-white/80 dark:bg-[#1C1C1E]/80 border-b border-black/[0.06] dark:border-white/[0.08] flex justify-center shrink-0">
                <div class="inline-flex p-1 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] gap-1">
                    <button type="button" data-lib-tab="browse" class="px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${activeTab === 'browse' || activeTab === 'reader' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500 dark:text-slate-400'}">${SVG.book}<span>${tr('館藏尋書', 'Catalog', '蔵書検索')}</span></button>
                    <button type="button" data-lib-tab="shelf" class="px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${activeTab === 'shelf' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500 dark:text-slate-400'}">${SVG.shelf}<span>${tr('我的書櫃', 'My Shelf', '本棚')}</span></button>
                    <button type="button" data-lib-tab="write" class="px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${activeTab === 'write' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500 dark:text-slate-400'}">${SVG.pen}<span>${tr('撰寫發行', 'Write', '執筆・出版')}</span></button>
                </div>
            </div>
            <main class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 pb-16">${bodyHtml}</main>
        `;

        bindEvents(el);
    }

    function bindEvents(el) {
        const backBtn = el.querySelector('#lzhLibBackBtn');
        if (backBtn) {
            backBtn.onclick = () => {
                if (activeTab === 'reader') {
                    activeTab = 'browse';
                    wordLookupPopup = null;
                    render();
                } else {
                    close();
                }
            };
        }
        el.querySelectorAll('[data-lib-tab]').forEach((b) => {
            b.onclick = () => {
                activeTab = b.getAttribute('data-lib-tab') || 'browse';
                wordLookupPopup = null;
                render();
            };
        });
        const qwBtn = el.querySelector('#lzhLibQuickWriteBtn');
        const swBtn = el.querySelector('#lzhLibShelfWriteBtn');
        if (qwBtn) qwBtn.onclick = () => openBookStudioNew(false);
        if (swBtn) swBtn.onclick = () => openBookStudioNew(false);
        const stResume = el.querySelector('#lzhLibOpenStudioResumeBtn');
        const stFresh = el.querySelector('#lzhLibOpenStudioFreshBtn');
        if (stResume) stResume.onclick = () => openBookStudioNew(false);
        if (stFresh) stFresh.onclick = () => openBookStudioNew(true);

        const sInp = el.querySelector('#lzhLibSearchInput');
        if (sInp) {
            sInp.oninput = (e) => {
                searchQuery = e.target.value || '';
                render();
                const reFocused = document.getElementById('lzhLibSearchInput');
                if (reFocused) { reFocused.focus(); reFocused.setSelectionRange(searchQuery.length, searchQuery.length); }
            };
        }
        const sortSel = el.querySelector('#lzhLibSortSelect');
        if (sortSel) sortSel.onchange = (e) => { sortMode = e.target.value || 'popular'; render(); };
        el.querySelectorAll('[data-lib-cat]').forEach((b) => {
            b.onclick = () => { filterType = b.getAttribute('data-lib-cat') || 'all'; render(); };
        });

        const allBooks = getCombinedCatalog();
        const findBook = (id) => allBooks.find((x) => x.id === id) || myAuthoredBooks.find((x) => x.id === id) || myShelfBooks.find((x) => x.id === id);

        el.querySelectorAll('[data-lib-open]').forEach((b) => {
            b.onclick = () => openBookDetailOrReader(findBook(b.getAttribute('data-lib-open')));
        });
        el.querySelectorAll('[data-lib-edit]').forEach((b) => {
            b.onclick = () => openBookStudioForEdit(findBook(b.getAttribute('data-lib-edit')));
        });
        el.querySelectorAll('[data-lib-acquire]').forEach((b) => {
            b.onclick = () => acquireBook(findBook(b.getAttribute('data-lib-acquire')));
        });
        el.querySelectorAll('[data-lib-delete]').forEach((b) => {
            b.onclick = () => deleteMyBook(b.getAttribute('data-lib-delete'));
        });

        // 撰寫表單事件
        const dType = el.querySelector('#lzhLibDraftType');
        if (dType) dType.onchange = (e) => { draft.bookType = e.target.value; render(); };
        const dCover = el.querySelector('#lzhLibDraftCover');
        if (dCover) dCover.onchange = (e) => { draft.coverStyle = e.target.value; };
        const dTitle = el.querySelector('#lzhLibDraftTitle');
        if (dTitle) dTitle.oninput = (e) => { draft.title = e.target.value; };
        const dSub = el.querySelector('#lzhLibDraftSubtitle');
        if (dSub) dSub.oninput = (e) => { draft.subtitle = e.target.value; };
        const dSum = el.querySelector('#lzhLibDraftSummary');
        if (dSum) dSum.oninput = (e) => { draft.summary = e.target.value; };
        const dDeck = el.querySelector('#lzhLibDraftDeckCat');
        if (dDeck) dDeck.onchange = (e) => { draft.selectedDeckCategory = e.target.value; };
        const dPrice = el.querySelector('#lzhLibDraftPrice');
        if (dPrice) dPrice.oninput = (e) => { draft.priceCoins = Number(e.target.value) || 50; };

        el.querySelectorAll('[data-draft-ch-title]').forEach((inp) => {
            inp.oninput = () => {
                const i = Number(inp.getAttribute('data-draft-ch-title'));
                if (draft.chapters[i]) draft.chapters[i].title = inp.value;
            };
        });
        el.querySelectorAll('[data-draft-ch-body]').forEach((ta) => {
            ta.oninput = () => {
                const i = Number(ta.getAttribute('data-draft-ch-body'));
                if (draft.chapters[i]) draft.chapters[i].body = ta.value;
            };
        });
        el.querySelectorAll('[data-draft-ch-del]').forEach((btn) => {
            btn.onclick = () => {
                const i = Number(btn.getAttribute('data-draft-ch-del'));
                if (draft.chapters.length > 1) {
                    draft.chapters.splice(i, 1);
                    render();
                }
            };
        });
        const addChBtn = el.querySelector('#lzhLibAddChapterBtn');
        if (addChBtn) {
            addChBtn.onclick = () => {
                if (draft.chapters.length >= 20) return;
                draft.chapters.push({ title: tr(`第 ${draft.chapters.length + 1} 章`, `Chapter ${draft.chapters.length + 1}`, `第${draft.chapters.length + 1}章`), body: '' });
                render();
            };
        }
        el.querySelectorAll('[data-draft-pub]').forEach((b) => {
            b.onclick = () => {
                draft.publishMode = b.getAttribute('data-draft-pub') || 'donate';
                render();
            };
        });
        const pubBtn = el.querySelector('#lzhLibPublishSubmitBtn');
        if (pubBtn) pubBtn.onclick = () => { void publishDraftBook(); };

        // 閱讀器事件
        el.querySelectorAll('[data-reader-ch]').forEach((b) => {
            b.onclick = () => { activeChapterIdx = Number(b.getAttribute('data-reader-ch')) || 0; wordLookupPopup = null; render(); };
        });
        const fm = el.querySelector('#lzhReaderFontMinus');
        const fp = el.querySelector('#lzhReaderFontPlus');
        if (fm) fm.onclick = () => { readerFontSize = Math.max(12, readerFontSize - 2); render(); };
        if (fp) fp.onclick = () => { readerFontSize = Math.min(24, readerFontSize + 2); render(); };
        const repBtn = el.querySelector('#lzhReaderReportBtn');
        if (repBtn && activeReaderBook) repBtn.onclick = () => reportBook(activeReaderBook.id);
        const impBtn = el.querySelector('#lzhReaderImportVocabBtn');
        if (impBtn && activeReaderBook) {
            impBtn.onclick = () => importVocabCardsIntoUserDeck(activeReaderBook.title, activeReaderBook.vocabCards || []);
        }
        const buyBtn = el.querySelector('#lzhReaderUnlockBuyBtn');
        if (buyBtn && activeReaderBook) {
            buyBtn.onclick = () => acquireBook(activeReaderBook);
        }
        el.querySelectorAll('[data-lib-word]').forEach((wBtn) => {
            wBtn.onclick = () => lookupWordInReader(wBtn.getAttribute('data-lib-word'));
        });
        const saveW = el.querySelector('#lzhReaderSaveWordBtn');
        if (saveW && wordLookupPopup) {
            saveW.onclick = () => {
                importVocabCardsIntoUserDeck(tr('閱讀收錄字庫', 'Reading Vocabulary', '読書単語帳'), [{
                    word: wordLookupPopup.word,
                    meaning: wordLookupPopup.meaning,
                    phonetic: wordLookupPopup.phonetic
                }]);
                wordLookupPopup = null;
                render();
            };
        }
        const closeL = el.querySelector('#lzhReaderCloseLookupBtn');
        if (closeL) closeL.onclick = () => { wordLookupPopup = null; render(); };
    }

    function open(options = {}) {
        openedFromWorld3d = Boolean(options.fromWorld3d);
        activeTab = options.tab || 'browse';
        if (options.filterType) filterType = options.filterType;
        isOpenFlag = true;
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        render();
        void refreshData();
    }

    function close() {
        isOpenFlag = false;
        wordLookupPopup = null;
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    global.LZHLibrary = {
        open,
        close,
        isOpen: () => isOpenFlag,
        refreshData,
        openWrite: (from3d = false) => open({ fromWorld3d: from3d, tab: 'write' }),
        openShelf: (from3d = false) => open({ fromWorld3d: from3d, tab: 'shelf' }),
        PUBLISH_FEE_COINS
    };
})(typeof window !== 'undefined' ? window : globalThis);

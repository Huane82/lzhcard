/**
 * LZHCard v15.2 — 新手／訪客三語 100 單字字庫 ＋ 訪客轉正式帳號資料繼承／合併引擎 (js/guest-starter-handover.js)
 * 符合確認規格：
 *  1. 新手／訪客預設發放 100 單字字庫（依目標語言動態選擇 EN / JA / ZH，並依母語 zh-TW / en / ja 填入對應釋義與翻譯）
 *  2. 訪客登入後若轉登入「全新未註冊過帳號」→ 自動無縫繼承全部資料（字庫＋伴侶／成就／每日目標／3D 進度）並立即同步上雲
 *  3. 訪客登入後若轉登入「已註冊過的舊帳號」：
 *     - 若訪客完全沒動過預設 100 字且無其他變更 → 靜默略過不打擾
 *     - 若訪客有實質資料（背過卡、新增／編輯字、下載商店字庫、自訂進度）→ 跳出三語 Apple 確認窗：
 *       (A) 合併字庫：將所有訪客字庫獨立加上「(訪客匯入)」/「(Guest Import)」/「(ゲスト取込)」後綴併入帳號並上傳雲端；
 *           若會覆蓋非字庫訪客進度，明確警告並要求確認兩次
 *       (B) 捨棄訪客資料：嚴格警告訪客資料將被登入帳號覆蓋並強制「二次確認」後才刪除
 *       (C) 取消並登出回到訪客模式：完整保留訪客資料零遺失
 */
(function (global) {
    'use strict';

    const STARTER_SEEDED_PREFIX = 'lzhcard_starter_100_seeded__';
    const STARTER_META_PREFIX = 'lzhcard_starter_100_meta__';
    const GUEST_TOUCHED_KEY = 'lzhcard_guest_touched_data';
    const REDIRECT_HANDOVER_KEY = 'lzhcard_pending_guest_redirect_handover';
    const MODAL_ID = 'lzhGuestHandoverModal';

    const NON_DECK_STATE_KEYS = [
        'lzh_companion_v15_state',
        'lzh_achievements_v15_1',
        'lzh_gamification_v15_state',
        'lzh_world3d_v15_1_save'
    ];

    const STRINGS = {
        'zh-TW': {
            guestImportSuffix: '(訪客匯入)',
            starterToast: '🎁 已為您準備好「{deck}」（共 {count} 個單字），立即開始刷卡吧！',
            newAccountInherited: '✨ 歡迎加入！已將您的訪客字庫（共 {count} 字）與所有遊戲／伴侶進度自動繼承並備份至雲端！',
            modalTitle: '偵測到本機訪客學習資料',
            modalSub: '您登入的帳號（{email}）先前已註冊過。請決定如何處理目前的訪客本機資料：',
            summaryLine: '本機訪客資料：共 {decks} 個字庫、{words} 個單字',
            nonDeckWarn: '⚠️ 重要提醒：完整繼承（伴侶好感、成就、3D 角色等全部進度）僅限「全新未註冊過」的帳號。登入既有帳號時，非字庫的訪客進度將被此帳號的雲端資料覆蓋。',
            optMergeTitle: '合併字庫至我的帳號（上傳雲端）',
            optMergeDesc: '將訪客字庫全部加上「(訪客匯入)」獨立併入此帳號，與原本雲端字庫完全分開保存並立即同步雲端。',
            optDeleteTitle: '捨棄並刪除訪客資料',
            optDeleteDesc: '刪除本機訪客資料，僅保留並載入此帳號原有的雲端資料（需二次確認）。',
            btnCancelBackGuest: '取消並登出，回到訪客模式（保留本機資料）',
            confirmMergeTitle: '⚠️ 覆蓋警告（第 {step} / 2 次確認）',
            confirmMergeBody1: '合併字庫時，您的訪客單字庫會獨立加上「(訪客匯入)」並上傳至雲端保存；但伴侶／成就／3D 大世界等非字庫訪客資料將被此 Google／Apple 帳號覆蓋。確定要繼續嗎？',
            confirmMergeBody2: '最後確認：即將把訪客字庫（{words} 字）獨立併入「{email}」並以該帳號覆蓋其他本機進度，確定執行？',
            confirmMergeBtn1: '我了解，進行第 2 次確認',
            confirmMergeBtn2: '最終確認：合併字庫並上傳雲端',
            confirmDeleteTitle: '🚨 永久覆蓋警告（第 {step} / 2 次確認）',
            confirmDeleteBody1: '警告：選擇此項會導致您的本機訪客資料（共 {decks} 個字庫、{words} 個單字與進度）被登入的帳號覆蓋且永久刪除！',
            confirmDeleteBody2: '最後一次確認：按下後將永久刪除所有訪客本機資料，無法復原，確定要覆蓋嗎？',
            confirmDeleteBtn1: '我了解會覆蓋訪客資料（繼續第 2 次確認）',
            confirmDeleteBtn2: '最終確認：永久刪除訪客資料並載入帳號',
            btnGoBack: '返回重新選擇',
            toastMergedSuccess: '✅ 已將訪客字庫（{decks} 個分類、{words} 字）加上「(訪客匯入)」獨立併入帳號並同步雲端！',
            toastDeletedSuccess: '已清除本機訪客資料，並載入您的帳號雲端資料。',
            toastReturnedGuest: '已取消登入並返回訪客模式，您的訪客資料完整保留。'
        },
        en: {
            guestImportSuffix: '(Guest Import)',
            starterToast: '🎁 Your starter deck "{deck}" ({count} words) is ready — start studying right away!',
            newAccountInherited: '✨ Welcome! All your guest decks ({count} words) and companion/game progress have been automatically inherited and backed up to your new account!',
            modalTitle: 'Local Guest Data Detected',
            modalSub: 'This account ({email}) is already registered. Choose how to handle your local guest data:',
            summaryLine: 'Local guest data: {decks} deck(s), {words} word(s)',
            nonDeckWarn: '⚠️ Important: Full inheritance (companion, achievements, 3D world progress) is only available for brand-new accounts. Signing into an existing account will overwrite non-deck guest progress with your cloud account.',
            optMergeTitle: 'Merge Guest Decks into Account (Upload to Cloud)',
            optMergeDesc: 'Every guest deck will be saved separately with a "(Guest Import)" suffix alongside your existing cloud decks, then synced to the cloud.',
            optDeleteTitle: 'Discard & Delete Guest Data',
            optDeleteDesc: 'Permanently delete local guest data and load only your existing cloud account data (requires 2 confirmations).',
            btnCancelBackGuest: 'Cancel & Sign Out Back to Guest Mode (Keep Local Data)',
            confirmMergeTitle: '⚠️ Overwrite Warning (Confirmation {step} of 2)',
            confirmMergeBody1: 'Your guest word decks will be saved separately with "(Guest Import)" and uploaded to the cloud, but non-deck guest progress (companion/achievements/3D world) will be overwritten by this account. Continue?',
            confirmMergeBody2: 'Final confirmation: Merge {words} guest word(s) separately into "{email}" and overwrite other local guest states?',
            confirmMergeBtn1: 'I Understand, Proceed to Final Confirmation',
            confirmMergeBtn2: 'Final Confirm: Merge Decks & Sync to Cloud',
            confirmDeleteTitle: '🚨 Permanent Overwrite Warning (Confirmation {step} of 2)',
            confirmDeleteBody1: 'Warning: This will overwrite and permanently delete your local guest data ({decks} deck(s), {words} word(s) and progress) with the signed-in account!',
            confirmDeleteBody2: 'Final confirmation: All local guest data will be permanently deleted and cannot be undone. Overwrite now?',
            confirmDeleteBtn1: 'I Understand (Proceed to Final Confirmation)',
            confirmDeleteBtn2: 'Final Confirm: Delete Guest Data & Load Account',
            btnGoBack: 'Back to Options',
            toastMergedSuccess: '✅ Merged {decks} guest deck(s) ({words} words) with "(Guest Import)" suffix and synced to cloud!',
            toastDeletedSuccess: 'Local guest data deleted. Loaded your cloud account data.',
            toastReturnedGuest: 'Sign-in cancelled. Returned to guest mode with your local data intact.'
        },
        ja: {
            guestImportSuffix: '(ゲスト取込)',
            starterToast: '🎁 初心者向け単語帳「{deck}」（{count}語）を用意しました！さっそく学習を始めましょう！',
            newAccountInherited: '✨ ようこそ！ゲストの単語帳（{count}語）とパートナー／ゲーム進捗をすべて新規アカウントへ自動引き継ぎし、クラウド保存しました！',
            modalTitle: '端末内のゲストデータが見つかりました',
            modalSub: 'ログインしたアカウント（{email}）は既に登録済みです。ゲストデータの扱いを選択してください：',
            summaryLine: '端末のゲストデータ：{decks} 個の単語帳・{words} 単語',
            nonDeckWarn: '⚠️ 重要：すべてのデータ（パートナー・実績・3D進捗など）の完全引き継ぎは「完全新規アカウント」限定です。既存アカウントへログインすると、単語帳以外のゲスト進捗はアカウント側のデータで上書きされます。',
            optMergeTitle: '単語帳をアカウントに統合（クラウド保存）',
            optMergeDesc: 'ゲストの全単語帳に「(ゲスト取込)」を付けて既存データと完全に分けて追加し、クラウドへ保存します。',
            optDeleteTitle: 'ゲストデータを削除してアカウントのみ読込',
            optDeleteDesc: '端末内のゲストデータを完全に削除し、アカウントのクラウドデータのみを使用します（2回確認が必要です）。',
            btnCancelBackGuest: 'キャンセルしてゲストモードに戻る（データを保持）',
            confirmMergeTitle: '⚠️ 上書き警告（確認 {step} / 2 回目）',
            confirmMergeBody1: 'ゲストの単語帳は「(ゲスト取込)」付きで個別にクラウド保存されますが、パートナー・実績・3D進捗などの単語帳以外のゲストデータはログイン先アカウントで上書きされます。続行しますか？',
            confirmMergeBody2: '最終確認：ゲストの単語帳（{words}語）を「{email}」へ個別に統合し、その他のゲスト進捗を上書きしてもよろしいですか？',
            confirmMergeBtn1: '理解しました（最終確認へ進む）',
            confirmMergeBtn2: '最終確定：単語帳を統合してクラウド保存',
            confirmDeleteTitle: '🚨 完全削除・上書き警告（確認 {step} / 2 回目）',
            confirmDeleteBody1: '警告：続行すると端末内のゲストデータ（{decks}個の単語帳・{words}語および学習進捗）はログイン先アカウントで上書きされ、完全に削除されます！',
            confirmDeleteBody2: '最終確認：すべてのゲストデータを完全に削除します。この操作は取り消せません。本当に上書きしますか？',
            confirmDeleteBtn1: '上書きされることを理解しました（最終確認へ）',
            confirmDeleteBtn2: '最終確定：ゲストデータを削除して読込',
            btnGoBack: '選択肢に戻る',
            toastMergedSuccess: '✅ ゲストの単語帳（{decks}分類・{words}語）を「(ゲスト取込)」付きで統合しクラウド保存しました！',
            toastDeletedSuccess: 'ゲストデータを削除し、アカウントのクラウドデータを読み込みました。',
            toastReturnedGuest: 'ログインをキャンセルし、ゲストモードへ戻りました（データは保持されています）。'
        }
    };

    let _pendingGuestSnapshot = null;
    let _handoverLock = false;
    let _seedingPromise = null;
    let _starterCache = {};

    function getNativeLangKey() {
        const raw = String(
            localStorage.getItem('lzhcard_native_lang') ||
            localStorage.getItem('lzhcard_ui_lang') ||
            (typeof navigator !== 'undefined' ? navigator.language : '') ||
            'zh-TW'
        ).toLowerCase();
        if (raw.startsWith('ja')) return 'ja';
        if (raw.startsWith('en')) return 'en';
        return 'zh-TW';
    }

    function getTargetLangKey() {
        const raw = String(localStorage.getItem('lzhcard_target_lang') || 'en').toLowerCase();
        if (raw.startsWith('ja')) return 'ja';
        if (raw.startsWith('zh')) return 'zh';
        return 'en';
    }

    function tr(key, params = null) {
        const lang = getNativeLangKey();
        const dict = STRINGS[lang] || STRINGS['zh-TW'];
        let text = dict[key] || STRINGS['zh-TW'][key] || key;
        if (params && typeof params === 'object') {
            Object.keys(params).forEach((k) => {
                text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(params[k] ?? ''));
            });
        }
        return text;
    }

    function escapeHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function markGuestDataTouched() {
        try {
            const isGuest = typeof global.isGuestUser === 'function'
                ? global.isGuestUser()
                : (localStorage.getItem('lzhcard_guest_mode') === 'true' || !(global.auth && global.auth.currentUser));
            if (isGuest) {
                localStorage.setItem(GUEST_TOUCHED_KEY, 'true');
            }
        } catch (e) {}
    }

    async function loadStarterPackJson(targetKey) {
        const fileMap = {
            en: 'data/starter-100-en.json',
            ja: 'data/starter-100-ja.json',
            zh: 'data/starter-100-zh.json'
        };
        const cleanKey = fileMap[targetKey] ? targetKey : 'en';
        if (_starterCache[cleanKey]) return _starterCache[cleanKey];

        try {
            const res = await fetch(fileMap[cleanKey]);
            if (res && res.ok) {
                const json = await res.json();
                if (json && Array.isArray(json.entries) && json.entries.length > 0) {
                    _starterCache[cleanKey] = json;
                    return json;
                }
            }
        } catch (e) {
            console.warn('[LZHStarter100] 載入 starter JSON 失敗，嘗試回退內建辭典：', e);
        }

        // 極端離線備援：改由 LZHDictionary 取 100 筆
        if (global.LZHDictionary && typeof global.LZHDictionary.getEntriesByLevel === 'function') {
            const fallbackEntries = await global.LZHDictionary.getEntriesByLevel(1, cleanKey === 'ja' ? 'ja' : 'en');
            if (Array.isArray(fallbackEntries) && fallbackEntries.length > 0) {
                return {
                    targetLang: cleanKey,
                    deckNames: {
                        'zh-TW': cleanKey === 'ja' ? '新手必背 100 日文 N5' : '新手必背 100 基礎英文',
                        en: cleanKey === 'ja' ? 'Starter 100 Japanese N5' : 'Starter 100 Core English',
                        ja: cleanKey === 'ja' ? '初心者必須 100 日本語' : '初心者必須 100 英単語'
                    },
                    entries: fallbackEntries.slice(0, 100).map((e) => ({
                        word: e.word,
                        phonetic: e.phonetic || '',
                        sentence: e.sentence || '',
                        pos: { 'zh-TW': e.pos || '', en: e.pos || '', ja: e.pos || '' },
                        meaning: { 'zh-TW': e.meaning || '', en: e.meaning || '', ja: e.meaning || '' },
                        translation: { 'zh-TW': e.translation || '', en: e.translation || '', ja: e.translation || '' }
                    }))
                };
            }
        }
        return null;
    }

    function buildStarterCardsFromPack(pack, nativeKey) {
        const deckName = (pack.deckNames && (pack.deckNames[nativeKey] || pack.deckNames['zh-TW'])) || 'Starter 100';
        const now = Date.now();
        const detDeckId = typeof global.generateDeterministicDeckId === 'function'
            ? global.generateDeterministicDeckId(deckName)
            : undefined;

        const pickLocalized = (field) => {
            if (!field) return '';
            if (typeof field === 'string') return field;
            return String(field[nativeKey] || field['zh-TW'] || field.en || field.ja || '').trim();
        };

        const cards = (pack.entries || []).slice(0, 100).map((item, idx) => {
            const cleanWord = String(item.word || '').trim();
            const cardId = typeof global.generateDeterministicCardId === 'function'
                ? global.generateDeterministicCardId(deckName, cleanWord)
                : `starter_${now}_${idx}`;
            const card = {
                id: cardId,
                deckId: detDeckId,
                category: deckName,
                word: cleanWord,
                pos: pickLocalized(item.pos),
                phonetic: String(item.phonetic || '').trim(),
                meaning: pickLocalized(item.meaning),
                sentence: String(item.sentence || '').trim(),
                translation: pickLocalized(item.translation),
                level: 1,
                knowStreak: 0,
                state: 'new',
                stability: 0,
                difficulty: 5.5,
                reps: 0,
                lapses: 0,
                lastReview: 0,
                nextReview: 0,
                freeLevel: 1,
                freeStreak: 0,
                isStarterSeed: true,
                updatedAt: now
            };
            if (typeof global.migrateCardFSRS === 'function') {
                global.migrateCardFSRS(card);
            }
            return card;
        }).filter((c) => c.word);

        return { deckName, cards };
    }

    function isCardUntouchedStarter(c) {
        if (!c || typeof c !== 'object') return false;
        if (c.isStarterSeed !== true) return false;
        const hasProgress = (Number(c.reps) || 0) > 0 ||
            (Number(c.level) || 1) > 1 ||
            (Number(c.freeLevel) || 1) > 1 ||
            (Number(c.lapses) || 0) > 0 ||
            (Number(c.knowStreak) || 0) > 0 ||
            (c.state && c.state !== 'new');
        return !hasProgress;
    }

    /**
     * 🎁 為全新帳號或首次進入的訪客自動發放 100 單字字庫（或於新手設定改語系時替換尚未動過的預設包）
     */
    async function ensureStarter100ForCurrentScope(options = {}) {
        if (_seedingPromise) {
            await _seedingPromise.catch(() => {});
        }
        const run = () => _doEnsureStarter100ForCurrentScope(options);
        _seedingPromise = run().finally(() => {
            _seedingPromise = null;
        });
        return _seedingPromise;
    }

    async function _doEnsureStarter100ForCurrentScope(options = {}) {
        const {
            isBrandNewAccount = false,
            forceRefreshUntouched = false,
            silent = false
        } = options;

        const uid = (global.StorageEngine && typeof global.StorageEngine.getCurrentUid === 'function')
            ? global.StorageEngine.getCurrentUid()
            : ((global.auth && global.auth.currentUser) ? global.auth.currentUser.uid : '');
        const scope = uid || 'guest';
        const seededKey = `${STARTER_SEEDED_PREFIX}${scope}`;
        const metaKey = `${STARTER_META_PREFIX}${scope}`;
        const targetKey = getTargetLangKey();
        const nativeKey = getNativeLangKey();

        const currentList = Array.isArray(global.wordList) ? global.wordList : [];

        // 情況 A：新手設定剛切換目標語系／母語，且目前字庫「全為未動過的預設 100 字」→ 自動換成新語系 100 字包
        if (forceRefreshUntouched && currentList.length > 0 && currentList.every(isCardUntouchedStarter)) {
            let prevMeta = null;
            try { prevMeta = JSON.parse(localStorage.getItem(metaKey) || 'null'); } catch (e) {}
            if (prevMeta && prevMeta.targetKey === targetKey && prevMeta.nativeKey === nativeKey) {
                return false;
            }
            const pack = await loadStarterPackJson(targetKey);
            if (!pack) return false;
            const { deckName, cards } = buildStarterCardsFromPack(pack, nativeKey);
            if (!cards.length) return false;

            if (global.StorageEngine && typeof global.StorageEngine.setWordListInPlace === 'function') {
                global.StorageEngine.setWordListInPlace(cards);
            } else {
                currentList.length = 0;
                currentList.push(...cards);
            }
            global.selectedCategories = [deckName];
            try {
                localStorage.setItem('lzhcard_selected_categories', JSON.stringify([deckName]));
                localStorage.setItem(seededKey, '1');
                localStorage.setItem(metaKey, JSON.stringify({ targetKey, nativeKey, deckName }));
            } catch (e) {}

            if (typeof global.saveStorage === 'function') await global.saveStorage(Boolean(uid));
            if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
            if (typeof global.updateUI === 'function') global.updateUI();
            if (typeof global.nextCard === 'function') global.nextCard(true);
            return true;
        }

        // 情況 B：一般首次發放（僅限訪客首次 或 全新未註冊過的新帳號，絕不強塞給老玩家）
        if (uid && !isBrandNewAccount) {
            return false;
        }
        if (localStorage.getItem(seededKey) === '1' && currentList.length > 0) {
            return false;
        }
        if (currentList.length > 0) {
            // 已有字庫不覆蓋
            try { localStorage.setItem(seededKey, '1'); } catch (e) {}
            return false;
        }
        if (localStorage.getItem(seededKey) === '1') {
            // 已領過且使用者自己清空，不再強行重新發放
            return false;
        }

        const pack = await loadStarterPackJson(targetKey);
        if (!pack) return false;
        const { deckName, cards } = buildStarterCardsFromPack(pack, nativeKey);
        if (!cards.length) return false;

        if (global.StorageEngine && typeof global.StorageEngine.setWordListInPlace === 'function') {
            global.StorageEngine.setWordListInPlace(cards);
        } else if (Array.isArray(global.wordList)) {
            global.wordList.length = 0;
            global.wordList.push(...cards);
        }

        global.selectedCategories = [deckName];
        try {
            localStorage.setItem('lzhcard_selected_categories', JSON.stringify([deckName]));
            localStorage.setItem(seededKey, '1');
            localStorage.setItem(metaKey, JSON.stringify({ targetKey, nativeKey, deckName }));
        } catch (e) {}

        if (uid && global.db) {
            global.db.collection('users').doc(uid).set({
                starter100Seeded: true,
                hasCompletedInitialProvision: true
            }, { merge: true }).catch(() => {});
        }

        if (typeof global.saveStorage === 'function') {
            await global.saveStorage(Boolean(uid));
        }
        if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
        if (typeof global.updateUI === 'function') global.updateUI();
        if (typeof global.nextCard === 'function') global.nextCard(true);

        if (!silent && typeof global.showToast === 'function') {
            global.showToast(tr('starterToast', { deck: deckName, count: cards.length }), 'success');
        }
        return true;
    }

    function detectNonDeckGuestChanges() {
        let changed = false;
        const rawStates = {};
        NON_DECK_STATE_KEYS.forEach((k) => {
            try {
                const raw = localStorage.getItem(k);
                if (!raw) return;
                rawStates[k] = raw;
                const parsed = JSON.parse(raw);
                if (k === 'lzh_companion_v15_state') {
                    if (
                        (Number(parsed.affection) || 100) !== 100 ||
                        (Array.isArray(parsed.ownedOutfits) && parsed.ownedOutfits.length > 3) ||
                        (parsed.customProfile && (parsed.customProfile.name || parsed.customProfile.happyKey)) ||
                        (parsed.activeCharacterId && parsed.activeCharacterId !== 'kohaku')
                    ) {
                        changed = true;
                    }
                } else if (k === 'lzh_achievements_v15_1') {
                    if (parsed && Object.keys(parsed).length > 0) changed = true;
                } else if (k === 'lzh_gamification_v15_state') {
                    if ((parsed.today && (Number(parsed.today.reviews) || 0) > 0) || (Number(parsed.streakDays) || 1) > 1) {
                        changed = true;
                    }
                } else if (k === 'lzh_world3d_v15_1_save') {
                    if (parsed.pickedStarter === true || (Number(parsed.totalWishes) || 0) > 0) {
                        changed = true;
                    }
                }
            } catch (e) {}
        });
        return { hasNonDeckProgress: changed, rawStates };
    }

    /**
     * 📸 在觸發 Google / Apple / Email 登入前，安全快照本機訪客資料（避免 onAuthStateChanged 清掉）
     */
    async function capturePreLoginGuestSnapshot() {
        const wasGuest = Boolean(
            localStorage.getItem('lzhcard_guest_mode') === 'true' ||
            !(global.auth && global.auth.currentUser) ||
            (global.StorageEngine && localStorage.getItem(global.StorageEngine.LOCAL_OWNER_KEY) === 'guest')
        );
        if (!wasGuest) {
            _pendingGuestSnapshot = null;
            return null;
        }

        let guestDecks = [];
        try {
            if (global.StorageEngine && typeof global.StorageEngine.getLocalDecks === 'function') {
                const stored = await global.StorageEngine.getLocalDecks('guest');
                if (Array.isArray(stored) && stored.length > 0) {
                    guestDecks = stored;
                }
            }
        } catch (e) {}

        // 若記憶體中有更新的訪客字庫也納入快照
        if (Array.isArray(global.wordList) && global.wordList.length > 0 && !(global.auth && global.auth.currentUser)) {
            if (global.wordList.length >= guestDecks.length) {
                guestDecks = global.wordList.map((c) => ({ ...c }));
            }
        }

        const deckNamesSet = new Set(guestDecks.map((c) => String(c.category || '').trim() || '預設字庫'));
        const hasNonStarterCards = guestDecks.some((c) => c && c.isStarterSeed !== true);
        const hasStudyProgress = guestDecks.some((c) => c && !isCardUntouchedStarter(c) && (
            (Number(c.reps) || 0) > 0 ||
            (Number(c.level) || 1) > 1 ||
            (Number(c.freeLevel) || 1) > 1 ||
            (Number(c.lapses) || 0) > 0 ||
            (Number(c.knowStreak) || 0) > 0 ||
            (c.state && c.state !== 'new')
        ));
        const hasTouchedFlag = localStorage.getItem(GUEST_TOUCHED_KEY) === 'true';
        const { hasNonDeckProgress, rawStates } = detectNonDeckGuestChanges();

        // A5：若訪客只有原封不動的預設 100 字且沒背過／沒新增／沒下載商店字庫／沒改遊戲進度 → hasSubstantialData = false
        const hasSubstantialData = Boolean(
            hasNonStarterCards || hasStudyProgress || hasTouchedFlag || hasNonDeckProgress
        );

        _pendingGuestSnapshot = {
            capturedAt: Date.now(),
            decks: guestDecks,
            deckCount: deckNamesSet.size,
            wordCount: guestDecks.length,
            hasNonStarterCards,
            hasStudyProgress,
            hasNonDeckProgress,
            hasSubstantialData,
            rawStates
        };
        try {
            localStorage.setItem(REDIRECT_HANDOVER_KEY, '1');
        } catch (e) {}
        return _pendingGuestSnapshot;
    }

    async function clearGuestStagingOnly() {
        try {
            if (global.StorageEngine && typeof global.StorageEngine.getScopedKey === 'function') {
                const guestKey = global.StorageEngine.getScopedKey(global.StorageEngine.LOCAL_DECKS_KEY, 'guest');
                if (typeof global.LocalIDB !== 'undefined' && global.LocalIDB && typeof global.LocalIDB.remove === 'function') {
                    await global.LocalIDB.remove(guestKey);
                }
                localStorage.removeItem(guestKey);
                localStorage.removeItem(global.StorageEngine.getScopedKey(global.StorageEngine.LOCAL_DIRTY_KEY, 'guest'));
            }
            localStorage.removeItem(GUEST_TOUCHED_KEY);
            localStorage.removeItem(`${STARTER_SEEDED_PREFIX}guest`);
            localStorage.removeItem(`${STARTER_META_PREFIX}guest`);
            localStorage.removeItem(REDIRECT_HANDOVER_KEY);
        } catch (e) {}
        _pendingGuestSnapshot = null;
    }

    function resetNonDeckLocalStatesForExistingAccount() {
        // 既有帳號登入後若覆蓋本機未綁定訪客遊戲進度，先重置成乾淨預設再由雲端狀態接管
        NON_DECK_STATE_KEYS.forEach((k) => {
            try { localStorage.removeItem(k); } catch (e) {}
        });
    }

    /**
     * 🏷️ 依 A2：替每個訪客字庫加上「(訪客匯入)」/「(Guest Import)」/「(ゲスト取込)」後綴（若已重名則再加 (2)...）
     */
    function buildSuffixedGuestDecksForMerge(guestDecks, existingDecks) {
        const suffix = tr('guestImportSuffix');
        const existingNamesLower = new Set(
            (existingDecks || []).map((c) => String(c.category || '').trim().toLowerCase()).filter(Boolean)
        );
        const renameMap = new Map();

        const resolveNewDeckName = (rawName) => {
            const base = String(rawName || '').trim() || '預設字庫';
            if (renameMap.has(base)) return renameMap.get(base);
            let candidate = `${base} ${suffix}`;
            let n = 2;
            while (existingNamesLower.has(candidate.toLowerCase())) {
                candidate = `${base} ${suffix} (${n})`;
                n += 1;
            }
            existingNamesLower.add(candidate.toLowerCase());
            renameMap.set(base, candidate);
            return candidate;
        };

        const now = Date.now();
        const cloned = (guestDecks || []).map((c) => {
            const newCat = resolveNewDeckName(c.category);
            const detDeckId = typeof global.generateDeterministicDeckId === 'function'
                ? global.generateDeterministicDeckId(newCat)
                : undefined;
            const detCardId = typeof global.generateDeterministicCardId === 'function'
                ? global.generateDeterministicCardId(newCat, c.word)
                : `${c.id || 'g'}_${now}`;
            return {
                ...c,
                id: detCardId,
                deckId: detDeckId,
                category: newCat,
                isStarterSeed: false,
                updatedAt: Math.max(Number(c.updatedAt) || 0, now)
            };
        });

        return { cloned, addedDeckNames: Array.from(renameMap.values()) };
    }

    /**
     * 🪟 Apple 風格三語「訪客資料處理確認彈窗」（支援舊帳號合併／刪除皆採二次確認防呆）
     */
    function openHandoverChoiceModal(user, snapshot) {
        return new Promise((resolve) => {
            let modal = document.getElementById(MODAL_ID);
            if (modal) modal.remove();

            modal = document.createElement('div');
            modal.id = MODAL_ID;
            modal.className = 'fixed inset-0 z-[96] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4';
            modal.setAttribute('role', 'alertdialog');
            modal.setAttribute('aria-modal', 'true');

            const emailLabel = user.email || user.displayName || user.uid;
            let stage = 'choose'; // 'choose' | 'confirm_merge_1' | 'confirm_merge_2' | 'confirm_delete_1' | 'confirm_delete_2'

            const finish = (decision) => {
                modal.remove();
                resolve(decision);
            };

            const render = () => {
                const vars = {
                    email: escapeHtml(emailLabel),
                    decks: snapshot.deckCount,
                    words: snapshot.wordCount
                };

                if (stage === 'choose') {
                    modal.innerHTML = `
                        <div class="bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-slate-100 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                            <div class="flex items-start gap-3">
                                <div class="w-11 h-11 rounded-2xl bg-[#007AFF]/12 text-[#007AFF] flex items-center justify-center shrink-0 text-xl">
                                    <i class="fa-solid fa-cloud-arrow-up"></i>
                                </div>
                                <div class="min-w-0">
                                    <h3 class="text-base font-bold tracking-tight">${escapeHtml(tr('modalTitle'))}</h3>
                                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">${tr('modalSub', vars)}</p>
                                </div>
                            </div>

                            <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200/70 dark:border-slate-700/70 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2">
                                <i class="fa-solid fa-layer-group text-[#007AFF]"></i>
                                <span>${escapeHtml(tr('summaryLine', vars))}</span>
                            </div>

                            <div class="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 text-[11px] font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
                                ${escapeHtml(tr('nonDeckWarn'))}
                            </div>

                            <div class="space-y-2.5 pt-1">
                                <button type="button" id="lzhHoMergeBtn" class="w-full p-3.5 rounded-2xl bg-[#007AFF] hover:bg-[#0062CC] text-white text-left transition cursor-pointer shadow-sm">
                                    <div class="text-sm font-bold flex items-center gap-2">
                                        <i class="fa-solid fa-code-merge"></i>
                                        <span>${escapeHtml(tr('optMergeTitle'))}</span>
                                    </div>
                                    <div class="text-[11px] text-white/85 mt-1 leading-snug">${escapeHtml(tr('optMergeDesc'))}</div>
                                </button>

                                <button type="button" id="lzhHoDeleteBtn" class="w-full p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-left transition cursor-pointer">
                                    <div class="text-sm font-bold flex items-center gap-2">
                                        <i class="fa-solid fa-trash-can"></i>
                                        <span>${escapeHtml(tr('optDeleteTitle'))}</span>
                                    </div>
                                    <div class="text-[11px] opacity-85 mt-1 leading-snug">${escapeHtml(tr('optDeleteDesc'))}</div>
                                </button>

                                <button type="button" id="lzhHoCancelBtn" class="w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition cursor-pointer">
                                    ${escapeHtml(tr('btnCancelBackGuest'))}
                                </button>
                            </div>
                        </div>
                    `;
                    modal.querySelector('#lzhHoMergeBtn').onclick = () => {
                        // A3：非新帳號必先警告非字庫訪客資料會被覆蓋並要求兩次確認
                        stage = 'confirm_merge_1';
                        render();
                    };
                    modal.querySelector('#lzhHoDeleteBtn').onclick = () => {
                        stage = 'confirm_delete_1';
                        render();
                    };
                    modal.querySelector('#lzhHoCancelBtn').onclick = () => finish('cancel_back_guest');
                    return;
                }

                const isMerge = stage.startsWith('confirm_merge');
                const stepNum = stage.endsWith('_2') ? 2 : 1;
                const title = isMerge
                    ? tr('confirmMergeTitle', { step: stepNum })
                    : tr('confirmDeleteTitle', { step: stepNum });
                const body = isMerge
                    ? tr(stepNum === 1 ? 'confirmMergeBody1' : 'confirmMergeBody2', vars)
                    : tr(stepNum === 1 ? 'confirmDeleteBody1' : 'confirmDeleteBody2', vars);
                const confirmText = isMerge
                    ? tr(stepNum === 1 ? 'confirmMergeBtn1' : 'confirmMergeBtn2')
                    : tr(stepNum === 1 ? 'confirmDeleteBtn1' : 'confirmDeleteBtn2');

                const accentBg = isMerge
                    ? (stepNum === 2 ? 'bg-[#007AFF] hover:bg-[#0062CC]' : 'bg-amber-600 hover:bg-amber-700')
                    : (stepNum === 2 ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700');

                modal.innerHTML = `
                    <div class="bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-slate-100 rounded-3xl max-w-md w-full p-6 shadow-2xl border ${stepNum === 2 ? 'border-rose-400 dark:border-rose-600' : 'border-amber-300 dark:border-amber-700'} space-y-4">
                        <div class="space-y-1.5">
                            <h3 class="text-base font-extrabold ${stepNum === 2 && !isMerge ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300'}">${escapeHtml(title)}</h3>
                            <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(body)}</p>
                        </div>
                        <div class="flex flex-col gap-2 pt-2">
                            <button type="button" id="lzhHoConfirmStepBtn" class="w-full py-3 px-4 rounded-2xl ${accentBg} text-white text-xs font-extrabold transition cursor-pointer shadow-sm">
                                ${escapeHtml(confirmText)}
                            </button>
                            <button type="button" id="lzhHoBackBtn" class="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition cursor-pointer">
                                ${escapeHtml(tr('btnGoBack'))}
                            </button>
                        </div>
                    </div>
                `;

                modal.querySelector('#lzhHoBackBtn').onclick = () => {
                    stage = 'choose';
                    render();
                };
                modal.querySelector('#lzhHoConfirmStepBtn').onclick = () => {
                    if (stage === 'confirm_merge_1') {
                        stage = 'confirm_merge_2';
                        render();
                    } else if (stage === 'confirm_merge_2') {
                        finish('merge_decks');
                    } else if (stage === 'confirm_delete_1') {
                        stage = 'confirm_delete_2';
                        render();
                    } else if (stage === 'confirm_delete_2') {
                        finish('delete_guest');
                    }
                };
            };

            document.body.appendChild(modal);
            render();
        });
    }

    /**
     * 🔄 正式帳號登入完成後，依新／舊帳號規則執行訪客資料繼承、獨立合併或二次確認覆蓋
     */
    async function handlePostLoginHandover(user, { wasBrandNewAccount = false } = {}) {
        if (!user || !user.uid || _handoverLock) return;
        _handoverLock = true;
        try {
            // 若是 Redirect 登入回來，補抓一次 LocalIDB 中的 guest 資料
            if (!_pendingGuestSnapshot && localStorage.getItem(REDIRECT_HANDOVER_KEY) === '1') {
                await capturePreLoginGuestSnapshot();
            }

            const snap = _pendingGuestSnapshot;
            const uid = user.uid;

            // 標記帳號已完成首次初始化（避免日後再誤判為新帳號）
            if (global.db) {
                global.db.collection('users').doc(uid).set({
                    hasCompletedInitialProvision: true
                }, { merge: true }).catch(() => {});
            }

            // 情境 1：全新未曾註冊過的帳號 → 全部繼承訪客資料（或發放新手 100 字）
            if (wasBrandNewAccount) {
                if (snap && Array.isArray(snap.decks) && snap.decks.length > 0) {
                    const inheritedDecks = snap.decks.map((c) => ({
                        ...c,
                        updatedAt: Math.max(Number(c.updatedAt) || 0, Date.now())
                    }));
                    if (global.StorageEngine && typeof global.StorageEngine.setWordListInPlace === 'function') {
                        global.StorageEngine.setWordListInPlace(inheritedDecks);
                    } else if (Array.isArray(global.wordList)) {
                        global.wordList.length = 0;
                        global.wordList.push(...inheritedDecks);
                    }

                    // 保留所有本機伴侶／成就／每日目標／3D 進度並標記已領新手字庫
                    try {
                        localStorage.setItem(`${STARTER_SEEDED_PREFIX}${uid}`, '1');
                        const cats = Array.from(new Set(inheritedDecks.map((c) => c.category).filter(Boolean)));
                        if (cats.length > 0) {
                            global.selectedCategories = [cats[0]];
                            localStorage.setItem('lzhcard_selected_categories', JSON.stringify([cats[0]]));
                        }
                    } catch (e) {}

                    if (global.db) {
                        global.db.collection('users').doc(uid).set({
                            starter100Seeded: true,
                            hasCompletedInitialProvision: true
                        }, { merge: true }).catch(() => {});
                    }

                    if (global.StorageEngine && typeof global.StorageEngine.setLocalDecks === 'function') {
                        await global.StorageEngine.setLocalDecks(global.wordList, uid);
                    }
                    if (global.StorageEngine && typeof global.StorageEngine.flushCloudSave === 'function') {
                        await global.StorageEngine.flushCloudSave().catch(() => {});
                    } else if (typeof global.saveStorage === 'function') {
                        await global.saveStorage(true);
                    }

                    await clearGuestStagingOnly();
                    if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
                    if (typeof global.updateUI === 'function') global.updateUI();
                    if (typeof global.nextCard === 'function') global.nextCard(true);
                    if (typeof global.showToast === 'function') {
                        global.showToast(tr('newAccountInherited', { count: inheritedDecks.length }), 'success');
                    }
                    return;
                }

                // 全新帳號且沒有任何訪客資料 → 自動發放 100 單字新手字庫並上雲
                await clearGuestStagingOnly();
                await ensureStarter100ForCurrentScope({ isBrandNewAccount: true });
                return;
            }

            // 情境 2：既有已註冊過的老帳號
            if (!snap || !snap.hasSubstantialData) {
                // A5：訪客完全沒動過（或僅原封不動預設 100 字）→ 靜默清掉訪客暫存不打擾
                await clearGuestStagingOnly();
                return;
            }

            // 訪客有實質資料 → 彈出三語 Apple 確認窗（二次確認防呆）
            const decision = await openHandoverChoiceModal(user, snap);

            if (decision === 'cancel_back_guest') {
                // 安全退回訪客模式：登出並還原訪客本機資料
                try {
                    localStorage.setItem('lzhcard_guest_mode', 'true');
                    localStorage.setItem(global.StorageEngine.LOCAL_OWNER_KEY, 'guest');
                    if (global.StorageEngine && typeof global.StorageEngine.setLocalDecks === 'function') {
                        await global.StorageEngine.setLocalDecks(snap.decks, 'guest');
                    }
                    if (global.auth && typeof global.auth.signOut === 'function') {
                        await global.auth.signOut();
                    }
                    if (global.StorageEngine && typeof global.StorageEngine.setWordListInPlace === 'function') {
                        global.StorageEngine.setWordListInPlace(snap.decks);
                    }
                    if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
                    if (typeof global.updateUI === 'function') global.updateUI();
                    if (typeof global.showToast === 'function') global.showToast(tr('toastReturnedGuest'), 'info');
                } catch (e) {}
                _pendingGuestSnapshot = null;
                localStorage.removeItem(REDIRECT_HANDOVER_KEY);
                return;
            }

            if (decision === 'merge_decks') {
                // A2：所有訪客字庫獨立加上「(訪客匯入)」後綴併入帳號並上傳雲端；非字庫訪客狀態由既有帳號覆蓋
                const existingDecks = Array.isArray(global.wordList) ? [...global.wordList] : [];
                const { cloned, addedDeckNames } = buildSuffixedGuestDecksForMerge(snap.decks, existingDecks);
                const combined = [...cloned, ...existingDecks];

                if (snap.hasNonDeckProgress) {
                    resetNonDeckLocalStatesForExistingAccount();
                }

                if (global.StorageEngine && typeof global.StorageEngine.setWordListInPlace === 'function') {
                    global.StorageEngine.setWordListInPlace(combined);
                } else if (Array.isArray(global.wordList)) {
                    global.wordList.length = 0;
                    global.wordList.push(...combined);
                }

                if (global.StorageEngine && typeof global.StorageEngine.setLocalDecks === 'function') {
                    await global.StorageEngine.setLocalDecks(global.wordList, uid);
                }
                if (global.StorageEngine && typeof global.StorageEngine.flushCloudSave === 'function') {
                    await global.StorageEngine.flushCloudSave().catch(() => {});
                } else if (typeof global.saveStorage === 'function') {
                    await global.saveStorage(true);
                }

                await clearGuestStagingOnly();
                if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
                if (typeof global.updateUI === 'function') global.updateUI();
                if (typeof global.nextCard === 'function') global.nextCard(true);
                if (typeof global.showToast === 'function') {
                    global.showToast(tr('toastMergedSuccess', { decks: addedDeckNames.length, words: cloned.length }), 'success');
                }
                return;
            }

            if (decision === 'delete_guest') {
                if (snap.hasNonDeckProgress) {
                    resetNonDeckLocalStatesForExistingAccount();
                }
                await clearGuestStagingOnly();
                if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
                if (typeof global.updateUI === 'function') global.updateUI();
                if (typeof global.showToast === 'function') {
                    global.showToast(tr('toastDeletedSuccess'), 'info');
                }
            }
        } finally {
            _handoverLock = false;
        }
    }

    global.LZHStarterAndHandover = {
        ensureStarter100ForCurrentScope,
        capturePreLoginGuestSnapshot,
        handlePostLoginHandover,
        clearGuestStagingOnly,
        markGuestDataTouched,
        getPendingSnapshot: () => _pendingGuestSnapshot,
        isCardUntouchedStarter
    };
})(typeof window !== 'undefined' ? window : globalThis);

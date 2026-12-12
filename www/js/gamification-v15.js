/**
 * LZHCard v16.1 — 原神規格六幣分離經濟、每日委託、聽音挑戰、商城兌換與狐安提醒排程 (js/gamification-v15.js)
 */
(function (global) {
    'use strict';

    const STORAGE_KEY = 'lzh_gamification_v15_state';
    const MODAL_ID = 'dailyMissionsModal';
    const ORB_CRIMSON_IMG = 'images/gacha/orb_crimson_bell.png';
    const ORB_AZURE_IMG = 'images/gacha/orb_azure_bell.png';

    function getUiLang() {
        try {
            const raw = (typeof global.getCurrentLanguage === 'function')
                ? global.getCurrentLanguage()
                : (localStorage.getItem('lzhcard_native_lang') || localStorage.getItem('user_native_lang') || 'zh-TW');
            const low = String(raw || '').toLowerCase();
            if (low.startsWith('en')) return 'en';
            if (low.startsWith('ja')) return 'ja';
        } catch (e) {}
        return 'zh-TW';
    }

    function tr(zh, en, ja) {
        const lang = getUiLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    const ITEM_DEFS = [
        {
            id: 'streak_shield', icon: 'fa-shield-halved', color: 'text-[#007AFF]', price: 150, currency: 'coins',
            name: '連勝護盾', nameI18n: { en: 'Streak Shield', ja: '連続記録シールド' },
            desc: '未達標漏簽時自動抵銷斷簽懲罰', descI18n: { en: 'Automatically protects your streak if you miss a daily goal', ja: '目標未達成時に連続記録の途切れを自動で防ぐ' }
        },
        {
            id: 'double_xp', icon: 'fa-bolt', color: 'text-amber-500', price: 120, currency: 'coins',
            name: '雙倍經驗卡', nameI18n: { en: 'Double XP Card', ja: '経験値2倍カード' },
            desc: '接下來 30 分鐘刷卡與挑戰獲得 2 倍獎勵', descI18n: { en: 'Earn 2× XP and bonuses for the next 30 minutes', ja: '次の30分間、復習とチャレンジの報酬が2倍になる' }
        },
        {
            id: 'hint_card', icon: 'fa-lightbulb', color: 'text-emerald-500', price: 60, currency: 'coins',
            name: '字根提示卡', nameI18n: { en: 'Letter Hint Card', ja: 'ヒントカード' },
            desc: '聽音拼字答題時顯示首尾字母與長度提示', descI18n: { en: 'Reveals first/last letters & length during listening challenges', ja: 'リスニング挑戦中に頭文字と文字数ヒントを表示' }
        },
        {
            id: 'time_freeze', icon: 'fa-hourglass-half', color: 'text-sky-500', price: 100, currency: 'coins',
            name: '時間凍結沙漏', nameI18n: { en: 'Time Freeze Hourglass', ja: '時間停止の砂時計' },
            desc: '限時挑戰倒數凍結 15 秒', descI18n: { en: 'Freezes countdown timers for 15 seconds in timed challenges', ja: '制限時間チャレンジのカウントダウンを15秒停止' }
        },
        {
            id: 'review_postpone', icon: 'fa-calendar-plus', color: 'text-purple-500', price: 180, currency: 'coins',
            name: '複習延期券', nameI18n: { en: 'Rest Day Pass', ja: 'お休みチケット' },
            desc: '今天太忙時使用：今天免罰、不中斷連勝且夥伴不生氣', descI18n: { en: 'Busy today? Protects your streak and keeps your partner happy', ja: '忙しい日に使用：連続記録を守りパートナーも怒りません' }
        },
        {
            id: 'char_exp_book', icon: 'fa-book-open', color: 'text-rose-500', price: 240, currency: 'coins',
            name: '角色經驗書', nameI18n: { en: 'Companion EXP Tome', ja: 'キャラ経験値書' },
            desc: '於 3D 大世界「角色與武器」消耗金幣升級夥伴等級', descI18n: { en: 'Upgrade partner levels with Coins in 3D World Armory', ja: '3D冒険の装備庫でコインと併せてパートナーを強化' }
        },
        {
            id: 'weapon_ore', icon: 'fa-hammer', color: 'text-sky-600', price: 200, currency: 'coins',
            name: '武器精鍛石', nameI18n: { en: 'Weapon Forging Ore', ja: '武器鍛造鉱石' },
            desc: '於 3D 大世界「角色與武器」消耗金幣強化武器攻擊力', descI18n: { en: 'Forge & strengthen weapons with Coins in 3D World Armory', ja: '3D冒険の装備庫でコインと併せて武器を強化' }
        }
    ];

    function locItem(it) {
        const lang = getUiLang();
        return {
            ...it,
            name: (it.nameI18n && it.nameI18n[lang]) || it.name,
            desc: (it.descI18n && it.descI18n[lang]) || it.desc
        };
    }

    function todayKey(offsetDays = 0) {
        const d = new Date(Date.now() + offsetDays * 86400000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function monthKeyNow() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    function defaultState() {
        return {
            goals: {
                targetReviews: 20,
                targetNewWords: 10,
                targetMinutes: 15,
                reminderHour: 20,
                reminderEnabled: true
            },
            wallet: {
                coins: 300,
                appuStones: 0,
                ciyaStones: 0,
                crimsonBells: 0,
                azureBells: 0,
                omokageDew: 0,
                bellShards: 0
            },
            shopLimits: {
                monthKey: monthKeyNow(),
                crimsonBellDewUsed: 0,
                azureBellDewUsed: 0
            },
            streakDays: 1,
            lastActiveDate: todayKey(0),
            lastEvaluatedDate: todayKey(0),
            postponedDate: '',
            doubleXpUntil: 0,
            today: {
                date: todayKey(0),
                reviews: 0,
                newWords: 0,
                minutes: 0,
                bestCombo: 0,
                currentCombo: 0,
                challengeWins: 0,
                dialoguesDone: 0,
                claimedMissions: {},
                dailyBonusClaimed: false,
                goalRewarded: false
            },
            inventory: {
                streak_shield: 1,
                double_xp: 1,
                hint_card: 3,
                time_freeze: 2,
                review_postpone: 1,
                char_exp_book: 3,
                weapon_ore: 3
            }
        };
    }

    let state = loadState();
    let activeTab = 'missions'; // 'missions' | 'challenge' | 'items' | 'goals'
    let activeShopSubTab = 'bells'; // 'bells' | 'fragments' | 'appu' | 'items'
    let challengeState = null;

    function normalizeShopMonth(target) {
        const curMonth = monthKeyNow();
        if (!target.shopLimits || target.shopLimits.monthKey !== curMonth) {
            target.shopLimits = { monthKey: curMonth, crimsonBellDewUsed: 0, azureBellDewUsed: 0 };
        }
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return defaultState();
            const parsed = JSON.parse(raw);
            const def = defaultState();
            const parsedWallet = parsed.wallet || {};
            const migratedCiya = (typeof parsedWallet.ciyaStones === 'number')
                ? parsedWallet.ciyaStones
                : (Number(parsedWallet.crystals) || 0);
            const merged = {
                ...def,
                ...parsed,
                goals: { ...def.goals, ...(parsed.goals || {}) },
                wallet: {
                    coins: Number(parsedWallet.coins ?? def.wallet.coins) || 0,
                    appuStones: Number(parsedWallet.appuStones) || 0,
                    ciyaStones: Math.max(0, Number(migratedCiya) || 0),
                    crimsonBells: Number(parsedWallet.crimsonBells) || 0,
                    azureBells: Number(parsedWallet.azureBells) || 0,
                    omokageDew: Number(parsedWallet.omokageDew) || 0,
                    bellShards: Number(parsedWallet.bellShards) || 0
                },
                shopLimits: { ...def.shopLimits, ...(parsed.shopLimits || {}) },
                today: { ...def.today, ...(parsed.today || {}) },
                inventory: { ...def.inventory, ...(parsed.inventory || {}) }
            };
            normalizeShopMonth(merged);
            return merged;
        } catch (e) {
            return defaultState();
        }
    }

    function saveState() {
        normalizeShopMonth(state);
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {}
        if (global.userData) {
            if (typeof global.userData.coins === 'number') {
                state.wallet.coins = Math.max(state.wallet.coins, global.userData.coins);
            }
            if (typeof global.userData.appuStones === 'number') {
                state.wallet.appuStones = Math.max(state.wallet.appuStones, global.userData.appuStones);
            }
        }
        if (global.LzhApi && typeof global.LzhApi.request === 'function') {
            global.LzhApi.request('/v1/v15/daily-goals', {
                method: 'PATCH',
                body: {
                    targetReviews: state.goals.targetReviews,
                    targetNewWords: state.goals.targetNewWords,
                    targetMinutes: state.goals.targetMinutes,
                    reminderHour: state.goals.reminderHour,
                    reminderEnabled: state.goals.reminderEnabled,
                    lastEvaluatedDate: state.lastEvaluatedDate,
                    inventory: state.inventory,
                    missionsState: state.today
                }
            }).catch(() => {});
        }
        updateHomePortalSnippet();
        try {
            global.dispatchEvent(new CustomEvent('lzh:gamification-updated', {
                detail: {
                    todayReviews: state.today.reviews,
                    targetReviews: state.goals.targetReviews,
                    streakDays: state.streakDays,
                    wallet: getWallet()
                }
            }));
        } catch (e) {}
    }

    function normalizeCurrencyKey(currency) {
        if (currency === 'crystals' || currency === 'ciya') return 'ciyaStones';
        if (currency === 'appu') return 'appuStones';
        if (currency === 'crimson') return 'crimsonBells';
        if (currency === 'azure') return 'azureBells';
        if (currency === 'dew') return 'omokageDew';
        if (currency === 'shards') return 'bellShards';
        return currency || 'coins';
    }

    function addCoins(delta, reason = '') {
        const d = Math.round(Number(delta) || 0);
        if (!d) return;
        state.wallet.coins = Math.max(0, (Number(state.wallet.coins) || 0) + d);
        if (global.userData) {
            global.userData.coins = state.wallet.coins;
        }
        saveState();
        if (d > 0 && reason && typeof global.showToast === 'function') {
            global.showToast(tr(`+${d} 金幣（${reason}）`, `+${d} Coins (${reason})`, `+${d} コイン（${reason}）`), 'success');
        }
    }

    function addCurrency(currency, delta, reason = '') {
        const key = normalizeCurrencyKey(currency);
        const d = Math.round(Number(delta) || 0);
        if (!d || !Object.prototype.hasOwnProperty.call(state.wallet, key)) return false;
        if (key === 'coins') {
            addCoins(d, reason);
            return true;
        }
        state.wallet[key] = Math.max(0, (Number(state.wallet[key]) || 0) + d);
        if (key === 'appuStones' && global.userData) {
            global.userData.appuStones = state.wallet.appuStones;
        }
        saveState();
        if (d > 0 && reason && typeof global.showToast === 'function') {
            const labelMap = {
                appuStones: tr('亞普石', 'Appu Stones', 'アップ石'),
                ciyaStones: tr('次亞石', 'Ciya Stones', 'シア石'),
                crimsonBells: tr('緋焰百面鈴', 'Crimson Bells', '緋炎百面鈴'),
                azureBells: tr('湛藍百面鈴', 'Azure Bells', '湛藍百面鈴'),
                omokageDew: tr('面影露', 'Omokage Dew', '面影の露'),
                bellShards: tr('百面鈴的碎片', 'Bell Shards', '百面鈴の欠片')
            };
            global.showToast(`+${d} ${labelMap[key] || key}（${reason}）`, 'success');
        }
        return true;
    }

    function getWallet() {
        const coins = (global.userData && typeof global.userData.coins === 'number')
            ? Math.max(global.userData.coins, state.wallet.coins)
            : state.wallet.coins;
        const appuStones = (global.userData && typeof global.userData.appuStones === 'number')
            ? Math.max(global.userData.appuStones, state.wallet.appuStones)
            : state.wallet.appuStones;
        const ciyaStones = Math.max(0, Number(state.wallet.ciyaStones) || 0);
        return {
            coins: Number(coins) || 0,
            appuStones: Number(appuStones) || 0,
            ciyaStones,
            crimsonBells: Math.max(0, Number(state.wallet.crimsonBells) || 0),
            azureBells: Math.max(0, Number(state.wallet.azureBells) || 0),
            omokageDew: Math.max(0, Number(state.wallet.omokageDew) || 0),
            bellShards: Math.max(0, Number(state.wallet.bellShards) || 0),
            crystals: ciyaStones
        };
    }

    function setCurrency(currency, value) {
        const key = normalizeCurrencyKey(currency);
        if (!Object.prototype.hasOwnProperty.call(state.wallet, key)) return false;
        const nextVal = Math.max(0, Math.round(Number(value) || 0));
        state.wallet[key] = nextVal;
        if (key === 'coins' && global.userData) global.userData.coins = nextVal;
        if (key === 'appuStones' && global.userData) global.userData.appuStones = nextVal;
        saveState();
        return true;
    }

    function spendCurrency(currency, amount) {
        const cost = Math.max(0, Math.round(Number(amount) || 0));
        if (cost <= 0) return true;
        const key = normalizeCurrencyKey(currency);
        const curWallet = getWallet();
        if (!Object.prototype.hasOwnProperty.call(curWallet, key)) return false;
        if (curWallet[key] < cost) return false;
        state.wallet[key] = curWallet[key] - cost;
        if (key === 'coins' && global.userData) global.userData.coins = state.wallet.coins;
        if (key === 'appuStones' && global.userData) global.userData.appuStones = state.wallet.appuStones;
        saveState();
        return true;
    }

    function getMonthlyDewLimitStatus() {
        normalizeShopMonth(state);
        return {
            monthKey: state.shopLimits.monthKey,
            limitedUsed: Number(state.shopLimits.crimsonBellDewUsed) || 0,
            standardUsed: Number(state.shopLimits.azureBellDewUsed) || 0,
            cap: 5
        };
    }

    function convertAppuToCiya(amount) {
        const qty = Math.max(0, Math.floor(Number(amount) || 0));
        if (qty <= 0) return { ok: false, reason: 'invalid_qty' };
        if (!spendCurrency('appuStones', qty)) return { ok: false, reason: 'insufficient_appu' };
        addCurrency('ciyaStones', qty);
        return { ok: true, converted: qty };
    }

    function exchangeCiyaForBells(poolType, count = 1) {
        const qty = Math.max(1, Math.floor(Number(count) || 1));
        const cost = qty * 160;
        const bellKey = poolType === 'limited' ? 'crimsonBells' : 'azureBells';
        if (!spendCurrency('ciyaStones', cost)) return { ok: false, reason: 'insufficient_ciya', need: cost };
        addCurrency(bellKey, qty);
        return { ok: true, count: qty, cost, bellKey };
    }

    function exchangeDewForBells(poolType, count = 1) {
        const qty = Math.max(1, Math.floor(Number(count) || 1));
        normalizeShopMonth(state);
        const limitKey = poolType === 'limited' ? 'crimsonBellDewUsed' : 'azureBellDewUsed';
        const used = Number(state.shopLimits[limitKey]) || 0;
        if (used + qty > 5) return { ok: false, reason: 'monthly_limit', remaining: Math.max(0, 5 - used) };
        const cost = qty * 75;
        if (!spendCurrency('omokageDew', cost)) return { ok: false, reason: 'insufficient_dew', need: cost };
        state.shopLimits[limitKey] = used + qty;
        const bellKey = poolType === 'limited' ? 'crimsonBells' : 'azureBells';
        addCurrency(bellKey, qty);
        saveState();
        return { ok: true, count: qty, cost, remaining: 5 - state.shopLimits[limitKey] };
    }

    function exchangeDewForCoins(bundles = 1) {
        const qty = Math.max(1, Math.floor(Number(bundles) || 1));
        const cost = qty * 10;
        if (!spendCurrency('omokageDew', cost)) return { ok: false, reason: 'insufficient_dew', need: cost };
        addCoins(qty * 10000);
        return { ok: true, coinsAdded: qty * 10000 };
    }

    function exchangeDewForMaterials(matId, bundles = 1) {
        const qty = Math.max(1, Math.floor(Number(bundles) || 1));
        if (matId !== 'char_exp_book' && matId !== 'weapon_ore') return { ok: false, reason: 'invalid_material' };
        const cost = qty * 15;
        if (!spendCurrency('omokageDew', cost)) return { ok: false, reason: 'insufficient_dew', need: cost };
        state.inventory[matId] = (Number(state.inventory[matId]) || 0) + qty * 5;
        saveState();
        return { ok: true, matId, gained: qty * 5 };
    }

    function exchangeShardsForBells(poolType, count = 1) {
        const qty = Math.max(1, Math.floor(Number(count) || 1));
        const cost = qty * 5;
        const bellKey = poolType === 'limited' ? 'crimsonBells' : 'azureBells';
        if (!spendCurrency('bellShards', cost)) return { ok: false, reason: 'insufficient_shards', need: cost };
        addCurrency(bellKey, qty);
        return { ok: true, count: qty, cost, bellKey };
    }

    function consumeItem(itemId, count = 1) {
        const qty = Math.max(1, Math.floor(Number(count) || 1));
        const cur = Number(state.inventory[itemId]) || 0;
        if (cur < qty) return false;
        state.inventory[itemId] = cur - qty;
        saveState();
        return true;
    }

    /**
     * 跨日結算與未達標懲罰（已確認規則：1 夥伴生氣＋扣好感度 + 3 中斷連勝，可用護盾抵銷）
     */
    function evaluateDayRollover() {
        const today = todayKey(0);
        if (state.today.date === today) return;

        const prevDate = state.today.date;
        const prevReviews = Number(state.today.reviews) || 0;
        const target = Math.max(1, Number(state.goals.targetReviews) || 20);
        const wasPostponed = state.postponedDate === prevDate;

        if (prevDate && prevDate !== today) {
            if (prevReviews >= target || wasPostponed) {
                state.streakDays = (Number(state.streakDays) || 0) + 1;
            } else {
                // 未達成每日目標 → 觸發懲罰 1（夥伴生氣＋扣好感度）與 懲罰 3（連勝護盾抵銷或中斷連勝）
                if ((Number(state.inventory.streak_shield) || 0) > 0) {
                    state.inventory.streak_shield -= 1;
                    if (typeof global.showToast === 'function') {
                        global.showToast(tr('昨日未達標！已自動消耗 1 面「連勝護盾」保住連勝，但夥伴還是有點生氣喔！', 'Missed yesterday’s goal! Auto-used 1 Streak Shield, though your partner is still pouting.', '昨日未達成！連続記録シールドを1枚自動消費しましたが、パートナーはまだ拗ねています。'), 'warning');
                    }
                } else {
                    state.streakDays = 0;
                    if (typeof global.showToast === 'function') {
                        global.showToast(tr('昨日未達成每日目標：連勝紀錄已中斷，夥伴氣鼓鼓地等你補進度！', 'Missed daily goal: streak reset and your partner is waiting pouting!', '目標未達成：連続記録が途切れ、パートナーがぷんぷん待っています！'), 'error');
                    }
                }
                if (global.LZHCompanion && typeof global.LZHCompanion.triggerAngryPenalty === 'function') {
                    global.LZHCompanion.triggerAngryPenalty(`昨天只複習了 ${prevReviews}/${target} 張單字，偷懶被抓到了！`);
                }
            }
        }

        state.today = {
            date: today,
            reviews: 0,
            newWords: 0,
            minutes: 0,
            bestCombo: 0,
            currentCombo: 0,
            challengeWins: 0,
            dialoguesDone: 0,
            claimedMissions: {},
            dailyBonusClaimed: false,
            goalRewarded: false
        };
        state.lastEvaluatedDate = today;
        saveState();
    }

    function getMissionsList() {
        const t = state.today;
        const g = state.goals;
        return [
            {
                id: 'm_reviews',
                title: tr(`委託 1：完成今日複習目標（${g.targetReviews} 張）`, `Commission 1: Complete Today’s Goal (${g.targetReviews} cards)`, `依頼 1：今日の復習目標（${g.targetReviews} 枚）`),
                progress: Math.min(t.reviews, g.targetReviews),
                target: g.targetReviews,
                rewardLabel: tr('+10 次亞石 · +60 金幣 · +15 好感', '+10 Ciya Stones · +60 Coins · +15 Bond', '+10 シア石 · +60 コイン · +15 好感度'),
                rewardCiya: 10,
                rewardCoins: 60,
                rewardAffection: 15,
                rewardItem: null
            },
            {
                id: 'm_combo',
                title: tr('委託 2：單局連續答對 5 題不中斷', 'Commission 2: 5-Card Streak in One Session', '依頼 2：5問連続で正解'),
                progress: Math.min(t.bestCombo, 5),
                target: 5,
                rewardLabel: tr('+10 次亞石 · +40 金幣 · 提示卡 ×1', '+10 Ciya Stones · +40 Coins · Hint Card ×1', '+10 シア石 · +40 コイン · ヒント ×1'),
                rewardCiya: 10,
                rewardCoins: 40,
                rewardAffection: 10,
                rewardItem: 'hint_card'
            },
            {
                id: 'm_challenge',
                title: tr('委託 3：完成 1 次聽音挑戰或情境對話', 'Commission 3: Complete 1 Listening or Dialogue', '依頼 3：リスニング挑戦／会話練習を1回完了'),
                progress: Math.min((t.challengeWins || 0) + (t.dialoguesDone || 0), 1),
                target: 1,
                rewardLabel: tr('+10 次亞石 · +60 金幣 · +15 好感', '+10 Ciya Stones · +60 Coins · +15 Bond', '+10 シア石 · +60 コイン · +15 好感度'),
                rewardCiya: 10,
                rewardCoins: 60,
                rewardAffection: 15,
                rewardItem: null
            },
            {
                id: 'm_new_word',
                title: tr('委託 4：今日新增或建立 1 張單字卡', 'Commission 4: Add 1 New Word Card Today', '依頼 4：新しい単語を1語登録'),
                progress: Math.min(t.newWords || 0, 1),
                target: 1,
                rewardLabel: tr('+10 次亞石 · +40 金幣 · +10 好感', '+10 Ciya Stones · +40 Coins · +10 Bond', '+10 シア石 · +40 コイン · +10 好感度'),
                rewardCiya: 10,
                rewardCoins: 40,
                rewardAffection: 10,
                rewardItem: null
            }
        ];
    }

    function claimMission(missionId) {
        const m = getMissionsList().find((x) => x.id === missionId);
        if (!m || m.progress < m.target || state.today.claimedMissions[missionId]) return false;
        state.today.claimedMissions[missionId] = true;
        addCoins(m.rewardCoins, m.title);
        if (m.rewardCiya) {
            addCurrency('ciyaStones', m.rewardCiya);
        }
        if (m.rewardItem) {
            state.inventory[m.rewardItem] = (Number(state.inventory[m.rewardItem]) || 0) + 1;
        }
        if (global.LZHCompanion && typeof global.LZHCompanion.addAffection === 'function') {
            global.LZHCompanion.addAffection(m.rewardAffection, true);
        }
        saveState();
        renderModal();
        return true;
    }

    function claimDailyBonus() {
        const list = getMissionsList();
        const allClaimed = list.every((m) => Boolean(state.today.claimedMissions[m.id]));
        if (!allClaimed || state.today.dailyBonusClaimed) return false;
        state.today.dailyBonusClaimed = true;
        addCurrency('ciyaStones', 20, tr('完成全部每日委託額外獎勵', 'All Daily Commissions Bonus', 'デイリー依頼コンプリート報酬'));
        state.inventory.char_exp_book = (Number(state.inventory.char_exp_book) || 0) + 1;
        saveState();
        renderModal();
        return true;
    }

    function onCardReviewed(isCorrect = true) {
        evaluateDayRollover();
        state.today.reviews += 1;
        state.today.minutes = Math.min(300, Math.round(state.today.minutes + 0.35 * 10) / 10);
        if (isCorrect) {
            state.today.currentCombo += 1;
            if (state.today.currentCombo > state.today.bestCombo) {
                state.today.bestCombo = state.today.currentCombo;
            }
            if (state.today.currentCombo === 10 && global.LZHCompanion) {
                global.LZHCompanion.speakCue('combo_10');
            }
        } else {
            state.today.currentCombo = 0;
        }

        // 刷卡達標一半即可安撫生氣中的夥伴
        if (state.today.reviews >= Math.ceil(state.goals.targetReviews / 2)) {
            if (global.LZHCompanion && typeof global.LZHCompanion.calmDownIfAngry === 'function') {
                global.LZHCompanion.calmDownIfAngry();
            }
        }

        // 達成今日目標時發放達標獎勵並觸發夥伴歡呼
        if (!state.today.goalRewarded && state.today.reviews >= state.goals.targetReviews) {
            state.today.goalRewarded = true;
            const bonus = Date.now() < state.doubleXpUntil ? 100 : 50;
            addCoins(bonus, '完成今日複習目標！');
            if (global.LZHCompanion) {
                global.LZHCompanion.addAffection(15, true);
                global.LZHCompanion.speakCue('goal_done');
            }
        }
        saveState();
    }

    function onNewWordAdded(count = 1) {
        evaluateDayRollover();
        state.today.newWords += Math.max(1, Number(count) || 1);
        saveState();
    }

    function onDialogueCompleted() {
        evaluateDayRollover();
        state.today.dialoguesDone += 1;
        addCoins(35, '完成情境對話練習');
        saveState();
    }

    function useItem(itemId) {
        const count = Number(state.inventory[itemId]) || 0;
        if (count <= 0) {
            if (typeof global.showToast === 'function') global.showToast('此道具數量不足，可用金幣補充喔！', 'warning');
            return false;
        }
        if (itemId === 'double_xp') {
            state.inventory.double_xp -= 1;
            state.doubleXpUntil = Date.now() + 30 * 60 * 1000;
            saveState();
            if (typeof global.showToast === 'function') global.showToast('⚡ 已啟用雙倍經驗卡！接下來 30 分鐘雙倍獎勵', 'success');
            renderModal();
            return true;
        }
        if (itemId === 'review_postpone') {
            state.inventory.review_postpone -= 1;
            state.postponedDate = todayKey(0);
            if (global.LZHCompanion && typeof global.LZHCompanion.calmDownIfAngry === 'function') {
                global.LZHCompanion.calmDownIfAngry();
            }
            saveState();
            if (typeof global.showToast === 'function') global.showToast(tr('已使用複習延期券！今日免懲罰且夥伴不會生氣', 'Rest Day Pass active! Streak protected and your partner is happy.', 'お休みチケットを使用しました！連続記録と好感度が守られました'), 'success');
            renderModal();
            return true;
        }
        if (itemId === 'streak_shield') {
            if (typeof global.showToast === 'function') global.showToast(tr('連勝護盾為被動道具，漏簽時會自動生效保護連勝', 'Streak Shield activates automatically when a day is missed.', '連続記録シールドは未達成時に自動発動します'), 'info');
            return false;
        }
        if (itemId === 'hint_card' || itemId === 'time_freeze') {
            const hasW3d = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
            if (typeof global.showToast === 'function') global.showToast(hasW3d ? tr('此道具請在「聽音拼字挑戰」或「3D 大世界戰鬥」中直接使用', 'Use inside Listening Challenge or 3D World Battles.', 'リスニング挑戦または3D冒険バトルで使用できます') : tr('此道具請在「聽音拼字挑戰」中直接使用', 'Use inside Listening Challenge.', 'リスニング挑戦で使用できます'), 'info');
            return false;
        }
        if (itemId === 'char_exp_book' || itemId === 'weapon_ore') {
            if (typeof global.showToast === 'function') global.showToast(tr('請至 3D 大世界「角色與武器」升級夥伴或武器', 'Use in 3D World Armory to upgrade characters or weapons.', '3D冒険の「キャラ＆武器」強化画面で使用できます'), 'info');
            return false;
        }
        return false;
    }

    function buyItem(itemId) {
        const def = ITEM_DEFS.find((x) => x.id === itemId);
        if (!def) return false;
        if (!spendCurrency('coins', def.price)) {
            if (typeof global.showToast === 'function') global.showToast(tr(`金幣不足（需要 ${def.price} 金幣）`, `Insufficient Coins (need ${def.price})`, `コイン不足（必要：${def.price}）`), 'warning');
            return false;
        }
        state.inventory[itemId] = (Number(state.inventory[itemId]) || 0) + 1;
        saveState();
        if (typeof global.showToast === 'function') global.showToast(tr(`已購買「${locItem(def).name}」×1`, `Purchased ${locItem(def).name} ×1`, `${locItem(def).name} ×1 を購入しました`), 'success');
        renderModal();
        return true;
    }

    /**
     * 複習通知排程：預設由 狐安 發送（使用者可依習慣於夥伴設定調整）
     */
    async function scheduleReviewNotifications() {
        if (!state.goals.reminderEnabled) return;
        const dueCount = computeDueCardsCount();
        const remaining = Math.max(0, state.goals.targetReviews - state.today.reviews);
        const charName = (global.LZHCompanion && global.LZHCompanion.getNotificationCharacterName)
            ? global.LZHCompanion.getNotificationCharacterName()
            : tr('狐安', 'Hu-an', 'こあん');

        let dailyItems = [];
        try {
            if (global.LZHKohakuNotifications && typeof global.LZHKohakuNotifications.getDailySchedule === 'function') {
                dailyItems = await global.LZHKohakuNotifications.getDailySchedule(14);
            }
        } catch (_) {}

        if (dailyItems[0] && dailyItems[0].isPriority && global.LZHKohakuNotifications && typeof global.LZHKohakuNotifications.applyNotificationPhrase === 'function') {
            global.LZHKohakuNotifications.applyNotificationPhrase(dailyItems[0]);
        }

        const fallbackTitle = tr(`${charName}提醒你回來背單字啦！`, `${charName} reminds you to review!`, `${charName}が復習の時間をお知らせ！`);
        const fallbackBody = remaining > 0
            ? tr(
                `今天還差 ${remaining} 張就達標${dueCount > 0 ? `（目前有 ${dueCount} 張到期單字）` : ''}，花 3 分鐘搞定它吧！`,
                `${remaining} card(s) left for today’s goal${dueCount > 0 ? ` (${dueCount} due)` : ''}. Take 3 minutes to finish!`,
                `今日の目標まであと ${remaining} 枚${dueCount > 0 ? `（復習待ち ${dueCount} 語）` : ''}！3分で終わらせよう！`
            )
            : tr(
                `目前有 ${dueCount} 張到期單字等你複習，保持火熱手感！`,
                `${dueCount} due card(s) are waiting for review. Keep your streak alive!`,
                `復習待ちの単語が ${dueCount} 枚あるよ！この調子でキープしよう！`
            );

        const notifInfo = (global.LZHCompanion && typeof global.LZHCompanion.getNotificationIconInfo === 'function')
            ? global.LZHCompanion.getNotificationIconInfo()
            : { iconUrl: 'images/companions/fox_pet_happy.png', androidLargeIcon: 'companion_fox_pet', androidSmallIcon: 'ic_stat_lzhcard', characterName: charName };
        const isIosNative = Boolean(global.Capacitor && typeof global.Capacitor.getPlatform === 'function' && String(global.Capacitor.getPlatform()).toLowerCase() === 'ios');

        try {
            const localNotif = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
            if (!isIosNative && localNotif && typeof localNotif.schedule === 'function') {
                const perm = await localNotif.requestPermissions();
                if (perm && perm.display === 'granted') {
                    if (typeof localNotif.cancel === 'function') {
                        const cancelIds = [{ id: 15001 }, { id: 15002 }];
                        for (let i = 0; i < 30; i++) cancelIds.push({ id: 15100 + i });
                        await localNotif.cancel({ notifications: cancelIds }).catch(() => {});
                    }

                    const baseHour = Number(state.goals.reminderHour) || 20;
                    const now = Date.now();
                    const notifications = [];

                    if (dailyItems.length > 0) {
                        for (let idx = 0; idx < Math.min(14, dailyItems.length); idx++) {
                            const item = dailyItems[idx];
                            const atDate = new Date();
                            atDate.setDate(atDate.getDate() + idx);
                            atDate.setHours(baseHour, 0, 0, 0);
                            if (atDate.getTime() <= now + 60_000) continue;
                            notifications.push({
                                id: 15100 + idx,
                                title: item.title || fallbackTitle,
                                body: item.body || fallbackBody,
                                smallIcon: notifInfo.androidSmallIcon || 'ic_stat_lzhcard',
                                largeIcon: notifInfo.androidLargeIcon || 'companion_fox_pet',
                                schedule: { at: atDate }
                            });
                        }
                    }

                    if (notifications.length === 0) {
                        const targetTime = new Date();
                        targetTime.setHours(baseHour, 0, 0, 0);
                        if (targetTime.getTime() <= now) targetTime.setDate(targetTime.getDate() + 1);
                        notifications.push({
                            id: 15001,
                            title: fallbackTitle,
                            body: fallbackBody,
                            smallIcon: notifInfo.androidSmallIcon || 'ic_stat_lzhcard',
                            largeIcon: notifInfo.androidLargeIcon || 'companion_fox_pet',
                            schedule: { at: targetTime, repeats: true, every: 'day' }
                        });
                    }

                    const rescueTime = new Date();
                    rescueTime.setHours(22, 15, 0, 0);
                    if (rescueTime.getTime() <= now) rescueTime.setDate(rescueTime.getDate() + 1);
                    notifications.push({
                        id: 15002,
                        title: tr(`${charName}：連勝快斷掉囉！`, `${charName}: Your streak is about to break!`, `${charName}：連続記録が途切れそうだよ！`),
                        body: tr(
                            '睡前刷 5 張單字就能保住連勝與夥伴好感度！',
                            'Review 5 cards before bed to protect your streak and bond!',
                            '寝る前に5枚だけ復習して連続記録と好感度を守ろう！'
                        ),
                        smallIcon: notifInfo.androidSmallIcon || 'ic_stat_lzhcard',
                        largeIcon: notifInfo.androidLargeIcon || 'companion_fox_pet',
                        schedule: { at: rescueTime, repeats: true, every: 'day' }
                    });

                    await localNotif.schedule({ notifications });
                }
            }
        } catch (e) {}

        if (global.LZHCompanion && typeof global.LZHCompanion.syncToIosEcosystem === 'function') {
            global.LZHCompanion.syncToIosEcosystem();
        }
    }

    async function requestBrowserNotificationPermission() {
        if (!('Notification' in global)) {
            if (typeof global.showToast === 'function') global.showToast(tr('此瀏覽器不支援系統推播通知，已啟用 App 內提醒', 'System push notifications are unavailable in this browser; in-app reminders active.', 'このブラウザは通知に未対応のためアプリ内通知を使用します'), 'info');
            return false;
        }
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
            const notifInfo = (global.LZHCompanion && typeof global.LZHCompanion.getNotificationIconInfo === 'function')
                ? global.LZHCompanion.getNotificationIconInfo()
                : { iconUrl: 'images/companions/fox_pet_happy.png', characterName: tr('狐安', 'Hu-an', 'こあん') };
            const cname = notifInfo.characterName || tr('狐安', 'Hu-an', 'こあん');
            const hh = String(state.goals.reminderHour).padStart(2, '0');
            let todayItem = null;
            try {
                if (global.LZHKohakuNotifications && typeof global.LZHKohakuNotifications.getTodayPhrase === 'function') {
                    todayItem = await global.LZHKohakuNotifications.getTodayPhrase({ force: true });
                }
            } catch (_) {}
            const notifTitle = (todayItem && todayItem.title)
                || tr(`LZHCard 複習提醒已啟用 · ${cname}`, `LZHCard Study Reminders Enabled · ${cname}`, `LZHCard 復習リマインダー有効化 · ${cname}`);
            const notifBody = (todayItem && todayItem.body)
                || tr(
                    `每天 ${hh}:00 ${cname}會準時叫你回來背單字！`,
                    `${cname} will remind you to review every day at ${hh}:00!`,
                    `毎日 ${hh}:00 に${cname}が復習をお知らせします！`
                );
            new Notification(notifTitle, {
                body: notifBody,
                icon: notifInfo.iconUrl || 'images/companions/fox_pet_happy.png',
                badge: 'images/icon-192.png'
            });
            if (global.LZHKohakuNotifications && typeof global.LZHKohakuNotifications.applyNotificationPhrase === 'function') {
                global.LZHKohakuNotifications.applyNotificationPhrase({
                    id: (todayItem && todayItem.id) || `browser_notif_${Date.now()}`,
                    title: notifTitle,
                    body: notifBody,
                    isPriority: Boolean(todayItem && todayItem.isPriority)
                });
            }
            return true;
        }
        return false;
    }

    function computeDueCardsCount() {
        try {
            const list = global.wordList || global.words || [];
            if (!Array.isArray(list)) return 0;
            const now = Date.now();
            return list.filter((c) => !c.nextReview || Number(c.nextReview) <= now).length;
        } catch (e) {
            return 0;
        }
    }

    /* =========================================================================
       🎧 每日聽音拼字挑戰引擎
       ========================================================================= */
    function startListeningChallenge() {
        let pool = [];
        try {
            if (global.LZHDictionary && typeof global.LZHDictionary.getEntriesByTag === 'function') {
                pool = global.LZHDictionary.getEntriesByTag('gsat').filter((e) => e.word && /^[a-zA-Z]{4,12}$/.test(e.word));
            }
        } catch (e) {}
        if (pool.length < 5) {
            pool = [
                { word: 'achieve', meaning: '達成；實現', pos: 'v.' },
                { word: 'balance', meaning: '平衡', pos: 'n./v.' },
                { word: 'curious', meaning: '好奇的', pos: 'adj.' },
                { word: 'dynamic', meaning: '有活力的；動態的', pos: 'adj.' },
                { word: 'explore', meaning: '探索', pos: 'v.' },
                { word: 'journey', meaning: '旅程', pos: 'n.' },
                { word: 'resilient', meaning: '有韌性的', pos: 'adj.' },
                { word: 'strategy', meaning: '策略', pos: 'n.' }
            ];
        }
        // 隨機抽 5 題
        const shuffled = pool.slice().sort(() => Math.random() - 0.5).slice(0, 5);
        challengeState = {
            questions: shuffled,
            idx: 0,
            score: 0,
            hintShown: false,
            feedback: '',
            done: false
        };
        activeTab = 'challenge';
        renderModal();
        playCurrentChallengeWord();
    }

    function playCurrentChallengeWord() {
        if (!challengeState || challengeState.done) return;
        const q = challengeState.questions[challengeState.idx];
        if (!q) return;
        if (global.LZHAudioEngine && typeof global.LZHAudioEngine.speak === 'function') {
            global.LZHAudioEngine.speak(q.word, 'en-US');
        } else if (typeof global.speakText === 'function') {
            global.speakText(q.word, 'en-US');
        }
    }

    function submitChallengeAnswer(raw) {
        if (!challengeState || challengeState.done) return;
        const q = challengeState.questions[challengeState.idx];
        const ans = String(raw || '').trim().toLowerCase();
        const correct = ans === String(q.word).toLowerCase();
        if (correct) {
            challengeState.score += 1;
            challengeState.feedback = `✓ 正確！${q.word}（${q.meaning}）`;
        } else {
            challengeState.feedback = `✗ 正確拼法是 ${q.word}（${q.meaning}）`;
        }

        setTimeout(() => {
            if (!challengeState) return;
            challengeState.idx += 1;
            challengeState.hintShown = false;
            challengeState.feedback = '';
            if (challengeState.idx >= challengeState.questions.length) {
                challengeState.done = true;
                state.today.challengeWins += 1;
                const reward = 30 + challengeState.score * 15;
                addCoins(reward, `完成聽音拼字挑戰 (${challengeState.score}/5)`);
                if (global.LZHCompanion) global.LZHCompanion.addAffection(10, true);
                saveState();
            } else {
                playCurrentChallengeWord();
            }
            renderModal();
        }, 900);
        renderModal();
    }

    /* =========================================================================
       UI 渲染（全螢幕 Apple 風格 + 首頁精巧進度列）
       ========================================================================= */
    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.className = 'hidden fixed inset-0 z-[96] bg-slate-900/60 flex items-center justify-center p-4';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhGamiHost" class="w-full max-w-2xl mx-auto"></div>`;
        document.body.appendChild(el);
        if (global.LZHFullScreenSheet && typeof global.LZHFullScreenSheet.enhance === 'function') {
            global.LZHFullScreenSheet.enhance(el);
        }
        return el;
    }

    function renderModal() {
        const host = document.getElementById('lzhGamiHost');
        if (!host) return;
        evaluateDayRollover();
        const wallet = getWallet();
        const pct = Math.min(100, Math.round((state.today.reviews / Math.max(1, state.goals.targetReviews)) * 100));
        const doubleActive = Date.now() < state.doubleXpUntil;

        let tabHtml = '';
        if (activeTab === 'missions') {
            const missions = getMissionsList();
            const allDoneClaimed = missions.every((m) => Boolean(state.today.claimedMissions[m.id]));
            const bonusClaimed = Boolean(state.today.dailyBonusClaimed);
            tabHtml = `
                <div class="space-y-3">
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                        <div class="flex items-center justify-between text-xs">
                            <span class="font-bold text-slate-800 dark:text-white">${tr('今日學習目標進度', 'Today’s Goal Progress', '今日の目標進捗')}</span>
                            <span class="font-mono font-bold text-[#007AFF]">${state.today.reviews} / ${state.goals.targetReviews} (${pct}%)</span>
                        </div>
                        <div class="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div class="h-full bg-[#007AFF] rounded-full transition-all" style="width:${pct}%"></div>
                        </div>
                        <div class="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>${tr(`連續學習 ${state.streakDays} 天`, `${state.streakDays}-day streak`, `${state.streakDays}日連続`)} · ${tr('護盾', 'Shield', 'シールド')} ×${state.inventory.streak_shield || 0}</span>
                            ${doubleActive ? `<span class="text-amber-500 font-bold">${tr('雙倍經驗生效中', '2× XP Active', '経験値2倍中')}</span>` : `<span>${tr('完成 4 項委託共得 60 次亞石', '4 commissions = 60 Ciya Stones/day', '依頼4件完了で合計60シア石/日')}</span>`}
                        </div>
                    </div>

                    ${missions.map((m) => {
                        const done = m.progress >= m.target;
                        const claimed = Boolean(state.today.claimedMissions[m.id]);
                        return `
                            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
                                <div class="min-w-0 space-y-1">
                                    <div class="text-sm font-bold text-slate-900 dark:text-white">${m.title}</div>
                                    <div class="text-xs text-slate-500 dark:text-slate-400">${m.rewardLabel} · ${tr('進度', 'Progress', '進捗')} ${m.progress}/${m.target}</div>
                                </div>
                                <button type="button" data-claim-mission="${m.id}" ${(!done || claimed) ? 'disabled' : ''}
                                    class="px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${claimed ? 'bg-slate-100 dark:bg-slate-800 text-slate-400' : done ? 'apple-btn-primary' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}">
                                    ${claimed ? tr('已領取', 'Claimed', '受取済') : done ? tr('領取獎勵', 'Claim', '受け取る') : tr('進行中', 'In Progress', '進行中')}
                                </button>
                            </div>
                        `;
                    }).join('')}

                    <div class="p-4 rounded-2xl bg-gradient-to-r from-[#007AFF]/10 to-rose-500/10 border border-[#007AFF]/25 flex items-center justify-between gap-3">
                        <div class="min-w-0">
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('全委託額外結算獎勵（每日 60 次亞石滿額）', 'All-Commission Bonus (60 Ciya Stones/Day Total)', '全依頼コンプリート追加報酬（合計60シア石）')}</div>
                            <div class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">+20 ${tr('次亞石', 'Ciya Stones', 'シア石')} · ${tr('角色經驗書', 'EXP Tome', '経験値書')} ×1</div>
                        </div>
                        <button type="button" id="lzhClaimDailyBonusBtn" ${(!allDoneClaimed || bonusClaimed) ? 'disabled' : ''}
                            class="px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${bonusClaimed ? 'bg-slate-200 dark:bg-slate-800 text-slate-400' : allDoneClaimed ? 'apple-btn-primary' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'}">
                            ${bonusClaimed ? tr('今日已領滿', 'Claimed', '受取済') : allDoneClaimed ? tr('領取全額獎勵', 'Claim +20', '追加受取') : tr('先完成 4 項委託', 'Finish All 4', '全4件完了後')}
                        </button>
                    </div>
                </div>
            `;
        } else if (activeTab === 'challenge') {
            if (!challengeState) {
                tabHtml = `
                    <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 text-center space-y-4">
                        <div class="w-14 h-14 mx-auto rounded-2xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center text-2xl">
                            <i class="fa-solid fa-headphones"></i>
                        </div>
                        <div>
                            <h4 class="text-base font-bold text-slate-900 dark:text-white">${tr('每日聽音拼字挑戰', 'Daily Listening Spelling Challenge', 'デイリー・リスニング綴り挑戦')}</h4>
                            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${tr('聽發音並拼出正確單字，5 題即可獲得大量金幣與夥伴好感度', 'Listen and spell 5 words correctly to earn coins and partner bond', '発音を聴いて5語正しく綴るとコインと好感度をゲット')}</p>
                        </div>
                        <button type="button" id="lzhStartListenBtn" class="px-6 py-3 rounded-xl apple-btn-primary text-sm cursor-pointer">${tr('開始 5 題聽音挑戰', 'Start 5-Word Challenge', '5問チャレンジ開始')}</button>
                    </div>
                `;
            } else if (challengeState.done) {
                tabHtml = `
                    <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 text-center space-y-4">
                        <div class="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/12 text-emerald-600 flex items-center justify-center text-2xl">
                            <i class="fa-solid fa-check"></i>
                        </div>
                        <h4 class="text-lg font-bold text-slate-900 dark:text-white">${tr(`挑戰完成！答對 ${challengeState.score} / 5 題`, `Challenge Complete! ${challengeState.score} / 5 Correct`, `チャレンジ完了！${challengeState.score} / 5 問正解`)}</h4>
                        <p class="text-xs text-slate-500 dark:text-slate-400">${tr('獎勵金幣與好感度已發放，記得到「每日委託」領取次亞石！', 'Coins & bond awarded! Claim your Ciya Stones in Missions!', '報酬を付与しました！デイリー依頼でシア石も受け取ってね！')}</p>
                        <button type="button" id="lzhStartListenBtn" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">${tr('再玩一局', 'Play Again', 'もう一度遊ぶ')}</button>
                    </div>
                `;
            } else {
                const q = challengeState.questions[challengeState.idx];
                const maskedHint = q.word[0] + ' _ '.repeat(Math.max(1, q.word.length - 2)) + q.word[q.word.length - 1];
                tabHtml = `
                    <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                        <div class="flex items-center justify-between text-xs text-slate-500">
                            <span>${tr(`第 ${challengeState.idx + 1} / 5 題`, `Question ${challengeState.idx + 1} / 5`, `第 ${challengeState.idx + 1} / 5 問`)}</span>
                            <span>${tr(`目前答對：${challengeState.score}`, `Score: ${challengeState.score}`, `正解数：${challengeState.score}`)}</span>
                        </div>
                        <div class="text-center space-y-2 py-2">
                            <button type="button" id="lzhReplayChallengeBtn" class="w-16 h-16 mx-auto rounded-full bg-[#007AFF] text-white text-2xl shadow-md hover:scale-105 transition flex items-center justify-center cursor-pointer">
                                <i class="fa-solid fa-volume-high"></i>
                            </button>
                            <div class="text-xs text-slate-500 dark:text-slate-400">${tr('點喇叭重播發音 · 釋義提示：', 'Tap speaker to replay · Meaning: ', 'タップで再生・意味ヒント：')}<strong>${q.meaning}</strong></div>
                            ${challengeState.hintShown ? `<div class="text-sm font-mono font-bold text-[#007AFF]">${tr('提示', 'Hint', 'ヒント')}: ${maskedHint} (${q.word.length})</div>` : ''}
                        </div>
                        <form id="lzhListenForm" class="flex gap-2">
                            <input id="lzhListenInput" type="text" autocomplete="off" autofocus placeholder="${tr('輸入聽到的英文單字...', 'Type the English word you hear...', '聴こえた英単語を入力...')}" class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-semibold">
                            <button type="submit" class="px-4 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">${tr('送出', 'Submit', '送信')}</button>
                        </form>
                        <div class="flex items-center justify-between">
                            <button type="button" id="lzhUseHintBtn" class="text-xs font-semibold text-[#007AFF] hover:underline cursor-pointer">
                                ${tr(`使用字根提示卡（剩餘 ${state.inventory.hint_card || 0}）`, `Use Hint Card (${state.inventory.hint_card || 0} left)`, `ヒントカードを使う（残り ${state.inventory.hint_card || 0}）`)}
                            </button>
                            ${challengeState.feedback ? `<span class="text-xs font-bold ${challengeState.feedback.startsWith('✓') ? 'text-emerald-600' : 'text-rose-500'}">${challengeState.feedback}</span>` : ''}
                        </div>
                    </div>
                `;
            }
        } else if (activeTab === 'items') {
            const dewLimits = getMonthlyDewLimitStatus();
            const subTabNav = `
                <div class="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#2C2C2E]">
                    <button type="button" data-shop-subtab="bells" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${activeShopSubTab === 'bells' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF] shadow-sm' : 'text-slate-600 dark:text-slate-300'}">${tr('祈願百面鈴', 'Wish Bells', '百面鈴交換')}</button>
                    <button type="button" data-shop-subtab="fragments" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${activeShopSubTab === 'fragments' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF] shadow-sm' : 'text-slate-600 dark:text-slate-300'}">${tr('碎片與露', 'Shards / Dew', '欠片・露')}</button>
                    <button type="button" data-shop-subtab="appu" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${activeShopSubTab === 'appu' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF] shadow-sm' : 'text-slate-600 dark:text-slate-300'}">${tr('亞普石換算', 'Appu 1:1', 'アップ石変換')}</button>
                    <button type="button" data-shop-subtab="items" class="py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${activeShopSubTab === 'items' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF] shadow-sm' : 'text-slate-600 dark:text-slate-300'}">${tr('金幣道具', 'Item Shop', 'アイテム')}</button>
                </div>
            `;

            let subBody = '';
            if (activeShopSubTab === 'bells') {
                subBody = `
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-rose-200/80 dark:border-rose-800/60 space-y-3">
                            <div class="flex items-center gap-3">
                                <img src="${ORB_CRIMSON_IMG}" alt="crimson bell" class="w-12 h-12 rounded-xl object-contain bg-slate-900 p-1 shrink-0">
                                <div class="min-w-0">
                                    <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('緋焰百面鈴', 'Crimson Bell', '緋炎百面鈴')} <span class="text-xs font-mono text-rose-500">×${wallet.crimsonBells}</span></div>
                                    <div class="text-[11px] text-slate-500 dark:text-slate-400">${tr('限定 UP 池專用 · 160 次亞石 / 顆', 'Limited Wish Only · 160 Ciya / bell', '限定ガチャ専用・160シア石/個')}</div>
                                </div>
                            </div>
                            <div class="grid grid-cols-3 gap-1.5">
                                <button type="button" data-ex-ciya="limited:1" class="py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-rose-500 hover:text-white text-xs font-bold transition cursor-pointer">×1 (160)</button>
                                <button type="button" data-ex-ciya="limited:5" class="py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-rose-500 hover:text-white text-xs font-bold transition cursor-pointer">×5 (800)</button>
                                <button type="button" data-ex-ciya="limited:10" class="py-2 rounded-xl bg-rose-500 text-white text-xs font-bold transition hover:opacity-90 cursor-pointer">×10 (1600)</button>
                            </div>
                        </div>

                        <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-sky-200/80 dark:border-sky-800/60 space-y-3">
                            <div class="flex items-center gap-3">
                                <img src="${ORB_AZURE_IMG}" alt="azure bell" class="w-12 h-12 rounded-xl object-contain bg-slate-900 p-1 shrink-0">
                                <div class="min-w-0">
                                    <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('湛藍百面鈴', 'Azure Bell', '湛藍百面鈴')} <span class="text-xs font-mono text-sky-500">×${wallet.azureBells}</span></div>
                                    <div class="text-[11px] text-slate-500 dark:text-slate-400">${tr('常駐池專用 · 160 次亞石 / 顆', 'Standard Wish Only · 160 Ciya / bell', '恒常ガチャ専用・160シア石/個')}</div>
                                </div>
                            </div>
                            <div class="grid grid-cols-3 gap-1.5">
                                <button type="button" data-ex-ciya="standard:1" class="py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-xs font-bold transition cursor-pointer">×1 (160)</button>
                                <button type="button" data-ex-ciya="standard:5" class="py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-xs font-bold transition cursor-pointer">×5 (800)</button>
                                <button type="button" data-ex-ciya="standard:10" class="py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold transition hover:opacity-90 cursor-pointer">×10 (1600)</button>
                            </div>
                        </div>
                    </div>
                `;
            } else if (activeShopSubTab === 'fragments') {
                subBody = `
                    <div class="space-y-3">
                        <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                            <div class="flex items-center justify-between">
                                <div class="text-xs font-bold text-slate-900 dark:text-white">${tr('百面鈴的碎片兌換（無限換 · 5 碎片 = 1 顆）', 'Bell Shards Exchange (Unlimited · 5 Shards = 1 Bell)', '百面鈴の欠片交換（上限なし・5欠片 = 1個）')}</div>
                                <span class="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">${wallet.bellShards}</span>
                            </div>
                            <div class="grid grid-cols-2 gap-2">
                                <button type="button" data-ex-shard="limited:1" class="py-2 px-3 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-300/60 text-xs font-bold cursor-pointer">${tr('5 碎片換緋焰百面鈴 ×1', '5 Shards -> Crimson ×1', '5欠片 → 緋炎鈴 ×1')}</button>
                                <button type="button" data-ex-shard="standard:1" class="py-2 px-3 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-300 border border-sky-300/60 text-xs font-bold cursor-pointer">${tr('5 碎片換湛藍百面鈴 ×1', '5 Shards -> Azure ×1', '5欠片 → 湛藍鈴 ×1')}</button>
                            </div>
                        </div>

                        <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                            <div class="flex items-center justify-between">
                                <div class="text-xs font-bold text-slate-900 dark:text-white">${tr('面影露商店（每月每池限換 5 顆百面鈴）', 'Omokage Dew Shop (5 Bells/pool monthly cap)', '面影の露ストア（各ガチャ月5個まで）')}</div>
                                <span class="text-xs font-mono font-bold text-purple-600 dark:text-purple-300">${wallet.omokageDew}</span>
                            </div>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button type="button" data-ex-dew-bell="limited:1" ${dewLimits.limitedUsed >= dewLimits.cap ? 'disabled' : ''} class="py-2 px-3 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer disabled:opacity-50">${tr(`75 露換緋焰鈴 (${dewLimits.limitedUsed}/5)`, `75 Dew -> Crimson (${dewLimits.limitedUsed}/5)`, `75露 → 緋炎鈴 (${dewLimits.limitedUsed}/5)`)}</button>
                                <button type="button" data-ex-dew-bell="standard:1" ${dewLimits.standardUsed >= dewLimits.cap ? 'disabled' : ''} class="py-2 px-3 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer disabled:opacity-50">${tr(`75 露換湛藍鈴 (${dewLimits.standardUsed}/5)`, `75 Dew -> Azure (${dewLimits.standardUsed}/5)`, `75露 → 湛藍鈴 (${dewLimits.standardUsed}/5)`)}</button>
                                <button type="button" data-ex-dew-coins="1" class="py-2 px-3 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer">${tr('10 露換 10,000 金幣', '10 Dew -> 10,000 Coins', '10露 → 10,000 コイン')}</button>
                                <button type="button" data-ex-dew-mat="char_exp_book:1" class="py-2 px-3 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer">${tr('15 露換角色經驗書 ×5', '15 Dew -> EXP Tome ×5', '15露 → キャラ経験値書 ×5')}</button>
                                <button type="button" data-ex-dew-mat="weapon_ore:1" class="py-2 px-3 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300 text-xs font-bold sm:col-span-2 cursor-pointer">${tr('15 露換武器精鍛石 ×5', '15 Dew -> Forging Ore ×5', '15露 → 武器鍛造鉱石 ×5')}</button>
                            </div>
                        </div>
                    </div>
                `;
            } else if (activeShopSubTab === 'appu') {
                subBody = `
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                        <div class="flex items-center justify-between gap-2">
                            <div>
                                <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('亞普石 1:1 兌換次亞石', 'Appu -> Ciya Stone (1:1)', 'アップ石 → シア石 (1:1)')}</div>
                                <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${tr('亞普石僅能透過真實儲值取得，可買限定服裝或 1:1 轉換為次亞石', 'Appu Stones come exclusively from top-up; use for outfits or convert 1:1 to Ciya Stones.', 'アップ石はチャージ限定通貨です。限定衣装購入やシア石への1:1変換に使えます。')}</div>
                            </div>
                            <button type="button" onclick="if(typeof openMembershipModal==='function') openMembershipModal();" class="px-3 py-1.5 rounded-xl apple-btn-primary text-xs shrink-0 cursor-pointer">${tr('儲值亞普石', 'Top Up', 'チャージ')}</button>
                        </div>
                        <div class="flex items-center gap-2 flex-wrap">
                            <button type="button" data-conv-appu="160" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-xs font-bold transition cursor-pointer">${tr('轉換 160 亞普石（1 抽份量）', 'Convert 160 (1 Wish)', '160個変換 (1回分)')}</button>
                            <button type="button" data-conv-appu="1600" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-xs font-bold transition cursor-pointer">${tr('轉換 1,600 亞普石（10 抽）', 'Convert 1,600 (10 Wishes)', '1,600個変換 (10回分)')}</button>
                            <button type="button" data-conv-appu="${wallet.appuStones}" ${wallet.appuStones <= 0 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold transition cursor-pointer disabled:opacity-40">${tr(`全部轉換 (${wallet.appuStones})`, `Convert All (${wallet.appuStones})`, `すべて変換 (${wallet.appuStones})`)}</button>
                        </div>
                    </div>
                `;
            } else {
                subBody = `
                    <div class="space-y-2.5">
                        ${ITEM_DEFS.map((rawIt) => {
                            const it = locItem(rawIt);
                            const qty = Number(state.inventory[it.id]) || 0;
                            return `
                                <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
                                    <div class="flex items-start gap-3 min-w-0">
                                        <div class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] flex items-center justify-center text-sm ${it.color} shrink-0">
                                            <i class="fa-solid ${it.icon}"></i>
                                        </div>
                                        <div class="min-w-0">
                                            <div class="text-sm font-bold text-slate-900 dark:text-white">${it.name} <span class="text-xs font-mono text-[#007AFF]">×${qty}</span></div>
                                            <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${it.desc}</div>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1.5 shrink-0">
                                        <button type="button" data-use-item="${it.id}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer">${tr('使用', 'Use', '使う')}</button>
                                        <button type="button" data-buy-item="${it.id}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold apple-btn-primary cursor-pointer">${it.price} ${tr('金幣', 'Coins', 'コイン')}</button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `;
            }

            tabHtml = `<div class="space-y-3">${subTabNav}${subBody}</div>`;
        } else {
            tabHtml = `
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                    <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('自訂每日學習目標與複習提醒', 'Daily Study Goals & Reminders', '毎日の学習目標とリマインダー')}</div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label class="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <span>${tr('每日複習字數', 'Daily Reviews', '1日の復習数')}</span>
                            <input id="lzhGoalReviews" type="number" min="5" max="300" value="${state.goals.targetReviews}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-bold">
                        </label>
                        <label class="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <span>${tr('每日新字目標', 'Daily New Words', '1日の新規単語')}</span>
                            <input id="lzhGoalNew" type="number" min="0" max="150" value="${state.goals.targetNewWords}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-bold">
                        </label>
                        <label class="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <span>${tr('每日提醒時間（小時）', 'Reminder Hour (24h)', 'リマインド時刻（時）')}</span>
                            <input id="lzhGoalHour" type="number" min="6" max="23" value="${state.goals.reminderHour}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-bold">
                        </label>
                    </div>
                    <label class="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] text-xs font-semibold cursor-pointer">
                        <span>${tr('開啟每日複習推播提醒（由目前選中夥伴準時提醒）', 'Enable daily review notifications (from active partner)', '毎日の復習リマインダー（選択中パートナー）を有効にする')}</span>
                        <input id="lzhGoalRemToggle" type="checkbox" ${state.goals.reminderEnabled ? 'checked' : ''} class="accent-[#007AFF] w-4 h-4">
                    </label>
                    <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
                        <strong>${tr('未達標懲罰規則：', 'Missed Goal Rule: ', '未達成ペナルティ：')}</strong>${tr('隔日結算若未完成「每日複習字數」，夥伴會進入生氣狀態並扣除 15 點好感度，同時中斷連續天數（若有「連勝護盾」或「複習延期券」會優先抵銷）。', 'Missing your daily review target makes your partner pout (-15 bond) and resets your streak (Streak Shield or Rest Day Pass applies automatically).', '目標未達成の場合、パートナーが拗ねて好感度が15下がり連続記録が途切れます（シールド／お休み券が自動適用されます）。')}
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                        <button type="button" id="lzhSaveGoalBtn" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">${tr('儲存目標設定', 'Save Goals', '目標を保存')}</button>
                        <button type="button" id="lzhTestNotifBtn" class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-semibold cursor-pointer">${tr('啟用並測試推播通知', 'Enable & Test Notifications', '通知を有効にしてテスト')}</button>
                    </div>
                </div>
            `;
        }

        host.innerHTML = `
            <div class="space-y-4">
                <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-bold">${tr('金幣', 'Coins', 'コイン')}: ${wallet.coins.toLocaleString()}</span>
                            <span class="px-2.5 py-1 rounded-xl bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">${tr('亞普石', 'Appu', 'アップ石')}: ${wallet.appuStones.toLocaleString()}</span>
                            <span class="px-2.5 py-1 rounded-xl bg-[#007AFF]/10 text-[#007AFF] dark:text-[#64D2FF] text-[11px] font-bold">${tr('次亞石', 'Ciya', 'シア石')}: ${wallet.ciyaStones.toLocaleString()}</span>
                        </div>
                        <button type="button" onclick="if(typeof openMembershipModal==='function') openMembershipModal();" class="text-xs font-bold text-[#007AFF] hover:underline cursor-pointer">${tr('儲值亞普石', 'Top Up Appu', 'アップ石購入')}</button>
                    </div>
                    <div class="flex items-center gap-2 flex-wrap text-[11px] text-slate-600 dark:text-slate-300">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300 font-bold"><img src="${ORB_CRIMSON_IMG}" class="w-3.5 h-3.5 object-contain">${tr('緋焰鈴', 'Crimson', '緋炎鈴')}: ${wallet.crimsonBells}</span>
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-300 font-bold"><img src="${ORB_AZURE_IMG}" class="w-3.5 h-3.5 object-contain">${tr('湛藍鈴', 'Azure', '湛藍鈴')}: ${wallet.azureBells}</span>
                        <span class="px-2 py-0.5 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-300 font-bold">${tr('面影露', 'Dew', '面影露')}: ${wallet.omokageDew}</span>
                        <span class="px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-300 font-bold">${tr('碎片', 'Shards', '欠片')}: ${wallet.bellShards}</span>
                    </div>
                </div>

                <div class="apple-segmented w-full grid grid-cols-4">
                    <button type="button" data-gami-tab="missions" class="${activeTab === 'missions' ? 'active' : ''} cursor-pointer">${tr('每日委託', 'Commissions', 'デイリー依頼')}</button>
                    <button type="button" data-gami-tab="challenge" class="${activeTab === 'challenge' ? 'active' : ''} cursor-pointer">${tr('聽音挑戰', 'Listening', 'リスニング')}</button>
                    <button type="button" data-gami-tab="items" class="${activeTab === 'items' ? 'active' : ''} cursor-pointer">${tr('商店道具', 'Shop & Bag', 'ショップ')}</button>
                    <button type="button" data-gami-tab="goals" class="${activeTab === 'goals' ? 'active' : ''} cursor-pointer">${tr('目標提醒', 'Goals', '目標設定')}</button>
                </div>

                ${tabHtml}
            </div>
        `;

        host.querySelectorAll('[data-gami-tab]').forEach((b) => {
            b.addEventListener('click', () => {
                activeTab = b.getAttribute('data-gami-tab');
                renderModal();
            });
        });
        host.querySelectorAll('[data-shop-subtab]').forEach((b) => {
            b.addEventListener('click', () => {
                activeShopSubTab = b.getAttribute('data-shop-subtab');
                renderModal();
            });
        });
        host.querySelectorAll('[data-ex-ciya]').forEach((b) => {
            b.addEventListener('click', () => {
                const [pool, cnt] = b.getAttribute('data-ex-ciya').split(':');
                const r = exchangeCiyaForBells(pool, Number(cnt));
                if (!r.ok && typeof global.showToast === 'function') global.showToast(tr(`次亞石不足（需要 ${r.need}）`, `Need ${r.need} Ciya Stones`, `シア石が不足しています（必要：${r.need}）`), 'warning');
                renderModal();
            });
        });
        host.querySelectorAll('[data-ex-shard]').forEach((b) => {
            b.addEventListener('click', () => {
                const [pool, cnt] = b.getAttribute('data-ex-shard').split(':');
                const r = exchangeShardsForBells(pool, Number(cnt));
                if (!r.ok && typeof global.showToast === 'function') global.showToast(tr('百面鈴的碎片不足（需 5 個）', 'Need 5 Bell Shards', '百面鈴の欠片が不足しています（5個必要）'), 'warning');
                renderModal();
            });
        });
        host.querySelectorAll('[data-ex-dew-bell]').forEach((b) => {
            b.addEventListener('click', () => {
                const [pool, cnt] = b.getAttribute('data-ex-dew-bell').split(':');
                const r = exchangeDewForBells(pool, Number(cnt));
                if (!r.ok && typeof global.showToast === 'function') {
                    global.showToast(r.reason === 'monthly_limit' ? tr('本月該池面影露兌換已達 5 顆上限', 'Monthly cap of 5 reached', '今月の交換上限(5個)に達しました') : tr('面影露不足（需 75 露）', 'Need 75 Omokage Dew', '面影の露が不足しています（75必要）'), 'warning');
                }
                renderModal();
            });
        });
        host.querySelectorAll('[data-ex-dew-coins]').forEach((b) => {
            b.addEventListener('click', () => {
                const r = exchangeDewForCoins(Number(b.getAttribute('data-ex-dew-coins')) || 1);
                if (!r.ok && typeof global.showToast === 'function') global.showToast(tr('面影露不足（需 10 露）', 'Need 10 Omokage Dew', '面影の露が不足しています（10必要）'), 'warning');
                renderModal();
            });
        });
        host.querySelectorAll('[data-ex-dew-mat]').forEach((b) => {
            b.addEventListener('click', () => {
                const [matId, bundles] = b.getAttribute('data-ex-dew-mat').split(':');
                const r = exchangeDewForMaterials(matId, Number(bundles) || 1);
                if (!r.ok && typeof global.showToast === 'function') global.showToast(tr('面影露不足（需 15 露）', 'Need 15 Omokage Dew', '面影の露が不足しています（15必要）'), 'warning');
                else if (typeof global.showToast === 'function') global.showToast(tr(`已兌換強化素材 ×${r.gained}`, `Exchanged materials ×${r.gained}`, `強化素材 ×${r.gained} と交換しました`), 'success');
                renderModal();
            });
        });
        host.querySelectorAll('[data-conv-appu]').forEach((b) => {
            b.addEventListener('click', () => {
                const amt = Number(b.getAttribute('data-conv-appu')) || 0;
                const r = convertAppuToCiya(amt);
                if (!r.ok && typeof global.showToast === 'function') global.showToast(tr('亞普石不足，請先儲值', 'Insufficient Appu Stones', 'アップ石が不足しています'), 'warning');
                renderModal();
            });
        });
        host.querySelectorAll('[data-claim-mission]').forEach((b) => {
            b.addEventListener('click', () => claimMission(b.getAttribute('data-claim-mission')));
        });
        const bonusBtn = document.getElementById('lzhClaimDailyBonusBtn');
        if (bonusBtn) bonusBtn.onclick = claimDailyBonus;
        host.querySelectorAll('[data-use-item]').forEach((b) => {
            b.addEventListener('click', () => useItem(b.getAttribute('data-use-item')));
        });
        host.querySelectorAll('[data-buy-item]').forEach((b) => {
            b.addEventListener('click', () => buyItem(b.getAttribute('data-buy-item')));
        });

        const startListenBtn = document.getElementById('lzhStartListenBtn');
        if (startListenBtn) startListenBtn.onclick = startListeningChallenge;
        const replayBtn = document.getElementById('lzhReplayChallengeBtn');
        if (replayBtn) replayBtn.onclick = playCurrentChallengeWord;
        const listenForm = document.getElementById('lzhListenForm');
        if (listenForm) {
            listenForm.onsubmit = (e) => {
                e.preventDefault();
                const inp = document.getElementById('lzhListenInput');
                submitChallengeAnswer(inp ? inp.value : '');
            };
        }
        const hintBtn = document.getElementById('lzhUseHintBtn');
        if (hintBtn) {
            hintBtn.onclick = () => {
                if (!challengeState || challengeState.hintShown) return;
                if ((state.inventory.hint_card || 0) <= 0) {
                    if (typeof global.showToast === 'function') global.showToast('字根提示卡已用完，請至道具背包補充', 'warning');
                    return;
                }
                state.inventory.hint_card -= 1;
                challengeState.hintShown = true;
                saveState();
                renderModal();
            };
        }
        const saveGoalBtn = document.getElementById('lzhSaveGoalBtn');
        if (saveGoalBtn) {
            saveGoalBtn.onclick = () => {
                state.goals.targetReviews = Math.max(5, Math.min(300, Number(document.getElementById('lzhGoalReviews')?.value) || 20));
                state.goals.targetNewWords = Math.max(0, Math.min(150, Number(document.getElementById('lzhGoalNew')?.value) || 10));
                state.goals.reminderHour = Math.max(6, Math.min(23, Number(document.getElementById('lzhGoalHour')?.value) || 20));
                state.goals.reminderEnabled = Boolean(document.getElementById('lzhGoalRemToggle')?.checked);
                saveState();
                scheduleReviewNotifications();
                if (typeof global.showToast === 'function') global.showToast('已儲存每日目標與提醒設定', 'success');
                renderModal();
            };
        }
        const testNotifBtn = document.getElementById('lzhTestNotifBtn');
        if (testNotifBtn) {
            testNotifBtn.onclick = async () => {
                await requestBrowserNotificationPermission();
                await scheduleReviewNotifications();
            };
        }
    }

    /**
     * 在首頁專業介面下方嵌入簡潔、克制的 Apple 風「今日進度 + 夥伴 + 新模式入口」列（絕不喧賓奪主）
     */
    function updateHomePortalSnippet() {
        const anchor = document.getElementById('homeGamePortalContainer');
        if (!anchor) return;
        let v15Strip = document.getElementById('lzhV15HomeStrip');
        if (!v15Strip) {
            v15Strip = document.createElement('div');
            v15Strip.id = 'lzhV15HomeStrip';
            v15Strip.className = 'max-w-2xl mx-auto pt-2 space-y-2.5';
            anchor.parentNode.insertBefore(v15Strip, anchor);
        }
        // v15.9：優先由主打悸火深度互動舞台接管首頁呈現（零 Emoji、可收合、含餵生魚片／陪玩／吃掉 App）
        if (global.LZHKohakuStage && typeof global.LZHKohakuStage.renderHomeStageInto === 'function') {
            global.LZHKohakuStage.renderHomeStageInto(v15Strip);
            return;
        }

        const pct = Math.min(100, Math.round((state.today.reviews / Math.max(1, state.goals.targetReviews)) * 100));
        const dueCount = computeDueCardsCount();
        const isAngry = Boolean(global.LZHCompanion && global.LZHCompanion.isAngry && global.LZHCompanion.isAngry());
        const avatarUrl = (global.LZHCompanion && global.LZHCompanion.getActiveAvatarUrl)
            ? global.LZHCompanion.getActiveAvatarUrl()
            : 'images/companions/fox_pet_happy.png';
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : tr('狐安', 'Hu-an', 'こあん');
        const bubbleLine = (global.LZHCompanion && global.LZHCompanion.getHomeGreeting)
            ? global.LZHCompanion.getHomeGreeting(state.today.reviews, state.goals.targetReviews, dueCount)
            : tr(
                `今天目標 ${state.today.reviews}/${state.goals.targetReviews} 張，一起加油！`,
                `Today’s goal: ${state.today.reviews}/${state.goals.targetReviews} cards — let’s go!`,
                `今日の目標 ${state.today.reviews}/${state.goals.targetReviews} 枚、一緒に頑張ろう！`
            );

        const showWorld3dBtn = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
        v15Strip.innerHTML = `
            <div class="apple-card p-4 bg-white dark:bg-[#1C1C1E] rounded-2xl border ${isAngry ? 'border-rose-400/80 dark:border-rose-600' : 'border-slate-200/80 dark:border-slate-700/80'} space-y-3">
                <div class="flex items-center gap-3.5">
                    <button type="button" onclick="if(window.LZHCompanion) LZHCompanion.open();" class="relative shrink-0 cursor-pointer group" title="${tr('切換夥伴與嚮導中心', 'Switch Partner & Companion', 'パートナー切替')}">
                        <img src="${avatarUrl}" onerror="this.src='images/logo-fox.svg'" alt="${charName}" class="w-14 h-14 rounded-2xl object-cover bg-slate-100 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700 group-hover:scale-105 transition-transform">
                        <span class="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${isAngry ? 'bg-rose-500 text-white' : 'bg-[#007AFF] text-white'}">${isAngry ? tr('生氣中', 'Pouting', 'ぷんぷん') : charName}</span>
                    </button>
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-bold text-slate-900 dark:text-white truncate">${bubbleLine}</span>
                            <button type="button" onclick="LZHGamification.open('missions')" class="text-[11px] font-semibold text-[#007AFF] shrink-0 hover:underline cursor-pointer">${tr('目標', 'Goal', '目標')} ${state.today.reviews}/${state.goals.targetReviews}</button>
                        </div>
                        <div class="h-1.5 rounded-full bg-slate-100 dark:bg-[#2C2C2E] overflow-hidden">
                            <div class="h-full ${isAngry ? 'bg-rose-500' : 'bg-[#007AFF]'} rounded-full transition-all" style="width:${pct}%"></div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <button type="button" onclick="LZHGamification.open('missions')" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">${tr('每日委託', 'Commissions', 'デイリー依頼')}</button>
                            <button type="button" onclick="LZHGamification.open('challenge')" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">${tr('聽音挑戰', 'Listening', 'リスニング')}</button>
                            <button type="button" onclick="if(window.LZHDialogueMode) LZHDialogueMode.open();" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">${tr('情境對話', 'Dialogue', '会話練習')}</button>
                            ${showWorld3dBtn ? `<button type="button" onclick="if(window.LZHWorld3D) LZHWorld3D.open();" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">${tr('冒險模式', '3D World', '3D冒険')}</button>` : ''}
                            <button type="button" onclick="if(window.LZHCompanion) LZHCompanion.open();" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">${tr('切換夥伴', 'Switch Partner', 'パートナー切替')}</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function open(tab = 'missions', subTab = '') {
        activeTab = tab || 'missions';
        if (subTab) activeShopSubTab = subTab;
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        renderModal();
    }

    function close() {
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    function init() {
        evaluateDayRollover();
        scheduleReviewNotifications();
        setTimeout(updateHomePortalSnippet, 400);

        // 監聽原生通知點擊與前景接收：彈出通知時持久顯示該句話，不再跳回剩餘單字
        try {
            const ln = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
            if (ln && typeof ln.addListener === 'function') {
                const pinFromNative = (payload) => {
                    const n = payload && (payload.notification || payload);
                    if (!n || (!n.title && !n.body)) return;
                    if (global.LZHKohakuNotifications && typeof global.LZHKohakuNotifications.applyNotificationPhrase === 'function') {
                        global.LZHKohakuNotifications.applyNotificationPhrase({
                            id: String(n.id || Date.now()),
                            title: String(n.title || ''),
                            body: String(n.body || ''),
                            isPriority: false
                        });
                    }
                };
                ln.addListener('localNotificationReceived', pinFromNative);
                ln.addListener('localNotificationActionPerformed', pinFromNative);
            }
        } catch (_) {}

        // 勾掛刷卡評分函式，每次複習自動計數
        ['handleKnow', 'handleEasy', 'handleHard', 'handleDontKnow'].forEach((fnName) => {
            const orig = global[fnName];
            if (typeof orig === 'function' && !orig._lzhGamiWrapped) {
                const wrapped = function () {
                    const res = orig.apply(this, arguments);
                    try { onCardReviewed(fnName !== 'handleDontKnow'); } catch (e) {}
                    return res;
                };
                wrapped._lzhGamiWrapped = true;
                global[fnName] = wrapped;
            }
        });
    }

    global.addEventListener('lzh:language-changed', () => {
        updateHomePortalSnippet();
        const el = document.getElementById(MODAL_ID);
        if (el && !el.classList.contains('hidden')) {
            renderModal();
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(init, 500));
    } else {
        setTimeout(init, 500);
    }

    global.LZHGamification = {
        open,
        close,
        getState: () => state,
        getWallet,
        addCoins,
        addCurrency,
        setCurrency,
        spendCurrency,
        convertAppuToCiya,
        exchangeCiyaForBells,
        exchangeDewForBells,
        exchangeDewForCoins,
        exchangeDewForMaterials,
        exchangeShardsForBells,
        getMonthlyDewLimitStatus,
        getItemCount: (id) => Number(state.inventory[id]) || 0,
        consumeItem,
        onCardReviewed,
        onNewWordAdded,
        onDialogueCompleted,
        useItem,
        buyItem,
        claimDailyBonus,
        startListeningChallenge,
        updateHomePortalSnippet,
        scheduleReviewNotifications
    };
})(typeof window !== 'undefined' ? window : globalThis);

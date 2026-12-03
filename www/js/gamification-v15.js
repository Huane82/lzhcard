/**
 * LZHCard v15 — 每日目標、未達標懲罰、複習通知、每日任務/聽音拼字挑戰與道具系統 (js/gamification-v15.js)
 * 需求 #13, #18, #19a + 雙貨幣（金幣 + 儲值限定星光晶石）
 */
(function (global) {
    'use strict';

    const STORAGE_KEY = 'lzh_gamification_v15_state';
    const MODAL_ID = 'dailyMissionsModal';

    const ITEM_DEFS = [
        { id: 'streak_shield', icon: 'fa-shield-halved', color: 'text-[#007AFF]', name: '連勝護盾', desc: '未達標漏簽時自動抵銷斷簽懲罰', price: 150, currency: 'coins' },
        { id: 'double_xp', icon: 'fa-bolt', color: 'text-amber-500', name: '雙倍經驗卡', desc: '接下來 30 分鐘刷卡與冒險戰鬥獲得 2 倍經驗', price: 120, currency: 'coins' },
        { id: 'hint_card', icon: 'fa-lightbulb', color: 'text-emerald-500', name: '字根提示卡', desc: '聽音拼字與打怪答題時顯示字根與字母提示', price: 60, currency: 'coins' },
        { id: 'time_freeze', icon: 'fa-hourglass-half', color: 'text-sky-500', name: '時間凍結沙漏', desc: '限時挑戰與 Boss 戰凍結倒數 15 秒', price: 100, currency: 'coins' },
        { id: 'review_postpone', icon: 'fa-calendar-plus', color: 'text-purple-500', name: '複習延期券', desc: '今天太忙時使用：今天免罰、不中斷連勝且伴侶不生氣', price: 180, currency: 'coins' }
    ];

    function todayKey(offsetDays = 0) {
        const d = new Date(Date.now() + offsetDays * 86400000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
                crystals: 0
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
                goalRewarded: false
            },
            inventory: {
                streak_shield: 1,
                double_xp: 1,
                hint_card: 3,
                time_freeze: 2,
                review_postpone: 1
            }
        };
    }

    let state = loadState();
    let activeTab = 'missions'; // 'missions' | 'challenge' | 'items' | 'goals'
    let challengeState = null;

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return defaultState();
            const parsed = JSON.parse(raw);
            const def = defaultState();
            return {
                ...def,
                ...parsed,
                goals: { ...def.goals, ...(parsed.goals || {}) },
                wallet: { ...def.wallet, ...(parsed.wallet || {}) },
                today: { ...def.today, ...(parsed.today || {}) },
                inventory: { ...def.inventory, ...(parsed.inventory || {}) }
            };
        } catch (e) {
            return defaultState();
        }
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {}
        // 與現有 userData.coins 雙向同步
        if (global.userData && typeof global.userData.coins === 'number') {
            state.wallet.coins = Math.max(state.wallet.coins, global.userData.coins);
        }
        // 背景同步至自架伺服器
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
                    streakDays: state.streakDays
                }
            }));
        } catch (e) {}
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
            global.showToast(`🪙 +${d} 金幣（${reason}）`, 'success');
        }
    }

    function getWallet() {
        const coins = (global.userData && typeof global.userData.coins === 'number')
            ? Math.max(global.userData.coins, state.wallet.coins)
            : state.wallet.coins;
        return {
            coins: Number(coins) || 0,
            crystals: Number(state.wallet.crystals) || 0
        };
    }

    function spendCurrency(currency, amount) {
        const cost = Number(amount) || 0;
        if (cost <= 0) return true;
        if (currency === 'crystals') {
            if (state.wallet.crystals < cost) return false;
            state.wallet.crystals -= cost;
            saveState();
            return true;
        }
        const curCoins = getWallet().coins;
        if (curCoins < cost) return false;
        state.wallet.coins = curCoins - cost;
        if (global.userData) global.userData.coins = state.wallet.coins;
        saveState();
        return true;
    }

    /**
     * 跨日結算與未達標懲罰（已確認規則：1 伴侶生氣＋扣好感度 + 3 中斷連勝，可用護盾抵銷）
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
                // 未達成每日目標 → 觸發懲罰 1（伴侶生氣＋扣好感度）與 懲罰 3（連勝護盾抵銷或中斷連勝）
                if ((Number(state.inventory.streak_shield) || 0) > 0) {
                    state.inventory.streak_shield -= 1;
                    if (typeof global.showToast === 'function') {
                        global.showToast('🛡️ 昨日未達標！已自動消耗 1 面「連勝護盾」保住連勝，但伴侶還是有點生氣喔！', 'warning');
                    }
                } else {
                    state.streakDays = 0;
                    if (typeof global.showToast === 'function') {
                        global.showToast('💢 昨日未達成每日目標：連勝紀錄已中斷，伴侶氣鼓鼓地等你補進度！', 'error');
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
                title: `完成今日複習目標（${g.targetReviews} 張）`,
                progress: Math.min(t.reviews, g.targetReviews),
                target: g.targetReviews,
                rewardLabel: '🪙 60 金幣 · ❤️ +20 好感',
                rewardCoins: 60,
                rewardAffection: 20,
                rewardItem: null
            },
            {
                id: 'm_combo',
                title: '單局連續答對 5 題不中斷',
                progress: Math.min(t.bestCombo, 5),
                target: 5,
                rewardLabel: '🪙 40 金幣 · 💡 提示卡 ×1',
                rewardCoins: 40,
                rewardAffection: 10,
                rewardItem: 'hint_card'
            },
            {
                id: 'm_challenge',
                title: '完成 1 次聽音拼字挑戰或情境對話',
                progress: Math.min((t.challengeWins || 0) + (t.dialoguesDone || 0), 1),
                target: 1,
                rewardLabel: '🪙 80 金幣 · ❤️ +15 好感',
                rewardCoins: 80,
                rewardAffection: 15,
                rewardItem: null
            }
        ];
    }

    function claimMission(missionId) {
        const m = getMissionsList().find((x) => x.id === missionId);
        if (!m || m.progress < m.target || state.today.claimedMissions[missionId]) return false;
        state.today.claimedMissions[missionId] = true;
        addCoins(m.rewardCoins, m.title);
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

        // 刷卡達標一半即可安撫生氣中的伴侶
        if (state.today.reviews >= Math.ceil(state.goals.targetReviews / 2)) {
            if (global.LZHCompanion && typeof global.LZHCompanion.calmDownIfAngry === 'function') {
                global.LZHCompanion.calmDownIfAngry();
            }
        }

        // 達成今日目標時發放達標獎勵並觸發伴侶歡呼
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
            if (typeof global.showToast === 'function') global.showToast('📅 已使用複習延期券！今日免懲罰且伴侶不會生氣', 'success');
            renderModal();
            return true;
        }
        if (itemId === 'streak_shield') {
            if (typeof global.showToast === 'function') global.showToast('🛡️ 連勝護盾為被動道具，漏簽時會自動生效保護連勝！', 'info');
            return false;
        }
        if (itemId === 'hint_card' || itemId === 'time_freeze') {
            const hasW3d = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
            if (typeof global.showToast === 'function') global.showToast(hasW3d ? '此道具請在「聽音拼字挑戰」或「3D 大世界戰鬥」中直接使用！' : '此道具請在「聽音拼字挑戰」中直接使用！', 'info');
            return false;
        }
        return false;
    }

    function buyItem(itemId) {
        const def = ITEM_DEFS.find((x) => x.id === itemId);
        if (!def) return false;
        if (!spendCurrency(def.currency, def.price)) {
            if (typeof global.showToast === 'function') global.showToast(`金幣不足（需要 ${def.price} 金幣）`, 'warning');
            return false;
        }
        state.inventory[itemId] = (Number(state.inventory[itemId]) || 0) + 1;
        saveState();
        if (typeof global.showToast === 'function') global.showToast(`已購買「${def.name}」×1`, 'success');
        renderModal();
        return true;
    }

    /**
     * 複習通知排程（#13）：Capacitor LocalNotifications + Web Notification + Electron 桌寵提醒
     */
    async function scheduleReviewNotifications() {
        if (!state.goals.reminderEnabled) return;
        const dueCount = computeDueCardsCount();
        const remaining = Math.max(0, state.goals.targetReviews - state.today.reviews);
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : '小狐';

        const title = `${charName}提醒你回來背單字啦！`;
        const body = remaining > 0
            ? `今天還差 ${remaining} 張就達標${dueCount > 0 ? `（目前有 ${dueCount} 張到期單字）` : ''}，花 3 分鐘搞定它吧！`
            : `目前有 ${dueCount} 張到期單字等你複習，保持火熱手感！`;

        // 1. Capacitor 原生本地通知 (iOS / Android)
        try {
            const localNotif = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
            if (localNotif && typeof localNotif.schedule === 'function') {
                const perm = await localNotif.requestPermissions();
                if (perm && perm.display === 'granted') {
                    const targetTime = new Date();
                    targetTime.setHours(state.goals.reminderHour || 20, 0, 0, 0);
                    if (targetTime.getTime() <= Date.now()) {
                        targetTime.setDate(targetTime.getDate() + 1);
                    }
                    const rescueTime = new Date(targetTime.getTime());
                    rescueTime.setHours(22, 15, 0, 0);
                    await localNotif.schedule({
                        notifications: [
                            { id: 15001, title, body, schedule: { at: targetTime, repeats: true, every: 'day' } },
                            { id: 15002, title: `${charName}：連勝快斷掉囉！`, body: '睡前刷 5 張單字就能保住連勝與好感度！', schedule: { at: rescueTime, repeats: true, every: 'day' } }
                        ]
                    });
                }
            }
        } catch (e) {}

        // 2. Web Notification API（桌面瀏覽器 / PWA）
        try {
            if ('Notification' in global && Notification.permission === 'default') {
                // 僅在玩家主動開啟提醒時請求權限，避免一進站彈權限窗
            }
        } catch (e) {}
    }

    async function requestBrowserNotificationPermission() {
        if (!('Notification' in global)) {
            if (typeof global.showToast === 'function') global.showToast('此瀏覽器不支援系統推播通知，已啟用 App 內提醒', 'info');
            return false;
        }
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
            new Notification('LZHCard 複習提醒已啟用 🦊', {
                body: `每天 ${String(state.goals.reminderHour).padStart(2, '0')}:00 小狐會準時叫你回來背單字！`,
                icon: 'images/icon-192.png'
            });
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
        el.className = 'hidden fixed inset-0 z-[82] bg-slate-900/60 flex items-center justify-center p-4';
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
            tabHtml = `
                <div class="space-y-3">
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                        <div class="flex items-center justify-between text-xs">
                            <span class="font-bold text-slate-800 dark:text-white">今日學習目標進度</span>
                            <span class="font-mono font-bold text-[#007AFF]">${state.today.reviews} / ${state.goals.targetReviews} 張 (${pct}%)</span>
                        </div>
                        <div class="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div class="h-full bg-[#007AFF] rounded-full transition-all" style="width:${pct}%"></div>
                        </div>
                        <div class="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>🔥 連續學習 <strong>${state.streakDays}</strong> 天 · 🛡️ 護盾 ×${state.inventory.streak_shield || 0}</span>
                            ${doubleActive ? '<span class="text-amber-500 font-bold">⚡ 雙倍經驗生效中</span>' : '<span>未達標將讓伴侶生氣並中斷連勝</span>'}
                        </div>
                    </div>

                    ${missions.map((m) => {
                        const done = m.progress >= m.target;
                        const claimed = Boolean(state.today.claimedMissions[m.id]);
                        return `
                            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
                                <div class="min-w-0 space-y-1">
                                    <div class="text-sm font-bold text-slate-900 dark:text-white">${m.title}</div>
                                    <div class="text-xs text-slate-500 dark:text-slate-400">${m.rewardLabel} · 進度 ${m.progress}/${m.target}</div>
                                </div>
                                <button type="button" data-claim-mission="${m.id}" ${(!done || claimed) ? 'disabled' : ''}
                                    class="px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${claimed ? 'bg-slate-100 dark:bg-slate-800 text-slate-400' : done ? 'apple-btn-primary' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}">
                                    ${claimed ? '已領取' : done ? '領取獎勵' : '進行中'}
                                </button>
                            </div>
                        `;
                    }).join('')}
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
                            <h4 class="text-base font-bold text-slate-900 dark:text-white">每日聽音拼字挑戰</h4>
                            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">聽統一美式女聲發音並拼出正確單字，5 題即可獲得大量金幣與伴侶好感度！</p>
                        </div>
                        <button type="button" id="lzhStartListenBtn" class="px-6 py-3 rounded-xl apple-btn-primary text-sm cursor-pointer">開始 5 題聽音挑戰</button>
                    </div>
                `;
            } else if (challengeState.done) {
                tabHtml = `
                    <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 text-center space-y-4">
                        <div class="text-4xl">🎉</div>
                        <h4 class="text-lg font-bold text-slate-900 dark:text-white">挑戰完成！答對 ${challengeState.score} / 5 題</h4>
                        <p class="text-xs text-slate-500 dark:text-slate-400">獎勵金幣與好感度已發放，記得到「每日任務」領取額外任務報酬！</p>
                        <button type="button" id="lzhStartListenBtn" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">再玩一局</button>
                    </div>
                `;
            } else {
                const q = challengeState.questions[challengeState.idx];
                const maskedHint = q.word[0] + ' _ '.repeat(Math.max(1, q.word.length - 2)) + q.word[q.word.length - 1];
                tabHtml = `
                    <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                        <div class="flex items-center justify-between text-xs text-slate-500">
                            <span>第 ${challengeState.idx + 1} / 5 題</span>
                            <span>目前答對：${challengeState.score}</span>
                        </div>
                        <div class="text-center space-y-2 py-2">
                            <button type="button" id="lzhReplayChallengeBtn" class="w-16 h-16 mx-auto rounded-full bg-[#007AFF] text-white text-2xl shadow-md hover:scale-105 transition flex items-center justify-center cursor-pointer">
                                <i class="fa-solid fa-volume-high"></i>
                            </button>
                            <div class="text-xs text-slate-500 dark:text-slate-400">點喇叭重播發音 · 釋義提示：<strong>${q.meaning}</strong></div>
                            ${challengeState.hintShown ? `<div class="text-sm font-mono font-bold text-[#007AFF]">提示：${maskedHint}（共 ${q.word.length} 字母）</div>` : ''}
                        </div>
                        <form id="lzhListenForm" class="flex gap-2">
                            <input id="lzhListenInput" type="text" autocomplete="off" autofocus placeholder="輸入聽到的英文單字..." class="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-semibold">
                            <button type="submit" class="px-4 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">送出</button>
                        </form>
                        <div class="flex items-center justify-between">
                            <button type="button" id="lzhUseHintBtn" class="text-xs font-semibold text-[#007AFF] hover:underline cursor-pointer">
                                💡 使用字根提示卡（剩餘 ${state.inventory.hint_card || 0}）
                            </button>
                            ${challengeState.feedback ? `<span class="text-xs font-bold ${challengeState.feedback.startsWith('✓') ? 'text-emerald-600' : 'text-rose-500'}">${challengeState.feedback}</span>` : ''}
                        </div>
                    </div>
                `;
            }
        } else if (activeTab === 'items') {
            tabHtml = `
                <div class="space-y-2.5">
                    ${ITEM_DEFS.map((it) => {
                        const qty = Number(state.inventory[it.id]) || 0;
                        return `
                            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
                                <div class="flex items-start gap-3 min-w-0">
                                    <div class="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] flex items-center justify-center text-base ${it.color} shrink-0">
                                        <i class="fa-solid ${it.icon}"></i>
                                    </div>
                                    <div class="min-w-0">
                                        <div class="text-sm font-bold text-slate-900 dark:text-white">${it.name} <span class="text-xs font-mono text-[#007AFF]">×${qty}</span></div>
                                        <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${it.desc}</div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-1.5 shrink-0">
                                    <button type="button" data-use-item="${it.id}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer">使用</button>
                                    <button type="button" data-buy-item="${it.id}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold apple-btn-primary cursor-pointer">🪙 ${it.price}</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        } else {
            tabHtml = `
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                    <div class="text-sm font-bold text-slate-900 dark:text-white">自訂每日學習目標與複習提醒</div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label class="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <span>每日複習字數</span>
                            <input id="lzhGoalReviews" type="number" min="5" max="300" value="${state.goals.targetReviews}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-bold">
                        </label>
                        <label class="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <span>每日新字目標</span>
                            <input id="lzhGoalNew" type="number" min="0" max="150" value="${state.goals.targetNewWords}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-bold">
                        </label>
                        <label class="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <span>每日提醒時間（小時）</span>
                            <input id="lzhGoalHour" type="number" min="6" max="23" value="${state.goals.reminderHour}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm font-bold">
                        </label>
                    </div>
                    <label class="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] text-xs font-semibold cursor-pointer">
                        <span>開啟每日複習推播提醒（含臨門一腳與斷簽前搶救通知）</span>
                        <input id="lzhGoalRemToggle" type="checkbox" ${state.goals.reminderEnabled ? 'checked' : ''} class="accent-[#007AFF] w-4 h-4">
                    </label>
                    <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
                        <strong>未達標懲罰規則：</strong>隔日結算若未完成「每日複習字數」，伴侶會進入生氣狀態並扣除 15 點好感度，同時中斷連續天數（若有「連勝護盾」或「複習延期券」會優先抵銷）。
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                        <button type="button" id="lzhSaveGoalBtn" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">儲存目標設定</button>
                        <button type="button" id="lzhTestNotifBtn" class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-semibold cursor-pointer">🔔 啟用並測試推播通知</button>
                    </div>
                </div>
            `;
        }

        host.innerHTML = `
            <div class="space-y-4">
                <!-- 雙貨幣錢包總覽 -->
                <div class="flex items-center justify-between gap-2 flex-wrap p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80">
                    <div class="flex items-center gap-3">
                        <div class="px-3 py-1.5 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-bold">
                            🪙 金幣：${wallet.coins.toLocaleString()}
                        </div>
                        <div class="px-3 py-1.5 rounded-xl bg-[#007AFF]/12 text-[#007AFF] dark:text-[#64D2FF] text-xs font-bold" title="儲值限定貨幣，用於購買限定角色造型">
                            💎 星光晶石：${wallet.crystals.toLocaleString()}
                        </div>
                    </div>
                    <button type="button" onclick="if(typeof openMembershipModal==='function') openMembershipModal();" class="text-xs font-semibold text-[#007AFF] hover:underline cursor-pointer">儲值星光晶石</button>
                </div>

                <!-- Apple Segmented Control -->
                <div class="apple-segmented w-full grid grid-cols-4">
                    <button type="button" data-gami-tab="missions" class="${activeTab === 'missions' ? 'active' : ''} cursor-pointer">每日任務</button>
                    <button type="button" data-gami-tab="challenge" class="${activeTab === 'challenge' ? 'active' : ''} cursor-pointer">聽音挑戰</button>
                    <button type="button" data-gami-tab="items" class="${activeTab === 'items' ? 'active' : ''} cursor-pointer">道具背包</button>
                    <button type="button" data-gami-tab="goals" class="${activeTab === 'goals' ? 'active' : ''} cursor-pointer">目標提醒</button>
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
        host.querySelectorAll('[data-claim-mission]').forEach((b) => {
            b.addEventListener('click', () => claimMission(b.getAttribute('data-claim-mission')));
        });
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
     * 在首頁專業介面下方嵌入簡潔、克制的 Apple 風「今日進度 + 伴侶 + 新模式入口」列（絕不喧賓奪主）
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

        const pct = Math.min(100, Math.round((state.today.reviews / Math.max(1, state.goals.targetReviews)) * 100));
        const dueCount = computeDueCardsCount();
        const isAngry = Boolean(global.LZHCompanion && global.LZHCompanion.isAngry && global.LZHCompanion.isAngry());
        const avatarUrl = (global.LZHCompanion && global.LZHCompanion.getActiveAvatarUrl)
            ? global.LZHCompanion.getActiveAvatarUrl()
            : 'images/companions/kohaku_happy.png';
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : '小狐';
        const bubbleLine = (global.LZHCompanion && global.LZHCompanion.getHomeGreeting)
            ? global.LZHCompanion.getHomeGreeting(state.today.reviews, state.goals.targetReviews, dueCount)
            : `今天目標 ${state.today.reviews}/${state.goals.targetReviews} 張，一起加油！`;

        const showWorld3dBtn = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
        v15Strip.innerHTML = `
            <div class="apple-card p-4 bg-white dark:bg-[#1C1C1E] rounded-2xl border ${isAngry ? 'border-rose-400/80 dark:border-rose-600' : 'border-slate-200/80 dark:border-slate-700/80'} space-y-3">
                <div class="flex items-center gap-3.5">
                    <button type="button" onclick="if(window.LZHCompanion) LZHCompanion.open();" class="relative shrink-0 cursor-pointer group" title="開啟嚮導與伴侶中心">
                        <img src="${avatarUrl}" onerror="this.src='images/logo-fox.svg'" alt="${charName}" class="w-14 h-14 rounded-2xl object-cover bg-slate-100 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700 group-hover:scale-105 transition-transform">
                        <span class="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${isAngry ? 'bg-rose-500 text-white' : 'bg-[#007AFF] text-white'}">${isAngry ? '生氣中' : charName}</span>
                    </button>
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-bold text-slate-900 dark:text-white truncate">${bubbleLine}</span>
                            <button type="button" onclick="LZHGamification.open('missions')" class="text-[11px] font-semibold text-[#007AFF] shrink-0 hover:underline cursor-pointer">目標 ${state.today.reviews}/${state.goals.targetReviews}</button>
                        </div>
                        <div class="h-1.5 rounded-full bg-slate-100 dark:bg-[#2C2C2E] overflow-hidden">
                            <div class="h-full ${isAngry ? 'bg-rose-500' : 'bg-[#007AFF]'} rounded-full transition-all" style="width:${pct}%"></div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <button type="button" onclick="LZHGamification.open('missions')" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">🎯 每日任務</button>
                            <button type="button" onclick="LZHGamification.open('challenge')" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">🎧 聽音挑戰</button>
                            <button type="button" onclick="if(window.LZHDialogueMode) LZHDialogueMode.open();" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">💬 情境對話</button>
                            ${showWorld3dBtn ? `<button type="button" onclick="if(window.LZHWorld3D) LZHWorld3D.open();" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">🌍 冒險模式</button>` : ''}
                            <button type="button" onclick="if(window.LZHCompanion) LZHCompanion.open();" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 hover:bg-[#007AFF]/10 hover:text-[#007AFF] text-[11px] font-semibold transition cursor-pointer">🦊 伴侶裝扮</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function open(tab = 'missions') {
        activeTab = tab || 'missions';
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
        spendCurrency,
        onCardReviewed,
        onNewWordAdded,
        onDialogueCompleted,
        useItem,
        buyItem,
        startListeningChallenge,
        updateHomePortalSnippet,
        scheduleReviewNotifications
    };
})(typeof window !== 'undefined' ? window : globalThis);

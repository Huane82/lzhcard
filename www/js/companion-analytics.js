/**
 * LZHCard v15.1 — 伴侶化學習數據分析師 ＋ 成就殿堂整合 (js/companion-analytics.js)
 * 將統計頁面結合「目前選用的伴侶」：由伴侶以搞笑又暖心的口吻點評學習狀態、點出最頑固的弱點單字，
 * 並提供一鍵帶入「伴侶情境對話特訓」與成就殿堂展示。
 */
(function (global) {
    'use strict';

    const SLOT_ID = 'lzhCompanionStatsAnalystSlot';

    function analyzeUserWords() {
        const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
        const total = list.length;
        const mastered = list.filter((w) => (Number(w.stability) || 0) >= 14 || (Number(w.reps) || 0) >= 5).length;
        const due = list.filter((w) => !w.nextReview || Number(w.nextReview) <= Date.now()).length;
        const weakWords = list
            .filter((w) => w && w.word && (Number(w.lapses) || 0) > 0)
            .sort((a, b) => (Number(b.lapses) || 0) - (Number(a.lapses) || 0))
            .slice(0, 5);
        const gami = global.LZHGamification && global.LZHGamification.getState ? global.LZHGamification.getState() : null;
        return {
            total,
            mastered,
            due,
            weakWords,
            todayReviews: gami ? gami.today.reviews : 0,
            targetReviews: gami ? gami.goals.targetReviews : 20,
            streakDays: gami ? gami.streakDays : 1
        };
    }

    function buildCompanionDiagnosis(charName, stats) {
        if (stats.total === 0) {
            return `${charName}推了推不存在的眼鏡：「呃…你的字庫現在空得比我的零食罐還乾淨！快去『批量匯入』點一下 Level 1，一秒免費載入再來找我分析啦！」`;
        }
        if (stats.weakWords.length >= 3) {
            const top = stats.weakWords.slice(0, 3).map((w) => w.word).join('、');
            return `${charName}翻開小本本吐槽：「我幫你抓出頭號宿敵了——【${top}】這幾個單字已經把你絆倒好幾次啦！別死背了，直接按下面按鈕跟我用這些字聊天，保證一次記牢！」`;
        }
        if (stats.todayReviews >= stats.targetReviews) {
            return `${charName}拍手歡呼：「今天已經刷完 ${stats.todayReviews} 張、連續 ${stats.streakDays} 天達標，總共收服 ${stats.mastered}/${stats.total} 個單字！你大腦最近是不是偷偷超頻了？」`;
        }
        return `${charName}歪頭盯著數據圖：「目前掌握了 ${stats.mastered}/${stats.total} 字，還有 ${stats.due} 張到期單字在門口排隊。今天進度 ${stats.todayReviews}/${stats.targetReviews}，再衝一波就能安心躺平囉！」`;
    }

    function mountOrRefresh() {
        const secStats = document.getElementById('sec-stats');
        if (!secStats) return;

        let slot = document.getElementById(SLOT_ID);
        if (!slot) {
            slot = document.createElement('div');
            slot.id = SLOT_ID;
            slot.className = 'space-y-3 mb-4';
            const firstChild = secStats.firstElementChild;
            if (firstChild && firstChild.nextSibling) {
                secStats.insertBefore(slot, firstChild.nextSibling);
            } else {
                secStats.insertBefore(slot, secStats.firstChild);
            }
        }

        const stats = analyzeUserWords();
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : '小狐';
        const avatar = (global.LZHCompanion && global.LZHCompanion.getActiveAvatarUrl)
            ? global.LZHCompanion.getActiveAvatarUrl()
            : 'images/companions/kohaku_happy.png';
        const diagnosis = buildCompanionDiagnosis(charName, stats);
        const focusWords = stats.weakWords.length > 0
            ? stats.weakWords.map((w) => w.word)
            : (Array.isArray(global.wordList) ? global.wordList.slice(0, 3).map((w) => w.word) : ['resilient', 'strategy', 'curious']);

        const achHtml = (global.LZHAchievements && typeof global.LZHAchievements.renderAchievementsGridHtml === 'function')
            ? global.LZHAchievements.renderAchievementsGridHtml()
            : '';

        slot.innerHTML = `
            <div class="apple-card p-4 sm:p-5 bg-white dark:bg-[#1C1C1E] rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-3.5">
                <div class="flex items-start gap-3.5">
                    <img src="${avatar}" onerror="this.src='images/logo-fox.svg'" alt="${charName}" class="w-14 h-14 rounded-2xl object-cover shrink-0 bg-slate-100 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700">
                    <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex items-center justify-between gap-2 flex-wrap">
                            <span class="text-sm font-bold text-slate-900 dark:text-white">${charName}的專屬學習診斷</span>
                            <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/10 text-[#007AFF]">掌握 ${stats.mastered} / ${stats.total} 字</span>
                        </div>
                        <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">${diagnosis}</p>
                    </div>
                </div>
                ${stats.weakWords.length > 0 ? `
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[11px] font-bold text-rose-500">頑固單字：</span>
                        ${stats.weakWords.map((w) => `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-300">${w.word} (錯 ${w.lapses} 次)</span>`).join('')}
                    </div>
                ` : ''}
                <div class="flex items-center gap-2 flex-wrap pt-1">
                    <button type="button" id="lzhStatsDialogueBtn" class="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl apple-btn-primary text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5">
                        <i class="fa-solid fa-comments"></i>
                        <span>請${charName}針對弱點單字開情境對話特訓</span>
                    </button>
                    ${(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled()) ? `
                    <button type="button" onclick="if(window.LZHWorld3D) LZHWorld3D.open('abyss');" class="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-rose-500/15 hover:text-rose-500 transition cursor-pointer">
                        🐉 大世界討伐頑固字
                    </button>` : ''}
                </div>
            </div>
            ${achHtml}
        `;

        const dlgBtn = document.getElementById('lzhStatsDialogueBtn');
        if (dlgBtn) {
            dlgBtn.onclick = () => {
                if (global.LZHDialogueMode && typeof global.LZHDialogueMode.openWithFocusWords === 'function') {
                    global.LZHDialogueMode.openWithFocusWords(focusWords);
                } else if (global.LZHDialogueMode) {
                    global.LZHDialogueMode.open();
                }
            };
        }
    }

    function hookStats() {
        const orig = global.renderStats;
        if (typeof orig === 'function' && !orig._lzhCompanionStatsWrapped) {
            const wrapped = function () {
                const res = orig.apply(this, arguments);
                try { mountOrRefresh(); } catch (e) {}
                return res;
            };
            wrapped._lzhCompanionStatsWrapped = true;
            global.renderStats = wrapped;
        }
        mountOrRefresh();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(hookStats, 500));
    } else {
        setTimeout(hookStats, 500);
    }

    global.LZHCompanionAnalytics = { refresh: mountOrRefresh };
})(typeof window !== 'undefined' ? window : globalThis);

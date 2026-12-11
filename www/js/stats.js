/**
 * LZHCard - 學習數據與成果統計模組 (FSRS + 自由練習雙軌分析 & 完整 i18n 版 - stats.js)
 */

/**
 * 🌐 i18n 安全轉接函式（支援 {key} 動態參數替換，未定義時自動退回預設文字）
 */
function statsTr(key, fallback, params = null) {
    let text = fallback;
    if (typeof t === 'function') {
        const translated = t(key);
        if (translated && translated !== key) {
            text = translated;
        }
    }
    if (params && typeof text === 'string') {
        Object.keys(params).forEach(k => {
            text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), params[k]);
        });
    }
    return text;
}

/**
 * 🔍 取得當前勾選字庫的原始單字清單（含跨字庫未去重，用於單字庫個別統計）
 */
function getStatsRawFilteredWords() {
    const activeCats = window.selectedCategories || ['ALL'];
    const defaultCatName = statsTr('defaultCategoryName', '預設字庫');
    if (!wordList || !Array.isArray(wordList)) return [];

    const filtered = activeCats.includes("ALL")
        ? wordList
        : wordList.filter(w => activeCats.includes(w.category || defaultCatName));

    if (typeof migrateCardFSRS === 'function') {
        filtered.forEach(w => migrateCardFSRS(w));
    }

    return filtered;
}

/**
 * 🔍 取得跨字庫去重後的單字清單（重複字只算一次，以進度最高者為主）
 */
function getStatsFilteredWords() {
    const raw = getStatsRawFilteredWords();
    if (typeof deduplicateWordsByHighestProgress === 'function') {
        return deduplicateWordsByHighestProgress(raw);
    }
    return raw;
}

/**
 * 🎯 從統計頁一鍵針對頑固難字啟動強訓
 */
function practiceLeechWord(wordId) {
    if (!Array.isArray(wordList)) return;
    const target = wordList.find(w => w.id === wordId);
    if (!target) return;

    const normalized = (target.word || '').trim().toLowerCase();
    const now = Date.now();

    // 確保切回 FSRS 排程模式，讓該難字能立即被優先抽出
    window.isManualFreePractice = false;

    // 將該單字設為「已到期重學」狀態，讓 FSRS Tier 1 立即優先抽出
    wordList.forEach(w => {
        if ((w.word || '').trim().toLowerCase() === normalized) {
            if (typeof migrateCardFSRS === 'function') migrateCardFSRS(w);
            if (w.state === 'new') w.state = 'learning';
            w.nextReview = now - 60000;
            w.updatedAt = now;
        }
    });

    if (typeof saveStorage === 'function') {
        saveStorage();
    }

    const secStats = document.getElementById('sec-stats');
    if (secStats) secStats.classList.add('hidden');

    if (typeof startFocusMode === 'function') {
        startFocusMode('flashcard');
    }
}


/**
 * 📊 渲染統計成果面板 (根據使用者勾選項目動態產生卡片)
 */
function renderStats() {
    const container = document.getElementById('statsContainer');
    if (!container) return;

    const showTotal = document.getElementById('chkShowTotal')?.checked ?? true;
    const showLevel = document.getElementById('chkShowLevel')?.checked ?? true;
    const showCategory = document.getElementById('chkShowCategory')?.checked ?? true;
    const showCatLevel = document.getElementById('chkShowCatLevel')?.checked ?? true;

    const defaultCatName = statsTr('defaultCategoryName', '預設字庫');
    const unitItemLabel = statsTr('unitItem', '個');

    const escapeHtml = (str) => String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    // 全局去重後的單字清單（重複字只計算一次，以進度高者為主）
    const currentWordList = getStatsFilteredWords();
    // 各字庫個別清單（用於計算每個字庫內部的單字數與進度）
    const rawWordList = getStatsRawFilteredWords();

    const totalWords = currentWordList.length;
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    // 1. 統計總體 FSRS 記憶等級分佈 (Lv.1~5) 與自由練習臨時等級分佈 (臨時 Lv.1~5)
    const levelCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const freeLevelCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const catStats = {};

    // 2. 統計 FSRS 未來 7 天複習量預測與平均記憶保留率
    const forecastCounts = [0, 0, 0, 0, 0, 0, 0];
    let dueTodayCount = 0;
    let newUnlearnedCount = 0;
    let totalRetrievability = 0;
    let learnedWithRCount = 0;

    // 3. 收集去重後的頑固難字（lapses > 0）
    const leechMap = new Map();

    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);
    const endOfTodayTs = endOfToday.getTime();

    // 計算全局去重後的總體數據
    currentWordList.forEach(w => {
        const lv = Math.min(5, Math.max(1, w.level || 1));
        levelCounts[lv]++;

        const freeLv = Math.min(5, Math.max(1, w.freeLevel || 1));
        freeLevelCounts[freeLv]++;

        if (w.state === 'new') {
            newUnlearnedCount++;
        } else {
            const due = w.nextReview || 0;
            if (due <= endOfTodayTs) {
                forecastCounts[0]++;
                if (due <= now) dueTodayCount++;
            } else {
                const daysAhead = Math.ceil((due - endOfTodayTs) / dayMs);
                if (daysAhead >= 1 && daysAhead <= 6) {
                    forecastCounts[daysAhead]++;
                }
            }

            if (typeof calculateRetrievability === 'function' && (w.stability || 0) > 0) {
                totalRetrievability += calculateRetrievability(w, now);
                learnedWithRCount++;
            }
        }

        if ((w.lapses || 0) > 0 && w.word) {
            const key = w.word.trim().toLowerCase();
            const existing = leechMap.get(key);
            if (!existing || (w.lapses || 0) > (existing.lapses || 0)) {
                leechMap.set(key, w);
            }
        }
    });

    // 計算各字庫個別數據
    rawWordList.forEach(w => {
        const lv = Math.min(5, Math.max(1, w.level || 1));
        const cat = w.category || defaultCatName;
        if (!catStats[cat]) {
            catStats[cat] = { total: 0, levels: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
        }
        catStats[cat].total++;
        catStats[cat].levels[lv]++;
    });

    const masteredCount = levelCounts[4] + levelCounts[5];
    const masterRate = totalWords > 0 ? Math.round((masteredCount / totalWords) * 100) : 0;
    const avgRetentionPct = learnedWithRCount > 0
        ? Math.round((totalRetrievability / learnedWithRCount) * 100)
        : 100;

    let html = '';

    // -------------------------------------------------------------
    // 卡片 A: 總單字量與掌握率
    // -------------------------------------------------------------
    if (showTotal) {
        const totalWordsLabel = statsTr('statsTotalWords', '總單字量 (不重複)');
        const masteredRateLabel = statsTr('statsMasteredRate', '熟練率 (Lv.4~5)');
        const retentionSummaryText = statsTr(
            'statsRetentionSummary',
            '未學新字 {newCount} · 當前記憶保留率 {retention}%',
            { newCount: newUnlearnedCount, retention: avgRetentionPct }
        );

        html += `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div class="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center space-x-4">
                    <div class="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center text-brand-600 dark:text-brand-400 text-2xl font-bold">
                        <i class="fa-solid fa-book-bookmark"></i>
                    </div>
                    <div>
                        <span class="text-xs font-semibold text-slate-400 block">${totalWordsLabel}</span>
                        <span class="text-2xl font-black text-slate-900 dark:text-white">${totalWords} <span class="text-xs font-normal text-slate-400">${unitItemLabel}</span></span>
                        <span class="text-[11px] text-slate-400 block mt-0.5">${retentionSummaryText}</span>
                    </div>
                </div>

                <div class="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm flex items-center space-x-4">
                    <div class="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 text-2xl font-bold">
                        <i class="fa-solid fa-award"></i>
                    </div>
                    <div class="flex-1">
                        <div class="flex justify-between items-center">
                            <span class="text-xs font-semibold text-slate-400 block">${masteredRateLabel}</span>
                            <span class="text-xs font-bold text-emerald-600 dark:text-emerald-400">${masterRate}%</span>
                        </div>
                        <span class="text-2xl font-black text-slate-900 dark:text-white">${masteredCount} <span class="text-xs font-normal text-slate-400">${unitItemLabel}</span></span>
                        <div class="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full mt-2 overflow-hidden">
                            <div class="h-full bg-emerald-500 rounded-full transition-all duration-500" style="width: ${masterRate}%"></div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------
    // 卡片 FSRS: 未來 7 天複習量預測雷達
    // -------------------------------------------------------------
    if (totalWords > 0) {
        const maxForecast = Math.max(...forecastCounts, 1);
        const dayLabels = [
            statsTr('statsDayToday', '今天'),
            statsTr('statsDayTomorrow', '明天'),
            statsTr('statsDayPlus', '+{days}天', { days: 2 }),
            statsTr('statsDayPlus', '+{days}天', { days: 3 }),
            statsTr('statsDayPlus', '+{days}天', { days: 4 }),
            statsTr('statsDayPlus', '+{days}天', { days: 5 }),
            statsTr('statsDayPlus', '+{days}天', { days: 6 })
        ];

        const forecastTitle = statsTr('statsForecastTitle', 'FSRS 未來 7 天待複習預測');
        const forecastDesc = statsTr('statsForecastDesc', '依據每張單字的遺忘曲線 (90% 保留率臨界點) 自動排程');
        const dueBadgeText = dueTodayCount > 0
            ? statsTr('statsDueTodayCount', '目前待複習：{count} {unit}', { count: dueTodayCount, unit: unitItemLabel })
            : statsTr('statsDueTodayCleared', '今日到期已全數清空');

        html += `
            <div class="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
                <div class="flex items-center justify-between flex-wrap gap-2">
                    <div>
                        <h3 class="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <i class="fa-solid fa-calendar-check text-brand-500"></i>
                            <span>${forecastTitle}</span>
                        </h3>
                        <p class="text-[11px] text-slate-400 mt-0.5">${forecastDesc}</p>
                    </div>
                    <span class="px-2.5 py-1 rounded-full text-xs font-bold ${dueTodayCount > 0 ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'}">
                        ${dueBadgeText}
                    </span>
                </div>

                <div class="grid grid-cols-7 gap-2 pt-2 items-end h-32">
                    ${forecastCounts.map((cnt, idx) => {
                        const heightPct = cnt === 0 ? 6 : Math.max(14, Math.round((cnt / maxForecast) * 100));
                        const isToday = idx === 0;
                        const barColor = isToday
                            ? (cnt > 0 ? 'bg-amber-500' : 'bg-emerald-500')
                            : 'bg-brand-500/80 dark:bg-brand-500';
                        return `
                            <div class="flex flex-col items-center justify-end h-full space-y-1.5">
                                <span class="text-[11px] font-bold ${isToday ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-300'}">${cnt}</span>
                                <div class="w-full max-w-[34px] bg-slate-100 dark:bg-slate-700/60 rounded-t-lg flex items-end h-20 overflow-hidden">
                                    <div class="w-full ${barColor} rounded-t-lg transition-all duration-500" style="height: ${heightPct}%"></div>
                                </div>
                                <span class="text-[11px] font-semibold ${isToday ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-400'}">${dayLabels[idx]}</span>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------
    // 卡片 B: 全局記憶等級熟悉度分佈 (FSRS Lv.1~5 + 自由練習臨時 Lv.1~5)
    // -------------------------------------------------------------
    if (showLevel) {
        const levelDetailLabel = statsTr('statsLevelDetail', '記憶穩定度等級分佈');

        const lvColors = {
            1: { bg: 'bg-rose-500', span: statsTr('statsLv1Span', '新學 / 短期重學'), badge: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800' },
            2: { bg: 'bg-amber-500', span: statsTr('statsLv2Span', '穩定 1~3 天'), badge: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
            3: { bg: 'bg-blue-500', span: statsTr('statsLv3Span', '穩定 3~8 天'), badge: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
            4: { bg: 'bg-indigo-500', span: statsTr('statsLv4Span', '穩定 8~21 天'), badge: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800' },
            5: { bg: 'bg-emerald-500', span: statsTr('statsLv5Span', '長期記憶 21 天+'), badge: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' }
        };

        html += `
            <div class="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
                <h3 class="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
                    <span>${levelDetailLabel}</span>
                </h3>
                <div class="space-y-3">
        `;

        for (let lv = 1; lv <= 5; lv++) {
            const count = levelCounts[lv];
            const pct = totalWords > 0 ? Math.round((count / totalWords) * 100) : 0;
            const lvInfo = (typeof getLevelInfo === 'function') ? getLevelInfo(lv) : { name: `Lv.${lv}` };

            html += `
                <div class="space-y-1">
                    <div class="flex justify-between items-center text-xs">
                        <div class="flex items-center space-x-2">
                            <span class="px-2 py-0.5 rounded text-[11px] font-bold border ${lvColors[lv].badge}">
                                ${lvInfo.name}
                            </span>
                            <span class="text-[11px] text-slate-400">${lvColors[lv].span}</span>
                        </div>
                        <span class="font-bold text-slate-700 dark:text-slate-300">${count} ${unitItemLabel} <span class="text-slate-400 font-normal">(${pct}%)</span></span>
                    </div>
                    <div class="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div class="h-full ${lvColors[lv].bg} rounded-full transition-all duration-500" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;
        }

        html += `</div></div>`;

        // 自由練習臨時等級分佈卡片
        const freeLevelDetailLabel = statsTr('statsFreeLevelDetail', '自由練習臨時等級分佈');
        const freeLevelDesc = statsTr('statsFreeLevelDesc', '考前密集加練與今日排程清空後的動態抽卡池');
        const freeLvSpans = {
            1: statsTr('statsFreeLv1Span', '高頻焦點池 (最多 6 字)'),
            2: statsTr('statsFreeLv2Span', '次高頻焦點池 (最多 4 字)'),
            3: statsTr('statsFreeLv3Span', '初步熟悉'),
            4: statsTr('statsFreeLv4Span', '考前熟練'),
            5: statsTr('statsFreeLv5Span', '完全掌握 (低頻抽考)')
        };

        html += `
            <div class="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
                <div>
                    <h3 class="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <i class="fa-solid fa-bolt text-amber-500"></i>
                        <span>${freeLevelDetailLabel}</span>
                    </h3>
                    <p class="text-[11px] text-slate-400 mt-0.5">${freeLevelDesc}</p>
                </div>
                <div class="space-y-3">
        `;

        for (let lv = 1; lv <= 5; lv++) {
            const count = freeLevelCounts[lv];
            const pct = totalWords > 0 ? Math.round((count / totalWords) * 100) : 0;
            const freeBadgeLabel = statsTr('freeLevelShort', '臨時 Lv.{lv}', { lv });

            html += `
                <div class="space-y-1">
                    <div class="flex justify-between items-center text-xs">
                        <div class="flex items-center space-x-2">
                            <span class="px-2 py-0.5 rounded text-[11px] font-bold border ${lvColors[lv].badge}">
                                ${freeBadgeLabel}
                            </span>
                            <span class="text-[11px] text-slate-400">${freeLvSpans[lv]}</span>
                        </div>
                        <span class="font-bold text-slate-700 dark:text-slate-300">${count} ${unitItemLabel} <span class="text-slate-400 font-normal">(${pct}%)</span></span>
                    </div>
                    <div class="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div class="h-full ${lvColors[lv].bg} rounded-full transition-all duration-500" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;
        }

        html += `</div></div>`;
    }

    // -------------------------------------------------------------
    // 卡片 C & D: 各字庫/語言分佈與等級細節
    // -------------------------------------------------------------
    if (showCategory || showCatLevel) {
        const catBreakdownLabel = statsTr('statsCatBreakdown', '各字庫學習進度');
        const accuracyRateLabel = statsTr('accuracyRate', '熟練率');
        const catKeys = Object.keys(catStats);
        const rawTotal = rawWordList.length;

        html += `
            <div class="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
                <h3 class="text-sm font-bold text-slate-900 dark:text-white">${catBreakdownLabel}</h3>
                <div class="divide-y divide-slate-100 dark:divide-slate-700">
        `;

        catKeys.forEach(cat => {
            const data = catStats[cat];
            const catPct = rawTotal > 0 ? Math.round((data.total / rawTotal) * 100) : 0;
            const catMastered = data.levels[4] + data.levels[5];
            const catMasterRate = data.total > 0 ? Math.round((catMastered / data.total) * 100) : 0;

            html += `
                <div class="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div class="flex justify-between items-center">
                        <div>
                            <span class="font-bold text-slate-800 dark:text-slate-200 text-sm">${escapeHtml(cat)}</span>
                            <span class="text-xs text-slate-400 ml-2">(${data.total} ${unitItemLabel} / ${catPct}%)</span>
                        </div>
                        <span class="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                            ${accuracyRateLabel} ${catMasterRate}%
                        </span>
                    </div>
            `;

            if (showCatLevel) {
                html += `<div class="w-full h-2.5 bg-slate-100 dark:bg-slate-700 rounded-full flex overflow-hidden">`;
                const colorMap = { 1: 'bg-rose-500', 2: 'bg-amber-500', 3: 'bg-blue-500', 4: 'bg-indigo-500', 5: 'bg-emerald-500' };
                for (let lv = 1; lv <= 5; lv++) {
                    const c = data.levels[lv];
                    if (c > 0) {
                        const p = ((c / data.total) * 100).toFixed(1);
                        const barTooltip = statsTr(
                            'statsCatBarTooltip',
                            'Lv.{lv}: {count} {unit} ({pct}%)',
                            { lv, count: c, unit: unitItemLabel, pct: p }
                        );
                        html += `<div class="h-full ${colorMap[lv]}" style="width: ${p}%" title="${escapeHtml(barTooltip)}"></div>`;
                    }
                }
                html += `</div>`;
            }

            html += `</div>`;
        });

        html += `</div></div>`;
    }

    // -------------------------------------------------------------
    // 卡片 E: 高遺忘頑固難字榜 (Top 8 Leeches)
    // -------------------------------------------------------------
    const topLeeches = Array.from(leechMap.values())
        .sort((a, b) => (b.lapses || 0) - (a.lapses || 0) || (b.difficulty || 0) - (a.difficulty || 0))
        .slice(0, 8);

    if (topLeeches.length > 0) {
        const leechTitle = statsTr('statsLeechTitle', '高遺忘頑固難字榜 (Top {count})', { count: topLeeches.length });
        const leechDesc = statsTr('statsLeechDesc', '曾背熟後又多次遺忘的單字，系統已自動提高出現加權');
        const practiceBtnLabel = statsTr('btnPracticeLeech', '立即強訓');

        html += `
            <div class="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
                <div class="flex items-center justify-between">
                    <div>
                        <h3 class="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <i class="fa-solid fa-fire text-rose-500"></i>
                            <span>${leechTitle}</span>
                        </h3>
                        <p class="text-[11px] text-slate-400 mt-0.5">${leechDesc}</p>
                    </div>
                </div>
                <div class="divide-y divide-slate-100 dark:divide-slate-700">
                    ${topLeeches.map(item => {
                        const safeId = escapeHtml(item.id);
                        const diffScore = typeof item.difficulty === 'number' ? item.difficulty.toFixed(1) : '5.5';
                        const lapsesLabel = statsTr('statsLeechLapses', '遺忘 {count} 次', { count: item.lapses });
                        const diffLabel = statsTr('statsLeechDifficulty', '難度 {score}/10', { score: diffScore });
                        return `
                            <div class="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center gap-2">
                                        <span class="font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(item.word)}</span>
                                        <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
                                            ${lapsesLabel}
                                        </span>
                                        <span class="text-[10px] text-slate-400 shrink-0">${diffLabel}</span>
                                    </div>
                                    <p class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">${escapeHtml(item.meaning || '')}</p>
                                </div>
                                <button type="button" onclick="practiceLeechWord('${safeId}')" class="px-2.5 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/50 dark:hover:bg-brand-900/70 text-brand-600 dark:text-brand-300 text-xs font-bold transition shrink-0">
                                    ${practiceBtnLabel}
                                </button>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    const selectAtLeastOneText = statsTr('statsSelectAtLeastOne', '請最少勾選一個顯示指標');
    container.innerHTML = html || `<div class="text-center text-slate-400 text-xs py-10">${selectAtLeastOneText}</div>`;
}

/* ==========================================================================
   🤖 統計頁左上角漢堡選單：AI 學習問題診斷報告（消耗長文額度 article_gen）
   ========================================================================== */

let activeStatsAiScope = '';
let isStatsAiDiagnosing = false;

function buildStatsDiagnosisTelemetry(scope = 'all') {
    const words = getStatsFilteredWords();
    const now = Date.now();
    const levelCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const freeCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const leeches = [];
    let dueNow = 0;
    let totalR = 0;
    let rCount = 0;
    const catBreakdown = {};

    words.forEach(w => {
        const lv = Math.min(5, Math.max(1, Number(w.level) || 1));
        const flv = Math.min(5, Math.max(1, Number(w.freeLevel) || 1));
        levelCounts[lv]++;
        freeCounts[flv]++;
        const cat = w.category || statsTr('defaultCategoryName', '預設字庫');
        catBreakdown[cat] = (catBreakdown[cat] || 0) + 1;
        if (w.state !== 'new' && (w.nextReview || 0) <= now) dueNow++;
        if (typeof calculateRetrievability === 'function' && (w.stability || 0) > 0) {
            totalR += calculateRetrievability(w, now);
            rCount++;
        }
        if ((Number(w.lapses) || 0) >= 2 && w.word) {
            leeches.push({
                word: w.word,
                pos: w.pos || '',
                meaning: w.meaning || '',
                lapses: Number(w.lapses) || 0,
                difficulty: Number(w.difficulty || 5.5).toFixed(1)
            });
        }
    });

    leeches.sort((a, b) => b.lapses - a.lapses);
    const quizScores = {};
    ['en', 'ja', 'zh-TW'].forEach(lang => {
        try {
            const raw = localStorage.getItem(`lzhcard_quiz_score_${lang}`);
            if (raw) quizScores[lang] = JSON.parse(raw);
        } catch (e) {}
    });

    const today = new Date().toISOString().slice(0, 10);
    const dailyStats = (window.userData && window.userData.dailyActivity && window.userData.dailyActivity[today])
        ? window.userData.dailyActivity[today]
        : null;

    return {
        scope,
        totalUniqueWords: words.length,
        fsrsLevelDistribution: levelCounts,
        freeLevelDistribution: freeCounts,
        dueNowCount: dueNow,
        avgRetentionPct: rCount > 0 ? Math.round((totalR / rCount) * 100) : 100,
        topLeeches: leeches.slice(0, 12),
        quizAccuracyByLang: quizScores,
        todayActivity: dailyStats,
        topDecks: Object.entries(catBreakdown).slice(0, 8)
    };
}

function ensureStatsAiDrawerDom() {
    if (typeof document === 'undefined') return null;
    let drawer = document.getElementById('statsAiDiagnosisModal');
    if (drawer) return drawer;

    drawer = document.createElement('div');
    drawer.id = 'statsAiDiagnosisModal';
    drawer.className = 'hidden fixed inset-0 z-[85] bg-slate-950/75 backdrop-blur-xs items-center justify-center p-4 lzh-safe-modal';
    drawer.onclick = (e) => { if (e.target === drawer) closeStatsAiDiagnosisModal(); };
    drawer.innerHTML = `
        <div class="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-3xl max-w-2xl w-full max-h-[88vh] shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden">
            <div class="px-5 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex items-center justify-between gap-2 shrink-0">
                <div>
                    <h3 class="font-black text-base flex items-center gap-2">
                        <i class="fa-solid fa-brain"></i>
                        <span>AI 學習狀況與問題診斷</span>
                        <span class="px-2 py-0.5 rounded bg-white/20 text-[10px] font-extrabold">✨ AI · 消耗長文額度</span>
                    </h3>
                    <p class="text-[11px] text-indigo-100 mt-0.5">彙整 FSRS 遺忘曲線、頑固難字與考試正確率進行個人化弱點診療</p>
                </div>
                <button type="button" onclick="closeStatsAiDiagnosisModal()" class="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer" aria-label="關閉">
                    <i class="fa-solid fa-xmark text-base"></i>
                </button>
            </div>
            <div class="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-xs">
                <div class="grid grid-cols-3 gap-2">
                    <button type="button" data-stats-scope="all" onclick="runStatsAiDiagnosis('all')" class="min-h-[44px] py-2 px-3 rounded-xl font-bold border transition cursor-pointer bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100">
                        🌐 全模式綜合分析
                    </button>
                    <button type="button" data-stats-scope="flashcard" onclick="runStatsAiDiagnosis('flashcard')" class="min-h-[44px] py-2 px-3 rounded-xl font-bold border transition cursor-pointer bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700">
                        🃏 字卡模式分析
                    </button>
                    <button type="button" data-stats-scope="quiz" onclick="runStatsAiDiagnosis('quiz')" class="min-h-[44px] py-2 px-3 rounded-xl font-bold border transition cursor-pointer bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700">
                        📝 考試模式分析
                    </button>
                </div>
                <div id="statsAiDiagnosisTelemetrySummary" class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300"></div>
                <div id="statsAiDiagnosisResult" class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 min-h-[160px] text-xs leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-100">
                    請點擊上方任一診斷模式，AI 將分析您的學習數據與弱點（消耗 1 次長文額度）。
                </div>
            </div>
            <div class="px-5 py-3 border-t border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
                <span class="text-[11px] font-bold text-purple-600 dark:text-purple-300">✨ AI 診斷消耗「長文額度」 (article_gen)</span>
                <button type="button" onclick="closeStatsAiDiagnosisModal()" class="min-h-[44px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">關閉</button>
            </div>
        </div>
    `;
    document.body.appendChild(drawer);
    return drawer;
}

function updateStatsDiagnosisScopeButtons(scope) {
    document.querySelectorAll('[data-stats-scope]').forEach(btn => {
        const s = btn.getAttribute('data-stats-scope');
        btn.className = s === scope
            ? 'min-h-[44px] py-2 px-3 rounded-xl font-extrabold border transition cursor-pointer bg-indigo-600 text-white border-indigo-600 shadow-xs'
            : 'min-h-[44px] py-2 px-3 rounded-xl font-bold border transition cursor-pointer bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100';
    });
}

function openStatsAiDiagnosisModal() {
    const modal = ensureStatsAiDrawerDom();
    if (!modal) return;
    const snap = buildStatsDiagnosisTelemetry(activeStatsAiScope || 'all');
    const sumEl = document.getElementById('statsAiDiagnosisTelemetrySummary');
    if (sumEl) {
        sumEl.innerHTML = `📊 目前分析範圍樣本：<strong>${snap.totalUniqueWords}</strong> 字 ｜ 記憶保留率：<strong>${snap.avgRetentionPct}%</strong> ｜ 到期未複習：<strong>${snap.dueNowCount}</strong> 字 ｜ 高遺忘難字：<strong>${snap.topLeeches.length}</strong> 字`;
    }
    updateStatsDiagnosisScopeButtons(activeStatsAiScope);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeStatsAiDiagnosisModal() {
    const modal = document.getElementById('statsAiDiagnosisModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function runStatsAiDiagnosis(scope = 'all') {
    if (isStatsAiDiagnosing) return;
    activeStatsAiScope = scope || 'all';
    updateStatsDiagnosisScopeButtons(activeStatsAiScope);

    const modal = ensureStatsAiDrawerDom();
    const resEl = document.getElementById('statsAiDiagnosisResult');
    if (!modal || !resEl) return;

    const telemetry = buildStatsDiagnosisTelemetry(activeStatsAiScope);
    if (telemetry.totalUniqueWords === 0 && activeStatsAiScope !== 'quiz') {
        resEl.innerHTML = '⚠️ 目前尚未匯入任何單字卡，請先至「字庫管理」新增或匯入單字後再執行 AI 診斷。';
        return;
    }

    if (typeof MembershipEngine !== 'undefined' && typeof MembershipEngine.canConsumeAiQuota === 'function') {
        const chk = MembershipEngine.canConsumeAiQuota('article_gen');
        if (!chk.allowed) {
            if (typeof MembershipEngine.showQuotaUpgradePrompt === 'function') {
                MembershipEngine.showQuotaUpgradePrompt('article_gen');
            }
            return;
        }
    }

    if (typeof callGeminiApi !== 'function') {
        if (typeof showToast === 'function') showToast('雲端 AI 服務尚未載入', 'error');
        return;
    }

    isStatsAiDiagnosing = true;
    resEl.innerHTML = `<div class="flex items-center gap-2 text-indigo-600 dark:text-indigo-300 font-bold py-6 justify-center"><i class="fa-solid fa-spinner fa-spin"></i><span>正在進行「${scope === 'flashcard' ? '字卡模式' : (scope === 'quiz' ? '考試模式' : '全模式綜合')}」AI 深度診斷（消耗長文額度）...</span></div>`;

    try {
        const nativeLang = localStorage.getItem('lzhcard_native_lang') || 'zh-TW';
        const scopeLabel = scope === 'flashcard'
            ? '字卡輪播模式（FSRS 記憶排程、保留率、難字遺忘）'
            : (scope === 'quiz' ? '考試模式（拼寫、翻譯、閱讀、克漏字正確率與臨時等級）' : '全模式綜合（字卡＋考試＋每日進度連動）');

        const prompt = `請扮演專業二語習得與記憶科學顧問，使用「${nativeLang === 'en' ? 'English' : (nativeLang === 'ja' ? '日本語' : '繁體中文')}」針對這位學習者的「${scopeLabel}」數據進行診斷。

學習者真實數據 JSON：
${JSON.stringify(telemetry, null, 2)}

請以清晰條列輸出以下四段內容：
1. 【整體現況評估】：指出記憶保留率、FSRS/臨時等級分佈與考試表現亮點。
2. 【核心卡關與錯題原因】：分析最常遺忘單字（topLeeches）的共通規律（例如抽象動詞、長字詞根混淆或詞性變化誤用）或複習累積問題。
3. 【本週具體改善行動】：給出可執行的每日建議（如新字配額、深淵魔王強訓、詞性拼寫/字根記憶策略）。
4. 【推薦下一步練習模式】：明確點出該先刷哪一個模式與目標。`;

        const report = await callGeminiApi(prompt, { feature: 'article_gen' });
        resEl.textContent = String(report || '').trim() || '未取得診斷結果，請稍後再試。';
    } catch (err) {
        console.warn('[Stats AI Diagnosis Error]:', err);
        resEl.innerHTML = `<div class="text-rose-600 dark:text-rose-400 font-bold">診斷失敗：${String(err && err.message || '連線或額度異常')}</div>`;
    } finally {
        isStatsAiDiagnosing = false;
    }
}

if (typeof window !== 'undefined') {
    window.openStatsAiDiagnosisModal = openStatsAiDiagnosisModal;
    window.closeStatsAiDiagnosisModal = closeStatsAiDiagnosisModal;
    window.runStatsAiDiagnosis = runStatsAiDiagnosis;
}


/**
 * LZHCard v15.1 — 成就系統 ＋ 獨立語音音量滑桿 ＋ 原神彩蛋成就「派蒙在喔」 (js/achievements-audio.js)
 * 功能：
 *  1. 設定頁與大世界設定內的獨立語音音量滑桿 (0% ~ 100%)
 *  2. 拖動放開時由常駐狐耳嚮導小狐播報：「這樣的音量會太吵嗎？」
 *  3. 短時間內來回拉動超過 10 次 → 解鎖專屬彩蛋成就「🏆 派蒙在喔」（絕不重複觸發！），
 *     同時小狐改用撒嬌吐槽語氣說：「喂，今天單字背了嗎？還有心情玩我～」
 */
(function (global) {
    'use strict';

    const ACH_KEY = 'lzh_achievements_v15_1';

    const ACHIEVEMENTS = [
        { id: 'paimon_is_here', title: '派蒙在喔', icon: '🦊', desc: '短時間內反覆拉動語音音量超過 10 次，把小狐逗到撒嬌抗議！', rewardCoins: 50, secret: true },
        { id: 'first_flip', title: '記憶起點', icon: '🃏', desc: '完成人生第一張單字卡複習', rewardCoins: 20, secret: false },
        { id: 'combo_10', title: '十連斬', icon: '⚡', desc: '單局連續答對 10 個單字不中斷', rewardCoins: 40, secret: false },
        { id: 'streak_7', title: '七日不斷簽', icon: '🔥', desc: '連續學習達 7 天', rewardCoins: 100, secret: false },
        { id: 'dialogue_fan', title: '情境話癆', icon: '💬', desc: '與伴侶完成情境對話練習', rewardCoins: 40, secret: false },
        { id: 'abyss_slayer', title: '深淵討伐者', icon: '🐉', desc: '在 3D 大世界擊敗深淵魔王（頑固單字）', rewardCoins: 120, secret: false, world3dOnly: true },
        { id: 'wish_master', title: '星海祈願師', icon: '✨', desc: '在 3D 大世界完成首次十連祈願抽卡', rewardCoins: 60, secret: false, world3dOnly: true }
    ];

    let unlocked = loadUnlocked();
    let dragTimestamps = [];
    let lastSliderVal = null;
    let lastSliderDir = 0;
    let teaseHoldUntil = 0;
    let previewDebounceTimer = null;

    function loadUnlocked() {
        try {
            return JSON.parse(localStorage.getItem(ACH_KEY) || '{}') || {};
        } catch (e) {
            return {};
        }
    }

    function saveUnlocked() {
        try {
            localStorage.setItem(ACH_KEY, JSON.stringify(unlocked));
        } catch (e) {}
    }

    function isUnlocked(id) {
        return Boolean(unlocked[id]);
    }

    function ensureToastHost() {
        let host = document.getElementById('lzhAchievementToastHost');
        if (!host) {
            host = document.createElement('div');
            host.id = 'lzhAchievementToastHost';
            document.body.appendChild(host);
        }
        return host;
    }

    function showAchievementBanner(ach) {
        const host = ensureToastHost();
        const card = document.createElement('div');
        card.className = 'pointer-events-auto w-full px-4 py-3 rounded-2xl bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-xl border border-amber-400/60 shadow-2xl flex items-center gap-3 transition-all duration-300';
        card.style.animation = 'lzhSectionEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1)';
        card.innerHTML = `
            <div class="w-11 h-11 rounded-2xl bg-amber-500/15 text-2xl flex items-center justify-center shrink-0">${ach.icon}</div>
            <div class="min-w-0 flex-1">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">🏆 成就解鎖 · 🪙 +${ach.rewardCoins}</div>
                <div class="text-sm font-bold text-slate-900 dark:text-white">${ach.title}</div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${ach.desc}</div>
            </div>
        `;
        host.appendChild(card);
        setTimeout(() => {
            card.style.opacity = '0';
            card.style.transform = 'translateY(-10px)';
            setTimeout(() => card.remove(), 300);
        }, 4600);
    }

    function unlock(id) {
        if (unlocked[id]) return false; // 嚴格避免重複觸發
        const ach = ACHIEVEMENTS.find((a) => a.id === id);
        if (!ach) return false;
        unlocked[id] = { unlockedAt: Date.now() };
        saveUnlocked();
        if (global.LZHGamification && typeof global.LZHGamification.addCoins === 'function') {
            global.LZHGamification.addCoins(ach.rewardCoins, '');
        }
        showAchievementBanner(ach);
        if (global.LZHTelemetry && typeof global.LZHTelemetry.track === 'function') {
            global.LZHTelemetry.track('achievement_unlocked', { id });
        }
        return true;
    }

    /**
     * 語音音量滑桿互動處理（含「這樣的音量會太吵嗎？」與超過 10 次觸發「派蒙在喔」彩蛋！）
     */
    function handleVolumeSliderInteraction(rawPercent, isFinalRelease = false) {
        const pct = Math.max(0, Math.min(100, Math.round(Number(rawPercent) || 0)));
        if (global.LZHAudioEngine && typeof global.LZHAudioEngine.setVolume === 'function') {
            global.LZHAudioEngine.setVolume(pct / 100);
        }

        // 同步畫面上所有音量數值標籤與滑桿
        document.querySelectorAll('[data-lzh-vol-slider]').forEach((el) => {
            if (String(el.value) !== String(pct)) el.value = String(pct);
        });
        document.querySelectorAll('[data-lzh-vol-label]').forEach((el) => {
            el.textContent = `${pct}%`;
        });

        const now = Date.now();
        // 偵測「來回拉動（方向反轉）」或「反覆拖拉放開」次數，避免單次慢慢滑動誤判
        let countedStroke = false;
        if (lastSliderVal !== null && pct !== lastSliderVal) {
            const dir = pct > lastSliderVal ? 1 : -1;
            if (lastSliderDir !== 0 && dir !== lastSliderDir) {
                countedStroke = true;
            }
            lastSliderDir = dir;
        }
        lastSliderVal = pct;
        if (isFinalRelease) {
            countedStroke = true;
            lastSliderDir = 0;
        }
        if (countedStroke && (dragTimestamps.length === 0 || now - dragTimestamps[dragTimestamps.length - 1] >= 100)) {
            dragTimestamps.push(now);
            dragTimestamps = dragTimestamps.filter((ts) => now - ts <= 15000);
        }

        // 彩蛋條件：15 秒內來回拉動超過 10 次，且尚未解鎖「派蒙在喔」
        if (dragTimestamps.length > 10 && !isUnlocked('paimon_is_here')) {
            dragTimestamps = [];
            teaseHoldUntil = now + 9000;
            if (previewDebounceTimer) clearTimeout(previewDebounceTimer);
            unlock('paimon_is_here');
            const teaseLine = '喂，今天單字背了嗎？還有心情玩我～';
            updateVolumeGuideHint(teaseLine, true);
            if (global.LZHAudioEngine && typeof global.LZHAudioEngine.speakGuideCue === 'function') {
                global.LZHAudioEngine.speakGuideCue('vol_paimon_easter', teaseLine, 'zh-TW', 'tease');
            }
            return;
        }

        if (isFinalRelease) {
            if (now < teaseHoldUntil) {
                // 剛觸發完派蒙彩蛋後的短時間內保留撒嬌台詞，不被普通試聽文字立刻覆蓋
                updateVolumeGuideHint('喂，今天單字背了嗎？還有心情玩我～', true);
                return;
            }
            if (previewDebounceTimer) clearTimeout(previewDebounceTimer);
            previewDebounceTimer = setTimeout(() => {
                if (Date.now() < teaseHoldUntil) return;
                const line = '這樣的音量會太吵嗎？';
                updateVolumeGuideHint(line, false);
                if (global.LZHAudioEngine && typeof global.LZHAudioEngine.speakGuideCue === 'function') {
                    global.LZHAudioEngine.speakGuideCue('vol_check', line, 'zh-TW', '');
                }
            }, 140);
        }
    }

    function updateVolumeGuideHint(text, isTease) {
        document.querySelectorAll('[data-lzh-vol-speech]').forEach((el) => {
            el.textContent = `小狐：「${text}」`;
            el.className = isTease
                ? 'text-[11px] font-bold text-rose-500 mt-1'
                : 'text-[11px] font-medium text-[#007AFF] mt-1';
        });
    }

    function buildVolumeSliderMarkup() {
        const curPct = Math.round((global.LZHAudioEngine ? global.LZHAudioEngine.getVolume() : 0.78) * 100);
        return `
            <div class="p-3.5 bg-slate-50 dark:bg-[#2C2C2E] rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <i class="fa-solid fa-volume-high text-[#007AFF]"></i>
                        <span>語音與嚮導音量（獨立於系統主音量）</span>
                    </span>
                    <span data-lzh-vol-label class="font-mono font-bold text-[#007AFF]">${curPct}%</span>
                </div>
                <input type="range" min="0" max="100" value="${curPct}" data-lzh-vol-slider
                    class="w-full accent-[#007AFF] cursor-pointer h-2 rounded-lg">
                <div data-lzh-vol-speech class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    小狐：「拖拉試試看，這樣的音量會太吵嗎？」
                </div>
            </div>
        `;
    }

    function bindVolumeSliders(root = document) {
        root.querySelectorAll('[data-lzh-vol-slider]').forEach((inp) => {
            if (inp.dataset.lzhVolBound === '1') return;
            inp.dataset.lzhVolBound = '1';
            inp.addEventListener('input', () => handleVolumeSliderInteraction(inp.value, false));
            inp.addEventListener('change', () => handleVolumeSliderInteraction(inp.value, true));
        });
    }

    function mountIntoSettings() {
        const slot = document.getElementById('settingsVoiceVolumeSlot');
        if (slot && !slot.dataset.mounted) {
            slot.dataset.mounted = '1';
            slot.innerHTML = buildVolumeSliderMarkup();
            bindVolumeSliders(slot);
        }
    }

    function renderAchievementsGridHtml() {
        const w3dAllowed = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
        const visibleList = ACHIEVEMENTS.filter((a) => !a.world3dOnly || w3dAllowed);
        const count = visibleList.filter((a) => isUnlocked(a.id)).length;
        return `
            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                <div class="flex items-center justify-between">
                    <div class="text-sm font-bold text-slate-900 dark:text-white">🏆 成就殿堂</div>
                    <span class="text-xs font-mono font-bold text-[#007AFF]">${count} / ${visibleList.length}</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    ${visibleList.map((a) => {
                        const got = isUnlocked(a.id);
                        return `
                            <div class="p-3 rounded-xl border ${got ? 'border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/20' : 'border-slate-200/70 dark:border-slate-700/60 opacity-65'} flex items-center gap-2.5">
                                <div class="text-xl shrink-0">${got ? a.icon : '🔒'}</div>
                                <div class="min-w-0">
                                    <div class="text-xs font-bold text-slate-900 dark:text-white">${got || !a.secret ? a.title : '？？？隱藏彩蛋成就'}</div>
                                    <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${got || !a.secret ? a.desc : '探索設定頁的小狐互動也許會有驚喜…'}</div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(mountIntoSettings, 200));
    } else {
        setTimeout(mountIntoSettings, 200);
    }

    global.LZHAchievements = {
        ACHIEVEMENTS,
        unlock,
        isUnlocked,
        getAllUnlocked: () => ({ ...unlocked }),
        handleVolumeSliderInteraction,
        buildVolumeSliderMarkup,
        bindVolumeSliders,
        mountIntoSettings,
        renderAchievementsGridHtml
    };
})(typeof window !== 'undefined' ? window : globalThis);

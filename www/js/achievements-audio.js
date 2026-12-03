/**
 * LZHCard v15.4.4 — 成就系統 ＋ 獨立單字發音音量滑桿 ＋ 原神彩蛋成就「派蒙在喔」（繁中／英文／日文三語純文字） (js/achievements-audio.js)
 */
(function (global) {
    'use strict';

    const ACH_KEY = 'lzh_achievements_v15_1';

    function getLang() {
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
        const lang = getLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    const ACHIEVEMENTS = [
        {
            id: 'paimon_is_here', icon: '🦊', rewardCoins: 50, secret: true,
            title: '派蒙在喔', titleI18n: { en: 'Paimon’s Here!', ja: 'パイモンはいるよ！' },
            desc: '短時間內反覆拉動音量超過 10 次，把小狐逗到撒嬌抗議！',
            descI18n: { en: 'Dragged the audio slider back and forth 10+ times until Kohaku teased you!', ja: '短時間に音量スライダーを10回以上動かしてこはくにツッコまれた！' }
        },
        {
            id: 'first_flip', icon: '🃏', rewardCoins: 20, secret: false,
            title: '記憶起點', titleI18n: { en: 'First Flip', ja: '記憶の第一歩' },
            desc: '完成人生第一張單字卡複習',
            descI18n: { en: 'Complete your very first flashcard review', ja: '初めての単語カード復習を完了する' }
        },
        {
            id: 'combo_10', icon: '⚡', rewardCoins: 40, secret: false,
            title: '十連斬', titleI18n: { en: '10-Streak Combo', ja: '10連続コンボ' },
            desc: '單局連續答對 10 個單字不中斷',
            descI18n: { en: 'Answer 10 flashcards right in a row', ja: '10問連続で単語に正解する' }
        },
        {
            id: 'streak_7', icon: '🔥', rewardCoins: 100, secret: false,
            title: '七日不斷簽', titleI18n: { en: '7-Day Streak', ja: '7日連続達成' },
            desc: '連續學習達 7 天',
            descI18n: { en: 'Maintain a 7-day study streak', ja: '7日間連続で学習を続ける' }
        },
        {
            id: 'dialogue_fan', icon: '💬', rewardCoins: 40, secret: false,
            title: '情境話癆', titleI18n: { en: 'Chat Enthusiast', ja: '会話マスター' },
            desc: '與伴侶完成情境對話練習',
            descI18n: { en: 'Finish a companion dialogue practice session', ja: 'パートナーとの会話練習を完了する' }
        },
        {
            id: 'abyss_slayer', icon: '🐉', rewardCoins: 120, secret: false, world3dOnly: true,
            title: '深淵討伐者', titleI18n: { en: 'Abyss Slayer', ja: '深淵討伐者' },
            desc: '在 3D 大世界擊敗深淵魔王（頑固單字）',
            descI18n: { en: 'Defeat an Abyss Boss in 3D Adventure World', ja: '3Dワールドで深淵ボスを撃破する' }
        },
        {
            id: 'wish_master', icon: '✨', rewardCoins: 60, secret: false, world3dOnly: true,
            title: '星海祈願師', titleI18n: { en: 'Starlight Wisher', ja: '星海の祈願師' },
            desc: '在 3D 大世界完成首次十連祈願抽卡',
            descI18n: { en: 'Complete your first 10x Wish in 3D World', ja: '3Dワールドで初の10連祈願を行う' }
        }
    ];

    function locAch(a) {
        const lang = getLang();
        return {
            ...a,
            title: (a.titleI18n && a.titleI18n[lang]) || a.title,
            desc: (a.descI18n && a.descI18n[lang]) || a.desc
        };
    }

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

    function showAchievementBanner(rawAch) {
        const ach = locAch(rawAch);
        const host = ensureToastHost();
        const card = document.createElement('div');
        card.className = 'pointer-events-auto w-full px-4 py-3 rounded-2xl bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-xl border border-amber-400/60 shadow-2xl flex items-center gap-3 transition-all duration-300';
        card.style.animation = 'lzhSectionEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1)';
        card.innerHTML = `
            <div class="w-11 h-11 rounded-2xl bg-amber-500/15 text-2xl flex items-center justify-center shrink-0">${ach.icon}</div>
            <div class="min-w-0 flex-1">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">🏆 ${tr('成就解鎖', 'Achievement Unlocked', '実績解除')} · 🪙 +${ach.rewardCoins}</div>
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
        if (unlocked[id]) return false;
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

    function handleVolumeSliderInteraction(rawPercent, isFinalRelease = false) {
        const pct = Math.max(0, Math.min(100, Math.round(Number(rawPercent) || 0)));
        if (global.LZHAudioEngine && typeof global.LZHAudioEngine.setVolume === 'function') {
            global.LZHAudioEngine.setVolume(pct / 100);
        }

        document.querySelectorAll('[data-lzh-vol-slider]').forEach((el) => {
            if (String(el.value) !== String(pct)) el.value = String(pct);
        });
        document.querySelectorAll('[data-lzh-vol-label]').forEach((el) => {
            el.textContent = `${pct}%`;
        });

        const now = Date.now();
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

        const teaseLine = tr(
            '喂，今天單字背了嗎？還有心情玩我～',
            'Hey, did you review your words today? Still got time to mess with me~',
            'ねぇ、今日の単語もう覚えた？私で遊んでる場合じゃないよ〜'
        );

        if (dragTimestamps.length > 10 && !isUnlocked('paimon_is_here')) {
            dragTimestamps = [];
            teaseHoldUntil = now + 9000;
            if (previewDebounceTimer) clearTimeout(previewDebounceTimer);
            unlock('paimon_is_here');
            updateVolumeGuideHint(teaseLine, true);
            return;
        }

        if (isFinalRelease) {
            if (now < teaseHoldUntil) {
                updateVolumeGuideHint(teaseLine, true);
                return;
            }
            if (previewDebounceTimer) clearTimeout(previewDebounceTimer);
            previewDebounceTimer = setTimeout(() => {
                if (Date.now() < teaseHoldUntil) return;
                const line = tr(
                    `單字發音音量已設為 ${pct}%，這樣的音量會太吵嗎？`,
                    `Word audio volume set to ${pct}% — is this volume comfortable?`,
                    `単語発音の音量を ${pct}% に設定したよ、うるさくない？`
                );
                updateVolumeGuideHint(line, false);
            }, 140);
        }
    }

    function updateVolumeGuideHint(text, isTease) {
        const speaker = tr('小狐', 'Kohaku', 'こはく');
        document.querySelectorAll('[data-lzh-vol-speech]').forEach((el) => {
            el.textContent = tr(`${speaker}：「${text}」`, `${speaker}: "${text}"`, `${speaker}：「${text}」`);
            el.className = isTease
                ? 'text-[11px] font-bold text-rose-500 mt-1'
                : 'text-[11px] font-medium text-[#007AFF] mt-1';
        });
    }

    function buildVolumeSliderMarkup() {
        const curPct = Math.round((global.LZHAudioEngine ? global.LZHAudioEngine.getVolume() : 0.78) * 100);
        const speaker = tr('小狐', 'Kohaku', 'こはく');
        const defaultSpeech = tr(
            `${speaker}：「拖拉調整單字發音音量，這樣的音量會太吵嗎？（伴侶已改純文字模式）」`,
            `${speaker}: "Drag to adjust word pronunciation volume — is this too loud? (Companion is in text-only mode)"`,
            `${speaker}：「ドラッグして単語発音の音量を調整してね、うるさくない？（パートナーはテキスト表示モード）」`
        );
        return `
            <div class="p-3.5 bg-slate-50 dark:bg-[#2C2C2E] rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <i class="fa-solid fa-volume-high text-[#007AFF]"></i>
                        <span>${tr('單字發音音量（獨立於系統主音量）', 'Word Audio Volume (Independent)', '単語発音の音量（システム音量と独立）')}</span>
                    </span>
                    <span data-lzh-vol-label class="font-mono font-bold text-[#007AFF]">${curPct}%</span>
                </div>
                <input type="range" min="0" max="100" value="${curPct}" data-lzh-vol-slider
                    class="w-full accent-[#007AFF] cursor-pointer h-2 rounded-lg">
                <div data-lzh-vol-speech class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    ${defaultSpeech}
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

    function mountIntoSettings(force = false) {
        const slot = document.getElementById('settingsVoiceVolumeSlot');
        if (slot && (force || !slot.dataset.mounted)) {
            slot.dataset.mounted = '1';
            slot.innerHTML = buildVolumeSliderMarkup();
            bindVolumeSliders(slot);
        }
    }

    function renderAchievementsGridHtml() {
        const w3dAllowed = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
        const visibleList = ACHIEVEMENTS.filter((a) => !a.world3dOnly || w3dAllowed).map(locAch);
        const count = visibleList.filter((a) => isUnlocked(a.id)).length;
        return `
            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                <div class="flex items-center justify-between">
                    <div class="text-sm font-bold text-slate-900 dark:text-white">🏆 ${tr('成就殿堂', 'Achievements', '実績一覧')}</div>
                    <span class="text-xs font-mono font-bold text-[#007AFF]">${count} / ${visibleList.length}</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    ${visibleList.map((a) => {
                        const got = isUnlocked(a.id);
                        return `
                            <div class="p-3 rounded-xl border ${got ? 'border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/20' : 'border-slate-200/70 dark:border-slate-700/60 opacity-65'} flex items-center gap-2.5">
                                <div class="text-xl shrink-0">${got ? a.icon : '🔒'}</div>
                                <div class="min-w-0">
                                    <div class="text-xs font-bold text-slate-900 dark:text-white">${got || !a.secret ? a.title : tr('？？？隱藏彩蛋成就', '??? Secret Achievement', '？？？隠し実績')}</div>
                                    <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${got || !a.secret ? a.desc : tr('探索設定頁的小狐互動也許會有驚喜…', 'Play around with Kohaku in Settings for a surprise…', '設定画面のこはくをいじると何か起きるかも…')}</div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    global.addEventListener('lzh:language-changed', () => {
        mountIntoSettings(true);
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(() => mountIntoSettings(false), 200));
    } else {
        setTimeout(() => mountIntoSettings(false), 200);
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

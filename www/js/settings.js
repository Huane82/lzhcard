/**
 * LZHCard - 多語系、顯示模式、主題與系統設定模組 (settings.js)
 */

/**
 * 🛡️ 確保跨頁彈窗（全域 Toast 提示）層級高於設定抽屜，避免被遮擋
 */
function ensureHighZIndexOverlays() {
    if (typeof document === 'undefined') return;

    const toastSelectors = ['#toastContainer', '#toast-container', '#toast', '#appToast', '[data-toast-container]'];
    toastSelectors.forEach((selector) => {
        document.querySelectorAll(selector).forEach((el) => {
            el.classList.remove('z-40', 'z-50', 'z-[60]');
            el.classList.add('z-[80]');
            el.style.zIndex = '80';
        });
    });

    document.querySelectorAll('[id*="toast" i], [id*="Toast"]').forEach((el) => {
        if (el.id === 'settingsDrawer' || el.id === 'settingsDrawerPanel') return;
        const pos = window.getComputedStyle ? window.getComputedStyle(el).position : '';
        if (pos === 'fixed' || el.classList.contains('fixed')) {
            el.classList.remove('z-40', 'z-50', 'z-[60]');
            el.classList.add('z-[80]');
            el.style.zIndex = '80';
        }
    });
}

/**
 * 🔔 包裝全域 showToast，確保從設定抽屜內觸發任何提示時都不會被蓋住
 */
function bindHighZIndexToastWrapper() {
    if (typeof window === 'undefined' || typeof window.showToast !== 'function') return;
    if (window.showToast.__zIndexWrapped) return;

    const originalShowToast = window.showToast;
    const wrappedShowToast = function (...args) {
        ensureHighZIndexOverlays();
        const result = originalShowToast.apply(this, args);
        ensureHighZIndexOverlays();
        return result;
    };
    wrappedShowToast.__zIndexWrapped = true;
    window.showToast = wrappedShowToast;
}

function persistSettingsImmediate(extraPatch = {}) {
    if (typeof StorageEngine !== 'undefined' && typeof StorageEngine.saveSettingsOnly === 'function') {
        StorageEngine.saveSettingsOnly(extraPatch);
    } else if (typeof saveStorage === 'function') {
        saveStorage();
    }
}

/**
 * 🎨 變更主題設定 (light / dark / system)
 */
function handleThemeChange(mode) {
    localStorage.setItem('theme_preference', mode);
    applyTheme(mode);
    persistSettingsImmediate({ theme: mode });
}

/**
 * 🌓 依據模式套用主題至 <html> DOM
 */
function applyTheme(mode) {
    const isSystemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    if (mode === 'dark' || (mode === 'system' && isSystemDark)) {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
}

// 監聽系統深色模式變更
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    const preference = localStorage.getItem('theme_preference') || 'system';
    if (preference === 'system') {
        applyTheme('system');
    }
});

/**
 * 🔄 同步設定頁面 UI 狀態
 */
function syncSettingsUI() {
    ensureHighZIndexOverlays();
    bindHighZIndexToastWrapper();

    const savedNative = localStorage.getItem('lzhcard_native_lang') || 'zh-TW';
    const savedTarget = localStorage.getItem('lzhcard_target_lang') || 'en';
    const customNative = localStorage.getItem('lzhcard_custom_native') || '';
    const customTarget = localStorage.getItem('lzhcard_custom_target') || '';
    const savedDisplayMode = localStorage.getItem('lzhcard_display_mode') || 'target_front';
    const savedPhoneticPos = localStorage.getItem('lzhcard_phonetic_pos') || 'front';
    const savedTheme = localStorage.getItem('theme_preference') || 'system';

    const nativeSelect = document.getElementById('nativeLangSelect');
    if (nativeSelect) nativeSelect.value = savedNative;

    const targetSelect = document.getElementById('targetLangSelect');
    if (targetSelect) targetSelect.value = savedTarget;

    const displaySelect = document.getElementById('cardDisplayModeSelect');
    if (displaySelect) displaySelect.value = savedDisplayMode;

    const phoneticPosSelect = document.getElementById('phoneticPosSelect');
    if (phoneticPosSelect) phoneticPosSelect.value = savedPhoneticPos;

    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect) themeSelect.value = savedTheme;

    const customNativeInput = document.getElementById('customNativeInput');
    if (customNativeInput) {
        customNativeInput.value = customNative;
        customNativeInput.classList.toggle('hidden', savedNative !== 'custom');
    }

    const customTargetInput = document.getElementById('customTargetInput');
    if (customTargetInput) {
        customTargetInput.value = customTarget;
        customTargetInput.classList.toggle('hidden', savedTarget !== 'custom');
    }

    // 同步暱稱輸入框（若使用者正在編輯則不覆寫）
    const currentNick = (window.userData && window.userData.nickname) ? window.userData.nickname : '';
    ['profileNicknameInput', 'settingsNicknameInput'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && currentNick && document.activeElement !== el && el.dataset.dirty !== 'true') {
            el.value = currentNick;
        }
    });

    // 🟢 同步「隱藏線上狀態與已讀」切換開關 (privacyStatusToggle)
    const privacyToggle = document.getElementById('privacyStatusToggle');
    if (privacyToggle) {
        privacyToggle.checked = !!(window.userData && window.userData.privacyHideStatus);
    }

    // 🔊 同步「切換單字卡自動播放發音」開關 (autoPlayAudioToggle，預設開啟)
    const autoAudioToggle = document.getElementById('autoPlayAudioToggle');
    if (autoAudioToggle) {
        autoAudioToggle.checked = localStorage.getItem('lzhcard_auto_audio') !== 'false';
    }

    // 📖 同步「字卡正面顯示例句（語境推理模式）」開關 (showSentenceFrontToggle，預設開啟)
    const sentenceFrontToggle = document.getElementById('showSentenceFrontToggle');
    if (sentenceFrontToggle) {
        sentenceFrontToggle.checked = localStorage.getItem('lzhcard_show_sentence_front') !== 'false';
    }

    // 🧩 同步「刷字卡自動標示字根字首字尾」開關 (showMorphemesToggle，預設開啟)
    const morphemesToggle = document.getElementById('showMorphemesToggle');
    if (morphemesToggle) {
        morphemesToggle.checked = localStorage.getItem('lzhcard_show_morphemes') !== 'false';
    }

    // 🌍 同步「自訂語言開發說明與專版付費維護」提示區塊
    const customLangPolicyEl = document.getElementById('customLangPolicyNotice');
    if (customLangPolicyEl) {
        customLangPolicyEl.classList.toggle('hidden', savedNative !== 'custom' && savedTarget !== 'custom');
    }

    // 🌐 同步「懸浮翻譯視窗」統一開關 (floatingTranslatorToggle) 與首頁開關
    const floatingToggle = document.getElementById('floatingTranslatorToggle');
    if (floatingToggle) {
        floatingToggle.checked = typeof window.getMasterFloatingEnabledState === 'function'
            ? Boolean(window.getMasterFloatingEnabledState())
            : (localStorage.getItem('lzhcard_floating_translator_enabled') !== 'false');
    }
    if (typeof window.updateFloatingMasterSwitchUI === 'function') {
        window.updateFloatingMasterSwitchUI();
    }

    // 🔒 同步「公開我的學習統計資料」開關 (publicStatsToggle)
    const publicStatsToggle = document.getElementById('publicStatsToggle');
    if (publicStatsToggle) {
        const isPublic = !(window.userData && window.userData.privacy && window.userData.privacy.isStatsPublic === false);
        publicStatsToggle.checked = isPublic;
    }

    // 🎭 同步「在排行榜上匿名顯示」開關 (leaderboardAnonymousToggle)
    const leaderboardAnonymousToggle = document.getElementById('leaderboardAnonymousToggle');
    if (leaderboardAnonymousToggle) {
        leaderboardAnonymousToggle.checked = Boolean(window.userData && window.userData.privacy && window.userData.privacy.hideOnLeaderboard);
    }

    // 🔔 同步「通知系統」四項推播開關
    const notifPrefs = getNotificationSettings();
    const notifFriendMsgEl = document.getElementById('notifFriendMsgToggle');
    if (notifFriendMsgEl) notifFriendMsgEl.checked = notifPrefs.friendMsg;
    const notifAnnEl = document.getElementById('notifAnnouncementsToggle');
    if (notifAnnEl) notifAnnEl.checked = notifPrefs.announcements;
    const notifReqEl = document.getElementById('notifFriendRequestsToggle');
    if (notifReqEl) notifReqEl.checked = notifPrefs.friendRequests;
    const notifTeamEl = document.getElementById('notifTeamInvitesToggle');
    if (notifTeamEl) notifTeamEl.checked = notifPrefs.teamInvites;
    if (typeof syncChatNotificationMuteIndicators === 'function') {
        syncChatNotificationMuteIndicators();
    }

    // 🚨 同步「永久註銷帳號」按鈕顯示狀態（僅登入使用者顯示啟用）
    const dangerWrap = document.getElementById('settingsAccountDangerSlot');
    if (dangerWrap) {
        const hasSignedUser = typeof firebase !== 'undefined' && firebase.auth && Boolean(firebase.auth().currentUser);
        const delBtn = document.getElementById('btnOpenDeleteAccountModal');
        if (delBtn) {
            delBtn.classList.toggle('opacity-50', !hasSignedUser);
        }
    }

    // 📅 同步每日臨時等級覆蓋狀態
    syncDailyFreeSyncUI();

    // 🧠⚡ 同步練習模式 (FSRS / 自由練習)
    if (typeof window !== 'undefined' && localStorage.getItem('lzhcard_study_mode') !== null) {
        window.isManualFreePractice = localStorage.getItem('lzhcard_study_mode') === 'free';
    }
    if (typeof syncStudyModeButtonsUI === 'function') {
        syncStudyModeButtonsUI(getStudyMode());
    }

    // 🍎 同步 iOS App Store 合規顯示狀態（隱藏 Android 系統懸浮開關、顯示 Apple 登入與恢復購買）
    updatePlatformComplianceUI();
    if (typeof renderBlockedUsersSettingsList === 'function') {
        renderBlockedUsersSettingsList();
    }
}

function handlePrivacyToggleChange(enableHide) {
    if (typeof togglePrivacyHideStatus === 'function') {
        togglePrivacyHideStatus(Boolean(enableHide));
    }
}

function handleAutoPlayAudioChange(enableAuto) {
    const isEnabled = Boolean(enableAuto);
    localStorage.setItem('lzhcard_auto_audio', isEnabled ? 'true' : 'false');

    const autoAudioToggle = document.getElementById('autoPlayAudioToggle');
    if (autoAudioToggle && autoAudioToggle.checked !== isEnabled) {
        autoAudioToggle.checked = isEnabled;
    }
    if (typeof window.updateFloatingMasterSwitchUI === 'function') {
        window.updateFloatingMasterSwitchUI();
    }

    if (!isEnabled && typeof stopSpeakingWord === 'function') {
        stopSpeakingWord();
    }

    persistSettingsImmediate({ autoPlayAudio: isEnabled });

    ensureHighZIndexOverlays();
    if (typeof showToast === 'function') {
        const msgKey = isEnabled ? 'toastAutoAudioEnabled' : 'toastAutoAudioDisabled';
        const fallback = isEnabled ? '🔊 已開啟：切換單字卡時自動播放語音' : '🔇 已關閉單字卡自動語音';
        const res = typeof t === 'function' ? t(msgKey) : fallback;
        showToast(res && res !== msgKey ? res : fallback, 'info');
    }
}

function handleShowSentenceFrontChange(enableFrontSentence) {
    const isEnabled = Boolean(enableFrontSentence);
    localStorage.setItem('lzhcard_show_sentence_front', isEnabled ? 'true' : 'false');

    const sentenceFrontToggle = document.getElementById('showSentenceFrontToggle');
    if (sentenceFrontToggle && sentenceFrontToggle.checked !== isEnabled) {
        sentenceFrontToggle.checked = isEnabled;
    }

    if (typeof nextCard === 'function') {
        nextCard(false);
    }
    if (typeof renderFrontContextSentence === 'function' && typeof currentCard !== 'undefined') {
        renderFrontContextSentence(currentCard);
    }

    persistSettingsImmediate({ showSentenceFront: isEnabled });

    ensureHighZIndexOverlays();
    if (typeof showToast === 'function') {
        showToast(
            isEnabled
                ? '📖 已開啟：字卡正面顯示例句（語境推理模式）'
                : '🙈 已關閉字卡正面例句顯示',
            'info'
        );
    }
}

function handleShowMorphemesChange(enableMorphemes) {
    const isEnabled = Boolean(enableMorphemes);
    localStorage.setItem('lzhcard_show_morphemes', isEnabled ? 'true' : 'false');

    const toggle = document.getElementById('showMorphemesToggle');
    if (toggle && toggle.checked !== isEnabled) {
        toggle.checked = isEnabled;
    }

    if (typeof nextCard === 'function') {
        nextCard(false);
    }
    persistSettingsImmediate({ showMorphemes: isEnabled });

    ensureHighZIndexOverlays();
    if (typeof showToast === 'function') {
        showToast(
            isEnabled
                ? '🧩 已開啟：字卡正面自動標示字首／字根／字尾'
                : '🙈 已關閉字根字首標示',
            'info'
        );
    }
}

function handleFloatingTranslatorChange(enableFloating) {
    if (typeof window.toggleMasterFloatingOverlay === 'function') {
        return window.toggleMasterFloatingOverlay(Boolean(enableFloating));
    }

    if (getDetectedUiPlatform() === 'ios') {
        if (typeof FloatingTranslator !== 'undefined' && typeof FloatingTranslator.openIosScreenTranslate === 'function') {
            if (typeof closeSettingsDrawer === 'function') closeSettingsDrawer();
            FloatingTranslator.openIosScreenTranslate({ forceWizard: false });
        }
        return;
    }

    const isEnabled = Boolean(enableFloating);
    if (typeof window.persistLocalFloatingState === 'function') {
        window.persistLocalFloatingState(isEnabled);
    } else {
        localStorage.setItem('lzhcard_floating_translator_enabled', isEnabled ? 'true' : 'false');
    }

    if (typeof FloatingTranslator !== 'undefined' && typeof FloatingTranslator.setEnabled === 'function') {
        FloatingTranslator.setEnabled(isEnabled);
    }

    if (typeof window.updateFloatingMasterSwitchUI === 'function') {
        window.updateFloatingMasterSwitchUI();
    }

    ensureHighZIndexOverlays();
    if (typeof showToast === 'function') {
        showToast(
            isEnabled
                ? '🌐 已開啟懸浮翻譯視窗'
                : '🙈 已關閉懸浮翻譯視窗',
            'info'
        );
    }
}

const NOTIFICATION_SETTING_KEYS = {
    friendMsg: 'lzhcard_notif_friend_msg',
    announcements: 'lzhcard_notif_announcements',
    friendRequests: 'lzhcard_notif_friend_requests',
    teamInvites: 'lzhcard_notif_team_invites'
};

function getNotificationSettings() {
    return {
        friendMsg: localStorage.getItem(NOTIFICATION_SETTING_KEYS.friendMsg) !== 'false',
        announcements: localStorage.getItem(NOTIFICATION_SETTING_KEYS.announcements) !== 'false',
        friendRequests: localStorage.getItem(NOTIFICATION_SETTING_KEYS.friendRequests) !== 'false',
        teamInvites: localStorage.getItem(NOTIFICATION_SETTING_KEYS.teamInvites) !== 'false'
    };
}

function handleNotificationSettingChange(type, enabled, options = {}) {
    const storageKey = NOTIFICATION_SETTING_KEYS[type];
    if (!storageKey) return false;

    const isEnabled = Boolean(enabled);
    localStorage.setItem(storageKey, isEnabled ? 'true' : 'false');

    const toggleIdMap = {
        friendMsg: 'notifFriendMsgToggle',
        announcements: 'notifAnnouncementsToggle',
        friendRequests: 'notifFriendRequestsToggle',
        teamInvites: 'notifTeamInvitesToggle'
    };
    const toggleEl = typeof document !== 'undefined' ? document.getElementById(toggleIdMap[type]) : null;
    if (toggleEl) toggleEl.checked = isEnabled;

    if (typeof syncChatNotificationMuteIndicators === 'function') {
        syncChatNotificationMuteIndicators();
    }
    persistSettingsImmediate();

    if (!options || !options.silent) {
        ensureHighZIndexOverlays();
        if (typeof showToast === 'function') {
            const labelMap = {
                friendMsg: '好友訊息通知',
                announcements: 'Chat 公告通知',
                friendRequests: '加好友申請通知',
                teamInvites: '組隊邀請通知'
            };
            const label = labelMap[type] || '系統通知';
            showToast(isEnabled ? `🔔 已開啟「${label}」` : `🔕 已關閉「${label}」`, 'info');
        }
    }
    return true;
}

function setSettingsAccordionOpen(catKey, isOpen) {
    if (typeof document === 'undefined' || !catKey) return false;
    const body = document.querySelector(`[data-settings-accordion-body="${catKey}"]`);
    const btn = document.querySelector(`[data-settings-accordion-btn="${catKey}"]`);
    const chevron = document.querySelector(`[data-settings-chevron="${catKey}"]`);
    if (!body) return false;

    const open = Boolean(isOpen);
    body.classList.toggle('hidden', !open);
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (chevron) chevron.classList.toggle('rotate-180', open);
    return true;
}

function toggleSettingsAccordion(catKey) {
    if (typeof document === 'undefined' || !catKey) return false;
    const body = document.querySelector(`[data-settings-accordion-body="${catKey}"]`);
    if (!body) return false;
    const willOpen = body.classList.contains('hidden');
    return setSettingsAccordionOpen(catKey, willOpen);
}

function resetSettingsAccordions() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-settings-accordion-body]').forEach((body) => {
        body.classList.add('hidden');
    });
    document.querySelectorAll('[data-settings-accordion-btn]').forEach((btn) => {
        btn.setAttribute('aria-expanded', 'false');
    });
    document.querySelectorAll('[data-settings-chevron]').forEach((chevron) => {
        chevron.classList.remove('rotate-180');
    });
}

function expandSettingsAccordionForElement(targetElem) {
    if (!targetElem || typeof targetElem.closest !== 'function') return false;
    const accWrapper = targetElem.closest('[data-settings-accordion]');
    if (!accWrapper) return false;
    const catKey = accWrapper.getAttribute('data-settings-accordion');
    if (!catKey) return false;
    return setSettingsAccordionOpen(catKey, true);
}

function getStudyMode() {
    if (typeof window !== 'undefined' && window.isManualFreePractice === true) {
        return 'free';
    }
    try {
        return localStorage.getItem('lzhcard_study_mode') === 'free' ? 'free' : 'fsrs';
    } catch (e) {
        return 'fsrs';
    }
}

function syncStudyModeButtonsUI(mode = getStudyMode()) {
    if (typeof document === 'undefined') return;
    const normalized = mode === 'free' ? 'free' : 'fsrs';
    const fsrsBtn = document.getElementById('settingsStudyModeFsrsBtn');
    const freeBtn = document.getElementById('settingsStudyModeFreeBtn');
    const fsrsActive = 'py-2 px-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer bg-brand-600 text-white border-brand-600 shadow-xs';
    const fsrsIdle = 'py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600 hover:bg-brand-50 dark:hover:bg-brand-950/40';
    const freeActive = 'py-2 px-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer bg-emerald-600 text-white border-emerald-600 shadow-xs';
    const freeIdle = 'py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40';
    if (fsrsBtn) fsrsBtn.className = normalized === 'fsrs' ? fsrsActive : fsrsIdle;
    if (freeBtn) freeBtn.className = normalized === 'free' ? freeActive : freeIdle;
}

function handleStudyModeChange(mode, options = {}) {
    const normalized = mode === 'free' ? 'free' : 'fsrs';
    localStorage.setItem('lzhcard_study_mode', normalized);
    if (typeof window !== 'undefined') {
        window.isManualFreePractice = (normalized === 'free');
    }
    syncStudyModeButtonsUI(normalized);

    if (typeof refreshFSRSUIBadges === 'function') refreshFSRSUIBadges();
    if (typeof updateStudyQueueUI === 'function') updateStudyQueueUI();
    if (typeof currentTab !== 'undefined' && currentTab === 'flashcard' && typeof nextCard === 'function') {
        nextCard(true);
    }
    if (typeof updateUI === 'function') updateUI();

    persistSettingsImmediate({ studyMode: normalized });

    if (!options || !options.silent) {
        ensureHighZIndexOverlays();
        if (typeof showToast === 'function') {
            const msgKey = normalized === 'free' ? 'toastStudyModeFree' : 'toastStudyModeFsrs';
            const fallback = normalized === 'free'
                ? '⚡ 已切換為「自由練習模式」'
                : '🧠 已切換為「FSRS 智慧排程模式」';
            const res = typeof t === 'function' ? t(msgKey) : fallback;
            showToast(res && res !== msgKey ? res : fallback, 'info');
        }
    }
    return normalized;
}

if (typeof window !== 'undefined') {
    window.getStudyMode = getStudyMode;
    window.syncStudyModeButtonsUI = syncStudyModeButtonsUI;
    window.handleStudyModeChange = handleStudyModeChange;
    window.handlePrivacyToggleChange = handlePrivacyToggleChange;
    window.handleAutoPlayAudioChange = handleAutoPlayAudioChange;
    window.handleShowSentenceFrontChange = handleShowSentenceFrontChange;
    window.handleShowMorphemesChange = handleShowMorphemesChange;
    window.handleFloatingTranslatorChange = handleFloatingTranslatorChange;
    window.getNotificationSettings = getNotificationSettings;
    window.handleNotificationSettingChange = handleNotificationSettingChange;
    window.setSettingsAccordionOpen = setSettingsAccordionOpen;
    window.toggleSettingsAccordion = toggleSettingsAccordion;
    window.resetSettingsAccordions = resetSettingsAccordions;
    window.expandSettingsAccordionForElement = expandSettingsAccordionForElement;
}

/**
 * 🔄 同步每日臨時等級覆蓋狀態 UI
 */
function syncDailyFreeSyncUI() {
    const statusEl = document.getElementById('dailySyncStatusText');
    if (!statusEl) return;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    let uid = 'guest';
    if (typeof StorageEngine !== 'undefined' && typeof StorageEngine.getCurrentUid === 'function') {
        uid = StorageEngine.getCurrentUid();
    }
    const lastSyncKey = (typeof StorageEngine !== 'undefined' && typeof StorageEngine.getScopedKey === 'function')
        ? StorageEngine.getScopedKey('lzhcard_last_daily_fsrs_sync', uid)
        : `lzhcard_last_daily_fsrs_sync_${uid}`;
    const lastDate = localStorage.getItem(lastSyncKey);
    const isSynced = (lastDate === todayStr);

    if (isSynced) {
        statusEl.innerText = (typeof t === 'function' ? t('statusDailySynced') : '') || '今日已同步 (已對齊 FSRS)';
        statusEl.className = 'text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5';
    } else {
        statusEl.innerText = (typeof t === 'function' ? t('statusDailyPending') : '') || '待同步 (將於今日學習時對齊)';
        statusEl.className = 'text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5';
    }
}

/**
 * ⚡ 手動觸發以正式 FSRS 等級覆蓋臨時自由練習等級
 */
function handleManualFSRSToFreeSync() {
    if (typeof window.applyDailyFSRSToFreeSync === 'function') {
        window.applyDailyFSRSToFreeSync(true);
        ensureHighZIndexOverlays();
        if (typeof showToast === 'function') {
            const msg = (typeof t === 'function' ? t('toastDailySyncManualDone') : '') || '已成功將正式 FSRS 等級覆蓋至自由練習臨時等級！';
            showToast(msg, 'success');
        }
        syncDailyFreeSyncUI();
        if (typeof updateUI === 'function') updateUI();
        if (typeof refreshFSRSUIBadges === 'function') refreshFSRSUIBadges();
    }
}

if (typeof window !== 'undefined') {
    window.syncDailyFreeSyncUI = syncDailyFreeSyncUI;
    window.handleManualFSRSToFreeSync = handleManualFSRSToFreeSync;
}

/**
 * 🔊📖 初始化學習語音與例句位置預設值（僅在尚未設定過時寫入，絕不覆蓋既有設定）
 */
function initStudyPreferenceDefaults() {
    if (localStorage.getItem('lzhcard_auto_audio') === null) {
        localStorage.setItem('lzhcard_auto_audio', 'true');
    }
    if (localStorage.getItem('lzhcard_show_sentence_front') === null) {
        localStorage.setItem('lzhcard_show_sentence_front', 'true');
    }
    if (localStorage.getItem('lzhcard_show_morphemes') === null) {
        localStorage.setItem('lzhcard_show_morphemes', 'true');
    }
    if (localStorage.getItem('lzhcard_floating_translator_enabled') === null) {
        localStorage.setItem('lzhcard_floating_translator_enabled', 'true');
    }
    if (localStorage.getItem('lzhcard_study_mode') === null) {
        localStorage.setItem('lzhcard_study_mode', 'fsrs');
    }
    if (typeof window !== 'undefined') {
        window.isManualFreePractice = localStorage.getItem('lzhcard_study_mode') === 'free';
    }
    Object.values(NOTIFICATION_SETTING_KEYS).forEach((key) => {
        if (localStorage.getItem(key) === null) {
            localStorage.setItem(key, 'true');
        }
    });
}

/**
 * 🌐 初始化系統語言與學習偏好預設值
 */
function initLanguageSettings() {
    if (!localStorage.getItem('lzhcard_native_lang')) {
        const detected = (typeof detectSystemUiLanguage === 'function')
            ? detectSystemUiLanguage()
            : 'en';
        localStorage.setItem('lzhcard_native_lang', detected);
        localStorage.setItem('user_native_lang', detected);
        localStorage.setItem('lzhcard_ui_lang', detected);
    } else {
        const cur = localStorage.getItem('lzhcard_native_lang');
        localStorage.setItem('user_native_lang', cur);
        localStorage.setItem('lzhcard_ui_lang', cur);
    }

    if (!localStorage.getItem('lzhcard_target_lang')) {
        const curNative = localStorage.getItem('lzhcard_native_lang') || 'zh-TW';
        localStorage.setItem('lzhcard_target_lang', curNative === 'en' ? 'zh-TW' : 'en');
    }

    initStudyPreferenceDefaults();
    syncSettingsUI();

    if (typeof updateBatchPlaceholders === 'function') {
        updateBatchPlaceholders();
    }

    if (typeof applyLanguageUI === 'function') {
        applyLanguageUI();
    }
    if (typeof syncWelcomeLangPills === 'function') {
        syncWelcomeLangPills();
    }
}

/**
 * 🗣️ 切換母語設定
 */
function handleNativeLangChange(lang) {
    localStorage.setItem('lzhcard_lang_picked_v1', 'true');
    if (typeof setAppLanguage === 'function') {
        setAppLanguage(lang);
    } else {
        localStorage.setItem('lzhcard_native_lang', lang);
        localStorage.setItem('user_native_lang', lang);
        localStorage.setItem('lzhcard_ui_lang', lang);
        syncSettingsUI();
        if (typeof applyLanguageUI === 'function') applyLanguageUI();
    }

    if (typeof showToast === 'function') showToast(t('toastNativeLangUpdated'), 'info');
    persistSettingsImmediate({ nativeLang: lang });
}

/**
 * 🎯 切換學習目標語言
 */
function handleTargetLangChange(lang) {
    localStorage.setItem('lzhcard_target_lang', lang);
    syncSettingsUI();

    if (typeof updateBatchPlaceholders === 'function') {
        updateBatchPlaceholders();
    }

    if (typeof showToast === 'function') showToast(t('toastTargetLangUpdated'), 'info');
    persistSettingsImmediate({ targetLang: lang });
}

/**
 * ✍️ 處理自訂語言變更
 */
function handleCustomLangChange(type, value) {
    const cleanValue = value.trim();
    if (type === 'native') {
        localStorage.setItem('lzhcard_custom_native', cleanValue);
        if (cleanValue && typeof translateUiWithAI === 'function') {
            translateUiWithAI(cleanValue);
        }
        persistSettingsImmediate({ customNative: cleanValue });
    } else if (type === 'target') {
        localStorage.setItem('lzhcard_custom_target', cleanValue);
        persistSettingsImmediate({ customTarget: cleanValue });
    }
}

/**
 * 🎴 切換卡片正面顯示模式 (外文 / 母語 / 雙語)
 */
function handleCardDisplayModeChange(mode) {
    localStorage.setItem('lzhcard_display_mode', mode);
    if (typeof updateUI === 'function') updateUI();
    if (typeof nextCard === 'function') nextCard();
    if (typeof showToast === 'function') showToast(t('toastDisplayModeUpdated'), 'success');
    persistSettingsImmediate({ displayMode: mode });
}

/**
 * 🔤 切換音標 / 讀音顯示位置 (正面 / 背面)
 */
function handlePhoneticPosChange(mode) {
    localStorage.setItem('lzhcard_phonetic_pos', mode);
    if (typeof updateUI === 'function') updateUI();
    if (typeof nextCard === 'function') nextCard();
    if (typeof showToast === 'function') {
        const msgKey = mode === 'back' ? 'toastPhoneticBack' : 'toastPhoneticFront';
        showToast(t(msgKey), 'info');
    }
    persistSettingsImmediate({ phoneticPos: mode });
}

/* ==========================================================================
   🔒 登入門檻與服務條款 (TOS) 控制邏輯
   ========================================================================== */

function getDetectedUiPlatform() {
    if (typeof window !== 'undefined') {
        if (window.LZHDesktopWidget && window.LZHDesktopWidget.isElectron) return 'web';
        const cap = window.Capacitor;
        if (cap) {
            const isNative = typeof cap.isNativePlatform === 'function'
                ? Boolean(cap.isNativePlatform())
                : Boolean(cap.isNative);
            if (!isNative) return 'web';
            const p = typeof cap.getPlatform === 'function' ? String(cap.getPlatform() || '').toLowerCase() : '';
            if (p === 'ios' || p === 'android') return p;
        }
    }
    return 'web';
}

function updatePlatformComplianceUI() {
    if (typeof document === 'undefined') return;
    const platform = getDetectedUiPlatform();
    const isIos = platform === 'ios';

    try {
        document.documentElement.setAttribute('data-platform', platform);
    } catch (e) {}

    const welcomeAppleBtn = document.getElementById('welcomeAppleBtn');
    if (welcomeAppleBtn) {
        welcomeAppleBtn.classList.toggle('hidden', !isIos);
    }

    const settingsAppleLoginBtn = document.getElementById('settingsAppleLoginBtn');
    if (settingsAppleLoginBtn) {
        settingsAppleLoginBtn.classList.toggle('hidden', !isIos);
    }

    const sessionKickedAppleBtn = document.getElementById('sessionKickedAppleBtn');
    if (sessionKickedAppleBtn) {
        sessionKickedAppleBtn.classList.toggle('hidden', !isIos);
    }

    const iosRestoreSlot = document.getElementById('settingsIosRestorePurchaseSlot');
    if (iosRestoreSlot) {
        iosRestoreSlot.classList.toggle('hidden', !isIos);
    }

    const iosScreenSlot = document.getElementById('settingsIosScreenTranslateConfigSlot');
    if (iosScreenSlot) {
        iosScreenSlot.classList.toggle('hidden', !isIos);
    }

    const ftTitleEl = document.getElementById('settingsFloatingTranslatorTitle');
    const ftDescEl = document.getElementById('settingsFloatingTranslatorDesc');
    if (isIos) {
        if (ftTitleEl) {
            ftTitleEl.removeAttribute('data-i18n');
            ftTitleEl.textContent = '開啟字幕識別';
        }
        if (ftDescEl) {
            ftDescEl.removeAttribute('data-i18n');
            ftDescEl.textContent = '獨立開啟或關閉螢幕字幕辨識、ReplayKit 廣播與子母畫面即時翻譯（與 App 內懸浮翻譯視窗分離控制）';
        }
    } else {
        if (ftTitleEl) {
            ftTitleEl.setAttribute('data-i18n', 'lblInAppFloating');
            ftTitleEl.textContent = (typeof t === 'function' && t('lblInAppFloating') !== 'lblInAppFloating') ? t('lblInAppFloating') : '懸浮翻譯視窗';
        }
        if (ftDescEl) {
            ftDescEl.setAttribute('data-i18n', 'descInAppFloating');
            ftDescEl.textContent = (typeof t === 'function' && t('descInAppFloating') !== 'descInAppFloating')
                ? t('descInAppFloating')
                : '統一控制跨平台懸浮翻譯視窗（網頁懸浮球 / Android 系統懸浮窗 / 電腦桌面小工具；僅儲存於本機裝置，預設關閉）';
        }
    }

    const overlayGuideBtn = document.getElementById('btnOpenOverlayGuide');
    if (overlayGuideBtn) {
        overlayGuideBtn.classList.toggle('hidden', isIos);
    }

    const desktopWidgetSlot = document.getElementById('settingsDesktopWidgetSlot');
    if (desktopWidgetSlot) {
        desktopWidgetSlot.classList.toggle('hidden', isIos);
    }

    if (typeof window.updateFloatingMasterSwitchUI === 'function') {
        window.updateFloatingMasterSwitchUI();
    }
}

function renderBlockedUsersSettingsList() {
    const slot = document.getElementById('settingsBlockedUsersSlot');
    if (!slot) return;
    const blocked = (window.userData && Array.isArray(window.userData.blockedUids))
        ? window.userData.blockedUids.filter(Boolean)
        : [];
    if (blocked.length === 0) {
        slot.innerHTML = `<div class="text-[11px] text-slate-400 py-1">目前尚未封鎖任何用戶</div>`;
        return;
    }
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    slot.innerHTML = blocked.map(uid => {
        const safeUid = esc(uid);
        const onlineInfo = (typeof window.onlineUsersMap === 'object' && window.onlineUsersMap && window.onlineUsersMap[uid]) ? window.onlineUsersMap[uid] : null;
        const label = onlineInfo?.nickname ? `${onlineInfo.nickname} (${uid.slice(0, 6)}...)` : `玩家 ${uid.slice(0, 10)}...`;
        return `
            <div class="flex items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-700/70 last:border-b-0">
                <span class="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">${esc(label)}</span>
                <button type="button" onclick="unblockUserFromSettings('${safeUid}')" class="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/40 text-slate-700 hover:text-emerald-700 dark:text-slate-200 text-[11px] font-bold transition shrink-0 cursor-pointer">
                    解除封鎖
                </button>
            </div>
        `;
    }).join('');
}

async function unblockUserFromSettings(targetUid) {
    const cleanUid = String(targetUid || '').trim();
    if (!cleanUid) return;
    if (typeof window.unblockPlayerByUid === 'function') {
        await window.unblockPlayerByUid(cleanUid);
    } else if (window.userData && Array.isArray(window.userData.blockedUids)) {
        window.userData.blockedUids = window.userData.blockedUids.filter(u => u !== cleanUid);
        if (typeof saveUserData === 'function') await saveUserData();
    }
    renderBlockedUsersSettingsList();
}

if (typeof window !== 'undefined') {
    window.updatePlatformComplianceUI = updatePlatformComplianceUI;
    if (typeof updateSettingsApiModeBadge === 'function') {
        window.updateSettingsApiModeBadge = updateSettingsApiModeBadge;
    }
    window.renderBlockedUsersSettingsList = renderBlockedUsersSettingsList;
    window.unblockUserFromSettings = unblockUserFromSettings;
}

function toggleAuthButtons() {
    const isChecked = document.getElementById('tosCheckbox')?.checked || false;
    const googleBtn = document.getElementById('welcomeGoogleBtn');
    const appleBtn = document.getElementById('welcomeAppleBtn');
    const guestBtn = document.getElementById('welcomeGuestBtn');
    const isIos = getDetectedUiPlatform() === 'ios';

    if (googleBtn) {
        googleBtn.disabled = !isChecked;
        if (isChecked) {
            googleBtn.className = "w-full min-h-[44px] py-3 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition border border-slate-300 dark:border-slate-600 shadow-sm cursor-pointer";
        } else {
            googleBtn.className = "w-full min-h-[44px] py-3 bg-slate-200 dark:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-not-allowed opacity-60";
        }
    }

    if (appleBtn) {
        appleBtn.disabled = !isChecked;
        const hiddenClass = isIos ? '' : 'hidden ';
        if (isChecked) {
            appleBtn.className = `${hiddenClass}w-full min-h-[44px] py-3 bg-slate-900 hover:bg-black text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition border border-slate-800 shadow-sm cursor-pointer`;
        } else {
            appleBtn.className = `${hiddenClass}w-full min-h-[44px] py-3 bg-slate-200 dark:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-not-allowed opacity-60`;
        }
    }

    if (guestBtn) {
        guestBtn.disabled = !isChecked;
        if (isChecked) {
            guestBtn.className = "w-full min-h-[44px] py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition shadow-sm cursor-pointer";
        } else {
            guestBtn.className = "w-full min-h-[44px] py-3 bg-slate-200 dark:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-not-allowed opacity-60";
        }
    }
}

async function handleWelcomeGoogleLogin() {
    const isChecked = document.getElementById('tosCheckbox')?.checked;
    if (!isChecked) {
        if (typeof showToast === 'function') showToast('請先勾選同意服務與隱私條款！', 'warning');
        return;
    }
    localStorage.setItem('lzhcard_tos_accepted', 'true');
    if (typeof loginWithGoogle === 'function') {
        const user = await loginWithGoogle();
        const activeUser = user || (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser);
        if (activeUser && typeof closeWelcomeModal === 'function') {
            closeWelcomeModal();
        }
    }
}

async function handleWelcomeAppleLogin() {
    const isChecked = document.getElementById('tosCheckbox')?.checked;
    if (!isChecked) {
        if (typeof showToast === 'function') showToast('請先勾選同意服務與隱私條款！', 'warning');
        return;
    }
    localStorage.setItem('lzhcard_tos_accepted', 'true');
    if (typeof loginWithApple === 'function') {
        const user = await loginWithApple();
        const activeUser = user || (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser);
        if (activeUser && typeof closeWelcomeModal === 'function') {
            closeWelcomeModal();
        }
    }
}

if (typeof window !== 'undefined') {
    window.handleWelcomeGoogleLogin = handleWelcomeGoogleLogin;
    window.handleWelcomeAppleLogin = handleWelcomeAppleLogin;
}

function handleWelcomeGuestLogin() {
    const isChecked = document.getElementById('tosCheckbox')?.checked;
    if (!isChecked) {
        if (typeof showToast === 'function') showToast('請先勾選同意服務與隱私條款！', 'warning');
        return;
    }
    if (typeof StorageEngine !== 'undefined' && typeof StorageEngine.resetGuestToDefaultSettings === 'function') {
        StorageEngine.resetGuestToDefaultSettings({ resetGuestOnboarding: true, syncUI: true });
    }
    localStorage.setItem('lzhcard_tos_accepted', 'true');
    localStorage.setItem('lzhcard_guest_mode', 'true');

    if (window.userData) {
        window.userData.username = '訪客玩家';
        window.userData.role = 'user';
        window.userData.settings = {};
        if (typeof saveUserData === 'function') saveUserData();
    }

    // 1. 關閉歡迎與條款彈窗
    closeWelcomeModal();

    // 1.5 為初次進入的訪客立刻準備預設 100 單字字庫（依目標語言與母語）
    if (window.LZHStarterAndHandover && typeof window.LZHStarterAndHandover.ensureStarter100ForCurrentScope === 'function') {
        window.LZHStarterAndHandover.ensureStarter100ForCurrentScope({ isBrandNewAccount: false }).catch(() => {});
    }

    // 2. 訪客登入採預設設定，直接檢查並開啟新手設定彈窗
    checkAndOpenOnboardingModal();

    if (typeof showToast === 'function') {
        const curLang = (typeof getCurrentLanguage === 'function') ? getCurrentLanguage() : 'zh-TW';
        const guestMsg = curLang === 'en'
            ? 'Entered as Guest!'
            : (curLang === 'ja' ? 'ゲストとしてログインしました！' : '已以訪客身份進入系統！');
        showToast(guestMsg, 'success');
    }
}

let _firstLaunchPickedLang = null;

function syncFirstLaunchLangModalUI(langCode) {
    const lang = langCode || (typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'en');
    _firstLaunchPickedLang = lang;

    const detected = (typeof detectSystemUiLanguage === 'function') ? detectSystemUiLanguage() : 'en';
    const titleEl = document.getElementById('firstLaunchLangTitle');
    const badgeEl = document.getElementById('firstLaunchAutoBadge');
    const continueLabel = document.getElementById('firstLaunchLangContinueLabel');

    const titleMap = { 'zh-TW': '選擇介面語言', en: 'Choose Your Language', ja: '言語を選択してください' };
    const continueMap = { 'zh-TW': '繼續前往登入', en: 'Continue', ja: '次へ進む' };
    const detectedNameMap = { 'zh-TW': '繁體中文', en: 'English', ja: '日本語' };
    const badgeMap = {
        'zh-TW': `✨ 已自動偵測系統語言：${detectedNameMap[detected] || 'English'}`,
        en: `✨ Auto-detected system language: ${detectedNameMap[detected] || 'English'}`,
        ja: `✨ システム言語を自動検出：${detectedNameMap[detected] || 'English'}`
    };

    if (titleEl) titleEl.textContent = titleMap[lang] || titleMap.en;
    if (continueLabel) continueLabel.textContent = continueMap[lang] || continueMap.en;
    if (badgeEl) badgeEl.textContent = badgeMap[lang] || badgeMap.en;

    document.querySelectorAll('[data-first-lang]').forEach((btn) => {
        const code = btn.getAttribute('data-first-lang');
        const active = code === lang;
        btn.classList.toggle('border-[#007AFF]', active);
        btn.classList.toggle('bg-[#007AFF]/10', active);
        btn.classList.toggle('border-slate-200', !active);
        btn.classList.toggle('dark:border-slate-700', !active);
        const chk = btn.querySelector('[data-first-lang-check]');
        if (chk) {
            chk.className = active
                ? 'w-5 h-5 rounded-full bg-[#007AFF] border-2 border-[#007AFF] flex items-center justify-center text-[10px] text-white font-black'
                : 'w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 flex items-center justify-center text-[10px] text-white';
            chk.textContent = active ? '✓' : '';
        }
    });
}

function openFirstLaunchLangModal() {
    const initialLang = (typeof detectSystemUiLanguage === 'function')
        ? detectSystemUiLanguage()
        : (typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'en');
    if (typeof setAppLanguage === 'function') {
        setAppLanguage(initialLang);
    }
    syncFirstLaunchLangModalUI(initialLang);
    const modal = document.getElementById('firstLaunchLangModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeFirstLaunchLangModal() {
    const modal = document.getElementById('firstLaunchLangModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function selectFirstLaunchLang(lang) {
    if (typeof setAppLanguage === 'function') {
        setAppLanguage(lang);
    } else {
        localStorage.setItem('lzhcard_native_lang', lang);
        localStorage.setItem('user_native_lang', lang);
        localStorage.setItem('lzhcard_ui_lang', lang);
        if (typeof applyLanguageUI === 'function') applyLanguageUI();
    }
    syncFirstLaunchLangModalUI(lang);
}

function confirmFirstLaunchLang() {
    const lang = _firstLaunchPickedLang || (typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'en');
    try {
        localStorage.setItem('lzhcard_lang_picked_v1', 'true');
        if (!localStorage.getItem('lzhcard_target_lang')) {
            localStorage.setItem('lzhcard_target_lang', lang === 'en' ? 'zh-TW' : 'en');
        }
    } catch (e) {}
    if (typeof setAppLanguage === 'function') {
        setAppLanguage(lang);
    }
    closeFirstLaunchLangModal();
    openWelcomeModal({ skipLangPicker: true });
}

function syncWelcomeLangPills() {
    const cur = (typeof getCurrentLanguage === 'function') ? getCurrentLanguage() : 'zh-TW';
    document.querySelectorAll('[data-welcome-lang]').forEach((btn) => {
        const active = btn.getAttribute('data-welcome-lang') === cur;
        btn.className = active
            ? 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#007AFF] text-white shadow-2xs transition cursor-pointer'
            : 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition cursor-pointer';
    });
}

function switchWelcomeModalLang(lang) {
    try { localStorage.setItem('lzhcard_lang_picked_v1', 'true'); } catch (e) {}
    if (typeof setAppLanguage === 'function') {
        setAppLanguage(lang);
    } else {
        handleNativeLangChange(lang);
    }
    syncWelcomeLangPills();
}

function closeWelcomeModal() {
    closeFirstLaunchLangModal();
    const modal = document.getElementById('welcomeModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function openWelcomeModal(options = {}) {
    const langPicked = localStorage.getItem('lzhcard_lang_picked_v1') === 'true';
    const tosAccepted = localStorage.getItem('lzhcard_tos_accepted') === 'true';
    const skipPicker = Boolean(options && options.skipLangPicker);

    if (!langPicked && !tosAccepted && !skipPicker) {
        openFirstLaunchLangModal();
        return;
    }

    if (typeof applyLanguageUI === 'function') applyLanguageUI();
    syncWelcomeLangPills();
    updatePlatformComplianceUI();
    toggleAuthButtons();
    const modal = document.getElementById('welcomeModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

if (typeof window !== 'undefined') {
    window.openFirstLaunchLangModal = openFirstLaunchLangModal;
    window.closeFirstLaunchLangModal = closeFirstLaunchLangModal;
    window.selectFirstLaunchLang = selectFirstLaunchLang;
    window.confirmFirstLaunchLang = confirmFirstLaunchLang;
    window.syncWelcomeLangPills = syncWelcomeLangPills;
    window.switchWelcomeModalLang = switchWelcomeModalLang;
}

function checkAuthAndTosState() {
    // Firebase 啟用時由 firebase.js 單一 onAuthStateChanged 統一控制，避免雙重監聽與過期閉包競態
    if (typeof firebase !== 'undefined' && firebase.auth) {
        updatePlatformComplianceUI();
        return;
    }
    const tosAccepted = localStorage.getItem('lzhcard_tos_accepted') === 'true';
    const isGuest = localStorage.getItem('lzhcard_guest_mode') === 'true';
    updatePlatformComplianceUI();
    if (isGuest && tosAccepted) {
        closeWelcomeModal();
    } else {
        openWelcomeModal();
    }
}

bindHighZIndexToastWrapper();

document.addEventListener('DOMContentLoaded', () => {
    ensureHighZIndexOverlays();
    bindHighZIndexToastWrapper();
    initLanguageSettings();
    updatePlatformComplianceUI();

    const preference = localStorage.getItem('theme_preference') || 'system';
    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect) themeSelect.value = preference;
    applyTheme(preference);

    syncSettingsUI();
    checkAuthAndTosState();
});

/**
 * 🚀 檢查是否已完成新手設定，若未完成則自動開啟設定彈窗
 */
function checkAndOpenOnboardingModal() {
    const onboardingCompleted = (typeof hasSeenOnboardingSetup === 'function')
        ? hasSeenOnboardingSetup()
        : (localStorage.getItem('lzhcard_onboarding_completed') === 'true');
    const onboardingV2Done = (typeof hasSeenOnboardingTour === 'function')
        ? hasSeenOnboardingTour()
        : (localStorage.getItem('lzhcard_onboarding_v2_done') === 'true');

    if (!onboardingCompleted) {
        if (typeof startOnboardingFlow === 'function') {
            startOnboardingFlow();
        } else {
            const setupModal = document.getElementById('onboardingSetupModal');
            if (setupModal) {
                setupModal.classList.remove('hidden');
                setupModal.classList.add('flex');
                if (typeof markOnboardingSetupSeen === 'function') markOnboardingSetupSeen(true);
                else localStorage.setItem('lzhcard_onboarding_completed', 'true');
            }
        }
    } else if (!onboardingV2Done && typeof OnboardingTour !== 'undefined' && typeof OnboardingTour.start === 'function') {
        OnboardingTour.start();
    } else if (typeof StartupDeepLinkQueue !== 'undefined' && typeof StartupDeepLinkQueue.processWhenReady === 'function') {
        StartupDeepLinkQueue.processWhenReady();
    }
}

window.addEventListener('lzh:state-updated', () => {
    if (typeof syncDailyFreeSyncUI === 'function') {
        syncDailyFreeSyncUI();
    }
    if (typeof renderBlockedUsersSettingsList === 'function') {
        renderBlockedUsersSettingsList();
    }
});

/**
 * 同步電腦啟動器下載卡片的版本徽章與最新下載連結（讀取 data/launcher-manifest.json）
 */
async function syncPcLauncherDownloadCard() {
    const dlBtn = document.getElementById('btnDownloadPcLauncher');
    const relBtn = document.getElementById('btnPcLauncherReleases');
    const verBadge = document.getElementById('pcLauncherVersionBadge');
    if (!dlBtn && !verBadge) return;
    try {
        const res = await fetch('data/launcher-manifest.json?t=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) return;
        const manifest = await res.json();
        const launcher = manifest && manifest.launcher;
        if (!launcher) return;
        if (verBadge && launcher.version) {
            verBadge.textContent = 'v' + String(launcher.version).replace(/^v/i, '');
        }
        if (dlBtn && launcher.setupUrl) {
            dlBtn.href = launcher.setupUrl;
        }
        if (relBtn && launcher.releasesPageUrl) {
            relBtn.href = launcher.releasesPageUrl;
        }
    } catch (_) {
        // 離線或讀取失敗時沿用 HTML 預設 GitHub Releases 最新連結
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', syncPcLauncherDownloadCard, { once: true });
    } else {
        syncPcLauncherDownloadCard();
    }
}

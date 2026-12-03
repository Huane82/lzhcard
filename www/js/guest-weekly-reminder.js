/**
 * LZHCard v15.5.0 - 訪客每週雙軌登入提醒系統 (js/guest-weekly-reminder.js)
 * - 符合 Apple App Store Guideline 5.1.1：非強制阻斷，提供明確「下週再提醒」按鈕
 * - 軌道 1：App 內每 7 天一次提醒彈窗（顯示目前本機單字數、提醒刪除 App 會遺失資料並說明登入可自動繼承備份）
 * - 軌道 2：iOS / Android Capacitor LocalNotifications 每週固定提醒（id: 15009，登入後自動取消）
 * - 完整支援繁體中文 (zh-TW) / English (en) / 日本語 (ja)
 */
(function (global) {
    'use strict';

    const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
    const NOTIF_ID = 15009;
    const LS_FIRST_SEEN = 'lzhcard_guest_first_seen_at';
    const LS_LAST_REMIND = 'lzhcard_guest_last_login_remind_at';
    const LS_NOTIF_LANG = 'lzhcard_guest_weekly_notif_lang';
    const MODAL_ID = 'lzhGuestWeeklyLoginModal';

    const COPY = {
        'zh-TW': {
            badge: '每週安全備份提醒',
            title: '別讓辛苦背過的單字不見了！',
            body: '您目前正以訪客模式學習，本機已累積 {count} 個單字與記憶排程。訪客資料僅儲存在這台裝置，若刪除軟體或更換手機將會遺失；登入帳號即可自動繼承字庫並免費同步至雲端！',
            appleBtn: '使用 Apple 登入並備份',
            googleBtn: '立即登入並雲端備份',
            laterBtn: '下週再提醒我',
            notifTitle: '🦊 小狐提醒：記得登入備份你的單字本！',
            notifBody: '你已在訪客模式學習一段時間，登入帳號即可免費自動繼承並雲端備份所有單字紀錄。'
        },
        en: {
            badge: 'Weekly Backup Reminder',
            title: 'Keep Your Vocabulary Safe in the Cloud',
            body: 'You are currently learning as a Guest with {count} words saved on this device only. Removing the app or switching devices will erase local progress. Sign in now to automatically inherit and back up your decks for free!',
            appleBtn: 'Sign in with Apple & Back Up',
            googleBtn: 'Sign In & Back Up Now',
            laterBtn: 'Remind Me Next Week',
            notifTitle: '🦊 Kohaku: Back up your vocabulary decks!',
            notifBody: 'You have been studying in Guest mode. Sign in to safely inherit and sync your progress to the cloud.'
        },
        ja: {
            badge: '週次バックアップのお知らせ',
            title: '大切な単語帳データを守りましょう！',
            body: '現在ゲストモードで学習中です（端末内に {count} 語を保存中）。ゲストデータはこの端末のみに保存され、アプリ削除で消えてしまいます。ログインすると今の単語帳をそのまま引き継いでクラウド保存できます！',
            appleBtn: 'Apple でログインして保存',
            googleBtn: '今すぐログインして保存',
            laterBtn: '来週また通知する',
            notifTitle: '🦊 こはくより：単語帳をバックアップしよう！',
            notifBody: 'ゲストモードで学習中です。ログインすると今の単語データをそのままクラウドへ安全に引き継げます。'
        }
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

    function tr(key, params = {}) {
        const lang = getLang();
        const dict = COPY[lang] || COPY['zh-TW'];
        let text = dict[key] || COPY['zh-TW'][key] || key;
        Object.keys(params || {}).forEach((k) => {
            text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(params[k]));
        });
        return text;
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function isGuestSession() {
        try {
            if (typeof global.isGuestUser === 'function') return Boolean(global.isGuestUser());
            const u = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
            if (u && !u.isAnonymous) return false;
            return localStorage.getItem('lzhcard_guest_mode') === 'true';
        } catch (_) {
            return false;
        }
    }

    function hasBlockingOverlayVisible() {
        if (typeof document === 'undefined') return true;
        const blockers = [
            'firstLaunchLangModal',
            'welcomeModal',
            'onboardingSetupModal',
            'lzhGuestHandoverModal',
            'banNoticeModal'
        ];
        return blockers.some((id) => {
            const el = document.getElementById(id);
            return el && !el.classList.contains('hidden');
        });
    }

    function getLocalWordCount() {
        try {
            if (Array.isArray(global.wordList)) return global.wordList.length;
            const raw = localStorage.getItem('lzhcard_words');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed.length;
            }
        } catch (_) {}
        return 0;
    }

    function ensureGuestFirstSeen(now = Date.now()) {
        try {
            let firstSeen = Number(localStorage.getItem(LS_FIRST_SEEN)) || 0;
            if (firstSeen <= 0) {
                firstSeen = now;
                localStorage.setItem(LS_FIRST_SEEN, String(firstSeen));
            }
            return firstSeen;
        } catch (_) {
            return now;
        }
    }

    function isDue(now = Date.now()) {
        if (!isGuestSession()) return false;
        const firstSeen = ensureGuestFirstSeen(now);
        let lastRemind = 0;
        try {
            lastRemind = Number(localStorage.getItem(LS_LAST_REMIND)) || 0;
        } catch (_) {}
        const anchor = Math.max(firstSeen, lastRemind);
        return (now - anchor) >= WEEK_MS;
    }

    function markReminded(now = Date.now()) {
        try {
            localStorage.setItem(LS_LAST_REMIND, String(now));
        } catch (_) {}
    }

    function closeModal() {
        if (typeof document === 'undefined') return;
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    function dismissForWeek(now = Date.now()) {
        markReminded(now);
        closeModal();
    }

    function ensureModalElement() {
        if (typeof document === 'undefined' || !document.body) return null;
        let modal = document.getElementById(MODAL_ID);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = MODAL_ID;
            modal.className = 'hidden fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-xs items-center justify-center p-4 lzh-safe-modal';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.onclick = (ev) => {
                if (ev.target === modal) dismissForWeek();
            };
            document.body.appendChild(modal);
        }
        return modal;
    }

    function showModal() {
        const modal = ensureModalElement();
        if (!modal) return false;

        const count = getLocalWordCount();
        const isIos = typeof global.getPaymentPlatform === 'function' && global.getPaymentPlatform() === 'ios';

        modal.innerHTML = `
            <div class="bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-slate-100 rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-4 animate-in fade-in zoom-in-95 duration-200">
                <div class="flex items-start justify-between gap-3">
                    <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-2xl flex items-center justify-center shrink-0 shadow-2xs">🦊</div>
                        <div>
                            <span class="inline-block px-2 py-0.5 rounded-full bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 text-[10px] font-extrabold">${escapeHtml(tr('badge'))}</span>
                            <h3 class="font-black text-base text-slate-900 dark:text-white mt-0.5 leading-snug">${escapeHtml(tr('title'))}</h3>
                        </div>
                    </div>
                    <button type="button" id="lzhGuestWeeklyCloseX" class="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 flex items-center justify-center cursor-pointer shrink-0" aria-label="Close">
                        <i class="fa-solid fa-xmark text-sm"></i>
                    </button>
                </div>

                <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    ${escapeHtml(tr('body', { count }))}
                </p>

                <div class="space-y-2 pt-1">
                    ${isIos ? `
                        <button type="button" id="lzhGuestWeeklyAppleBtn" class="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-slate-900 hover:bg-black text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition shadow-sm">
                            <i class="fa-brands fa-apple text-sm"></i>
                            <span>${escapeHtml(tr('appleBtn'))}</span>
                        </button>
                    ` : ''}
                    <button type="button" id="lzhGuestWeeklyGoogleBtn" class="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition shadow-sm">
                        <i class="fa-solid fa-cloud-arrow-up text-xs"></i>
                        <span>${escapeHtml(tr('googleBtn'))}</span>
                    </button>
                    <button type="button" id="lzhGuestWeeklyLaterBtn" class="w-full min-h-[42px] py-2 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer transition">
                        ${escapeHtml(tr('laterBtn'))}
                    </button>
                </div>
            </div>
        `;

        const xBtn = document.getElementById('lzhGuestWeeklyCloseX');
        const laterBtn = document.getElementById('lzhGuestWeeklyLaterBtn');
        const googleBtn = document.getElementById('lzhGuestWeeklyGoogleBtn');
        const appleBtn = document.getElementById('lzhGuestWeeklyAppleBtn');

        if (xBtn) xBtn.onclick = () => dismissForWeek();
        if (laterBtn) laterBtn.onclick = () => dismissForWeek();
        if (googleBtn) {
            googleBtn.onclick = () => {
                markReminded();
                closeModal();
                if (typeof global.loginWithGoogle === 'function') global.loginWithGoogle();
            };
        }
        if (appleBtn) {
            appleBtn.onclick = () => {
                markReminded();
                closeModal();
                if (typeof global.loginWithApple === 'function') global.loginWithApple();
            };
        }

        modal.classList.remove('hidden');
        modal.classList.add('flex');
        markReminded();
        return true;
    }

    async function syncWeeklyLocalNotification() {
        try {
            const plugins = global.Capacitor && global.Capacitor.Plugins;
            const ln = plugins && plugins.LocalNotifications;
            if (!ln) return false;

            if (!isGuestSession()) {
                await ln.cancel({ notifications: [{ id: NOTIF_ID }] }).catch(() => {});
                try { localStorage.removeItem(LS_NOTIF_LANG); } catch (_) {}
                return true;
            }

            if (typeof ln.checkPermissions === 'function') {
                const perm = await ln.checkPermissions().catch(() => ({ display: 'denied' }));
                if (!perm || perm.display !== 'granted') return false;
            }

            const lang = getLang();
            const prevLang = localStorage.getItem(LS_NOTIF_LANG) || '';
            if (prevLang === lang) return true;

            const compNotif = (global.LZHCompanion && typeof global.LZHCompanion.getNotificationIconInfo === 'function')
                ? global.LZHCompanion.getNotificationIconInfo()
                : { androidSmallIcon: 'ic_stat_lzhcard', androidLargeIcon: 'companion_kohaku' };
            await ln.cancel({ notifications: [{ id: NOTIF_ID }] }).catch(() => {});
            await ln.schedule({
                notifications: [{
                    id: NOTIF_ID,
                    title: tr('notifTitle'),
                    body: tr('notifBody'),
                    smallIcon: compNotif.androidSmallIcon || 'ic_stat_lzhcard',
                    largeIcon: compNotif.androidLargeIcon || 'companion_kohaku',
                    schedule: {
                        at: new Date(Date.now() + WEEK_MS),
                        repeats: true,
                        every: 'week',
                        allowWhileIdle: true
                    }
                }]
            });
            try { localStorage.setItem(LS_NOTIF_LANG, lang); } catch (_) {}
            return true;
        } catch (_) {
            return false;
        }
    }

    function checkNow(options = {}) {
        const now = Number(options.now) || Date.now();
        if (!isGuestSession()) {
            closeModal();
            syncWeeklyLocalNotification();
            return false;
        }
        ensureGuestFirstSeen(now);
        syncWeeklyLocalNotification();

        if (!options.force && hasBlockingOverlayVisible()) {
            return false;
        }
        if (options.force || isDue(now)) {
            return showModal();
        }
        return false;
    }

    function init() {
        // 延遲檢查避免干擾初次啟動語言選擇與登入歡迎頁
        setTimeout(() => checkNow(), 2600);

        if (typeof global.addEventListener === 'function') {
            global.addEventListener('lzh:state-updated', () => {
                if (!isGuestSession()) {
                    closeModal();
                    syncWeeklyLocalNotification();
                } else {
                    ensureGuestFirstSeen();
                    syncWeeklyLocalNotification();
                }
            });
            global.addEventListener('lzh:language-changed', () => {
                syncWeeklyLocalNotification();
                const el = document.getElementById(MODAL_ID);
                if (el && !el.classList.contains('hidden')) {
                    showModal();
                }
            });
        }

        let retries = 0;
        const hookAuth = () => {
            if (typeof firebase !== 'undefined' && firebase.auth && typeof firebase.auth().onAuthStateChanged === 'function') {
                firebase.auth().onAuthStateChanged((user) => {
                    if (user && !user.isAnonymous) {
                        closeModal();
                        syncWeeklyLocalNotification();
                    }
                });
                return;
            }
            if (retries < 12) {
                retries += 1;
                setTimeout(hookAuth, 500);
            }
        };
        hookAuth();
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }

    const LZHGuestReminder = {
        WEEK_MS,
        NOTIF_ID,
        isDue,
        checkNow,
        showModal,
        closeModal,
        dismissForWeek,
        syncWeeklyLocalNotification
    };

    global.LZHGuestReminder = LZHGuestReminder;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = LZHGuestReminder;
    }
})(typeof window !== 'undefined' ? window : globalThis);

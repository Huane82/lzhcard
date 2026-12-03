/**
 * LZHCard - 隱藏式管理員控制台與帳號封鎖/申訴中心 (js/admin-console.js)
 * 1. 管理員點擊左上角 Logo 三次召喚 Admin Console（玩家查詢/編輯、金幣/會員/額度/排位/外觀、Ban 帳號、申訴審核、賽季重置/排程）
 * 2. 遭封鎖帳號於登入及任何系統操作被攔截時顯示不可關閉之封鎖說明視窗，附即時倒數與申訴表單
 */
(function (global) {
    'use strict';

    const DEFAULT_WORKER_BASE = (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE)
        ? global.LZH_API_BASE.replace(/\/+$/, '')
        : 'https://lzhcard-server.tailee5605.ts.net';
    const RANK_TIER_OPTIONS = [
        '青銅 III',
        '青銅 II',
        '青銅 I',
        '白銀',
        '黃金',
        '白金',
        '鑽石',
        '傳說宗師'
    ];
    const MEMBERSHIP_TIER_OPTIONS = [
        { value: 'free', label: '免費方案 (Free)' },
        { value: 'supporter_30', label: 'Starter 入門會員 (NT$ 30)' },
        { value: 'supporter_90', label: 'Plus 進階會員 (NT$ 90)' },
        { value: 'supporter_180', label: 'Pro 至尊會員 (NT$ 180)' }
    ];

    let activeTab = 'players'; // 'players' | 'appeals' | 'season'
    let allPlayersList = [];
    let playersList = [];
    let playerSearchQuery = '';
    let playerSortBy = 'newest';
    let playersLoadError = '';
    let lastFirebaseSyncInfo = null;
    let selectedPlayer = null;
    let appealsList = [];
    let appealsLoadError = '';
    let adminAnnouncementsList = [];
    let isLoadingAnnouncements = false;
    let adminTelemetrySummary = null;
    let isLoadingTelemetry = false;
    let adminReferralsList = [];
    let adminReferralsSummary = null;
    let adminReferralsError = '';
    let isLoadingReferrals = false;
    let selectedReferralDetail = null;
    let isLoadingReferralDetail = false;
    let seasonState = {
        seasonNumber: 1,
        lastResetAt: 0,
        nextScheduledResetAt: 0,
        autoResetEnabled: false
    };
    let isLoadingPlayers = false;
    let isLoadingAppeals = false;
    let banCountdownTimer = null;
    let activeBanState = null;

    // v15.8.0 遠端中控狀態（Tailscale HTTPS 加密直連本機橋接器・全量對話與全模型思考深度）
    const REMOTE_LS_URL = 'lzh_remote_bridge_url';
    const REMOTE_LS_TOKEN = 'lzh_remote_bridge_token';
    const REMOTE_LS_MODEL_PREF = 'lzh_remote_bridge_model_pref';
    const OFFICIAL_REMOTE_CONTROL_URL = 'https://antigravity.google.com/';
    const DEFAULT_REMOTE_MODELS = [
        { family: 'gemini-4-neon', label: 'Gemini 4 Neon', provider: 'Google', efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'xhigh', recommended: true },
        { family: 'gemini-4-carbon', label: 'Gemini 4 Carbon', provider: 'Google', efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'high' },
        { family: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', provider: 'Google', efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'medium' },
        { family: 'claude-opus-5-5', label: 'Claude Opus 5.5', provider: 'Anthropic', efforts: ['low', 'medium', 'high'], defaultEffort: 'high' },
        { family: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', provider: 'Anthropic', efforts: ['low', 'medium', 'high'], defaultEffort: 'high' },
        { family: 'pro', label: 'Auto Pro (官方層級別名)', provider: 'Antigravity', efforts: [], defaultEffort: '' },
        { family: 'flash', label: 'Auto Flash (官方層級別名)', provider: 'Antigravity', efforts: [], defaultEffort: '' },
        { family: 'flash_lite', label: 'Auto Flash Lite (官方層級別名)', provider: 'Antigravity', efforts: [], defaultEffort: '' }
    ];

    function loadSavedRemoteModelPref() {
        try {
            const raw = localStorage.getItem(REMOTE_LS_MODEL_PREF);
            if (raw) {
                const p = JSON.parse(raw);
                if (p && typeof p.family === 'string') {
                    return {
                        family: p.family || 'gemini-4-neon',
                        effort: typeof p.effort === 'string' ? p.effort : 'xhigh',
                        customId: typeof p.customId === 'string' ? p.customId : ''
                    };
                }
            }
        } catch (_) {}
        return { family: 'gemini-4-neon', effort: 'xhigh', customId: '' };
    }

    function saveRemoteModelPref(pref) {
        try {
            localStorage.setItem(REMOTE_LS_MODEL_PREF, JSON.stringify(pref));
        } catch (_) {}
    }

    let remoteStatus = null;
    let remoteStatusError = '';
    let isLoadingRemoteStatus = false;
    let remoteConversations = [];
    let remoteConvCounts = { all: 0, running: 0, pinned: 0, starred: 0, archived: 0, total: 0 };
    let remoteConvFilter = 'all'; // 'all' | 'running' | 'pinned' | 'starred' | 'archived'
    let remoteConvSearch = '';
    let isLoadingRemoteConvs = false;
    let selectedRemoteConvId = '';
    let selectedRemoteConvData = null;
    let isLoadingRemoteConvDetail = false;
    let isLoadingOlderRemoteMsgs = false;
    let remoteDetailSubTab = 'timeline'; // 'timeline' | 'artifacts'
    let remoteArtifactPreview = null; // { relPath, name, kind, content?, blobUrl?, loading?, error? }
    let remoteContinueMode = true; // true = continue selected conversation context, false = fresh new conversation
    let remotePromptDraft = '';
    let remoteTitleDraft = '';
    let remoteSendingPrompt = false;
    let remoteBuildDraft = {
        targetEnv: 'prod',
        ios: true,
        android: true,
        windows: true,
        autoPush: true,
        deployHosting: false,
        commitMessage: ''
    };
    let remoteBuildJob = null;
    let remoteBuildLogs = [];
    let remoteBuildLogOffset = 0;
    let remoteBuildPollTimer = null;
    let remoteConvPollTimer = null;
    let remoteModelPref = loadSavedRemoteModelPref();
    let lastRemoteHealthAlertSig = '';

    function getAdminUiLang() {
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

    function trRem(zh, en, ja) {
        const l = getAdminUiLang();
        if (l === 'ja') return ja || en || zh;
        if (l === 'en') return en || zh;
        return zh;
    }

    function stopRemotePolling() {
        if (remoteBuildPollTimer) { clearInterval(remoteBuildPollTimer); remoteBuildPollTimer = null; }
        if (remoteConvPollTimer) { clearInterval(remoteConvPollTimer); remoteConvPollTimer = null; }
        revokeRemoteArtifactBlob();
        remoteArtifactPreview = null;
    }

    function getWorkerBase() {
        return (typeof global.SHARED_BACKEND_URL === 'string' && global.SHARED_BACKEND_URL)
            ? global.SHARED_BACKEND_URL.replace(/\/+$/, '')
            : DEFAULT_WORKER_BASE;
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

    function toast(msg, type = 'info') {
        if (typeof global.showToast === 'function') {
            global.showToast(msg, type);
        }
    }

    function isCurrentUserAdmin() {
        if (global.LZHEntitlements && typeof global.LZHEntitlements.isAdmin === 'function') {
            return Boolean(global.LZHEntitlements.isAdmin(global.userData));
        }
        const u = global.userData;
        return Boolean(u && (u.role === 'admin' || u.isAdmin === true));
    }

    async function getFirebaseToken(forceRefresh = false) {
        try {
            if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
                return await firebase.auth().currentUser.getIdToken(forceRefresh);
            }
        } catch (e) {}
        try {
            if (global.LzhApi && typeof global.LzhApi.getAccessToken === 'function') {
                return global.LzhApi.getAccessToken() || '';
            }
        } catch (e) {}
        return '';
    }

    async function adminApiFetch(path, options = {}) {
        let token = await getFirebaseToken(false);
        if (!token) {
            throw new Error('請先登入管理員帳號');
        }

        const executeRequest = async (authToken) => {
            const headers = {
                ...(options.headers || {}),
                Authorization: `Bearer ${authToken}`
            };
            if (options.body && !headers['Content-Type']) {
                headers['Content-Type'] = 'application/json';
            }
            return await fetch(`${getWorkerBase()}${path}`, {
                method: options.method || 'GET',
                headers,
                body: options.body ? JSON.stringify(options.body) : undefined
            });
        };

        let res = await executeRequest(token);
        if (res.status === 401) {
            const refreshed = await getFirebaseToken(true);
            if (refreshed && refreshed !== token) {
                res = await executeRequest(refreshed);
            }
        }

        let data = {};
        try {
            data = await res.json();
        } catch (e) {}
        if (!res.ok || data.ok === false) {
            throw new Error(data.error || `管理員 API 請求失敗 (HTTP ${res.status})`);
        }
        return data;
    }

    function formatDateTime(ms) {
        const n = Number(ms) || 0;
        if (n <= 0) return '—';
        try {
            const d = new Date(n);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            const hh = String(d.getHours()).padStart(2, '0');
            const mm = String(d.getMinutes()).padStart(2, '0');
            return `${y}/${m}/${day} ${hh}:${mm}`;
        } catch (e) {
            return '—';
        }
    }

    function formatCountdown(msRemaining) {
        const ms = Math.max(0, Number(msRemaining) || 0);
        if (ms <= 0) return '00:00:00';
        const totalSec = Math.floor(ms / 1000);
        const days = Math.floor(totalSec / 86400);
        const hrs = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        const hms = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        return days > 0 ? `${days} 天 ${hms}` : hms;
    }

    function getCatalogCosmetics() {
        const cat = global.PROFILE_COSMETIC_CATALOG || { frames: [], banners: [], titles: [] };
        return {
            frames: Array.isArray(cat.frames) ? cat.frames : [],
            banners: Array.isArray(cat.banners) ? cat.banners : [],
            titles: Array.isArray(cat.titles) ? cat.titles : []
        };
    }

    /* ======================================================================
       1. 管理員控制台 (#adminConsoleModal)
       ====================================================================== */

    async function openAdminConsole() {
        if (!isCurrentUserAdmin()) {
            return false;
        }
        const modal = document.getElementById('adminConsoleModal');
        if (!modal) return false;

        activeTab = 'players';
        selectedPlayer = null;
        playerSearchQuery = '';
        playerSortBy = 'newest';
        playersLoadError = '';

        modal.classList.remove('hidden');
        modal.classList.add('flex');

        renderAdminTabs();
        await Promise.all([
            fetchPlayersList({ resetFilter: true, forceSync: true }),
            fetchSeasonState()
        ]);
        renderAdminBody();
        return true;
    }

    function closeAdminConsole() {
        stopRemotePolling();
        const modal = document.getElementById('adminConsoleModal');
        if (!modal) return;
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        selectedPlayer = null;
    }

    function switchAdminTab(tab) {
        activeTab = ['players', 'analytics', 'referrals', 'appeals', 'season', 'announcements', 'remote'].includes(tab) ? tab : 'players';
        selectedPlayer = null;
        if (activeTab !== 'referrals') selectedReferralDetail = null;
        if (activeTab !== 'remote') stopRemotePolling();
        renderAdminTabs();
        if (activeTab === 'players') {
            if (allPlayersList.length === 0) {
                fetchPlayersList({ forceSync: true }).then(renderAdminBody);
            } else {
                applyClientFilterAndSort();
                renderAdminBody();
            }
        } else if (activeTab === 'analytics') {
            fetchAdminTelemetry().then(renderAdminBody);
        } else if (activeTab === 'referrals') {
            fetchAdminReferrals().then(renderAdminBody);
        } else if (activeTab === 'appeals') {
            fetchAppealsList().then(renderAdminBody);
        } else if (activeTab === 'announcements') {
            fetchAdminAnnouncements().then(renderAdminBody);
        } else if (activeTab === 'remote') {
            refreshRemoteHubAll().then(renderAdminBody);
        } else {
            fetchSeasonState().then(renderAdminBody);
        }
        renderAdminBody();
    }

    function renderAdminTabs() {
        const tabs = [
            { id: 'players', elId: 'adminTabPlayersBtn' },
            { id: 'analytics', elId: 'adminTabAnalyticsBtn' },
            { id: 'referrals', elId: 'adminTabReferralsBtn' },
            { id: 'appeals', elId: 'adminTabAppealsBtn' },
            { id: 'season', elId: 'adminTabSeasonBtn' },
            { id: 'announcements', elId: 'adminTabAnnouncementsBtn' },
            { id: 'remote', elId: 'adminTabRemoteBtn' }
        ];
        tabs.forEach((t) => {
            const btn = document.getElementById(t.elId);
            if (!btn) return;
            const active = activeTab === t.id;
            btn.className = active
                ? 'flex-1 min-h-[42px] py-2 px-3 rounded-xl text-xs font-extrabold bg-rose-600 text-white shadow-xs cursor-pointer transition'
                : 'flex-1 min-h-[42px] py-2 px-3 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition';
        });
    }

    function applyClientFilterAndSort() {
        const q = String(playerSearchQuery || '').trim().toLowerCase();
        const sortBy = String(playerSortBy || 'newest').trim();

        let filtered = allPlayersList.slice();
        if (q) {
            filtered = filtered.filter((p) => {
                return (
                    String(p.uid || '').toLowerCase().includes(q) ||
                    String(p.uuid || '').toLowerCase().includes(q) ||
                    String(p.email || '').toLowerCase().includes(q) ||
                    String(p.nickname || '').toLowerCase().includes(q) ||
                    String(p.displayName || '').toLowerCase().includes(q) ||
                    String(p.nicknameLower || '').toLowerCase().includes(q)
                );
            });
        }

        filtered.sort((a, b) => {
            const pa = a.progression || { level: 1, xp: 0, rankPoints: 0 };
            const pb = b.progression || { level: 1, xp: 0, rankPoints: 0 };
            if (sortBy === 'newest') {
                return ((Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)) || ((Number(b.lastActiveAt) || 0) - (Number(a.lastActiveAt) || 0));
            }
            if (sortBy === 'level') {
                return ((pb.level || 1) - (pa.level || 1)) || ((pb.xp || 0) - (pa.xp || 0));
            }
            if (sortBy === 'coins') {
                return (Number(b.coins) || 0) - (Number(a.coins) || 0);
            }
            if (sortBy === 'banned') {
                return Number(Boolean(b.ban && b.ban.isBanned)) - Number(Boolean(a.ban && a.ban.isBanned));
            }
            if (sortBy === 'lastActive') {
                return (Number(b.lastActiveAt) || 0) - (Number(a.lastActiveAt) || 0);
            }
            return ((pb.rankPoints || 0) - (pa.rankPoints || 0)) || ((pb.level || 1) - (pa.level || 1));
        });

        playersList = filtered;
        if (selectedPlayer) {
            selectedPlayer = allPlayersList.find((p) => p.uid === selectedPlayer.uid) || null;
        }
    }

    function updatePlayersRowsDomOnly() {
        const rowsBox = document.getElementById('adminPlayersRowsContainer');
        const countEl = document.getElementById('adminPlayersCountLabel');
        if (!rowsBox) {
            renderAdminBody();
            return;
        }
        if (countEl) {
            const totalText = allPlayersList.length !== playersList.length
                ? `顯示 ${playersList.length} / ${allPlayersList.length} 位玩家（點擊玩家即可修改數值與封鎖控制）`
                : `共 ${playersList.length} 位玩家（點擊玩家即可修改數值與封鎖控制）`;
            countEl.textContent = totalText;
        }
        rowsBox.innerHTML = buildPlayerRowsMarkup();
        bindPlayerRowClicks();
    }

    function toTimestampMs(val) {
        if (!val) return 0;
        if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
        if (typeof val === 'string') {
            const parsed = Date.parse(val);
            return Number.isFinite(parsed) ? parsed : 0;
        }
        if (typeof val === 'object') {
            if (typeof val.toMillis === 'function') {
                try { return Number(val.toMillis()) || 0; } catch (e) {}
            }
            if (Number.isFinite(Number(val.seconds))) {
                return Number(val.seconds) * 1000;
            }
        }
        return 0;
    }

    async function fetchFirestorePlayersFallback() {
        try {
            if (typeof firebase === 'undefined' || !firebase.firestore) return [];
            const db = firebase.firestore();
            const [usersRes, pubRes, nickRes] = await Promise.allSettled([
                db.collection('users').get(),
                db.collection('publicProfiles').get(),
                db.collection('nicknameIndex').get()
            ]);
            const map = new Map();
            const ensureEntry = (uid) => {
                if (!map.has(uid)) {
                    map.set(uid, {
                        uid,
                        uuid: '',
                        email: '',
                        nickname: '',
                        displayName: '',
                        nicknameLower: '',
                        photoURL: '',
                        coins: 0,
                        role: 'user',
                        isAdmin: false,
                        membership: { tier: 'free', startedAt: 0, expiresAt: 0, source: '' },
                        progression: {
                            xp: 0,
                            level: 1,
                            streakDays: 0,
                            streakShields: 0,
                            lastActiveDate: '',
                            rankTier: '青銅 III',
                            rankPoints: 0,
                            duelWins: 0,
                            duelTotal: 0
                        },
                        cosmetics: {
                            frame: 'default',
                            banner: 'default',
                            title: 'newcomer',
                            unlockedFrames: [],
                            unlockedBanners: [],
                            unlockedTitles: []
                        },
                        purchasedCosmetics: [],
                        ban: { isBanned: false, reason: '', bannedAt: 0, expiresAt: 0 },
                        lastActiveAt: 0,
                        createdAt: 0,
                        _source: 'firestore'
                    });
                }
                return map.get(uid);
            };

            if (usersRes.status === 'fulfilled' && usersRes.value) {
                usersRes.value.forEach((doc) => {
                    const d = doc.data() || {};
                    const e = ensureEntry(doc.id);
                    if (d.email) e.email = String(d.email);
                    if (d.nickname) e.nickname = String(d.nickname);
                    if (d.displayName) e.displayName = String(d.displayName);
                    if (d.nicknameLower) e.nicknameLower = String(d.nicknameLower);
                    if (d.photoURL) e.photoURL = String(d.photoURL);
                    if (Number.isFinite(Number(d.coins))) e.coins = Number(d.coins);
                    if (d.role) e.role = String(d.role);
                    e.isAdmin = Boolean(d.isAdmin || d.role === 'admin');
                    if (d.membership && typeof d.membership === 'object') {
                        e.membership = { ...e.membership, ...d.membership };
                    }
                    if (d.progression && typeof d.progression === 'object') {
                        e.progression = { ...e.progression, ...d.progression };
                    }
                    if (d.cosmetics && typeof d.cosmetics === 'object') {
                        e.cosmetics = { ...e.cosmetics, ...d.cosmetics };
                    }
                    if (Array.isArray(d.purchasedCosmetics)) e.purchasedCosmetics = d.purchasedCosmetics;
                    if (d.ban && typeof d.ban === 'object') {
                        e.ban = {
                            isBanned: Boolean(d.ban.isBanned),
                            reason: String(d.ban.reason || ''),
                            bannedAt: toTimestampMs(d.ban.bannedAt),
                            expiresAt: toTimestampMs(d.ban.expiresAt)
                        };
                    }
                    const cMs = toTimestampMs(d.createdAt || d.joinedAt || d.firstLoginAt);
                    const uMs = toTimestampMs(d.updatedAt || d.lastLoginAt || d.lastActiveAt || d.lastSyncedAt);
                    if (cMs > 0) e.createdAt = cMs;
                    if (uMs > 0) e.lastActiveAt = Math.max(e.lastActiveAt, uMs);
                    if (!e.createdAt && uMs > 0) e.createdAt = uMs;
                });
            }

            if (pubRes.status === 'fulfilled' && pubRes.value) {
                pubRes.value.forEach((doc) => {
                    const d = doc.data() || {};
                    const e = ensureEntry(doc.id);
                    if (!e.nickname && d.nickname) e.nickname = String(d.nickname);
                    if (!e.displayName && d.displayName) e.displayName = String(d.displayName);
                    if (!e.nicknameLower && d.nicknameLower) e.nicknameLower = String(d.nicknameLower);
                    if (!e.photoURL && d.photoURL) e.photoURL = String(d.photoURL);
                    if (d.progression && typeof d.progression === 'object' && !e.progression.xp) {
                        e.progression = { ...e.progression, ...d.progression };
                    }
                    const uMs = toTimestampMs(d.updatedAt || d.lastActiveAt);
                    if (uMs > 0) {
                        e.lastActiveAt = Math.max(e.lastActiveAt, uMs);
                        if (!e.createdAt) e.createdAt = uMs;
                    }
                });
            }

            if (nickRes.status === 'fulfilled' && nickRes.value) {
                nickRes.value.forEach((doc) => {
                    const d = doc.data() || {};
                    const uid = String(d.uid || '').trim();
                    if (!uid) return;
                    const e = ensureEntry(uid);
                    if ((!e.nickname || e.nickname === '學習者') && d.nickname) e.nickname = String(d.nickname);
                    if (!e.nicknameLower && (d.nicknameLower || doc.id)) e.nicknameLower = String(d.nicknameLower || doc.id);
                });
            }

            return Array.from(map.values()).map((e) => {
                const bestNick = (e.nickname || e.displayName || (e.email ? e.email.split('@')[0] : '') || '學習者').trim();
                e.nickname = bestNick;
                if (!e.nicknameLower) e.nicknameLower = bestNick.toLowerCase().replace(/\s+/g, '');
                return e;
            });
        } catch (err) {
            console.warn('[AdminConsole] Firestore 玩家雙源讀取略過:', err && err.message ? err.message : err);
            return [];
        }
    }

    function mergeDualSourcePlayers(pgList, fsList) {
        const byUid = new Map();
        const missingInPg = [];

        (Array.isArray(pgList) ? pgList : []).forEach((p) => {
            if (!p || !p.uid) return;
            byUid.set(p.uid, { ...p, _source: 'pg' });
        });

        (Array.isArray(fsList) ? fsList : []).forEach((fp) => {
            if (!fp || !fp.uid) return;
            const existing = byUid.get(fp.uid);
            if (existing) {
                existing._source = 'both';
                if (fp.displayName && !existing.displayName) existing.displayName = fp.displayName;
                if (fp.nickname && fp.nickname !== '學習者' && (!existing.nickname || existing.nickname === '學習者')) {
                    existing.nickname = fp.nickname;
                    existing.nicknameLower = fp.nicknameLower || fp.nickname.toLowerCase().replace(/\s+/g, '');
                }
                if (fp.email && !existing.email) existing.email = fp.email;
                if (fp.lastActiveAt > (existing.lastActiveAt || 0)) existing.lastActiveAt = fp.lastActiveAt;
                if (fp.createdAt > 0 && (!existing.createdAt || fp.createdAt < existing.createdAt)) {
                    existing.createdAt = fp.createdAt;
                }
            } else {
                byUid.set(fp.uid, { ...fp, _source: 'firestore' });
                missingInPg.push(fp);
            }
        });

        return {
            merged: Array.from(byUid.values()),
            missingInPg
        };
    }

    async function pushMissingPlayersToPg(missingList) {
        if (!Array.isArray(missingList) || missingList.length === 0) return null;
        try {
            const payload = missingList.map((p) => ({
                uid: p.uid,
                email: p.email || '',
                nickname: p.nickname || p.displayName || '',
                displayName: p.displayName || '',
                photoURL: p.photoURL || '',
                createdAt: p.createdAt || p.lastActiveAt || Date.now()
            }));
            return await adminApiFetch('/admin/players/upsert-batch', {
                method: 'POST',
                body: { players: payload }
            });
        } catch (e) {
            return null;
        }
    }

    async function ensurePlayerInPgBeforeWrite(player) {
        if (!player || player._source !== 'firestore') return;
        const res = await pushMissingPlayersToPg([player]);
        if (res && res.ok) {
            player._source = 'both';
        }
    }

    async function mirrorAdminUpdateToFirestore(uid, patch) {
        try {
            if (!uid || typeof firebase === 'undefined' || !firebase.firestore) return;
            await firebase.firestore().collection('users').doc(uid).set(patch, { merge: true });
        } catch (e) {}
    }

    async function fetchPlayersList({ resetFilter = false, forceSync = false } = {}) {
        if (resetFilter) {
            playerSearchQuery = '';
        }
        isLoadingPlayers = true;
        playersLoadError = '';
        renderAdminBody();
        try {
            const params = new URLSearchParams();
            params.set('sort', playerSortBy || 'newest');
            if (forceSync) params.set('refresh', '1');

            const [pgRes, fsRes] = await Promise.allSettled([
                adminApiFetch(`/admin/players?${params.toString()}`),
                fetchFirestorePlayersFallback()
            ]);

            const pgPlayers = (pgRes.status === 'fulfilled' && pgRes.value && Array.isArray(pgRes.value.players))
                ? pgRes.value.players
                : [];
            const fsPlayers = (fsRes.status === 'fulfilled' && Array.isArray(fsRes.value))
                ? fsRes.value
                : [];

            if (pgRes.status === 'rejected' && fsPlayers.length === 0) {
                throw pgRes.reason || new Error('載入玩家列表失敗');
            }

            const { merged, missingInPg } = mergeDualSourcePlayers(pgPlayers, fsPlayers);
            allPlayersList = merged;
            lastFirebaseSyncInfo = (pgRes.status === 'fulfilled' && pgRes.value) ? (pgRes.value.firebaseSync || null) : null;
            applyClientFilterAndSort();

            // 若偵測到 Firestore 有 PG 尚未補錄的新玩家，背景自動回補至自架伺服器 PostgreSQL
            if (missingInPg.length > 0 && pgRes.status === 'fulfilled') {
                pushMissingPlayersToPg(missingInPg).then((upRes) => {
                    if (upRes && upRes.ok && (upRes.created > 0 || upRes.linked > 0)) {
                        toast(`已自動將 ${upRes.created + upRes.linked} 位 Firebase 新玩家同步至伺服器！`, 'success');
                    }
                }).catch(() => {});
            }

            if (forceSync && lastFirebaseSyncInfo && lastFirebaseSyncInfo.ok) {
                const added = Number(lastFirebaseSyncInfo.created || 0) + Number(lastFirebaseSyncInfo.linked || 0);
                if (added > 0 || Number(lastFirebaseSyncInfo.nicknamesUpdated || 0) > 0) {
                    toast(`已同步 Firebase：補入 ${added} 位新用戶、更新 ${lastFirebaseSyncInfo.nicknamesUpdated || 0} 筆暱稱`, 'success');
                }
            }
        } catch (err) {
            playersLoadError = err.message || '載入玩家列表失敗';
            toast(playersLoadError, 'error');
        } finally {
            isLoadingPlayers = false;
            renderAdminBody();
        }
    }

    async function triggerFirebaseUserSync() {
        try {
            toast('正在雙源同步 Firebase 最新註冊用戶...', 'info');
            const fsPlayers = await fetchFirestorePlayersFallback();
            let upserted = 0;
            if (fsPlayers.length > 0) {
                const upRes = await pushMissingPlayersToPg(fsPlayers);
                if (upRes && upRes.ok) {
                    upserted = Number(upRes.created || 0) + Number(upRes.linked || 0);
                }
            }
            let srvMsg = '';
            try {
                const res = await adminApiFetch('/admin/players/sync-firebase', { method: 'POST' });
                if (res && res.ok) {
                    const srvAdded = Number(res.created || 0) + Number(res.linked || 0);
                    srvMsg = `伺服器額外補入 ${srvAdded} 位`;
                }
            } catch (_) {}

            await fetchPlayersList({ forceSync: false });
            toast(`同步完成：共掃描 ${fsPlayers.length} 筆 Firebase 帳號、補錄 ${upserted} 位新用戶${srvMsg ? `（${srvMsg}）` : ''}`, 'success');
        } catch (err) {
            toast(`同步失敗：${err.message || '請稍後再試'}`, 'error');
        }
    }

    async function fetchAppealsList() {
        isLoadingAppeals = true;
        appealsLoadError = '';
        renderAdminBody();
        try {
            const data = await adminApiFetch('/admin/appeals');
            appealsList = Array.isArray(data.appeals) ? data.appeals : [];
        } catch (err) {
            appealsLoadError = err.message || '載入申訴紀錄失敗';
            toast(appealsLoadError, 'error');
        } finally {
            isLoadingAppeals = false;
            renderAdminBody();
        }
    }

    async function fetchSeasonState() {
        try {
            const res = await fetch(`${getWorkerBase()}/season/status`);
            const data = await res.json();
            if (data && data.ok && data.season) {
                seasonState = data.season;
            }
        } catch (e) {}
    }

    function renderAdminBody() {
        const body = document.getElementById('adminConsoleBody');
        if (!body) return;

        if (activeTab === 'players') {
            if (selectedPlayer) {
                body.innerHTML = renderPlayerEditorHtml(selectedPlayer);
                bindPlayerEditorEvents(selectedPlayer);
            } else {
                body.innerHTML = renderPlayersListHtml();
                bindPlayersListEvents();
            }
            return;
        }

        if (activeTab === 'analytics') {
            body.innerHTML = renderAdminAnalyticsHtml();
            bindAdminAnalyticsEvents();
            return;
        }

        if (activeTab === 'referrals') {
            body.innerHTML = renderAdminReferralsHtml();
            bindAdminReferralsEvents();
            return;
        }

        if (activeTab === 'appeals') {
            body.innerHTML = renderAppealsHtml();
            bindAppealsEvents();
            return;
        }

        if (activeTab === 'announcements') {
            body.innerHTML = renderAdminAnnouncementsHtml();
            bindAdminAnnouncementsEvents();
            return;
        }

        if (activeTab === 'remote') {
            body.innerHTML = renderAdminRemoteHtml();
            bindAdminRemoteEvents();
            return;
        }

        body.innerHTML = renderSeasonHtml();
        bindSeasonEvents();
    }

    // =========================================================================
    // 🤖 v15.8.0 遠端中控中心（完整 Antigravity 對話瀏覽／全模型低中高極高／Artifacts／三端建置上傳）
    // =========================================================================
    function getSavedRemoteConfig() {
        let url = '';
        let token = '';
        try {
            url = String(localStorage.getItem(REMOTE_LS_URL) || '').trim().replace(/\/+$/, '');
            token = String(localStorage.getItem(REMOTE_LS_TOKEN) || '').trim();
        } catch (_) {}
        return { url, token };
    }

    function saveRemoteConfig(url, token) {
        try {
            const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
            const cleanToken = String(token || '').trim();
            localStorage.setItem(REMOTE_LS_URL, cleanUrl);
            localStorage.setItem(REMOTE_LS_TOKEN, cleanToken);
        } catch (_) {}
    }

    function getRemoteModelCatalog() {
        if (remoteStatus && Array.isArray(remoteStatus.models) && remoteStatus.models.length > 0) {
            return remoteStatus.models;
        }
        return DEFAULT_REMOTE_MODELS;
    }

    function resolveActiveRemoteModelId() {
        const pref = remoteModelPref || { family: 'gemini-4-neon', effort: 'xhigh', customId: '' };
        if (pref.family === '__custom__') {
            const cid = String(pref.customId || '').trim();
            return cid || 'gemini-4-neon-xhigh';
        }
        const catalog = getRemoteModelCatalog();
        const item = catalog.find((m) => m.family === pref.family) || catalog[0];
        if (!item) return 'gemini-4-neon-xhigh';
        if (!Array.isArray(item.efforts) || item.efforts.length === 0) {
            return item.family;
        }
        const eff = item.efforts.includes(pref.effort) ? pref.effort : (item.defaultEffort || item.efforts[item.efforts.length - 1]);
        return `${item.family}-${eff}`;
    }

    function getEffortDisplayLabel(eff) {
        if (eff === 'low') return trRem('低 (Low)', 'Low', '低 (Low)');
        if (eff === 'medium') return trRem('中 (Medium)', 'Medium', '中 (Medium)');
        if (eff === 'high') return trRem('高 (High)', 'High', '高 (High)');
        if (eff === 'xhigh') return trRem('極高 (Extra High)', 'Extra High', '極高 (Extra High)');
        return eff;
    }

    function revokeRemoteArtifactBlob() {
        if (remoteArtifactPreview && remoteArtifactPreview.blobUrl) {
            try { URL.revokeObjectURL(remoteArtifactPreview.blobUrl); } catch (_) {}
        }
    }

    function renderRemoteMarkdown(rawText) {
        const src = String(rawText || '');
        if (!src) return '';
        // Extract fenced code blocks safely before inline markdown transforms
        const codeBlocks = [];
        let work = escapeHtml(src).replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
            const idx = codeBlocks.length;
            codeBlocks.push(`<pre class="my-2 p-2.5 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[10.5px] overflow-x-auto border border-slate-800 leading-relaxed"><code>${code.trimEnd()}</code></pre>`);
            return `@@LZH_CODE_${idx}@@`;
        });

        const lines = work.split('\n');
        const out = [];
        for (const line of lines) {
            if (/^#{1,3}\s+/.test(line)) {
                const heading = line.replace(/^#{1,3}\s+/, '');
                out.push(`<div class="font-black text-slate-900 dark:text-white mt-2 mb-1 text-[12.5px]">${heading}</div>`);
            } else if (/^---+$/.test(line.trim())) {
                out.push('<hr class="my-2 border-slate-200 dark:border-slate-700">');
            } else if (/^\s*[-*]\s+/.test(line)) {
                out.push(`<div class="pl-3 relative before:content-['•'] before:absolute before:left-0.5 before:text-brand-500">${line.replace(/^\s*[-*]\s+/, '')}</div>`);
            } else if (/^\s*\d+\.\s+/.test(line)) {
                out.push(`<div class="pl-1">${line}</div>`);
            } else if (line.trim() === '') {
                out.push('<div class="h-1.5"></div>');
            } else {
                out.push(`<div>${line}</div>`);
            }
        }
        let html = out.join('');
        // Inline code
        html = html.replace(/`([^`\n]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[10.5px] text-rose-600 dark:text-rose-300">$1</code>');
        // Bold
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-extrabold">$1</strong>');
        // Markdown links [label](https://...)
        html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="underline text-brand-600 dark:text-brand-400 break-all">$1</a>');
        // Restore fenced code blocks
        html = html.replace(/@@LZH_CODE_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] || '');
        return html;
    }

    async function remoteBridgeFetch(path, options = {}) {
        const cfg = getSavedRemoteConfig();
        if (!cfg.url) {
            throw new Error(trRem('請先填寫電腦端 Tailscale HTTPS 橋接網址', 'Please enter your PC Tailscale HTTPS bridge URL first', 'PCのTailscale HTTPSブリッジURLを入力してください'));
        }
        if (!cfg.token) {
            throw new Error(trRem('請先填寫 32 碼本機配對密鑰', 'Please enter your 32-char local pairing token first', '32文字のローカルペアリングキーを入力してください'));
        }
        const res = await fetch(`${cfg.url}${path}`, {
            method: options.method || 'GET',
            headers: {
                'Content-Type': 'application/json',
                'X-LZH-Bridge-Token': cfg.token
            },
            body: options.body ? JSON.stringify(options.body) : undefined
        });
        if (options.rawResponse) {
            if (!res.ok) {
                const errObj = await res.json().catch(() => ({}));
                throw new Error(errObj.error || `HTTP ${res.status}`);
            }
            return res;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) {
            throw new Error(data.error || `HTTP ${res.status}`);
        }
        return data;
    }

    async function refreshRemoteHubAll() {
        const cfg = getSavedRemoteConfig();
        if (!cfg.url || !cfg.token) {
            remoteStatus = null;
            remoteStatusError = '';
            return;
        }
        isLoadingRemoteStatus = true;
        remoteStatusError = '';
        try {
            remoteStatus = await remoteBridgeFetch('/api/status');
            await Promise.all([
                fetchRemoteBuildStatus(true),
                fetchRemoteConversations()
            ]);
        } catch (err) {
            remoteStatus = null;
            remoteStatusError = err.message || trRem('無法連線至本機橋接服務', 'Cannot connect to local bridge', 'ローカルブリッジに接続できません');
        } finally {
            isLoadingRemoteStatus = false;
        }
    }

    async function fetchRemoteConversations() {
        if (!remoteStatus) return;
        isLoadingRemoteConvs = true;
        try {
            const qs = new URLSearchParams();
            qs.set('includeArchived', '1');
            qs.set('filter', remoteConvFilter || 'all');
            if (remoteConvSearch.trim()) qs.set('q', remoteConvSearch.trim());
            const data = await remoteBridgeFetch(`/api/conversations?${qs.toString()}`);
            remoteConversations = Array.isArray(data.conversations) ? data.conversations : [];
            if (data.counts && typeof data.counts === 'object') {
                remoteConvCounts = { ...remoteConvCounts, ...data.counts };
            }
            if (!selectedRemoteConvId && remoteConversations.length > 0) {
                selectedRemoteConvId = remoteConversations[0].id;
                await fetchRemoteConversationDetail(selectedRemoteConvId, true);
            }
        } catch (_) {
            remoteConversations = [];
        } finally {
            isLoadingRemoteConvs = false;
        }
    }

    async function fetchRemoteConversationDetail(convId, silent = false) {
        if (!convId) return;
        const switching = selectedRemoteConvId !== convId;
        if (switching) {
            revokeRemoteArtifactBlob();
            remoteArtifactPreview = null;
            remoteDetailSubTab = 'timeline';
        }
        if (!silent) isLoadingRemoteConvDetail = true;
        try {
            const data = await remoteBridgeFetch(`/api/conversations/${encodeURIComponent(convId)}?limit=40`);
            selectedRemoteConvId = convId;
            selectedRemoteConvData = data;
            if (data.health && (data.health.level === 'quota' || data.health.level === 'slow')) {
                const sig = `${convId}|${data.health.level}|${data.health.lastErrorAt || data.health.retryCount}`;
                if (sig !== lastRemoteHealthAlertSig) {
                    lastRemoteHealthAlertSig = sig;
                    if (data.health.level === 'quota') {
                        toast(trRem('🚨 偵測到模型額度已達上限或觸發限流，可點對話上方按鈕一鍵改用替代模型！', '🚨 Model quota or rate limit detected — tap the banner to switch to a fallback model!', '🚨 モデル上限／レート制限を検知しました。上のボタンで代替モデルへ切替可能です！'), 'warning');
                    } else if (data.health.retryCount >= 2) {
                        toast(trRem(`🐢 偵測到機房排隊重試（${data.health.retryCount} 次），目前可能處於低速或高負載狀態`, `🐢 Detected ${data.health.retryCount} capacity retries — model may be in slow/congested queue`, `🐢 サーバー混雑によるリトライ（${data.health.retryCount} 回）を検知しました`), 'info');
                    }
                }
            }
            if (data.conversation && data.conversation.runState === 'RUN_STATE_RUNNING') {
                startRemoteConvPolling(convId);
            } else if (remoteConvPollTimer) {
                clearInterval(remoteConvPollTimer);
                remoteConvPollTimer = null;
            }
        } catch (err) {
            selectedRemoteConvData = { error: err.message || trRem('載入對話失敗', 'Failed to load conversation', '会話の読み込みに失敗しました'), messages: [], artifacts: [] };
        } finally {
            isLoadingRemoteConvDetail = false;
            if (activeTab === 'remote') {
                const activeEl = document.activeElement;
                const isTypingInRemote = activeEl && (activeEl.id === 'adminRemotePromptInput' || activeEl.id === 'adminRemoteConvSearchInput' || activeEl.id === 'adminRemoteNewConvTitle' || activeEl.id === 'adminRemoteCustomModelInput');
                if (silent && isTypingInRemote) {
                    updateRemoteMessagesDomInPlace();
                } else {
                    renderAdminBody();
                }
            }
        }
    }

    async function loadOlderRemoteMessages() {
        if (!selectedRemoteConvId || !selectedRemoteConvData || !selectedRemoteConvData.hasMore || isLoadingOlderRemoteMsgs) return;
        const before = selectedRemoteConvData.oldestStepIndex;
        if (before === null || before === undefined) return;
        isLoadingOlderRemoteMsgs = true;
        renderAdminBody();
        try {
            const older = await remoteBridgeFetch(`/api/conversations/${encodeURIComponent(selectedRemoteConvId)}?limit=40&before=${encodeURIComponent(before)}`);
            const prevMsgs = Array.isArray(older.messages) ? older.messages : [];
            const curMsgs = Array.isArray(selectedRemoteConvData.messages) ? selectedRemoteConvData.messages : [];
            const seenSteps = new Set(curMsgs.map((m) => m.stepIndex));
            const merged = [...prevMsgs.filter((m) => !seenSteps.has(m.stepIndex)), ...curMsgs];
            selectedRemoteConvData = {
                ...selectedRemoteConvData,
                messages: merged,
                hasMore: Boolean(older.hasMore),
                oldestStepIndex: older.oldestStepIndex !== null ? older.oldestStepIndex : selectedRemoteConvData.oldestStepIndex
            };
        } catch (err) {
            toast(err.message || trRem('載入更早紀錄失敗', 'Failed to load older messages', '過去の履歴の読み込みに失敗しました'), 'error');
        } finally {
            isLoadingOlderRemoteMsgs = false;
            if (activeTab === 'remote') renderAdminBody();
        }
    }

    async function openRemoteArtifactPreview(relPath, name, kind) {
        if (!selectedRemoteConvId || !relPath) return;
        revokeRemoteArtifactBlob();
        remoteDetailSubTab = 'artifacts';
        remoteArtifactPreview = { relPath, name: name || relPath, kind: kind || 'markdown', loading: true };
        renderAdminBody();
        try {
            const qs = `?path=${encodeURIComponent(relPath)}`;
            if (kind === 'image') {
                const res = await remoteBridgeFetch(`/api/conversations/${encodeURIComponent(selectedRemoteConvId)}/artifact${qs}`, { rawResponse: true });
                const blob = await res.blob();
                const blobUrl = URL.createObjectURL(blob);
                remoteArtifactPreview = { relPath, name: name || relPath, kind: 'image', blobUrl, loading: false };
            } else {
                const data = await remoteBridgeFetch(`/api/conversations/${encodeURIComponent(selectedRemoteConvId)}/artifact${qs}`);
                remoteArtifactPreview = { relPath, name: data.name || name || relPath, kind: 'markdown', content: data.content || '', loading: false };
            }
        } catch (err) {
            remoteArtifactPreview = { relPath, name: name || relPath, kind: kind || 'markdown', error: err.message || '讀取失敗', loading: false };
        }
        if (activeTab === 'remote') renderAdminBody();
    }

    async function updateRemoteConversationMeta(convId, patch, successMsg) {
        if (!convId) return;
        try {
            const res = await remoteBridgeFetch(`/api/conversations/${encodeURIComponent(convId)}`, {
                method: 'PATCH',
                body: patch
            });
            if (res.conversation && selectedRemoteConvData && selectedRemoteConvId === convId) {
                selectedRemoteConvData.conversation = { ...selectedRemoteConvData.conversation, ...res.conversation };
            }
            await fetchRemoteConversations();
            if (successMsg) toast(successMsg, 'success');
            if (activeTab === 'remote') renderAdminBody();
        } catch (err) {
            toast(err.message || trRem('更新對話失敗', 'Update failed', '更新に失敗しました'), 'error');
        }
    }

    async function deleteRemoteConversationById(convId, title) {
        if (!convId) return;
        const msg = trRem(
            `確定要永久刪除對話「${title || convId}」嗎？此操作無法復原（建議平時改用封存）。`,
            `Permanently delete conversation "${title || convId}"? This cannot be undone.`,
            `会話「${title || convId}」を完全に削除しますか？元に戻せません。`
        );
        const ok = typeof global.lzhConfirm === 'function' ? await global.lzhConfirm(msg) : global.confirm(msg);
        if (!ok) return;
        try {
            await remoteBridgeFetch(`/api/conversations/${encodeURIComponent(convId)}`, { method: 'DELETE' });
            if (selectedRemoteConvId === convId) {
                selectedRemoteConvId = '';
                selectedRemoteConvData = null;
                revokeRemoteArtifactBlob();
                remoteArtifactPreview = null;
            }
            await fetchRemoteConversations();
            toast(trRem('已永久刪除該對話', 'Conversation deleted', '会話を削除しました'), 'success');
            if (activeTab === 'remote') renderAdminBody();
        } catch (err) {
            toast(err.message || trRem('刪除對話失敗', 'Delete failed', '削除に失敗しました'), 'error');
        }
    }

    function startRemoteConvPolling(convId) {
        if (remoteConvPollTimer) clearInterval(remoteConvPollTimer);
        remoteConvPollTimer = setInterval(async () => {
            if (activeTab !== 'remote' || selectedRemoteConvId !== convId) {
                clearInterval(remoteConvPollTimer);
                remoteConvPollTimer = null;
                return;
            }
            await fetchRemoteConversationDetail(convId, true);
        }, 3500);
    }

    async function fetchRemoteBuildStatus(resetLogs = false) {
        try {
            const since = resetLogs ? 0 : remoteBuildLogOffset;
            const data = await remoteBridgeFetch(`/api/build/status?since=${since}`);
            const job = data.job || null;
            if (!job) return;
            const jobChanged = !remoteBuildJob || (job.id && remoteBuildJob.id !== job.id);
            remoteBuildJob = job;
            if (resetLogs || jobChanged) {
                remoteBuildLogs = Array.isArray(job.logs) ? job.logs.slice() : [];
            } else if (Array.isArray(job.logs) && job.logs.length > 0) {
                remoteBuildLogs = remoteBuildLogs.concat(job.logs).slice(-1200);
            }
            remoteBuildLogOffset = Number(job.totalLines) || remoteBuildLogs.length;

            if (job.status === 'running') {
                startRemoteBuildPolling();
            } else if (remoteBuildPollTimer) {
                clearInterval(remoteBuildPollTimer);
                remoteBuildPollTimer = null;
            }
        } catch (_) {}
    }

    function startRemoteBuildPolling() {
        if (remoteBuildPollTimer) return;
        remoteBuildPollTimer = setInterval(async () => {
            if (activeTab !== 'remote') {
                clearInterval(remoteBuildPollTimer);
                remoteBuildPollTimer = null;
                return;
            }
            await fetchRemoteBuildStatus(false);
            updateRemoteLogBoxInPlace();
        }, 1600);
    }

    function updateRemoteLogBoxInPlace() {
        const logEl = document.getElementById('adminRemoteBuildLogBox');
        const badgeEl = document.getElementById('adminRemoteBuildStatusBadge');
        if (!logEl || !remoteBuildJob) {
            if (activeTab === 'remote') renderAdminBody();
            return;
        }
        logEl.innerHTML = remoteBuildLogs.length > 0
            ? remoteBuildLogs.map((l) => `<div class="${l.level === 'err' ? 'text-rose-400' : 'text-emerald-300/90'} leading-relaxed"><span class="text-slate-500 mr-1.5">[${escapeHtml(l.ts || '')}]</span>${escapeHtml(l.text || '')}</div>`).join('')
            : `<div class="text-slate-500">${escapeHtml(trRem('等待本機輸出建置日誌...', 'Waiting for build output...', 'ビルドログ待機中...'))}</div>`;
        logEl.scrollTop = logEl.scrollHeight;
        if (badgeEl) {
            const st = remoteBuildJob.status || 'idle';
            badgeEl.textContent = st === 'running'
                ? trRem('⏳ 建置與上傳執行中...', '⏳ Building & Uploading...', '⏳ ビルド＆アップロード中...')
                : st === 'success'
                    ? trRem('✅ 建置與上傳完成', '✅ Completed', '✅ 完了')
                    : st === 'cancelled'
                        ? trRem('🛑 已中止', '🛑 Cancelled', '🛑 中止済み')
                        : st === 'failed'
                            ? trRem('❌ 執行失敗', '❌ Failed', '❌ 失敗')
                            : trRem('待命中', 'Idle', '待機中');
        }
        if (remoteBuildJob.status !== 'running') {
            renderAdminBody();
        }
    }

    function formatRemoteInstallerRow(label, info) {
        if (!info || !info.exists) {
            return `<span class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] font-bold">${escapeHtml(label)}: —</span>`;
        }
        const dt = info.mtime ? new Date(info.mtime).toLocaleString() : '';
        return `<span class="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">${escapeHtml(label)}: ${info.sizeMb} MB · ${escapeHtml(dt)}</span>`;
    }

    function buildRemoteTimelineMarkup() {
        if (isLoadingRemoteConvDetail) {
            return `<div class="py-10 text-center text-xs text-slate-400"><i class="fa-solid fa-circle-notch fa-spin mr-1.5"></i>${escapeHtml(trRem('載入完整對話紀錄中...', 'Loading full transcript...', '会話履歴を読み込み中...'))}</div>`;
        }
        const activeMsgs = (selectedRemoteConvData && Array.isArray(selectedRemoteConvData.messages)) ? selectedRemoteConvData.messages : [];
        if (activeMsgs.length === 0) {
            return `<div class="py-10 text-center text-xs text-slate-400">${escapeHtml(selectedRemoteConvData?.error || trRem('點選左側對話檢視完整時間軸與思考紀錄，或於下方選擇模型下達新任務', 'Select a conversation on the left or send a prompt below', '左の会話を選ぶか、下から指示を送信してください'))}</div>`;
        }

        const loadMoreHtml = selectedRemoteConvData.hasMore
            ? `<div class="text-center pb-1">
                <button type="button" id="adminRemoteLoadOlderBtn" ${isLoadingOlderRemoteMsgs ? 'disabled' : ''}
                    class="px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-brand-400 disabled:opacity-50 cursor-pointer">
                    ${isLoadingOlderRemoteMsgs ? '⏳ ' + escapeHtml(trRem('載入更早紀錄中...', 'Loading older...', '読み込み中...')) : '⬆️ ' + escapeHtml(trRem(`載入更早的對話紀錄（共 ${selectedRemoteConvData.totalTurns || activeMsgs.length} 則）`, `Load older messages (${selectedRemoteConvData.totalTurns || activeMsgs.length} total)`, `過去の履歴を読み込む（全 ${selectedRemoteConvData.totalTurns || activeMsgs.length} 件）`))}
                </button>
               </div>`
            : '';

        const itemsHtml = activeMsgs.map((m) => {
            const tsLabel = m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

            if (m.role === 'user') {
                const mediaChips = Array.isArray(m.media) && m.media.length > 0
                    ? `<div class="mt-1.5 flex flex-wrap gap-1">${m.media.map((rel) => `<button type="button" data-remote-artifact-path="${escapeHtml(rel)}" data-remote-artifact-name="${escapeHtml(rel.split('/').pop())}" data-remote-artifact-kind="image" class="px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-[10px] font-bold cursor-pointer">🖼️ ${escapeHtml(rel.split('/').pop())}</button>`).join('')}</div>`
                    : '';
                return `
                    <div class="flex justify-end">
                        <div class="max-w-[90%] px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-brand-600 text-white text-xs leading-relaxed shadow-2xs">
                            <div class="whitespace-pre-wrap break-words">${escapeHtml(m.text || '')}</div>
                            ${mediaChips}
                            ${tsLabel ? `<div class="text-[9.5px] text-white/70 mt-1 text-right">${escapeHtml(tsLabel)}</div>` : ''}
                        </div>
                    </div>
                `;
            }

            if (m.role === 'system' || m.kind === 'error') {
                return `
                    <div class="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[10.5px] text-amber-800 dark:text-amber-300 font-mono">
                        ⚠️ ${escapeHtml(m.text || '')}
                    </div>
                `;
            }

            const hasThinking = Boolean(m.thinking && m.thinking.trim());
            const toolCount = Array.isArray(m.toolCalls) ? m.toolCalls.length : 0;
            const modelPill = m.model
                ? `<span class="px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 font-mono text-[9.5px] font-bold">${escapeHtml(m.model)}</span>`
                : '';
            const tokPill = (m.tokens && (m.tokens.input || m.tokens.output))
                ? `<span class="text-[9.5px] text-slate-400 font-mono">↑${Number(m.tokens.input || 0).toLocaleString()} · ↓${Number(m.tokens.output || 0).toLocaleString()}</span>`
                : '';

            const thinkingBlock = hasThinking
                ? `<details class="mb-2 rounded-xl bg-slate-200/60 dark:bg-slate-800/80 border border-slate-300/60 dark:border-slate-700 px-2.5 py-1.5 text-[11px]">
                    <summary class="cursor-pointer font-bold text-slate-600 dark:text-slate-300 select-none">🧠 ${escapeHtml(trRem('查看思考過程 (Thinking)', 'Show Thinking Process', '思考プロセスを表示'))}</summary>
                    <div class="mt-1.5 text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(m.thinking)}</div>
                   </details>`
                : '';

            const toolsBlock = toolCount > 0
                ? `<details class="mb-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/70 px-2.5 py-1.5 text-[11px]">
                    <summary class="cursor-pointer font-bold text-sky-700 dark:text-sky-300 select-none">🔧 ${escapeHtml(trRem(`執行工具步驟（共 ${toolCount} 步）`, `Tool Activity (${toolCount} steps)`, `ツール実行（${toolCount} 件）`))}</summary>
                    <div class="mt-1.5 space-y-1 font-mono text-[10px]">
                        ${m.toolCalls.map((tc) => `<div class="flex items-start gap-1.5 text-slate-700 dark:text-slate-300"><span class="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/70 text-sky-800 dark:text-sky-200 shrink-0">${escapeHtml(tc.name)}</span><span class="break-all opacity-90">${escapeHtml(tc.detail || '')}</span></div>`).join('')}
                    </div>
                   </details>`
                : '';

            if (m.kind === 'activity' && !m.text) {
                return `
                    <div class="max-w-[94%] rounded-2xl p-2.5 bg-white/80 dark:bg-slate-900/70 border border-dashed border-slate-300 dark:border-slate-700 text-xs">
                        <div class="flex items-center flex-wrap gap-1.5 mb-1.5">
                            <span class="text-[10px] font-extrabold text-sky-600 dark:text-sky-400">⚙️ ${escapeHtml(trRem('AI 背景作業步驟', 'Agent Background Activity', 'AI バックグラウンド作業'))}</span>
                            ${modelPill}
                            ${tsLabel ? `<span class="text-[9.5px] text-slate-400 ml-auto">${escapeHtml(tsLabel)}</span>` : ''}
                        </div>
                        ${thinkingBlock}
                        ${toolsBlock}
                    </div>
                `;
            }

            return `
                <div class="flex justify-start">
                    <div class="max-w-[94%] px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed shadow-2xs space-y-1">
                        <div class="flex items-center flex-wrap gap-1.5 pb-1 border-b border-slate-100 dark:border-slate-800">
                            <span class="text-[10.5px] font-black text-brand-600 dark:text-brand-400">🤖 Antigravity</span>
                            ${modelPill}
                            ${tokPill}
                            ${tsLabel ? `<span class="text-[9.5px] text-slate-400 ml-auto">${escapeHtml(tsLabel)}</span>` : ''}
                        </div>
                        ${thinkingBlock}
                        ${toolsBlock}
                        <div class="break-words">${renderRemoteMarkdown(m.text || '')}</div>
                    </div>
                </div>
            `;
        }).join('');

        return `${loadMoreHtml}${itemsHtml}`;
    }

    function updateRemoteMessagesDomInPlace() {
        const box = document.getElementById('adminRemoteConvMessagesBox');
        if (!box || remoteDetailSubTab !== 'timeline') return;
        const wasNearBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 80;
        box.innerHTML = buildRemoteTimelineMarkup();
        bindRemoteTimelineOnlyEvents();
        if (wasNearBottom) box.scrollTop = box.scrollHeight;
    }

    function buildRemoteArtifactsMarkup() {
        const artifacts = (selectedRemoteConvData && Array.isArray(selectedRemoteConvData.artifacts)) ? selectedRemoteConvData.artifacts : [];
        const previewHtml = remoteArtifactPreview
            ? `<div class="mb-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-brand-300 dark:border-brand-700 space-y-2">
                <div class="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-700">
                    <span class="text-xs font-black text-slate-900 dark:text-white truncate">📄 ${escapeHtml(remoteArtifactPreview.name)}</span>
                    <button type="button" id="adminRemoteCloseArtifactBtn" class="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold cursor-pointer">✕ ${escapeHtml(trRem('關閉預覽', 'Close', '閉じる'))}</button>
                </div>
                ${remoteArtifactPreview.loading
                    ? `<div class="py-6 text-center text-xs text-slate-400"><i class="fa-solid fa-circle-notch fa-spin mr-1"></i>${escapeHtml(trRem('載入檔案中...', 'Loading...', '読み込み中...'))}</div>`
                    : remoteArtifactPreview.error
                        ? `<div class="text-xs text-rose-500 font-bold">⚠️ ${escapeHtml(remoteArtifactPreview.error)}</div>`
                        : remoteArtifactPreview.kind === 'image' && remoteArtifactPreview.blobUrl
                            ? `<div class="text-center"><img src="${escapeHtml(remoteArtifactPreview.blobUrl)}" alt="${escapeHtml(remoteArtifactPreview.name)}" class="max-h-72 mx-auto rounded-lg border border-slate-200 dark:border-slate-700"></div>`
                            : `<div class="text-xs leading-relaxed max-h-64 overflow-y-auto">${renderRemoteMarkdown(remoteArtifactPreview.content || '')}</div>`
                }
               </div>`
            : '';

        if (artifacts.length === 0) {
            return `${previewHtml}<div class="py-10 text-center text-xs text-slate-400">${escapeHtml(trRem('此對話目前尚無可預覽的企劃書 (.md) 或驗證截圖', 'No markdown artifacts or screenshots in this conversation yet', 'この会話にはまだドキュメントやスクリーンショットがありません'))}</div>`;
        }

        return `${previewHtml}<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${artifacts.map((a) => {
            const icon = a.kind === 'image' ? '🖼️' : '📝';
            const catLabel = a.category === 'screenshot'
                ? trRem('驗證截圖', 'Screenshot', 'スクショ')
                : a.category === 'upload'
                    ? trRem('上傳圖片', 'Upload', 'アップロード')
                    : trRem('企劃／報告', 'Artifact', 'ドキュメント');
            return `
                <button type="button" data-remote-artifact-path="${escapeHtml(a.relPath)}" data-remote-artifact-name="${escapeHtml(a.name)}" data-remote-artifact-kind="${escapeHtml(a.kind)}"
                    class="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-400 text-left transition cursor-pointer">
                    <div class="flex items-center justify-between gap-1.5">
                        <span class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${icon} ${escapeHtml(a.name)}</span>
                        <span class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9.5px] font-bold text-slate-500 shrink-0">${escapeHtml(catLabel)}</span>
                    </div>
                    <div class="text-[10px] text-slate-400 mt-0.5">${a.sizeKb} KB · ${a.mtime ? escapeHtml(new Date(a.mtime).toLocaleString()) : ''}</div>
                </button>
            `;
        }).join('')}</div>`;
    }

    function renderAdminRemoteHtml() {
        const cfg = getSavedRemoteConfig();
        const isOnline = Boolean(remoteStatus && remoteStatus.ok);
        const agyOk = Boolean(isOnline && remoteStatus.antigravity && remoteStatus.antigravity.reachable);
        const buildRunning = Boolean(remoteBuildJob && remoteBuildJob.status === 'running');
        const isProd = remoteBuildDraft.targetEnv !== 'staging';
        const catalog = getRemoteModelCatalog();
        const selectedModelObj = catalog.find((m) => m.family === remoteModelPref.family) || null;
        const resolvedModelId = resolveActiveRemoteModelId();
        const activeConvMeta = selectedRemoteConvData?.conversation || remoteConversations.find((c) => c.id === selectedRemoteConvId) || null;
        const artifactCount = (selectedRemoteConvData && Array.isArray(selectedRemoteConvData.artifacts)) ? selectedRemoteConvData.artifacts.length : 0;

        const statusPill = isLoadingRemoteStatus
            ? `<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold">⏳ ${escapeHtml(trRem('連線檢測中...', 'Connecting...', '接続確認中...'))}</span>`
            : isOnline
                ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">🟢 ${escapeHtml(trRem('本機橋接已連線', 'PC Bridge Online', 'PCブリッジ接続済み'))} (${escapeHtml(remoteStatus.hostname || 'PC')})</span>`
                : `<span class="px-2.5 py-1 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-extrabold">⚪ ${escapeHtml(trRem('尚未連線', 'Offline', '未接続'))}</span>`;

        const filterPills = [
            { id: 'all', label: trRem(`全部 (${remoteConvCounts.all})`, `All (${remoteConvCounts.all})`, `すべて (${remoteConvCounts.all})`) },
            { id: 'running', label: trRem(`執行中 (${remoteConvCounts.running})`, `Running (${remoteConvCounts.running})`, `実行中 (${remoteConvCounts.running})`) },
            { id: 'pinned', label: `📌 ${remoteConvCounts.pinned}` },
            { id: 'starred', label: `⭐ ${remoteConvCounts.starred}` },
            { id: 'archived', label: trRem(`📦 封存 (${remoteConvCounts.archived})`, `📦 Archived (${remoteConvCounts.archived})`, `📦 アーカイブ (${remoteConvCounts.archived})`) }
        ];

        const convRowsHtml = remoteConversations.length > 0
            ? remoteConversations.map((c) => {
                const active = c.id === selectedRemoteConvId;
                const running = c.runState === 'RUN_STATE_RUNNING';
                return `
                    <button type="button" data-remote-conv-id="${escapeHtml(c.id)}"
                        class="w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${active
                            ? 'bg-brand-50 dark:bg-brand-950/50 border-brand-400 dark:border-brand-600 shadow-2xs'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-brand-300'}">
                        <div class="flex items-center justify-between gap-1.5">
                            <span class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${c.pinned ? '📌 ' : ''}${c.starred ? '⭐ ' : ''}${escapeHtml(c.title || trRem('未命名對話', 'Untitled', '無題の会話'))}</span>
                            <span class="text-[10px] font-bold shrink-0 ${running ? 'text-sky-600 animate-pulse' : 'text-emerald-600'}">${running ? '🔵' : '🟢'}</span>
                        </div>
                        <div class="flex items-center justify-between gap-1 mt-0.5 text-[10px] text-slate-400">
                            <span class="truncate">${c.updateTime ? escapeHtml(new Date(c.updateTime).toLocaleString()) : escapeHtml(c.id.slice(0, 12))}</span>
                            ${c.archived ? `<span class="px-1 rounded bg-slate-200 dark:bg-slate-700 text-[9px] shrink-0">${escapeHtml(trRem('封存', 'Archived', '保管'))}</span>` : ''}
                        </div>
                    </button>
                `;
            }).join('')
            : `<div class="py-8 text-center text-xs text-slate-400">${escapeHtml(isLoadingRemoteConvs ? trRem('讀取全部對話中...', 'Loading conversations...', '会話一覧を読み込み中...') : trRem('找不到符合條件的 Antigravity 對話', 'No matching conversations', '該当する会話がありません'))}</div>`;

        const effortButtonsHtml = (selectedModelObj && Array.isArray(selectedModelObj.efforts) && selectedModelObj.efforts.length > 0)
            ? `<div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-0.5">${escapeHtml(trRem('思考深度：', 'Reasoning Effort:', '思考レベル：'))}</span>
                ${selectedModelObj.efforts.map((eff) => {
                    const activeEff = (selectedModelObj.efforts.includes(remoteModelPref.effort) ? remoteModelPref.effort : selectedModelObj.defaultEffort) === eff;
                    return `<button type="button" data-remote-effort="${escapeHtml(eff)}" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${activeEff
                        ? 'bg-brand-600 text-white border-brand-600 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:border-brand-400'}">${escapeHtml(getEffortDisplayLabel(eff))}</button>`;
                }).join('')}
               </div>`
            : (remoteModelPref.family === '__custom__'
                ? `<input id="adminRemoteCustomModelInput" type="text" value="${escapeHtml(remoteModelPref.customId || '')}" placeholder="${escapeHtml(trRem('輸入任意官方 Model ID（例如 gemini-4-neon-xhigh）', 'Enter custom Model ID (e.g. gemini-4-neon-xhigh)', '任意の Model ID を入力'))}" class="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white">`
                : `<span class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(trRem('此別名自動套用官方預設深度', 'Uses official default reasoning tier', '公式デフォルトの思考レベルを自動適用'))}</span>`);

        const buildLogsHtml = remoteBuildLogs.length > 0
            ? remoteBuildLogs.map((l) => `<div class="${l.level === 'err' ? 'text-rose-400' : 'text-emerald-300/90'} leading-relaxed"><span class="text-slate-500 mr-1.5">[${escapeHtml(l.ts || '')}]</span>${escapeHtml(l.text || '')}</div>`).join('')
            : `<div class="text-slate-500">${escapeHtml(trRem('尚未執行遠端建置；按下上方「確認開始建置並上傳」即可即時查看電腦端終端輸出。', 'No build logs yet. Click Start Build above to stream live output.', 'まだビルドログはありません。上のボタンで開始すると出力が表示されます。'))}</div>`;

        return `
            <div class="space-y-4">
                <!-- 1. 連線設定、電腦端健康狀態與官方 Remote Control 快捷入口 -->
                <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-sm font-black text-slate-900 dark:text-white">🖥️ ${escapeHtml(trRem('本機 Windows 遠端橋接（Tailscale HTTPS）', 'Local PC Bridge (Tailscale HTTPS)', 'ローカルPCブリッジ（Tailscale HTTPS）'))}</span>
                            ${statusPill}
                        </div>
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <a href="${OFFICIAL_REMOTE_CONTROL_URL}" target="_blank" rel="noopener noreferrer"
                                class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition shadow-2xs inline-flex items-center gap-1">
                                📱 ${escapeHtml(trRem('開啟官方 Remote Control', 'Official Remote Control', '公式 Remote Control'))}
                            </a>
                            <button type="button" id="adminRemoteRefreshBtn" class="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-brand-400 cursor-pointer">
                                🔄 ${escapeHtml(trRem('刷新狀態', 'Refresh', '更新'))}
                            </button>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label class="block text-[11px] font-bold text-slate-500 mb-1">${escapeHtml(trRem('Tailscale HTTPS 橋接網址', 'Tailscale HTTPS Bridge URL', 'Tailscale HTTPS URL'))}</label>
                            <input id="adminRemoteUrlInput" type="url" value="${escapeHtml(cfg.url)}" placeholder="https://huane82.tailee5605.ts.net"
                                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white">
                        </div>
                        <div>
                            <label class="block text-[11px] font-bold text-slate-500 mb-1">${escapeHtml(trRem('32 碼本機配對密鑰（雙重驗證）', '32-Char Local Pairing Token', '32文字ペアリングキー'))}</label>
                            <div class="flex gap-1.5">
                                <input id="adminRemoteTokenInput" type="password" value="${escapeHtml(cfg.token)}" placeholder="${escapeHtml(trRem('貼上 啟動遠端中控橋接.bat 顯示的密鑰', 'Paste 32-char token from PC bridge', 'PCブリッジに表示されたキーを貼付'))}"
                                    class="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white">
                                <button type="button" id="adminRemoteSaveConnBtn" class="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold shrink-0 cursor-pointer">
                                    ${escapeHtml(trRem('連線', 'Connect', '接続'))}
                                </button>
                            </div>
                        </div>
                    </div>

                    ${remoteStatusError ? `
                        <div class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
                            ⚠️ ${escapeHtml(remoteStatusError)} — ${escapeHtml(trRem('請確認電腦已登入 Tailscale 並執行「啟動遠端中控橋接.bat」。', 'Ensure Tailscale is signed in and local bridge is running on your PC.', 'PCでTailscaleにログインし、ブリッジが起動しているか確認してください。'))}
                        </div>
                    ` : ''}

                    ${isOnline ? `
                        <div class="flex flex-wrap items-center gap-1.5 pt-1">
                            <span class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold">🌿 Git: ${escapeHtml(remoteStatus.git?.branch || 'main')} (${Number(remoteStatus.git?.dirtyCount) || 0} ${escapeHtml(trRem('未提交', 'dirty', '未コミット'))})</span>
                            <span class="px-2 py-1 rounded-lg ${agyOk ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'} text-[10px] font-bold">
                                🤖 Antigravity: ${escapeHtml(agyOk ? trRem('已接通', 'Connected', '接続済み') : trRem('待重整連線', 'Not Linked', '未連携'))}
                            </span>
                            ${formatRemoteInstallerRow('🍎 IPA', remoteStatus.installers?.iosIpa)}
                            ${formatRemoteInstallerRow('🤖 APK', remoteStatus.installers?.androidApk)}
                            ${formatRemoteInstallerRow('🪟 EXE', remoteStatus.installers?.windowsExe)}
                        </div>
                    ` : ''}
                </div>

                <!-- 2. Antigravity 完整版遠端工作區（全量對話管理＋完整時間軸＋思考/工具/Artifacts＋全模型低中高極高） -->
                <div class="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3 shadow-2xs">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h4 class="text-sm font-black text-slate-900 dark:text-white">🤖 ${escapeHtml(trRem('Antigravity 完整對話紀錄與多模型控制台', 'Antigravity Full Conversations & Model Console', 'Antigravity 会話履歴・マルチモデル制御'))}</h4>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(trRem('檢視全部對話時間軸、AI 思考過程、工具執行紀錄與 Artifacts 企劃截圖，自由切換全模型與低／中／高／極高深度', 'Inspect full transcripts, thinking, tool logs & artifacts, and dispatch with any model & reasoning effort', '全会話履歴・思考プロセス・ツール実行・ドキュメントを閲覧し、モデルと深度を自由に指定'))}</p>
                        </div>
                        <button type="button" id="adminRemoteReloadConvsBtn" ${!isOnline ? 'disabled' : ''} class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                            🔄 ${escapeHtml(trRem('同步全部對話', 'Sync All', 'すべて同期'))}
                        </button>
                    </div>

                    <!-- 搜尋列與 5 類篩選膠囊 -->
                    <div class="space-y-2">
                        <div class="flex flex-wrap items-center gap-2">
                            <input id="adminRemoteConvSearchInput" type="search" value="${escapeHtml(remoteConvSearch)}"
                                placeholder="${escapeHtml(trRem('搜尋對話標題、摘要或標籤...', 'Search conversation title, summary or tags...', 'タイトル・要約・タグを検索...'))}"
                                class="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
                            <div class="flex flex-wrap items-center gap-1">
                                ${filterPills.map((fp) => `
                                    <button type="button" data-remote-filter="${escapeHtml(fp.id)}"
                                        class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${remoteConvFilter === fp.id
                                            ? 'bg-brand-600 text-white shadow-2xs'
                                            : 'bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'}">${escapeHtml(fp.label)}</button>
                                `).join('')}
                            </div>
                        </div>
                    </div>

                    <!-- 對話列表與完整閱讀區 -->
                    <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
                        <div class="lg:col-span-4 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                            ${convRowsHtml}
                        </div>
                        <div class="lg:col-span-8 flex flex-col rounded-2xl bg-slate-50/80 dark:bg-slate-900/55 border border-slate-200 dark:border-slate-700 overflow-hidden">
                            ${activeConvMeta ? `
                                <div class="px-3 py-2 bg-white/90 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 space-y-1.5">
                                    <div class="flex items-center justify-between gap-2 flex-wrap">
                                        <div class="min-w-0 flex items-center gap-1.5 flex-wrap">
                                            <span class="text-xs font-black text-slate-900 dark:text-white truncate">${escapeHtml(activeConvMeta.title || trRem('對話詳情', 'Conversation', '会話詳細'))}</span>
                                            ${activeConvMeta.lastModel ? `<span class="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-[9.5px] font-bold">${escapeHtml(activeConvMeta.lastModel)}</span>` : ''}
                                            <span class="text-[10px] font-bold ${activeConvMeta.runState === 'RUN_STATE_RUNNING' ? 'text-sky-600 animate-pulse' : 'text-emerald-600'}">${activeConvMeta.runState === 'RUN_STATE_RUNNING' ? trRem('🔵 執行中', '🔵 Running', '🔵 実行中') : '🟢 IDLE'}</span>
                                        </div>
                                        <div class="flex items-center gap-1 shrink-0">
                                            <button type="button" id="adminRemotePinConvBtn" title="${escapeHtml(trRem('釘選／取消釘選', 'Pin / Unpin', 'ピン留め'))}" class="px-2 py-1 rounded-lg text-xs cursor-pointer ${activeConvMeta.pinned ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-700' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'}">📌</button>
                                            <button type="button" id="adminRemoteStarConvBtn" title="${escapeHtml(trRem('星號收藏', 'Star / Unstar', 'お気に入り'))}" class="px-2 py-1 rounded-lg text-xs cursor-pointer ${activeConvMeta.starred ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-700' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'}">⭐</button>
                                            <button type="button" id="adminRemoteRenameConvBtn" title="${escapeHtml(trRem('重新命名', 'Rename', '名前変更'))}" class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs cursor-pointer">✏️</button>
                                            <button type="button" id="adminRemoteArchiveConvBtn" title="${escapeHtml(activeConvMeta.archived ? trRem('取消封存', 'Unarchive', 'アーカイブ解除') : trRem('封存對話', 'Archive', 'アーカイブ'))}" class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs cursor-pointer">📦</button>
                                            <button type="button" id="adminRemoteDeleteConvBtn" title="${escapeHtml(trRem('永久刪除', 'Delete', '完全削除'))}" class="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs cursor-pointer">🗑️</button>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1.5">
                                        <button type="button" data-remote-detail-tab="timeline" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${remoteDetailSubTab === 'timeline' ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">
                                            💬 ${escapeHtml(trRem(`對話時間軸 (${selectedRemoteConvData?.totalTurns || 0})`, `Timeline (${selectedRemoteConvData?.totalTurns || 0})`, `タイムライン (${selectedRemoteConvData?.totalTurns || 0})`))}
                                        </button>
                                        <button type="button" data-remote-detail-tab="artifacts" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${remoteDetailSubTab === 'artifacts' ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">
                                            📄 ${escapeHtml(trRem(`Artifacts 企劃與截圖 (${artifactCount})`, `Artifacts & Shots (${artifactCount})`, `ドキュメント＆画像 (${artifactCount})`))}
                                        </button>
                                    </div>
                                    ${(selectedRemoteConvData && selectedRemoteConvData.health && selectedRemoteConvData.health.level !== 'ok') ? (() => {
                                        const h = selectedRemoteConvData.health;
                                        const isQuota = h.level === 'quota';
                                        const fb = h.suggestedFallback;
                                        const headline = isQuota
                                            ? trRem(`🚨 模型額度已達上限或觸發限流（${h.affectedModel || '目前模型'}）`, `🚨 Quota / Rate Limit Reached (${h.affectedModel || 'current model'})`, `🚨 モデル上限／レート制限に到達（${h.affectedModel || '現在のモデル'}）`)
                                            : (h.waitingLong
                                                ? trRem(`🐢 回應等待已逾 ${h.lastEventAgeSec} 秒，可能處於低速模式或排隊思考中`, `🐢 Waiting ${h.lastEventAgeSec}s — may be in slow mode or heavy queue`, `🐢 応答待機 ${h.lastEventAgeSec} 秒経過（低速モードまたは混雑中の可能性）`)
                                                : trRem(`🐢 機房高負載／排隊重試中（近期重試 ${h.retryCount} 次，可能觸發降速）`, `🐢 High Load / Queue Retries (${h.retryCount} recent retries — possible slow mode)`, `🐢 サーバー高負荷／リトライ中（直近 ${h.retryCount} 回・低速の可能性）`));
                                        return `
                                            <div class="p-2.5 rounded-xl border text-[11px] space-y-1.5 ${isQuota
                                                ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
                                                : 'bg-amber-50 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'}">
                                                <div class="font-extrabold">${escapeHtml(headline)}</div>
                                                ${h.lastErrorText ? `<div class="font-mono text-[10px] opacity-85 truncate">${escapeHtml(h.lastErrorText)}</div>` : ''}
                                                <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                    ${fb ? `<button type="button" id="adminRemoteSwitchFallbackBtn" data-fb-family="${escapeHtml(fb.family)}" data-fb-effort="${escapeHtml(fb.effort || '')}" data-fb-label="${escapeHtml(fb.label)}"
                                                        class="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[10.5px] font-extrabold cursor-pointer">⚡ ${escapeHtml(trRem(`改用 ${fb.label} 繼續`, `Switch to ${fb.label}`, `${fb.label} に切替`))}</button>` : ''}
                                                    <a href="${OFFICIAL_REMOTE_CONTROL_URL}" target="_blank" rel="noopener noreferrer"
                                                        class="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-800 border border-current/25 text-[10.5px] font-bold">📊 ${escapeHtml(trRem('查看官方剩餘配額', 'Check Official Quota', '公式残量を確認'))}</a>
                                                </div>
                                            </div>
                                        `;
                                    })() : ''}
                                </div>
                            ` : ''}
                            <div id="adminRemoteConvMessagesBox" class="p-3 max-h-[360px] overflow-y-auto space-y-2.5">
                                ${remoteDetailSubTab === 'artifacts' ? buildRemoteArtifactsMarkup() : buildRemoteTimelineMarkup()}
                            </div>
                        </div>
                    </div>

                    <!-- 全模型＋思考強度（低／中／高／極高）派工輸入區 -->
                    <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/65 border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <!-- 延續既有對話 vs 開啟新對話切換 -->
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <button type="button" data-remote-compose-mode="continue" ${!activeConvMeta ? 'disabled' : ''}
                                    class="px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer disabled:opacity-45 ${(remoteContinueMode && activeConvMeta)
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'}">
                                    🔗 ${escapeHtml(trRem('延續目前對話脈絡派工', 'Continue Selected Context', '選択中の会話を引き継ぐ'))}
                                </button>
                                <button type="button" data-remote-compose-mode="new"
                                    class="px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${(!remoteContinueMode || !activeConvMeta)
                                        ? 'bg-brand-600 text-white border-brand-600'
                                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'}">
                                    ✨ ${escapeHtml(trRem('開啟全新對話', 'New Conversation', '新規会話を作成'))}
                                </button>
                            </div>
                            <span class="px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-[10.5px] font-mono font-bold text-slate-700 dark:text-slate-300">
                                Model ID: ${escapeHtml(resolvedModelId)}
                            </span>
                        </div>

                        <!-- 完整模型家族＋低中高極高選擇器 -->
                        <div class="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                            <div class="md:col-span-5">
                                <select id="adminRemoteModelFamilySelect" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-extrabold text-slate-900 dark:text-white">
                                    ${catalog.map((m) => `<option value="${escapeHtml(m.family)}" ${remoteModelPref.family === m.family ? 'selected' : ''}>${escapeHtml(m.label)} (${escapeHtml(m.provider)})</option>`).join('')}
                                    <option value="__custom__" ${remoteModelPref.family === '__custom__' ? 'selected' : ''}>✏️ ${escapeHtml(trRem('自訂 Model ID...', 'Custom Model ID...', 'カスタム Model ID...'))}</option>
                                </select>
                            </div>
                            <div class="md:col-span-7">
                                ${effortButtonsHtml}
                            </div>
                        </div>

                        <input id="adminRemoteNewConvTitle" type="text" value="${escapeHtml(remoteTitleDraft)}"
                            placeholder="${escapeHtml(trRem('任務標題（選填；延續對話時留空將自動命名）', 'Task title (optional)', 'タスクタイトル（任意）'))}"
                            class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
                        <textarea id="adminRemotePromptInput" rows="3"
                            placeholder="${escapeHtml((remoteContinueMode && activeConvMeta)
                                ? trRem(`輸入要延續「${activeConvMeta.title}」的後續指令或需求...`, `Continue "${activeConvMeta.title}" with your next instruction...`, `「${activeConvMeta.title}」の続きの指示を入力...`)
                                : trRem('輸入想交辦給 Antigravity 的新需求、修 Bug 指令或提問...', 'Type your prompt or task for Antigravity...', 'Antigravity への指示や質問を入力...'))}"
                            class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">${escapeHtml(remotePromptDraft)}</textarea>

                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-[10.5px] text-slate-500 dark:text-slate-400">
                                ${(remoteContinueMode && activeConvMeta)
                                    ? escapeHtml(trRem(`將自動附帶原對話（${activeConvMeta.title}）最近脈絡送出執行`, `Will attach recent context from "${activeConvMeta.title}"`, `元の会話の文脈を引き継いで実行します`))
                                    : escapeHtml(trRem('需要即時核准權限彈窗時，請點上方「開啟官方 Remote Control」', 'For live permission prompts, use Official Remote Control above', '権限承認が必要な場合は上の公式 Remote Control をご利用ください'))}
                            </span>
                            <button type="button" id="adminRemoteSendPromptBtn" ${(!isOnline || !agyOk || remoteSendingPrompt) ? 'disabled' : ''}
                                class="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer">
                                ✨ ${escapeHtml(remoteSendingPrompt ? trRem('發送中...', 'Sending...', '送信中...') : trRem('送出給 Antigravity 執行', 'Send to Antigravity', 'Antigravity へ送信'))}
                            </button>
                        </div>
                    </div>
                </div>

                <!-- 3. 遠端觸發三端建置與 Google 雲端硬碟雙軌發佈 -->
                <div class="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3 shadow-2xs">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h4 class="text-sm font-black text-slate-900 dark:text-white">🚀 ${escapeHtml(trRem('遠端一鍵建置並上傳 Google 雲端硬碟', 'Remote Build & Google Drive Release', 'リモート一括ビルド＆Googleドライブ配布'))}</h4>
                            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(trRem('不改設定直接點確認＝預設全三端一次到位；正式服已升級雲端伺服器端秒速同步「你看不到我」', 'Click Confirm for all 3 platforms; prod now uses instant server-side Drive mirroring', '設定そのまま実行で全3プラットフォーム一括ビルド＆高速同期'))}</p>
                        </div>
                        <span id="adminRemoteBuildStatusBadge" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold ${buildRunning ? 'bg-sky-100 text-sky-700 animate-pulse' : (remoteBuildJob?.status === 'success' ? 'bg-emerald-100 text-emerald-700' : (remoteBuildJob?.status === 'failed' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'))}">
                            ${escapeHtml(buildRunning
                                ? trRem('⏳ 建置與上傳執行中...', '⏳ Building & Uploading...', '⏳ ビルド＆アップロード中...')
                                : remoteBuildJob?.status === 'success'
                                    ? trRem('✅ 建置與上傳完成', '✅ Completed', '✅ 完了')
                                    : remoteBuildJob?.status === 'failed'
                                        ? trRem('❌ 執行失敗', '❌ Failed', '❌ 失敗')
                                        : trRem('待命中', 'Idle', '待機中'))}
                        </span>
                    </div>

                    <!-- 目標環境雙軌選擇 -->
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button type="button" data-remote-env="prod" class="p-3 rounded-xl border-2 text-left transition cursor-pointer ${isProd
                            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/35'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 hover:border-slate-300'}">
                            <div class="text-xs font-black text-emerald-700 dark:text-emerald-300">🚀 ${escapeHtml(trRem('正式服（連帶更新測試服）', 'Production (+ Sync Staging)', '本番環境（テスト環境も同時更新）'))}</div>
                            <div class="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">${escapeHtml(trRem('推 main + staging 分支 → 覆蓋 lzhcard/蘋果・安卓・Windows電腦 並秒速鏡像至「你看不到我」', 'Push main + staging → Overwrite public folders & mirror to private staging folder', 'main+stagingへpushし公開＆非公開フォルダを同時更新'))}</div>
                        </button>
                        <button type="button" data-remote-env="staging" class="p-3 rounded-xl border-2 text-left transition cursor-pointer ${!isProd
                            ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/35'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 hover:border-slate-300'}">
                            <div class="text-xs font-black text-amber-700 dark:text-amber-300">🧪 ${escapeHtml(trRem('僅測試服（私人資料夾）', 'Staging Only (Private Folder)', 'テスト環境のみ（非公開フォルダ）'))}</div>
                            <div class="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">${escapeHtml(trRem('只推 staging 分支 → 僅傳入「lzhcard/你看不到我」內的蘋果／安卓／Windows（不動正式區）', 'Push staging only → Upload only to private folder (production untouched)', 'stagingのみpushし非公開テストフォルダのみ更新'))}</div>
                        </button>
                    </div>

                    <!-- 三端輸出可複選 -->
                    <div class="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                        <span class="text-slate-500 dark:text-slate-400 text-[11px]">${escapeHtml(trRem('輸出平台（可複選）：', 'Platforms:', '出力対象：'))}</span>
                        <label class="inline-flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" id="adminRemotePlatIos" ${remoteBuildDraft.ios ? 'checked' : ''} class="w-4 h-4 accent-brand-600">
                            <span>🍎 iOS (.ipa → D:\)</span>
                        </label>
                        <label class="inline-flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" id="adminRemotePlatAndroid" ${remoteBuildDraft.android ? 'checked' : ''} class="w-4 h-4 accent-brand-600">
                            <span>🤖 Android (.apk)</span>
                        </label>
                        <label class="inline-flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" id="adminRemotePlatWindows" ${remoteBuildDraft.windows ? 'checked' : ''} class="w-4 h-4 accent-brand-600">
                            <span>🪟 Windows (.exe)</span>
                        </label>
                    </div>

                    <!-- Git Commit 與選用 Hosting -->
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                        <div class="sm:col-span-2">
                            <input id="adminRemoteCommitMsg" type="text" value="${escapeHtml(remoteBuildDraft.commitMessage)}"
                                placeholder="${escapeHtml(trRem('Commit 說明（留空自動填入今日日期時間，例：2026-12-04 01:45）', 'Commit message (leave blank to auto-fill current date & time)', 'コミットメッセージ（空欄時は現在日時を自動入力）'))}"
                                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white">
                        </div>
                        <div class="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            <label class="inline-flex items-center gap-1.5 cursor-pointer">
                                <input type="checkbox" id="adminRemoteAutoPush" ${remoteBuildDraft.autoPush ? 'checked' : ''} class="w-4 h-4 accent-brand-600">
                                <span>${escapeHtml(trRem('自動 git push', 'Auto git push', '自動 git push'))}</span>
                            </label>
                            <label class="inline-flex items-center gap-1.5 cursor-pointer">
                                <input type="checkbox" id="adminRemoteDeployHosting" ${remoteBuildDraft.deployHosting ? 'checked' : ''} class="w-4 h-4 accent-emerald-600">
                                <span>${escapeHtml(trRem('同步網頁版', 'Deploy Web', 'Web版も更新'))}</span>
                            </label>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" id="adminRemoteStartBuildBtn" ${(!isOnline || buildRunning) ? 'disabled' : ''}
                            class="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-sm transition cursor-pointer">
                            🚀 ${escapeHtml(isProd
                                ? trRem('確認開始建置並上傳（正式服＋測試服全更新）', 'Confirm Build & Upload (Prod + Staging)', 'ビルド＆アップロード開始（本番＋テスト全更新）')
                                : trRem('確認開始建置並上傳（僅測試服 → 你看不到我）', 'Confirm Build & Upload (Staging Private Only)', 'ビルド＆アップロード開始（テスト非公開のみ）'))}
                        </button>
                        ${buildRunning ? `
                            <button type="button" id="adminRemoteCancelBuildBtn" class="min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer">
                                🛑 ${escapeHtml(trRem('中止任務', 'Cancel', '中止'))}
                            </button>
                        ` : ''}
                    </div>

                    <div id="adminRemoteBuildLogBox" class="p-3 rounded-xl bg-slate-950 text-slate-100 font-mono text-[11px] max-h-56 overflow-y-auto border border-slate-800 space-y-0.5">
                        ${buildLogsHtml}
                    </div>
                </div>
            </div>
        `;
    }

    function bindRemoteTimelineOnlyEvents() {
        const loadOlderBtn = document.getElementById('adminRemoteLoadOlderBtn');
        if (loadOlderBtn) loadOlderBtn.onclick = () => loadOlderRemoteMessages();

        const closeArtBtn = document.getElementById('adminRemoteCloseArtifactBtn');
        if (closeArtBtn) {
            closeArtBtn.onclick = () => {
                revokeRemoteArtifactBlob();
                remoteArtifactPreview = null;
                renderAdminBody();
            };
        }

        document.querySelectorAll('[data-remote-artifact-path]').forEach((btn) => {
            btn.onclick = () => {
                openRemoteArtifactPreview(
                    btn.getAttribute('data-remote-artifact-path'),
                    btn.getAttribute('data-remote-artifact-name'),
                    btn.getAttribute('data-remote-artifact-kind')
                );
            };
        });
    }

    function bindAdminRemoteEvents() {
        const saveConnBtn = document.getElementById('adminRemoteSaveConnBtn');
        if (saveConnBtn) {
            saveConnBtn.onclick = async () => {
                const urlVal = document.getElementById('adminRemoteUrlInput')?.value || '';
                const tokVal = document.getElementById('adminRemoteTokenInput')?.value || '';
                saveRemoteConfig(urlVal, tokVal);
                await refreshRemoteHubAll();
                renderAdminBody();
                if (remoteStatus && remoteStatus.ok && typeof global.showToast === 'function') {
                    global.showToast(trRem('🟢 已成功連線至本機遠端橋接伺服器！', '🟢 Connected to local PC bridge!', '🟢 ローカルPCブリッジに接続しました！'), 'success');
                }
            };
        }

        const refreshBtn = document.getElementById('adminRemoteRefreshBtn');
        if (refreshBtn) {
            refreshBtn.onclick = async () => {
                await refreshRemoteHubAll();
                renderAdminBody();
            };
        }

        document.querySelectorAll('[data-remote-env]').forEach((btn) => {
            btn.onclick = () => {
                remoteBuildDraft.targetEnv = btn.getAttribute('data-remote-env') === 'staging' ? 'staging' : 'prod';
                renderAdminBody();
            };
        });

        const bindChk = (id, key) => {
            const el = document.getElementById(id);
            if (el) el.onchange = () => { remoteBuildDraft[key] = Boolean(el.checked); };
        };
        bindChk('adminRemotePlatIos', 'ios');
        bindChk('adminRemotePlatAndroid', 'android');
        bindChk('adminRemotePlatWindows', 'windows');
        bindChk('adminRemoteAutoPush', 'autoPush');
        bindChk('adminRemoteDeployHosting', 'deployHosting');

        const commitInp = document.getElementById('adminRemoteCommitMsg');
        if (commitInp) {
            commitInp.oninput = () => { remoteBuildDraft.commitMessage = commitInp.value; };
        }

        const startBuildBtn = document.getElementById('adminRemoteStartBuildBtn');
        if (startBuildBtn) {
            startBuildBtn.onclick = async () => {
                if (!remoteBuildDraft.ios && !remoteBuildDraft.android && !remoteBuildDraft.windows) {
                    toast(trRem('請至少勾選一個輸出平台！', 'Please select at least one platform!', '出力対象を1つ以上選択してください！'), 'warning');
                    return;
                }
                startBuildBtn.disabled = true;
                try {
                    const data = await remoteBridgeFetch('/api/build/start', {
                        method: 'POST',
                        body: {
                            targetEnv: remoteBuildDraft.targetEnv,
                            platforms: {
                                ios: remoteBuildDraft.ios,
                                android: remoteBuildDraft.android,
                                windows: remoteBuildDraft.windows
                            },
                            autoPush: remoteBuildDraft.autoPush,
                            deployHosting: remoteBuildDraft.deployHosting,
                            commitMessage: remoteBuildDraft.commitMessage
                        }
                    });
                    remoteBuildJob = data.job || { status: 'running' };
                    remoteBuildLogs = Array.isArray(remoteBuildJob.logs) ? remoteBuildJob.logs.slice() : [];
                    remoteBuildLogOffset = Number(remoteBuildJob.totalLines) || remoteBuildLogs.length;
                    startRemoteBuildPolling();
                    renderAdminBody();
                    toast(trRem('🚀 已遠端啟動三端建置與雲端硬碟上架任務！', '🚀 Remote build & Drive upload started!', '🚀 リモートビルド＆アップロードを開始しました！'), 'success');
                } catch (err) {
                    toast(err.message || '啟動失敗', 'error');
                    renderAdminBody();
                }
            };
        }

        const cancelBuildBtn = document.getElementById('adminRemoteCancelBuildBtn');
        if (cancelBuildBtn) {
            cancelBuildBtn.onclick = async () => {
                try {
                    await remoteBridgeFetch('/api/build/cancel', { method: 'POST' });
                    await fetchRemoteBuildStatus(false);
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '中止失敗', 'error');
                }
            };
        }

        const reloadConvsBtn = document.getElementById('adminRemoteReloadConvsBtn');
        if (reloadConvsBtn) {
            reloadConvsBtn.onclick = async () => {
                await fetchRemoteConversations();
                if (selectedRemoteConvId) await fetchRemoteConversationDetail(selectedRemoteConvId, false);
                else renderAdminBody();
            };
        }

        const searchInp = document.getElementById('adminRemoteConvSearchInput');
        if (searchInp) {
            let searchTimer = null;
            searchInp.oninput = () => {
                remoteConvSearch = searchInp.value || '';
                if (searchTimer) clearTimeout(searchTimer);
                searchTimer = setTimeout(async () => {
                    await fetchRemoteConversations();
                    if (activeTab === 'remote') renderAdminBody();
                }, 260);
            };
        }

        document.querySelectorAll('[data-remote-filter]').forEach((btn) => {
            btn.onclick = async () => {
                remoteConvFilter = btn.getAttribute('data-remote-filter') || 'all';
                await fetchRemoteConversations();
                renderAdminBody();
            };
        });

        document.querySelectorAll('[data-remote-conv-id]').forEach((btn) => {
            btn.onclick = () => {
                const cid = btn.getAttribute('data-remote-conv-id');
                if (cid) fetchRemoteConversationDetail(cid, false);
            };
        });

        document.querySelectorAll('[data-remote-detail-tab]').forEach((btn) => {
            btn.onclick = () => {
                remoteDetailSubTab = btn.getAttribute('data-remote-detail-tab') === 'artifacts' ? 'artifacts' : 'timeline';
                renderAdminBody();
            };
        });

        const activeConvMeta = selectedRemoteConvData?.conversation || remoteConversations.find((c) => c.id === selectedRemoteConvId) || null;
        const switchFbBtn = document.getElementById('adminRemoteSwitchFallbackBtn');
        if (switchFbBtn) {
            switchFbBtn.onclick = () => {
                const fam = switchFbBtn.getAttribute('data-fb-family') || 'gemini-4-hydrogen';
                const eff = switchFbBtn.getAttribute('data-fb-effort') || '';
                const label = switchFbBtn.getAttribute('data-fb-label') || fam;
                remoteModelPref = { ...remoteModelPref, family: fam, effort: eff };
                saveRemoteModelPref(remoteModelPref);
                remoteContinueMode = true;
                if (!remotePromptDraft.trim()) {
                    remotePromptDraft = trRem('請繼續完成剛才中斷的任務。', 'Please continue the interrupted task from where it stopped.', '先ほど中断されたタスクの続きを進めてください。');
                }
                renderAdminBody();
                const pEl = document.getElementById('adminRemotePromptInput');
                if (pEl) pEl.focus();
                toast(trRem(`⚡ 已切換為替代模型「${label}」，按下送出即可接續執行！`, `⚡ Switched to fallback "${label}". Tap Send to continue!`, `⚡ 代替モデル「${label}」に切替えました。送信で再開できます！`), 'success');
            };
        }
        if (activeConvMeta) {
            const pinBtn = document.getElementById('adminRemotePinConvBtn');
            if (pinBtn) pinBtn.onclick = () => updateRemoteConversationMeta(activeConvMeta.id, { pinned: !activeConvMeta.pinned }, activeConvMeta.pinned ? trRem('已取消釘選', 'Unpinned', 'ピン解除') : trRem('已釘選至最上方', 'Pinned', 'ピン留めしました'));

            const starBtn = document.getElementById('adminRemoteStarConvBtn');
            if (starBtn) starBtn.onclick = () => updateRemoteConversationMeta(activeConvMeta.id, { starred: !activeConvMeta.starred }, activeConvMeta.starred ? trRem('已移除星號', 'Unstarred', 'お気に入り解除') : trRem('已加入星號收藏', 'Starred', 'お気に入り追加'));

            const renameBtn = document.getElementById('adminRemoteRenameConvBtn');
            if (renameBtn) {
                renameBtn.onclick = () => {
                    const nextTitle = typeof global.prompt === 'function'
                        ? global.prompt(trRem('請輸入新的對話標題：', 'Enter new conversation title:', '新しい会話タイトルを入力：'), activeConvMeta.title || '')
                        : null;
                    if (nextTitle !== null && nextTitle.trim()) {
                        updateRemoteConversationMeta(activeConvMeta.id, { title: nextTitle.trim() }, trRem('已重新命名對話', 'Renamed', '名前を変更しました'));
                    }
                };
            }

            const archiveBtn = document.getElementById('adminRemoteArchiveConvBtn');
            if (archiveBtn) archiveBtn.onclick = () => updateRemoteConversationMeta(activeConvMeta.id, { archived: !activeConvMeta.archived }, activeConvMeta.archived ? trRem('已取消封存對話', 'Unarchived', 'アーカイブ解除') : trRem('已封存該對話', 'Archived', 'アーカイブしました'));

            const deleteBtn = document.getElementById('adminRemoteDeleteConvBtn');
            if (deleteBtn) deleteBtn.onclick = () => deleteRemoteConversationById(activeConvMeta.id, activeConvMeta.title);
        }

        document.querySelectorAll('[data-remote-compose-mode]').forEach((btn) => {
            btn.onclick = () => {
                remoteContinueMode = btn.getAttribute('data-remote-compose-mode') === 'continue';
                renderAdminBody();
            };
        });

        const modelFamilySel = document.getElementById('adminRemoteModelFamilySelect');
        if (modelFamilySel) {
            modelFamilySel.onchange = () => {
                const fam = modelFamilySel.value || 'gemini-4-neon';
                const catalog = getRemoteModelCatalog();
                const obj = catalog.find((m) => m.family === fam);
                let nextEff = remoteModelPref.effort;
                if (obj && Array.isArray(obj.efforts) && obj.efforts.length > 0 && !obj.efforts.includes(nextEff)) {
                    nextEff = obj.defaultEffort || obj.efforts[obj.efforts.length - 1];
                }
                remoteModelPref = { ...remoteModelPref, family: fam, effort: nextEff };
                saveRemoteModelPref(remoteModelPref);
                renderAdminBody();
            };
        }

        document.querySelectorAll('[data-remote-effort]').forEach((btn) => {
            btn.onclick = () => {
                const eff = btn.getAttribute('data-remote-effort') || 'xhigh';
                remoteModelPref = { ...remoteModelPref, effort: eff };
                saveRemoteModelPref(remoteModelPref);
                renderAdminBody();
            };
        });

        const customModelInp = document.getElementById('adminRemoteCustomModelInput');
        if (customModelInp) {
            customModelInp.oninput = () => {
                remoteModelPref = { ...remoteModelPref, customId: customModelInp.value };
                saveRemoteModelPref(remoteModelPref);
            };
        }

        const titleInp = document.getElementById('adminRemoteNewConvTitle');
        if (titleInp) {
            titleInp.oninput = () => { remoteTitleDraft = titleInp.value; };
        }

        const promptInp = document.getElementById('adminRemotePromptInput');
        if (promptInp) {
            promptInp.oninput = () => { remotePromptDraft = promptInp.value; };
        }

        const sendPromptBtn = document.getElementById('adminRemoteSendPromptBtn');
        if (sendPromptBtn) {
            sendPromptBtn.onclick = async () => {
                const prompt = String(document.getElementById('adminRemotePromptInput')?.value || remotePromptDraft || '').trim();
                const title = String(document.getElementById('adminRemoteNewConvTitle')?.value || remoteTitleDraft || '').trim();
                if (!prompt) {
                    toast(trRem('請先輸入指令內容', 'Please enter a prompt', '指示内容を入力してください'), 'warning');
                    return;
                }
                const modelId = resolveActiveRemoteModelId();
                const shouldContinue = Boolean(remoteContinueMode && activeConvMeta && activeConvMeta.id);
                remoteSendingPrompt = true;
                renderAdminBody();
                try {
                    const payload = { prompt, title, model: modelId };
                    if (shouldContinue) {
                        payload.continueFromConversationId = activeConvMeta.id;
                        payload.continueFromTitle = activeConvMeta.title || '';
                    }
                    const data = await remoteBridgeFetch('/api/conversations', {
                        method: 'POST',
                        body: payload
                    });
                    remotePromptDraft = '';
                    remoteTitleDraft = '';
                    if (data.conversation && data.conversation.id) {
                        selectedRemoteConvId = data.conversation.id;
                        remoteDetailSubTab = 'timeline';
                        await fetchRemoteConversations();
                        await fetchRemoteConversationDetail(selectedRemoteConvId, false);
                        startRemoteConvPolling(selectedRemoteConvId);
                    }
                    toast(trRem(`✨ 已使用 ${modelId} 送出給 Antigravity 執行！`, `✨ Sent to Antigravity (${modelId})!`, `✨ ${modelId} で Antigravity に送信しました！`), 'success');
                } catch (err) {
                    toast(err.message || '送出失敗', 'error');
                } finally {
                    remoteSendingPrompt = false;
                    renderAdminBody();
                }
            };
        }

        bindRemoteTimelineOnlyEvents();

        const logBox = document.getElementById('adminRemoteBuildLogBox');
        if (logBox) logBox.scrollTop = logBox.scrollHeight;
        const msgBox = document.getElementById('adminRemoteConvMessagesBox');
        if (msgBox && remoteDetailSubTab === 'timeline' && !isLoadingOlderRemoteMsgs) {
            msgBox.scrollTop = msgBox.scrollHeight;
        }
    }

    async function fetchAdminReferrals() {
        isLoadingReferrals = true;
        adminReferralsError = '';
        try {
            const data = await adminApiFetch('/v1/admin/referrals');
            adminReferralsList = Array.isArray(data.links) ? data.links : [];
            adminReferralsSummary = data.summary || null;
        } catch (err) {
            adminReferralsError = err.message || '載入網紅優惠連結失敗（請確認後端已更新至 v15.5.0）';
        } finally {
            isLoadingReferrals = false;
        }
    }

    async function fetchReferralDetail(linkId) {
        if (!linkId) return;
        isLoadingReferralDetail = true;
        renderAdminBody();
        try {
            const data = await adminApiFetch(`/v1/admin/referrals/${encodeURIComponent(linkId)}/orders`);
            selectedReferralDetail = data;
        } catch (err) {
            toast(err.message || '讀取歸因訂單明細失敗', 'error');
        } finally {
            isLoadingReferralDetail = false;
            renderAdminBody();
        }
    }

    function copyTextToClipboard(text, okMsg) {
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(text).then(() => toast(okMsg, 'success')).catch(() => {
                    toast(text, 'info');
                });
                return;
            }
        } catch (_) {}
        toast(okMsg, 'success');
    }

    function exportReferralsCsv() {
        if (!adminReferralsList.length) {
            toast('目前沒有可匯出的網紅連結資料', 'warning');
            return;
        }
        const headers = [
            '優惠代碼', '網紅名稱', '狀態', '專屬連結', '首購折扣(%)', '談判分潤(%)',
            '點擊次數', '透過連結登入人數', '實際付費人數', '付費轉換率(%)',
            '有效訂單數', '是否產生收益', '累計總營收(NT$)', '扣除商店抽成預估淨利(NT$)',
            '預估應付分潤(NT$)', '備註'
        ];
        const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = adminReferralsList.map((l) => [
            l.code,
            l.influencerName,
            l.isActive ? '啟用中' : '已停用',
            l.shareUrl,
            l.discountPercent,
            l.commissionRate,
            l.clicks,
            l.boundUsers,
            l.payingUsers,
            l.conversionRate,
            l.orderCount,
            l.hasGeneratedRevenue ? '是' : '否',
            l.grossRevenueNtd,
            l.netRevenueNtd,
            l.estimatedCommissionNtd,
            l.note || ''
        ].map(csvEscape).join(','));

        const csvContent = '\uFEFF' + [headers.map(csvEscape).join(','), ...rows].join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const d = new Date();
        const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        a.href = url;
        a.download = `LZHCard_網紅收益談判報表_${ymd}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('✅ 已匯出網紅收益談判報表 CSV', 'success');
    }

    function renderAdminReferralsHtml() {
        const s = adminReferralsSummary || {
            activeLinks: 0,
            totalLinks: 0,
            totalClicks: 0,
            totalBoundUsers: 0,
            totalPayingUsers: 0,
            totalOrders: 0,
            totalGrossRevenueNtd: 0,
            totalNetRevenueNtd: 0,
            totalEstimatedCommissionNtd: 0
        };

        const kpiCards = `
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
                    <div class="text-[10px] font-bold text-slate-400">啟用連結 / 點擊</div>
                    <div class="text-sm font-black text-slate-900 dark:text-white mt-0.5">${s.activeLinks} 條 · ${Number(s.totalClicks || 0).toLocaleString()} 次</div>
                </div>
                <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
                    <div class="text-[10px] font-bold text-slate-400">導流登入 / 付費人數</div>
                    <div class="text-sm font-black text-indigo-600 dark:text-indigo-400 mt-0.5">${Number(s.totalBoundUsers || 0)} 人 → ${Number(s.totalPayingUsers || 0)} 付費</div>
                </div>
                <div class="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                    <div class="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">總帶來營收 / 預估淨利</div>
                    <div class="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-0.5">NT$ ${Number(s.totalGrossRevenueNtd || 0).toLocaleString()} <span class="text-[10px] font-bold opacity-80">(淨 ${Number(s.totalNetRevenueNtd || 0).toLocaleString()})</span></div>
                </div>
                <div class="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                    <div class="text-[10px] font-bold text-amber-700 dark:text-amber-300">累計預估網紅分潤</div>
                    <div class="text-sm font-black text-amber-700 dark:text-amber-300 mt-0.5">NT$ ${Number(s.totalEstimatedCommissionNtd || 0).toLocaleString()}</div>
                </div>
            </div>
        `;

        if (selectedReferralDetail) {
            const dLink = selectedReferralDetail.link || {};
            const dUsers = Array.isArray(selectedReferralDetail.users) ? selectedReferralDetail.users : [];
            const dOrders = Array.isArray(selectedReferralDetail.orders) ? selectedReferralDetail.orders : [];
            const validOrders = dOrders.filter((o) => !o.isRefunded);
            const sumGross = validOrders.reduce((acc, o) => acc + (o.grossAmountNtd || 0), 0);
            const sumNet = validOrders.reduce((acc, o) => acc + (o.netRevenueNtd || 0), 0);
            const sumComm = validOrders.reduce((acc, o) => acc + (o.estimatedCommissionNtd || 0), 0);

            return `
                <div class="space-y-3.5 text-xs">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <button type="button" id="adminRefBackBtn" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-extrabold cursor-pointer">
                            ← 返回所有網紅連結
                        </button>
                        <div class="flex items-center gap-2">
                            <span class="font-mono px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 font-black">${escapeHtml(dLink.code)}</span>
                            <span class="font-black text-slate-900 dark:text-white">${escapeHtml(dLink.influencerName || '')}</span>
                        </div>
                    </div>

                    <div class="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div><div class="text-[10px] text-slate-500">登入綁定人數</div><div class="font-black text-sm">${dUsers.length} 人</div></div>
                        <div><div class="text-[10px] text-slate-500">有效付費訂單</div><div class="font-black text-sm">${validOrders.length} 筆</div></div>
                        <div><div class="text-[10px] text-slate-500">總營收 / 淨利</div><div class="font-black text-sm text-emerald-700 dark:text-emerald-300">NT$ ${sumGross.toLocaleString()} / ${sumNet.toLocaleString()}</div></div>
                        <div><div class="text-[10px] text-slate-500">談判預估分潤 (${dLink.commissionRate || 0}%)</div><div class="font-black text-sm text-amber-700 dark:text-amber-300">NT$ ${sumComm.toLocaleString()}</div></div>
                    </div>

                    <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2">
                        <div class="font-black text-slate-800 dark:text-slate-100">💳 歸因付費訂單明細（${dOrders.length} 筆）</div>
                        ${dOrders.length === 0 ? `<div class="text-slate-400 py-3 text-center">此連結目前尚無付費訂單紀錄</div>` : `
                            <div class="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                                ${dOrders.map((o) => `
                                    <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border ${o.isRefunded ? 'border-rose-300 dark:border-rose-800 opacity-65' : 'border-slate-200/80 dark:border-slate-700'} flex items-center justify-between gap-2 flex-wrap">
                                        <div class="min-w-0">
                                            <div class="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                                <span>${escapeHtml(o.buyerNickname || o.buyerEmail || '玩家')}</span>
                                                <span class="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-mono">${escapeHtml(o.platform)}</span>
                                                ${o.isFirstDiscountApplied ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 text-[10px] font-bold">首購 9 折</span>' : '<span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 text-[10px] font-bold">續購歸因</span>'}
                                                ${o.isRefunded ? '<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">已退款扣回</span>' : ''}
                                            </div>
                                            <div class="text-[10.5px] text-slate-500 mt-0.5 font-mono">
                                                ${escapeHtml(o.productId)} · ${formatDateTime(o.createdAt)}${o.bonusNote ? ` · ${escapeHtml(o.bonusNote)}` : ''}
                                            </div>
                                        </div>
                                        <div class="text-right shrink-0">
                                            <div class="font-black text-emerald-600 dark:text-emerald-400">實收 NT$ ${o.grossAmountNtd}</div>
                                            <div class="text-[10px] text-slate-400">淨利 NT$ ${o.netRevenueNtd} · 分潤 NT$ ${o.estimatedCommissionNtd}</div>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>

                    <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2">
                        <div class="font-black text-slate-800 dark:text-slate-100">👥 透過此連結登入之玩家（${dUsers.length} 人）</div>
                        ${dUsers.length === 0 ? `<div class="text-slate-400 py-3 text-center">尚未有玩家透過此連結綁定登入</div>` : `
                            <div class="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                ${dUsers.map((u) => `
                                    <div class="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 flex-wrap">
                                        <div class="min-w-0">
                                            <span class="font-extrabold text-slate-800 dark:text-slate-100">${escapeHtml(u.nickname)}</span>
                                            <span class="ml-1.5 text-[10.5px] text-slate-400 font-mono">${escapeHtml(u.email || u.uid)}</span>
                                            <div class="text-[10px] text-slate-400">綁定時間：${formatDateTime(u.boundAt)} · 來源：${escapeHtml(u.platform)}</div>
                                        </div>
                                        <div class="text-right shrink-0">
                                            <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${u.totalGrossNtd > 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}">
                                                ${u.totalGrossNtd > 0 ? `已消費 NT$ ${u.totalGrossNtd} (${u.orderCount} 筆)` : '尚未付費'}
                                            </span>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>
            `;
        }

        const createForm = `
            <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="font-black text-slate-900 dark:text-white">✨ 建立自訂網紅專屬優惠連結（會員 & 儲值首次 9 折）</div>
                    <div class="flex items-center gap-1.5">
                        <button type="button" id="adminRefRefreshBtn" class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-bold cursor-pointer">🔄 重新整理</button>
                        <button type="button" id="adminRefExportCsvBtn" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer">📥 匯出談判 CSV</button>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input type="text" id="adminRefCodeInput" maxlength="40" placeholder="自訂連結代碼（例：KOL_MINA）" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold outline-none focus:ring-2 focus:ring-brand-500">
                    <input type="text" id="adminRefNameInput" maxlength="120" placeholder="網紅／合作方名稱（例：米娜學英文）" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold outline-none focus:ring-2 focus:ring-brand-500">
                    <div class="flex items-center gap-2">
                        <label class="text-[11px] font-bold text-slate-500 shrink-0">首購折扣 %</label>
                        <input type="number" id="adminRefDiscountInput" min="1" max="50" value="10" class="w-20 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold text-center">
                        <label class="text-[11px] font-bold text-slate-500 shrink-0 ml-1">分潤比例 %</label>
                        <input type="number" id="adminRefCommissionInput" min="0" max="100" step="0.5" value="15" class="w-20 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold text-center">
                    </div>
                    <input type="text" id="adminRefNoteInput" maxlength="300" placeholder="合作備註（檔期／影片連結／談判條件）" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-brand-500">
                </div>
                <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div id="adminRefPreviewUrl" class="text-[10.5px] font-mono text-slate-400 truncate">預覽連結：https://flashcards-5f514.web.app/?ref=你的自訂代碼</div>
                    <button type="button" id="adminRefCreateBtn" class="min-h-[38px] px-4 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold cursor-pointer shrink-0">
                        ＋ 立即建立網紅連結
                    </button>
                </div>
            </div>
        `;

        if (isLoadingReferrals && adminReferralsList.length === 0) {
            return `<div class="space-y-3 text-xs">${kpiCards}${createForm}<div class="py-8 text-center text-slate-400"><i class="fa-solid fa-circle-notch fa-spin mr-1.5"></i>正在讀取網紅優惠與收益報表...</div></div>`;
        }
        if (adminReferralsError && adminReferralsList.length === 0) {
            return `<div class="space-y-3 text-xs">${kpiCards}${createForm}<div class="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 font-bold">⚠️ ${escapeHtml(adminReferralsError)}</div></div>`;
        }

        const listHtml = adminReferralsList.length === 0
            ? `<div class="py-8 text-center text-slate-400">尚未建立任何網紅優惠連結，請從上方表單建立第一組自訂連結！</div>`
            : `<div class="space-y-2.5">${adminReferralsList.map((l) => {
                const stagingUrl = `https://flashcards-5f514--staging-wbsphgxf.web.app/?ref=${encodeURIComponent(l.code)}`;
                return `
                    <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-900/70 border ${l.hasGeneratedRevenue ? 'border-emerald-300 dark:border-emerald-700' : 'border-slate-200 dark:border-slate-700'} space-y-2.5">
                        <div class="flex items-start justify-between gap-2 flex-wrap">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="font-black text-sm text-slate-900 dark:text-white">${escapeHtml(l.influencerName)}</span>
                                    <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[10.5px] font-black text-brand-600 dark:text-brand-400">?ref=${escapeHtml(l.code)}</span>
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${l.isActive ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300' : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}">${l.isActive ? '啟用中' : '已停用'}</span>
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${l.hasGeneratedRevenue ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">
                                        ${l.hasGeneratedRevenue ? `💰 已產生收益 NT$ ${l.grossRevenueNtd.toLocaleString()}` : '尚未產生收益'}
                                    </span>
                                </div>
                                ${l.note ? `<div class="text-[10.5px] text-slate-500 mt-0.5">📝 ${escapeHtml(l.note)}</div>` : ''}
                            </div>
                            <div class="text-right shrink-0">
                                <div class="text-[11px] font-extrabold text-amber-600 dark:text-amber-400">預估分潤 NT$ ${l.estimatedCommissionNtd.toLocaleString()}</div>
                                <div class="text-[10px] text-slate-400">首購 -${l.discountPercent}% · 分潤 ${l.commissionRate}%</div>
                            </div>
                        </div>

                        <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
                            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"><div class="text-[9.5px] text-slate-400">點擊</div><div class="font-black">${l.clicks}</div></div>
                            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"><div class="text-[9.5px] text-slate-400">登入綁定</div><div class="font-black text-indigo-600 dark:text-indigo-400">${l.boundUsers}</div></div>
                            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"><div class="text-[9.5px] text-slate-400">付費人數</div><div class="font-black text-emerald-600 dark:text-emerald-400">${l.payingUsers}</div></div>
                            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"><div class="text-[9.5px] text-slate-400">轉換率</div><div class="font-black">${l.conversionRate}%</div></div>
                            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"><div class="text-[9.5px] text-slate-400">總營收</div><div class="font-black text-emerald-600 dark:text-emerald-400">$${l.grossRevenueNtd}</div></div>
                            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"><div class="text-[9.5px] text-slate-400">預估淨利</div><div class="font-black">$${l.netRevenueNtd}</div></div>
                        </div>

                        <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <button type="button" data-ref-copy="${escapeHtml(l.shareUrl)}" class="px-2.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-extrabold cursor-pointer">📋 複製正式連結</button>
                            <button type="button" data-ref-copy="${escapeHtml(stagingUrl)}" class="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold cursor-pointer">🧪 複製測試連結</button>
                            <button type="button" data-ref-detail="${escapeHtml(l.id)}" class="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-[11px] font-extrabold cursor-pointer">📊 玩家與訂單明細 (${l.orderCount})</button>
                            <button type="button" data-ref-comm="${escapeHtml(l.id)}" data-ref-comm-cur="${l.commissionRate}" class="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[11px] font-bold cursor-pointer">⚙️ 改分潤</button>
                            <button type="button" data-ref-toggle="${escapeHtml(l.id)}" data-ref-active="${l.isActive ? '1' : '0'}" class="ml-auto px-2.5 py-1.5 rounded-xl ${l.isActive ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'} text-[11px] font-bold cursor-pointer">${l.isActive ? '⏸ 停用' : '▶ 重新啟用'}</button>
                        </div>
                    </div>
                `;
            }).join('')}</div>`;

        return `<div class="space-y-3.5 text-xs">${kpiCards}${createForm}${listHtml}</div>`;
    }

    function bindAdminReferralsEvents() {
        const backBtn = document.getElementById('adminRefBackBtn');
        if (backBtn) {
            backBtn.onclick = () => {
                selectedReferralDetail = null;
                renderAdminBody();
            };
            return;
        }

        const codeInput = document.getElementById('adminRefCodeInput');
        const previewEl = document.getElementById('adminRefPreviewUrl');
        if (codeInput && previewEl) {
            codeInput.oninput = () => {
                const v = String(codeInput.value || '').trim() || '你的自訂代碼';
                previewEl.textContent = `預覽連結：https://flashcards-5f514.web.app/?ref=${v}`;
            };
        }

        const refreshBtn = document.getElementById('adminRefRefreshBtn');
        if (refreshBtn) refreshBtn.onclick = () => fetchAdminReferrals().then(renderAdminBody);

        const exportBtn = document.getElementById('adminRefExportCsvBtn');
        if (exportBtn) exportBtn.onclick = exportReferralsCsv;

        const createBtn = document.getElementById('adminRefCreateBtn');
        if (createBtn) {
            createBtn.onclick = async () => {
                const code = String(document.getElementById('adminRefCodeInput')?.value || '').trim();
                const influencerName = String(document.getElementById('adminRefNameInput')?.value || '').trim();
                const discountPercent = Math.max(1, Math.min(50, Math.round(Number(document.getElementById('adminRefDiscountInput')?.value) || 10)));
                const commissionRate = Math.max(0, Math.min(100, Number(document.getElementById('adminRefCommissionInput')?.value) || 15));
                const note = String(document.getElementById('adminRefNoteInput')?.value || '').trim();
                if (!code || !influencerName) {
                    toast('請填寫自訂優惠代碼與網紅名稱', 'warning');
                    return;
                }
                createBtn.disabled = true;
                try {
                    const res = await adminApiFetch('/v1/admin/referrals', {
                        method: 'POST',
                        body: { code, influencerName, discountPercent, commissionRate, note, isActive: true }
                    });
                    toast(`✅ 已建立「${influencerName}」專屬優惠連結（?ref=${res.code || code}）`, 'success');
                    await fetchAdminReferrals();
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '建立網紅連結失敗', 'error');
                } finally {
                    createBtn.disabled = false;
                }
            };
        }

        document.querySelectorAll('[data-ref-copy]').forEach((btn) => {
            btn.onclick = () => copyTextToClipboard(btn.getAttribute('data-ref-copy') || '', '📋 已複製專屬優惠連結！');
        });

        document.querySelectorAll('[data-ref-detail]').forEach((btn) => {
            btn.onclick = () => fetchReferralDetail(btn.getAttribute('data-ref-detail'));
        });

        document.querySelectorAll('[data-ref-toggle]').forEach((btn) => {
            btn.onclick = async () => {
                const id = btn.getAttribute('data-ref-toggle');
                const currentlyActive = btn.getAttribute('data-ref-active') === '1';
                btn.disabled = true;
                try {
                    await adminApiFetch(`/v1/admin/referrals/${encodeURIComponent(id)}`, {
                        method: 'PATCH',
                        body: { isActive: !currentlyActive }
                    });
                    toast(currentlyActive ? '已停用此網紅連結（歷史營收仍完整保留）' : '已重新啟用此網紅連結', 'success');
                    await fetchAdminReferrals();
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '切換狀態失敗', 'error');
                } finally {
                    btn.disabled = false;
                }
            };
        });

        document.querySelectorAll('[data-ref-comm]').forEach((btn) => {
            btn.onclick = async () => {
                const id = btn.getAttribute('data-ref-comm');
                const cur = btn.getAttribute('data-ref-comm-cur') || '15';
                const valStr = typeof global.prompt === 'function'
                    ? global.prompt('請輸入新的談判分潤比例（0 ~ 100，例如 20 代表 20%）：', cur)
                    : null;
                if (valStr === null) return;
                const nextRate = Number(valStr);
                if (!Number.isFinite(nextRate) || nextRate < 0 || nextRate > 100) {
                    toast('請輸入 0 ~ 100 之間的有效百分比數字', 'warning');
                    return;
                }
                btn.disabled = true;
                try {
                    await adminApiFetch(`/v1/admin/referrals/${encodeURIComponent(id)}`, {
                        method: 'PATCH',
                        body: { commissionRate: nextRate }
                    });
                    toast(`已更新分潤比例為 ${nextRate}%`, 'success');
                    await fetchAdminReferrals();
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '更新分潤失敗', 'error');
                } finally {
                    btn.disabled = false;
                }
            };
        });
    }

    async function fetchAdminTelemetry() {
        isLoadingTelemetry = true;
        try {
            adminTelemetrySummary = await adminApiFetch('/v1/admin/telemetry/summary');
        } catch (e) {
            adminTelemetrySummary = { error: e.message || '尚未載入數據（請確認後端已更新遷移 005）' };
        } finally {
            isLoadingTelemetry = false;
        }
    }

    function renderAdminAnalyticsHtml() {
        const curEnv = global.LZH_ENV || 'prod';
        const envBar = `
            <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 flex-wrap">
                <div class="text-xs font-bold">目前伺服器環境：<span class="text-[#007AFF]">${curEnv === 'staging' ? '🧪 測試服 (Staging)' : '🚀 正式服 (Production)'}</span></div>
                <div class="flex gap-1.5">
                    <button type="button" id="adminSwitchStagingBtn" class="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 cursor-pointer">切測試服</button>
                    <button type="button" id="adminSwitchProdBtn" class="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#007AFF]/15 text-[#007AFF] cursor-pointer">切正式服</button>
                </div>
            </div>
        `;
        if (isLoadingTelemetry) {
            return `<div class="space-y-3">${envBar}<div class="py-8 text-center text-xs text-slate-400">正在載入匿名玩家數據統計...</div></div>`;
        }
        const d = adminTelemetrySummary || {};
        if (d.error) {
            return `<div class="space-y-3">${envBar}<div class="p-4 rounded-2xl bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">${escapeHtml(d.error)}</div></div>`;
        }
        const daily = Array.isArray(d.dailyActive) ? d.dailyActive : [];
        const modes = Array.isArray(d.modeUsage) ? d.modeUsage : [];
        const hard = Array.isArray(d.hardestWords) ? d.hardestWords : [];
        const plats = Array.isArray(d.platforms) ? d.platforms : [];
        const errs = Array.isArray(d.recentErrors) ? d.recentErrors : [];

        return `
            <div class="space-y-3.5 text-xs">
                ${envBar}
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                        <div class="font-bold">📈 近 7 日活躍與事件量</div>
                        ${daily.length ? daily.map((r) => `<div class="flex justify-between font-mono text-[11px]"><span>${escapeHtml(r.day)}</span><span>${r.active_users} 人 · ${r.events} 筆</span></div>`).join('') : '<div class="text-slate-400">尚無資料</div>'}
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                        <div class="font-bold">📱 裝置平台分布</div>
                        ${plats.length ? plats.map((r) => `<div class="flex justify-between font-mono text-[11px]"><span>${escapeHtml(r.platform)}</span><span>${r.cnt}</span></div>`).join('') : '<div class="text-slate-400">尚無資料</div>'}
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                        <div class="font-bold">🎮 各模式使用比例</div>
                        ${modes.length ? modes.map((r) => `<div class="flex justify-between font-mono text-[11px]"><span>${escapeHtml(r.mode)}</span><span>${r.cnt}</span></div>`).join('') : '<div class="text-slate-400">尚無資料</div>'}
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                        <div class="font-bold">🔥 全服最常答錯困難單字</div>
                        ${hard.length ? hard.map((r) => `<div class="flex justify-between font-mono text-[11px]"><span>${escapeHtml(r.word)}</span><span class="text-rose-500">錯 ${r.misses} 次</span></div>`).join('') : '<div class="text-slate-400">尚無資料</div>'}
                    </div>
                </div>
                <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                    <div class="font-bold text-rose-500">🚨 近 7 日前端錯誤自動回報</div>
                    ${errs.length ? errs.map((e) => `<div class="p-2 rounded-lg bg-rose-500/8 font-mono text-[11px] truncate">[${e.cnt}x] ${escapeHtml(e.src)}: ${escapeHtml(e.msg)}</div>`).join('') : '<div class="text-emerald-600 font-semibold">✓ 近 7 日零未捕捉前端錯誤！</div>'}
                </div>
            </div>
        `;
    }

    function bindAdminAnalyticsEvents() {
        const sBtn = document.getElementById('adminSwitchStagingBtn');
        const pBtn = document.getElementById('adminSwitchProdBtn');
        if (sBtn) sBtn.onclick = () => {
            try { localStorage.setItem('lzh_env_mode', 'staging'); } catch (e) {}
            location.href = location.pathname + '?env=staging';
        };
        if (pBtn) pBtn.onclick = () => {
            try { localStorage.removeItem('lzh_env_mode'); } catch (e) {}
            location.href = location.pathname + '?env=prod';
        };
    }

    async function fetchAdminAnnouncements() {
        isLoadingAnnouncements = true;
        const rtdbItems = [];
        const apiItems = [];
        // 1. 讀取 Firebase RTDB announcements（與聊天室公告即時來源一致）
        try {
            if (typeof firebase !== 'undefined' && typeof firebase.database === 'function') {
                const snap = await firebase.database().ref('announcements').once('value');
                const val = snap.val() || {};
                Object.keys(val).forEach((key) => {
                    if (val[key] && typeof val[key] === 'object') {
                        rtdbItems.push({ id: key, rtdbKey: key, source: 'rtdb', ...val[key] });
                    }
                });
            }
        } catch (_) {}

        // 2. 讀取自架後端 PostgreSQL 公告與排程清單
        try {
            if (global.LzhApi && global.LzhApi.adminAnnouncements) {
                const res = await global.LzhApi.adminAnnouncements.list();
                if (res && res.ok && Array.isArray(res.announcements)) {
                    res.announcements.forEach((a) => {
                        apiItems.push({ ...a, pgId: String(a.id || ''), source: 'api' });
                    });
                }
            }
        } catch (_) {}

        // 3. 統一雙源合併去重（確保管理員面板與聊天室面板顯示完全一致）
        if (global.LZHUnifiedAnnouncements && typeof global.LZHUnifiedAnnouncements.merge === 'function') {
            adminAnnouncementsList = global.LZHUnifiedAnnouncements.merge(rtdbItems, apiItems, {
                includeScheduled: true,
                includeCancelled: true,
                includeExpired: true
            });
        } else {
            const seen = new Set();
            adminAnnouncementsList = [...rtdbItems, ...apiItems]
                .filter((a) => {
                    const fp = `${String(a.title || '').trim().toLowerCase()}||${String(a.content || '').trim().toLowerCase()}`;
                    if (seen.has(fp)) return false;
                    seen.add(fp);
                    return true;
                })
                .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
        }
        isLoadingAnnouncements = false;
    }

    function renderAdminAnnouncementsHtml() {
        const rows = adminAnnouncementsList.map((a) => {
            const stBadge = a.status === 'scheduled'
                ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">⏰ 排程中 (${a.scheduledAt ? new Date(a.scheduledAt).toLocaleString() : ''})</span>`
                : a.status === 'cancelled'
                    ? `<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">已取消</span>`
                    : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">✅ 已發布（全服同步）</span>`;
            const safeRtdb = escapeHtml(a.rtdbKey || '');
            const safePg = escapeHtml(a.pgId || '');
            return `
                <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-start justify-between gap-2">
                    <div class="min-w-0 space-y-1">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            ${stBadge}
                            ${a.priority === 'high' ? '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">重要</span>' : ''}
                            <span class="text-xs font-extrabold text-slate-900 dark:text-white">${escapeHtml(a.title || '無標題')}</span>
                            ${a.time ? `<span class="text-[10px] text-slate-400 font-mono">${escapeHtml(a.time)}</span>` : ''}
                        </div>
                        <div class="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap">${escapeHtml(a.content || '')}</div>
                    </div>
                    ${a.status !== 'cancelled' ? `<button type="button" data-cancel-ann="${escapeHtml(a.id)}" data-rtdb-key="${safeRtdb}" data-pg-id="${safePg}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold shrink-0 cursor-pointer">取消／下架</button>` : ''}
                </div>`;
        }).join('');

        return `
            <div class="space-y-4">
                <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div class="text-xs font-extrabold text-slate-900 dark:text-white">📢 發布或預約排程全服公告（與聊天室公告即時同步）</div>
                    <input id="adminAnnTitle" type="text" placeholder="公告標題" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
                    <textarea id="adminAnnContent" rows="3" placeholder="公告內容..." class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"></textarea>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select id="adminAnnPriority" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
                            <option value="normal">一般優先度</option>
                            <option value="high">高優先度（重要置頂）</option>
                        </select>
                        <input id="adminAnnSchedule" type="datetime-local" title="留空代表立即發布；填寫未來時間則自動排程推播" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
                        <input id="adminAnnExpires" type="datetime-local" title="選填：公告自動過期下架時間" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white">
                    </div>
                    <div class="flex items-center justify-between text-[11px] text-slate-500">
                        <span>時間欄留空＝立即發布至全服聊天室公告；設定未來時間＝預約排程推播</span>
                        <button type="button" id="adminAnnSubmitBtn" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer">發布／排程公告</button>
                    </div>
                </div>
                <div class="space-y-2">
                    <div class="text-xs font-bold text-slate-600 dark:text-slate-300">全服公告與排程清單（共 ${adminAnnouncementsList.length} 則 · 與聊天室面板完全同步）</div>
                    ${isLoadingAnnouncements ? '<div class="py-6 text-center text-xs text-slate-400">載入中...</div>' : (rows || '<div class="py-6 text-center text-xs text-slate-400">尚無公告紀錄</div>')}
                </div>
            </div>`;
    }

    function bindAdminAnnouncementsEvents() {
        const submitBtn = document.getElementById('adminAnnSubmitBtn');
        if (submitBtn) {
            submitBtn.onclick = async () => {
                const title = document.getElementById('adminAnnTitle')?.value?.trim() || '';
                const content = document.getElementById('adminAnnContent')?.value?.replace(/\r\n/g, '\n').trim() || '';
                const priority = document.getElementById('adminAnnPriority')?.value || 'normal';
                const schedVal = document.getElementById('adminAnnSchedule')?.value || '';
                const expVal = document.getElementById('adminAnnExpires')?.value || '';
                if (!title && !content) return;
                submitBtn.disabled = true;
                try {
                    const scheduledIso = schedVal ? new Date(schedVal).toISOString() : null;
                    const expiresIso = expVal ? new Date(expVal).toISOString() : null;
                    const isFutureSchedule = Boolean(scheduledIso && Date.parse(scheduledIso) > Date.now() + 15000);
                    let apiOk = false;
                    let pgId = '';
                    let rtdbOk = false;
                    let lastErr = null;

                    // 1. 嘗試同步建立至自架後端 PostgreSQL
                    if (global.LzhApi && global.LzhApi.adminAnnouncements) {
                        try {
                            const res = await global.LzhApi.adminAnnouncements.create({
                                title,
                                content,
                                priority,
                                scheduledAt: scheduledIso,
                                expiresAt: expiresIso
                            });
                            if (res && res.ok) {
                                apiOk = true;
                                pgId = String(res.announcement?.id || '');
                            }
                        } catch (e) {
                            lastErr = e;
                        }
                    }

                    // 2. 立即發布的公告務必同步寫入 Firebase RTDB，確保聊天室公告面板與全服即時同步
                    if (!isFutureSchedule && typeof firebase !== 'undefined' && typeof firebase.database === 'function') {
                        try {
                            const now = new Date();
                            const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                            const authorName = global.userData?.nickname || firebase.auth?.()?.currentUser?.displayName || '官方管理員';
                            await firebase.database().ref('announcements').push().set({
                                title: title || '最新系統公告',
                                content,
                                priority,
                                status: 'published',
                                author: authorName,
                                time: dateStr,
                                createdAt: Date.now(),
                                ...(expiresIso ? { expiresAt: Date.parse(expiresIso) } : {}),
                                ...(pgId ? { pgId } : {})
                            });
                            rtdbOk = true;
                        } catch (e) {
                            lastErr = lastErr || e;
                        }
                    }

                    if (rtdbOk || apiOk) {
                        const titleEl = document.getElementById('adminAnnTitle');
                        const contentEl = document.getElementById('adminAnnContent');
                        if (titleEl) titleEl.value = '';
                        if (contentEl) contentEl.value = '';
                        if (typeof global.showToast === 'function') {
                            global.showToast(isFutureSchedule ? '已建立排程公告！時間到將自動全服推播' : '🎉 公告已立即發布並同步至聊天室面板！', 'success');
                        }
                        if (typeof global.refreshUnifiedAnnouncements === 'function') {
                            await global.refreshUnifiedAnnouncements(true);
                        }
                        await fetchAdminAnnouncements();
                        renderAdminBody();
                    } else {
                        throw (lastErr || new Error('無法連線至公告資料庫'));
                    }
                } catch (e) {
                    if (typeof global.showToast === 'function') global.showToast('公告發布失敗：' + (e.message || e), 'error');
                } finally {
                    submitBtn.disabled = false;
                }
            };
        }
        document.querySelectorAll('[data-cancel-ann]').forEach((btn) => {
            btn.onclick = async () => {
                const id = btn.getAttribute('data-cancel-ann') || '';
                const rtdbKey = btn.getAttribute('data-rtdb-key') || '';
                const pgId = btn.getAttribute('data-pg-id') || '';
                if (!id && !rtdbKey && !pgId) return;
                btn.disabled = true;
                let removedAny = false;
                try {
                    if (rtdbKey && typeof firebase !== 'undefined' && typeof firebase.database === 'function') {
                        try {
                            await firebase.database().ref(`announcements/${rtdbKey}`).remove();
                            removedAny = true;
                        } catch (_) {}
                    }
                    if (pgId && global.LzhApi && global.LzhApi.adminAnnouncements) {
                        try {
                            await global.LzhApi.adminAnnouncements.cancel(pgId);
                            removedAny = true;
                        } catch (_) {}
                    }
                    if (!rtdbKey && !pgId && id && global.LzhApi && global.LzhApi.adminAnnouncements) {
                        try {
                            await global.LzhApi.adminAnnouncements.cancel(id);
                            removedAny = true;
                        } catch (_) {}
                    }
                    if (typeof global.refreshUnifiedAnnouncements === 'function') {
                        await global.refreshUnifiedAnnouncements(true);
                    }
                    await fetchAdminAnnouncements();
                    renderAdminBody();
                    if (removedAny && typeof global.showToast === 'function') {
                        global.showToast('已下架該則公告並同步更新聊天室面板', 'info');
                    }
                } catch (e) {
                    if (typeof global.showToast === 'function') global.showToast('下架公告失敗：' + (e.message || e), 'error');
                } finally {
                    btn.disabled = false;
                }
            };
        });
    }

    function buildPlayerRowsMarkup() {
        if (isLoadingPlayers && allPlayersList.length === 0) {
            return `<div class="py-10 text-center text-xs text-slate-400"><i class="fa-solid fa-circle-notch fa-spin mr-1.5"></i>正在讀取全站玩家資料...</div>`;
        }
        if (playersLoadError && allPlayersList.length === 0) {
            return `
                <div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center space-y-2.5">
                    <div class="text-xs font-extrabold text-rose-600 dark:text-rose-300">⚠️ 無法取得玩家資料：${escapeHtml(playersLoadError)}</div>
                    <button type="button" id="adminPlayersRetryBtn" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer">🔄 重新載入玩家列表</button>
                </div>
            `;
        }
        if (playersList.length === 0) {
            return `<div class="py-10 text-center text-xs text-slate-400">${allPlayersList.length > 0 ? '找不到符合搜尋關鍵字的玩家' : '目前尚無玩家資料'}</div>`;
        }
        return playersList.map((p) => {
            const isBanned = Boolean(p.ban && p.ban.isBanned);
            const tier = (p.membership && p.membership.tier) || 'free';
            const prog = p.progression || { level: 1, xp: 0, rankPoints: 0, rankTier: '青銅 III' };
            const createdLabel = p.createdAt ? new Date(p.createdAt).toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
            return `
                <button type="button" data-admin-select-uid="${escapeHtml(p.uid)}"
                    class="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 hover:bg-rose-50/60 dark:hover:bg-slate-800 border ${isBanned ? 'border-rose-400 dark:border-rose-700' : 'border-slate-200 dark:border-slate-700'} text-left transition flex items-center justify-between gap-3 cursor-pointer">
                    <div class="min-w-0 space-y-1">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${escapeHtml(p.nickname || '學習者')}</span>
                            ${p.displayName && p.displayName !== p.nickname ? `<span class="text-[10px] text-slate-500 dark:text-slate-400">(${escapeHtml(p.displayName)})</span>` : ''}
                            ${p._source === 'firestore' ? '<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">Firebase 新用戶</span>' : ''}
                            ${p.isAdmin ? '<span class="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-rose-600 text-white">ADMIN</span>' : ''}
                            ${isBanned ? '<span class="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-700">🚫 已封鎖</span>' : ''}
                            ${tier !== 'free' ? `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 uppercase">${escapeHtml(tier)}</span>` : ''}
                            ${createdLabel ? `<span class="text-[10px] text-slate-400 dark:text-slate-500">註冊 ${escapeHtml(createdLabel)}</span>` : ''}
                        </div>
                        <div class="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">${escapeHtml(p.email || p.uid)}</div>
                        <div class="text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                            🪙 ${Number(p.coins || 0).toLocaleString()} · Lv.${prog.level} (${prog.xp} XP) · 🏆 ${escapeHtml(prog.rankTier)} (${prog.rankPoints} 分)
                        </div>
                    </div>
                    <i class="fa-solid fa-chevron-right text-slate-400 shrink-0 text-xs"></i>
                </button>
            `;
        }).join('');
    }

    function renderPlayersListHtml() {
        const searchVal = playerSearchQuery || '';
        const sortVal = playerSortBy || 'newest';
        const totalText = allPlayersList.length !== playersList.length
            ? `顯示 ${playersList.length} / ${allPlayersList.length} 位玩家（點擊玩家即可修改數值與封鎖控制）`
            : `共 ${playersList.length} 位玩家（點擊玩家即可修改數值與封鎖控制）`;

        return `
            <div class="space-y-3">
                <div class="flex flex-col sm:flex-row gap-2">
                    <div class="flex-1 flex items-center gap-1.5">
                        <input type="text" id="adminPlayerSearchInput" value="${escapeHtml(searchVal)}" placeholder="輸入暱稱、本名、Email 或 UID 即時篩選（PG＋Firebase 雙源）..." class="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:ring-2 focus:ring-rose-500">
                        <button type="button" id="adminPlayerRefreshBtn" title="重新載入最新玩家資料（PG＋Firebase 雙源即時合併）" class="min-h-[38px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer shrink-0">🔄 更新</button>
                        <button type="button" id="adminPlayerSyncFbBtn" title="立即將所有 Firebase 新註冊玩家同步補錄進自架伺服器資料庫" class="min-h-[38px] px-2.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white text-xs font-bold cursor-pointer shrink-0">⚡ 同步新用戶</button>
                    </div>
                    <select id="adminPlayerSortSelect" class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none cursor-pointer">
                        <option value="newest" ${sortVal === 'newest' ? 'selected' : ''}>排序：最新註冊優先</option>
                        <option value="lastActive" ${sortVal === 'lastActive' ? 'selected' : ''}>排序：最近活躍時間</option>
                        <option value="rankPoints" ${sortVal === 'rankPoints' ? 'selected' : ''}>排序：排位積分高到低</option>
                        <option value="level" ${sortVal === 'level' ? 'selected' : ''}>排序：等級經驗高到低</option>
                        <option value="coins" ${sortVal === 'coins' ? 'selected' : ''}>排序：金幣數高到低</option>
                        <option value="banned" ${sortVal === 'banned' ? 'selected' : ''}>排序：封鎖帳號優先</option>
                    </select>
                </div>
                <div id="adminPlayersCountLabel" class="text-[11px] font-bold text-slate-500 dark:text-slate-400">${escapeHtml(totalText)}</div>
                <div id="adminPlayersRowsContainer" class="space-y-2">${buildPlayerRowsMarkup()}</div>
            </div>
        `;
    }

    function bindPlayerRowClicks() {
        const retryBtn = document.getElementById('adminPlayersRetryBtn');
        if (retryBtn) {
            retryBtn.onclick = () => fetchPlayersList();
        }
        document.querySelectorAll('[data-admin-select-uid]').forEach((btn) => {
            btn.onclick = () => {
                const uid = btn.getAttribute('data-admin-select-uid');
                selectedPlayer = allPlayersList.find((p) => p.uid === uid) || playersList.find((p) => p.uid === uid) || null;
                renderAdminBody();
            };
        });
    }

    function bindPlayersListEvents() {
        const refreshBtn = document.getElementById('adminPlayerRefreshBtn');
        const syncFbBtn = document.getElementById('adminPlayerSyncFbBtn');
        const searchInp = document.getElementById('adminPlayerSearchInput');
        const sortSel = document.getElementById('adminPlayerSortSelect');

        if (refreshBtn) {
            refreshBtn.onclick = () => fetchPlayersList({ forceSync: true });
        }
        if (syncFbBtn) {
            syncFbBtn.onclick = () => triggerFirebaseUserSync();
        }
        if (searchInp) {
            searchInp.oninput = () => {
                playerSearchQuery = searchInp.value || '';
                applyClientFilterAndSort();
                updatePlayersRowsDomOnly();
            };
            searchInp.onkeydown = (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    playerSearchQuery = searchInp.value || '';
                    applyClientFilterAndSort();
                    if (playerSearchQuery.trim() && playersList.length === 0) {
                        fetchPlayersList({ forceSync: true });
                    } else {
                        updatePlayersRowsDomOnly();
                    }
                }
            };
        }
        if (sortSel) {
            sortSel.onchange = () => {
                playerSortBy = sortSel.value || 'newest';
                applyClientFilterAndSort();
                updatePlayersRowsDomOnly();
            };
        }
        bindPlayerRowClicks();
    }

    function renderPlayerEditorHtml(player) {
        const prog = player.progression || {};
        const mem = player.membership || {};
        const cos = player.cosmetics || {};
        const unlockedFrames = new Set(Array.isArray(cos.unlockedFrames) ? cos.unlockedFrames : []);
        const unlockedBanners = new Set(Array.isArray(cos.unlockedBanners) ? cos.unlockedBanners : []);
        const unlockedTitles = new Set(Array.isArray(cos.unlockedTitles) ? cos.unlockedTitles : []);
        const purchasedSet = new Set(Array.isArray(player.purchasedCosmetics) ? player.purchasedCosmetics : []);
        const catalog = getCatalogCosmetics();
        const isBanned = Boolean(player.ban && player.ban.isBanned);
        const remDays = mem.expiresAt > Date.now() ? Math.max(1, Math.ceil((mem.expiresAt - Date.now()) / 86400000)) : 0;

        const renderCosGroup = (title, items, selectedSet, attrName) => `
            <div class="space-y-1.5">
                <div class="text-[11px] font-extrabold text-slate-600 dark:text-slate-300">${escapeHtml(title)}</div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    ${items.map((item) => {
                        const checked = selectedSet.has(item.id) || purchasedSet.has(item.id);
                        return `
                            <label class="flex items-center gap-1.5 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold cursor-pointer">
                                <input type="checkbox" data-${attrName}="${escapeHtml(item.id)}" ${checked ? 'checked' : ''} class="accent-rose-600">
                                <span class="truncate">${escapeHtml(item.name || item.id)}</span>
                            </label>
                        `;
                    }).join('')}
                </div>
            </div>
        `;

        return `
            <div class="space-y-4">
                <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                    <button type="button" id="adminBackToPlayersBtn" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer">
                        <i class="fa-solid fa-chevron-left mr-1"></i>返回列表
                    </button>
                    <div class="text-right min-w-0">
                        <div class="text-sm font-black text-slate-900 dark:text-white truncate">${escapeHtml(player.nickname)}</div>
                        <div class="text-[10.5px] font-mono text-slate-400 truncate">${escapeHtml(player.email || player.uid)}</div>
                    </div>
                </div>

                <!-- 數值與會員編修 -->
                <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div class="text-xs font-black text-slate-800 dark:text-slate-100">數值、會員與 AI 額度設定</div>
                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                        <label class="space-y-1 font-bold">
                            <span>🪙 金幣數量</span>
                            <input type="number" id="adminEditCoins" min="0" value="${Number(player.coins || 0)}" class="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                        </label>
                        <label class="space-y-1 font-bold">
                            <span>👑 會員方案</span>
                            <select id="adminEditMemTier" class="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                                ${MEMBERSHIP_TIER_OPTIONS.map((opt) => `<option value="${opt.value}" ${(mem.tier || 'free') === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
                            </select>
                        </label>
                        <label class="space-y-1 font-bold">
                            <span>📅 有效天數 (0=清除)</span>
                            <input type="number" id="adminEditMemDays" min="0" max="3650" value="${remDays || ((mem.tier && mem.tier !== 'free') ? 30 : 0)}" class="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                        </label>
                        <label class="space-y-1 font-bold">
                            <span>⭐ 等級 (Level)</span>
                            <input type="number" id="adminEditLevel" min="1" value="${Math.max(1, Number(prog.level) || 1)}" class="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                        </label>
                        <label class="space-y-1 font-bold">
                            <span>⚡ 經驗值 (XP)</span>
                            <input type="number" id="adminEditXp" min="0" value="${Math.max(0, Number(prog.xp) || 0)}" class="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                        </label>
                        <label class="space-y-1 font-bold">
                            <span>🏆 排位積分</span>
                            <input type="number" id="adminEditRankPoints" min="0" value="${Math.max(0, Number(prog.rankPoints) || 0)}" class="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <label class="space-y-1 font-bold">
                            <span>🎖️ 牌位名稱</span>
                            <select id="adminEditRankTier" class="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                                ${RANK_TIER_OPTIONS.map((rt) => `<option value="${escapeHtml(rt)}" ${(prog.rankTier || '青銅 III') === rt ? 'selected' : ''}>${escapeHtml(rt)}</option>`).join('')}
                            </select>
                        </label>
                        <div class="flex items-end">
                            <button type="button" id="adminResetPlayerQuotaBtn" class="w-full min-h-[38px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer">
                                🔄 立即重置今日與本月 AI 額度
                            </button>
                        </div>
                    </div>
                </div>

                <!-- 外觀解鎖狀態 -->
                <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div class="text-xs font-black text-slate-800 dark:text-slate-100">自訂外觀解鎖狀態</div>
                    ${renderCosGroup('頭像框 (Frames)', catalog.frames, unlockedFrames, 'admin-frame')}
                    ${renderCosGroup('背景橫幅 (Banners)', catalog.banners, unlockedBanners, 'admin-banner')}
                    ${renderCosGroup('稱號 (Titles)', catalog.titles, unlockedTitles, 'admin-title')}
                </div>

                <button type="button" id="adminSavePlayerBtn" class="w-full min-h-[44px] py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-md cursor-pointer">
                    💾 儲存玩家所有數值與外觀變更
                </button>

                <!-- 帳號封鎖 / 解封 -->
                <div class="p-3.5 rounded-2xl border-2 ${isBanned ? 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70'} space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-black text-rose-600 dark:text-rose-400">🛡️ 帳號封鎖管理</span>
                        <span class="text-[11px] font-bold ${isBanned ? 'text-rose-600 dark:text-rose-300' : 'text-emerald-600 dark:text-emerald-400'}">
                            ${isBanned ? (player.ban.expiresAt > 0 ? `封鎖中 · 到期：${formatDateTime(player.ban.expiresAt)}` : '永久封鎖中') : '目前狀態正常'}
                        </span>
                    </div>
                    ${isBanned && player.ban.reason ? `<div class="text-xs font-bold text-rose-700 dark:text-rose-300">目前封鎖原因：${escapeHtml(player.ban.reason)}</div>` : ''}
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <input type="text" id="adminBanReasonInput" value="${escapeHtml((player.ban && player.ban.reason) || '')}" placeholder="輸入封鎖原因（玩家登入時可見）..." class="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                        <select id="adminBanDurationSelect" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                            <option value="60">封鎖 1 小時 (60 分鐘)</option>
                            <option value="1440">封鎖 24 小時 (1 天)</option>
                            <option value="10080" selected>封鎖 7 天</option>
                            <option value="43200">封鎖 30 天</option>
                            <option value="0">永久封鎖</option>
                        </select>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" id="adminBanSubmitBtn" class="flex-1 min-h-[42px] py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer">
                            🚫 封鎖此玩家帳號
                        </button>
                        ${isBanned ? `
                            <button type="button" id="adminUnbanSubmitBtn" class="flex-1 min-h-[42px] py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer">
                                ✅ 立即解除封鎖
                            </button>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    function bindPlayerEditorEvents(player) {
        const backBtn = document.getElementById('adminBackToPlayersBtn');
        if (backBtn) {
            backBtn.onclick = () => {
                selectedPlayer = null;
                renderAdminBody();
            };
        }

        const resetQuotaBtn = document.getElementById('adminResetPlayerQuotaBtn');
        if (resetQuotaBtn) {
            resetQuotaBtn.onclick = async () => {
                resetQuotaBtn.disabled = true;
                try {
                    const res = await adminApiFetch('/admin/player/update', {
                        method: 'POST',
                        body: { targetUid: player.uid, resetQuota: true }
                    });
                    if (res.player) {
                        selectedPlayer = res.player;
                        allPlayersList = allPlayersList.map((p) => (p.uid === res.player.uid ? res.player : p));
                        applyClientFilterAndSort();
                    }
                    toast('已重置該玩家今日與本月 AI 額度', 'success');
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '重置額度失敗', 'error');
                } finally {
                    resetQuotaBtn.disabled = false;
                }
            };
        }

        const saveBtn = document.getElementById('adminSavePlayerBtn');
        if (saveBtn) {
            saveBtn.onclick = async () => {
                saveBtn.disabled = true;
                try {
                    const coins = Math.max(0, Math.floor(Number(document.getElementById('adminEditCoins')?.value) || 0));
                    const tier = document.getElementById('adminEditMemTier')?.value || 'free';
                    const days = Math.max(0, Math.floor(Number(document.getElementById('adminEditMemDays')?.value) || 0));
                    const level = Math.max(1, Math.floor(Number(document.getElementById('adminEditLevel')?.value) || 1));
                    const xp = Math.max(0, Math.floor(Number(document.getElementById('adminEditXp')?.value) || 0));
                    const rankPoints = Math.max(0, Math.floor(Number(document.getElementById('adminEditRankPoints')?.value) || 0));
                    const rankTier = document.getElementById('adminEditRankTier')?.value || '青銅 III';

                    const unlockedFrames = Array.from(document.querySelectorAll('[data-admin-frame]:checked')).map((el) => el.getAttribute('data-admin-frame'));
                    const unlockedBanners = Array.from(document.querySelectorAll('[data-admin-banner]:checked')).map((el) => el.getAttribute('data-admin-banner'));
                    const unlockedTitles = Array.from(document.querySelectorAll('[data-admin-title]:checked')).map((el) => el.getAttribute('data-admin-title'));
                    const catalog = getCatalogCosmetics();
                    const paidIds = new Set([
                        ...catalog.frames.filter((c) => c.paidOnly).map((c) => c.id),
                        ...catalog.banners.filter((c) => c.paidOnly).map((c) => c.id),
                        ...catalog.titles.filter((c) => c.paidOnly).map((c) => c.id)
                    ]);
                    const purchasedCosmetics = [...unlockedFrames, ...unlockedBanners, ...unlockedTitles].filter((id) => paidIds.has(id));

                    await ensurePlayerInPgBeforeWrite(player);
                    const res = await adminApiFetch('/admin/player/update', {
                        method: 'POST',
                        body: {
                            targetUid: player.uid,
                            coins,
                            membership: { tier, days },
                            progression: { level, xp, rankPoints, rankTier },
                            cosmetics: { unlockedFrames, unlockedBanners, unlockedTitles },
                            purchasedCosmetics
                        }
                    });
                    await mirrorAdminUpdateToFirestore(player.uid, {
                        coins,
                        membership: res.player && res.player.membership ? res.player.membership : { tier, expiresAt: days > 0 ? Date.now() + days * 86400000 : 0 },
                        progression: { ...(player.progression || {}), level, xp, rankPoints, rankTier },
                        cosmetics: { ...(player.cosmetics || {}), unlockedFrames, unlockedBanners, unlockedTitles },
                        purchasedCosmetics
                    });
                    if (res.player) {
                        selectedPlayer = res.player;
                        allPlayersList = allPlayersList.map((p) => (p.uid === res.player.uid ? res.player : p));
                        applyClientFilterAndSort();
                    }
                    toast('已儲存玩家資料與外觀設定', 'success');
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '儲存玩家資料失敗', 'error');
                } finally {
                    saveBtn.disabled = false;
                }
            };
        }

        const banBtn = document.getElementById('adminBanSubmitBtn');
        if (banBtn) {
            banBtn.onclick = async () => {
                const reason = (document.getElementById('adminBanReasonInput')?.value || '').trim() || '違反社群或服務使用規範';
                const durationMinutes = Math.max(0, Number(document.getElementById('adminBanDurationSelect')?.value) || 0);
                const label = durationMinutes === 0 ? '永久封鎖' : `${durationMinutes} 分鐘`;
                const ok = typeof global.lzhConfirm === 'function'
                    ? await global.lzhConfirm(`確定要封鎖玩家「${player.nickname}」嗎？\n封鎖時長：${label}\n封鎖原因：${reason}`)
                    : true;
                if (!ok) return;

                banBtn.disabled = true;
                try {
                    await ensurePlayerInPgBeforeWrite(player);
                    const res = await adminApiFetch('/admin/player/ban', {
                        method: 'POST',
                        body: {
                            targetUid: player.uid,
                            action: 'ban',
                            reason,
                            durationMinutes
                        }
                    });
                    await mirrorAdminUpdateToFirestore(player.uid, {
                        ban: res.player && res.player.ban ? res.player.ban : { isBanned: true, reason, bannedAt: Date.now(), expiresAt: durationMinutes > 0 ? Date.now() + durationMinutes * 60000 : 0 }
                    });
                    if (res.player) {
                        selectedPlayer = res.player;
                        allPlayersList = allPlayersList.map((p) => (p.uid === res.player.uid ? res.player : p));
                        applyClientFilterAndSort();
                    }
                    toast('已封鎖該玩家帳號', 'warning');
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '封鎖操作失敗', 'error');
                } finally {
                    banBtn.disabled = false;
                }
            };
        }

        const unbanBtn = document.getElementById('adminUnbanSubmitBtn');
        if (unbanBtn) {
            unbanBtn.onclick = async () => {
                unbanBtn.disabled = true;
                try {
                    const res = await adminApiFetch('/admin/player/ban', {
                        method: 'POST',
                        body: { targetUid: player.uid, action: 'unban' }
                    });
                    if (res.player) {
                        selectedPlayer = res.player;
                        allPlayersList = allPlayersList.map((p) => (p.uid === res.player.uid ? res.player : p));
                        applyClientFilterAndSort();
                    }
                    toast('已解除該玩家封鎖', 'success');
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '解封失敗', 'error');
                } finally {
                    unbanBtn.disabled = false;
                }
            };
        }
    }

    function renderAppealsHtml() {
        if (isLoadingAppeals && appealsList.length === 0) {
            return `<div class="py-10 text-center text-xs text-slate-400"><i class="fa-solid fa-circle-notch fa-spin mr-1.5"></i>正在讀取帳號申訴紀錄...</div>`;
        }
        if (appealsLoadError && appealsList.length === 0) {
            return `
                <div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center space-y-2.5">
                    <div class="text-xs font-extrabold text-rose-600 dark:text-rose-300">⚠️ 無法取得申訴紀錄：${escapeHtml(appealsLoadError)}</div>
                    <button type="button" id="adminAppealsRetryBtn" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer">🔄 重新載入申訴紀錄</button>
                </div>
            `;
        }
        if (appealsList.length === 0) {
            return `<div class="py-10 text-center text-xs text-slate-400">目前沒有任何玩家封鎖申訴案件</div>`;
        }
        return `
            <div class="space-y-2.5">
                ${appealsList.map((a) => {
                    const badgeCls = a.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : (a.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300');
                    const statusLabel = a.status === 'approved' ? '已核准解封' : (a.status === 'rejected' ? '已駁回' : '待審核');
                    return `
                        <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                            <div class="flex items-center justify-between gap-2">
                                <div class="min-w-0">
                                    <span class="font-extrabold text-slate-900 dark:text-white">${escapeHtml(a.nickname || '玩家')}</span>
                                    <span class="ml-1.5 font-mono text-[10.5px] text-slate-400">${escapeHtml(a.email || a.uid)}</span>
                                </div>
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${badgeCls}">${statusLabel}</span>
                            </div>
                            <div class="text-[11px] text-rose-600 dark:text-rose-400 font-bold">原封鎖原因：${escapeHtml(a.banReason || '未填寫')}</div>
                            <div class="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">${escapeHtml(a.message)}</div>
                            <div class="text-[10px] text-slate-400">送出時間：${formatDateTime(a.createdAt)}</div>
                            ${a.status === 'pending' ? `
                                <div class="flex items-center gap-2 pt-1">
                                    <button type="button" data-appeal-action="approve" data-appeal-id="${escapeHtml(a.id)}" class="flex-1 min-h-[38px] py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer">✅ 核准並解封</button>
                                    <button type="button" data-appeal-action="reject" data-appeal-id="${escapeHtml(a.id)}" class="flex-1 min-h-[38px] py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-rose-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer">✖ 駁回申訴</button>
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    function bindAppealsEvents() {
        const retryBtn = document.getElementById('adminAppealsRetryBtn');
        if (retryBtn) {
            retryBtn.onclick = () => fetchAppealsList();
        }
        document.querySelectorAll('[data-appeal-action]').forEach((btn) => {
            btn.onclick = async () => {
                const appealId = btn.getAttribute('data-appeal-id');
                const decision = btn.getAttribute('data-appeal-action');
                btn.disabled = true;
                try {
                    await adminApiFetch('/admin/appeal/resolve', {
                        method: 'POST',
                        body: { appealId, decision }
                    });
                    toast(decision === 'approve' ? '已核准申訴並立即解封帳號' : '已駁回該筆申訴', 'success');
                    await fetchAppealsList();
                } catch (err) {
                    toast(err.message || '審核申訴失敗', 'error');
                } finally {
                    btn.disabled = false;
                }
            };
        });
    }

    function renderSeasonHtml() {
        const sNum = Math.max(1, Number(seasonState.seasonNumber) || 1);
        const lastResetTxt = seasonState.lastResetAt > 0 ? formatDateTime(seasonState.lastResetAt) : '尚未重置';
        const schedTxt = seasonState.autoResetEnabled && seasonState.nextScheduledResetAt > Date.now()
            ? `${formatDateTime(seasonState.nextScheduledResetAt)}（剩餘 ${formatCountdown(seasonState.nextScheduledResetAt - Date.now())}）`
            : '目前未排程自動重置';

        return `
            <div class="space-y-4 text-xs">
                <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div class="flex items-center justify-between">
                        <span class="font-black text-sm text-slate-900 dark:text-white">🏆 目前賽季：第 ${sNum} 賽季</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">S${sNum}</span>
                    </div>
                    <div class="text-slate-600 dark:text-slate-300">上次賽季重置時間：<span class="font-bold">${escapeHtml(lastResetTxt)}</span></div>
                    <div class="text-slate-600 dark:text-slate-300">排程自動重置時間：<span class="font-bold text-amber-600 dark:text-amber-400">${escapeHtml(schedTxt)}</span></div>
                </div>

                <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div class="font-black text-slate-800 dark:text-slate-100">📅 設定自動賽季重置排程</div>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400">可設定於幾天後自動重置賽季（例如 90 天後）。玩家在排行榜上方將能即時看到賽季重置倒數時間。</p>
                    <div class="flex items-center gap-2">
                        <label class="flex items-center gap-1.5 font-bold shrink-0">
                            <span>於</span>
                            <input type="number" id="adminSeasonScheduleDaysInput" min="1" max="3650" value="90" class="w-20 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-center">
                            <span>天後自動重置</span>
                        </label>
                        <button type="button" id="adminScheduleSeasonBtn" class="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer">設定排程</button>
                        ${seasonState.autoResetEnabled ? `<button type="button" id="adminClearSeasonScheduleBtn" class="min-h-[40px] px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer">取消排程</button>` : ''}
                    </div>
                </div>

                <div class="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border-2 border-rose-300 dark:border-rose-700 space-y-2.5">
                    <div class="font-black text-rose-700 dark:text-rose-300">⚠️ 立即手動重置賽季</div>
                    <p class="text-[11px] text-rose-700/90 dark:text-rose-200 leading-relaxed">
                        執行後將清空全站所有玩家的<strong>排位積分、牌位、等級、經驗與對戰勝敗</strong>；<strong>金幣、個人字庫與已解鎖外觀將 100% 保留</strong>。
                    </p>
                    <button type="button" id="adminResetSeasonNowBtn" class="w-full min-h-[44px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md cursor-pointer">
                        🔄 立即結束本賽季並重置排位與等級經驗
                    </button>
                </div>
            </div>
        `;
    }

    function bindSeasonEvents() {
        const schedBtn = document.getElementById('adminScheduleSeasonBtn');
        const clrBtn = document.getElementById('adminClearSeasonScheduleBtn');
        const nowBtn = document.getElementById('adminResetSeasonNowBtn');

        if (schedBtn) {
            schedBtn.onclick = async () => {
                const days = Math.max(1, Math.floor(Number(document.getElementById('adminSeasonScheduleDaysInput')?.value) || 90));
                schedBtn.disabled = true;
                try {
                    const res = await adminApiFetch('/admin/season/schedule', {
                        method: 'POST',
                        body: { days }
                    });
                    if (res.season) seasonState = res.season;
                    toast(`已設定於 ${days} 天後自動重置賽季`, 'success');
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '設定排程失敗', 'error');
                } finally {
                    schedBtn.disabled = false;
                }
            };
        }

        if (clrBtn) {
            clrBtn.onclick = async () => {
                clrBtn.disabled = true;
                try {
                    const res = await adminApiFetch('/admin/season/schedule', {
                        method: 'POST',
                        body: { clear: true }
                    });
                    if (res.season) seasonState = res.season;
                    toast('已取消賽季自動重置排程', 'info');
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '取消排程失敗', 'error');
                } finally {
                    clrBtn.disabled = false;
                }
            };
        }

        if (nowBtn) {
            nowBtn.onclick = async () => {
                const ok = typeof global.lzhConfirm === 'function'
                    ? await global.lzhConfirm('確定要立即重置賽季嗎？所有玩家的排位、等級與經驗將清空並進入下一賽季；金幣、字庫與外觀將完整保留。')
                    : false;
                if (!ok) return;

                nowBtn.disabled = true;
                nowBtn.textContent = '正在重置全站賽季數據...';
                try {
                    const res = await adminApiFetch('/admin/season/reset', {
                        method: 'POST',
                        body: {}
                    });
                    if (res.season) seasonState = res.season;
                    toast(`已完成賽季重置（共更新 ${res.resetUsersCount || 0} 位玩家），已進入第 ${seasonState.seasonNumber} 賽季`, 'success');
                    if (typeof global.loadAndRenderGlobalLeaderboard === 'function') {
                        global.loadAndRenderGlobalLeaderboard(null, { force: true });
                    }
                    renderAdminBody();
                } catch (err) {
                    toast(err.message || '賽季重置失敗', 'error');
                } finally {
                    nowBtn.disabled = false;
                    renderAdminBody();
                }
            };
        }
    }

    /* ======================================================================
       2. 封鎖公告與申訴系統 (#banNoticeModal)
       ====================================================================== */

    function stopBanCountdown() {
        if (banCountdownTimer) {
            clearInterval(banCountdownTimer);
            banCountdownTimer = null;
        }
    }

    function showBanNoticeModal(banInfo = {}) {
        const modal = document.getElementById('banNoticeModal');
        if (!modal) {
            global.__pendingBanNotice = banInfo;
            return false;
        }
        global.__pendingBanNotice = null;
        activeBanState = banInfo || {};

        const reasonEl = document.getElementById('banNoticeReasonText');
        const expiryEl = document.getElementById('banNoticeExpiryText');
        const countdownEl = document.getElementById('banNoticeCountdownText');
        const statusMsgEl = document.getElementById('banAppealStatusMsg');

        if (reasonEl) {
            reasonEl.textContent = String(banInfo.reason || '違反社群或服務使用規範');
        }
        const expiresAt = Number(banInfo.expiresAt) || 0;
        if (expiryEl) {
            expiryEl.textContent = expiresAt > 0
                ? `解鎖時間：${formatDateTime(expiresAt)}`
                : '封鎖期限：永久封鎖（可透過下方表單提交申訴）';
        }
        if (statusMsgEl) {
            statusMsgEl.classList.add('hidden');
            statusMsgEl.textContent = '';
        }

        stopBanCountdown();
        if (countdownEl) {
            if (expiresAt > 0) {
                const tick = async () => {
                    const rem = expiresAt - Date.now();
                    if (rem <= 0) {
                        countdownEl.textContent = '封鎖期限已屆滿，正在自動解鎖...';
                        stopBanCountdown();
                        try {
                            const token = await getFirebaseToken();
                            if (token) {
                                const res = await fetch(`${getWorkerBase()}/ban/status`, {
                                    headers: { Authorization: `Bearer ${token}` }
                                });
                                const data = await res.json().catch(() => ({}));
                                if (data && data.ok && (!data.ban || !data.ban.isBanned)) {
                                    hideBanNoticeModal();
                                    toast('您的帳號封鎖時間已屆滿並已自動解鎖，請重新整理頁面。', 'success');
                                    global.location?.reload();
                                }
                            }
                        } catch (e) {}
                        return;
                    }
                    countdownEl.textContent = `距離自動解鎖還有：${formatCountdown(rem)}`;
                };
                tick();
                banCountdownTimer = setInterval(tick, 1000);
            } else {
                countdownEl.textContent = '目前為永久封鎖狀態';
            }
        }

        const submitBtn = document.getElementById('banAppealSubmitBtn');
        if (submitBtn) {
            submitBtn.onclick = submitBanAppealFromModal;
        }

        modal.classList.remove('hidden');
        modal.classList.add('flex');
        return true;
    }

    function hideBanNoticeModal() {
        stopBanCountdown();
        const modal = document.getElementById('banNoticeModal');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    async function submitBanAppealFromModal() {
        const inp = document.getElementById('banAppealMessageInput');
        const btn = document.getElementById('banAppealSubmitBtn');
        const statusMsgEl = document.getElementById('banAppealStatusMsg');
        const message = (inp?.value || '').trim();
        if (!message) {
            toast('請先填寫申訴原因或說明內容', 'warning');
            return;
        }
        const token = await getFirebaseToken();
        if (!token) {
            toast('請保持登入狀態再送出申訴', 'warning');
            return;
        }
        if (btn) btn.disabled = true;
        try {
            const res = await fetch(`${getWorkerBase()}/ban/appeal`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ message })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) {
                throw new Error(data.error || '送出申訴失敗');
            }
            if (inp) inp.value = '';
            if (statusMsgEl) {
                statusMsgEl.textContent = '✅ 申訴已送出，管理員將會儘速審核。';
                statusMsgEl.className = 'text-xs font-bold text-emerald-600 dark:text-emerald-400';
                statusMsgEl.classList.remove('hidden');
            }
            toast('申訴已送出', 'success');
        } catch (err) {
            if (statusMsgEl) {
                statusMsgEl.textContent = `❌ ${err.message || '送出申訴失敗'}`;
                statusMsgEl.className = 'text-xs font-bold text-rose-600 dark:text-rose-400';
                statusMsgEl.classList.remove('hidden');
            }
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    global.AdminConsole = {
        open: openAdminConsole,
        close: closeAdminConsole,
        switchTab: switchAdminTab,
        showBanNoticeModal,
        hideBanNoticeModal
    };

    const bootCheckPending = () => {
        if (global.__pendingBanNotice) {
            showBanNoticeModal(global.__pendingBanNotice);
        }
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootCheckPending);
    } else {
        bootCheckPending();
    }
})(typeof window !== 'undefined' ? window : globalThis);

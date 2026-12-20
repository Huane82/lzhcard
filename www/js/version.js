/**
 * LZHCard v15 — 版本檢查與安全快取清洗腳本 (js/version.js)
 * 修正：升版時保留離線音庫、離線辭典包、3D 資源包與使用者自訂夥伴圖片，避免更新後離線資料被洗掉。
 */
(async function () {
    const CURRENT_VERSION = '19.1.0';
    const VERSION_KEY = 'lzhcard_app_version';
    const PRESERVED_CACHE_PREFIXES = ['lzh-offline-', 'lzhcard-dict-', 'lzhcard-audio-'];
    const PRESERVED_IDB_NAMES = new Set(['LzhOfflineAssetsDB', 'LzhCompanionMediaDB', 'LZHCard_LocalDB']);
    const PRESERVED_LS_PREFIXES = [
        'lzh_companion_',
        'lzh_kohaku_stage_',
        'lzh_kohaku_daily_',
        'lzh_admin_private_chars_',
        'lzh_ios_companion_la_',
        'lzh_offline_pack_',
        'lzh_daily_goal_',
        'lzh_gamification_',
        'lzh_currency_',
        'lzh_achievements_',
        'lzh_world3d_',
        'lzh_original_account_avatar_',
        'lzh_library_',
        'lzh_book_reader_',
        'lzhcard_recent_accounts_',
        'lzh_telemetry_',
        'lzh_free_dict_cache_',
        'lzhcard_starter_100_',
        'lzhcard_guest_touched_data',
        'lzhcard_guest_first_seen_at',
        'lzhcard_guest_last_login_remind_at',
        'lzhcard_guest_weekly_notif_lang',
        'lzhcard_pending_ref_code',
        'lzhcard_pending_ref_meta',
        'lzhcard_bound_ref_cache',
        'lzh_remote_bridge_',
        'lzh_quick_drop_',
        'lzh_env_mode',
        'lzh_prod_origin_return',
        'lzhcard_inapp_tap_translate',
        'lzhcard_ft_screen_tap_',
        'lzhcard_qgb_',
        'lzhcard_custom_tts_cfg_',
        'lzhcard_voice_volume',
        'lzhcard_auto_audio',
        'lzhcard_show_sentence_front',
        'lzhcard_floating_translator_enabled',
        'lzhcard_lang_picked_v1',
        'lzhcard_native_lang',
        'user_native_lang',
        'lzhcard_ui_lang',
        'theme_preference'
    ];

    const savedVersion = localStorage.getItem(VERSION_KEY);
    if (savedVersion === CURRENT_VERSION) return;

    // 1. 保留關鍵使用者偏好與離線資源紀錄，其餘舊快取安全清理
    const preservedLs = {};
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            if (PRESERVED_LS_PREFIXES.some((p) => k.startsWith(p))) {
                preservedLs[k] = localStorage.getItem(k);
            }
        }
    } catch (e) {}

    // 僅對非常舊的 v9 以下版本做全面清洗；v15+ 採平滑升級不洗使用者本地單字
    const isLegacyWipe = savedVersion && savedVersion.startsWith('9.');
    if (isLegacyWipe) {
        sessionStorage.clear();
    }

    // 2. 清空非白名單的 IndexedDB（若為舊版遷移）
    if (isLegacyWipe && 'indexedDB' in window && typeof indexedDB.databases === 'function') {
        try {
            const dbs = await indexedDB.databases();
            await Promise.all(
                dbs.map((db) => new Promise((resolve) => {
                    if (!db.name || PRESERVED_IDB_NAMES.has(db.name)) return resolve();
                    const req = indexedDB.deleteDatabase(db.name);
                    req.onsuccess = resolve;
                    req.onerror = resolve;
                    req.onblocked = resolve;
                }))
            );
        } catch (e) {
            console.warn('IndexedDB 清除略過:', e);
        }
    }

    // 3. 僅清理舊的 App Shell Cache，絕不刪除離線語音／辭典／3D 資源包
    if ('caches' in window) {
        try {
            const cacheNames = await caches.keys();
            await Promise.all(
                cacheNames
                    .filter((name) => !PRESERVED_CACHE_PREFIXES.some((p) => name.startsWith(p)))
                    .map((name) => caches.delete(name))
            );
        } catch (e) {
            console.warn('Cache Storage 清除略過:', e);
        }
    }

    // 4. 還原白名單偏好並寫入新版號
    try {
        Object.keys(preservedLs).forEach((k) => {
            if (preservedLs[k] !== null) localStorage.setItem(k, preservedLs[k]);
        });
        localStorage.setItem(VERSION_KEY, CURRENT_VERSION);
    } catch (e) {}
})();

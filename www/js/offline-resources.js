/**
 * LZHCard v15 — 離線資源包與「先裝入口、再下載資源」管理器 (js/offline-resources.js)
 * 需求 #9-3 & Q6/Q7：
 *  - 主程式極輕量入口，玩家可在設定頁「離線資源管理」自由下載或刪除：
 *    1. 基礎＋學測核心辭典（國中 2000＋學測 7000）
 *    2. 進階考試辭典（多益 TOEIC / 托福雅思 / GRE）
 *    3. 日文 JLPT N5–N1 辭典
 *    4. 統一單字語音包（美式女聲）
 *    5. 例句語音擴充包
 *    6. 小狐嚮導三語語音包（中文 / 日文 / 英文，可各別下載刪除）
 *    7. 3D 大世界擴充資源包（僅 App / 電腦版）
 *  - 使用 Cache Storage (`lzh-offline-*`) 持久保存，受 version.js 白名單保護，斷網照樣運作。
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'resourceManagerModal';
    const STATE_KEY = 'lzh_offline_pack_registry_v1';
    const WIFI_ONLY_KEY = 'lzh_offline_pack_wifi_only';

    function getResLang() {
        try {
            const raw = (typeof global.getCurrentLanguage === 'function' ? global.getCurrentLanguage() : '')
                || localStorage.getItem('lzhcard_native_lang')
                || localStorage.getItem('user_native_lang')
                || localStorage.getItem('lzhcard_ui_lang')
                || 'zh-TW';
            const low = String(raw || '').toLowerCase();
            if (low.startsWith('ja')) return 'ja';
            if (low.startsWith('en')) return 'en';
        } catch (e) {}
        return 'zh-TW';
    }

    function trRes(zh, en, ja) {
        const lang = getResLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    const PACK_I18N = {
        'dict-en-core': {
            cat: { en: 'Dictionary Packs (0 AI Quota)', ja: '辞書パック（AI枠消費0）' },
            title: { en: 'Core 2,000 + High School 7,000 English Dictionary', ja: '基礎2000＋高校7000コア英和辞書' },
            desc: { en: 'Offline meanings, IPA, POS, natural examples & translations for instant auto-fill.', ja: '意味・発音記号・品詞・例文を完全オフラインで自動入力。' }
        },
        'dict-en-exams': {
            cat: { en: 'Dictionary Packs (0 AI Quota)', ja: '辞書パック（AI枠消費0）' },
            title: { en: 'TOEIC + TOEFL / IELTS + GRE Advanced Dictionary', ja: 'TOEIC・TOEFL/IELTS・GRE 上級辞書' },
            desc: { en: 'High-frequency business, academic & GRE exam vocabulary with example sentences.', ja: 'ビジネス・学術試験・GRE頻出語彙と自然な例文を収録。' }
        },
        'dict-ja-jlpt': {
            cat: { en: 'Dictionary Packs (0 AI Quota)', ja: '辞書パック（AI枠消費0）' },
            title: { en: 'Japanese JLPT N5–N1 Dictionary Pack', ja: '日本語 JLPT N5–N1 辞書パック' },
            desc: { en: 'Includes hiragana readings, definitions, and natural Japanese example sentences.', ja: 'ひらがな読み・意味・自然な日本語例文を収録。' }
        },
        'audio-en-words': {
            cat: { en: 'Audio Packs (Offline Pronunciation)', ja: '音声パック（オフライン発音）' },
            title: { en: 'US English Voice · Offline Word Audio', ja: 'アメリカ英語・単語オフライン音声' },
            desc: { en: 'Pre-cached word pronunciation for offline flashcard review.', ja: 'オフラインでも安定して単語発音を再生可能。' }
        },
        'audio-en-sentences': {
            cat: { en: 'Audio Packs (Offline Pronunciation)', ja: '音声パック（オフライン発音）' },
            title: { en: 'US English Voice · Example Sentence Audio', ja: 'アメリカ英語・例文朗読パック' },
            desc: { en: 'Offline example sentence audio pack; delete anytime to free space.', ja: '例文のオフライン音声パック（いつでも削除可能）。' }
        },
        'voice-guide-zh': {
            cat: { en: 'Kohaku Guide Packs (Optional)', ja: 'こはくガイド音声パック（任意）' },
            title: { en: 'Kohaku Guide · Chinese Pack', ja: 'こはくガイド・中国語パック' },
            desc: { en: 'Traditional Chinese guide voice data.', ja: '繁体字中国語ガイド音声データ。' }
        },
        'voice-guide-ja': {
            cat: { en: 'Kohaku Guide Packs (Optional)', ja: 'こはくガイド音声パック（任意）' },
            title: { en: 'Kohaku Guide · Japanese Pack', ja: 'こはくガイド・日本語パック' },
            desc: { en: 'Japanese anime-style guide voice data.', ja: 'アニメ風日本語ガイド音声データ。' }
        },
        'voice-guide-en': {
            cat: { en: 'Kohaku Guide Packs (Optional)', ja: 'こはくガイド音声パック（任意）' },
            title: { en: 'Kohaku Guide · English Pack', ja: 'こはくガイド・英語パック' },
            desc: { en: 'Lively US English guide voice data.', ja: '明るい英語ガイド音声データ。' }
        },
        'world-3d-pack': {
            cat: { en: 'Game Expansion Pack', ja: 'ゲーム拡張パック' },
            title: { en: '3D Adventure World Expansion', ja: '3D アドベンチャー拡張パック' },
            desc: { en: 'Three.js 3D world assets & avatar loaders (Staging / Desktop & Mobile App).', ja: '3Dワールド描画アセットとキャラローダー（テスト版／アプリ向け）。' }
        }
    };

    function getPackField(p, field) {
        const lang = getResLang();
        if (lang !== 'zh-TW' && PACK_I18N[p.id]) {
            const key = field === 'category' ? 'cat' : field;
            if (PACK_I18N[p.id][key] && PACK_I18N[p.id][key][lang]) {
                return PACK_I18N[p.id][key][lang];
            }
        }
        return p[field];
    }

    const PACKS = [
        {
            id: 'dict-en-core',
            cacheName: 'lzh-offline-dict-core',
            category: '辭典包（免 AI 額度秒填）',
            title: '國中基礎 2000 + 學測 7000 核心辭典',
            desc: '預寫釋義、音標、詞性、自然例句與中文翻譯，支援完全離線查詢與自動填入',
            estSizeLabel: '約 1.8 MB',
            files: ['data/dict-en-core.json', 'data/dict-en-gsat-adv.json', 'data/morphology-extended.json'],
            appOnly: false,
            recommended: true
        },
        {
            id: 'dict-en-exams',
            cacheName: 'lzh-offline-dict-exams',
            category: '辭典包（免 AI 額度秒填）',
            title: '多益 TOEIC + 托福雅思 + GRE 進階辭典',
            desc: '涵蓋職場商務、學術科考與進階 GRE 高頻單字例句',
            estSizeLabel: '約 0.9 MB',
            files: ['data/dict-en-exams.json'],
            appOnly: false
        },
        {
            id: 'dict-ja-jlpt',
            cacheName: 'lzh-offline-dict-jlpt',
            category: '辭典包（免 AI 額度秒填）',
            title: '日文 JLPT N5–N1 辭典包',
            desc: '含純平假名讀音、繁中釋義與自然日文例句',
            estSizeLabel: '約 0.8 MB',
            files: ['data/dict-ja-jlpt.json'],
            appOnly: false
        },
        {
            id: 'audio-en-words',
            cacheName: 'lzh-offline-audio-words',
            category: '統一語音包（斷網可發音）',
            title: '統一美式女聲 · 單字離線音庫',
            desc: '預載核心單字統一音色音檔，斷網刷字卡也能穩定發音（並支援邊學邊快取）',
            estSizeLabel: '約 45 MB（分包）',
            manifestUrl: 'audio/manifest-words.json',
            files: [],
            appOnly: false,
            recommended: true
        },
        {
            id: 'audio-en-sentences',
            cacheName: 'lzh-offline-audio-sentences',
            category: '統一語音包（斷網可發音）',
            title: '統一美式女聲 · 例句朗讀包',
            desc: '完整例句離線音檔，可隨時刪除釋放儲存空間',
            estSizeLabel: '約 160 MB（分包）',
            manifestUrl: 'audio/manifest-sentences.json',
            files: [],
            appOnly: false
        },
        {
            id: 'voice-guide-zh',
            cacheName: 'lzh-offline-guide-zh',
            category: '小狐嚮導三語聲線（可單獨下載／刪除）',
            title: '小狐嚮導 · 中文語音包',
            desc: '元氣幽默的繁體中文專屬嚮導配音',
            estSizeLabel: '約 12 MB',
            manifestUrl: 'audio/guide/zh/manifest.json',
            files: [],
            appOnly: false
        },
        {
            id: 'voice-guide-ja',
            cacheName: 'lzh-offline-guide-ja',
            category: '小狐嚮導三語聲線（可單獨下載／刪除）',
            title: '小狐嚮導 · 日文語音包',
            desc: '日系動漫風元氣日語嚮導聲線',
            estSizeLabel: '約 12 MB',
            manifestUrl: 'audio/guide/ja/manifest.json',
            files: [],
            appOnly: false
        },
        {
            id: 'voice-guide-en',
            cacheName: 'lzh-offline-guide-en',
            category: '小狐嚮導三語聲線（可單獨下載／刪除）',
            title: '小狐嚮導 · 英文語音包',
            desc: '活潑美式英語嚮導聲線（自訂角色亦使用美式女聲）',
            estSizeLabel: '約 11 MB',
            manifestUrl: 'audio/guide/en/manifest.json',
            files: [],
            appOnly: false
        },
        {
            id: 'world-3d-pack',
            cacheName: 'lzh-offline-3d-world',
            category: '遊戲擴充包',
            title: '3D 卡通大世界冒險擴充包',
            desc: 'Three.js 3D 場景、卡通著色器與 VRM/glTF/PMX 角色載入器（僅 App / 電腦版可用，免用時可刪除省空間）',
            estSizeLabel: '約 28 MB',
            files: ['js/world-3d.js', 'images/companions/kohaku_happy.png', 'images/companions/sakura_happy.png', 'images/companions/soma_happy.png'],
            appOnly: true
        }
    ];

    const downloadingMap = new Map();

    function loadRegistry() {
        try {
            return JSON.parse(localStorage.getItem(STATE_KEY) || '{}') || {};
        } catch (e) {
            return {};
        }
    }

    function saveRegistry(reg) {
        try {
            localStorage.setItem(STATE_KEY, JSON.stringify(reg));
        } catch (e) {}
    }

    function isPackInstalled(packId) {
        const reg = loadRegistry();
        return Boolean(reg[packId] && reg[packId].installed);
    }

    function isWifiOnly() {
        return localStorage.getItem(WIFI_ONLY_KEY) === 'true';
    }

    function setWifiOnly(flag) {
        localStorage.setItem(WIFI_ONLY_KEY, flag ? 'true' : 'false');
    }

    function isNativeOrDesktop() {
        try {
            const cap = global.Capacitor;
            if (cap && (typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : cap.isNative)) return true;
            if (global.LZHDesktopWidget || navigator.userAgent.includes('Electron')) return true;
            if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return true;
        } catch (e) {}
        return false;
    }

    function formatBytes(bytes) {
        const b = Number(bytes) || 0;
        if (b < 1024) return `${b} B`;
        if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
        return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    }

    async function downloadPack(packId, onProgress) {
        const pack = PACKS.find((p) => p.id === packId);
        if (!pack) return false;

        if (isWifiOnly() && navigator.connection && navigator.connection.type && navigator.connection.type !== 'wifi' && navigator.connection.type !== 'ethernet') {
            if (typeof global.showToast === 'function') {
                global.showToast('已開啟「僅 Wi‑Fi 下載」，目前為行動網路，已暫緩下載', 'warning');
            }
            return false;
        }

        downloadingMap.set(packId, { pct: 5, status: '準備資源清單...' });
        renderModal();

        let urls = Array.isArray(pack.files) ? pack.files.slice() : [];
        if (pack.manifestUrl) {
            try {
                const mRes = await fetch(pack.manifestUrl);
                if (mRes.ok) {
                    const manifest = await mRes.json();
                    if (Array.isArray(manifest.files)) {
                        urls = urls.concat(manifest.files);
                    }
                }
            } catch (e) {
                // 清單尚未產生時標記為「即時邊學邊快取」就緒模式
            }
        }

        let totalBytes = 0;
        let doneCount = 0;

        if ('caches' in global && urls.length > 0) {
            const cache = await caches.open(pack.cacheName);
            for (const u of urls) {
                try {
                    const res = await fetch(u);
                    if (res && res.ok) {
                        const clone = res.clone();
                        const blob = await res.blob();
                        totalBytes += blob.size || 0;
                        await cache.put(u, clone);
                    }
                } catch (e) {
                    console.warn('[OfflineResources] 下載失敗略過:', u, e);
                }
                doneCount += 1;
                const pct = Math.min(99, Math.round((doneCount / urls.length) * 100));
                downloadingMap.set(packId, { pct, status: `下載中 ${doneCount}/${urls.length}` });
                if (typeof onProgress === 'function') onProgress(pct);
                renderModal();
            }
        }

        const reg = loadRegistry();
        reg[packId] = {
            installed: true,
            bytes: totalBytes,
            fileCount: doneCount,
            updatedAt: Date.now()
        };
        saveRegistry(reg);
        downloadingMap.delete(packId);

        // 若為辭典包，立即通知辭典引擎重新載入索引
        if (packId.startsWith('dict-') && global.LZHDictionary && typeof global.LZHDictionary.reload === 'function') {
            global.LZHDictionary.reload().catch(() => {});
        }

        if (typeof global.showToast === 'function') {
            global.showToast(`已完成下載「${pack.title}」`, 'success');
        }
        renderModal();
        return true;
    }

    async function deletePack(packId) {
        const pack = PACKS.find((p) => p.id === packId);
        if (!pack) return false;
        if ('caches' in global) {
            try {
                await caches.delete(pack.cacheName);
            } catch (e) {}
        }
        const reg = loadRegistry();
        delete reg[packId];
        saveRegistry(reg);

        if (packId.startsWith('dict-') && global.LZHDictionary && typeof global.LZHDictionary.reload === 'function') {
            global.LZHDictionary.reload().catch(() => {});
        }
        if (typeof global.showToast === 'function') {
            global.showToast(`已刪除「${pack.title}」，已釋放本機空間`, 'info');
        }
        renderModal();
        return true;
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.className = 'hidden fixed inset-0 z-[80] bg-slate-900/60 flex items-center justify-center p-4';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhResMgrHost" class="w-full max-w-2xl mx-auto"></div>`;
        document.body.appendChild(el);
        if (global.LZHFullScreenSheet && typeof global.LZHFullScreenSheet.enhance === 'function') {
            global.LZHFullScreenSheet.enhance(el);
        }
        return el;
    }

    function renderModal() {
        const host = document.getElementById('lzhResMgrHost');
        if (!host) return;
        const reg = loadRegistry();
        const totalInstalledBytes = Object.values(reg).reduce((sum, item) => sum + (Number(item && item.bytes) || 0), 0);
        const installedCount = Object.values(reg).filter((x) => x && x.installed).length;

        // 依分類分組（正式服非管理員隱藏 3D 大世界資源包）
        const world3dAllowed = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
        const visiblePacks = PACKS.filter((p) => p.id !== 'world-3d-pack' || world3dAllowed);
        const groups = new Map();
        visiblePacks.forEach((p) => {
            const cat = getPackField(p, 'category');
            if (!groups.has(cat)) groups.set(cat, []);
            groups.get(cat).push(p);
        });

        let groupsHtml = '';
        groups.forEach((items, cat) => {
            groupsHtml += `
                <div class="space-y-2.5">
                    <div class="text-xs font-bold text-slate-500 dark:text-slate-400 px-1">${cat}</div>
                    <div class="space-y-2">
                        ${items.map((p) => {
                            const rec = reg[p.id];
                            const installed = Boolean(rec && rec.installed);
                            const dl = downloadingMap.get(p.id);
                            const lockedWeb = p.appOnly && !isNativeOrDesktop();
                            const sizeText = installed && rec.bytes > 0
                                ? trRes(`已佔用 ${formatBytes(rec.bytes)}`, `Using ${formatBytes(rec.bytes)}`, `使用容量 ${formatBytes(rec.bytes)}`)
                                : p.estSizeLabel;
                            return `
                                <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex items-start justify-between gap-3">
                                    <div class="min-w-0 space-y-1">
                                        <div class="flex items-center gap-1.5 flex-wrap">
                                            <span class="text-sm font-bold text-slate-900 dark:text-white">${getPackField(p, 'title')}</span>
                                            ${p.recommended ? `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#007AFF]/10 text-[#007AFF]">${trRes('推薦', 'Recommended', 'おすすめ')}</span>` : ''}
                                            ${installed ? `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">${trRes('已下載', 'Installed', '導入済')}</span>` : ''}
                                        </div>
                                        <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">${getPackField(p, 'desc')}</p>
                                        <div class="text-[11px] font-mono text-slate-400">${sizeText}${lockedWeb ? trRes(' · 僅限 App / 電腦版開啟', ' · App / Desktop only', ' · アプリ／PC版限定') : ''}</div>
                                        ${dl ? `
                                            <div class="pt-1 space-y-1">
                                                <div class="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                                    <div class="h-full bg-[#007AFF] transition-all" style="width:${dl.pct}%"></div>
                                                </div>
                                                <div class="text-[10px] text-[#007AFF] font-semibold">${dl.status} (${dl.pct}%)</div>
                                            </div>
                                        ` : ''}
                                    </div>
                                    <div class="shrink-0 flex items-center gap-1.5">
                                        ${dl
                                            ? `<span class="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-400">${trRes('下載中', 'Downloading', 'DL中')}</span>`
                                            : installed
                                                ? `<button type="button" data-res-delete="${p.id}" class="px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 cursor-pointer">${trRes('刪除', 'Delete', '削除')}</button>`
                                                : `<button type="button" data-res-download="${p.id}" ${lockedWeb ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl text-xs font-semibold apple-btn-primary cursor-pointer ${lockedWeb ? 'opacity-40 cursor-not-allowed' : ''}">${trRes('下載', 'Download', 'ダウンロード')}</button>`
                                        }
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        });

        host.innerHTML = `
            <div class="space-y-5">
                <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3 flex-wrap">
                    <div>
                        <div class="text-sm font-bold text-slate-900 dark:text-white">${trRes('離線資源與模組管理', 'Offline Packs & Resource Manager', 'オフラインリソース管理')}</div>
                        <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            ${trRes(`已安裝 <strong>${installedCount}</strong> 個資源包 · 本機快取 ${formatBytes(totalInstalledBytes)}（更新 App 不會清除）`, `Installed <strong>${installedCount}</strong> pack(s) · Local cache ${formatBytes(totalInstalledBytes)} (kept across app updates)`, `<strong>${installedCount}</strong> パック導入済 · キャッシュ ${formatBytes(totalInstalledBytes)}（更新時も保持）`)}
                        </div>
                    </div>
                    <label class="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input type="checkbox" id="lzhResWifiOnlyChk" ${isWifiOnly() ? 'checked' : ''} class="accent-[#007AFF] w-4 h-4">
                        <span>${trRes('僅在 Wi‑Fi 下載', 'Wi‑Fi only downloads', 'Wi‑Fi接続時のみDL')}</span>
                    </label>
                </div>

                ${groupsHtml}
            </div>
        `;

        const wifiChk = document.getElementById('lzhResWifiOnlyChk');
        if (wifiChk) wifiChk.onchange = () => setWifiOnly(wifiChk.checked);

        host.querySelectorAll('[data-res-download]').forEach((btn) => {
            btn.addEventListener('click', () => downloadPack(btn.getAttribute('data-res-download')));
        });
        host.querySelectorAll('[data-res-delete]').forEach((btn) => {
            btn.addEventListener('click', () => deletePack(btn.getAttribute('data-res-delete')));
        });
    }

    function open() {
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

    // 首次自動在背景快取核心辭典包（輕量、不卡畫面）
    function autoWarmCorePack() {
        if (!isPackInstalled('dict-en-core')) {
            downloadPack('dict-en-core').catch(() => {});
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(autoWarmCorePack, 2500));
    } else {
        setTimeout(autoWarmCorePack, 2500);
    }

    if (typeof global.addEventListener === 'function') {
        global.addEventListener('lzh:language-changed', () => {
            const el = document.getElementById(MODAL_ID);
            if (el && !el.classList.contains('hidden')) renderModal();
        });
    }

    global.LZHOfflineResources = {
        PACKS,
        open,
        close,
        downloadPack,
        deletePack,
        isPackInstalled,
        isNativeOrDesktop
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v19.1.0 — 管理員面板「跨網無損互傳 (Quick Drop)」獨立全螢幕模組
 *
 * 設計規範：
 * - 走既有的本機遠端中控橋接 (remote-bridge.mjs) + Tailscale Funnel HTTPS，跨 Wi-Fi / 4G / 5G 通用
 * - 電腦端獨立資料夾：C:\Users\tomli\Downloads\LZHCard-Drop（與 LocalSend 分離）
 * - 原始二進位 4 MB 分塊直傳（最高 2 GB、不經 Canvas 壓縮、SHA-256 無損驗證）
 * - 短效簽章票券 + HTTP 206 Range 串流預覽與原檔零記憶體下載
 * - 雙向 Windows 系統剪貼簿同步、電腦端整頁拖放與 Ctrl+V 截圖無損傳送
 * - Apple HIG 簡潔全螢幕設計、單色幾何 SVG、零 Emoji、完整繁體中文 / 英文 / 日文三語
 */
(function (global) {
    'use strict';

    const REMOTE_LS_URL = 'lzh_remote_bridge_url';
    const REMOTE_LS_TOKEN = 'lzh_remote_bridge_token';
    const SYNC_CLIP_LS_KEY = 'lzh_quick_drop_sync_clip';
    const DEFAULT_CHUNK_BYTES = 4 * 1024 * 1024;
    const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;
    const SHARE_MAX_BYTES = 100 * 1024 * 1024;

    const SVG = {
        back: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
        more: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/><circle cx="5" cy="12" r="1.4"/></svg>',
        refresh: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        clip: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>',
        folder: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
        attach: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',
        send: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
        download: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        share: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
        copy: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        trash: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
        file: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
        play: '<svg class="w-6 h-6" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
        shieldCheck: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>',
        x: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        dropHero: '<svg class="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 16V4m0 0L3 8m4-4l4 4"/><path d="M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>',
        broom: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>'
    };

    let isOpen = false;
    let stateData = null;
    let lastRevision = 0;
    let loading = false;
    let errorMsg = '';
    let filterMode = 'all'; // 'all' | 'text' | 'file'
    let menuOpen = false;
    let pollTimer = null;
    let expandedTexts = new Set();
    let activeVideos = new Set();
    let lightboxFileId = '';
    let syncClipOnSend = false;
    try { syncClipOnSend = localStorage.getItem(SYNC_CLIP_LS_KEY) === '1'; } catch (_) {}

    // 票券快取：fileId -> { ticket, expiresAt, previewUrl, downloadUrl }
    const ticketCache = new Map();
    const pendingTicketReqs = new Map();

    // 上傳佇列與狀態
    const uploadQueue = [];
    let isUploadingQueue = false;
    let activeUploads = []; // { localId, file, name, size, sentBytes, pct, speedBps, status, error, abortCtrl, uploadId }
    let dragDepth = 0;

    function getLang() {
        try {
            if (typeof global.getUiLang === 'function') return global.getUiLang();
            return localStorage.getItem('lzhcard_ui_lang') || 'zh-TW';
        } catch (_) {
            return 'zh-TW';
        }
    }

    function tr(zh, en, ja) {
        const l = getLang();
        if (l === 'en') return en;
        if (l === 'ja') return ja;
        return zh;
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function toast(msg, type = 'info') {
        if (typeof global.showToast === 'function') {
            global.showToast(msg, type);
            return;
        }
        const el = document.getElementById('lzhQdToast');
        if (!el) return;
        el.textContent = msg;
        el.className = `fixed left-1/2 -translate-x-1/2 bottom-24 z-[10095] px-4 py-2 rounded-full text-xs font-semibold shadow-lg transition-opacity duration-200 ${
            type === 'error' ? 'bg-rose-600 text-white' : (type === 'success' ? 'bg-emerald-600 text-white' : 'bg-slate-900/92 dark:bg-white/92 text-white dark:text-slate-900')
        }`;
        el.style.opacity = '1';
        clearTimeout(el._t);
        el._t = setTimeout(() => { el.style.opacity = '0'; }, 2600);
    }

    function getBridgeConfig() {
        let url = '';
        let token = '';
        try {
            url = String(localStorage.getItem(REMOTE_LS_URL) || '').trim().replace(/\/+$/, '');
            token = String(localStorage.getItem(REMOTE_LS_TOKEN) || '').trim();
        } catch (_) {}
        return { url, token };
    }

    function detectDeviceLabel() {
        const ua = navigator.userAgent || '';
        const isElectron = /Electron/i.test(ua) || Boolean(global.lzhDesktop);
        if (isElectron) return 'Windows App';
        if (/iPhone/i.test(ua)) return 'iPhone';
        if (/iPad/i.test(ua)) return 'iPad';
        if (/Android/i.test(ua)) return 'Android';
        if (/Windows/i.test(ua)) return 'Windows Web';
        if (/Macintosh|Mac OS/i.test(ua)) return 'macOS Web';
        return 'Web';
    }

    function isMobilePlatform() {
        const ua = navigator.userAgent || '';
        return /iPhone|iPad|iPod|Android/i.test(ua) || Boolean(global.Capacitor && global.Capacitor.isNativePlatform && global.Capacitor.isNativePlatform());
    }

    function formatBytes(bytes) {
        const n = Number(bytes) || 0;
        if (n < 1024) return `${n} B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
        return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    function formatRelativeTime(ts) {
        const diff = Math.max(0, Date.now() - Number(ts || 0));
        if (diff < 45_000) return tr('剛剛', 'Just now', 'たった今');
        if (diff < 3600_000) {
            const m = Math.floor(diff / 60_000);
            return tr(`${m} 分鐘前`, `${m}m ago`, `${m}分前`);
        }
        if (diff < 86400_000) {
            const h = Math.floor(diff / 3600_000);
            return tr(`${h} 小時前`, `${h}h ago`, `${h}時間前`);
        }
        const d = new Date(Number(ts || 0));
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return `${mm}/${dd} ${hh}:${mi}`;
    }

    function formatRemaining(ms) {
        const val = Math.max(0, Number(ms) || 0);
        const days = Math.floor(val / (24 * 3600_000));
        const hours = Math.floor((val % (24 * 3600_000)) / 3600_000);
        if (days >= 1) return tr(`剩餘 ${days} 天`, `${days}d left`, `残り${days}日`);
        if (hours >= 1) return tr(`剩餘 ${hours} 小時`, `${hours}h left`, `残り${hours}時間`);
        return tr('即將過期', 'Expiring soon', 'まもなく期限');
    }

    function getFileExtBadge(fileName) {
        const idx = String(fileName || '').lastIndexOf('.');
        if (idx <= 0 || idx === fileName.length - 1) return 'FILE';
        return fileName.slice(idx + 1).toUpperCase().slice(0, 6);
    }

    async function bridgeApi(path, options = {}) {
        const cfg = getBridgeConfig();
        if (!cfg.url) {
            throw new Error(tr('尚未設定電腦端橋接網址，請先至「橋接設定」完成配對', 'Bridge URL not configured. Set it in Bridge Settings first.', 'ブリッジURLが未設定です。先にブリッジ設定を行ってください。'));
        }
        const headers = { 'X-LZH-Bridge-Token': cfg.token, ...(options.headers || {}) };
        if (!options.binary && !headers['Content-Type']) {
            headers['Content-Type'] = 'application/json';
        }
        const res = await fetch(`${cfg.url}${path}`, {
            method: options.method || 'GET',
            headers,
            body: options.binary ? options.body : (options.body !== undefined ? JSON.stringify(options.body) : undefined),
            signal: options.signal
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) {
            throw new Error(data.error || `HTTP ${res.status}`);
        }
        return data;
    }

    async function ensureTicket(fileId) {
        const cached = ticketCache.get(fileId);
        if (cached && cached.expiresAt - Date.now() > 60_000) {
            return cached;
        }
        if (pendingTicketReqs.has(fileId)) {
            return pendingTicketReqs.get(fileId);
        }
        const cfg = getBridgeConfig();
        const p = bridgeApi(`/api/drop/files/${encodeURIComponent(fileId)}/ticket`, { method: 'POST' })
            .then((res) => {
                const base = `${cfg.url}/api/drop/stream/${encodeURIComponent(fileId)}?ticket=${encodeURIComponent(res.ticket)}`;
                const entry = {
                    ticket: res.ticket,
                    expiresAt: res.expiresAt,
                    previewUrl: base,
                    downloadUrl: `${base}&dl=1`
                };
                ticketCache.set(fileId, entry);
                pendingTicketReqs.delete(fileId);
                return entry;
            })
            .catch((err) => {
                pendingTicketReqs.delete(fileId);
                throw err;
            });
        pendingTicketReqs.set(fileId, p);
        return p;
    }

    async function fetchDropState(silent = false) {
        const cfg = getBridgeConfig();
        if (!cfg.url) {
            stateData = null;
            errorMsg = tr('尚未設定電腦端橋接網址，請先前往「橋接設定」輸入 Tailscale 網址與密鑰。', 'PC Bridge URL is not configured yet. Open Bridge Settings to pair.', 'PCブリッジが未設定です。ブリッジ設定でURLとトークンを登録してください。');
            updateDynamicSections();
            return;
        }
        if (!silent) {
            loading = true;
            updateDynamicSections();
        }
        try {
            const qs = silent && lastRevision > 0 ? `?since=${lastRevision}` : '';
            const res = await bridgeApi(`/api/drop/state${qs}`);
            errorMsg = '';
            loading = false;
            if (res.unchanged) {
                updateHeaderStatusOnly(res.stats);
                return;
            }
            stateData = res;
            lastRevision = Number(res.revision) || 0;
            updateDynamicSections();
            hydrateVisibleImageThumbnails();
        } catch (err) {
            loading = false;
            errorMsg = err.message || tr('無法連線至電腦端遠端橋接', 'Cannot reach PC remote bridge', 'PCブリッジに接続できません');
            updateDynamicSections();
        }
    }

    function startPolling() {
        stopPolling();
        pollTimer = setInterval(() => {
            if (!isOpen) return;
            if (document.visibilityState === 'hidden') return;
            void fetchDropState(true);
        }, 2500);
    }

    function stopPolling() {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
    }

    async function hydrateVisibleImageThumbnails() {
        if (!stateData || !Array.isArray(stateData.items)) return;
        const imgItems = stateData.items.filter((x) => x.kind === 'file' && x.mediaType === 'image').slice(0, 30);
        for (const item of imgItems) {
            const imgEl = document.querySelector(`[data-qd-thumb="${item.id}"]`);
            if (!imgEl || imgEl.getAttribute('data-loaded') === '1') continue;
            try {
                const tk = await ensureTicket(item.id);
                if (!isOpen) return;
                const liveEl = document.querySelector(`[data-qd-thumb="${item.id}"]`);
                if (liveEl) {
                    liveEl.src = tk.previewUrl;
                    liveEl.setAttribute('data-loaded', '1');
                }
            } catch (_) {}
        }
    }

    /* ======================================================================
       上傳佇列（4 MB 原始位元組分塊直傳，最高 2 GB，支援取消與重試）
       ====================================================================== */

    function enqueueFilesForUpload(fileList) {
        const files = Array.from(fileList || []).filter(Boolean);
        if (files.length === 0) return;

        for (const file of files) {
            if (file.size > MAX_FILE_BYTES) {
                toast(tr(`「${file.name}」超過 2 GB 單檔上限，已略過`, `"${file.name}" exceeds the 2 GB limit`, `「${file.name}」は2GB上限を超えています`), 'error');
                continue;
            }
            const job = {
                localId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                file,
                name: file.name || `paste_${Date.now()}.png`,
                size: file.size,
                sentBytes: 0,
                pct: 0,
                speedBps: 0,
                status: 'queued', // queued | uploading | finalizing | done | error | cancelled
                error: '',
                abortCtrl: null,
                uploadId: ''
            };
            activeUploads.unshift(job);
            uploadQueue.push(job);
        }
        renderUploadsStrip();
        if (!isUploadingQueue) {
            void processUploadQueue();
        }
    }

    async function processUploadQueue() {
        if (isUploadingQueue) return;
        isUploadingQueue = true;
        try {
            while (uploadQueue.length > 0) {
                const job = uploadQueue.shift();
                if (!job || job.status === 'cancelled') continue;
                await runSingleChunkedUpload(job);
            }
        } finally {
            isUploadingQueue = false;
            // 清除已完成的進度列（保留錯誤列供檢視）
            setTimeout(() => {
                activeUploads = activeUploads.filter((j) => j.status === 'uploading' || j.status === 'queued' || j.status === 'finalizing' || j.status === 'error');
                renderUploadsStrip();
            }, 1800);
        }
    }

    async function runSingleChunkedUpload(job) {
        const abortCtrl = new AbortController();
        job.abortCtrl = abortCtrl;
        job.status = 'uploading';
        renderUploadsStrip();

        try {
            const initRes = await bridgeApi('/api/drop/upload/init', {
                method: 'POST',
                body: {
                    name: job.name,
                    size: job.size,
                    mime: job.file.type || 'application/octet-stream',
                    sender: detectDeviceLabel()
                },
                signal: abortCtrl.signal
            });
            job.uploadId = initRes.uploadId;
            const chunkSize = Number(initRes.chunkBytes) || DEFAULT_CHUNK_BYTES;
            const startedAt = Date.now();
            let offset = 0;

            while (offset < job.size) {
                if (abortCtrl.signal.aborted) throw Object.assign(new Error('ABORTED'), { name: 'AbortError' });
                const end = Math.min(job.size, offset + chunkSize);
                const sliceBlob = job.file.slice(offset, end);

                let attempt = 0;
                let uploaded = false;
                while (!uploaded) {
                    try {
                        await bridgeApi(`/api/drop/upload/${encodeURIComponent(job.uploadId)}/chunk?offset=${offset}`, {
                            method: 'POST',
                            binary: true,
                            headers: {
                                'Content-Type': 'application/octet-stream',
                                'X-Drop-Offset': String(offset)
                            },
                            body: sliceBlob,
                            signal: abortCtrl.signal
                        });
                        uploaded = true;
                    } catch (chunkErr) {
                        if (abortCtrl.signal.aborted) throw chunkErr;
                        attempt += 1;
                        if (attempt >= 3) throw chunkErr;
                        await new Promise((r) => setTimeout(r, 700 * attempt));
                    }
                }

                offset = end;
                job.sentBytes = offset;
                job.pct = job.size > 0 ? Math.min(99, Math.round((offset / job.size) * 100)) : 100;
                const elapsedSec = Math.max(0.15, (Date.now() - startedAt) / 1000);
                job.speedBps = offset / elapsedSec;
                renderUploadsStrip();
            }

            job.status = 'finalizing';
            job.pct = 100;
            renderUploadsStrip();

            await bridgeApi(`/api/drop/upload/${encodeURIComponent(job.uploadId)}/complete`, {
                method: 'POST',
                body: {},
                signal: abortCtrl.signal
            });

            job.status = 'done';
            renderUploadsStrip();
            toast(tr(`已無損送出「${job.name}」`, `Sent "${job.name}" losslessly`, `「${job.name}」を無劣化送信しました`), 'success');
            await fetchDropState(false);
        } catch (err) {
            if (err && (err.name === 'AbortError' || err.message === 'ABORTED')) {
                job.status = 'cancelled';
                if (job.uploadId) {
                    bridgeApi(`/api/drop/upload/${encodeURIComponent(job.uploadId)}`, { method: 'DELETE' }).catch(() => {});
                }
            } else {
                job.status = 'error';
                job.error = err?.message || tr('上傳失敗', 'Upload failed', 'アップロード失敗');
                if (job.uploadId) {
                    bridgeApi(`/api/drop/upload/${encodeURIComponent(job.uploadId)}`, { method: 'DELETE' }).catch(() => {});
                }
                toast(`${job.name}: ${job.error}`, 'error');
            }
            renderUploadsStrip();
        }
    }

    function cancelUploadJob(localId) {
        const job = activeUploads.find((j) => j.localId === localId);
        if (!job) return;
        job.status = 'cancelled';
        if (job.abortCtrl) {
            try { job.abortCtrl.abort(); } catch (_) {}
        }
        activeUploads = activeUploads.filter((j) => j.localId !== localId);
        renderUploadsStrip();
    }

    /* ======================================================================
       動作處理：文字送出、剪貼簿雙向、下載、分享存相簿、刪除、清空
       ====================================================================== */

    async function handleSendText() {
        const input = document.getElementById('lzhQdTextInput');
        if (!input) return;
        const text = String(input.value || '');
        if (!text.trim()) return;
        const btn = document.getElementById('lzhQdSendBtn');
        if (btn) btn.disabled = true;
        try {
            const res = await bridgeApi('/api/drop/text', {
                method: 'POST',
                body: {
                    text,
                    sender: detectDeviceLabel(),
                    syncClipboard: syncClipOnSend
                }
            });
            input.value = '';
            input.style.height = 'auto';
            toast(
                res.clipboardSynced
                    ? tr('文字已無損傳送並寫入電腦剪貼簿', 'Sent & synced to PC clipboard', '送信しPCクリップボードにもコピーしました')
                    : tr('文字已無損傳送', 'Text sent losslessly', 'テキストを送信しました'),
                'success'
            );
            await fetchDropState(false);
        } catch (err) {
            toast(err.message || tr('傳送失敗', 'Send failed', '送信に失敗しました'), 'error');
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    async function copyToLocalClipboard(text) {
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(text);
                toast(tr('已複製到本機剪貼簿', 'Copied to clipboard', 'クリップボードにコピーしました'), 'success');
                return;
            }
        } catch (_) {}
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try {
            document.execCommand('copy');
            toast(tr('已複製到本機剪貼簿', 'Copied to clipboard', 'クリップボードにコピーしました'), 'success');
        } catch (_) {
            toast(tr('無法自動複製，請長按文字手動複製', 'Unable to copy automatically', '自動コピーできませんでした'), 'error');
        } finally {
            ta.remove();
        }
    }

    async function handlePullPcClipboard() {
        try {
            const res = await bridgeApi('/api/drop/clipboard');
            const clipText = String(res.text || '');
            if (!clipText) {
                toast(tr('電腦系統剪貼簿目前沒有文字內容', 'PC clipboard has no text right now', 'PCクリップボードにテキストがありません'), 'info');
                return;
            }
            await copyToLocalClipboard(clipText);
            // 也同步寫入互傳流方便保留查閱
            await bridgeApi('/api/drop/text', {
                method: 'POST',
                body: { text: clipText, sender: tr('Windows 剪貼簿', 'Windows Clipboard', 'Windows クリップボード') }
            });
            toast(tr('已讀取電腦剪貼簿並複製到本機', 'Pulled PC clipboard & copied locally', 'PCクリップボードを取得しコピーしました'), 'success');
            await fetchDropState(false);
        } catch (err) {
            toast(err.message || tr('讀取電腦剪貼簿失敗', 'Failed to read PC clipboard', 'PCクリップボード読取失敗'), 'error');
        }
    }

    async function handlePushPcClipboard(text) {
        try {
            await bridgeApi('/api/drop/clipboard', { method: 'POST', body: { text } });
            toast(tr('已寫入 Windows 電腦剪貼簿，電腦直接 Ctrl+V 即可貼上', 'Written to PC clipboard — press Ctrl+V on PC', 'PCクリップボードに書き込みました（Ctrl+Vで貼付可能）'), 'success');
        } catch (err) {
            toast(err.message || tr('寫入電腦剪貼簿失敗', 'Failed to write PC clipboard', 'PCクリップボード書込失敗'), 'error');
        }
    }

    async function handleOpenPcFolder(fileId = '') {
        try {
            await bridgeApi('/api/drop/open-folder', { method: 'POST', body: { fileId } });
            toast(tr('已在電腦端開啟 LZHCard-Drop 資料夾', 'Opened LZHCard-Drop folder on PC', 'PCでLZHCard-Dropフォルダを開きました'), 'success');
        } catch (err) {
            toast(err.message || tr('開啟資料夾失敗', 'Failed to open folder', 'フォルダを開けませんでした'), 'error');
        }
    }

    async function handleDownloadFile(fileId) {
        try {
            const tk = await ensureTicket(fileId);
            const item = (stateData?.items || []).find((x) => x.id === fileId);
            const isCapNative = Boolean(global.Capacitor && global.Capacitor.isNativePlatform && global.Capacitor.isNativePlatform());
            if (isCapNative && typeof global.openExternalUrl === 'function') {
                global.openExternalUrl(tk.downloadUrl);
                toast(tr('已交由系統下載無損原檔', 'Started native lossless download', '無劣化原ファイルのダウンロードを開始しました'), 'info');
                return;
            }
            const a = document.createElement('a');
            a.href = tk.downloadUrl;
            a.download = item?.name || 'download';
            a.rel = 'noopener';
            document.body.appendChild(a);
            a.click();
            a.remove();
            toast(tr('開始無損原檔下載', 'Lossless download started', '無劣化ダウンロードを開始しました'), 'success');
        } catch (err) {
            toast(err.message || tr('下載失敗', 'Download failed', 'ダウンロード失敗'), 'error');
        }
    }

    async function handleNativeShareFile(fileId) {
        const item = (stateData?.items || []).find((x) => x.id === fileId);
        if (!item) return;
        if (item.size > SHARE_MAX_BYTES) {
            toast(tr('檔案大於 100 MB，改用串流原檔下載更穩定', 'Over 100 MB — using direct stream download instead', '100MB超のため直接ダウンロードに切り替えます'), 'info');
            return handleDownloadFile(fileId);
        }
        try {
            toast(tr('正在準備無損原檔供系統儲存／分享...', 'Preparing lossless original file...', '無劣化原ファイルを準備中...'), 'info');
            const tk = await ensureTicket(fileId);
            const res = await fetch(tk.previewUrl);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            const fileObj = new File([blob], item.name || item.storedName, { type: item.mime || blob.type || 'application/octet-stream' });
            if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
                await navigator.share({ files: [fileObj], title: item.name });
                return;
            }
            return handleDownloadFile(fileId);
        } catch (err) {
            if (err && err.name === 'AbortError') return;
            toast(err.message || tr('無法呼叫系統分享，改為直接下載', 'Share unavailable, downloading directly', '共有不可のため直接ダウンロードします'), 'info');
            return handleDownloadFile(fileId);
        }
    }

    async function handleDeleteItem(itemId) {
        try {
            await bridgeApi(`/api/drop/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
            ticketCache.delete(itemId);
            activeVideos.delete(itemId);
            if (lightboxFileId === itemId) lightboxFileId = '';
            toast(tr('已刪除該項目', 'Item deleted', '削除しました'), 'success');
            await fetchDropState(false);
        } catch (err) {
            toast(err.message || tr('刪除失敗', 'Delete failed', '削除失敗'), 'error');
        }
    }

    async function handleCleanupExpired() {
        menuOpen = false;
        try {
            const res = await bridgeApi('/api/drop/cleanup', { method: 'POST', body: {} });
            toast(
                tr(
                    `清理完成：過期檔案 ${res.removedFiles || 0}、超額文字 ${res.removedTexts || 0}、暫存 ${res.removedParts || 0}`,
                    `Cleaned: ${res.removedFiles || 0} files, ${res.removedTexts || 0} texts, ${res.removedParts || 0} temp parts`,
                    `整理完了：期限切れファイル ${res.removedFiles || 0}・超過テキスト ${res.removedTexts || 0}`
                ),
                'success'
            );
            await fetchDropState(false);
        } catch (err) {
            toast(err.message || tr('清理失敗', 'Cleanup failed', '整理失敗'), 'error');
        }
    }

    async function handleClearAll() {
        menuOpen = false;
        const ok = global.confirm(tr(
            '確定要清空所有互傳文字與 LZHCard-Drop 資料夾內的檔案嗎？此操作無法復原。',
            'Clear all shared texts and files in LZHCard-Drop? This cannot be undone.',
            'すべての共有テキストと LZHCard-Drop 内のファイルを削除しますか？元に戻せません。'
        ));
        if (!ok) {
            renderMenuPopover();
            return;
        }
        try {
            await bridgeApi('/api/drop/clear', { method: 'POST', body: { scope: 'all' } });
            ticketCache.clear();
            activeVideos.clear();
            lightboxFileId = '';
            toast(tr('已清空全部互傳紀錄與檔案', 'Cleared all items', 'すべてクリアしました'), 'success');
            await fetchDropState(false);
        } catch (err) {
            toast(err.message || tr('清空失敗', 'Clear failed', 'クリア失敗'), 'error');
        }
    }

    /* ======================================================================
       DOM 繪製（全螢幕外殼與局部更新：永不中斷文字輸入框焦點）
       ====================================================================== */

    function renderShellOnce() {
        let shell = document.getElementById('lzhAdminQuickDropShell');
        if (!shell) {
            shell = document.createElement('div');
            shell.id = 'lzhAdminQuickDropShell';
            document.body.appendChild(shell);
        }
        shell.className = 'fixed inset-0 z-[10060] flex flex-col bg-[#F2F2F7] dark:bg-[#000000] text-slate-900 dark:text-white select-none';
        shell.innerHTML = `
            <!-- 頂部 Apple 簡潔毛玻璃導覽列 -->
            <header class="shrink-0 bg-white/88 dark:bg-[#1C1C1E]/88 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] px-4 flex items-center justify-between gap-2 relative z-20"
                style="padding-top: calc(env(safe-area-inset-top, var(--lzh-safe-top, 0px)) + 10px); padding-bottom: 10px;">
                <div class="flex items-center gap-2 min-w-0">
                    <button type="button" id="lzhQdBackBtn"
                        class="px-2.5 py-1.5 -ml-1 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#007AFF] text-sm font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0">
                        ${SVG.back}<span>${escapeHtml(tr('返回', 'Back', '戻る'))}</span>
                    </button>
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <h1 class="text-[16px] font-bold tracking-tight truncate">${escapeHtml(tr('跨網無損互傳', 'Quick Drop', '無劣化ドロップ'))}</h1>
                            <span id="lzhQdStatusDot" class="w-2 h-2 rounded-full bg-slate-400 shrink-0"></span>
                        </div>
                        <div id="lzhQdSubStats" class="text-[11px] text-slate-500 dark:text-slate-400 truncate">Downloads\\LZHCard-Drop</div>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" id="lzhQdPullClipBtn" title="${escapeHtml(tr('讀取電腦系統剪貼簿', 'Pull PC Clipboard', 'PCクリップボード読取'))}"
                        class="px-2.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.09] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[12px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
                        ${SVG.clip}<span class="hidden sm:inline">${escapeHtml(tr('讀電腦剪貼簿', 'Pull PC Clip', 'PC読取'))}</span>
                    </button>
                    <button type="button" id="lzhQdRefreshBtn" title="${escapeHtml(tr('立即刷新', 'Refresh', '更新'))}"
                        class="w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.09] text-slate-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer">
                        ${SVG.refresh}
                    </button>
                    <div class="relative">
                        <button type="button" id="lzhQdMoreBtn" title="${escapeHtml(tr('更多操作', 'More', 'その他'))}"
                            class="w-8 h-8 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.09] text-slate-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer">
                            ${SVG.more}
                        </button>
                        <div id="lzhQdMoreMenu" class="hidden absolute right-0 top-10 w-52 rounded-2xl bg-white/95 dark:bg-[#2C2C2E]/95 backdrop-blur-xl border border-black/[0.08] dark:border-white/[0.12] shadow-xl py-1.5 z-30"></div>
                    </div>
                </div>
            </header>

            <!-- 精簡 Segmented Control 篩選列 -->
            <div class="shrink-0 px-4 pt-3 pb-2 bg-[#F2F2F7] dark:bg-[#000000]">
                <div class="max-w-2xl mx-auto flex items-center justify-between gap-3">
                    <div id="lzhQdFilterBar" class="inline-grid grid-cols-3 p-0.5 rounded-xl bg-black/[0.06] dark:bg-white/[0.10] text-xs font-semibold"></div>
                    <span class="text-[11px] text-slate-400 dark:text-slate-500 truncate">${escapeHtml(tr('單檔 2GB · 保留 7 天', '2GB max · 7d TTL', '最大2GB・7日保存'))}</span>
                </div>
            </div>

            <!-- 上傳進度區（有上傳才顯示） -->
            <div id="lzhQdUploads" class="shrink-0 px-4"></div>

            <!-- 中央可捲動互傳流 -->
            <main id="lzhQdFeed" class="flex-1 min-h-0 overflow-y-auto px-4 pb-6 pt-1 select-text"></main>

            <!-- 底部固定無損輸入與上傳列 -->
            <footer class="shrink-0 bg-white/90 dark:bg-[#1C1C1E]/90 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.08] px-3 pt-2"
                style="padding-bottom: calc(env(safe-area-inset-bottom, var(--lzh-safe-bottom, 0px)) + 10px);">
                <div class="max-w-2xl mx-auto space-y-2">
                    <div class="flex items-center justify-between px-1">
                        <label class="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400 cursor-pointer">
                            <input type="checkbox" id="lzhQdSyncClipChk" ${syncClipOnSend ? 'checked' : ''} class="rounded border-slate-300 text-[#007AFF] focus:ring-0">
                            <span>${escapeHtml(tr('傳送文字時同時寫入 Windows 電腦剪貼簿', 'Also sync sent text to PC clipboard', '送信テキストをPCクリップボードにも同期'))}</span>
                        </label>
                        <span class="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">${escapeHtml(tr('支援拖放或 Ctrl+V 貼上無損截圖', 'Drag files or Ctrl+V screenshot', 'ドラッグ＆Ctrl+Vスクショ対応'))}</span>
                    </div>
                    <div class="flex items-end gap-2">
                        <input type="file" id="lzhQdFileInput" multiple class="hidden">
                        <button type="button" id="lzhQdAttachBtn" title="${escapeHtml(tr('選擇原圖或任意檔案（無壓縮、上限 2GB）', 'Choose original photos or any file (lossless, up to 2GB)', '元画像・任意ファイルを選択（無劣化・最大2GB）'))}"
                            class="w-10 h-10 rounded-full bg-black/[0.06] dark:bg-white/[0.10] hover:bg-black/[0.10] dark:hover:bg-white/[0.16] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0 cursor-pointer transition">
                            ${SVG.attach}
                        </button>
                        <div class="flex-1 min-w-0 rounded-2xl bg-black/[0.05] dark:bg-white/[0.09] border border-transparent focus-within:border-[#007AFF]/50 px-3.5 py-2">
                            <textarea id="lzhQdTextInput" rows="1" placeholder="${escapeHtml(tr('輸入或貼上無損文字（Cmd/Ctrl+Enter 送出）...', 'Type or paste lossless text...', '無劣化テキストを入力または貼付...'))}"
                                class="w-full bg-transparent text-[14px] leading-snug text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none resize-none max-h-32 overflow-y-auto"></textarea>
                        </div>
                        <button type="button" id="lzhQdSendBtn" title="${escapeHtml(tr('送出文字', 'Send text', '送信'))}"
                            class="w-10 h-10 rounded-full bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-40 text-white inline-flex items-center justify-center shrink-0 cursor-pointer transition shadow-xs">
                            ${SVG.send}
                        </button>
                    </div>
                </div>
            </footer>

            <!-- 拖放遮罩 -->
            <div id="lzhQdDragOverlay" class="hidden fixed inset-0 z-[10075] bg-[#007AFF]/14 backdrop-blur-sm border-2 border-dashed border-[#007AFF] m-3 rounded-3xl flex flex-col items-center justify-center gap-2 pointer-events-none">
                <div class="w-14 h-14 rounded-2xl bg-[#007AFF] text-white flex items-center justify-center shadow-lg">${SVG.dropHero}</div>
                <div class="text-base font-bold text-[#007AFF]">${escapeHtml(tr('放開即可開始無損分塊直傳至電腦', 'Drop files to transfer losslessly', 'ドロップして無劣化転送を開始'))}</div>
                <div class="text-xs text-slate-600 dark:text-slate-300">${escapeHtml(tr('不限副檔名 · 單檔上限 2 GB · 原字節直傳', 'Any file type · Up to 2 GB · Bit-exact', '全形式対応・最大2GB・ビット完全一致'))}</div>
            </div>

            <!-- 圖片無損燈箱 -->
            <div id="lzhQdLightbox" class="hidden fixed inset-0 z-[10085] bg-black/92 backdrop-blur-md flex flex-col"></div>

            <!-- 備用輕量 Toast -->
            <div id="lzhQdToast" class="fixed left-1/2 -translate-x-1/2 bottom-24 z-[10095] pointer-events-none opacity-0 transition-opacity duration-200"></div>
        `;

        bindStaticShellEvents(shell);
        renderFilterBar();
        renderMenuPopover();
        updateDynamicSections();
    }

    function bindStaticShellEvents(shell) {
        const backBtn = document.getElementById('lzhQdBackBtn');
        if (backBtn) backBtn.onclick = () => close();

        const refreshBtn = document.getElementById('lzhQdRefreshBtn');
        if (refreshBtn) refreshBtn.onclick = () => fetchDropState(false);

        const pullClipBtn = document.getElementById('lzhQdPullClipBtn');
        if (pullClipBtn) pullClipBtn.onclick = () => handlePullPcClipboard();

        const moreBtn = document.getElementById('lzhQdMoreBtn');
        if (moreBtn) {
            moreBtn.onclick = (e) => {
                e.stopPropagation();
                menuOpen = !menuOpen;
                renderMenuPopover();
            };
        }

        shell.addEventListener('click', (e) => {
            if (menuOpen && !e.target.closest('#lzhQdMoreMenu') && !e.target.closest('#lzhQdMoreBtn')) {
                menuOpen = false;
                renderMenuPopover();
            }
        });

        const attachBtn = document.getElementById('lzhQdAttachBtn');
        const fileInput = document.getElementById('lzhQdFileInput');
        if (attachBtn && fileInput) {
            attachBtn.onclick = () => fileInput.click();
            fileInput.onchange = () => {
                if (fileInput.files && fileInput.files.length > 0) {
                    enqueueFilesForUpload(fileInput.files);
                    fileInput.value = '';
                }
            };
        }

        const textInput = document.getElementById('lzhQdTextInput');
        if (textInput) {
            textInput.addEventListener('input', () => {
                textInput.style.height = 'auto';
                textInput.style.height = `${Math.min(128, textInput.scrollHeight)}px`;
            });
            textInput.addEventListener('keydown', (e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSendText();
                }
            });
            textInput.addEventListener('paste', (e) => {
                const files = e.clipboardData && e.clipboardData.files;
                if (files && files.length > 0) {
                    e.preventDefault();
                    enqueueFilesForUpload(files);
                }
            });
        }

        const sendBtn = document.getElementById('lzhQdSendBtn');
        if (sendBtn) sendBtn.onclick = () => void handleSendText();

        const syncChk = document.getElementById('lzhQdSyncClipChk');
        if (syncChk) {
            syncChk.onchange = () => {
                syncClipOnSend = Boolean(syncChk.checked);
                try { localStorage.setItem(SYNC_CLIP_LS_KEY, syncClipOnSend ? '1' : '0'); } catch (_) {}
            };
        }

        // 整頁拖放檔案無損直傳（Windows 電腦端 / 瀏覽器超好用）
        const dragOverlay = document.getElementById('lzhQdDragOverlay');
        shell.addEventListener('dragenter', (e) => {
            if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
            e.preventDefault();
            dragDepth += 1;
            if (dragOverlay) dragOverlay.classList.remove('hidden');
        });
        shell.addEventListener('dragover', (e) => {
            if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
            e.preventDefault();
        });
        shell.addEventListener('dragleave', (e) => {
            if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0 && dragOverlay) dragOverlay.classList.add('hidden');
        });
        shell.addEventListener('drop', (e) => {
            e.preventDefault();
            dragDepth = 0;
            if (dragOverlay) dragOverlay.classList.add('hidden');
            if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                enqueueFilesForUpload(e.dataTransfer.files);
            }
        });
    }

    function renderFilterBar() {
        const bar = document.getElementById('lzhQdFilterBar');
        if (!bar) return;
        const tabs = [
            { id: 'all', label: tr('全部', 'All', 'すべて') },
            { id: 'text', label: tr('文字', 'Text', 'テキスト') },
            { id: 'file', label: tr('檔案照片', 'Files', 'ファイル') }
        ];
        bar.innerHTML = tabs.map((t) => {
            const active = filterMode === t.id;
            return `
                <button type="button" data-qd-filter="${t.id}"
                    class="px-3 py-1 rounded-[10px] transition cursor-pointer ${
                        active
                            ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }">
                    ${escapeHtml(t.label)}
                </button>
            `;
        }).join('');
        bar.querySelectorAll('[data-qd-filter]').forEach((b) => {
            b.onclick = () => {
                filterMode = b.getAttribute('data-qd-filter') || 'all';
                renderFilterBar();
                renderFeed();
                hydrateVisibleImageThumbnails();
            };
        });
    }

    function renderMenuPopover() {
        const menu = document.getElementById('lzhQdMoreMenu');
        if (!menu) return;
        if (!menuOpen) {
            menu.classList.add('hidden');
            return;
        }
        menu.classList.remove('hidden');
        menu.innerHTML = `
            <button type="button" id="lzhQdMenuPullClip" class="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center gap-2.5 cursor-pointer">
                ${SVG.clip}<span>${escapeHtml(tr('讀取電腦剪貼簿', 'Pull PC Clipboard', 'PCクリップボード取得'))}</span>
            </button>
            <button type="button" id="lzhQdMenuOpenFolder" class="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center gap-2.5 cursor-pointer">
                ${SVG.folder}<span>${escapeHtml(tr('在電腦開啟資料夾', 'Open PC Folder', 'PCフォルダを開く'))}</span>
            </button>
            <button type="button" id="lzhQdMenuCleanup" class="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center gap-2.5 cursor-pointer">
                ${SVG.broom}<span>${escapeHtml(tr('立即清理過期暫存', 'Clean Expired Items', '期限切れを整理'))}</span>
            </button>
            <div class="my-1 border-t border-black/[0.06] dark:border-white/[0.08]"></div>
            <button type="button" id="lzhQdMenuClearAll" class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 cursor-pointer">
                ${SVG.trash}<span>${escapeHtml(tr('清空全部互傳紀錄', 'Clear All History', '履歴とファイルを全削除'))}</span>
            </button>
        `;
        const b1 = document.getElementById('lzhQdMenuPullClip');
        const b2 = document.getElementById('lzhQdMenuOpenFolder');
        const b3 = document.getElementById('lzhQdMenuCleanup');
        const b4 = document.getElementById('lzhQdMenuClearAll');
        if (b1) b1.onclick = () => { menuOpen = false; renderMenuPopover(); void handlePullPcClipboard(); };
        if (b2) b2.onclick = () => { menuOpen = false; renderMenuPopover(); void handleOpenPcFolder(''); };
        if (b3) b3.onclick = () => void handleCleanupExpired();
        if (b4) b4.onclick = () => void handleClearAll();
    }

    function updateHeaderStatusOnly(stats) {
        const dot = document.getElementById('lzhQdStatusDot');
        const sub = document.getElementById('lzhQdSubStats');
        const online = Boolean(stateData && !errorMsg);
        if (dot) {
            dot.className = `w-2 h-2 rounded-full shrink-0 ${online ? 'bg-emerald-500' : 'bg-rose-500'}`;
        }
        if (sub) {
            const st = stats || stateData?.stats;
            if (online && st) {
                sub.textContent = tr(
                    `${st.fileCount} 檔案 (${formatBytes(st.totalBytes)}) · ${st.textCount}/200 文字 · LZHCard-Drop`,
                    `${st.fileCount} files (${formatBytes(st.totalBytes)}) · ${st.textCount}/200 texts · LZHCard-Drop`,
                    `${st.fileCount}件 (${formatBytes(st.totalBytes)}) · ${st.textCount}/200テキスト · LZHCard-Drop`
                );
            } else if (errorMsg) {
                sub.textContent = tr('未連線至電腦端橋接', 'Bridge offline', 'ブリッジ未接続');
            }
        }
    }

    function renderUploadsStrip() {
        const box = document.getElementById('lzhQdUploads');
        if (!box) return;
        if (activeUploads.length === 0) {
            box.innerHTML = '';
            return;
        }
        box.innerHTML = `
            <div class="max-w-2xl mx-auto mb-2.5 space-y-2">
                ${activeUploads.map((job) => {
                    const speedText = job.speedBps > 0 ? `${formatBytes(job.speedBps)}/s` : '';
                    const statusLabel = job.status === 'finalizing'
                        ? tr('SHA-256 無損校驗中...', 'Verifying SHA-256...', 'SHA-256検証中...')
                        : (job.status === 'done'
                            ? tr('已完成', 'Done', '完了')
                            : (job.status === 'error'
                                ? (job.error || tr('失敗', 'Failed', '失敗'))
                                : `${job.pct}% · ${formatBytes(job.sentBytes)} / ${formatBytes(job.size)}${speedText ? ` · ${speedText}` : ''}`));
                    return `
                        <div class="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] px-3.5 py-2.5 shadow-2xs">
                            <div class="flex items-center justify-between gap-2 text-xs">
                                <span class="font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(job.name)}</span>
                                <div class="flex items-center gap-2 shrink-0">
                                    <span class="text-[11px] ${job.status === 'error' ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400'}">${escapeHtml(statusLabel)}</span>
                                    ${job.status !== 'done' ? `
                                        <button type="button" data-qd-cancel-up="${escapeHtml(job.localId)}"
                                            class="text-slate-400 hover:text-rose-500 cursor-pointer">${SVG.x}</button>
                                    ` : ''}
                                </div>
                            </div>
                            <div class="mt-2 h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.10] overflow-hidden">
                                <div class="h-full rounded-full transition-all duration-150 ${job.status === 'error' ? 'bg-rose-500' : (job.status === 'done' ? 'bg-emerald-500' : 'bg-[#007AFF]')}"
                                    style="width: ${job.pct}%;"></div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        box.querySelectorAll('[data-qd-cancel-up]').forEach((b) => {
            b.onclick = () => cancelUploadJob(b.getAttribute('data-qd-cancel-up'));
        });
    }

    function renderTextCard(item) {
        const raw = String(item.text || '');
        const lines = raw.split('\n');
        const isLong = raw.length > 420 || lines.length > 8;
        const expanded = expandedTexts.has(item.id);
        const display = isLong && !expanded ? `${raw.slice(0, 400)}...` : raw;

        return `
            <article class="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-3.5 shadow-2xs space-y-2.5">
                <div class="flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="px-2 py-0.5 rounded-full bg-[#007AFF]/10 text-[#007AFF] font-semibold shrink-0">${escapeHtml(item.sender || 'Device')}</span>
                        <span class="truncate">${escapeHtml(formatRelativeTime(item.createdAt))} · ${item.length || raw.length} ${escapeHtml(tr('字', 'chars', '文字'))}</span>
                    </div>
                    <button type="button" data-qd-del="${escapeHtml(item.id)}" title="${escapeHtml(tr('刪除', 'Delete', '削除'))}"
                        class="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0">${SVG.trash}</button>
                </div>
                <pre class="text-[13.5px] leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words font-sans bg-black/[0.025] dark:bg-white/[0.04] rounded-xl px-3 py-2.5 select-text">${escapeHtml(display)}</pre>
                <div class="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <button type="button" data-qd-copy-text="${escapeHtml(item.id)}"
                            class="px-3 py-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                            ${SVG.copy}<span>${escapeHtml(tr('複製文字', 'Copy', 'コピー'))}</span>
                        </button>
                        <button type="button" data-qd-push-clip="${escapeHtml(item.id)}"
                            class="px-3 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.09] hover:bg-black/[0.09] dark:hover:bg-white/[0.15] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                            ${SVG.clip}<span>${escapeHtml(tr('寫入電腦剪貼簿', 'To PC Clip', 'PCへコピー'))}</span>
                        </button>
                    </div>
                    ${isLong ? `
                        <button type="button" data-qd-toggle-text="${escapeHtml(item.id)}"
                            class="text-xs font-semibold text-[#007AFF] hover:underline cursor-pointer">
                            ${escapeHtml(expanded ? tr('收合', 'Collapse', '折りたたむ') : tr('展開全文', 'Show full text', '全文を表示'))}
                        </button>
                    ` : ''}
                </div>
            </article>
        `;
    }

    function renderFileCard(item) {
        const ext = getFileExtBadge(item.name || item.storedName);
        const isImg = item.mediaType === 'image';
        const isVid = item.mediaType === 'video';
        const videoExpanded = activeVideos.has(item.id);
        const cachedTk = ticketCache.get(item.id);
        const canOfferShare = isMobilePlatform() && item.size <= SHARE_MAX_BYTES && typeof navigator.share === 'function';
        const shaShort = item.sha256 ? item.sha256.slice(0, 8) : '';

        let previewBlock = '';
        if (isImg) {
            previewBlock = `
                <div class="relative rounded-xl overflow-hidden bg-black/[0.04] dark:bg-white/[0.05] max-h-72 flex items-center justify-center cursor-pointer" data-qd-open-lightbox="${escapeHtml(item.id)}">
                    <img data-qd-thumb="${escapeHtml(item.id)}" ${cachedTk ? `src="${escapeHtml(cachedTk.previewUrl)}" data-loaded="1"` : ''}
                        alt="${escapeHtml(item.name)}" loading="lazy"
                        class="w-full max-h-72 object-contain">
                </div>
            `;
        } else if (isVid) {
            if (videoExpanded && cachedTk) {
                previewBlock = `
                    <div class="rounded-xl overflow-hidden bg-black">
                        <video controls playsinline preload="metadata" src="${escapeHtml(cachedTk.previewUrl)}" class="w-full max-h-72"></video>
                    </div>
                `;
            } else {
                previewBlock = `
                    <button type="button" data-qd-play-video="${escapeHtml(item.id)}"
                        class="w-full h-36 rounded-xl bg-slate-900 text-white flex flex-col items-center justify-center gap-2 hover:bg-slate-800 transition cursor-pointer">
                        <div class="w-12 h-12 rounded-full bg-white/15 backdrop-blur flex items-center justify-center">${SVG.play}</div>
                        <span class="text-xs font-semibold text-white/80">${escapeHtml(tr('點擊原畫質串流預覽', 'Tap to stream preview', 'タップして高画質プレビュー'))}</span>
                    </button>
                `;
            }
        }

        return `
            <article class="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-3.5 shadow-2xs space-y-3">
                <div class="flex items-start justify-between gap-2.5">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <div class="w-10 h-10 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 flex flex-col items-center justify-center shrink-0">
                            <span class="text-[10px] font-bold tracking-tight">${escapeHtml(ext)}</span>
                        </div>
                        <div class="min-w-0">
                            <div class="text-[14px] font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(item.name || item.storedName)}</div>
                            <div class="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                <span class="font-medium text-slate-700 dark:text-slate-300">${escapeHtml(formatBytes(item.size))}</span>
                                <span>·</span>
                                <span>${escapeHtml(item.sender || 'Device')}</span>
                                <span>·</span>
                                <span>${escapeHtml(formatRelativeTime(item.createdAt))}</span>
                                <span>·</span>
                                <span>${escapeHtml(formatRemaining(item.remainingMs))}</span>
                            </div>
                        </div>
                    </div>
                    <button type="button" data-qd-del="${escapeHtml(item.id)}" title="${escapeHtml(tr('刪除檔案', 'Delete file', 'ファイルを削除'))}"
                        class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0">${SVG.trash}</button>
                </div>

                ${previewBlock}

                <div class="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <button type="button" data-qd-dl="${escapeHtml(item.id)}"
                            class="px-3.5 py-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                            ${SVG.download}<span>${escapeHtml(tr('原檔無損下載', 'Download Original', '無劣化ダウンロード'))}</span>
                        </button>
                        ${canOfferShare ? `
                            <button type="button" data-qd-share="${escapeHtml(item.id)}"
                                class="px-3 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.09] hover:bg-black/[0.09] dark:hover:bg-white/[0.15] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                                ${SVG.share}<span>${escapeHtml(tr('存相簿／分享', 'Save / Share', '保存／共有'))}</span>
                            </button>
                        ` : ''}
                        <button type="button" data-qd-open-pc="${escapeHtml(item.id)}"
                            class="px-3 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.09] hover:bg-black/[0.09] dark:hover:bg-white/[0.15] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                            ${SVG.folder}<span>${escapeHtml(tr('電腦位置', 'Show on PC', 'PCで表示'))}</span>
                        </button>
                    </div>
                    <span class="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-600 dark:text-emerald-400">
                        ${SVG.shieldCheck}
                        <span>${escapeHtml(shaShort ? `${tr('無損', 'Lossless', '無劣化')} #${shaShort}` : tr('原始無損', 'Lossless', '無劣化'))}</span>
                    </span>
                </div>
            </article>
        `;
    }

    function renderFeed() {
        const feed = document.getElementById('lzhQdFeed');
        if (!feed) return;

        if (errorMsg && !stateData) {
            feed.innerHTML = `
                <div class="max-w-md mx-auto mt-14 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-6 text-center space-y-4 shadow-2xs">
                    <div class="w-12 h-12 mx-auto rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center">${SVG.dropHero}</div>
                    <div class="space-y-1.5">
                        <div class="text-[15px] font-bold">${escapeHtml(tr('尚未連上電腦端遠端橋接', 'PC Bridge Unavailable', 'PCブリッジに接続できません'))}</div>
                        <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">${escapeHtml(errorMsg)}</p>
                    </div>
                    <div class="flex items-center justify-center gap-2">
                        <button type="button" id="lzhQdGoBridgeSettings" class="px-4 py-2 rounded-full bg-[#007AFF] text-white text-xs font-semibold cursor-pointer">
                            ${escapeHtml(tr('前往橋接設定', 'Bridge Settings', 'ブリッジ設定へ'))}
                        </button>
                        <button type="button" id="lzhQdRetryConn" class="px-4 py-2 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-xs font-semibold cursor-pointer">
                            ${escapeHtml(tr('重新連線', 'Retry', '再試行'))}
                        </button>
                    </div>
                </div>
            `;
            const goBtn = document.getElementById('lzhQdGoBridgeSettings');
            if (goBtn) {
                goBtn.onclick = () => {
                    close();
                    if (global.AdminConsole && typeof global.AdminConsole.switchTab === 'function') {
                        global.AdminConsole.switchTab('settings');
                    }
                };
            }
            const retryBtn = document.getElementById('lzhQdRetryConn');
            if (retryBtn) retryBtn.onclick = () => fetchDropState(false);
            return;
        }

        if (loading && !stateData) {
            feed.innerHTML = `
                <div class="max-w-2xl mx-auto py-16 text-center text-xs text-slate-400 dark:text-slate-500">
                    ${escapeHtml(tr('正在連線電腦端 LZHCard-Drop...', 'Connecting to PC LZHCard-Drop...', 'PCのLZHCard-Dropに接続中...'))}
                </div>
            `;
            return;
        }

        const allItems = Array.isArray(stateData?.items) ? stateData.items : [];
        const items = allItems.filter((it) => {
            if (filterMode === 'text') return it.kind === 'text';
            if (filterMode === 'file') return it.kind === 'file';
            return true;
        });

        if (items.length === 0) {
            feed.innerHTML = `
                <div class="max-w-md mx-auto mt-12 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-7 text-center space-y-3 shadow-2xs">
                    <div class="w-14 h-14 mx-auto rounded-2xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center">${SVG.dropHero}</div>
                    <div class="text-[15px] font-bold">${escapeHtml(tr('尚無互傳項目', 'No items yet', 'まだ項目がありません'))}</div>
                    <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        ${escapeHtml(tr(
                            '直接在下方貼上文字或點選迴紋針選擇原圖／任意檔案；電腦端也可以直接把檔案拖入 Downloads\\LZHCard-Drop，手機 2 秒內即會顯示。',
                            'Paste lossless text or attach original photos/files below. Files dropped into Downloads\\LZHCard-Drop on your PC appear here automatically.',
                            '下からテキストや元画像・任意ファイルを送信できます。PCの Downloads\\LZHCard-Drop に入れたファイルも自動で同期表示されます。'
                        ))}
                    </p>
                </div>
            `;
            return;
        }

        const prevScrollTop = feed.scrollTop;
        feed.innerHTML = `
            <div class="max-w-2xl mx-auto space-y-3">
                ${items.map((item) => (item.kind === 'text' ? renderTextCard(item) : renderFileCard(item))).join('')}
            </div>
        `;
        feed.scrollTop = prevScrollTop;

        bindFeedEvents(feed);
    }

    function bindFeedEvents(feed) {
        const itemsById = new Map((stateData?.items || []).map((x) => [x.id, x]));

        feed.querySelectorAll('[data-qd-copy-text]').forEach((b) => {
            b.onclick = () => {
                const it = itemsById.get(b.getAttribute('data-qd-copy-text'));
                if (it) void copyToLocalClipboard(it.text || '');
            };
        });
        feed.querySelectorAll('[data-qd-push-clip]').forEach((b) => {
            b.onclick = () => {
                const it = itemsById.get(b.getAttribute('data-qd-push-clip'));
                if (it) void handlePushPcClipboard(it.text || '');
            };
        });
        feed.querySelectorAll('[data-qd-toggle-text]').forEach((b) => {
            b.onclick = () => {
                const id = b.getAttribute('data-qd-toggle-text');
                if (expandedTexts.has(id)) expandedTexts.delete(id);
                else expandedTexts.add(id);
                renderFeed();
                hydrateVisibleImageThumbnails();
            };
        });
        feed.querySelectorAll('[data-qd-dl]').forEach((b) => {
            b.onclick = () => void handleDownloadFile(b.getAttribute('data-qd-dl'));
        });
        feed.querySelectorAll('[data-qd-share]').forEach((b) => {
            b.onclick = () => void handleNativeShareFile(b.getAttribute('data-qd-share'));
        });
        feed.querySelectorAll('[data-qd-open-pc]').forEach((b) => {
            b.onclick = () => void handleOpenPcFolder(b.getAttribute('data-qd-open-pc'));
        });
        feed.querySelectorAll('[data-qd-del]').forEach((b) => {
            b.onclick = () => void handleDeleteItem(b.getAttribute('data-qd-del'));
        });
        feed.querySelectorAll('[data-qd-open-lightbox]').forEach((el) => {
            el.onclick = () => void openLightbox(el.getAttribute('data-qd-open-lightbox'));
        });
        feed.querySelectorAll('[data-qd-play-video]').forEach((b) => {
            b.onclick = async () => {
                const id = b.getAttribute('data-qd-play-video');
                try {
                    await ensureTicket(id);
                    activeVideos.add(id);
                    renderFeed();
                    hydrateVisibleImageThumbnails();
                } catch (err) {
                    toast(err.message || tr('無法載入影片串流', 'Failed to load video stream', '動画の読み込みに失敗しました'), 'error');
                }
            };
        });
    }

    async function openLightbox(fileId) {
        const box = document.getElementById('lzhQdLightbox');
        const item = (stateData?.items || []).find((x) => x.id === fileId);
        if (!box || !item) return;
        try {
            const tk = await ensureTicket(fileId);
            lightboxFileId = fileId;
            box.classList.remove('hidden');
            box.innerHTML = `
                <div class="shrink-0 px-4 py-3 flex items-center justify-between gap-3 text-white border-b border-white/10"
                    style="padding-top: calc(env(safe-area-inset-top, var(--lzh-safe-top, 0px)) + 10px);">
                    <div class="min-w-0">
                        <div class="text-sm font-semibold truncate">${escapeHtml(item.name || item.storedName)}</div>
                        <div class="text-[11px] text-white/60">${escapeHtml(formatBytes(item.size))} · ${escapeHtml(tr('原始無損圖檔', 'Original lossless image', '無劣化オリジナル画像'))}</div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" id="lzhQdLbDl" class="px-3.5 py-1.5 rounded-full bg-[#007AFF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                            ${SVG.download}<span>${escapeHtml(tr('原檔下載', 'Download', 'ダウンロード'))}</span>
                        </button>
                        <button type="button" id="lzhQdLbClose" class="w-9 h-9 rounded-full bg-white/12 hover:bg-white/20 text-white inline-flex items-center justify-center cursor-pointer">${SVG.x}</button>
                    </div>
                </div>
                <div class="flex-1 min-h-0 flex items-center justify-center p-4 overflow-auto">
                    <img src="${escapeHtml(tk.previewUrl)}" alt="${escapeHtml(item.name)}" class="max-w-full max-h-full object-contain rounded-lg">
                </div>
            `;
            const c = document.getElementById('lzhQdLbClose');
            if (c) c.onclick = () => closeLightbox();
            const d = document.getElementById('lzhQdLbDl');
            if (d) d.onclick = () => void handleDownloadFile(fileId);
        } catch (err) {
            toast(err.message || tr('無法開啟原圖預覽', 'Unable to preview image', 'プレビューを開けませんでした'), 'error');
        }
    }

    function closeLightbox() {
        lightboxFileId = '';
        const box = document.getElementById('lzhQdLightbox');
        if (box) {
            box.classList.add('hidden');
            box.innerHTML = '';
        }
    }

    function updateDynamicSections() {
        updateHeaderStatusOnly(stateData?.stats);
        renderUploadsStrip();
        renderFeed();
    }

    function open() {
        if (isOpen) {
            void fetchDropState(false);
            return;
        }
        isOpen = true;
        menuOpen = false;
        renderShellOnce();
        startPolling();
        void fetchDropState(false);
    }

    function close() {
        isOpen = false;
        menuOpen = false;
        stopPolling();
        closeLightbox();
        const shell = document.getElementById('lzhAdminQuickDropShell');
        if (shell) shell.remove();
    }

    global.LZHAdminQuickDrop = {
        open,
        close,
        isOpen: () => isOpen
    };
})(window);

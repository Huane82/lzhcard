/**
 * LZHCard v16.3.0 — 管理員內嵌測試預覽中心與電腦測試軟體即時遙控 (js/admin-test-hub.js)
 *
 * 三大分頁（獨立全螢幕蘋果簡潔介面、零 Emoji、三語 zh-TW / en / ja）：
 * 1. 測試沙盒（Web Sandbox）：於管理員面板內直接互動預覽測試服 Staging，支援手機／平板／桌面視口與強制重載
 * 2. 電腦即時遙控（Live Remote）：透過現有 Tailscale HTTPS 橋接一鍵啟動／關閉電腦端獨立 Electron 測試軟體，即時串流畫面並在手機管理員面板內直接觸控點擊、滑動捲頁、輸入文字與監控 Console 錯誤（免切換任何外部軟體）
 * 3. AI 實測截圖紀錄（Evidence）：即時檢視 AI 自動化瀏覽器驗證截圖時間軸與全螢幕放大檢查
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'lzhAdminTestHubFullscreenModal';
    const REMOTE_LS_URL = 'lzh_remote_bridge_url';
    const REMOTE_LS_TOKEN = 'lzh_remote_bridge_token';
    const STAGING_ORIGIN = 'https://flashcards-5f514--staging-wbsphgxf.web.app';
    const STAGING_PREVIEW_URL = `${STAGING_ORIGIN}/?env=staging`;
    const SANDBOX_FRAME_BASE = `${STAGING_ORIGIN}/?env=staging&sandbox=1&testSession=1`;
    const TRUSTED_SANDBOX_ORIGINS = new Set([
        STAGING_ORIGIN,
        'https://flashcards-5f514.web.app',
        'https://flashcards-5f514.firebaseapp.com'
    ]);

    const SVG = {
        back: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
        refresh: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        phone: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
        tablet: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
        desktop: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
        play: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
        stop: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>',
        send: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>',
        close: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        external: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
        shield: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
        user: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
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

    function tr(zh, en, ja) {
        const l = getLang();
        if (l === 'ja') return ja || en || zh;
        if (l === 'en') return en || zh;
        return zh;
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function toast(msg, type = 'info') {
        if (typeof global.showToast === 'function') global.showToast(msg, type);
    }

    function getBridgeConfig() {
        try {
            return {
                url: String(localStorage.getItem(REMOTE_LS_URL) || '').trim().replace(/\/+$/, ''),
                token: String(localStorage.getItem(REMOTE_LS_TOKEN) || '').trim()
            };
        } catch (_) {
            return { url: '', token: '' };
        }
    }

    async function bridgeFetch(path, options = {}) {
        const cfg = getBridgeConfig();
        if (!cfg.url || !cfg.token) {
            throw new Error(tr('尚未配對本機 Windows 遠端橋接，請先至管理員「設定」完成連線。', 'PC bridge not paired. Configure it in Admin Settings first.', 'PCブリッジ未設定です。管理者設定から接続してください。'));
        }
        const res = await fetch(`${cfg.url}${path}`, {
            method: options.method || 'GET',
            headers: {
                'X-LZH-Bridge-Token': cfg.token,
                ...(options.body ? { 'Content-Type': 'application/json' } : {})
            },
            body: options.body ? JSON.stringify(options.body) : undefined
        });
        if (options.rawResponse) {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
    }

    // ===== 狀態 =====
    let isOpenFlag = false;
    let activeTab = 'sandbox'; // 'sandbox' | 'remote' | 'evidence'
    let sandboxViewport = 'mobile'; // 'mobile' | 'tablet' | 'desktop'
    let sandboxGuestMode = false;
    let sandboxCacheBust = Date.now();
    let sandboxAuthBusy = false;
    let sandboxAuthHint = '';

    // 電腦測試軟體遠端狀態
    let studioStatus = null;
    let studioBusy = false;
    let studioError = '';
    let streamingActive = false;
    let streamTimer = null;
    let streamFetching = false;
    let currentFrameBlobUrl = '';
    let remoteTextDraft = '';
    let remoteTextComposing = false;
    let showRemoteConsole = false;
    let lastTapIndicator = null;

    async function getAdminBearerToken() {
        try {
            if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
                return await firebase.auth().currentUser.getIdToken(false);
            }
        } catch (_) {}
        try {
            if (global.LzhApi && typeof global.LzhApi.getAuthToken === 'function') {
                return await global.LzhApi.getAuthToken();
            }
        } catch (_) {}
        return '';
    }

    async function triggerSandboxAutoSignIn() {
        if (sandboxAuthBusy) return;
        const frame = document.getElementById('lzhHubSandboxFrame');
        if (!frame || !frame.contentWindow) {
            toast(tr('測試沙盒畫面尚未就緒，請稍候再試', 'Sandbox frame not ready yet', 'サンドボックスが準備中です'), 'warning');
            return;
        }
        sandboxAuthBusy = true;
        sandboxAuthHint = '';
        updateSandboxAuthHintBanner();
        try {
            const bearer = await getAdminBearerToken();
            if (!bearer) throw new Error(tr('請先於外層登入管理員帳號', 'Please sign in as admin first', '管理者でログインしてください'));
            const apiBases = [];
            if (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE) apiBases.push(global.LZH_API_BASE.replace(/\/+$/, ''));
            if (!apiBases.includes('https://lzhcard-server.tailee5605.ts.net:8443')) apiBases.push('https://lzhcard-server.tailee5605.ts.net:8443');
            if (!apiBases.includes('https://lzhcard-server.tailee5605.ts.net')) apiBases.push('https://lzhcard-server.tailee5605.ts.net');

            let tokenPayload = null;
            let lastErr = '';
            for (const base of apiBases) {
                try {
                    const r = await fetch(`${base}/v1/admin/sandbox-auth-token`, {
                        method: 'POST',
                        headers: {
                            Authorization: `Bearer ${bearer}`,
                            'Content-Type': 'application/json',
                            'X-LZH-Session-Mode': 'sandbox'
                        },
                        body: JSON.stringify({ sessionMode: 'sandbox' })
                    });
                    const d = await r.json().catch(() => ({}));
                    if (r.ok && d && d.ok) {
                        tokenPayload = d;
                        break;
                    }
                    lastErr = d.error || `HTTP ${r.status}`;
                } catch (e) {
                    lastErr = e?.message || 'Network error';
                }
            }

            if (!tokenPayload) {
                throw new Error(lastErr || tr('無法取得沙盒免搶登憑證，請點右側「新分頁」開啟測試服登入', 'Unable to issue sandbox token. Use "Open" tab to sign in.', 'サンドボックス認証取得失敗。別タブからログインしてください。'));
            }

            frame.contentWindow.postMessage({
                type: 'lzh:sandbox-apply-auth',
                firebaseCustomToken: tokenPayload.firebaseCustomToken || '',
                accessToken: tokenPayload.accessToken || '',
                user: tokenPayload.user || null
            }, STAGING_ORIGIN);

            if (tokenPayload.hasFirebaseCustomToken) {
                toast(tr('已傳送免搶登管理員憑證至測試沙盒', 'Sent companion admin sign-in token to sandbox', 'サンドボックスへ免搶登ログイン情報を送信しました'), 'success');
            } else {
                sandboxAuthHint = tr(
                    '後端已核發第一方沙盒憑證（零搶登），但伺服器尚未配置 Firebase Admin 憑證；若需測試 Firebase 登入，請點右側「新分頁」開啟測試服（同樣已啟用免搶登保護）。',
                    'Sandbox API token issued (no kick-out). For full Google Sign-In, tap "Open" to launch Staging in a new tab (also kick-out exempt).',
                    'サンドボックスAPI認証を適用しました。Googleログインをテストする場合は右上の「別タブ」から開いてください（同時ログイン保護対応済み）。'
                );
                updateSandboxAuthHintBanner();
                toast(tr('已啟用免搶登沙盒 API 連線；如需 Google 登入請點「新分頁」', 'Sandbox API active — use "Open" tab for Google login', '別タブからGoogleログインをご利用ください'), 'info');
            }
        } catch (err) {
            sandboxAuthHint = err?.message || tr('免搶登登入失敗，請改點右側「新分頁」開啟測試服（已免搶登）', 'Sandbox sign-in unavailable. Tap "Open" to test in a new tab.', '別タブからテスト環境を開いてログインしてください。');
            updateSandboxAuthHintBanner();
            toast(sandboxAuthHint, 'warning');
        } finally {
            sandboxAuthBusy = false;
            const btn = document.getElementById('lzhHubSandboxAutoSignInBtn');
            if (btn) btn.disabled = false;
        }
    }

    function updateSandboxAuthHintBanner() {
        const box = document.getElementById('lzhHubSandboxHintBar');
        if (!box) return;
        if (!sandboxAuthHint) {
            box.classList.add('hidden');
            box.innerHTML = '';
            return;
        }
        box.classList.remove('hidden');
        box.innerHTML = `
            <span class="flex-1 min-w-0">${esc(sandboxAuthHint)}</span>
            <a href="${esc(SANDBOX_FRAME_BASE)}" target="_blank" rel="noopener noreferrer" class="shrink-0 px-2.5 py-1 rounded-lg bg-[#007AFF] text-white font-bold inline-flex items-center gap-1">${SVG.external}<span>${tr('新分頁登入', 'Open Tab', '別タブ')}</span></a>
            <button type="button" id="lzhHubSandboxDismissHint" class="shrink-0 p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer">${SVG.close}</button>
        `;
        const dismiss = document.getElementById('lzhHubSandboxDismissHint');
        if (dismiss) dismiss.onclick = () => { sandboxAuthHint = ''; updateSandboxAuthHintBanner(); };
    }

    if (typeof global.addEventListener === 'function' && !global.__lzhAdminTestHubMsgBound) {
        global.__lzhAdminTestHubMsgBound = true;
        global.addEventListener('message', (ev) => {
            if (!ev || !ev.origin || !TRUSTED_SANDBOX_ORIGINS.has(ev.origin)) return;
            const data = ev.data;
            if (!data || typeof data !== 'object') return;
            if (data.type === 'lzh:sandbox-auth-needed') {
                sandboxAuthHint = tr(
                    'Google／Apple 基於安全政策禁止在內嵌沙盒直接開啟登入頁（否則會跳 403）。請點上方「免搶登登入」、「訪客」或「新分頁登入」（測試服已全面防搶登，不會頂掉目前帳號）。',
                    'Google/Apple blocks OAuth inside iframes (causes 403). Use "Sandbox Login", "Guest", or "Open Tab" above (kick-out protected).',
                    'Google/Appleの仕様によりiframe内ログインは403になります。上の「免搶登ログイン」「ゲスト」「別タブ」をご利用ください。'
                );
                updateSandboxAuthHintBanner();
            } else if (data.type === 'lzh:sandbox-auth-result') {
                if (data.ok && data.signedInFirebase) {
                    sandboxAuthHint = '';
                    updateSandboxAuthHintBanner();
                    toast(tr('測試沙盒已完成管理員免搶登登入', 'Sandbox signed in without kicking active device', 'サンドボックスのログインが完了しました'), 'success');
                } else if (!data.ok && data.error) {
                    sandboxAuthHint = String(data.error);
                    updateSandboxAuthHintBanner();
                }
            }
        });
    }

    // AI 實測截圖時間軸
    let evidenceItems = [];
    let evidenceLoading = false;
    let evidenceError = '';
    let evidenceBlobMap = new Map();
    let zoomEvidence = null;

    function revokeFrameBlob() {
        if (currentFrameBlobUrl) {
            try { URL.revokeObjectURL(currentFrameBlobUrl); } catch (_) {}
            currentFrameBlobUrl = '';
        }
    }

    function revokeEvidenceBlobs() {
        for (const u of evidenceBlobMap.values()) {
            try { URL.revokeObjectURL(u); } catch (_) {}
        }
        evidenceBlobMap.clear();
    }

    function stopLiveStream() {
        streamingActive = false;
        if (streamTimer) { clearInterval(streamTimer); streamTimer = null; }
        streamFetching = false;
    }

    function updateRemoteConsoleInPlace() {
        const errCnt = Number(studioStatus?.errorCount) || 0;
        const errBadge = document.getElementById('lzhRemoteErrCountBadge');
        if (errBadge) {
            errBadge.textContent = errCnt > 0 ? tr(`${errCnt} 錯誤`, `${errCnt} errors`, `${errCnt} エラー`) : tr('0 錯誤', '0 errors', '0 エラー');
        }
        const logPanel = document.getElementById('lzhRemoteConsolePanel');
        if (logPanel) {
            logPanel.classList.toggle('hidden', !showRemoteConsole);
            if (showRemoteConsole) {
                const logs = Array.isArray(studioStatus?.consoleLogs) ? studioStatus.consoleLogs : [];
                logPanel.innerHTML = logs.length > 0
                    ? logs.map((l) => `<div class="${l.level === 'error' ? 'text-rose-400' : 'text-amber-300'}">[${esc(l.ts)}] ${esc(l.source)}${l.line ? `:${l.line}` : ''} — ${esc(l.message)}</div>`).join('')
                    : `<div class="text-emerald-400">${tr('目前無任何 JS 錯誤或警告', 'Zero console errors or warnings', 'エラー・警告なし')}</div>`;
            }
        }
    }

    async function refreshStudioStatus() {
        const prevRunning = Boolean(studioStatus && studioStatus.running);
        studioError = '';
        try {
            const res = await bridgeFetch('/api/test-studio/status');
            studioStatus = res.testStudio || { running: false };
        } catch (err) {
            studioStatus = null;
            studioError = err.message || tr('無法取得電腦測試軟體狀態', 'Cannot reach PC test studio', 'ステータス取得失敗');
        }
        if (isOpenFlag && activeTab === 'remote') {
            const nextRunning = Boolean(studioStatus && studioStatus.running);
            const txtInp = document.getElementById('lzhRemoteTextInput');
            const isTypingRemote = Boolean(txtInp && (document.activeElement === txtInp || remoteTextComposing));
            if (prevRunning === nextRunning && nextRunning && isTypingRemote) {
                updateRemoteConsoleInPlace();
            } else {
                render();
            }
        }
    }

    async function fetchSingleRemoteFrame() {
        if (!isOpenFlag || activeTab !== 'remote' || streamFetching || !studioStatus?.running) return;
        streamFetching = true;
        try {
            const res = await bridgeFetch('/api/test-studio/frame?q=66', { rawResponse: true });
            const blob = await res.blob();
            const nextUrl = URL.createObjectURL(blob);
            const imgEl = document.getElementById('lzhRemoteStreamImg');
            const errCnt = Number(res.headers.get('X-Console-Errors') || 0);
            if (studioStatus) studioStatus.errorCount = errCnt;
            const errBadge = document.getElementById('lzhRemoteErrCountBadge');
            if (errBadge) {
                errBadge.textContent = errCnt > 0 ? tr(`${errCnt} 錯誤`, `${errCnt} errors`, `${errCnt} エラー`) : tr('0 錯誤', '0 errors', '0 エラー');
            }
            if (imgEl) {
                imgEl.src = nextUrl;
                revokeFrameBlob();
                currentFrameBlobUrl = nextUrl;
            } else {
                URL.revokeObjectURL(nextUrl);
            }
        } catch (_) {
            // 若軟體關閉則更新狀態
        } finally {
            streamFetching = false;
        }
    }

    function startLiveStream() {
        stopLiveStream();
        if (!studioStatus || !studioStatus.running) return;
        streamingActive = true;
        void fetchSingleRemoteFrame();
        streamTimer = setInterval(() => {
            if (!isOpenFlag || activeTab !== 'remote' || !streamingActive) {
                stopLiveStream();
                return;
            }
            void fetchSingleRemoteFrame();
        }, 420);
    }

    async function launchPcTestStudio(env = 'local') {
        studioBusy = true;
        studioError = '';
        render();
        try {
            const res = await bridgeFetch('/api/test-studio/launch', {
                method: 'POST',
                body: { env, viewport: 'mobile' }
            });
            studioStatus = res.testStudio || { running: false };
            if (studioStatus.running) {
                toast(tr('電腦測試軟體已啟動，開始即時串流操作', 'PC Test Studio launched — live stream ready', 'PCテストソフトを起動しました'), 'success');
                render();
                startLiveStream();
            } else {
                toast(tr('正在啟動電腦測試軟體，請稍候點擊更新', 'Launching PC Test Studio...', '起動中...'), 'info');
                render();
            }
        } catch (err) {
            studioError = err.message || tr('啟動失敗', 'Launch failed', '起動失敗');
            toast(studioError, 'error');
        } finally {
            studioBusy = false;
            if (isOpenFlag) render();
        }
    }

    async function stopPcTestStudio() {
        stopLiveStream();
        studioBusy = true;
        render();
        try {
            await bridgeFetch('/api/test-studio/stop', { method: 'POST' });
            studioStatus = { running: false };
            revokeFrameBlob();
            toast(tr('已關閉電腦測試軟體', 'PC Test Studio stopped', 'テストソフトを終了しました'), 'info');
        } catch (err) {
            toast(err.message || '關閉失敗', 'error');
        } finally {
            studioBusy = false;
            if (isOpenFlag) render();
        }
    }

    async function sendRemoteInputCommand(payload, refreshStatusAfter = false) {
        try {
            await bridgeFetch('/api/test-studio/input', { method: 'POST', body: payload });
            setTimeout(() => { void fetchSingleRemoteFrame(); }, 180);
            if (refreshStatusAfter) {
                setTimeout(() => { void refreshStudioStatus(); }, 450);
            }
        } catch (err) {
            toast(err.message || tr('遠端操作送出失敗', 'Input failed', '操作送信失敗'), 'error');
        }
    }

    async function loadEvidenceTimeline() {
        evidenceLoading = true;
        evidenceError = '';
        render();
        try {
            const res = await bridgeFetch('/api/test-studio/evidence?limit=30');
            evidenceItems = Array.isArray(res.items) ? res.items : [];
            evidenceLoading = false;
            render();
            // 逐張載入安全驗證圖片 Blob（限前 12 張避免流量過載）
            for (const item of evidenceItems.slice(0, 12)) {
                const key = `${item.convId}|${item.relPath}`;
                if (evidenceBlobMap.has(key)) continue;
                try {
                    const imgRes = await bridgeFetch(`/api/conversations/${encodeURIComponent(item.convId)}/artifact?path=${encodeURIComponent(item.relPath)}`, { rawResponse: true });
                    const blob = await imgRes.blob();
                    const bUrl = URL.createObjectURL(blob);
                    evidenceBlobMap.set(key, bUrl);
                    const imgNode = document.querySelector(`[data-ev-img="${CSS.escape(key)}"]`);
                    if (imgNode) imgNode.src = bUrl;
                } catch (_) {}
            }
        } catch (err) {
            evidenceLoading = false;
            evidenceError = err.message || tr('載入實測截圖失敗', 'Failed to load evidence', '読み込み失敗');
            if (isOpenFlag && activeTab === 'evidence') render();
        }
    }

    function renderSandboxTabHtml() {
        const frameW = sandboxViewport === 'mobile' ? '390px' : (sandboxViewport === 'tablet' ? '768px' : '100%');
        const frameH = sandboxViewport === 'mobile' ? 'min(844px, 100%)' : '100%';
        const guestParam = sandboxGuestMode ? '&guest=1' : '';
        const targetUrl = `${SANDBOX_FRAME_BASE}${guestParam}&_hub=${sandboxCacheBust}`;
        const openTabUrl = `${SANDBOX_FRAME_BASE}${guestParam}`;
        return `
            <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div class="shrink-0 px-3 sm:px-4 py-2 bg-white dark:bg-[#1C1C1E] border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 flex-wrap">
                    <div class="inline-flex p-0.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] gap-0.5">
                        <button type="button" data-sb-vp="mobile" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${sandboxViewport === 'mobile' ? 'bg-white dark:bg-[#2C2C2E] text-[#007AFF] shadow-2xs' : 'text-slate-500'}">${SVG.phone}<span>${tr('手機', 'Mobile', 'スマホ')}</span></button>
                        <button type="button" data-sb-vp="tablet" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${sandboxViewport === 'tablet' ? 'bg-white dark:bg-[#2C2C2E] text-[#007AFF] shadow-2xs' : 'text-slate-500'}">${SVG.tablet}<span>${tr('平板', 'Tablet', 'タブレット')}</span></button>
                        <button type="button" data-sb-vp="desktop" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${sandboxViewport === 'desktop' ? 'bg-white dark:bg-[#2C2C2E] text-[#007AFF] shadow-2xs' : 'text-slate-500'}">${SVG.desktop}<span>${tr('桌面', 'Desktop', 'デスクトップ')}</span></button>
                    </div>
                    <div class="flex items-center gap-1.5 text-xs flex-wrap">
                        <button type="button" id="lzhHubSandboxAutoSignInBtn" ${sandboxAuthBusy ? 'disabled' : ''} class="px-2.5 py-1.5 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50">${SVG.shield}<span>${tr('免搶登登入', 'Safe Login', '安全ログイン')}</span></button>
                        <button type="button" id="lzhHubSandboxGuestBtn" class="px-2.5 py-1.5 rounded-xl ${sandboxGuestMode ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200'} font-semibold inline-flex items-center gap-1 cursor-pointer">${SVG.user}<span>${tr('訪客', 'Guest', 'ゲスト')}</span></button>
                        <button type="button" id="lzhHubSandboxReloadBtn" class="px-2.5 py-1.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-800 dark:text-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer">${SVG.refresh}<span>${tr('重載', 'Reload', '再読込')}</span></button>
                        <a href="${esc(openTabUrl)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-[#007AFF] text-white font-bold inline-flex items-center gap-1">${SVG.external}<span>${tr('新分頁', 'Open', '別タブ')}</span></a>
                    </div>
                </div>
                <div id="lzhHubSandboxHintBar" class="${sandboxAuthHint ? '' : 'hidden '}shrink-0 px-3 sm:px-4 py-2 bg-amber-500/12 border-b border-amber-500/25 text-amber-800 dark:text-amber-200 text-[11.5px] font-medium flex items-center gap-2"></div>
                <div class="flex-1 min-h-0 overflow-auto bg-[#E5E5EA] dark:bg-[#0B0B0D] flex items-center justify-center p-2 sm:p-4">
                    <div class="bg-white dark:bg-black rounded-2xl overflow-hidden shadow-2xl border border-black/15 dark:border-white/15 transition-all" style="width:${frameW};max-width:100%;height:${frameH};">
                        <iframe id="lzhHubSandboxFrame" src="${esc(targetUrl)}" class="w-full h-full border-0" allow="microphone; autoplay; clipboard-read; clipboard-write"></iframe>
                    </div>
                </div>
            </div>
        `;
    }

    function renderRemoteControlTabHtml() {
        const cfg = getBridgeConfig();
        const isRunning = Boolean(studioStatus && studioStatus.running);
        const logs = Array.isArray(studioStatus?.consoleLogs) ? studioStatus.consoleLogs : [];
        const errCnt = Number(studioStatus?.errorCount) || 0;

        if (!cfg.url || !cfg.token) {
            return `
                <div class="flex-1 flex items-center justify-center p-6 text-center">
                    <div class="max-w-sm p-6 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] space-y-2.5">
                        <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('尚未配對電腦遠端橋接', 'Local PC Bridge Not Paired', 'PCブリッジ未接続')}</div>
                        <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">${tr('請先返回管理員「設定」填寫電腦端 Tailscale HTTPS 網址與 32 碼配對密鑰，即可直接在手機面板遠端啟動並操作電腦測試軟體。', 'Pair your PC Tailscale HTTPS bridge in Admin Settings to launch and control the Desktop Test Studio directly from your phone.', '管理者設定でTailscale HTTPSブリッジを接続すると、スマホからPCテストソフトを直接操作できます。')}</p>
                    </div>
                </div>
            `;
        }

        if (!isRunning) {
            return `
                <div class="flex-1 flex items-center justify-center p-6">
                    <div class="max-w-md w-full p-6 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] space-y-4 text-center shadow-sm">
                        <div class="w-12 h-12 mx-auto rounded-2xl bg-[#007AFF]/12 text-[#007AFF] flex items-center justify-center">${SVG.desktop}</div>
                        <div class="space-y-1">
                            <h3 class="text-base font-bold text-slate-900 dark:text-white">${tr('電腦獨立測試軟體（未啟動）', 'PC Test Studio (Stopped)', 'PCテストソフト（停止中）')}</h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">${tr('點下方按鈕即可從手機遠端喚起電腦上的「LZHCard 測試啟動器軟體」，並直接在此面板內即時串流畫面與觸控操作（免外部遠端軟體）。', 'Launch the LZHCard Desktop Test Studio on your PC remotely and control it directly inside this panel.', '下のボタンでPC上のテストソフトを遠隔起動し、この画面内でそのままタッチ操作できます。')}</p>
                        </div>
                        ${studioError ? `<div class="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-medium">${esc(studioError)}</div>` : ''}
                        <div class="flex flex-col sm:flex-row gap-2">
                            <button type="button" id="lzhRemoteLaunchLocalBtn" ${studioBusy ? 'disabled' : ''} class="flex-1 py-3 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                                ${SVG.play}<span>${studioBusy ? tr('啟動中...', 'Starting...', '起動中...') : tr('啟動本機開發版測試', 'Launch Local Dev', 'ローカル開発版を起動')}</span>
                            </button>
                            <button type="button" id="lzhRemoteLaunchStagingBtn" ${studioBusy ? 'disabled' : ''} class="flex-1 py-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                                ${SVG.play}<span>${tr('啟動測試服 Staging', 'Launch Staging', 'Stagingを起動')}</span>
                            </button>
                        </div>
                        <button type="button" id="lzhRemoteStatusRefreshBtn" class="text-[11px] font-semibold text-[#007AFF] cursor-pointer">${tr('重新檢測電腦端狀態', 'Refresh Status', '状態を更新')}</button>
                    </div>
                </div>
            `;
        }

        return `
            <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
                <!-- 遠端工具列 -->
                <div class="shrink-0 px-3 py-2 bg-white dark:bg-[#1C1C1E] border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 flex-wrap text-xs">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        <div class="inline-flex p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] gap-0.5">
                            <button type="button" data-rm-env="local" class="px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${studioStatus.env !== 'staging' ? 'bg-white dark:bg-[#2C2C2E] text-[#007AFF]' : 'text-slate-500'}">${tr('本機版', 'Local', 'ローカル')}</button>
                            <button type="button" data-rm-env="staging" class="px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${studioStatus.env === 'staging' ? 'bg-white dark:bg-[#2C2C2E] text-[#007AFF]' : 'text-slate-500'}">Staging</button>
                        </div>
                        <div class="inline-flex p-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] gap-0.5">
                            <button type="button" data-rm-vp="mobile" class="px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${studioStatus.viewport === 'mobile' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white' : 'text-slate-500'}">${tr('手機', 'M', 'スマホ')}</button>
                            <button type="button" data-rm-vp="tablet" class="px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${studioStatus.viewport === 'tablet' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white' : 'text-slate-500'}">${tr('平板', 'T', 'タブ')}</button>
                            <button type="button" data-rm-vp="desktop" class="px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${studioStatus.viewport === 'desktop' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white' : 'text-slate-500'}">${tr('桌面', 'D', 'PC')}</button>
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <button type="button" id="lzhRemoteConsoleToggleBtn" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${errCnt > 0 ? 'bg-rose-500/15 text-rose-600' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-600 dark:text-slate-300'}">
                            <span id="lzhRemoteErrCountBadge">${errCnt > 0 ? tr(`${errCnt} 錯誤`, `${errCnt} errors`, `${errCnt} エラー`) : tr('0 錯誤', '0 errors', '0 エラー')}</span>
                        </button>
                        <button type="button" id="lzhRemoteReloadBtn" class="p-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 cursor-pointer" title="${tr('重載', 'Reload', '再読込')}">${SVG.refresh}</button>
                        <button type="button" id="lzhRemoteStopBtn" class="px-2.5 py-1 rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer">${SVG.stop}<span>${tr('關閉', 'Stop', '終了')}</span></button>
                    </div>
                </div>

                <div id="lzhRemoteConsolePanel" class="${showRemoteConsole ? '' : 'hidden '}shrink-0 max-h-36 overflow-y-auto px-3 py-2 bg-slate-950 text-slate-100 font-mono text-[10.5px] border-b border-slate-800 space-y-1">
                    ${logs.length > 0 ? logs.map((l) => `<div class="${l.level === 'error' ? 'text-rose-400' : 'text-amber-300'}">[${esc(l.ts)}] ${esc(l.source)}${l.line ? `:${l.line}` : ''} — ${esc(l.message)}</div>`).join('') : `<div class="text-emerald-400">${tr('目前無任何 JS 錯誤或警告', 'Zero console errors or warnings', 'エラー・警告なし')}</div>`}
                </div>

                <!-- 即時串流互動觸控畫布 -->
                <div class="flex-1 min-h-0 overflow-hidden bg-[#0E0E10] flex items-center justify-center p-2 relative select-none">
                    <div id="lzhRemoteStreamWrap" class="relative max-w-full max-h-full flex items-center justify-center">
                        <img id="lzhRemoteStreamImg" src="${esc(currentFrameBlobUrl)}" alt="Live Test Studio Stream" draggable="false"
                            class="max-w-full max-h-[calc(100dvh-230px)] w-auto h-auto rounded-xl shadow-2xl border border-white/15 cursor-pointer bg-slate-900"
                            style="touch-action:none;">
                    </div>
                </div>

                <!-- 底部遠端文字輸入與快捷鍵列 -->
                <div class="shrink-0 px-3 py-2 bg-white dark:bg-[#1C1C1E] border-t border-black/[0.08] dark:border-white/[0.1]"
                    style="padding-bottom:calc(env(safe-area-inset-bottom,0px) + 8px);contain:layout style;">
                    <div class="max-w-2xl mx-auto flex items-center gap-1.5">
                        <button type="button" data-rm-cmd="back" class="px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">${tr('返回', 'Back', '戻る')}</button>
                        <button type="button" data-rm-key="Backspace" class="px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">⌫</button>
                        <input id="lzhRemoteTextInput" type="text" enterkeyhint="send" autocomplete="off" value="${esc(remoteTextDraft)}" placeholder="${tr('輸入文字傳送至電腦測試畫面...', 'Type text into PC test window...', 'テキストをPC画面へ送信...')}"
                            class="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none">
                        <button type="button" id="lzhRemoteSendTextBtn" class="px-3 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">${SVG.send}</button>
                        <button type="button" data-rm-key="Enter" class="px-2.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-bold cursor-pointer shrink-0">Enter</button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderEvidenceTabHtml() {
        return `
            <div class="flex-1 min-h-0 overflow-y-auto p-4">
                <div class="max-w-4xl mx-auto space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('AI 實測瀏覽器截圖時間軸', 'AI Browser Verification Evidence', 'AI検証スクリーンショット履歴')}</div>
                            <div class="text-xs text-slate-500">${tr('來自本機 Antigravity 近期測試對話之實機驗證畫面', 'Recent screenshots captured during live browser verification runs', '最近の自動ブラウザ検証で記録された画面')}</div>
                        </div>
                        <button type="button" id="lzhHubEvRefreshBtn" class="px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] text-xs font-bold inline-flex items-center gap-1 cursor-pointer">${SVG.refresh}<span>${tr('重新整理', 'Refresh', '更新')}</span></button>
                    </div>
                    ${evidenceError ? `<div class="p-4 rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold">${esc(evidenceError)}</div>` : ''}
                    ${evidenceLoading ? `<div class="py-14 text-center text-xs text-slate-400">${tr('載入實測截圖中...', 'Loading screenshots...', '読み込み中...')}</div>` : (
                        evidenceItems.length > 0 ? `
                            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                ${evidenceItems.map((it) => {
                                    const key = `${it.convId}|${it.relPath}`;
                                    const src = evidenceBlobMap.get(key) || '';
                                    return `
                                        <button type="button" data-ev-zoom="${esc(key)}" class="rounded-2xl overflow-hidden bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] text-left cursor-pointer hover:border-[#007AFF] transition">
                                            <div class="aspect-[4/3] bg-slate-200 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                                                <img data-ev-img="${esc(key)}" src="${esc(src)}" alt="" class="w-full h-full object-cover">
                                            </div>
                                            <div class="p-2.5 space-y-0.5">
                                                <div class="text-[11px] font-bold text-slate-900 dark:text-white truncate">${esc(it.name)}</div>
                                                <div class="text-[10px] font-mono text-slate-400 truncate">${it.mtime ? esc(new Date(it.mtime).toLocaleString()) : ''}</div>
                                            </div>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        ` : `<div class="py-14 text-center text-xs text-slate-400">${tr('尚無實測驗證截圖紀錄', 'No verification screenshots found', '検証スクリーンショットはありません')}</div>`
                    )}
                </div>
            </div>
        `;
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.dataset.lzhFsIgnore = '1';
        el.className = 'hidden fixed inset-0 z-[97] bg-[#F2F2F7] dark:bg-black flex-col overflow-hidden';
        el.style.height = '100dvh';
        el.style.maxHeight = '100dvh';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        document.body.appendChild(el);
        return el;
    }

    function render() {
        const el = document.getElementById(MODAL_ID);
        if (!el || !isOpenFlag) return;

        el.innerHTML = `
            <header class="shrink-0 h-14 px-3 sm:px-4 bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-2"
                style="padding-top:env(safe-area-inset-top,0px);">
                <button type="button" id="lzhTestHubCloseBtn" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-sm font-semibold text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer shrink-0">
                    ${SVG.back}<span>${tr('返回', 'Back', '戻る')}</span>
                </button>
                <div class="inline-flex p-1 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] gap-0.5 text-[11.5px] font-bold">
                    <button type="button" data-hub-tab="sandbox" class="px-3 py-1.5 rounded-lg cursor-pointer ${activeTab === 'sandbox' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500'}">${tr('測試沙盒', 'Sandbox', 'サンドボックス')}</button>
                    <button type="button" data-hub-tab="remote" class="px-3 py-1.5 rounded-lg cursor-pointer ${activeTab === 'remote' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500'}">${tr('電腦遙控', 'PC Remote', 'PC遠隔操作')}</button>
                    <button type="button" data-hub-tab="evidence" class="px-3 py-1.5 rounded-lg cursor-pointer ${activeTab === 'evidence' ? 'bg-white dark:bg-[#2C2C2E] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500'}">${tr('實測截圖', 'Evidence', '検証履歴')}</button>
                </div>
                <span class="text-[10.5px] font-bold text-slate-400 shrink-0 hidden sm:inline">Test Center</span>
            </header>

            ${activeTab === 'sandbox' ? renderSandboxTabHtml() : (activeTab === 'remote' ? renderRemoteControlTabHtml() : renderEvidenceTabHtml())}

            ${zoomEvidence ? `
                <div id="lzhHubZoomBackdrop" class="fixed inset-0 z-[100] bg-black/85 flex flex-col items-center justify-center p-4 gap-3">
                    <div class="w-full max-w-4xl flex items-center justify-between text-white text-xs">
                        <span class="font-bold truncate">${esc(zoomEvidence.name)}</span>
                        <button type="button" id="lzhHubZoomCloseBtn" class="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer">${SVG.close}</button>
                    </div>
                    <img src="${esc(zoomEvidence.src)}" alt="" class="max-w-full max-h-[84vh] rounded-xl object-contain">
                </div>
            ` : ''}
        `;

        bindEvents(el);
    }

    function bindEvents(el) {
        const clsBtn = el.querySelector('#lzhTestHubCloseBtn');
        if (clsBtn) clsBtn.onclick = close;

        el.querySelectorAll('[data-hub-tab]').forEach((b) => {
            b.onclick = async () => {
                const next = b.getAttribute('data-hub-tab') || 'sandbox';
                activeTab = next;
                if (next !== 'remote') stopLiveStream();
                render();
                if (next === 'remote') {
                    await refreshStudioStatus();
                    if (studioStatus && studioStatus.running) startLiveStream();
                } else if (next === 'evidence') {
                    void loadEvidenceTimeline();
                }
            };
        });

        // Sandbox events
        updateSandboxAuthHintBanner();
        el.querySelectorAll('[data-sb-vp]').forEach((b) => {
            b.onclick = () => { sandboxViewport = b.getAttribute('data-sb-vp') || 'mobile'; render(); };
        });
        const sbAutoSign = el.querySelector('#lzhHubSandboxAutoSignInBtn');
        if (sbAutoSign) sbAutoSign.onclick = () => { void triggerSandboxAutoSignIn(); };
        const sbGuest = el.querySelector('#lzhHubSandboxGuestBtn');
        if (sbGuest) {
            sbGuest.onclick = () => {
                sandboxGuestMode = !sandboxGuestMode;
                sandboxAuthHint = '';
                sandboxCacheBust = Date.now();
                render();
            };
        }
        const sbRel = el.querySelector('#lzhHubSandboxReloadBtn');
        if (sbRel) sbRel.onclick = () => { sandboxAuthHint = ''; sandboxCacheBust = Date.now(); render(); };

        // PC Remote events
        const lLocal = el.querySelector('#lzhRemoteLaunchLocalBtn');
        const lStg = el.querySelector('#lzhRemoteLaunchStagingBtn');
        const lRef = el.querySelector('#lzhRemoteStatusRefreshBtn');
        if (lLocal) lLocal.onclick = () => launchPcTestStudio('local');
        if (lStg) lStg.onclick = () => launchPcTestStudio('staging');
        if (lRef) lRef.onclick = () => refreshStudioStatus();

        el.querySelectorAll('[data-rm-env]').forEach((b) => {
            b.onclick = () => sendRemoteInputCommand({ type: 'configure', env: b.getAttribute('data-rm-env') }, true);
        });
        el.querySelectorAll('[data-rm-vp]').forEach((b) => {
            b.onclick = () => sendRemoteInputCommand({ type: 'configure', viewport: b.getAttribute('data-rm-vp') }, true);
        });
        const rmCons = el.querySelector('#lzhRemoteConsoleToggleBtn');
        if (rmCons) rmCons.onclick = () => {
            showRemoteConsole = !showRemoteConsole;
            updateRemoteConsoleInPlace();
            void refreshStudioStatus();
        };
        const rmRel = el.querySelector('#lzhRemoteReloadBtn');
        if (rmRel) rmRel.onclick = () => sendRemoteInputCommand({ type: 'reload', hard: true }, true);
        const rmStop = el.querySelector('#lzhRemoteStopBtn');
        if (rmStop) rmStop.onclick = stopPcTestStudio;

        // 畫面點擊＋滑動觸控遠端回傳
        const streamImg = el.querySelector('#lzhRemoteStreamImg');
        if (streamImg) {
            let pDown = null;
            streamImg.onpointerdown = (e) => {
                pDown = { x: e.clientX, y: e.clientY, t: Date.now() };
            };
            streamImg.onpointerup = (e) => {
                if (!pDown) return;
                const rect = streamImg.getBoundingClientRect();
                const dx = e.clientX - pDown.x;
                const dy = e.clientY - pDown.y;
                const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
                pDown = null;

                if (Math.abs(dy) > 26 || Math.abs(dx) > 26) {
                    void sendRemoteInputCommand({ type: 'scroll', nx, ny, deltaX: Math.round(dx * 2.2), deltaY: Math.round(dy * 2.2) });
                    return;
                }
                lastTapIndicator = { xPct: Math.round(nx * 100), yPct: Math.round(ny * 100) };
                const wrapEl = document.getElementById('lzhRemoteStreamWrap');
                if (wrapEl) {
                    const ring = document.createElement('span');
                    ring.className = 'pointer-events-none absolute w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#007AFF] bg-[#007AFF]/25 animate-ping';
                    ring.style.left = `${lastTapIndicator.xPct}%`;
                    ring.style.top = `${lastTapIndicator.yPct}%`;
                    wrapEl.appendChild(ring);
                    setTimeout(() => { try { ring.remove(); } catch (_) {} }, 450);
                }
                void sendRemoteInputCommand({ type: 'tap', nx, ny });
                setTimeout(() => { lastTapIndicator = null; }, 450);
            };
            streamImg.onwheel = (e) => {
                e.preventDefault();
                const rect = streamImg.getBoundingClientRect();
                const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
                void sendRemoteInputCommand({ type: 'scroll', nx, ny, deltaX: -Math.round(e.deltaX), deltaY: -Math.round(e.deltaY) });
            };
        }

        const txtInp = el.querySelector('#lzhRemoteTextInput');
        const txtSend = el.querySelector('#lzhRemoteSendTextBtn');
        const dispatchText = () => {
            const val = String(txtInp ? txtInp.value : remoteTextDraft || '');
            if (!val) return;
            remoteTextDraft = '';
            if (txtInp) txtInp.value = '';
            void sendRemoteInputCommand({ type: 'text', text: val });
        };
        if (txtInp) {
            txtInp.oncompositionstart = () => { remoteTextComposing = true; };
            txtInp.oncompositionend = () => { remoteTextComposing = false; remoteTextDraft = txtInp.value; };
            txtInp.oninput = () => { remoteTextDraft = txtInp.value; };
            txtInp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && !remoteTextComposing) { e.preventDefault(); dispatchText(); } };
        }
        if (txtSend) txtSend.onclick = dispatchText;

        el.querySelectorAll('[data-rm-key]').forEach((b) => {
            b.onclick = () => sendRemoteInputCommand({ type: 'key', key: b.getAttribute('data-rm-key') });
        });
        el.querySelectorAll('[data-rm-cmd]').forEach((b) => {
            b.onclick = () => sendRemoteInputCommand({ type: b.getAttribute('data-rm-cmd') });
        });

        // Evidence events
        const evRef = el.querySelector('#lzhHubEvRefreshBtn');
        if (evRef) evRef.onclick = loadEvidenceTimeline;
        el.querySelectorAll('[data-ev-zoom]').forEach((b) => {
            b.onclick = async () => {
                const key = b.getAttribute('data-ev-zoom');
                const [convId, relPath] = String(key || '').split('|');
                let src = evidenceBlobMap.get(key) || '';
                if (!src && convId && relPath) {
                    try {
                        const r = await bridgeFetch(`/api/conversations/${encodeURIComponent(convId)}/artifact?path=${encodeURIComponent(relPath)}`, { rawResponse: true });
                        src = URL.createObjectURL(await r.blob());
                        evidenceBlobMap.set(key, src);
                    } catch (_) {}
                }
                if (src) {
                    zoomEvidence = { name: relPath.split('/').pop() || 'Screenshot', src };
                    render();
                }
            };
        });
        const zBg = el.querySelector('#lzhHubZoomBackdrop');
        const zCls = el.querySelector('#lzhHubZoomCloseBtn');
        if (zBg) zBg.onclick = (e) => { if (e.target === zBg) { zoomEvidence = null; render(); } };
        if (zCls) zCls.onclick = () => { zoomEvidence = null; render(); };
    }

    function open(initialTab = 'sandbox') {
        activeTab = ['sandbox', 'remote', 'evidence'].includes(initialTab) ? initialTab : 'sandbox';
        isOpenFlag = true;
        zoomEvidence = null;
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        render();
        if (activeTab === 'remote') {
            refreshStudioStatus().then(() => { if (studioStatus?.running) startLiveStream(); });
        } else if (activeTab === 'evidence') {
            void loadEvidenceTimeline();
        }
    }

    function close() {
        isOpenFlag = false;
        stopLiveStream();
        revokeFrameBlob();
        revokeEvidenceBlobs();
        zoomEvidence = null;
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    global.LZHAdminTestHub = {
        open,
        close,
        isOpen: () => isOpenFlag
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v16.3.0 — 電腦端獨立「LZHCard 測試啟動器軟體」(desktop-widget/test-studio-main.js)
 *
 * 功能：
 * 1. 獨立 Windows 桌面軟體啟動（雙擊 啟動測試軟體.bat 或由手機管理員面板一鍵遠端啟動）
 * 2. 內建本機即時靜態伺服器（http://127.0.0.1:48621 直接讀取 D:\lzhcard\www，零延遲反映最新改動）
 * 3. 一鍵切換環境（本機開發版 / Firebase 測試服 Staging），一鍵切換視口（手機 390×844 / 平板 768×1024 / 桌面 1280×800）、清快取重載、DevTools 與即時 JS Console 錯誤監控
 * 4. 內建本機安全遠端串流控制端（127.0.0.1:48622，僅接受本機 remote-bridge.mjs 轉發之驗證連線）：
 *    - 透過 Electron 官方 webContents.capturePage() 即時串流測試視窗壓縮 JPEG 影格至手機管理員面板
 *    - 透過 Electron 官方 webContents.sendInputEvent() / insertText() 精準回傳手機觸控點擊、捲動與中英日文輸入
 */
const { app, BrowserWindow, WebContentsView, ipcMain, session } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');

const LOCAL_PREVIEW_PORT = Number(process.env.LZH_TEST_STUDIO_PREVIEW_PORT || 48621);
const CONTROL_PORT = Number(process.env.LZH_TEST_STUDIO_CONTROL_PORT || 48622);
const STAGING_URL = 'https://flashcards-5f514--staging-wbsphgxf.web.app/?env=staging&sandbox=1&testSession=1';
const LOCAL_URL = `http://127.0.0.1:${LOCAL_PREVIEW_PORT}/?env=staging&sandbox=1&testSession=1`;
const TOOLBAR_HEIGHT = 56;
const CONSOLE_BAR_MAX = 120;

const VIEWPORTS = {
    mobile: { id: 'mobile', label: '手機 390×844', width: 390, height: 844 },
    tablet: { id: 'tablet', label: '平板 768×1024', width: 768, height: 960 },
    desktop: { id: 'desktop', label: '桌面 1240×800', width: 1240, height: 800 }
};

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.glb': 'model/gltf-binary',
    '.txt': 'text/plain; charset=utf-8'
};

let shellWin = null;
let previewView = null;
let previewHttpServer = null;
let controlHttpServer = null;
let currentEnv = 'local'; // 'local' | 'staging'
let currentViewport = 'mobile';
let currentUrl = LOCAL_URL;
let consoleLogs = [];
let frameCaptureBusy = false;
let lastFrameBuf = null;
let lastFrameMeta = { width: 390, height: 844, ts: 0 };

function getArg(prefix) {
    const found = process.argv.find((a) => typeof a === 'string' && a.startsWith(prefix));
    return found ? found.slice(prefix.length).trim() : '';
}

function resolveWwwRoot() {
    const devDir = path.resolve(__dirname, '..', 'www');
    if (fs.existsSync(path.join(devDir, 'index.html'))) return devDir;
    const prodDir = path.resolve(process.resourcesPath || '', 'www');
    if (fs.existsSync(path.join(prodDir, 'index.html'))) return prodDir;
    return devDir;
}

function startLocalPreviewServer() {
    const wwwRoot = path.resolve(resolveWwwRoot());
    return new Promise((resolve) => {
        const srv = http.createServer((req, res) => {
            try {
                const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${LOCAL_PREVIEW_PORT}`);
                let rel = decodeURIComponent(reqUrl.pathname || '/');
                if (rel === '/' || rel === '') rel = '/index.html';
                const cleanRel = rel.replace(/^\/+/, '');
                const full = path.resolve(wwwRoot, cleanRel);
                if (full !== wwwRoot && !full.startsWith(wwwRoot + path.sep)) {
                    res.writeHead(403);
                    return res.end('Forbidden');
                }
                let target = full;
                if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
                    target = path.join(target, 'index.html');
                }
                if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
                    res.writeHead(404);
                    return res.end('Not Found');
                }
                const ext = path.extname(target).toLowerCase();
                res.writeHead(200, {
                    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
                    'Cache-Control': 'no-store'
                });
                fs.createReadStream(target).pipe(res);
            } catch (_) {
                res.writeHead(500);
                res.end('Internal Error');
            }
        });
        srv.on('error', () => resolve(null));
        srv.listen(LOCAL_PREVIEW_PORT, '127.0.0.1', () => resolve(srv));
    });
}

function pushConsoleLog(level, message, source = '', line = 0) {
    consoleLogs.push({
        id: `${Date.now()}_${consoleLogs.length}`,
        ts: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
        level,
        message: String(message || '').slice(0, 400),
        source: source ? path.basename(String(source)) : '',
        line: Number(line) || 0
    });
    if (consoleLogs.length > CONSOLE_BAR_MAX) {
        consoleLogs.splice(0, consoleLogs.length - CONSOLE_BAR_MAX);
    }
    notifyShellState();
}

function getStatusSnapshot() {
    const vp = VIEWPORTS[currentViewport] || VIEWPORTS.mobile;
    const errCount = consoleLogs.filter((l) => l.level === 'error').length;
    return {
        ok: true,
        env: currentEnv,
        viewport: vp.id,
        viewportWidth: vp.width,
        viewportHeight: vp.height,
        currentUrl: previewView && !previewView.webContents.isDestroyed()
            ? previewView.webContents.getURL() || currentUrl
            : currentUrl,
        localUrl: LOCAL_URL,
        stagingUrl: STAGING_URL,
        errorCount: errCount,
        consoleLogs: consoleLogs.slice(-40),
        devToolsOpen: Boolean(previewView && !previewView.webContents.isDestroyed() && previewView.webContents.isDevToolsOpened())
    };
}

function notifyShellState() {
    if (shellWin && !shellWin.isDestroyed()) {
        shellWin.webContents.send('test-studio:state', getStatusSnapshot());
    }
}

function layoutPreviewView() {
    if (!shellWin || shellWin.isDestroyed() || !previewView) return;
    const [winW, winH] = shellWin.getContentSize();
    const availW = Math.max(320, winW);
    const availH = Math.max(360, winH - TOOLBAR_HEIGHT);
    const vp = VIEWPORTS[currentViewport] || VIEWPORTS.mobile;

    if (currentViewport === 'desktop') {
        previewView.setBounds({ x: 0, y: TOOLBAR_HEIGHT, width: availW, height: availH });
    } else {
        const targetW = Math.min(vp.width, availW);
        const targetH = Math.min(vp.height, availH);
        const x = Math.max(0, Math.floor((availW - targetW) / 2));
        const y = TOOLBAR_HEIGHT + Math.max(0, Math.floor((availH - targetH) / 2));
        previewView.setBounds({ x, y, width: targetW, height: targetH });
    }
}

function applyViewport(vpId) {
    if (!VIEWPORTS[vpId]) return;
    currentViewport = vpId;
    if (shellWin && !shellWin.isDestroyed()) {
        const vp = VIEWPORTS[vpId];
        const minW = Math.max(540, Math.min(1360, vp.width + 60));
        const minH = Math.max(660, Math.min(960, vp.height + TOOLBAR_HEIGHT + 36));
        const [curW, curH] = shellWin.getContentSize();
        if (curW < minW || curH < minH) {
            shellWin.setContentSize(Math.max(curW, minW), Math.max(curH, minH));
        }
        layoutPreviewView();
    }
    notifyShellState();
}

function navigateToEnv(envOrUrl) {
    if (!previewView || previewView.webContents.isDestroyed()) return;
    if (envOrUrl === 'staging') {
        currentEnv = 'staging';
        currentUrl = `${STAGING_URL}&_ts=${Date.now()}`;
    } else if (envOrUrl === 'local') {
        currentEnv = 'local';
        currentUrl = `${LOCAL_URL}&_ts=${Date.now()}`;
    } else if (typeof envOrUrl === 'string' && /^https?:\/\//i.test(envOrUrl)) {
        currentEnv = envOrUrl.includes('127.0.0.1') || envOrUrl.includes('localhost') ? 'local' : 'staging';
        currentUrl = envOrUrl;
    }
    consoleLogs = [];
    previewView.webContents.loadURL(currentUrl).catch((err) => {
        pushConsoleLog('error', `載入網址失敗：${err && err.message ? err.message : err}`);
    });
    notifyShellState();
}

async function handleRemoteInput(cmd = {}) {
    if (!previewView || previewView.webContents.isDestroyed()) {
        throw new Error('測試視窗尚未就緒');
    }
    const wc = previewView.webContents;
    const bounds = previewView.getBounds();
    const bw = Math.max(1, bounds.width);
    const bh = Math.max(1, bounds.height);
    const type = String(cmd.type || '');

    if (type === 'configure') {
        if (cmd.viewport && VIEWPORTS[cmd.viewport]) applyViewport(cmd.viewport);
        if (cmd.url) navigateToEnv(cmd.url);
        else if (cmd.env) navigateToEnv(cmd.env);
        return getStatusSnapshot();
    }

    if (type === 'reload') {
        if (cmd.hard) await session.defaultSession.clearCache().catch(() => {});
        consoleLogs = [];
        wc.reloadIgnoringCache();
        notifyShellState();
        return getStatusSnapshot();
    }

    if (type === 'back') {
        if (wc.navigationHistory && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
        else if (typeof wc.goBack === 'function' && wc.canGoBack()) wc.goBack();
        return getStatusSnapshot();
    }

    if (type === 'devtools') {
        if (wc.isDevToolsOpened()) wc.closeDevTools();
        else wc.openDevTools({ mode: 'detach' });
        notifyShellState();
        return getStatusSnapshot();
    }

    if (type === 'tap' || type === 'click') {
        const nx = Math.max(0, Math.min(1, Number(cmd.nx) || 0));
        const ny = Math.max(0, Math.min(1, Number(cmd.ny) || 0));
        const x = Math.round(nx * bw);
        const y = Math.round(ny * bh);
        wc.focus();
        wc.sendInputEvent({ type: 'mouseMove', x, y });
        wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
        await new Promise((r) => setTimeout(r, 40));
        wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
        return { ok: true, x, y };
    }

    if (type === 'scroll') {
        const nx = Math.max(0, Math.min(1, Number(cmd.nx ?? 0.5)));
        const ny = Math.max(0, Math.min(1, Number(cmd.ny ?? 0.5)));
        const x = Math.round(nx * bw);
        const y = Math.round(ny * bh);
        const deltaX = Math.max(-1200, Math.min(1200, Math.round(Number(cmd.deltaX) || 0)));
        const deltaY = Math.max(-1200, Math.min(1200, Math.round(Number(cmd.deltaY) || 0)));
        wc.sendInputEvent({ type: 'mouseWheel', x, y, deltaX, deltaY, canScroll: true });
        return { ok: true, deltaX, deltaY };
    }

    if (type === 'text') {
        const text = String(cmd.text || '');
        if (text) {
            wc.focus();
            await wc.insertText(text);
        }
        return { ok: true, length: text.length };
    }

    if (type === 'key') {
        const keyCode = String(cmd.key || 'Enter').slice(0, 24);
        wc.focus();
        wc.sendInputEvent({ type: 'keyDown', keyCode });
        await new Promise((r) => setTimeout(r, 30));
        wc.sendInputEvent({ type: 'keyUp', keyCode });
        return { ok: true, keyCode };
    }

    return { ok: false, error: `未知指令：${type}` };
}

async function capturePreviewFrame(quality = 68) {
    if (!previewView || previewView.webContents.isDestroyed()) return null;
    if (frameCaptureBusy && lastFrameBuf && (Date.now() - lastFrameMeta.ts) < 1500) {
        return { buf: lastFrameBuf, ...lastFrameMeta };
    }
    frameCaptureBusy = true;
    try {
        const img = await previewView.webContents.capturePage();
        const sz = img.getSize();
        const buf = img.toJPEG(Math.max(30, Math.min(92, Number(quality) || 68)));
        lastFrameBuf = buf;
        lastFrameMeta = { width: sz.width || 390, height: sz.height || 844, ts: Date.now() };
        return { buf, ...lastFrameMeta };
    } finally {
        frameCaptureBusy = false;
    }
}

function startControlHttpServer() {
    return new Promise((resolve) => {
        const srv = http.createServer(async (req, res) => {
            const urlObj = new URL(req.url || '/', `http://127.0.0.1:${CONTROL_PORT}`);
            const pathname = urlObj.pathname;

            const sendJson = (code, obj) => {
                res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify(obj));
            };

            try {
                if (req.method === 'GET' && pathname === '/status') {
                    return sendJson(200, getStatusSnapshot());
                }

                if (req.method === 'GET' && pathname === '/frame') {
                    const q = Number(urlObj.searchParams.get('q') || 68);
                    const frame = await capturePreviewFrame(q);
                    if (!frame) return sendJson(503, { ok: false, error: '畫面尚未就緒' });
                    const st = getStatusSnapshot();
                    res.writeHead(200, {
                        'Content-Type': 'image/jpeg',
                        'Content-Length': frame.buf.length,
                        'Cache-Control': 'no-store',
                        'X-Frame-Width': String(frame.width),
                        'X-Frame-Height': String(frame.height),
                        'X-Current-Url': encodeURIComponent(st.currentUrl || ''),
                        'X-Console-Errors': String(st.errorCount || 0)
                    });
                    res.end(frame.buf);
                    return;
                }

                if (req.method === 'POST' && pathname === '/input') {
                    const chunks = [];
                    req.on('data', (c) => chunks.push(c));
                    req.on('end', async () => {
                        try {
                            const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
                            const result = await handleRemoteInput(body);
                            sendJson(200, { ok: true, result });
                        } catch (err) {
                            sendJson(400, { ok: false, error: err && err.message ? err.message : String(err) });
                        }
                    });
                    return;
                }

                if (req.method === 'POST' && pathname === '/quit') {
                    sendJson(200, { ok: true, quitting: true });
                    setTimeout(() => app.quit(), 150);
                    return;
                }

                sendJson(404, { ok: false, error: 'Not Found' });
            } catch (err) {
                sendJson(500, { ok: false, error: err && err.message ? err.message : String(err) });
            }
        });
        srv.on('error', () => resolve(null));
        srv.listen(CONTROL_PORT, '127.0.0.1', () => resolve(srv));
    });
}

async function createTestStudioWindow() {
    const argEnv = getArg('--env=');
    const argVp = getArg('--viewport=');
    const argUrl = getArg('--url=');
    if (argVp && VIEWPORTS[argVp]) currentViewport = argVp;
    if (argEnv === 'staging') { currentEnv = 'staging'; currentUrl = STAGING_URL; }
    if (argUrl && /^https?:\/\//i.test(argUrl)) currentUrl = argUrl;

    shellWin = new BrowserWindow({
        width: 560,
        height: 920,
        minWidth: 460,
        minHeight: 640,
        title: 'LZHCard 測試啟動器軟體 (Test Studio)',
        backgroundColor: '#111113',
        webPreferences: {
            preload: path.join(__dirname, 'test-studio-preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    await shellWin.loadFile(path.join(__dirname, 'test-studio-shell.html'));

    previewView = new WebContentsView({
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            partition: 'persist:lzh-test-studio'
        }
    });
    previewView.webContents.setWindowOpenHandler(() => ({
        action: 'allow',
        overrideBrowserWindowOptions: {
            width: 480,
            height: 700,
            autoHideMenuBar: true,
            webPreferences: {
                partition: 'persist:lzh-test-studio',
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true
            }
        }
    }));
    shellWin.contentView.addChildView(previewView);
    layoutPreviewView();

    previewView.webContents.on('console-message', (_ev, level, message, line, sourceId) => {
        const lvl = level >= 3 ? 'error' : (level === 2 ? 'warn' : 'info');
        if (lvl === 'error' || lvl === 'warn') {
            pushConsoleLog(lvl, message, sourceId, line);
        }
    });
    previewView.webContents.on('did-navigate', () => notifyShellState());
    previewView.webContents.on('did-navigate-in-page', () => notifyShellState());
    previewView.webContents.on('did-finish-load', () => notifyShellState());

    shellWin.on('resize', layoutPreviewView);
    shellWin.on('closed', () => {
        previewView = null;
        shellWin = null;
    });

    navigateToEnv(currentUrl);
}

ipcMain.handle('test-studio:get-state', () => getStatusSnapshot());
ipcMain.handle('test-studio:cmd', async (_ev, payload) => {
    try {
        return { ok: true, data: await handleRemoteInput(payload || {}) };
    } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
    }
});

app.whenReady().then(async () => {
    previewHttpServer = await startLocalPreviewServer();
    controlHttpServer = await startControlHttpServer();
    await createTestStudioWindow();
});

app.on('window-all-closed', () => {
    try { if (previewHttpServer) previewHttpServer.close(); } catch (_) {}
    try { if (controlHttpServer) controlHttpServer.close(); } catch (_) {}
    app.quit();
});

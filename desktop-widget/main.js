const {
    app,
    BrowserWindow,
    Tray,
    Menu,
    globalShortcut,
    ipcMain,
    screen,
    shell,
    nativeImage,
    session,
    desktopCapturer
} = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');

const BALL_SIZE = { width: 76, height: 76 };
const PANEL_SIZE = { width: 436, height: 650 };
const FULLSCREEN_DEFAULT_SIZE = { width: 980, height: 700 };
const SUBTITLE_DEFAULT_SIZE = { width: 680, height: 140 };
const EDGE_MARGIN = 14;
const PRIMARY_TOGGLE_SHORTCUT = 'Alt+T';
const FALLBACK_TOGGLE_SHORTCUT = 'CommandOrControl+Shift+T';
const WIDGET_HTTP_HOST = 'localhost';
const WIDGET_HTTP_PORT = 18923;
const WIDGET_HTTP_ORIGIN = `http://${WIDGET_HTTP_HOST}:${WIDGET_HTTP_PORT}`;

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
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.webm': 'video/webm',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.txt': 'text/plain; charset=utf-8'
};

let appMainWin = null;
let mainWin = null;
let subtitleWin = null;
let petWin = null;
let tray = null;
let localStaticServer = null;
let localStaticServerOrigin = '';
let isExpanded = true;
let isFullscreenViewer = false;
let alwaysOnTopEnabled = true;
let isQuitting = false;
let activeToggleShortcut = PRIMARY_TOGGLE_SHORTCUT;
let currentLogicalBounds = { x: 0, y: 0, width: PANEL_SIZE.width, height: PANEL_SIZE.height };
let lastSubtitlePayload = { orig: '', trans: '等待字幕或語音辨識內容…', tierLabel: '待機', isLive: false };
let subtitleBoundsSaveTimer = null;
let trayIconCache = null;

function getConfigFilePath() {
    return path.join(app.getPath('userData'), 'lzhcard-widget-config.json');
}

function readWidgetConfig() {
    try {
        const raw = fs.readFileSync(getConfigFilePath(), 'utf8');
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function writeWidgetConfig(patch) {
    try {
        const prev = readWidgetConfig();
        const next = { ...prev, ...patch };
        fs.writeFileSync(getConfigFilePath(), JSON.stringify(next, null, 2), 'utf8');
    } catch (e) {}
}

function getCliArgValue(prefix) {
    const found = process.argv.find(arg => typeof arg === 'string' && arg.startsWith(prefix));
    return found ? found.slice(prefix.length).trim() : '';
}

function createWidgetTrayIcon() {
    if (trayIconCache) return trayIconCache;
    const candidatePaths = [
        path.join(__dirname, 'build', 'icon.png'),
        path.join(__dirname, '..', 'www', 'images', 'logo.png'),
        path.join(process.resourcesPath || '', 'www', 'images', 'logo.png')
    ];
    for (const p of candidatePaths) {
        try {
            if (p && fs.existsSync(p)) {
                const loaded = nativeImage.createFromPath(p);
                if (loaded && !loaded.isEmpty()) {
                    trayIconCache = process.platform === 'darwin'
                        ? loaded.resize({ width: 18, height: 18 })
                        : loaded.resize({ width: 32, height: 32 });
                    return trayIconCache;
                }
            }
        } catch (e) {}
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="28" fill="#007AFF"/>
        <path d="M29 31.5C29 28.4 32.6 26.8 34.9 28.9L49.5 42.2C52.8 41.2 56.3 40.7 60 40.7C63.7 40.7 67.2 41.2 70.5 42.2L85.1 28.9C87.4 26.8 91 28.4 91 31.5V56.8C91 74.2 77.6 87.5 62.1 92.6C60.7 93.1 59.3 93.1 57.9 92.6C42.4 87.5 29 74.2 29 56.8V31.5Z" fill="#FFFFFF"/>
    </svg>`;
    const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
    const img = nativeImage.createFromDataURL(dataUrl);
    trayIconCache = process.platform === 'darwin'
        ? img.resize({ width: 18, height: 18 })
        : img.resize({ width: 24, height: 24 });
    return trayIconCache;
}

function probeLocalServer(urlStr, timeoutMs = 450) {
    return new Promise((resolve) => {
        try {
            const req = http.get(urlStr, { timeout: timeoutMs }, (res) => {
                res.resume();
                resolve(res.statusCode >= 200 && res.statusCode < 500);
            });
            req.on('error', () => resolve(false));
            req.on('timeout', () => {
                req.destroy();
                resolve(false);
            });
        } catch (e) {
            resolve(false);
        }
    });
}

function resolveWwwRootDir() {
    const devDir = path.resolve(__dirname, '../www');
    if (fs.existsSync(path.join(devDir, 'index.html'))) {
        return devDir;
    }
    const prodDir = path.resolve(process.resourcesPath || '', 'www');
    if (fs.existsSync(path.join(prodDir, 'index.html'))) {
        return prodDir;
    }
    return '';
}

function ensureLocalHttpStaticServer() {
    if (localStaticServer && localStaticServerOrigin) {
        return Promise.resolve(localStaticServerOrigin);
    }
    const wwwRoot = resolveWwwRootDir();
    if (!wwwRoot) {
        return Promise.resolve('');
    }
    const normalizedRoot = path.resolve(wwwRoot);

    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            try {
                const reqUrl = new URL(req.url || '/', WIDGET_HTTP_ORIGIN);
                let relPath = decodeURIComponent(reqUrl.pathname || '/');
                if (relPath === '/__pet.html') {
                    const petFile = path.join(__dirname, 'pet.html');
                    fs.readFile(petFile, (err, buf) => {
                        if (err) {
                            res.writeHead(404);
                            return res.end('Not Found');
                        }
                        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
                        res.end(buf);
                    });
                    return;
                }
                if (relPath === '/' || relPath === '') {
                    relPath = '/index.html';
                }
                const sanitizedRel = relPath.replace(/^\/+/, '');
                const resolvedPath = path.resolve(normalizedRoot, sanitizedRel);

                if (resolvedPath !== normalizedRoot && !resolvedPath.startsWith(normalizedRoot + path.sep)) {
                    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('Forbidden');
                    return;
                }

                let targetFile = resolvedPath;
                if (fs.existsSync(targetFile) && fs.statSync(targetFile).isDirectory()) {
                    targetFile = path.join(targetFile, 'index.html');
                }

                if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
                    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end('Not Found');
                    return;
                }

                const ext = path.extname(targetFile).toLowerCase();
                const contentType = MIME_TYPES[ext] || 'application/octet-stream';
                res.writeHead(200, {
                    'Content-Type': contentType,
                    'Cache-Control': 'no-cache'
                });
                fs.createReadStream(targetFile).pipe(res);
            } catch (err) {
                res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Internal Server Error');
            }
        });

        server.on('error', (err) => {
            if (err && err.code === 'EADDRINUSE') {
                localStaticServerOrigin = WIDGET_HTTP_ORIGIN;
                resolve(localStaticServerOrigin);
            } else {
                resolve('');
            }
        });

        server.listen(WIDGET_HTTP_PORT, WIDGET_HTTP_HOST, () => {
            localStaticServer = server;
            localStaticServerOrigin = WIDGET_HTTP_ORIGIN;
            resolve(localStaticServerOrigin);
        });
    });
}

async function resolveTargetWidgetUrl() {
    const cliUrl = getCliArgValue('--url=');
    if (cliUrl) return cliUrl;

    const cliEnv = String(getCliArgValue('--env=') || '').trim().toLowerCase();
    const envQuery = cliEnv === 'staging' ? '&env=staging' : '';

    if (process.env.LZHCARD_APP_URL && process.env.LZHCARD_APP_URL.trim()) {
        const u = new URL(process.env.LZHCARD_APP_URL.trim());
        u.searchParams.set('widget', 'desktop');
        if (cliEnv === 'staging') u.searchParams.set('env', 'staging');
        return u.toString();
    }

    const cfg = readWidgetConfig();
    if (cfg.targetUrl && typeof cfg.targetUrl === 'string' && cfg.targetUrl.trim()) {
        return cfg.targetUrl.trim();
    }

    const localOrigin = await ensureLocalHttpStaticServer();
    if (localOrigin) {
        return `${localOrigin}/index.html?widget=desktop${envQuery}`;
    }

    const devReachable = await probeLocalServer('http://localhost:3000/', 450);
    if (devReachable) {
        return `http://localhost:3000/?widget=desktop${envQuery}`;
    }

    return `${WIDGET_HTTP_ORIGIN}/index.html?widget=desktop${envQuery}`;
}

function getDisplayForBounds(bounds) {
    const center = {
        x: Math.round((Number(bounds.x) || 0) + (Number(bounds.width) || BALL_SIZE.width) / 2),
        y: Math.round((Number(bounds.y) || 0) + (Number(bounds.height) || BALL_SIZE.height) / 2)
    };
    return screen.getDisplayNearestPoint(center) || screen.getPrimaryDisplay();
}

function getFixedLogicalSizeForMode(boundsRef = currentLogicalBounds) {
    if (isFullscreenViewer) {
        const display = getDisplayForBounds(boundsRef);
        const wa = display.workArea;
        return {
            width: Math.min(Math.max(FULLSCREEN_DEFAULT_SIZE.width, Math.round(wa.width * 0.88)), wa.width - 16),
            height: Math.min(Math.max(FULLSCREEN_DEFAULT_SIZE.height, Math.round(wa.height * 0.88)), wa.height - 16)
        };
    }
    if (isExpanded) {
        const display = getDisplayForBounds(boundsRef);
        const wa = display.workArea;
        return {
            width: Math.min(PANEL_SIZE.width, Math.max(320, wa.width - 16)),
            height: Math.min(PANEL_SIZE.height, Math.max(420, wa.height - 16))
        };
    }
    return { width: BALL_SIZE.width, height: BALL_SIZE.height };
}

function clampBoundsToWorkArea(bounds) {
    const targetW = Math.max(64, Math.round(Number(bounds.width) || BALL_SIZE.width));
    const targetH = Math.max(64, Math.round(Number(bounds.height) || BALL_SIZE.height));
    const display = getDisplayForBounds({ x: bounds.x, y: bounds.y, width: targetW, height: targetH });
    const wa = display.workArea;
    const width = Math.min(targetW, wa.width - 16);
    const height = Math.min(targetH, wa.height - 16);
    const x = Math.max(wa.x + 8, Math.min(Math.round(Number(bounds.x) || wa.x + 8), wa.x + wa.width - width - 8));
    const y = Math.max(wa.y + 8, Math.min(Math.round(Number(bounds.y) || wa.y + 8), wa.y + wa.height - height - 8));
    return {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
        scaleFactor: Number(display.scaleFactor) || 1,
        workArea: wa
    };
}

function setLockedWindowBounds(x, y, targetW, targetH) {
    if (!mainWin || mainWin.isDestroyed()) return null;
    const clamped = clampBoundsToWorkArea({ x, y, width: targetW, height: targetH });
    currentLogicalBounds = {
        x: clamped.x,
        y: clamped.y,
        width: clamped.width,
        height: clamped.height
    };
    // 先鎖死 Minimum/Maximum Size，再呼叫 setBounds，徹底杜絕跨螢幕 Windows 125%/150%/200% DPI 縮放拖曳膨脹 Bug
    mainWin.setMinimumSize(clamped.width, clamped.height);
    mainWin.setMaximumSize(clamped.width, clamped.height);
    mainWin.setBounds({
        x: clamped.x,
        y: clamped.y,
        width: clamped.width,
        height: clamped.height
    }, false);
    return clamped;
}

function syncBoundsToCurrentMonitorDpi() {
    if (!mainWin || mainWin.isDestroyed()) return;
    const fixed = getFixedLogicalSizeForMode(currentLogicalBounds);
    setLockedWindowBounds(currentLogicalBounds.x, currentLogicalBounds.y, fixed.width, fixed.height);
}

function applyWindowDimensions(targetSize) {
    if (!mainWin || mainWin.isDestroyed()) return;
    const prev = currentLogicalBounds;
    const centerX = prev.x + prev.width / 2;
    const display = screen.getDisplayNearestPoint({ x: Math.round(centerX), y: Math.round(prev.y) }) || screen.getPrimaryDisplay();
    const wa = display.workArea;

    // 展開或全螢幕時依據目前靠近左右側智慧延伸，避免視窗突然跑到另一邊
    const dockRight = centerX >= (wa.x + wa.width / 2);
    const desiredX = dockRight
        ? (prev.x + prev.width - targetSize.width)
        : prev.x;
    const desiredY = prev.y;

    const clamped = setLockedWindowBounds(desiredX, desiredY, targetSize.width, targetSize.height);
    if (clamped) {
        writeWidgetConfig({ x: clamped.x, y: clamped.y });
    }
}

function snapBallToScreenEdge() {
    if (!mainWin || mainWin.isDestroyed() || isExpanded || isFullscreenViewer) return null;
    const prev = currentLogicalBounds;
    const targetW = BALL_SIZE.width;
    const targetH = BALL_SIZE.height;
    const center = {
        x: Math.round(prev.x + targetW / 2),
        y: Math.round(prev.y + targetH / 2)
    };
    const display = screen.getDisplayNearestPoint(center) || screen.getPrimaryDisplay();
    const wa = display.workArea;
    const snapLeft = center.x < (wa.x + wa.width / 2);
    const targetX = snapLeft ? (wa.x + EDGE_MARGIN) : (wa.x + wa.width - targetW - EDGE_MARGIN);
    const clamped = setLockedWindowBounds(targetX, prev.y, targetW, targetH);
    if (clamped) {
        writeWidgetConfig({ x: clamped.x, y: clamped.y });
    }
    return clamped;
}

function formatShortcutLabel(shortcut) {
    if (shortcut === FALLBACK_TOGGLE_SHORTCUT) {
        return process.platform === 'darwin' ? 'Cmd+Shift+T' : 'Ctrl+Shift+T';
    }
    return shortcut || PRIMARY_TOGGLE_SHORTCUT;
}

function setExpandedStateFromMain(expanded) {
    if (!mainWin || mainWin.isDestroyed()) return;
    isExpanded = Boolean(expanded);
    if (!isExpanded) isFullscreenViewer = false;
    const size = getFixedLogicalSizeForMode();
    applyWindowDimensions(size);
    if (!isExpanded) {
        snapBallToScreenEdge();
    }
    mainWin.webContents.send('widget:shortcut-toggle', {
        action: isExpanded ? 'expand' : 'collapse',
        expanded: isExpanded
    });
    updateTrayMenu();
}

function updateTrayMenu() {
    if (!tray) return;
    const visible = Boolean(mainWin && !mainWin.isDestroyed() && mainWin.isVisible());
    const shortcutLabel = formatShortcutLabel(activeToggleShortcut);
    tray.setToolTip(`LZHCard 桌面翻譯小工具 (${shortcutLabel})`);
    const menu = Menu.buildFromTemplate([
        {
            label: '開啟 LZHCard 完整電腦版（刷卡・單字學習）',
            click: () => createOrShowFullAppWindow()
        },
        {
            label: `${visible ? '隱藏桌面懸浮視窗' : '顯示桌面懸浮視窗'} (${shortcutLabel})`,
            accelerator: activeToggleShortcut,
            click: () => toggleWidgetVisibilityOrExpand()
        },
        {
            label: isExpanded ? '收合為懸浮球' : '展開懸浮翻譯 / 聊天視窗',
            click: () => {
                if (!mainWin || mainWin.isDestroyed()) return;
                if (mainWin.isMinimized()) mainWin.restore();
                mainWin.show();
                if (alwaysOnTopEnabled) mainWin.setAlwaysOnTop(true, 'screen-saver');
                mainWin.focus();
                setExpandedStateFromMain(!isExpanded);
            }
        },
        {
            label: (petWin && !petWin.isDestroyed() && petWin.isVisible()) ? '隱藏狐狸桌寵' : '顯示狐狸桌寵',
            click: () => togglePetWindow()
        },
        { type: 'separator' },
        {
            label: '永遠置頂 (Always on Top)',
            type: 'checkbox',
            checked: alwaysOnTopEnabled,
            click: (item) => setAlwaysOnTopState(item.checked)
        },
        {
            label: '貼齊最近螢幕邊緣',
            click: () => {
                setExpandedStateFromMain(false);
            }
        },
        { type: 'separator' },
        {
            label: '重新載入 LZHCard 小工具',
            click: async () => {
                if (!mainWin || mainWin.isDestroyed()) return;
                const url = await resolveTargetWidgetUrl();
                mainWin.loadURL(url);
            }
        },
        {
            label: '在瀏覽器開啟完整 LZHCard',
            click: async () => {
                const devReachable = await probeLocalServer('http://localhost:3000/', 350);
                if (devReachable) {
                    shell.openExternal('http://localhost:3000/');
                } else {
                    const localOrigin = await ensureLocalHttpStaticServer();
                    shell.openExternal(localOrigin ? `${localOrigin}/index.html` : 'http://localhost:3000/');
                }
            }
        },
        { type: 'separator' },
        {
            label: '結束桌面懸浮小工具',
            click: () => {
                isQuitting = true;
                app.quit();
            }
        }
    ]);
    tray.setContextMenu(menu);
}

function setAlwaysOnTopState(flag) {
    alwaysOnTopEnabled = Boolean(flag);
    writeWidgetConfig({ alwaysOnTop: alwaysOnTopEnabled });
    if (mainWin && !mainWin.isDestroyed()) {
        mainWin.setAlwaysOnTop(alwaysOnTopEnabled, alwaysOnTopEnabled ? 'screen-saver' : 'normal');
    }
    updateTrayMenu();
    return alwaysOnTopEnabled;
}

function toggleWidgetVisibilityOrExpand() {
    if (!mainWin || mainWin.isDestroyed()) return;
    if (mainWin.isMinimized()) {
        mainWin.restore();
    }
    mainWin.show();
    if (alwaysOnTopEnabled) {
        mainWin.setAlwaysOnTop(true, 'screen-saver');
    }
    mainWin.focus();
    setExpandedStateFromMain(!isExpanded);
}

function configurePermissions() {
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
        const allowed = new Set([
            'media',
            'display-capture',
            'notifications',
            'clipboard-read',
            'clipboard-sanitized-write'
        ]);
        callback(allowed.has(permission));
    });
}

function isOAuthPopupUrl(url) {
    const u = String(url || '').trim();
    if (!u || u === 'about:blank' || u.startsWith('about:blank')) return true;
    return (
        u.includes('accounts.google.com') ||
        u.includes('firebaseapp.com/__/auth') ||
        u.includes('web.app/__/auth')
    );
}

function isAllowedWidgetNavigation(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u || isOAuthPopupUrl(u)) return true;
    try {
        const parsed = new URL(u);
        const host = parsed.hostname.toLowerCase();
        if (host === '127.0.0.1' || host === 'localhost') return true;
        const customAppUrl = process.env.LZHCARD_APP_URL ? new URL(process.env.LZHCARD_APP_URL.trim()) : null;
        if (customAppUrl && parsed.origin === customAppUrl.origin) return true;
        const cfg = readWidgetConfig();
        if (cfg.targetUrl) {
            const cfgUrl = new URL(String(cfg.targetUrl).trim());
            if (parsed.origin === cfgUrl.origin) return true;
        }
    } catch (e) {}
    return false;
}

async function createMainWindow() {
    const cfg = readWidgetConfig();
    if (typeof cfg.alwaysOnTop === 'boolean') {
        alwaysOnTopEnabled = cfg.alwaysOnTop;
    }

    isExpanded = true;
    isFullscreenViewer = false;

    const primaryWa = screen.getPrimaryDisplay().workArea;
    const defaultX = Number.isFinite(cfg.x)
        ? cfg.x
        : (primaryWa.x + primaryWa.width - PANEL_SIZE.width - EDGE_MARGIN);
    const defaultY = Number.isFinite(cfg.y)
        ? cfg.y
        : Math.max(primaryWa.y + 12, Math.round(primaryWa.y + (primaryWa.height - PANEL_SIZE.height) / 2));
    const initialBounds = clampBoundsToWorkArea({
        x: defaultX,
        y: defaultY,
        width: PANEL_SIZE.width,
        height: PANEL_SIZE.height
    });
    currentLogicalBounds = {
        x: initialBounds.x,
        y: initialBounds.y,
        width: initialBounds.width,
        height: initialBounds.height
    };

    mainWin = new BrowserWindow({
        x: initialBounds.x,
        y: initialBounds.y,
        width: initialBounds.width,
        height: initialBounds.height,
        minWidth: initialBounds.width,
        maxWidth: initialBounds.width,
        minHeight: initialBounds.height,
        maxHeight: initialBounds.height,
        transparent: true,
        frame: false,
        alwaysOnTop: alwaysOnTopEnabled,
        hasShadow: false,
        resizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: false,
        backgroundColor: '#00000000',
        icon: createWidgetTrayIcon(),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            backgroundThrottling: false
        }
    });

    if (alwaysOnTopEnabled) {
        mainWin.setAlwaysOnTop(true, 'screen-saver');
    }
    if (typeof mainWin.setVisibleOnAllWorkspaces === 'function') {
        mainWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }

    mainWin.on('close', (event) => {
        if (!isQuitting) {
            event.preventDefault();
            mainWin.hide();
            updateTrayMenu();
        }
    });

    mainWin.on('will-resize', (event) => {
        event.preventDefault();
    });

    mainWin.on('resized', () => {
        syncBoundsToCurrentMonitorDpi();
    });

    screen.on('display-metrics-changed', () => {
        syncBoundsToCurrentMonitorDpi();
    });

    mainWin.webContents.on('did-finish-load', () => {
        if (!mainWin || mainWin.isDestroyed()) return;
        mainWin.webContents.insertCSS(`
            html, body, html[data-widget-mode="desktop"], body[data-widget-mode="desktop"] {
                background: transparent !important;
                background-color: transparent !important;
                padding: 0 !important;
                margin: 0 !important;
                min-height: 100vh !important;
                overflow: hidden !important;
            }
            #main-header,
            #bottom-nav,
            body > main,
            #appLoadingOverlay,
            #welcomeModal,
            #login-screen,
            #auth-modal,
            #auth-overlay,
            #onboardingSetupModal,
            #onboardingTourOverlay {
                display: none !important;
                visibility: hidden !important;
                opacity: 0 !important;
                pointer-events: none !important;
            }
        `).catch(() => {});
    });

    mainWin.webContents.on('will-navigate', (event, navUrl) => {
        if (!isAllowedWidgetNavigation(navUrl)) {
            event.preventDefault();
            if (/^https?:\/\//i.test(String(navUrl || ''))) {
                shell.openExternal(String(navUrl));
            }
        }
    });

    mainWin.webContents.setWindowOpenHandler(({ url }) => {
        if (isOAuthPopupUrl(url)) {
            return {
                action: 'allow',
                overrideBrowserWindowOptions: {
                    width: 500,
                    height: 680,
                    center: true,
                    frame: true,
                    transparent: false,
                    alwaysOnTop: true,
                    autoHideMenuBar: true,
                    resizable: true
                }
            };
        }
        if (/^https?:\/\//i.test(url)) {
            shell.openExternal(url);
        }
        return { action: 'deny' };
    });

    const targetUrl = await resolveTargetWidgetUrl();
    await mainWin.loadURL(targetUrl);
    updateTrayMenu();
}

function persistSubtitleBounds() {
    if (!subtitleWin || subtitleWin.isDestroyed()) return;
    if (subtitleBoundsSaveTimer) {
        clearTimeout(subtitleBoundsSaveTimer);
    }
    subtitleBoundsSaveTimer = setTimeout(() => {
        subtitleBoundsSaveTimer = null;
        if (!subtitleWin || subtitleWin.isDestroyed()) return;
        const b = subtitleWin.getBounds();
        writeWidgetConfig({
            subX: b.x,
            subY: b.y,
            subW: b.width,
            subH: b.height
        });
    }, 180);
}

async function createOrShowSubtitleWindow() {
    if (subtitleWin && !subtitleWin.isDestroyed()) {
        if (!subtitleWin.isVisible()) {
            subtitleWin.showInactive();
        }
        subtitleWin.setAlwaysOnTop(true, 'screen-saver');
        if (lastSubtitlePayload) {
            subtitleWin.webContents.send('subtitle:update', lastSubtitlePayload);
        }
        return { opened: true, bounds: subtitleWin.getBounds() };
    }

    const cfg = readWidgetConfig();
    const refDisplay = (mainWin && !mainWin.isDestroyed())
        ? getDisplayForBounds(mainWin.getBounds())
        : screen.getPrimaryDisplay();
    const wa = (refDisplay && refDisplay.workArea) ? refDisplay.workArea : screen.getPrimaryDisplay().workArea;

    const targetW = Math.max(360, Math.min(1400, Number(cfg.subW) || SUBTITLE_DEFAULT_SIZE.width));
    const targetH = Math.max(96, Math.min(480, Number(cfg.subH) || SUBTITLE_DEFAULT_SIZE.height));
    const defaultX = Math.round(wa.x + (wa.width - targetW) / 2);
    const defaultY = Math.round(wa.y + wa.height - targetH - 42);
    const hasSavedPos = Number.isFinite(cfg.subX) && Number.isFinite(cfg.subY);
    const rawBounds = {
        x: hasSavedPos ? Number(cfg.subX) : defaultX,
        y: hasSavedPos ? Number(cfg.subY) : defaultY,
        width: targetW,
        height: targetH
    };
    const safeDisplay = getDisplayForBounds(rawBounds);
    const safeWa = safeDisplay.workArea;
    const width = Math.min(targetW, safeWa.width - 16);
    const height = Math.min(targetH, safeWa.height - 16);
    const x = Math.max(safeWa.x + 8, Math.min(rawBounds.x, safeWa.x + safeWa.width - width - 8));
    const y = Math.max(safeWa.y + 8, Math.min(rawBounds.y, safeWa.y + safeWa.height - height - 8));

    // Top-level 獨立視窗（不指定 parent: mainWin，可自由跨螢幕拖曳置頂）
    subtitleWin = new BrowserWindow({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
        minWidth: 360,
        minHeight: 96,
        maxWidth: 1600,
        maxHeight: 520,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        hasShadow: false,
        resizable: true,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        backgroundColor: '#00000000',
        icon: createWidgetTrayIcon(),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            backgroundThrottling: false
        }
    });

    subtitleWin.setContentProtection(true);
    subtitleWin.setAlwaysOnTop(true, 'screen-saver');
    if (typeof subtitleWin.setVisibleOnAllWorkspaces === 'function') {
        subtitleWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }

    subtitleWin.on('moved', persistSubtitleBounds);
    subtitleWin.on('resized', persistSubtitleBounds);

    subtitleWin.on('close', (event) => {
        if (!isQuitting) {
            event.preventDefault();
            subtitleWin.hide();
        }
    });

    subtitleWin.on('closed', () => {
        subtitleWin = null;
    });

    subtitleWin.webContents.on('did-finish-load', () => {
        if (subtitleWin && !subtitleWin.isDestroyed() && lastSubtitlePayload) {
            subtitleWin.webContents.send('subtitle:update', lastSubtitlePayload);
        }
    });

    await subtitleWin.loadFile(path.join(__dirname, 'subtitle.html'));
    return { opened: true, bounds: subtitleWin.getBounds() };
}

function closeOrHideSubtitleWindow() {
    if (subtitleWin && !subtitleWin.isDestroyed()) {
        subtitleWin.hide();
    }
    return { closed: true };
}

function registerIpcHandlers() {
    ipcMain.handle('widget:set-expanded', (_event, expanded) => {
        isExpanded = Boolean(expanded);
        if (!isExpanded) isFullscreenViewer = false;
        const size = getFixedLogicalSizeForMode();
        applyWindowDimensions(size);
        updateTrayMenu();
        return { expanded: isExpanded, bounds: { ...currentLogicalBounds } };
    });

    ipcMain.handle('widget:set-fullscreen-viewer', (_event, open) => {
        isFullscreenViewer = Boolean(open);
        const size = getFixedLogicalSizeForMode();
        applyWindowDimensions(size);
        return { fullscreen: isFullscreenViewer, bounds: { ...currentLogicalBounds } };
    });

    ipcMain.on('widget:move-by', (_event, delta) => {
        if (!mainWin || mainWin.isDestroyed()) return;
        const dx = Number(delta && delta.dx) || 0;
        const dy = Number(delta && delta.dy) || 0;
        const fixedSize = getFixedLogicalSizeForMode();
        const clamped = setLockedWindowBounds(
            currentLogicalBounds.x + dx,
            currentLogicalBounds.y + dy,
            fixedSize.width,
            fixedSize.height
        );
        if (clamped) {
            writeWidgetConfig({ x: clamped.x, y: clamped.y });
        }
    });

    ipcMain.handle('widget:snap-to-edge', () => {
        return snapBallToScreenEdge();
    });

    ipcMain.handle('widget:set-always-on-top', (_event, flag) => {
        return setAlwaysOnTopState(flag);
    });

    ipcMain.handle('widget:get-always-on-top', () => alwaysOnTopEnabled);

    ipcMain.handle('widget:get-state', () => ({
        expanded: isExpanded,
        fullscreenViewer: isFullscreenViewer,
        alwaysOnTop: alwaysOnTopEnabled
    }));

    ipcMain.on('widget:hide', () => {
        if (mainWin && !mainWin.isDestroyed()) {
            mainWin.hide();
            updateTrayMenu();
        }
    });

    ipcMain.on('widget:show', () => {
        if (mainWin && !mainWin.isDestroyed()) {
            mainWin.show();
            mainWin.focus();
            updateTrayMenu();
        }
    });

    ipcMain.handle('widget:open-external', (_event, url) => {
        if (/^https?:\/\//i.test(String(url || ''))) {
            return shell.openExternal(String(url));
        }
        return false;
    });

    ipcMain.handle('widget:open-subtitle', async () => {
        return createOrShowSubtitleWindow();
    });

    ipcMain.handle('widget:close-subtitle', () => {
        return closeOrHideSubtitleWindow();
    });

    ipcMain.on('widget:update-subtitle', (_event, payload) => {
        lastSubtitlePayload = (payload && typeof payload === 'object') ? payload : {};
        if (subtitleWin && !subtitleWin.isDestroyed()) {
            subtitleWin.webContents.send('subtitle:update', lastSubtitlePayload);
        }
    });

    // v15.1 完整電腦版 App 主視窗（含刷卡、夥伴、統計、情境對話與 3D 大世界）
    ipcMain.handle('desktop:open-full-app', async () => {
        await createOrShowFullAppWindow();
        return true;
    });
    ipcMain.handle('desktop:toggle-floating-widget', async () => {
        if (!mainWin || mainWin.isDestroyed()) {
            await createMainWindow();
            return true;
        }
        toggleWidgetVisibilityOrExpand();
        return Boolean(mainWin && !mainWin.isDestroyed() && mainWin.isVisible());
    });

    // v15 狐狸桌寵 IPC
    ipcMain.handle('pet:open', async () => {
        await createOrShowPetWindow();
        return true;
    });
    ipcMain.handle('pet:toggle', async () => {
        await togglePetWindow();
        return Boolean(petWin && !petWin.isDestroyed() && petWin.isVisible());
    });
    ipcMain.on('pet:move-by', (_event, delta) => {
        if (!petWin || petWin.isDestroyed()) return;
        const b = petWin.getBounds();
        const nx = Math.round(b.x + (Number(delta && delta.dx) || 0));
        const ny = Math.round(b.y + (Number(delta && delta.dy) || 0));
        petWin.setBounds({ x: nx, y: ny, width: b.width, height: b.height });
        writeWidgetConfig({ petPos: { x: nx, y: ny } });
    });
    ipcMain.handle('pet:set-size', (_event, sz) => {
        if (!petWin || petWin.isDestroyed()) return false;
        const b = petWin.getBounds();
        const w = Math.max(220, Math.min(420, Number(sz && sz.width) || 268));
        const h = Math.max(240, Math.min(540, Number(sz && sz.height) || 300));
        // 保持底部位置對齊，往上展開抽屜
        const ny = Math.max(20, b.y + (b.height - h));
        petWin.setBounds({ x: b.x, y: ny, width: w, height: h });
        return true;
    });
    ipcMain.handle('pet:get-stage-geometry', () => {
        if (!petWin || petWin.isDestroyed()) return null;
        const pb = petWin.getBounds();
        const disp = screen.getDisplayNearestPoint({ x: pb.x + Math.round(pb.width / 2), y: pb.y + Math.round(pb.height / 2) }) || screen.getPrimaryDisplay();
        const wa = disp.workArea;
        const appBounds = (appMainWin && !appMainWin.isDestroyed() && appMainWin.isVisible())
            ? appMainWin.getBounds()
            : ((mainWin && !mainWin.isDestroyed() && mainWin.isVisible()) ? mainWin.getBounds() : null);
        return { petBounds: pb, workArea: wa, appBounds };
    });
    ipcMain.on('pet:set-pos', (_event, pos) => {
        if (!petWin || petWin.isDestroyed()) return;
        const b = petWin.getBounds();
        const nx = Math.round(Number(pos && pos.x));
        const ny = Math.round(Number(pos && pos.y));
        if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
        petWin.setBounds({ x: nx, y: ny, width: b.width, height: b.height });
    });
    // v16.5.0 電腦桌寵走出桌面並輕晃 LZHCard 主視窗互動彩蛋（修正 appMainWin 參照）
    ipcMain.handle('pet:chomp-main-window', async () => {
        const target = (appMainWin && !appMainWin.isDestroyed() && appMainWin.isVisible())
            ? appMainWin
            : ((mainWin && !mainWin.isDestroyed() && mainWin.isVisible()) ? mainWin : null);
        if (!target) return false;
        const orig = target.getBounds();
        const offsets = [
            { dx: -14, dy: -6 }, { dx: 14, dy: 5 }, { dx: -10, dy: 6 },
            { dx: 10, dy: -5 }, { dx: -6, dy: 3 }, { dx: 0, dy: 0 }
        ];
        for (let i = 0; i < offsets.length; i++) {
            await new Promise((r) => setTimeout(r, 55));
            if (target.isDestroyed()) break;
            target.setBounds({
                x: orig.x + offsets[i].dx,
                y: orig.y + offsets[i].dy,
                width: orig.width,
                height: orig.height
            });
        }
        return true;
    });
    // v15.6 跨 Origin 夥伴同步通道（App 換夥伴時即時同步至 Windows 桌寵）
    ipcMain.on('companion:sync', (_event, payload) => {
        if (!payload || typeof payload !== 'object') return;
        const clean = {
            characterId: String(payload.characterId || 'kohaku').slice(0, 64),
            companionName: String(payload.companionName || '').slice(0, 48),
            mode: String(payload.mode || 'partner'),
            isAngry: Boolean(payload.isAngry),
            avatarBase64: typeof payload.avatarBase64 === 'string' && payload.avatarBase64.length <= 350000 ? payload.avatarBase64 : '',
            updatedAt: Number(payload.updatedAt) || Date.now()
        };
        writeWidgetConfig({ syncedCompanion: clean });
        if (petWin && !petWin.isDestroyed() && petWin.webContents) {
            try { petWin.webContents.send('pet:companion-updated', clean); } catch (_) {}
        }
    });
    ipcMain.handle('companion:get', () => {
        const cfg = readWidgetConfig();
        return cfg.syncedCompanion || null;
    });
}

async function createOrShowFullAppWindow() {
    if (appMainWin && !appMainWin.isDestroyed()) {
        if (appMainWin.isMinimized()) appMainWin.restore();
        appMainWin.show();
        appMainWin.focus();
        return appMainWin;
    }
    const wa = screen.getPrimaryDisplay().workArea;
    const width = Math.min(1260, Math.max(960, Math.round(wa.width * 0.82)));
    const height = Math.min(840, Math.max(680, Math.round(wa.height * 0.85)));

    appMainWin = new BrowserWindow({
        width,
        height,
        minWidth: 820,
        minHeight: 600,
        title: 'LZHCard',
        autoHideMenuBar: true,
        backgroundColor: '#000000',
        icon: createWidgetTrayIcon(),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            backgroundThrottling: false
        }
    });

    const origin = await ensureLocalHttpStaticServer();
    const targetUrl = origin ? `${origin}/index.html` : 'http://localhost:3000/';
    appMainWin.loadURL(targetUrl);

    appMainWin.on('close', (event) => {
        if (!isQuitting) {
            event.preventDefault();
            appMainWin.hide();
        }
    });
    appMainWin.on('closed', () => {
        appMainWin = null;
    });
    return appMainWin;
}

async function createOrShowPetWindow() {
    if (petWin && !petWin.isDestroyed()) {
        petWin.show();
        petWin.setAlwaysOnTop(true, 'screen-saver');
        updateTrayMenu();
        return petWin;
    }
    const cfg = readWidgetConfig();
    const wa = screen.getPrimaryDisplay().workArea;
    const width = 268;
    const height = 300;
    const x = (cfg.petPos && typeof cfg.petPos.x === 'number') ? cfg.petPos.x : (wa.x + wa.width - width - 24);
    const y = (cfg.petPos && typeof cfg.petPos.y === 'number') ? cfg.petPos.y : (wa.y + wa.height - height - 24);

    petWin = new BrowserWindow({
        width,
        height,
        x,
        y,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        resizable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        hasShadow: false,
        icon: createWidgetTrayIcon(),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    // 透過本機靜態伺服器載入，方便直接讀取 /images/companions/* 與語音
    const origin = await ensureLocalHttpStaticServer();
    if (origin) {
        petWin.loadURL(`${origin}/__pet.html`);
    } else {
        petWin.loadFile(path.join(__dirname, 'pet.html'));
    }

    petWin.on('closed', () => {
        petWin = null;
        updateTrayMenu();
    });
    writeWidgetConfig({ petEnabled: true });
    updateTrayMenu();
    return petWin;
}

async function togglePetWindow() {
    if (petWin && !petWin.isDestroyed() && petWin.isVisible()) {
        petWin.hide();
        writeWidgetConfig({ petEnabled: false });
        updateTrayMenu();
        return;
    }
    await createOrShowPetWindow();
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWin && !mainWin.isDestroyed()) {
            if (!mainWin.isVisible()) mainWin.show();
            mainWin.focus();
        }
    });

    app.whenReady().then(async () => {
        configurePermissions();

        session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
            try {
                const sources = await desktopCapturer.getSources({ types: ['screen'] });
                if (!sources || sources.length === 0) {
                    return callback({});
                }
                // 自動匹配懸浮視窗目前所在的螢幕（支援多螢幕環境）
                let targetSource = sources[0];
                if (mainWin && !mainWin.isDestroyed()) {
                    const bounds = mainWin.getBounds();
                    const currentDisplay = screen.getDisplayNearestPoint({ x: bounds.x, y: bounds.y });
                    const matched = sources.find(s => String(s.display_id) === String(currentDisplay.id));
                    if (matched) targetSource = matched;
                }
                const mediaResponse = { video: targetSource };
                if (request && request.audioRequested && process.platform === 'win32') {
                    mediaResponse.audio = 'loopback';
                }
                callback(mediaResponse);
            } catch (err) {
                console.error('[DesktopWidget] setDisplayMediaRequestHandler error:', err);
                callback({});
            }
        });

        registerIpcHandlers();

        tray = new Tray(createWidgetTrayIcon());
        tray.setToolTip(`LZHCard 電腦版 (${formatShortcutLabel(activeToggleShortcut)} 切換懸浮翻譯)`);
        tray.on('click', () => createOrShowFullAppWindow());

        // v15.1：電腦版預設開啟完整 LZHCard 主視窗（可暢玩 3D 大世界與全功能，懸浮視窗可從內／系統匣開啟）
        await createOrShowFullAppWindow();
        const savedCfg = readWidgetConfig();
        if (savedCfg.petEnabled !== false) {
            await createOrShowPetWindow();
        }

        let registered = false;
        try {
            registered = globalShortcut.register(PRIMARY_TOGGLE_SHORTCUT, () => {
                toggleWidgetVisibilityOrExpand();
            });
        } catch (err) {
            registered = false;
        }

        if (registered) {
            activeToggleShortcut = PRIMARY_TOGGLE_SHORTCUT;
        } else {
            console.warn('Global shortcut Alt+T unavailable, falling back to CommandOrControl+Shift+T');
            try {
                const fallbackOk = globalShortcut.register(FALLBACK_TOGGLE_SHORTCUT, () => {
                    toggleWidgetVisibilityOrExpand();
                });
                if (fallbackOk) {
                    activeToggleShortcut = FALLBACK_TOGGLE_SHORTCUT;
                }
            } catch (fallbackErr) {
                console.warn('Fallback shortcut CommandOrControl+Shift+T registration failed:', fallbackErr);
            }
        }
        updateTrayMenu();
    });

    app.on('before-quit', () => {
        isQuitting = true;
        if (subtitleBoundsSaveTimer) {
            clearTimeout(subtitleBoundsSaveTimer);
            subtitleBoundsSaveTimer = null;
        }
        if (subtitleWin && !subtitleWin.isDestroyed()) {
            try {
                subtitleWin.destroy();
            } catch (e) {}
            subtitleWin = null;
        }
    });

    app.on('will-quit', () => {
        globalShortcut.unregisterAll();
        if (localStaticServer) {
            try {
                localStaticServer.close();
            } catch (e) {}
            localStaticServer = null;
        }
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            app.quit();
        }
    });
}

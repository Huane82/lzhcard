'use strict';

const {
    app,
    BrowserWindow,
    ipcMain,
    dialog,
    shell,
    nativeImage
} = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { spawn } = require('child_process');

const MANIFEST_URLS = [
    'https://flashcards-5f514--staging-wbsphgxf.web.app/data/launcher-manifest.json',
    'https://flashcards-5f514.web.app/data/launcher-manifest.json'
];
const GITHUB_RELEASES_API = 'https://api.github.com/repos/Huane82/lzhcard/releases';

let mainWin = null;
let activeDownloadAbort = null;
let cachedManifest = null;

function getConfigPath() {
    return path.join(app.getPath('userData'), 'launcher-config.json');
}

function getDefaultInstallDir() {
    const localApp = process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local');
    return path.join(localApp, 'LZHCard', 'Client');
}

function readConfig() {
    const defaults = {
        installDir: getDefaultInstallDir(),
        channel: 'prod',
        lang: 'zh-TW',
        minimizeOnLaunch: true,
        installed: {}
    };
    try {
        const raw = fs.readFileSync(getConfigPath(), 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
            return {
                ...defaults,
                ...parsed,
                installed: parsed.installed && typeof parsed.installed === 'object' ? parsed.installed : {}
            };
        }
    } catch (_) {}
    return defaults;
}

function writeConfig(patch = {}) {
    const cur = readConfig();
    const next = {
        ...cur,
        ...patch,
        installed: patch.installed ? { ...cur.installed, ...patch.installed } : cur.installed
    };
    try {
        fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true });
        fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), 'utf8');
    } catch (_) {}
    return next;
}

function compareSemver(a, b) {
    const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
        const da = pa[i] || 0;
        const db = pb[i] || 0;
        if (da !== db) return da > db ? 1 : -1;
    }
    return 0;
}

function fetchJson(url, timeoutMs = 12000) {
    return new Promise((resolve, reject) => {
        const mod = url.startsWith('https') ? https : http;
        const req = mod.get(url, {
            headers: { 'User-Agent': `LZHCard-Launcher/${app.getVersion()}`, Accept: 'application/json' }
        }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                return resolve(fetchJson(res.headers.location, timeoutMs));
            }
            if (res.statusCode < 200 || res.statusCode >= 300) {
                res.resume();
                return reject(new Error(`HTTP ${res.statusCode}`));
            }
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { body += c; });
            res.on('end', () => {
                try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
            });
        });
        req.setTimeout(timeoutMs, () => { req.destroy(new Error('Request timeout')); });
        req.on('error', reject);
    });
}

function loadBundledFallbackManifest() {
    const candidates = [
        path.join(__dirname, 'assets', 'launcher-manifest.json'),
        path.join(__dirname, '..', 'www', 'data', 'launcher-manifest.json')
    ];
    for (const p of candidates) {
        try {
            if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
        } catch (_) {}
    }
    return {
        schemaVersion: 1,
        repo: 'Huane82/lzhcard',
        launcher: {
            version: app.getVersion(),
            setupUrl: 'https://github.com/Huane82/lzhcard/releases',
            releasesPageUrl: 'https://github.com/Huane82/lzhcard/releases'
        },
        channels: {
            prod: {
                id: 'prod',
                version: '18.1.0',
                releaseDate: '2026-12-12',
                exeName: 'LZHCard 電腦版.exe',
                launchArgs: ['--env=prod'],
                zipUrl: 'https://github.com/Huane82/lzhcard/releases/download/desktop-prod-v18.1.0/LZHCard-Windows-prod-v18.1.0.zip',
                fallbackWebUrl: 'https://flashcards-5f514.web.app/',
                sizeBytes: 0,
                sha256: '',
                changelog: { 'zh-TW': ['LZHCard 電腦版完整客戶端'], en: ['LZHCard Desktop Client'], ja: ['LZHCard PCクライアント'] }
            },
            staging: {
                id: 'staging',
                version: '18.1.0',
                releaseDate: '2026-12-12',
                exeName: 'LZHCard 電腦版.exe',
                launchArgs: ['--env=staging'],
                zipUrl: 'https://github.com/Huane82/lzhcard/releases/download/desktop-staging-v18.1.0/LZHCard-Windows-staging-v18.1.0.zip',
                fallbackWebUrl: 'https://flashcards-5f514--staging-wbsphgxf.web.app/?env=staging',
                sizeBytes: 0,
                sha256: '',
                changelog: { 'zh-TW': ['LZHCard 測試服搶先體驗版本'], en: ['LZHCard Staging Preview'], ja: ['LZHCard テスト版'] }
            }
        },
        announcements: []
    };
}

async function fetchManifest() {
    let manifest = null;
    for (const url of MANIFEST_URLS) {
        try {
            const data = await fetchJson(`${url}?t=${Date.now()}`, 9000);
            if (data && data.channels) {
                manifest = data;
                manifest._sourceUrl = url;
                break;
            }
        } catch (_) {}
    }
    if (!manifest) {
        manifest = loadBundledFallbackManifest();
        manifest._sourceUrl = 'bundled-fallback';
    }
    // 同步向 GitHub Releases API 探測最新資產（若有更新的 desktop-prod / desktop-staging 壓縮檔自動套用！）
    try {
        const releases = await fetchJson(GITHUB_RELEASES_API, 8000);
        if (Array.isArray(releases)) {
            for (const chId of ['prod', 'staging']) {
                const tagPrefix = `desktop-${chId}-v`;
                const hit = releases.find((r) => !r.draft && String(r.tag_name || '').startsWith(tagPrefix));
                if (hit && Array.isArray(hit.assets)) {
                    const zipAsset = hit.assets.find((a) => /\.zip$/i.test(a.name || ''));
                    if (zipAsset && zipAsset.browser_download_url) {
                        const ghVer = String(hit.tag_name).slice(tagPrefix.length);
                        const chObj = manifest.channels[chId];
                        if (chObj && compareSemver(ghVer, chObj.version) >= 0) {
                            chObj.version = ghVer;
                            chObj.zipUrl = zipAsset.browser_download_url;
                            chObj.sizeBytes = Number(zipAsset.size) || chObj.sizeBytes || 0;
                            chObj.releaseDate = String(hit.published_at || chObj.releaseDate || '').slice(0, 10);
                        }
                    }
                }
            }
            const lHit = releases.find((r) => !r.draft && String(r.tag_name || '').startsWith('launcher-v'));
            if (lHit && Array.isArray(lHit.assets)) {
                const exeAsset = lHit.assets.find((a) => /\.exe$/i.test(a.name || ''));
                if (exeAsset && exeAsset.browser_download_url) {
                    manifest.launcher = manifest.launcher || {};
                    manifest.launcher.version = String(lHit.tag_name).slice('launcher-v'.length);
                    manifest.launcher.setupUrl = exeAsset.browser_download_url;
                }
            }
        }
    } catch (_) {}
    cachedManifest = manifest;
    return manifest;
}

function findExeInDir(dir, preferredName = 'LZHCard 電腦版.exe', depth = 0) {
    if (!dir || depth > 3 || !fs.existsSync(dir)) return '';
    const direct = path.join(dir, preferredName);
    if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return ''; }
    for (const e of entries) {
        if (e.isFile() && /\.exe$/i.test(e.name) && !/uninstall|setup|elevate/i.test(e.name)) {
            return path.join(dir, e.name);
        }
    }
    for (const e of entries) {
        if (e.isDirectory() && !e.name.startsWith('.') && e.name !== '_downloads' && e.name !== 'resources') {
            const nested = findExeInDir(path.join(dir, e.name), preferredName, depth + 1);
            if (nested) return nested;
        }
    }
    return '';
}

function inspectChannelInstall(cfg, channelId, channelMeta) {
    const chDir = path.join(cfg.installDir, channelId);
    const metaFile = path.join(chDir, '.lzh-installed.json');
    let localMeta = null;
    try {
        if (fs.existsSync(metaFile)) localMeta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    } catch (_) {}
    const exeName = (channelMeta && channelMeta.exeName) || 'LZHCard 電腦版.exe';
    let exePath = (localMeta && localMeta.exePath && fs.existsSync(localMeta.exePath)) ? localMeta.exePath : '';
    if (!exePath) exePath = findExeInDir(chDir, exeName);
    const installed = Boolean(exePath && fs.existsSync(exePath));
    const localVersion = installed ? String((localMeta && localMeta.version) || (cfg.installed?.[channelId]?.version) || '0.0.0') : '';
    const remoteVersion = String((channelMeta && channelMeta.version) || '18.1.0');
    const needsUpdate = installed && compareSemver(remoteVersion, localVersion) > 0;
    const wwwIndex = exePath ? path.join(path.dirname(exePath), 'resources', 'www', 'index.html') : '';
    const integrityOk = installed && (fs.existsSync(wwwIndex) || fs.existsSync(path.join(path.dirname(exePath), 'resources', 'app.asar')));
    return {
        channelId,
        channelDir: chDir,
        installed,
        exePath,
        localVersion,
        remoteVersion,
        needsUpdate,
        integrityOk
    };
}

function sendProgress(payload) {
    if (mainWin && !mainWin.isDestroyed()) {
        mainWin.webContents.send('launcher:progress', payload);
    }
}

function downloadFileWithProgress(url, destFile, expectedSize = 0) {
    return new Promise((resolve, reject) => {
        let aborted = false;
        let activeReq = null;
        let fileStream = null;
        const partFile = `${destFile}.part`;
        fs.mkdirSync(path.dirname(destFile), { recursive: true });

        let existingBytes = 0;
        try {
            if (fs.existsSync(partFile)) existingBytes = fs.statSync(partFile).size;
        } catch (_) {}

        activeDownloadAbort = () => {
            aborted = true;
            try { if (activeReq) activeReq.destroy(); } catch (_) {}
            try { if (fileStream) fileStream.close(); } catch (_) {}
            reject(new Error('CANCELLED'));
        };

        const startReq = (targetUrl, redirectCount = 0) => {
            if (aborted) return;
            if (redirectCount > 8) return reject(new Error('Too many redirects'));
            const mod = targetUrl.startsWith('https') ? https : http;
            const headers = { 'User-Agent': `LZHCard-Launcher/${app.getVersion()}` };
            if (existingBytes > 0) headers.Range = `bytes=${existingBytes}-`;

            activeReq = mod.get(targetUrl, { headers }, (res) => {
                if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                    res.resume();
                    return startReq(res.headers.location, redirectCount + 1);
                }
                if (res.statusCode === 416) {
                    // Range invalid -> restart clean
                    res.resume();
                    existingBytes = 0;
                    try { fs.unlinkSync(partFile); } catch (_) {}
                    return startReq(targetUrl, redirectCount);
                }
                if (res.statusCode !== 200 && res.statusCode !== 206) {
                    res.resume();
                    return reject(new Error(`DOWNLOAD_HTTP_${res.statusCode}`));
                }

                const isResume = res.statusCode === 206 && existingBytes > 0;
                const contentLen = Number(res.headers['content-length']) || 0;
                const totalBytes = isResume ? (existingBytes + contentLen) : (contentLen || expectedSize || 0);
                let received = isResume ? existingBytes : 0;

                fileStream = fs.createWriteStream(partFile, { flags: isResume ? 'a' : 'w' });
                let lastTickAt = Date.now();
                let lastTickBytes = received;

                res.on('data', (chunk) => {
                    if (aborted) return;
                    received += chunk.length;
                    const now = Date.now();
                    if (now - lastTickAt >= 180) {
                        const dt = Math.max(0.05, (now - lastTickAt) / 1000);
                        const speedBps = (received - lastTickBytes) / dt;
                        const remain = totalBytes > received ? (totalBytes - received) : 0;
                        const etaSec = speedBps > 1024 ? Math.ceil(remain / speedBps) : 0;
                        sendProgress({
                            phase: 'downloading',
                            receivedBytes: received,
                            totalBytes,
                            percent: totalBytes > 0 ? Math.min(99, (received / totalBytes) * 100) : 0,
                            speedBps,
                            etaSec
                        });
                        lastTickAt = now;
                        lastTickBytes = received;
                    }
                });

                res.pipe(fileStream);
                fileStream.on('finish', () => {
                    fileStream.close(() => {
                        if (aborted) return;
                        try {
                            if (fs.existsSync(destFile)) fs.unlinkSync(destFile);
                            fs.renameSync(partFile, destFile);
                            resolve({ destFile, totalBytes: received });
                        } catch (e) {
                            reject(e);
                        }
                    });
                });
                fileStream.on('error', (err) => {
                    if (!aborted) reject(err);
                });
            });
            activeReq.on('error', (err) => {
                if (!aborted) reject(err);
            });
        };

        startReq(url);
    }).finally(() => {
        activeDownloadAbort = null;
    });
}

function computeFileSha256(filePath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const st = fs.createReadStream(filePath);
        st.on('data', (d) => hash.update(d));
        st.on('end', () => resolve(hash.digest('hex')));
        st.on('error', reject);
    });
}

function extractZipWindows(zipPath, targetDir) {
    return new Promise((resolve, reject) => {
        fs.mkdirSync(targetDir, { recursive: true });
        const psCmd = `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${targetDir.replace(/'/g, "''")}' -Force`;
        const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], {
            windowsHide: true
        });
        let stderr = '';
        child.stderr.on('data', (d) => { stderr += String(d); });
        child.on('error', reject);
        child.on('close', (code) => {
            if (code === 0) resolve(true);
            else reject(new Error(stderr.trim() || `Expand-Archive exit ${code}`));
        });
    });
}

function createWindow() {
    const iconPath = path.join(__dirname, 'assets', 'icon.ico');
    const icon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;

    mainWin = new BrowserWindow({
        width: 1080,
        height: 640,
        minWidth: 940,
        minHeight: 580,
        frame: false,
        resizable: true,
        backgroundColor: '#0B0E17',
        icon,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        }
    });

    mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    mainWin.on('closed', () => { mainWin = null; });
}

function registerIpc() {
    ipcMain.handle('launcher:window-control', (_e, action) => {
        if (!mainWin || mainWin.isDestroyed()) return false;
        if (action === 'minimize') mainWin.minimize();
        else if (action === 'close') mainWin.close();
        return true;
    });

    ipcMain.handle('launcher:get-state', async () => {
        const cfg = readConfig();
        const manifest = cachedManifest || await fetchManifest();
        const prodStatus = inspectChannelInstall(cfg, 'prod', manifest.channels?.prod);
        const stagingStatus = inspectChannelInstall(cfg, 'staging', manifest.channels?.staging);
        const launcherVersion = app.getVersion();
        const remoteLauncherVer = String(manifest.launcher?.version || launcherVersion);
        return {
            launcherVersion,
            remoteLauncherVersion: remoteLauncherVer,
            launcherNeedsUpdate: compareSemver(remoteLauncherVer, launcherVersion) > 0,
            config: cfg,
            manifest,
            statuses: { prod: prodStatus, staging: stagingStatus }
        };
    });

    ipcMain.handle('launcher:refresh-manifest', async () => {
        const manifest = await fetchManifest();
        const cfg = readConfig();
        return {
            manifest,
            statuses: {
                prod: inspectChannelInstall(cfg, 'prod', manifest.channels?.prod),
                staging: inspectChannelInstall(cfg, 'staging', manifest.channels?.staging)
            }
        };
    });

    ipcMain.handle('launcher:update-config', (_e, patch) => {
        const next = writeConfig(patch || {});
        return next;
    });

    ipcMain.handle('launcher:pick-install-dir', async () => {
        const cfg = readConfig();
        const res = await dialog.showOpenDialog(mainWin, {
            title: 'Select LZHCard Install Folder',
            defaultPath: cfg.installDir,
            properties: ['openDirectory', 'createDirectory']
        });
        if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false };
        const next = writeConfig({ installDir: res.filePaths[0] });
        return { ok: true, installDir: next.installDir };
    });

    ipcMain.handle('launcher:open-install-dir', async (_e, channelId) => {
        const cfg = readConfig();
        const target = path.join(cfg.installDir, channelId || cfg.channel || 'prod');
        fs.mkdirSync(target, { recursive: true });
        await shell.openPath(target);
        return { ok: true };
    });

    ipcMain.handle('launcher:open-external', async (_e, url) => {
        if (url && /^https?:\/\//i.test(url)) {
            await shell.openExternal(url);
            return { ok: true };
        }
        return { ok: false };
    });

    ipcMain.handle('launcher:cancel-download', () => {
        if (typeof activeDownloadAbort === 'function') {
            activeDownloadAbort();
            return { ok: true };
        }
        return { ok: false };
    });

    ipcMain.handle('launcher:download-and-install', async (_e, channelId) => {
        const cfg = readConfig();
        const manifest = cachedManifest || await fetchManifest();
        const ch = manifest.channels && manifest.channels[channelId];
        if (!ch || !ch.zipUrl) {
            return { ok: false, code: 'NO_PACKAGE', message: '找不到該頻道的安裝套件連結。' };
        }

        const dlDir = path.join(cfg.installDir, '_downloads');
        const zipFile = path.join(dlDir, `lzhcard-${channelId}-v${ch.version}.zip`);
        const chDir = path.join(cfg.installDir, channelId);

        try {
            sendProgress({ phase: 'connecting', percent: 0, receivedBytes: 0, totalBytes: ch.sizeBytes || 0, speedBps: 0, etaSec: 0 });
            await downloadFileWithProgress(ch.zipUrl, zipFile, ch.sizeBytes || 0);

            if (ch.sha256) {
                sendProgress({ phase: 'verifying', percent: 100 });
                const actual = await computeFileSha256(zipFile);
                if (actual.toLowerCase() !== String(ch.sha256).toLowerCase()) {
                    try { fs.unlinkSync(zipFile); } catch (_) {}
                    return { ok: false, code: 'CHECKSUM_MISMATCH', message: '檔案雜湊校驗不一致，請重新下載。' };
                }
            }

            sendProgress({ phase: 'extracting', percent: 100 });
            await extractZipWindows(zipFile, chDir);
            try { fs.unlinkSync(zipFile); } catch (_) {}

            const exePath = findExeInDir(chDir, ch.exeName || 'LZHCard 電腦版.exe');
            if (!exePath) {
                return { ok: false, code: 'EXE_NOT_FOUND', message: '解壓完成，但找不到主執行檔。' };
            }

            const metaObj = {
                channel: channelId,
                version: ch.version,
                exePath,
                installedAt: new Date().toISOString()
            };
            fs.writeFileSync(path.join(chDir, '.lzh-installed.json'), JSON.stringify(metaObj, null, 2), 'utf8');
            writeConfig({ installed: { [channelId]: metaObj } });
            sendProgress({ phase: 'done', percent: 100 });

            return {
                ok: true,
                status: inspectChannelInstall(readConfig(), channelId, ch)
            };
        } catch (err) {
            if (err && err.message === 'CANCELLED') {
                sendProgress({ phase: 'cancelled', percent: 0 });
                return { ok: false, code: 'CANCELLED', message: '已取消下載' };
            }
            sendProgress({ phase: 'error', message: err.message });
            return { ok: false, code: err.message || 'DOWNLOAD_ERROR', message: err.message || '下載失敗' };
        }
    });

    ipcMain.handle('launcher:verify-install', async (_e, channelId) => {
        const cfg = readConfig();
        const manifest = cachedManifest || await fetchManifest();
        const ch = manifest.channels && manifest.channels[channelId];
        const status = inspectChannelInstall(cfg, channelId, ch);
        return { ok: status.integrityOk, status };
    });

    ipcMain.handle('launcher:uninstall-channel', async (_e, channelId) => {
        const cfg = readConfig();
        const chDir = path.join(cfg.installDir, channelId);
        try {
            if (fs.existsSync(chDir)) fs.rmSync(chDir, { recursive: true, force: true });
            const nextInstalled = { ...(cfg.installed || {}) };
            delete nextInstalled[channelId];
            writeConfig({ installed: nextInstalled });
            return { ok: true };
        } catch (err) {
            return { ok: false, message: err.message };
        }
    });

    ipcMain.handle('launcher:launch-game', async (_e, channelId) => {
        const cfg = readConfig();
        const manifest = cachedManifest || await fetchManifest();
        const ch = manifest.channels && manifest.channels[channelId];
        const st = inspectChannelInstall(cfg, channelId, ch);
        if (!st.installed || !st.exePath) {
            return { ok: false, message: '尚未安裝此頻道主程式，請先點擊下載。' };
        }
        try {
            const args = Array.isArray(ch && ch.launchArgs) ? ch.launchArgs : [`--env=${channelId}`];
            const child = spawn(st.exePath, args, {
                cwd: path.dirname(st.exePath),
                detached: true,
                stdio: 'ignore'
            });
            child.unref();
            if (cfg.minimizeOnLaunch && mainWin && !mainWin.isDestroyed()) {
                mainWin.minimize();
            }
            return { ok: true };
        } catch (err) {
            return { ok: false, message: err.message };
        }
    });
}

app.whenReady().then(() => {
    registerIpc();
    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

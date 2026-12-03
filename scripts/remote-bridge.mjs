#!/usr/bin/env node
/**
 * LZHCard v15.7.0 — 本機遠端中控安全橋接伺服器 (scripts/remote-bridge.mjs)
 * - 僅監聽 127.0.0.1:48620，搭配 Tailscale Funnel / Serve 提供 HTTPS 加密連線
 * - 雙重安全防護：32 碼本機配對密鑰（timingSafeEqual）＋ 嚴格白名單 API（無任意指令執行）
 * - 透過官方 Antigravity ConversationService 列出／檢視對話與發送新任務
 * - 支援遠端觸發三端建置（build-and-upload-drive.ps1）並即時串流終端機日誌
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';

const PORT = Number(process.env.LZH_BRIDGE_PORT || 48620);
const HOST = '127.0.0.1';
const PROJECT_DIR = 'D:\\lzhcard';
const SECRET_FILE = path.join(PROJECT_DIR, '.remote-bridge.secret.json');
const AGY_ENV_FILE = path.join(PROJECT_DIR, '.remote-bridge.env.json');
const BUILD_SCRIPT = path.join(PROJECT_DIR, 'scripts', 'build-and-upload-drive.ps1');
const BRAIN_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
const MAX_LOG_LINES = 1600;

const ALLOWED_ORIGIN_RE = /^(https:\/\/flashcards-5f514(?:--[a-z0-9-]+)?\.(?:web\.app|firebaseapp\.com)|https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?|capacitor:\/\/localhost)$/i;

function loadOrCreateSecret() {
    try {
        if (fs.existsSync(SECRET_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8'));
            if (parsed && typeof parsed.token === 'string' && parsed.token.length >= 24) {
                return parsed;
            }
        }
    } catch (_) {}
    const generated = {
        token: crypto.randomBytes(24).toString('base64url'),
        createdAt: new Date().toISOString()
    };
    fs.writeFileSync(SECRET_FILE, JSON.stringify(generated, null, 2), { encoding: 'utf8', mode: 0o600 });
    return generated;
}

const BRIDGE_SECRET = loadOrCreateSecret();

function verifyToken(candidate) {
    if (!candidate || typeof candidate !== 'string') return false;
    const a = Buffer.from(candidate.trim(), 'utf8');
    const b = Buffer.from(BRIDGE_SECRET.token, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function getAgyConnection() {
    let fileCfg = {};
    try {
        if (fs.existsSync(AGY_ENV_FILE)) {
            fileCfg = JSON.parse(fs.readFileSync(AGY_ENV_FILE, 'utf8')) || {};
        }
    } catch (_) {}
    const address = String(process.env.ANTIGRAVITY_LS_ADDRESS || fileCfg.address || '').trim();
    const csrfToken = String(process.env.ANTIGRAVITY_CSRF_TOKEN || fileCfg.csrfToken || '').trim();
    const projectId = String(process.env.ANTIGRAVITY_PROJECT_ID || fileCfg.projectId || '').trim();
    return {
        address,
        csrfToken,
        projectId,
        updatedAt: fileCfg.updatedAt || null,
        configured: Boolean(address && csrfToken)
    };
}

async function callConversationService(method, payload = {}) {
    const conn = getAgyConnection();
    if (!conn.configured) {
        const err = new Error('尚未偵測到 Antigravity 連線設定（請於 Antigravity 開啟狀態下同步連線設定檔）');
        err.statusCode = 503;
        throw err;
    }
    const url = `http://${conn.address}/product.v1.ConversationService/${method}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Connect-Protocol-Version': '1',
                'x-antigravity-csrf-token': conn.csrfToken
            },
            body: JSON.stringify(payload || {}),
            signal: controller.signal
        });
        const text = await res.text();
        let data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (_) { data = { raw: text }; }
        if (!res.ok) {
            const err = new Error(data.message || `Antigravity ConversationService ${method} 失敗 (HTTP ${res.status})`);
            err.statusCode = res.status;
            throw err;
        }
        return data;
    } finally {
        clearTimeout(timer);
    }
}

function extractTextFromParts(parts) {
    if (!Array.isArray(parts)) return '';
    return parts
        .map((p) => {
            if (!p) return '';
            if (typeof p === 'string') return p;
            if (typeof p.text === 'string') return p.text;
            return '';
        })
        .filter(Boolean)
        .join('\n')
        .trim();
}

function readConversationTranscript(conversationId, limit = 60) {
    if (!/^[a-zA-Z0-9_-]{8,80}$/.test(String(conversationId || ''))) {
        return [];
    }
    const logPath = path.join(BRAIN_DIR, conversationId, '.system_generated', 'logs', 'transcript.jsonl');
    if (!fs.existsSync(logPath)) return [];

    try {
        const raw = fs.readFileSync(logPath, 'utf8');
        const lines = raw.split(/\r?\n/).filter(Boolean);
        const messages = [];

        for (const line of lines) {
            let entry = null;
            try { entry = JSON.parse(line); } catch (_) { continue; }
            if (!entry || typeof entry !== 'object') continue;

            const type = String(entry.type || entry.role || entry.kind || '').toLowerCase();
            const ts = entry.timestamp || entry.createdAt || entry.time || '';

            // Support common transcript formats cleanly
            let text = '';
            if (typeof entry.content === 'string') text = entry.content;
            else if (typeof entry.text === 'string') text = entry.text;
            else if (Array.isArray(entry.content)) text = extractTextFromParts(entry.content);
            else if (Array.isArray(entry.parts)) text = extractTextFromParts(entry.parts);
            else if (entry.message && typeof entry.message.text === 'string') text = entry.message.text;
            else if (entry.message && Array.isArray(entry.message.parts)) text = extractTextFromParts(entry.message.parts);
            else if (entry.user_message && typeof entry.user_message === 'string') text = entry.user_message;
            else if (entry.assistant_message && typeof entry.assistant_message === 'string') text = entry.assistant_message;

            text = String(text || '').trim();
            if (!text) continue;

            // Strip internal XML wrappers for clean mobile reading
            text = text
                .replace(/<USER_REQUEST>\s*/gi, '')
                .replace(/\s*<\/USER_REQUEST>/gi, '')
                .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
                .replace(/<CONTEXT_SUMMARY>[\s\S]*?<\/CONTEXT_SUMMARY>/gi, '[先前上下文摘要]')
                .trim();
            if (!text || text.startsWith('<SYSTEM_MESSAGE>')) continue;

            const role = (type.includes('user') || entry.user_message)
                ? 'user'
                : ((type.includes('model') || type.includes('assistant') || type.includes('agent') || entry.assistant_message) ? 'assistant' : '');
            if (!role) continue;

            messages.push({
                role,
                text: text.length > 3500 ? `${text.slice(0, 3500)}…` : text,
                timestamp: ts
            });
        }
        return messages.slice(-Math.max(10, Math.min(120, Number(limit) || 60)));
    } catch (_) {
        return [];
    }
}

function execFileAsync(cmd, args, cwd = PROJECT_DIR) {
    return new Promise((resolve) => {
        execFile(cmd, args, { cwd, timeout: 6000, windowsHide: true }, (err, stdout, stderr) => {
            resolve({ ok: !err, stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() });
        });
    });
}

function getAppVersion() {
    try {
        const ver = fs.readFileSync(path.join(PROJECT_DIR, 'www', 'js', 'version.js'), 'utf8');
        const m = ver.match(/CURRENT_VERSION\s*=\s*'([^']+)'/);
        return m ? m[1] : 'unknown';
    } catch (_) {
        return 'unknown';
    }
}

function inspectInstallerFile(filePath) {
    try {
        if (fs.existsSync(filePath)) {
            const st = fs.statSync(filePath);
            return { exists: true, sizeMb: Number((st.size / 1048576).toFixed(2)), mtime: st.mtime.toISOString(), name: path.basename(filePath) };
        }
    } catch (_) {}
    return { exists: false };
}

function findLatestInDir(dir, regex) {
    try {
        if (!fs.existsSync(dir)) return { exists: false };
        const files = fs.readdirSync(dir)
            .filter((f) => regex.test(f))
            .map((f) => {
                const fp = path.join(dir, f);
                const st = fs.statSync(fp);
                return { fp, st };
            })
            .sort((a, b) => b.st.mtimeMs - a.st.mtimeMs);
        if (!files.length) return { exists: false };
        const top = files[0];
        return { exists: true, sizeMb: Number((top.st.size / 1048576).toFixed(2)), mtime: top.st.mtime.toISOString(), name: path.basename(top.fp) };
    } catch (_) {
        return { exists: false };
    }
}

// ============================================================================
// 三端建置背景任務狀態管理
// ============================================================================
let activeBuildProc = null;
let buildJob = {
    id: null,
    status: 'idle', // idle | running | success | failed | cancelled
    targetEnv: 'prod',
    platforms: { ios: true, android: true, windows: true },
    autoPush: true,
    commitMessage: '',
    deployHosting: false,
    startedAt: null,
    finishedAt: null,
    exitCode: null,
    totalLines: 0,
    logs: []
};

function appendBuildLog(chunk, isErr = false) {
    const clean = String(chunk || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const parts = clean.split('\n');
    for (const rawLine of parts) {
        const line = rawLine.trimEnd();
        if (!line) continue;
        buildJob.totalLines += 1;
        buildJob.logs.push({
            idx: buildJob.totalLines,
            ts: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
            level: isErr ? 'err' : 'info',
            text: line
        });
        if (buildJob.logs.length > MAX_LOG_LINES) {
            buildJob.logs.splice(0, buildJob.logs.length - MAX_LOG_LINES);
        }
    }
}

function startRemoteBuildJob(params = {}) {
    if (activeBuildProc && buildJob.status === 'running') {
        const err = new Error('目前已有建置任務執行中，請等待完成或先中止目前任務。');
        err.statusCode = 409;
        throw err;
    }

    const targetEnv = params.targetEnv === 'staging' ? 'staging' : 'prod';
    const plat = params.platforms && typeof params.platforms === 'object' ? params.platforms : {};
    const ios = plat.ios !== false;
    const android = plat.android !== false;
    const windows = plat.windows !== false;
    if (!ios && !android && !windows) {
        const err = new Error('請至少勾選一個要輸出的平台（iOS / Android / Windows）');
        err.statusCode = 400;
        throw err;
    }

    const autoPush = params.autoPush !== false;
    const deployHosting = Boolean(params.deployHosting);
    const commitMessage = String(params.commitMessage || '').replace(/[\r\n]/g, ' ').trim().slice(0, 120);

    const psArgs = [
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-File', BUILD_SCRIPT,
        '-NonInteractive',
        '-TargetEnv', targetEnv
    ];
    if (!autoPush) psArgs.push('-SkipPush');
    if (commitMessage) psArgs.push('-CommitMessage', commitMessage);
    if (!ios) psArgs.push('-SkipIos');
    if (!android) psArgs.push('-SkipAndroid');
    if (!windows) psArgs.push('-SkipWindows');
    if (deployHosting) psArgs.push('-DeployHosting');

    buildJob = {
        id: `build_${Date.now()}`,
        status: 'running',
        targetEnv,
        platforms: { ios, android, windows },
        autoPush,
        commitMessage,
        deployHosting,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        exitCode: null,
        totalLines: 0,
        logs: []
    };

    appendBuildLog(`🚀 遠端觸發建置任務 [${buildJob.id}] — 目標：${targetEnv === 'prod' ? '正式服（連帶同步測試服）' : '測試服（私人資料夾 你看不到我）'}`);
    const proc = spawn('powershell.exe', psArgs, {
        cwd: PROJECT_DIR,
        windowsHide: true,
        env: { ...process.env }
    });
    activeBuildProc = proc;

    proc.stdout.on('data', (buf) => appendBuildLog(buf.toString('utf8'), false));
    proc.stderr.on('data', (buf) => appendBuildLog(buf.toString('utf8'), true));
    proc.on('error', (err) => {
        appendBuildLog(`[啟動失敗] ${err.message}`, true);
        buildJob.status = 'failed';
        buildJob.finishedAt = new Date().toISOString();
        activeBuildProc = null;
    });
    proc.on('close', (code) => {
        if (buildJob.status === 'running') {
            buildJob.status = code === 0 ? 'success' : 'failed';
        }
        buildJob.exitCode = code;
        buildJob.finishedAt = new Date().toISOString();
        appendBuildLog(code === 0 ? '✅ 任務順利完成！' : `❌ 任務結束（Exit Code: ${code}）`, code !== 0);
        activeBuildProc = null;
    });

    return buildJob;
}

function cancelRemoteBuildJob() {
    if (!activeBuildProc || buildJob.status !== 'running') {
        return { cancelled: false, status: buildJob.status };
    }
    const pid = activeBuildProc.pid;
    buildJob.status = 'cancelled';
    appendBuildLog(`🛑 收到管理員遠端中止指令，正在終止程序樹 (PID ${pid})...`, true);
    if (pid) {
        execFile('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {});
    }
    return { cancelled: true, pid };
}

// ============================================================================
// HTTP 伺服器與路由
// ============================================================================
function setCorsHeaders(req, res) {
    const origin = String(req.headers.origin || '');
    if (origin && ALLOWED_ORIGIN_RE.test(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-LZH-Bridge-Token');
    res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

function readBodyJson(req, maxBytes = 65536) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > maxBytes) {
                reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8').trim();
            if (!raw) return resolve({});
            try { resolve(JSON.parse(raw)); } catch (_) { reject(Object.assign(new Error('Invalid JSON'), { statusCode: 400 })); }
        });
        req.on('error', reject);
    });
}

const server = http.createServer(async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const urlObj = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    const pathname = urlObj.pathname;

    // 公開健康檢查（不含任何敏感資料）
    if (req.method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, { ok: true, service: 'lzhcard-remote-bridge', version: getAppVersion() });
    }

    // 所有 /api/* 端點皆強制核對 32 碼本機配對密鑰
    const token = String(req.headers['x-lzh-bridge-token'] || '');
    if (!verifyToken(token)) {
        return sendJson(res, 401, { ok: false, error: '配對密鑰驗證失敗，請確認已貼上正確的 32 碼本機密鑰' });
    }

    try {
        // 1. 電腦端狀態與 Antigravity 連線健康度
        if (req.method === 'GET' && pathname === '/api/status') {
            const [branchRes, dirtyRes] = await Promise.all([
                execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD']),
                execFileAsync('git', ['status', '--porcelain'])
            ]);
            const dirtyLines = dirtyRes.stdout ? dirtyRes.stdout.split(/\r?\n/).filter(Boolean) : [];
            const agyConn = getAgyConnection();
            let agyReachable = false;
            if (agyConn.configured) {
                try {
                    await callConversationService('ListConversations', { pageSize: 1, includeArchived: false });
                    agyReachable = true;
                } catch (_) {
                    agyReachable = false;
                }
            }
            return sendJson(res, 200, {
                ok: true,
                hostname: os.hostname(),
                appVersion: getAppVersion(),
                git: {
                    branch: branchRes.stdout || 'main',
                    dirtyCount: dirtyLines.length
                },
                antigravity: {
                    configured: agyConn.configured,
                    reachable: agyReachable,
                    updatedAt: agyConn.updatedAt
                },
                installers: {
                    iosZip: inspectInstallerFile('D:\\lzhcard-ios-ipa.zip'),
                    iosIpa: findLatestInDir('D:\\lzhcard-ios-ipa', /\.ipa$/i),
                    androidApk: inspectInstallerFile(path.join(PROJECT_DIR, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')),
                    windowsExe: findLatestInDir(path.join(PROJECT_DIR, 'desktop-widget', 'dist-widget'), /Setup.*\.exe$/i)
                },
                build: {
                    id: buildJob.id,
                    status: buildJob.status,
                    targetEnv: buildJob.targetEnv,
                    startedAt: buildJob.startedAt,
                    finishedAt: buildJob.finishedAt,
                    totalLines: buildJob.totalLines
                },
                serverTime: new Date().toISOString()
            });
        }

        // 2. 列出最近 Antigravity 對話
        if (req.method === 'GET' && pathname === '/api/conversations') {
            const data = await callConversationService('ListConversations', { pageSize: 20, includeArchived: false });
            const list = (data.conversations || []).map((c) => ({
                id: c.id,
                title: c.annotations?.title || c.state?.summary || '未命名對話',
                summary: c.state?.summary || '',
                runState: c.state?.runState || 'RUN_STATE_IDLE',
                updateTime: c.state?.updateTime || c.metadata?.createTime || '',
                tags: c.annotations?.tags || c.metadata?.tags || []
            }));
            return sendJson(res, 200, { ok: true, conversations: list });
        }

        // 3. 檢視單一 Antigravity 對話狀態與對話紀錄
        const convMatch = pathname.match(/^\/api\/conversations\/([a-zA-Z0-9_-]{8,80})$/);
        if (req.method === 'GET' && convMatch) {
            const convId = convMatch[1];
            let meta = null;
            try {
                const resMeta = await callConversationService('GetConversation', { conversationId: convId });
                meta = resMeta.conversation || resMeta;
            } catch (_) {}
            const messages = readConversationTranscript(convId, 60);
            return sendJson(res, 200, {
                ok: true,
                conversation: meta ? {
                    id: meta.id || convId,
                    title: meta.annotations?.title || meta.state?.summary || '對話紀錄',
                    summary: meta.state?.summary || '',
                    runState: meta.state?.runState || 'RUN_STATE_IDLE',
                    updateTime: meta.state?.updateTime || ''
                } : { id: convId, title: '本機對話', runState: 'RUN_STATE_IDLE' },
                messages
            });
        }

        // 4. 在 Antigravity 建立新對話並立即送出指令
        if (req.method === 'POST' && pathname === '/api/conversations') {
            const body = await readBodyJson(req);
            const promptText = String(body.prompt || '').trim();
            if (!promptText) {
                return sendJson(res, 400, { ok: false, error: '請輸入要交辦給 Antigravity 的訊息或指令' });
            }
            const allowedModels = new Set(['pro', 'flash', 'flash_lite']);
            const model = allowedModels.has(String(body.model || '')) ? String(body.model) : 'pro';
            const title = String(body.title || '').trim().slice(0, 80);
            const conn = getAgyConnection();
            const reqPayload = {
                model,
                tags: ['remote-admin'],
                prompt: [{ text: promptText }]
            };
            if (title) reqPayload.title = title;
            if (conn.projectId) reqPayload.projectId = conn.projectId;

            const created = await callConversationService('CreateConversation', reqPayload);
            const conv = created.conversation || created;
            return sendJson(res, 200, {
                ok: true,
                conversation: {
                    id: conv.id,
                    title: conv.annotations?.title || conv.state?.summary || title || promptText.slice(0, 32),
                    runState: conv.state?.runState || 'RUN_STATE_RUNNING',
                    updateTime: conv.state?.updateTime || new Date().toISOString()
                }
            });
        }

        // 5. 遠端觸發三端建置與雲端硬碟上傳
        if (req.method === 'POST' && pathname === '/api/build/start') {
            const body = await readBodyJson(req);
            const job = startRemoteBuildJob(body);
            return sendJson(res, 200, { ok: true, job: { ...job, logs: job.logs.slice(-50) } });
        }

        // 6. 查詢建置狀態與增量串流終端 Log
        if (req.method === 'GET' && pathname === '/api/build/status') {
            const since = Math.max(0, Number(urlObj.searchParams.get('since') || 0));
            const newLogs = buildJob.logs.filter((l) => l.idx > since);
            return sendJson(res, 200, {
                ok: true,
                job: {
                    id: buildJob.id,
                    status: buildJob.status,
                    targetEnv: buildJob.targetEnv,
                    platforms: buildJob.platforms,
                    autoPush: buildJob.autoPush,
                    commitMessage: buildJob.commitMessage,
                    deployHosting: buildJob.deployHosting,
                    startedAt: buildJob.startedAt,
                    finishedAt: buildJob.finishedAt,
                    exitCode: buildJob.exitCode,
                    totalLines: buildJob.totalLines,
                    logs: newLogs
                }
            });
        }

        // 7. 中止執行中的建置任務
        if (req.method === 'POST' && pathname === '/api/build/cancel') {
            return sendJson(res, 200, { ok: true, ...cancelRemoteBuildJob() });
        }

        return sendJson(res, 404, { ok: false, error: `Not Found: ${pathname}` });
    } catch (err) {
        return sendJson(res, err.statusCode || 500, { ok: false, error: err.message || String(err) });
    }
});

server.listen(PORT, HOST, () => {
    console.log('==================================================================');
    console.log('  🤖 LZHCard 遠端中控安全橋接伺服器已啟動');
    console.log(`  本機監聽   : http://${HOST}:${PORT}`);
    console.log(`  配對密鑰檔 : ${SECRET_FILE}`);
    console.log(`  配對密鑰   : ${BRIDGE_SECRET.token}`);
    const conn = getAgyConnection();
    console.log(`  Antigravity: ${conn.configured ? '已載入連線設定' : '待同步連線設定（建置遙控仍可立即使用）'}`);
    console.log('==================================================================');
});

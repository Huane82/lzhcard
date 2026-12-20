#!/usr/bin/env node
/**
 * LZHCard v16.5.0 — 本機遠端中控安全橋接伺服器 (scripts/remote-bridge.mjs)
 * - 僅監聽 127.0.0.1:48620，搭配 Tailscale Funnel / Serve 提供 HTTPS 加密連線
 * - 雙重安全防護：32 碼本機配對密鑰（timingSafeEqual）＋ 嚴格白名單 API（無任意指令執行）
 * - 三軌 AI 引擎（預設官方 agy CLI 免 API Key 單一持久對話）：
 *   1) 官方 Antigravity CLI (agy) stream-json 長駐雙向引擎（100% 同對話、共用 Antigravity 會員額度、免 API Key、支援終端機接手）
 *   2) 單一持久化直連 AI 對話引擎（@google/genai Interactions API，可選填 Gemini API Key）
 *   3) 既有 Antigravity 桌面端對話自動工作串歸併（徹底隱藏 [延續] 與系統摘要前綴＋完整解析 ask_question 互動題目與待答狀態）
 * - 電腦端獨立測試軟體（Electron Test Studio）遠端啟停、即時影格串流、觸控／鍵盤指令轉發與 AI 實測截圖時間軸
 * - 支援遠端觸發三端建置（build-and-upload-drive.ps1）並即時串流終端機日誌
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';
import {
    getDirectEngineStatus,
    saveDirectApiKey,
    isDirectThreadId,
    listDirectThreadsRaw,
    formatDirectThreadSummary,
    getDirectThreadDetail,
    createDirectThread,
    appendDirectMessage,
    answerDirectQuestion,
    updateDirectThreadMeta,
    deleteDirectThread
} from './direct-ai-engine.mjs';
import {
    probeAgyCliInfo,
    fetchAgyUsage,
    getAgyCliStatus,
    isCliThreadId,
    listCliThreadsRaw,
    formatCliThreadSummary,
    getCliThreadDetail,
    createCliThread,
    appendCliMessage,
    answerCliQuestion,
    cancelCliTurn,
    updateCliThreadMeta,
    deleteCliThread,
    shutdownAllCliSessions
} from './agy-cli-engine.mjs';
import {
    loadOrCreateMuseSecrets,
    verifyMuseBearerToken,
    verifyEdgeAdminSecret,
    handleMcpJsonRpc,
    syncStateToCloudflareEdge,
    killMuseAccess,
    restoreMuseAccess,
    unblockMuseHandle,
    getMuseStatusForAdmin
} from './muse-mcp-engine.mjs';
import {
    DROP_DIR,
    FILE_RETENTION_DAYS,
    initDropVault,
    getDropState,
    addDropText,
    initDropUpload,
    writeDropUploadChunk,
    completeDropUpload,
    abortDropUpload,
    deleteDropItem,
    clearDropItems,
    runDropCleanup,
    createDropStreamTicket,
    verifyDropStreamTicket,
    streamDropFile,
    readWindowsClipboard,
    writeWindowsClipboard,
    openDropInExplorer
} from './drop-vault.mjs';

const PORT = Number(process.env.LZH_BRIDGE_PORT || 48620);
const TEST_STUDIO_CONTROL_PORT = Number(process.env.LZH_TEST_STUDIO_CONTROL_PORT || 48622);
const HOST = '127.0.0.1';
const PROJECT_DIR = 'D:\\lzhcard';
const SECRET_FILE = path.join(PROJECT_DIR, '.remote-bridge.secret.json');
const AGY_ENV_FILE = path.join(PROJECT_DIR, '.remote-bridge.env.json');
const UPLOADS_DIR = path.join(PROJECT_DIR, '.remote-uploads');
const BUILD_SCRIPT = path.join(PROJECT_DIR, 'scripts', 'build-and-upload-drive.ps1');
const DESKTOP_WIDGET_DIR = path.join(PROJECT_DIR, 'desktop-widget');
const TEST_STUDIO_ENTRY = path.join(DESKTOP_WIDGET_DIR, 'test-studio-main.js');
const BRAIN_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
const MAX_LOG_LINES = 1600;
const ALLOWED_UPLOAD_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf', '.txt', '.md', '.json', '.csv', '.js', '.mjs', '.ts', '.html', '.css', '.sql', '.py', '.ps1', '.xml', '.yml', '.yaml']);
const WORKSPACE_SKIP_NAMES = new Set(['node_modules', '.git', 'dist', 'dist-widget', '.gradle', 'build', 'Pods', '.remote-bridge.secret.json', '.remote-bridge.env.json', '.remote-direct-threads', '.remote-cli-threads', '.muse-bridge.secret.json', '.muse-security-state.json', '.env', '.env.local', '.env.production']);

const ALLOWED_ORIGIN_RE = /^(https:\/\/flashcards-5f514(?:--[a-z0-9-]+)?\.(?:web\.app|firebaseapp\.com)|https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?|capacitor:\/\/localhost)$/i;
const VALID_CONV_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;
const VALID_MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/i;

const MODEL_CATALOG = [
    {
        family: 'gemini-4-neon',
        label: 'Gemini 4 Neon',
        provider: 'Google',
        quotaGroup: 'Gemini Models',
        efforts: ['low', 'medium', 'high', 'xhigh'],
        defaultEffort: 'xhigh',
        recommended: true
    },
    {
        family: 'gemini-4-carbon',
        label: 'Gemini 4 Carbon',
        provider: 'Google',
        quotaGroup: 'Gemini Models',
        efforts: ['low', 'medium', 'high'],
        defaultEffort: 'high'
    },
    {
        family: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen',
        provider: 'Google',
        quotaGroup: 'Gemini Models',
        efforts: ['low', 'medium', 'high', 'xhigh'],
        defaultEffort: 'medium'
    },
    {
        family: 'gemini-pro-orchestrator-neon',
        label: 'Orchestrator Neon',
        provider: 'Google',
        quotaGroup: 'Gemini Models',
        efforts: [],
        defaultEffort: ''
    },
    {
        family: 'gemini-pro-orchestrator',
        label: 'Orchestrator Carbon',
        provider: 'Google',
        quotaGroup: 'Gemini Models',
        efforts: [],
        defaultEffort: ''
    },
    {
        family: 'gemini-pro-orchestrator-argon',
        label: 'Orchestrator Argon',
        provider: 'Google',
        quotaGroup: 'Gemini Models',
        efforts: [],
        defaultEffort: ''
    },
    {
        family: 'claude-opus-5-5',
        label: 'Claude Opus 5.5',
        provider: 'Anthropic',
        quotaGroup: 'Claude and GPT models',
        efforts: ['low', 'medium', 'high'],
        defaultEffort: 'high'
    },
    {
        family: 'claude-sonnet-5-5',
        label: 'Claude Sonnet 5.5',
        provider: 'Anthropic',
        quotaGroup: 'Claude and GPT models',
        efforts: ['low', 'medium', 'high'],
        defaultEffort: 'high'
    }
];

function readJsonNoBom(filePath) {
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim();
    return raw ? JSON.parse(raw) : {};
}

function loadOrCreateSecret() {
    try {
        if (fs.existsSync(SECRET_FILE)) {
            const parsed = readJsonNoBom(SECRET_FILE);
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
            fileCfg = readJsonNoBom(AGY_ENV_FILE) || {};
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

async function listAllConversations(includeArchived = true) {
    const all = [];
    let pageToken = '';
    const seen = new Set();
    for (let page = 0; page < 6; page++) {
        const payload = { pageSize: 100, includeArchived: Boolean(includeArchived) };
        if (pageToken) payload.pageToken = pageToken;
        const data = await callConversationService('ListConversations', payload);
        const batch = Array.isArray(data.conversations) ? data.conversations : [];
        for (const c of batch) {
            if (c && c.id && !seen.has(c.id)) {
                seen.add(c.id);
                all.push(c);
            }
        }
        if (!data.nextPageToken) break;
        pageToken = String(data.nextPageToken);
    }
    return all;
}

function cleanConvTitle(rawTitle) {
    let t = String(rawTitle || '').trim();
    while (/^(?:\[延續\]|【延續】|\[續\]|\[Continued\])\s*/i.test(t)) {
        t = t.replace(/^(?:\[延續\]|【延續】|\[續\]|\[Continued\])\s*/i, '').trim();
    }
    return t || '未命名對話';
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

function cleanUserContent(rawText) {
    let text = String(rawText || '').trim();
    if (!text) return '';
    const reqMatch = text.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
    if (reqMatch && reqMatch[1]) {
        text = reqMatch[1].trim();
    } else {
        text = text
            .replace(/<USER_REQUEST>\s*/gi, '')
            .replace(/\s*<\/USER_REQUEST>/gi, '')
            .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
            .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
            .replace(/<CONTEXT_SUMMARY>[\s\S]*?<\/CONTEXT_SUMMARY>/gi, '[先前記憶上下文摘要]')
            .trim();
    }
    // 剝除自動接續包裝，只保留使用者真正發送的指令內容
    const latestMatch = text.match(/【最新交辦指令】\s*([\s\S]*)$/);
    if (latestMatch && latestMatch[1]) {
        text = latestMatch[1].trim();
    } else if (/^【接續對話任務】/.test(text)) {
        const parts = text.split(/\n{2,}/);
        if (parts.length > 1) text = parts[parts.length - 1].trim();
    }
    return text;
}

function detectContinuationParentId(convId) {
    if (!VALID_CONV_ID_RE.test(String(convId || ''))) return '';
    const logPath = path.join(BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl');
    if (!fs.existsSync(logPath)) return '';
    try {
        const fd = fs.openSync(logPath, 'r');
        const buf = Buffer.alloc(4096);
        const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);
        const head = buf.slice(0, bytesRead).toString('utf8');
        const m = head.match(/【接續對話任務】[\s\S]{0,360}?conversation:\/\/([a-zA-Z0-9_-]{8,80})/);
        if (m && m[1] && m[1] !== convId) return m[1];
    } catch (_) {}
    return '';
}

function summarizeToolCall(tc) {
    if (!tc || typeof tc !== 'object') return null;
    const name = String(tc.name || 'tool');
    const args = tc.args && typeof tc.args === 'object' ? tc.args : {};
    let detail = '';
    const stripQuotes = (v) => String(v || '').replace(/^"|"$/g, '').trim();
    if (name === 'ask_question') detail = '提出互動確認問題';
    else if (args.toolSummary) detail = stripQuotes(args.toolSummary);
    else if (args.focus) detail = stripQuotes(args.focus);
    else if (args.Path) detail = path.basename(stripQuotes(args.Path));
    else if (args.query) detail = stripQuotes(args.query).slice(0, 80);
    else if (args.CommandLine) detail = stripQuotes(args.CommandLine).slice(0, 90);
    else if (args.Role) detail = `${stripQuotes(args.TypeName || '')} · ${stripQuotes(args.Role)}`;
    else if (args.steps) detail = '更新任務進度清單';
    return {
        name,
        detail: detail.slice(0, 120)
    };
}

function parseQuestionsField(rawQuestions) {
    let arr = null;
    if (Array.isArray(rawQuestions)) {
        arr = rawQuestions;
    } else if (typeof rawQuestions === 'string') {
        const trimmed = rawQuestions.trim();
        if (!trimmed || trimmed.includes('<truncated')) return null;
        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) arr = parsed;
        } catch (_) {
            return null;
        }
    }
    if (!Array.isArray(arr) || arr.length === 0) return null;
    const cleaned = [];
    for (const q of arr) {
        if (!q || typeof q !== 'object') continue;
        const text = String(q.question || '').trim();
        const opts = Array.isArray(q.options) ? q.options.map((o) => String(o || '').trim()).filter(Boolean) : [];
        if (!text || opts.length === 0) continue;
        cleaned.push({
            question: text,
            is_multi_select: Boolean(q.is_multi_select),
            options: opts
        });
    }
    return cleaned.length > 0 ? cleaned : null;
}

function loadFullTranscriptSteps(convId, neededSteps) {
    const map = new Map();
    if (!neededSteps || neededSteps.size === 0) return map;
    const fullPath = path.join(BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript_full.jsonl');
    if (!fs.existsSync(fullPath)) return map;
    try {
        const raw = fs.readFileSync(fullPath, 'utf8');
        const lines = raw.split(/\r?\n/);
        for (const line of lines) {
            if (!line) continue;
            const idxMatch = line.match(/"step_index"\s*:\s*(\d+)/);
            if (!idxMatch) continue;
            const idx = Number(idxMatch[1]);
            if (!neededSteps.has(idx)) continue;
            try {
                const parsed = JSON.parse(line);
                if (parsed) map.set(idx, parsed);
            } catch (_) {}
            if (map.size >= neededSteps.size) break;
        }
    } catch (_) {}
    return map;
}

function listConversationArtifacts(convId) {
    if (!VALID_CONV_ID_RE.test(String(convId || ''))) return [];
    const convDir = path.join(BRAIN_DIR, convId);
    if (!fs.existsSync(convDir)) return [];
    const items = [];
    const allowedExt = new Set(['.md', '.png', '.jpg', '.jpeg', '.webp']);

    function pushFile(fullPath, relPath, category) {
        try {
            const st = fs.statSync(fullPath);
            if (!st.isFile() || st.size <= 0) return;
            const ext = path.extname(fullPath).toLowerCase();
            if (!allowedExt.has(ext)) return;
            items.push({
                convId,
                name: path.basename(fullPath),
                relPath: relPath.replace(/\\/g, '/'),
                kind: ext === '.md' ? 'markdown' : 'image',
                category,
                sizeKb: Number((st.size / 1024).toFixed(1)),
                mtime: st.mtime.toISOString(),
                mtimeMs: st.mtimeMs
            });
        } catch (_) {}
    }

    try {
        for (const entry of fs.readdirSync(convDir, { withFileTypes: true })) {
            if (entry.name.startsWith('.') && entry.name !== '.user_uploaded') continue;
            if (entry.isFile()) {
                pushFile(path.join(convDir, entry.name), entry.name, 'artifact');
            }
        }
        const evDir = path.join(convDir, 'browser_evidence');
        if (fs.existsSync(evDir)) {
            for (const sub of fs.readdirSync(evDir, { withFileTypes: true })) {
                if (!sub.isDirectory()) continue;
                const subDir = path.join(evDir, sub.name);
                for (const f of fs.readdirSync(subDir, { withFileTypes: true })) {
                    if (f.isFile()) {
                        pushFile(path.join(subDir, f.name), `browser_evidence/${sub.name}/${f.name}`, 'screenshot');
                    }
                }
            }
        }
        const upDir = path.join(convDir, '.user_uploaded');
        if (fs.existsSync(upDir)) {
            for (const f of fs.readdirSync(upDir, { withFileTypes: true })) {
                if (f.isFile()) {
                    pushFile(path.join(upDir, f.name), `.user_uploaded/${f.name}`, 'upload');
                }
            }
        }
    } catch (_) {}

    items.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return items.slice(0, 60).map(({ mtimeMs, ...rest }) => rest);
}

function listRecentBrowserEvidence(limit = 40) {
    const out = [];
    try {
        if (!fs.existsSync(BRAIN_DIR)) return out;
        const dirs = fs.readdirSync(BRAIN_DIR, { withFileTypes: true })
            .filter((d) => d.isDirectory() && VALID_CONV_ID_RE.test(d.name))
            .map((d) => {
                const evDir = path.join(BRAIN_DIR, d.name, 'browser_evidence');
                let mtimeMs = 0;
                try { if (fs.existsSync(evDir)) mtimeMs = fs.statSync(evDir).mtimeMs; } catch (_) {}
                return { convId: d.name, evDir, mtimeMs };
            })
            .filter((x) => x.mtimeMs > 0)
            .sort((a, b) => b.mtimeMs - a.mtimeMs)
            .slice(0, 8);

        for (const d of dirs) {
            for (const sub of fs.readdirSync(d.evDir, { withFileTypes: true })) {
                if (!sub.isDirectory()) continue;
                const subDir = path.join(d.evDir, sub.name);
                for (const f of fs.readdirSync(subDir, { withFileTypes: true })) {
                    if (!f.isFile()) continue;
                    const ext = path.extname(f.name).toLowerCase();
                    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) continue;
                    const full = path.join(subDir, f.name);
                    try {
                        const st = fs.statSync(full);
                        out.push({
                            convId: d.convId,
                            subagent: sub.name,
                            name: f.name,
                            relPath: `browser_evidence/${sub.name}/${f.name}`,
                            sizeKb: Number((st.size / 1024).toFixed(1)),
                            mtime: st.mtime.toISOString(),
                            mtimeMs: st.mtimeMs
                        });
                    } catch (_) {}
                }
            }
        }
    } catch (_) {}
    out.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return out.slice(0, limit).map(({ mtimeMs, ...rest }) => rest);
}

function resolveSafeArtifactPath(convId, relPath) {
    if (!VALID_CONV_ID_RE.test(String(convId || ''))) return null;
    const cleanRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) return null;
    const convRoot = path.resolve(BRAIN_DIR, convId);
    const full = path.resolve(convRoot, cleanRel);
    if (!full.startsWith(convRoot + path.sep)) return null;
    if (cleanRel.startsWith('.system_generated/')) return null;
    const ext = path.extname(full).toLowerCase();
    if (!['.md', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return null;
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    return { full, ext };
}

const QUOTA_ERR_RE = /(resource_exhausted|quota|429|rate[_\s-]?limit|limit\s+reached|credit|usage\s+limit|exceeded)/i;
const CAPACITY_ERR_RE = /(503|no\s+capacity|unavailable|overloaded|high\s+demand|slow\s+mode|throttl|busy)/i;

function pickFallbackModel(affectedModel) {
    const low = String(affectedModel || '').toLowerCase();
    if (low.includes('claude-opus')) {
        return { family: 'gemini-4-neon', effort: 'high', modelId: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' };
    }
    if (low.includes('claude-sonnet')) {
        return { family: 'gemini-4-neon', effort: 'medium', modelId: 'gemini-4-neon-medium', label: 'Gemini 4 Neon (Medium)' };
    }
    if (low.includes('neon-xhigh') || low.includes('neon-high') || low.includes('carbon')) {
        return { family: 'gemini-4-hydrogen', effort: 'medium', modelId: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen (Medium)' };
    }
    if (low.includes('neon')) {
        return { family: 'claude-sonnet-5-5', effort: 'medium', modelId: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)' };
    }
    return { family: 'flash', effort: '', modelId: 'flash', label: 'Auto Flash' };
}

function readConversationTranscript(convId, opts = {}) {
    const empty = {
        messages: [],
        totalTurns: 0,
        hasMore: false,
        oldestStepIndex: null,
        lastModel: '',
        pendingQuestion: null,
        health: { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 }
    };
    if (!VALID_CONV_ID_RE.test(String(convId || ''))) return empty;
    const logPath = path.join(BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl');
    if (!fs.existsSync(logPath)) return empty;

    const limit = Math.max(10, Math.min(200, Number(opts.limit) || 50));
    const beforeStep = opts.before !== undefined && opts.before !== null && opts.before !== ''
        ? Number(opts.before)
        : null;

    try {
        const raw = fs.readFileSync(logPath, 'utf8');
        const lines = raw.split(/\r?\n/).filter(Boolean);
        const entries = [];
        for (let i = 0; i < lines.length; i++) {
            try {
                const parsed = JSON.parse(lines[i]);
                if (parsed && typeof parsed === 'object') entries.push(parsed);
            } catch (_) {}
        }

        // 找出需要還原完整內容或完整 ask_question JSON 的步驟
        const neededFullSteps = new Set();
        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            const sIdx = Number.isFinite(Number(e.step_index)) ? Number(e.step_index) : i;
            if (Array.isArray(e.truncated_fields) && e.truncated_fields.includes('content')) {
                neededFullSteps.add(sIdx);
            }
            if (Array.isArray(e.tool_calls)) {
                const askTc = e.tool_calls.find((tc) => tc && tc.name === 'ask_question');
                if (askTc && !parseQuestionsField(askTc.args?.questions)) {
                    neededFullSteps.add(sIdx);
                }
            }
        }
        const fullStepsMap = neededFullSteps.size > 0 ? loadFullTranscriptSteps(convId, neededFullSteps) : new Map();

        const parsedTurns = [];
        let lastModel = '';
        let lastEventTsMs = 0;
        const recentErrorEvents = [];
        let pendingTools = [];
        let pendingThinking = [];
        let pendingModel = '';
        let pendingTs = '';
        let pendingStep = 0;
        let lastQuestionTurn = null;

        const flushActivity = () => {
            if (pendingTools.length === 0 && pendingThinking.length === 0) return;
            parsedTurns.push({
                stepIndex: pendingStep,
                convId,
                role: 'assistant',
                kind: 'activity',
                text: '',
                thinking: pendingThinking.join('\n\n').slice(0, 3000),
                toolCalls: pendingTools.slice(0, 30),
                model: pendingModel,
                timestamp: pendingTs
            });
            pendingTools = [];
            pendingThinking = [];
            pendingModel = '';
            pendingTs = '';
        };

        const tailThreshold = Math.max(0, entries.length - 40);

        for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            const stepIndex = Number.isFinite(Number(entry.step_index)) ? Number(entry.step_index) : i;
            const source = String(entry.source || '').toUpperCase();
            const type = String(entry.type || entry.role || entry.kind || '').toUpperCase();
            const ts = entry.created_at || entry.timestamp || entry.createdAt || entry.time || '';
            const tsMs = ts ? Date.parse(ts) : 0;
            if (Number.isFinite(tsMs) && tsMs > lastEventTsMs) lastEventTsMs = tsMs;

            // 若上一則為未回答的 ask_question，檢查此步是否為其回答（GENERIC 含 A1:）
            if (lastQuestionTurn && lastQuestionTurn.questionCard && lastQuestionTurn.questionCard.status === 'pending') {
                if (type === 'GENERIC' && typeof entry.content === 'string' && /(?:^|\n)A1:\s*/.test(entry.content)) {
                    const fullEntry = fullStepsMap.get(stepIndex);
                    const ansRaw = String((fullEntry && typeof fullEntry.content === 'string' ? fullEntry.content : entry.content) || '');
                    const aLines = ansRaw.split(/\r?\n/).filter((l) => /^A\d+:\s*/.test(l.trim()));
                    lastQuestionTurn.questionCard.status = 'answered';
                    lastQuestionTurn.questionCard.answersText = aLines.join('\n') || ansRaw.slice(0, 800);
                    lastQuestionTurn = null;
                    continue;
                }
                if (type === 'USER_INPUT' || source === 'USER_EXPLICIT') {
                    lastQuestionTurn.questionCard.status = 'answered';
                    lastQuestionTurn = null;
                }
            }

            // 1. User explicit message
            if (type === 'USER_INPUT' || source === 'USER_EXPLICIT' || type === 'USER') {
                flushActivity();
                const fullEntry = fullStepsMap.get(stepIndex);
                let content = fullEntry && typeof fullEntry.content === 'string'
                    ? fullEntry.content
                    : (typeof entry.content === 'string'
                        ? entry.content
                        : (Array.isArray(entry.content) ? extractTextFromParts(entry.content) : String(entry.text || '')));
                const cleaned = cleanUserContent(content);
                const mediaFiles = Array.isArray(entry.media)
                    ? entry.media
                        .map((m) => String(m?.uri || ''))
                        .filter(Boolean)
                        .map((uri) => {
                            const idx = uri.indexOf('.user_uploaded/');
                            return idx >= 0 ? uri.slice(idx) : path.basename(uri);
                        })
                    : [];
                if (!cleaned && mediaFiles.length === 0) continue;
                parsedTurns.push({
                    stepIndex,
                    convId,
                    role: 'user',
                    kind: 'message',
                    text: cleaned,
                    media: mediaFiles,
                    timestamp: ts
                });
                continue;
            }

            // 2. Assistant Planner Response
            if (type === 'PLANNER_RESPONSE' || (source === 'MODEL' && type !== 'GENERIC')) {
                const modelName = String(entry.model || '');
                if (modelName) lastModel = modelName;
                const thinking = String(entry.thinking || '').trim();
                const toolCallsRaw = Array.isArray(entry.tool_calls) ? entry.tool_calls : [];
                const toolCalls = toolCallsRaw.map(summarizeToolCall).filter(Boolean);
                const fullEntry = fullStepsMap.get(stepIndex);
                const rawReply = fullEntry && typeof fullEntry.content === 'string'
                    ? fullEntry.content
                    : (typeof entry.content === 'string'
                        ? entry.content
                        : (Array.isArray(entry.content) ? extractTextFromParts(entry.content) : ''));
                const replyText = String(rawReply || '').trim();

                // 檢查是否含 ask_question 工具呼叫
                let questionCard = null;
                const askTc = toolCallsRaw.find((tc) => tc && tc.name === 'ask_question');
                if (askTc) {
                    let parsedQs = parseQuestionsField(askTc.args?.questions);
                    if (!parsedQs && fullEntry && Array.isArray(fullEntry.tool_calls)) {
                        const fullAsk = fullEntry.tool_calls.find((tc) => tc && tc.name === 'ask_question');
                        if (fullAsk) parsedQs = parseQuestionsField(fullAsk.args?.questions);
                    }
                    if (parsedQs && parsedQs.length > 0) {
                        questionCard = {
                            id: `agy_ask_${convId}_${stepIndex}`,
                            stepIndex,
                            convId,
                            status: 'pending',
                            askedAt: ts,
                            questions: parsedQs,
                            answersText: ''
                        };
                    }
                }

                // 若此步產生了後續模型輸出且不是新的 ask_question，則先前的問答已結束
                if (lastQuestionTurn && !questionCard && (replyText || toolCalls.length > 0)) {
                    lastQuestionTurn.questionCard.status = 'answered';
                    lastQuestionTurn = null;
                }

                if (replyText || questionCard) {
                    const mergedThinking = [...pendingThinking, ...(thinking ? [thinking] : [])].join('\n\n').trim();
                    const mergedTools = [...pendingTools, ...toolCalls];
                    pendingTools = [];
                    pendingThinking = [];
                    pendingModel = '';
                    pendingTs = '';
                    const turnObj = {
                        stepIndex,
                        convId,
                        role: 'assistant',
                        kind: 'reply',
                        text: replyText || (questionCard ? '請確認以下問題：' : ''),
                        thinking: mergedThinking.slice(0, 4000),
                        toolCalls: mergedTools.slice(0, 40),
                        questionCard,
                        model: modelName || lastModel,
                        tokens: {
                            input: Number(entry.input_tokens) || 0,
                            cached: Number(entry.cache_read_tokens) || 0,
                            output: Number(entry.output_tokens) || 0
                        },
                        timestamp: ts
                    };
                    parsedTurns.push(turnObj);
                    if (questionCard) lastQuestionTurn = turnObj;
                } else if (thinking || toolCalls.length > 0) {
                    if (!pendingTs) {
                        pendingTs = ts;
                        pendingStep = stepIndex;
                    }
                    if (modelName) pendingModel = modelName;
                    if (thinking) pendingThinking.push(thinking);
                    if (toolCalls.length > 0) pendingTools.push(...toolCalls);
                }
                continue;
            }

            // 3. System / API error notices
            if (type === 'ERROR_MESSAGE' && entry.error) {
                const errStr = String(entry.error || '').trim();
                const isRecentByIdx = i >= tailThreshold;
                const isRecentByTime = Number.isFinite(tsMs) && (Date.now() - tsMs) <= 15 * 60 * 1000;
                if (errStr && (isRecentByIdx || isRecentByTime)) {
                    recentErrorEvents.push({
                        stepIndex,
                        ts,
                        tsMs,
                        text: errStr,
                        isQuota: QUOTA_ERR_RE.test(errStr),
                        isCapacity: CAPACITY_ERR_RE.test(errStr)
                    });
                }
                if (errStr && !errStr.includes('attempt 1') && !errStr.includes('attempt 2')) {
                    parsedTurns.push({
                        stepIndex,
                        convId,
                        role: 'system',
                        kind: 'error',
                        text: errStr.slice(0, 400),
                        timestamp: ts
                    });
                }
            }
        }
        flushActivity();

        const pendingQuestion = (lastQuestionTurn && lastQuestionTurn.questionCard && lastQuestionTurn.questionCard.status === 'pending')
            ? lastQuestionTurn.questionCard
            : null;

        const quotaHits = recentErrorEvents.filter((e) => e.isQuota);
        const capHits = recentErrorEvents.filter((e) => e.isCapacity);
        const latestErr = quotaHits[quotaHits.length - 1] || capHits[capHits.length - 1] || recentErrorEvents[recentErrorEvents.length - 1] || null;
        let affectedModel = lastModel;
        if (latestErr && latestErr.text) {
            const mMatch = latestErr.text.match(/model\s+([a-z0-9._-]+)/i);
            if (mMatch && mMatch[1]) affectedModel = mMatch[1];
        }
        const isQuota = quotaHits.length > 0;
        const isCongested = capHits.length >= 2 || (capHits.length >= 1 && latestErr && Number.isFinite(latestErr.tsMs) && (Date.now() - latestErr.tsMs) <= 10 * 60 * 1000);
        const health = {
            level: isQuota ? 'quota' : (isCongested ? 'slow' : 'ok'),
            quotaExhausted: isQuota,
            congested: isCongested,
            retryCount: recentErrorEvents.length,
            affectedModel: affectedModel || '',
            lastErrorAt: latestErr ? latestErr.ts : '',
            lastErrorText: latestErr ? latestErr.text.slice(0, 260) : '',
            lastEventAgeSec: lastEventTsMs > 0 ? Math.max(0, Math.round((Date.now() - lastEventTsMs) / 1000)) : 0,
            suggestedFallback: (isQuota || isCongested) ? pickFallbackModel(affectedModel) : null
        };

        const totalTurns = parsedTurns.length;
        let filtered = parsedTurns;
        if (Number.isFinite(beforeStep)) {
            filtered = parsedTurns.filter((t) => t.stepIndex < beforeStep);
        }
        const hasMore = filtered.length > limit;
        const pageSlice = filtered.slice(-limit).map((m) => ({
            ...m,
            text: m.text && m.text.length > 12000 ? `${m.text.slice(0, 12000)}\n\n…（過長內容已節錄）` : (m.text || '')
        }));

        return {
            messages: pageSlice,
            totalTurns,
            hasMore,
            oldestStepIndex: pageSlice.length > 0 ? pageSlice[0].stepIndex : null,
            lastModel,
            pendingQuestion,
            health
        };
    } catch (_) {
        return empty;
    }
}

// ============================================================================
// Antigravity 工作串自動歸併（將由同一個原對話延伸出的鏈收合成單一連續工作串，徹底隱藏 [延續]）
// ============================================================================
function buildCoalescedAntigravityGroups(rawFormattedList) {
    const byId = new Map();
    for (const item of rawFormattedList) byId.set(item.id, item);

    const parentMap = new Map();
    for (const item of rawFormattedList) {
        const pid = detectContinuationParentId(item.id);
        if (pid && byId.has(pid)) {
            parentMap.set(item.id, pid);
        }
    }

    const findRoot = (id) => {
        let cur = id;
        const seen = new Set([cur]);
        while (parentMap.has(cur)) {
            const p = parentMap.get(cur);
            if (!p || seen.has(p)) break;
            seen.add(p);
            cur = p;
        }
        return cur;
    };

    const groups = new Map();
    for (const item of rawFormattedList) {
        const rootId = findRoot(item.id);
        if (!groups.has(rootId)) groups.set(rootId, []);
        groups.get(rootId).push(item);
    }

    const coalesced = [];
    for (const [rootId, members] of groups.entries()) {
        // 依建立時間由舊到新排序，最後一筆即為目前最新節點
        members.sort((a, b) => String(a.createTime || a.updateTime || '').localeCompare(String(b.createTime || b.updateTime || '')));
        const rootItem = byId.get(rootId) || members[0];
        const latestItem = members[members.length - 1];
        const chainIds = members.map((m) => m.id);
        const latestSnap = readConversationTranscript(latestItem.id, { limit: 15 });
        const hasPending = Boolean(latestSnap.pendingQuestion);

        coalesced.push({
            id: rootId,
            activeConvId: latestItem.id,
            chainIds,
            mergedCount: chainIds.length,
            engine: 'antigravity',
            title: cleanConvTitle(rootItem.title || latestItem.title),
            summary: latestItem.summary || rootItem.summary || '',
            runState: hasPending ? 'RUN_STATE_WAITING_USER' : (latestItem.runState || 'RUN_STATE_IDLE'),
            updateTime: latestItem.updateTime || rootItem.updateTime || '',
            createTime: rootItem.createTime || latestItem.createTime || '',
            pinned: members.some((m) => m.pinned),
            starred: members.some((m) => m.starred),
            archived: members.every((m) => m.archived),
            tags: Array.from(new Set(members.flatMap((m) => Array.isArray(m.tags) ? m.tags : []))).filter((t) => t !== 'continued'),
            hasTranscript: members.some((m) => m.hasTranscript),
            lastModel: latestSnap.lastModel || '',
            hasPendingQuestion: hasPending,
            pendingQuestionCount: hasPending ? latestSnap.pendingQuestion.questions.length : 0
        });
    }
    return coalesced;
}

function readCoalescedAntigravityDetail(group, opts = {}) {
    const chainIds = Array.isArray(group.chainIds) && group.chainIds.length > 0 ? group.chainIds : [group.id];
    const limit = Math.max(15, Math.min(180, Number(opts.limit) || 60));
    const before = opts.before !== undefined && opts.before !== null && opts.before !== '' ? Number(opts.before) : null;

    const mergedMsgs = [];
    let seq = 1;
    let lastModel = '';
    let latestHealth = { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 };
    let pendingQuestion = null;
    const allArtifacts = [];

    for (let idx = 0; idx < chainIds.length; idx++) {
        const cid = chainIds[idx];
        const snap = readConversationTranscript(cid, { limit: 200 });
        if (snap.lastModel) lastModel = snap.lastModel;
        if (idx === chainIds.length - 1) {
            latestHealth = snap.health || latestHealth;
            pendingQuestion = snap.pendingQuestion || null;
        }
        for (const m of snap.messages) {
            // 若歷史節點有未標記結案的問答卡，但鏈上已經有後續節點，視為已結案
            const qCard = m.questionCard ? {
                ...m.questionCard,
                status: idx < chainIds.length - 1 ? 'answered' : m.questionCard.status
            } : null;
            mergedMsgs.push({
                ...m,
                stepIndex: seq++,
                origStepIndex: m.stepIndex,
                questionCard: qCard
            });
        }
        allArtifacts.push(...listConversationArtifacts(cid));
    }

    allArtifacts.sort((a, b) => String(b.mtime || '').localeCompare(String(a.mtime || '')));

    let filtered = mergedMsgs;
    if (Number.isFinite(before)) {
        filtered = mergedMsgs.filter((m) => m.stepIndex < before);
    }
    const hasMore = filtered.length > limit;
    const slice = filtered.slice(-limit);

    return {
        messages: slice,
        totalTurns: mergedMsgs.length,
        hasMore,
        oldestStepIndex: slice.length > 0 ? slice[0].stepIndex : null,
        lastModel,
        pendingQuestion,
        artifacts: allArtifacts.slice(0, 60),
        health: latestHealth
    };
}

function listSafeWorkspaceTree(relDirInput) {
    const cleanRel = String(relDirInput || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (cleanRel.includes('..') || cleanRel.includes('\0')) {
        throw Object.assign(new Error('路徑不合法'), { statusCode: 400 });
    }
    const rootResolved = path.resolve(PROJECT_DIR);
    const targetFull = cleanRel ? path.resolve(rootResolved, cleanRel) : rootResolved;
    if (targetFull !== rootResolved && !targetFull.startsWith(rootResolved + path.sep)) {
        throw Object.assign(new Error('禁止讀取專案目錄以外的路徑'), { statusCode: 403 });
    }
    if (!fs.existsSync(targetFull) || !fs.statSync(targetFull).isDirectory()) {
        throw Object.assign(new Error('指定的資料夾不存在'), { statusCode: 404 });
    }
    const entries = [];
    for (const dirent of fs.readdirSync(targetFull, { withFileTypes: true })) {
        if (WORKSPACE_SKIP_NAMES.has(dirent.name)) continue;
        if (dirent.name.startsWith('.env')) continue;
        const relPath = cleanRel ? `${cleanRel}/${dirent.name}` : dirent.name;
        const full = path.join(targetFull, dirent.name);
        if (dirent.isDirectory()) {
            entries.push({ name: dirent.name, relPath, kind: 'dir', sizeKb: 0 });
        } else if (dirent.isFile()) {
            let sizeKb = 0;
            try { sizeKb = Number((fs.statSync(full).size / 1024).toFixed(1)); } catch (_) {}
            entries.push({ name: dirent.name, relPath, kind: 'file', sizeKb });
        }
    }
    entries.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
        return a.name.localeCompare(b.name);
    });
    const parentDir = cleanRel ? cleanRel.split('/').slice(0, -1).join('/') : null;
    return { dir: cleanRel, parentDir, root: PROJECT_DIR, entries: entries.slice(0, 140) };
}

function formatAttachmentContextBlock(attachments) {
    if (!Array.isArray(attachments) || attachments.length === 0) return '';
    const lines = [];
    const typeLabels = {
        file: '檔案',
        upload: '已上傳檔案',
        folder: '資料夾',
        mention: '提及參照',
        action: '快捷指令',
        browser: '瀏覽器網址',
        drive: 'Google Drive'
    };
    for (const att of attachments.slice(0, 20)) {
        if (!att || typeof att !== 'object') continue;
        const kind = typeLabels[String(att.type || '').toLowerCase()] || '附加項目';
        const label = String(att.label || '').trim().slice(0, 120);
        const value = String(att.value || '').trim().slice(0, 500);
        if (!label && !value) continue;
        lines.push(`- [${kind}] ${label}${value && value !== label ? ` → ${value}` : ''}`);
    }
    return lines.length > 0 ? `【附加檔案與工作區上下文】\n${lines.join('\n')}\n\n` : '';
}

function buildContinuationPrompt(sourceConvId, sourceTitle, userPrompt) {
    const snap = readConversationTranscript(sourceConvId, { limit: 6 });
    const recentLines = snap.messages
        .filter((m) => m.text && (m.role === 'user' || m.kind === 'reply'))
        .slice(-4)
        .map((m) => `${m.role === 'user' ? '使用者' : 'Antigravity'}：${m.text.replace(/\s+/g, ' ').slice(0, 260)}`);

    return [
        `【接續對話任務】請承接先前的對話「${cleanConvTitle(sourceTitle) || sourceConvId}」（conversation://${sourceConvId}）繼續處理。`,
        `如有需要完整脈絡，可讀取：C:\\Users\\tomli\\.gemini\\antigravity\\brain\\${sourceConvId}\\.system_generated\\logs\\transcript.jsonl`,
        recentLines.length ? `\n【最近對話精華摘要】\n${recentLines.join('\n')}` : '',
        `\n【最新交辦指令】\n${userPrompt}`
    ].filter(Boolean).join('\n');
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
// 電腦端獨立「LZHCard 測試啟動器軟體（Electron Test Studio）」橋接管理
// ============================================================================
let testStudioProc = null;

async function fetchTestStudioLocal(subPath, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Number(options.timeoutMs) || 3500);
    try {
        const res = await fetch(`http://127.0.0.1:${TEST_STUDIO_CONTROL_PORT}${subPath}`, {
            method: options.method || 'GET',
            headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
            body: options.body ? JSON.stringify(options.body) : undefined,
            signal: controller.signal
        });
        if (options.rawBuffer) {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const ab = await res.arrayBuffer();
            return {
                buf: Buffer.from(ab),
                contentType: res.headers.get('content-type') || 'image/jpeg',
                headers: res.headers
            };
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
    } finally {
        clearTimeout(timer);
    }
}

async function getTestStudioStatus() {
    try {
        const data = await fetchTestStudioLocal('/status', { timeoutMs: 1400 });
        return { running: true, ...data };
    } catch (_) {
        return { running: false, entryExists: fs.existsSync(TEST_STUDIO_ENTRY) };
    }
}

async function launchTestStudioSoftware(opts = {}) {
    const current = await getTestStudioStatus();
    if (current.running) {
        if (opts.env || opts.viewport || opts.url) {
            await fetchTestStudioLocal('/input', {
                method: 'POST',
                body: { type: 'configure', env: opts.env, viewport: opts.viewport, url: opts.url }
            }).catch(() => {});
        }
        return await getTestStudioStatus();
    }
    if (!fs.existsSync(TEST_STUDIO_ENTRY)) {
        throw Object.assign(new Error('找不到電腦測試啟動器程式（desktop-widget/test-studio-main.js）'), { statusCode: 404 });
    }
    const electronExe = path.join(DESKTOP_WIDGET_DIR, 'node_modules', 'electron', 'dist', 'electron.exe');
    const args = [TEST_STUDIO_ENTRY];
    if (opts.env === 'staging') args.push('--env=staging');
    if (opts.viewport) args.push(`--viewport=${String(opts.viewport)}`);
    if (opts.url) args.push(`--url=${String(opts.url)}`);

    if (fs.existsSync(electronExe)) {
        testStudioProc = spawn(electronExe, args, {
            cwd: DESKTOP_WIDGET_DIR,
            detached: true,
            stdio: 'ignore',
            env: { ...process.env, LZH_TEST_STUDIO_CONTROL_PORT: String(TEST_STUDIO_CONTROL_PORT) }
        });
    } else {
        testStudioProc = spawn('cmd.exe', ['/c', 'npx', 'electron', ...args], {
            cwd: DESKTOP_WIDGET_DIR,
            detached: true,
            stdio: 'ignore',
            env: { ...process.env, LZH_TEST_STUDIO_CONTROL_PORT: String(TEST_STUDIO_CONTROL_PORT) }
        });
    }
    testStudioProc.unref();

    for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 450));
        const st = await getTestStudioStatus();
        if (st.running) return st;
    }
    return { running: false, starting: true, message: '測試軟體啟動中，請數秒後重新整理狀態' };
}

async function stopTestStudioSoftware() {
    try {
        await fetchTestStudioLocal('/quit', { method: 'POST', timeoutMs: 2000 });
        return { stopped: true };
    } catch (_) {
        if (testStudioProc && testStudioProc.pid) {
            execFile('taskkill.exe', ['/PID', String(testStudioProc.pid), '/T', '/F'], { windowsHide: true }, () => {});
            testStudioProc = null;
            return { stopped: true };
        }
        return { stopped: false };
    }
}

// ============================================================================
// 三端建置背景任務狀態管理
// ============================================================================
let activeBuildProc = null;
let buildJob = {
    id: null,
    status: 'idle',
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
        throw Object.assign(new Error('目前已有建置任務執行中，請等待完成或先中止目前任務。'), { statusCode: 409 });
    }
    const targetEnv = params.targetEnv === 'staging' ? 'staging' : 'prod';
    const plat = params.platforms && typeof params.platforms === 'object' ? params.platforms : {};
    const ios = plat.ios !== false;
    const android = plat.android !== false;
    const windows = plat.windows !== false;
    if (!ios && !android && !windows) {
        throw Object.assign(new Error('請至少勾選一個要輸出的平台（iOS / Android / Windows）'), { statusCode: 400 });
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

    appendBuildLog(`遠端觸發建置任務 [${buildJob.id}] — 目標：${targetEnv === 'prod' ? '正式服（連帶同步測試服）' : '測試服（Staging）'}`);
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
        appendBuildLog(code === 0 ? '[完成] 任務順利完成！' : `[結束] Exit Code: ${code}`, code !== 0);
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
    appendBuildLog(`收到管理員遠端中止指令，正在終止程序樹 (PID ${pid})...`, true);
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
        res.setHeader('Access-Control-Allow-Private-Network', 'true');
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-LZH-Bridge-Token, X-Drop-Offset');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Content-Range, Accept-Ranges, X-LZH-Drop-SHA256');
    res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

function readBodyJson(req, maxBytes = 131072) {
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

function formatConversationItem(c) {
    const id = String(c.id || '');
    const logExists = VALID_CONV_ID_RE.test(id) && fs.existsSync(path.join(BRAIN_DIR, id, '.system_generated', 'logs', 'transcript.jsonl'));
    return {
        id,
        engine: 'antigravity',
        title: cleanConvTitle(c.annotations?.title || c.state?.summary || '未命名對話'),
        summary: c.state?.summary || '',
        runState: c.state?.runState || 'RUN_STATE_IDLE',
        updateTime: c.state?.updateTime || c.metadata?.createTime || '',
        createTime: c.metadata?.createTime || '',
        pinned: Boolean(c.annotations?.pinned),
        starred: Boolean(c.annotations?.starred),
        archived: Boolean(c.annotations?.archived),
        tags: c.annotations?.tags || c.metadata?.tags || [],
        hasTranscript: logExists
    };
}

async function getAllUnifiedConversations(includeArchived = true) {
    const cliItems = listCliThreadsRaw().map(formatCliThreadSummary);
    const directItems = listDirectThreadsRaw().map(formatDirectThreadSummary);
    let agyItems = [];
    try {
        const agyConn = getAgyConnection();
        if (agyConn.configured) {
            const rawList = await listAllConversations(includeArchived);
            agyItems = buildCoalescedAntigravityGroups(rawList.map(formatConversationItem));
        }
    } catch (_) {}
    return [...cliItems, ...directItems, ...agyItems];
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

    // Meta Muse 專用 MCP 端點（由 Cloudflare 獨立中繼 Worker 轉發，或直連 Bearer Token 驗證）
    if (req.method === 'POST' && pathname === '/api/muse/mcp-exec') {
        const edgeSecret = String(req.headers['x-muse-edge-secret'] || '');
        if (!verifyEdgeAdminSecret(edgeSecret)) {
            return sendJson(res, 403, { ok: false, code: 'EDGE_SECRET_INVALID', error: '無效的雲端中繼簽章' });
        }
        try {
            const rpcBody = await readBodyJson(req, 524288);
            const mcpRes = await handleMcpJsonRpc(rpcBody);
            if (mcpRes.status === 202 || mcpRes.body === null) {
                res.writeHead(202);
                res.end();
                return;
            }
            return sendJson(res, mcpRes.status, mcpRes.body);
        } catch (err) {
            return sendJson(res, err.statusCode || 500, {
                jsonrpc: '2.0',
                id: null,
                error: { code: -32603, message: err.message || String(err) }
            });
        }
    }

    if (req.method === 'POST' && pathname === '/mcp') {
        const authRes = verifyMuseBearerToken(req.headers.authorization || '');
        if (!authRes.ok) {
            return sendJson(res, 403, { ok: false, code: authRes.code, error: authRes.error });
        }
        try {
            const rpcBody = await readBodyJson(req, 524288);
            const mcpRes = await handleMcpJsonRpc(rpcBody);
            if (mcpRes.status === 202 || mcpRes.body === null) {
                res.writeHead(202);
                res.end();
                return;
            }
            return sendJson(res, mcpRes.status, mcpRes.body);
        } catch (err) {
            return sendJson(res, err.statusCode || 500, {
                jsonrpc: '2.0',
                id: null,
                error: { code: -32603, message: err.message || String(err) }
            });
        }
    }

    // 跨網無損互傳：短效簽章票券原檔串流／預覽（支援 <img>、<video> Range 206 與 2GB 零記憶體串流下載）
    const dropStreamMatch = pathname.match(/^\/api\/drop\/stream\/([a-zA-Z0-9_-]{4,64})$/);
    if ((req.method === 'GET' || req.method === 'HEAD') && dropStreamMatch) {
        const fileId = dropStreamMatch[1];
        const ticket = urlObj.searchParams.get('ticket') || '';
        const headerToken = String(req.headers['x-lzh-bridge-token'] || '');
        const authed = (headerToken && verifyToken(headerToken)) || verifyDropStreamTicket(fileId, ticket, BRIDGE_SECRET.token);
        if (!authed) {
            return sendJson(res, 401, { ok: false, error: '下載票券無效或已過期，請重新點擊下載' });
        }
        const dl = urlObj.searchParams.get('dl') === '1';
        return streamDropFile(req, res, fileId, { download: dl });
    }

    // 所有 /api/* 端點皆強制核對 32 碼本機配對密鑰
    const token = String(req.headers['x-lzh-bridge-token'] || '');
    if (!verifyToken(token)) {
        return sendJson(res, 401, { ok: false, error: '配對密鑰驗證失敗，請確認已貼上正確的 32 碼本機密鑰' });
    }

    try {
        // 1. 電腦端狀態、agy CLI / Antigravity / 直連引擎 / 測試啟動器健康度與模型清單
        if (req.method === 'GET' && pathname === '/api/status') {
            const [branchRes, dirtyRes, tsStatus, cliInfo, cliUsage] = await Promise.all([
                execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD']),
                execFileAsync('git', ['status', '--porcelain']),
                getTestStudioStatus(),
                probeAgyCliInfo().catch(() => getAgyCliStatus()),
                fetchAgyUsage(false).catch(() => null)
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
            const cliStatus = {
                ...getAgyCliStatus(),
                ...(cliInfo && typeof cliInfo === 'object' ? cliInfo : {}),
                usage: cliUsage
            };
            const startupVbsPath = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'LZHCard-RemoteBridge.vbs');
            const startupEnabled = fs.existsSync(startupVbsPath);
            const agyUnifiedReachable = Boolean(cliStatus.installed || agyReachable);
            return sendJson(res, 200, {
                ok: true,
                hostname: os.hostname(),
                appVersion: getAppVersion(),
                startupEnabled,
                models: MODEL_CATALOG,
                defaultModel: 'gemini-4-neon-xhigh',
                defaultEngine: cliStatus.installed ? 'agy-cli' : 'antigravity',
                git: {
                    branch: branchRes.stdout || 'main',
                    dirtyCount: dirtyLines.length
                },
                agyCli: cliStatus,
                antigravity: {
                    configured: Boolean(cliStatus.installed || agyConn.configured),
                    reachable: agyUnifiedReachable,
                    mode: cliStatus.installed ? 'agy-cli' : (agyReachable ? 'ide-rpc' : 'pending'),
                    ideRpcReachable: agyReachable,
                    updatedAt: agyConn.updatedAt
                },
                directEngine: getDirectEngineStatus(),
                muse: getMuseStatusForAdmin(false),
                quickDrop: (() => {
                    try {
                        const st = getDropState();
                        return { dropDir: st.dropDir, retentionDays: st.retentionDays, ...st.stats };
                    } catch (_) {
                        return { dropDir: DROP_DIR, retentionDays: FILE_RETENTION_DAYS, totalBytes: 0, fileCount: 0, textCount: 0 };
                    }
                })(),
                testStudio: tsStatus,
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

        // 1b. 模型清冊
        if (req.method === 'GET' && pathname === '/api/models') {
            return sendJson(res, 200, { ok: true, models: MODEL_CATALOG, defaultModel: 'gemini-4-neon-xhigh' });
        }

        // 1b-2. 即時查詢官方 agy CLI 真實會員配額（Gemini / Claude 5 小時與週額度）
        if (req.method === 'GET' && pathname === '/api/agy-cli/usage') {
            const force = urlObj.searchParams.get('force') === '1';
            const usage = await fetchAgyUsage(force);
            return sendJson(res, 200, { ok: true, usage, agyCli: getAgyCliStatus() });
        }

        // 1c. 安全寫入直連 AI 引擎 Gemini API Key（只寫不讀明文）
        if (req.method === 'POST' && pathname === '/api/direct-config') {
            const body = await readBodyJson(req);
            const status = saveDirectApiKey(body.geminiApiKey || '');
            return sendJson(res, 200, { ok: true, directEngine: status });
        }

        // 1d. 全局待回答問題清單（供管理員所有分頁頂部提示條即時顯示）
        if (req.method === 'GET' && pathname === '/api/pending-questions') {
            const all = await getAllUnifiedConversations(false);
            const pending = all
                .filter((c) => c.hasPendingQuestion && !c.archived)
                .map((c) => ({
                    id: c.id,
                    engine: c.engine,
                    title: c.title,
                    count: c.pendingQuestionCount || 1,
                    updateTime: c.updateTime
                }));
            return sendJson(res, 200, { ok: true, pending });
        }

        // 2. 列出全部對話（直連單對話 ＋ 已自動歸併之 Antigravity 工作串，零 [延續] 雜訊）
        if (req.method === 'GET' && pathname === '/api/conversations') {
            const includeArchived = urlObj.searchParams.get('includeArchived') !== '0';
            const filter = String(urlObj.searchParams.get('filter') || 'all').toLowerCase();
            const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();

            let list = await getAllUnifiedConversations(includeArchived);

            const counts = {
                all: list.filter((c) => !c.archived).length,
                running: list.filter((c) => c.runState === 'RUN_STATE_RUNNING' || c.hasPendingQuestion).length,
                pinned: list.filter((c) => c.pinned && !c.archived).length,
                starred: list.filter((c) => c.starred && !c.archived).length,
                archived: list.filter((c) => c.archived).length,
                cli: list.filter((c) => c.engine === 'agy-cli' && !c.archived).length,
                direct: list.filter((c) => c.engine === 'direct' && !c.archived).length,
                total: list.length
            };

            if (filter === 'running') list = list.filter((c) => c.runState === 'RUN_STATE_RUNNING' || c.hasPendingQuestion);
            else if (filter === 'cli' || filter === 'agy-cli') list = list.filter((c) => c.engine === 'agy-cli' && !c.archived);
            else if (filter === 'direct') list = list.filter((c) => c.engine === 'direct' && !c.archived);
            else if (filter === 'pinned') list = list.filter((c) => c.pinned && !c.archived);
            else if (filter === 'starred') list = list.filter((c) => c.starred && !c.archived);
            else if (filter === 'archived') list = list.filter((c) => c.archived);
            else list = list.filter((c) => !c.archived);

            if (q) {
                list = list.filter((c) =>
                    c.title.toLowerCase().includes(q)
                    || c.summary.toLowerCase().includes(q)
                    || c.id.toLowerCase().includes(q)
                    || (Array.isArray(c.tags) && c.tags.some((t) => String(t).toLowerCase().includes(q)))
                );
            }

            list.sort((a, b) => {
                if (a.hasPendingQuestion !== b.hasPendingQuestion) return a.hasPendingQuestion ? -1 : 1;
                if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
                return String(b.updateTime || '').localeCompare(String(a.updateTime || ''));
            });

            return sendJson(res, 200, { ok: true, conversations: list, counts });
        }

        // 3. 安全讀取單一對話的 Artifact 文件或圖片
        const artifactMatch = pathname.match(/^\/api\/conversations\/([a-zA-Z0-9_-]{8,80})\/artifact$/);
        if (req.method === 'GET' && artifactMatch) {
            const convId = artifactMatch[1];
            const relPath = urlObj.searchParams.get('path') || '';
            const resolved = resolveSafeArtifactPath(convId, relPath);
            if (!resolved) {
                return sendJson(res, 404, { ok: false, error: '找不到指定的對話檔案或路徑不合法' });
            }
            if (resolved.ext === '.md') {
                const content = fs.readFileSync(resolved.full, 'utf8');
                return sendJson(res, 200, {
                    ok: true,
                    kind: 'markdown',
                    name: path.basename(resolved.full),
                    relPath,
                    content: content.length > 150000 ? `${content.slice(0, 150000)}\n\n…（檔案過長已截斷）` : content
                });
            }
            const mime = resolved.ext === '.png'
                ? 'image/png'
                : (resolved.ext === '.webp' ? 'image/webp' : 'image/jpeg');
            const buf = fs.readFileSync(resolved.full);
            res.writeHead(200, {
                'Content-Type': mime,
                'Content-Length': buf.length,
                'Cache-Control': 'private, max-age=120'
            });
            res.end(buf);
            return;
        }

        // 3b. 同對話追加訊息（agy-cli / 直連 100% 原對話；Antigravity 無縫合併至同工作串且不加 [延續]）
        const msgPostMatch = pathname.match(/^\/api\/conversations\/([a-zA-Z0-9_-]{8,80})\/messages$/);
        if (req.method === 'POST' && msgPostMatch) {
            const convId = msgPostMatch[1];
            const body = await readBodyJson(req, 262144);
            const promptText = String(body.prompt || '').trim();
            if (!promptText) return sendJson(res, 400, { ok: false, error: '請輸入訊息內容' });
            const rawModel = String(body.model || 'gemini-4-neon-xhigh').trim();
            const model = VALID_MODEL_ID_RE.test(rawModel) ? rawModel : 'gemini-4-neon-xhigh';
            const attPrefix = formatAttachmentContextBlock(body.attachments);

            if (isCliThreadId(convId)) {
                const conv = appendCliMessage(convId, { prompt: promptText, model, attachmentPrefix: attPrefix });
                return sendJson(res, 200, { ok: true, usedModel: conv.lastModel || model, conversation: conv, sameThread: true });
            }

            if (isDirectThreadId(convId)) {
                const conv = appendDirectMessage(convId, { prompt: promptText, model, attachmentPrefix: attPrefix });
                return sendJson(res, 200, { ok: true, usedModel: model, conversation: conv, sameThread: true });
            }

            // Antigravity 工作串：找到目前該工作串的最新活躍節點，靜默串接並回傳同一 canonical ID（不顯示 [延續]）
            const allUnified = await getAllUnifiedConversations(true);
            const group = allUnified.find((g) => g.id === convId || (Array.isArray(g.chainIds) && g.chainIds.includes(convId)));
            const targetSourceId = group?.activeConvId || convId;
            const cleanTitle = cleanConvTitle(group?.title || body.title || '');
            const finalPrompt = buildContinuationPrompt(targetSourceId, cleanTitle, `${attPrefix}${promptText}`);
            const conn = getAgyConnection();
            const reqPayload = {
                model,
                tags: ['remote-admin'],
                title: cleanTitle.slice(0, 80),
                prompt: [{ text: finalPrompt }]
            };
            if (conn.projectId) reqPayload.projectId = conn.projectId;
            const created = await callConversationService('CreateConversation', reqPayload);
            const createdConv = created.conversation || created;
            return sendJson(res, 200, {
                ok: true,
                usedModel: model,
                sameThread: true,
                canonicalId: group ? group.id : convId,
                conversation: {
                    ...(group || formatConversationItem(createdConv)),
                    id: group ? group.id : convId,
                    activeConvId: createdConv.id || targetSourceId,
                    title: cleanTitle,
                    runState: 'RUN_STATE_RUNNING'
                }
            });
        }

        // 3c. 提交 ask_question 全部回答（手機面板互動問答卡一鍵送出）
        const ansPostMatch = pathname.match(/^\/api\/conversations\/([a-zA-Z0-9_-]{8,80})\/answer-question$/);
        if (req.method === 'POST' && ansPostMatch) {
            const convId = ansPostMatch[1];
            const body = await readBodyJson(req, 131072);
            const rawModel = String(body.model || 'gemini-4-neon-xhigh').trim();
            const model = VALID_MODEL_ID_RE.test(rawModel) ? rawModel : 'gemini-4-neon-xhigh';

            if (isCliThreadId(convId)) {
                const conv = answerCliQuestion(convId, {
                    answers: body.answers,
                    rawText: body.rawText,
                    model
                });
                return sendJson(res, 200, { ok: true, usedModel: conv.lastModel || model, conversation: conv, sameThread: true });
            }

            if (isDirectThreadId(convId)) {
                const conv = answerDirectQuestion(convId, {
                    answers: body.answers,
                    rawText: body.rawText,
                    model
                });
                return sendJson(res, 200, { ok: true, usedModel: model, conversation: conv, sameThread: true });
            }

            // 格式化問答結果並無縫送回同一 Antigravity 工作串（不加 [延續]）
            const ansLines = [];
            if (Array.isArray(body.answers)) {
                body.answers.forEach((a, idx) => {
                    const picked = Array.isArray(a.selected) ? a.selected.filter(Boolean) : [];
                    const custom = String(a.customText || '').trim();
                    if (custom) picked.push(custom);
                    const qLabel = a.question ? `（${String(a.question).slice(0, 48)}）` : '';
                    ansLines.push(`A${idx + 1}${qLabel}: ${picked.join('、') || '（依推薦方案）'}`);
                });
            }
            const formatted = ansLines.length > 0 ? ansLines.join('\n') : String(body.rawText || '').trim();
            if (!formatted) return sendJson(res, 400, { ok: false, error: '請至少選擇一個選項或輸入回覆' });

            const allUnified = await getAllUnifiedConversations(true);
            const group = allUnified.find((g) => g.id === convId || (Array.isArray(g.chainIds) && g.chainIds.includes(convId)));
            const targetSourceId = group?.activeConvId || convId;
            const cleanTitle = cleanConvTitle(group?.title || '');
            const finalPrompt = buildContinuationPrompt(
                targetSourceId,
                cleanTitle,
                `【管理員面板問答回覆】\n${formatted}\n\n請依上述確認結果立即接著完成先前任務。`
            );
            const conn = getAgyConnection();
            const reqPayload = {
                model,
                tags: ['remote-admin'],
                title: cleanTitle.slice(0, 80),
                prompt: [{ text: finalPrompt }]
            };
            if (conn.projectId) reqPayload.projectId = conn.projectId;
            const created = await callConversationService('CreateConversation', reqPayload);
            const createdConv = created.conversation || created;
            return sendJson(res, 200, {
                ok: true,
                usedModel: model,
                sameThread: true,
                canonicalId: group ? group.id : convId,
                conversation: {
                    ...(group || formatConversationItem(createdConv)),
                    id: group ? group.id : convId,
                    activeConvId: createdConv.id || targetSourceId,
                    title: cleanTitle,
                    runState: 'RUN_STATE_RUNNING',
                    hasPendingQuestion: false
                }
            });
        }

        // 3d. 中斷正在執行的 agy-cli 對話回合
        const cancelPostMatch = pathname.match(/^\/api\/conversations\/([a-zA-Z0-9_-]{8,80})\/cancel$/);
        if (req.method === 'POST' && cancelPostMatch) {
            const convId = cancelPostMatch[1];
            if (isCliThreadId(convId)) {
                const conv = cancelCliTurn(convId);
                return sendJson(res, 200, { ok: true, cancelled: true, conversation: conv });
            }
            return sendJson(res, 400, { ok: false, error: '目前僅支援中斷官方 agy CLI 執行中的對話回合' });
        }

        // 4. 檢視單一對話狀態、完整合併時間軸、ask_question 狀態與 Artifacts 清單
        const convMatch = pathname.match(/^\/api\/conversations\/([a-zA-Z0-9_-]{8,80})$/);
        if (req.method === 'GET' && convMatch) {
            const convId = convMatch[1];
            const limit = Number(urlObj.searchParams.get('limit') || 60);
            const before = urlObj.searchParams.get('before');

            if (isCliThreadId(convId)) {
                const detail = getCliThreadDetail(convId, { limit, before });
                if (!detail) return sendJson(res, 404, { ok: false, error: '找不到此 agy CLI 對話' });
                return sendJson(res, 200, { ok: true, ...detail });
            }

            if (isDirectThreadId(convId)) {
                const detail = getDirectThreadDetail(convId, { limit, before });
                if (!detail) return sendJson(res, 404, { ok: false, error: '找不到此直連對話' });
                return sendJson(res, 200, { ok: true, ...detail });
            }

            const allUnified = await getAllUnifiedConversations(true);
            const group = allUnified.find((g) => g.id === convId || (Array.isArray(g.chainIds) && g.chainIds.includes(convId)));

            if (group) {
                const merged = readCoalescedAntigravityDetail(group, { limit, before });
                const health = { ...(merged.health || { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 }) };
                if (group.runState === 'RUN_STATE_RUNNING' && health.level === 'ok' && (health.lastEventAgeSec || 0) >= 60) {
                    health.level = 'slow';
                    health.congested = true;
                    health.waitingLong = true;
                    health.suggestedFallback = pickFallbackModel(merged.lastModel);
                }
                return sendJson(res, 200, {
                    ok: true,
                    conversation: {
                        ...group,
                        lastModel: merged.lastModel || group.lastModel,
                        hasPendingQuestion: Boolean(merged.pendingQuestion)
                    },
                    messages: merged.messages,
                    totalTurns: merged.totalTurns,
                    hasMore: merged.hasMore,
                    oldestStepIndex: merged.oldestStepIndex,
                    artifacts: merged.artifacts,
                    pendingQuestion: merged.pendingQuestion,
                    health
                });
            }

            let meta = null;
            try {
                const resMeta = await callConversationService('GetConversation', { conversationId: convId });
                meta = resMeta.conversation || resMeta;
            } catch (_) {}
            const transcript = readConversationTranscript(convId, { limit, before });
            const artifacts = listConversationArtifacts(convId);
            return sendJson(res, 200, {
                ok: true,
                conversation: meta ? {
                    ...formatConversationItem(meta),
                    lastModel: transcript.lastModel,
                    hasPendingQuestion: Boolean(transcript.pendingQuestion)
                } : {
                    id: convId,
                    engine: 'antigravity',
                    title: '本機對話',
                    runState: transcript.pendingQuestion ? 'RUN_STATE_WAITING_USER' : 'RUN_STATE_IDLE',
                    lastModel: transcript.lastModel,
                    hasPendingQuestion: Boolean(transcript.pendingQuestion)
                },
                messages: transcript.messages,
                totalTurns: transcript.totalTurns,
                hasMore: transcript.hasMore,
                oldestStepIndex: transcript.oldestStepIndex,
                artifacts,
                pendingQuestion: transcript.pendingQuestion,
                health: transcript.health
            });
        }

        // 5. 更新對話註記（改名 / 釘選 / 星號 / 封存 / 標籤）
        if (req.method === 'PATCH' && convMatch) {
            const convId = convMatch[1];
            const body = await readBodyJson(req);
            if (isCliThreadId(convId)) {
                const conv = updateCliThreadMeta(convId, body);
                return sendJson(res, 200, { ok: true, conversation: conv });
            }
            if (isDirectThreadId(convId)) {
                const conv = updateDirectThreadMeta(convId, body);
                return sendJson(res, 200, { ok: true, conversation: conv });
            }
            const annotations = {};
            if (typeof body.title === 'string') annotations.title = cleanConvTitle(body.title).slice(0, 120);
            if (typeof body.pinned === 'boolean') annotations.pinned = body.pinned;
            if (typeof body.starred === 'boolean') annotations.starred = body.starred;
            if (typeof body.archived === 'boolean') annotations.archived = body.archived;
            if (Array.isArray(body.tags)) annotations.tags = body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12);

            if (Object.keys(annotations).length === 0) {
                return sendJson(res, 400, { ok: false, error: '未提供要更新的對話屬性' });
            }
            const updated = await callConversationService('UpdateConversation', {
                conversationId: convId,
                annotations
            });
            const conv = updated.conversation || updated;
            return sendJson(res, 200, { ok: true, conversation: formatConversationItem(conv) });
        }

        // 6. 永久刪除對話
        if (req.method === 'DELETE' && convMatch) {
            const convId = convMatch[1];
            if (isCliThreadId(convId)) {
                return sendJson(res, 200, { ok: true, ...deleteCliThread(convId) });
            }
            if (isDirectThreadId(convId)) {
                return sendJson(res, 200, { ok: true, ...deleteDirectThread(convId) });
            }
            const allUnified = await getAllUnifiedConversations(true);
            const group = allUnified.find((g) => g.id === convId);
            const idsToDelete = (group && Array.isArray(group.chainIds) && group.chainIds.length > 0) ? group.chainIds : [convId];
            for (const cid of idsToDelete) {
                await callConversationService('DeleteConversation', { conversationId: cid }).catch(() => {});
            }
            return sendJson(res, 200, { ok: true, deletedId: convId, deletedCount: idsToDelete.length });
        }

        // 7. 建立全新對話（預設 engine: 'agy-cli' 官方免 API Key 單對話；可選 'direct' 或 'antigravity'）
        if (req.method === 'POST' && pathname === '/api/conversations') {
            const body = await readBodyJson(req, 262144);
            const promptText = String(body.prompt || '').trim();
            if (!promptText) {
                return sendJson(res, 400, { ok: false, error: '請輸入訊息或指令' });
            }
            const rawModel = String(body.model || 'gemini-4-neon-xhigh').trim();
            const model = VALID_MODEL_ID_RE.test(rawModel) ? rawModel : 'gemini-4-neon-xhigh';
            const title = cleanConvTitle(body.title || '').slice(0, 80);
            const attPrefix = formatAttachmentContextBlock(body.attachments);
            const requestedEngine = String(body.engine || '').toLowerCase();
            const cliStatus = getAgyCliStatus();
            const directStatus = getDirectEngineStatus();

            // 預設優先使用官方 agy CLI 單對話引擎（零 API Key、直接共用本機 Antigravity 會員額度）
            if (requestedEngine === 'agy-cli' || requestedEngine === 'cli' || (!requestedEngine && cliStatus.installed)) {
                const conv = createCliThread({
                    prompt: promptText,
                    model,
                    title: body.title ? title : '',
                    attachmentPrefix: attPrefix
                });
                return sendJson(res, 200, { ok: true, usedModel: conv.lastModel || model, conversation: conv, sameThread: true });
            }

            if (requestedEngine === 'direct' || (!requestedEngine && directStatus.configured)) {
                const conv = createDirectThread({
                    prompt: promptText,
                    model,
                    title: body.title ? title : '',
                    attachmentPrefix: attPrefix
                });
                return sendJson(res, 200, { ok: true, usedModel: model, conversation: conv });
            }

            const conn = getAgyConnection();
            const reqPayload = {
                model,
                tags: ['remote-admin'],
                prompt: [{ text: `${attPrefix}${promptText}` }]
            };
            if (body.title) reqPayload.title = title;
            if (conn.projectId) reqPayload.projectId = conn.projectId;

            const created = await callConversationService('CreateConversation', reqPayload);
            const conv = created.conversation || created;
            return sendJson(res, 200, {
                ok: true,
                usedModel: model,
                conversation: formatConversationItem(conv)
            });
        }

        // 7b. 安全上傳手機／網頁附件至本機工作區 .remote-uploads/
        if (req.method === 'POST' && pathname === '/api/uploads') {
            const body = await readBodyJson(req, 12 * 1024 * 1024);
            const origName = path.basename(String(body.filename || 'upload.bin')).replace(/[^a-zA-Z0-9._\u4e00-\u9fff-]/g, '_');
            const ext = path.extname(origName).toLowerCase();
            if (!ext || !ALLOWED_UPLOAD_EXTS.has(ext)) {
                return sendJson(res, 400, { ok: false, error: `不支援的附件格式：${ext || '(無副檔名)'}` });
            }
            const rawB64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
            if (!rawB64) return sendJson(res, 400, { ok: false, error: '未收到檔案內容' });
            const buf = Buffer.from(rawB64, 'base64');
            if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
                return sendJson(res, 400, { ok: false, error: '單一附件大小不可超過 8 MB' });
            }
            fs.mkdirSync(UPLOADS_DIR, { recursive: true });
            const stem = path.basename(origName, ext).slice(0, 40) || 'file';
            const savedName = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${stem}${ext}`;
            const absPath = path.join(UPLOADS_DIR, savedName);
            fs.writeFileSync(absPath, buf);
            return sendJson(res, 200, {
                ok: true,
                file: {
                    name: origName,
                    savedName,
                    relPath: `.remote-uploads/${savedName}`,
                    absPath,
                    sizeKb: Number((buf.length / 1024).toFixed(1)),
                    mimeType: String(body.mimeType || '')
                }
            });
        }

        // 7c. 唯讀瀏覽本機工作區檔案樹
        if (req.method === 'GET' && pathname === '/api/workspace/tree') {
            const relDir = urlObj.searchParams.get('dir') || '';
            const tree = listSafeWorkspaceTree(relDir);
            return sendJson(res, 200, { ok: true, ...tree });
        }

        // ====================================================================
        // 8. 電腦獨立測試啟動器軟體（Electron Test Studio）遠端控制與串流端點
        // ====================================================================
        if (req.method === 'GET' && pathname === '/api/test-studio/status') {
            const st = await getTestStudioStatus();
            return sendJson(res, 200, { ok: true, testStudio: st });
        }

        if (req.method === 'POST' && pathname === '/api/test-studio/launch') {
            const body = await readBodyJson(req);
            const st = await launchTestStudioSoftware(body || {});
            return sendJson(res, 200, { ok: true, testStudio: st });
        }

        if (req.method === 'POST' && pathname === '/api/test-studio/stop') {
            const result = await stopTestStudioSoftware();
            return sendJson(res, 200, { ok: true, ...result });
        }

        if (req.method === 'GET' && pathname === '/api/test-studio/frame') {
            const quality = Math.max(30, Math.min(92, Number(urlObj.searchParams.get('q') || 68)));
            try {
                const frame = await fetchTestStudioLocal(`/frame?q=${quality}`, { rawBuffer: true, timeoutMs: 2500 });
                const origin = String(req.headers.origin || '');
                const frameHeaders = {
                    'Content-Type': frame.contentType,
                    'Content-Length': frame.buf.length,
                    'Cache-Control': 'no-store',
                    'X-Frame-Width': frame.headers.get('x-frame-width') || '',
                    'X-Frame-Height': frame.headers.get('x-frame-height') || '',
                    'X-Current-Url': frame.headers.get('x-current-url') || '',
                    'X-Console-Errors': frame.headers.get('x-console-errors') || '0',
                    'Access-Control-Expose-Headers': 'X-Frame-Width, X-Frame-Height, X-Current-Url, X-Console-Errors'
                };
                if (origin && ALLOWED_ORIGIN_RE.test(origin)) {
                    frameHeaders['Access-Control-Allow-Origin'] = origin;
                    frameHeaders['Vary'] = 'Origin';
                }
                res.writeHead(200, frameHeaders);
                res.end(frame.buf);
                return;
            } catch (err) {
                return sendJson(res, 503, { ok: false, error: '電腦測試軟體尚未啟動或畫面暫時不可用' });
            }
        }

        if (req.method === 'POST' && pathname === '/api/test-studio/input') {
            const body = await readBodyJson(req);
            const out = await fetchTestStudioLocal('/input', { method: 'POST', body, timeoutMs: 3000 });
            return sendJson(res, 200, { ok: true, ...out });
        }

        if (req.method === 'GET' && pathname === '/api/test-studio/evidence') {
            const limit = Math.max(5, Math.min(80, Number(urlObj.searchParams.get('limit') || 36)));
            const items = listRecentBrowserEvidence(limit);
            return sendJson(res, 200, { ok: true, items });
        }

        // 9. 遠端觸發三端建置與雲端硬碟上傳
        if (req.method === 'POST' && pathname === '/api/build/start') {
            const body = await readBodyJson(req);
            const job = startRemoteBuildJob(body);
            return sendJson(res, 200, { ok: true, job: { ...job, logs: job.logs.slice(-50) } });
        }

        // 10. 查詢建置狀態與增量串流終端 Log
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

        // 11. 中止執行中的建置任務
        if (req.method === 'POST' && pathname === '/api/build/cancel') {
            return sendJson(res, 200, { ok: true, ...cancelRemoteBuildJob() });
        }

        // 12. Meta Muse × IG 安全整合控制端點（僅限持有本機 32 碼配對密鑰之主人管理員）
        if (req.method === 'GET' && pathname === '/api/muse/status') {
            const reveal = urlObj.searchParams.get('reveal') === '1';
            return sendJson(res, 200, { ok: true, muse: getMuseStatusForAdmin(reveal) });
        }

        if (req.method === 'POST' && pathname === '/api/muse/kill') {
            const body = await readBodyJson(req).catch(() => ({}));
            const result = await killMuseAccess(body?.reason || '主人於管理員面板緊急切斷 Muse 權限');
            return sendJson(res, 200, { ...result, muse: getMuseStatusForAdmin(false) });
        }

        if (req.method === 'POST' && pathname === '/api/muse/restore') {
            const body = await readBodyJson(req).catch(() => ({}));
            const result = await restoreMuseAccess(body?.rotateToken !== false);
            return sendJson(res, 200, { ...result, muse: getMuseStatusForAdmin(true) });
        }

        if (req.method === 'POST' && pathname === '/api/muse/unblock') {
            const body = await readBodyJson(req);
            const result = await unblockMuseHandle(body?.handle || '');
            return sendJson(res, 200, { ...result, muse: getMuseStatusForAdmin(false) });
        }

        if (req.method === 'POST' && pathname === '/api/muse/sync-edge') {
            const body = await readBodyJson(req).catch(() => ({}));
            const result = await syncStateToCloudflareEdge(body?.upstreamUrl || '');
            return sendJson(res, 200, { ...result, muse: getMuseStatusForAdmin(false) });
        }

        // 13. 跨網無損互傳（Quick Drop：4MB 原始二進位分塊直傳、2GB 上限、剪貼簿雙向同步、7天自動清理）
        if (req.method === 'GET' && pathname === '/api/drop/state') {
            const sinceRev = Number(urlObj.searchParams.get('since') || 0);
            const state = getDropState();
            if (sinceRev > 0 && sinceRev === state.revision) {
                return sendJson(res, 200, { ok: true, unchanged: true, revision: state.revision, stats: state.stats });
            }
            return sendJson(res, 200, { ok: true, unchanged: false, ...state });
        }

        if (req.method === 'POST' && pathname === '/api/drop/text') {
            const body = await readBodyJson(req, 1024 * 1024);
            const item = addDropText({
                text: body?.text,
                sender: body?.sender || '未知裝置'
            });
            let clipboardSynced = false;
            if (body?.syncClipboard) {
                try {
                    await writeWindowsClipboard(item.text);
                    clipboardSynced = true;
                } catch (_) {}
            }
            return sendJson(res, 200, { ok: true, item, clipboardSynced, revision: getDropState().revision });
        }

        if (req.method === 'POST' && pathname === '/api/drop/upload/init') {
            const body = await readBodyJson(req, 65536);
            const session = initDropUpload({
                name: body?.name,
                size: body?.size,
                mime: body?.mime,
                sender: body?.sender || '未知裝置'
            });
            return sendJson(res, 200, { ok: true, ...session });
        }

        const dropChunkMatch = pathname.match(/^\/api\/drop\/upload\/([a-zA-Z0-9_-]{6,64})\/chunk$/);
        if (req.method === 'POST' && dropChunkMatch) {
            const uploadId = dropChunkMatch[1];
            const offset = Number(req.headers['x-drop-offset'] ?? urlObj.searchParams.get('offset') ?? 0);
            const progress = await writeDropUploadChunk(uploadId, offset, req);
            return sendJson(res, 200, { ok: true, ...progress });
        }

        const dropCompleteMatch = pathname.match(/^\/api\/drop\/upload\/([a-zA-Z0-9_-]{6,64})\/complete$/);
        if (req.method === 'POST' && dropCompleteMatch) {
            const item = await completeDropUpload(dropCompleteMatch[1]);
            return sendJson(res, 200, { ok: true, item, revision: getDropState().revision });
        }

        const dropAbortMatch = pathname.match(/^\/api\/drop\/upload\/([a-zA-Z0-9_-]{6,64})$/);
        if (req.method === 'DELETE' && dropAbortMatch) {
            return sendJson(res, 200, { ok: true, ...abortDropUpload(dropAbortMatch[1]) });
        }

        const dropTicketMatch = pathname.match(/^\/api\/drop\/files\/([a-zA-Z0-9_-]{4,64})\/ticket$/);
        if (req.method === 'POST' && dropTicketMatch) {
            const ticketInfo = createDropStreamTicket(dropTicketMatch[1], BRIDGE_SECRET.token);
            return sendJson(res, 200, { ok: true, ...ticketInfo });
        }

        const dropItemMatch = pathname.match(/^\/api\/drop\/items\/([a-zA-Z0-9_-]{4,64})$/);
        if (req.method === 'DELETE' && dropItemMatch) {
            const resDel = deleteDropItem(dropItemMatch[1]);
            return sendJson(res, 200, { ok: true, ...resDel, revision: getDropState().revision });
        }

        if (req.method === 'POST' && pathname === '/api/drop/clear') {
            const body = await readBodyJson(req).catch(() => ({}));
            const resClr = clearDropItems(body?.scope || 'all');
            return sendJson(res, 200, { ok: true, ...resClr, revision: getDropState().revision });
        }

        if (req.method === 'POST' && pathname === '/api/drop/cleanup') {
            const resClean = runDropCleanup();
            return sendJson(res, 200, { ok: true, ...resClean, revision: getDropState().revision });
        }

        if (req.method === 'GET' && pathname === '/api/drop/clipboard') {
            const clip = await readWindowsClipboard();
            return sendJson(res, 200, { ok: true, text: clip.text });
        }

        if (req.method === 'POST' && pathname === '/api/drop/clipboard') {
            const body = await readBodyJson(req, 1024 * 1024);
            const clipRes = await writeWindowsClipboard(String(body?.text ?? ''));
            return sendJson(res, 200, { ok: true, ...clipRes });
        }

        if (req.method === 'POST' && pathname === '/api/drop/open-folder') {
            const body = await readBodyJson(req).catch(() => ({}));
            const openRes = openDropInExplorer(String(body?.fileId || ''));
            return sendJson(res, 200, { ok: true, ...openRes });
        }

        return sendJson(res, 404, { ok: false, error: `Not Found: ${pathname}` });
    } catch (err) {
        return sendJson(res, err.statusCode || 500, { ok: false, error: err.message || String(err) });
    }
});

server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
        console.log(`[提示] 埠號 ${PORT} 已有另一個 LZHCard 遠端中控橋接服務正在背景執行中，無需重複開啟。`);
        process.exit(0);
    }
    console.error(`[錯誤] 遠端橋接伺服器啟動失敗：${err && err.message ? err.message : err}`);
    process.exit(1);
});

server.listen(PORT, HOST, () => {
    console.log('==================================================================');
    console.log(`  LZHCard v${getAppVersion()} 遠端中控安全橋接伺服器已啟動`);
    console.log(`  本機監聽   : http://${HOST}:${PORT}`);
    console.log(`  配對密鑰檔 : ${SECRET_FILE}`);
    console.log(`  配對密鑰   : ${BRIDGE_SECRET.token}`);
    const conn = getAgyConnection();
    const cliSt = getAgyCliStatus();
    const directSt = getDirectEngineStatus();
    console.log(`  agy CLI    : ${cliSt.installed ? `已就緒 (${cliSt.binaryPath} · 免 API Key 單對話)` : '尚未安裝官方 agy CLI'}`);
    console.log(`  直連單對話 : ${directSt.configured ? `已就緒 (${directSt.keySource})` : '可選（預設走 agy CLI 免填 API Key）'}`);
    console.log(`  Antigravity: ${conn.configured ? '已載入連線設定（工作串歸併＋ask_question 解析）' : '待同步連線設定'}`);
    const museSt = getMuseStatusForAdmin(false);
    console.log(`  Meta Muse  : ${museSt.enabled ? `已就緒 (${museSt.mcpUrl} · 僅限 @${museSt.allowedIgHandles.join(', @')})` : '已緊急切斷封鎖'}`);
    initDropVault();
    console.log(`  無損互傳   : 已就緒 (${DROP_DIR} · 單檔上限 2GB · 保留 ${FILE_RETENTION_DAYS} 天)`);
    console.log(`  測試軟體   : 支援手機端遠端啟動與即時觸控串流 (Control Port ${TEST_STUDIO_CONTROL_PORT})`);
    console.log('==================================================================');
    void probeAgyCliInfo().then(() => fetchAgyUsage(false)).catch(() => {});
    loadOrCreateMuseSecrets();
    void syncStateToCloudflareEdge().catch(() => {});
});

process.on('SIGINT', () => {
    shutdownAllCliSessions();
    process.exit(0);
});
process.on('SIGTERM', () => {
    shutdownAllCliSessions();
    process.exit(0);
});

#!/usr/bin/env node
/**
 * LZHCard v15.8.0 — 本機遠端中控安全橋接伺服器 (scripts/remote-bridge.mjs)
 * - 僅監聽 127.0.0.1:48620，搭配 Tailscale Funnel / Serve 提供 HTTPS 加密連線
 * - 雙重安全防護：32 碼本機配對密鑰（timingSafeEqual）＋ 嚴格白名單 API（無任意指令執行）
 * - 僅使用官方公開 Antigravity ConversationService 與標準本機 transcript.jsonl / transcript_full.jsonl
 * - 支援全量對話分頁列表、搜尋／釘選／星號／改名／封存／刪除
 * - 支援完整對話時間軸（含 USER_INPUT、PLANNER_RESPONSE、思考過程、工具紀錄、模型與 Token、向上分頁、Artifacts 預覽）
 * - 支援完整模型家族與思考強度（低 Low / 中 Medium / 高 High / 極高 XHigh）及自訂 Model ID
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
const VALID_CONV_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;
const VALID_MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/i;

const MODEL_CATALOG = [
    {
        family: 'gemini-4-neon',
        label: 'Gemini 4 Neon',
        provider: 'Google',
        efforts: ['low', 'medium', 'high', 'xhigh'],
        defaultEffort: 'xhigh',
        recommended: true
    },
    {
        family: 'gemini-4-carbon',
        label: 'Gemini 4 Carbon',
        provider: 'Google',
        efforts: ['low', 'medium', 'high', 'xhigh'],
        defaultEffort: 'high'
    },
    {
        family: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen',
        provider: 'Google',
        efforts: ['low', 'medium', 'high', 'xhigh'],
        defaultEffort: 'medium'
    },
    {
        family: 'claude-opus-5-5',
        label: 'Claude Opus 5.5',
        provider: 'Anthropic',
        efforts: ['low', 'medium', 'high'],
        defaultEffort: 'high'
    },
    {
        family: 'claude-sonnet-5-5',
        label: 'Claude Sonnet 5.5',
        provider: 'Anthropic',
        efforts: ['low', 'medium', 'high'],
        defaultEffort: 'high'
    },
    {
        family: 'pro',
        label: 'Auto Pro (官方層級別名)',
        provider: 'Antigravity',
        efforts: [],
        defaultEffort: ''
    },
    {
        family: 'flash',
        label: 'Auto Flash (官方層級別名)',
        provider: 'Antigravity',
        efforts: [],
        defaultEffort: ''
    },
    {
        family: 'flash_lite',
        label: 'Auto Flash Lite (官方層級別名)',
        provider: 'Antigravity',
        efforts: [],
        defaultEffort: ''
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
    return text;
}

function summarizeToolCall(tc) {
    if (!tc || typeof tc !== 'object') return null;
    const name = String(tc.name || 'tool');
    const args = tc.args && typeof tc.args === 'object' ? tc.args : {};
    let detail = '';
    const stripQuotes = (v) => String(v || '').replace(/^"|"$/g, '').trim();
    if (args.toolSummary) detail = stripQuotes(args.toolSummary);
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

function loadFullTranscriptMap(convId, neededSteps) {
    const map = new Map();
    if (!neededSteps || neededSteps.size === 0) return map;
    const fullPath = path.join(BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript_full.jsonl');
    if (!fs.existsSync(fullPath)) return map;
    try {
        const raw = fs.readFileSync(fullPath, 'utf8');
        const lines = raw.split(/\r?\n/);
        for (const line of lines) {
            if (!line) continue;
            // Quick pre-filter before JSON.parse for large full transcripts
            const idxMatch = line.match(/"step_index"\s*:\s*(\d+)/);
            if (!idxMatch) continue;
            const idx = Number(idxMatch[1]);
            if (!neededSteps.has(idx)) continue;
            try {
                const parsed = JSON.parse(line);
                if (parsed && typeof parsed.content === 'string') {
                    map.set(idx, parsed.content);
                }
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
        // Recent browser verification screenshots (max 12)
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
        // User uploaded images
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

function resolveSafeArtifactPath(convId, relPath) {
    if (!VALID_CONV_ID_RE.test(String(convId || ''))) return null;
    const cleanRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) return null;
    const convRoot = path.resolve(BRAIN_DIR, convId);
    const full = path.resolve(convRoot, cleanRel);
    if (!full.startsWith(convRoot + path.sep)) return null;
    // Block internal logs / system files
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
    if (!VALID_CONV_ID_RE.test(String(convId || ''))) {
        return { messages: [], totalTurns: 0, hasMore: false, oldestStepIndex: null, lastModel: '', health: { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 } };
    }
    const logPath = path.join(BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl');
    if (!fs.existsSync(logPath)) {
        return { messages: [], totalTurns: 0, hasMore: false, oldestStepIndex: null, lastModel: '', health: { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 } };
    }

    const limit = Math.max(10, Math.min(120, Number(opts.limit) || 40));
    const beforeStep = opts.before !== undefined && opts.before !== null && opts.before !== ''
        ? Number(opts.before)
        : null;

    try {
        const raw = fs.readFileSync(logPath, 'utf8');
        const lines = raw.split(/\r?\n/).filter(Boolean);
        const parsedTurns = [];
        let lastModel = '';
        let lastEventTsMs = 0;
        const recentErrorEvents = [];
        let pendingTools = [];
        let pendingThinking = [];
        let pendingModel = '';
        let pendingTs = '';
        let pendingStep = 0;

        const flushActivity = () => {
            if (pendingTools.length === 0 && pendingThinking.length === 0) return;
            parsedTurns.push({
                stepIndex: pendingStep,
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

        const tailThreshold = Math.max(0, lines.length - 40);

        for (let i = 0; i < lines.length; i++) {
            let entry = null;
            try { entry = JSON.parse(lines[i]); } catch (_) { continue; }
            if (!entry || typeof entry !== 'object') continue;

            const stepIndex = Number.isFinite(Number(entry.step_index)) ? Number(entry.step_index) : i;
            const source = String(entry.source || '').toUpperCase();
            const type = String(entry.type || entry.role || entry.kind || '').toUpperCase();
            const ts = entry.created_at || entry.timestamp || entry.createdAt || entry.time || '';
            const tsMs = ts ? Date.parse(ts) : 0;
            if (Number.isFinite(tsMs) && tsMs > lastEventTsMs) lastEventTsMs = tsMs;

            // 1. User explicit message
            if (type === 'USER_INPUT' || source === 'USER_EXPLICIT' || type === 'USER') {
                flushActivity();
                let content = typeof entry.content === 'string'
                    ? entry.content
                    : (Array.isArray(entry.content) ? extractTextFromParts(entry.content) : String(entry.text || ''));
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
                    role: 'user',
                    kind: 'message',
                    text: cleaned,
                    media: mediaFiles,
                    truncated: Array.isArray(entry.truncated_fields) && entry.truncated_fields.includes('content'),
                    timestamp: ts
                });
                continue;
            }

            // 2. Assistant Planner Response (Antigravity standard format)
            if (type === 'PLANNER_RESPONSE' || (source === 'MODEL' && type !== 'GENERIC')) {
                const modelName = String(entry.model || '');
                if (modelName) lastModel = modelName;
                const thinking = String(entry.thinking || '').trim();
                const toolCalls = Array.isArray(entry.tool_calls)
                    ? entry.tool_calls.map(summarizeToolCall).filter(Boolean)
                    : [];
                const replyText = typeof entry.content === 'string'
                    ? entry.content.trim()
                    : (Array.isArray(entry.content) ? extractTextFromParts(entry.content) : '');

                if (replyText) {
                    const mergedThinking = [...pendingThinking, ...(thinking ? [thinking] : [])].join('\n\n').trim();
                    const mergedTools = [...pendingTools, ...toolCalls];
                    pendingTools = [];
                    pendingThinking = [];
                    pendingModel = '';
                    pendingTs = '';
                    parsedTurns.push({
                        stepIndex,
                        role: 'assistant',
                        kind: 'reply',
                        text: replyText,
                        thinking: mergedThinking.slice(0, 4000),
                        toolCalls: mergedTools.slice(0, 40),
                        model: modelName || lastModel,
                        tokens: {
                            input: Number(entry.input_tokens) || 0,
                            cached: Number(entry.cache_read_tokens) || 0,
                            output: Number(entry.output_tokens) || 0
                        },
                        truncated: Array.isArray(entry.truncated_fields) && entry.truncated_fields.includes('content'),
                        timestamp: ts
                    });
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

            // 3. System / API error notices (collect all recent retries for quota/slow-mode health alerts)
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
                        role: 'system',
                        kind: 'error',
                        text: errStr.slice(0, 400),
                        timestamp: ts
                    });
                }
            }
        }
        flushActivity();

        // Compute quota / slow-mode / congestion health state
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
        const pageSlice = filtered.slice(-limit);

        // Hydrate any truncated user/assistant messages cleanly from transcript_full.jsonl
        const neededFull = new Set(pageSlice.filter((m) => m.truncated).map((m) => m.stepIndex));
        if (neededFull.size > 0) {
            const fullMap = loadFullTranscriptMap(convId, neededFull);
            for (const m of pageSlice) {
                if (m.truncated && fullMap.has(m.stepIndex)) {
                    const fullText = fullMap.get(m.stepIndex);
                    m.text = m.role === 'user' ? cleanUserContent(fullText) : String(fullText || '').trim();
                    m.truncated = false;
                }
            }
        }

        const sanitizedSlice = pageSlice.map((m) => ({
            ...m,
            text: m.text && m.text.length > 12000 ? `${m.text.slice(0, 12000)}\n\n…（過長內容已節錄）` : (m.text || '')
        }));

        return {
            messages: sanitizedSlice,
            totalTurns,
            hasMore,
            oldestStepIndex: sanitizedSlice.length > 0 ? sanitizedSlice[0].stepIndex : null,
            lastModel,
            health
        };
    } catch (_) {
        return { messages: [], totalTurns: 0, hasMore: false, oldestStepIndex: null, lastModel: '', health: { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 } };
    }
}

function buildContinuationPrompt(sourceConvId, sourceTitle, userPrompt) {
    const snap = readConversationTranscript(sourceConvId, { limit: 6 });
    const recentLines = snap.messages
        .filter((m) => m.text && (m.role === 'user' || m.kind === 'reply'))
        .slice(-4)
        .map((m) => `${m.role === 'user' ? '使用者' : 'Antigravity'}：${m.text.replace(/\s+/g, ' ').slice(0, 260)}`);

    const header = [
        `【接續對話任務】請承接先前的對話「${sourceTitle || sourceConvId}」（conversation://${sourceConvId}）繼續處理。`,
        `如有需要完整脈絡，可讀取：C:\\Users\\tomli\\.gemini\\antigravity\\brain\\${sourceConvId}\\.system_generated\\logs\\transcript.jsonl`,
        recentLines.length ? `\n【最近對話精華摘要】\n${recentLines.join('\n')}` : '',
        `\n【最新交辦指令】\n${userPrompt}`
    ].filter(Boolean).join('\n');
    return header;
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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-LZH-Bridge-Token');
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
        title: c.annotations?.title || c.state?.summary || '未命名對話',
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
        // 1. 電腦端狀態、Antigravity 連線健康度與模型清單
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
                models: MODEL_CATALOG,
                defaultModel: 'gemini-4-neon-xhigh',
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

        // 1b. 模型清冊
        if (req.method === 'GET' && pathname === '/api/models') {
            return sendJson(res, 200, { ok: true, models: MODEL_CATALOG, defaultModel: 'gemini-4-neon-xhigh' });
        }

        // 2. 列出全部 Antigravity 對話（含封存、搜尋、釘選排序）
        if (req.method === 'GET' && pathname === '/api/conversations') {
            const includeArchived = urlObj.searchParams.get('includeArchived') !== '0';
            const filter = String(urlObj.searchParams.get('filter') || 'all').toLowerCase();
            const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();

            const rawList = await listAllConversations(includeArchived);
            let list = rawList.map(formatConversationItem);

            const counts = {
                all: list.filter((c) => !c.archived).length,
                running: list.filter((c) => c.runState === 'RUN_STATE_RUNNING').length,
                pinned: list.filter((c) => c.pinned && !c.archived).length,
                starred: list.filter((c) => c.starred && !c.archived).length,
                archived: list.filter((c) => c.archived).length,
                total: list.length
            };

            if (filter === 'running') list = list.filter((c) => c.runState === 'RUN_STATE_RUNNING');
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

            // 釘選置頂，其餘依最新更新時間排序
            list.sort((a, b) => {
                if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
                return String(b.updateTime || '').localeCompare(String(a.updateTime || ''));
            });

            return sendJson(res, 200, { ok: true, conversations: list, counts });
        }

        // 3. 安全讀取單一對話的 Artifact 文件或圖片（需配對密鑰 Header，不走 URL query）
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

        // 4. 檢視單一 Antigravity 對話狀態、完整分頁紀錄與 Artifacts 清單
        const convMatch = pathname.match(/^\/api\/conversations\/([a-zA-Z0-9_-]{8,80})$/);
        if (req.method === 'GET' && convMatch) {
            const convId = convMatch[1];
            const limit = Number(urlObj.searchParams.get('limit') || 40);
            const before = urlObj.searchParams.get('before');
            let meta = null;
            try {
                const resMeta = await callConversationService('GetConversation', { conversationId: convId });
                meta = resMeta.conversation || resMeta;
            } catch (_) {}

            const transcript = readConversationTranscript(convId, { limit, before });
            const artifacts = listConversationArtifacts(convId);
            const runState = meta?.state?.runState || 'RUN_STATE_IDLE';
            const health = { ...(transcript.health || { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 }) };
            if (runState === 'RUN_STATE_RUNNING' && health.level === 'ok' && (health.lastEventAgeSec || 0) >= 60) {
                health.level = 'slow';
                health.congested = true;
                health.waitingLong = true;
                health.suggestedFallback = pickFallbackModel(transcript.lastModel);
            }

            return sendJson(res, 200, {
                ok: true,
                conversation: meta ? {
                    ...formatConversationItem(meta),
                    lastModel: transcript.lastModel
                } : {
                    id: convId,
                    title: '本機對話',
                    runState: 'RUN_STATE_IDLE',
                    lastModel: transcript.lastModel
                },
                messages: transcript.messages,
                totalTurns: transcript.totalTurns,
                hasMore: transcript.hasMore,
                oldestStepIndex: transcript.oldestStepIndex,
                artifacts,
                health
            });
        }

        // 5. 更新對話註記（改名 / 釘選 / 星號 / 封存 / 標籤）
        if (req.method === 'PATCH' && convMatch) {
            const convId = convMatch[1];
            const body = await readBodyJson(req);
            const annotations = {};
            if (typeof body.title === 'string') annotations.title = body.title.trim().slice(0, 120);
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
            await callConversationService('DeleteConversation', { conversationId: convId });
            return sendJson(res, 200, { ok: true, deletedId: convId });
        }

        // 7. 在 Antigravity 建立新對話並立即送出指令（支援全模型＋低中高極高＋延續既有對話脈絡）
        if (req.method === 'POST' && pathname === '/api/conversations') {
            const body = await readBodyJson(req);
            const promptText = String(body.prompt || '').trim();
            if (!promptText) {
                return sendJson(res, 400, { ok: false, error: '請輸入要交辦給 Antigravity 的訊息或指令' });
            }
            const rawModel = String(body.model || 'gemini-4-neon-xhigh').trim();
            const model = VALID_MODEL_ID_RE.test(rawModel) ? rawModel : 'gemini-4-neon-xhigh';
            const title = String(body.title || '').trim().slice(0, 80);
            const continueFromId = String(body.continueFromConversationId || '').trim();
            const continueFromTitle = String(body.continueFromTitle || '').trim();

            const finalPrompt = (continueFromId && VALID_CONV_ID_RE.test(continueFromId))
                ? buildContinuationPrompt(continueFromId, continueFromTitle, promptText)
                : promptText;

            const conn = getAgyConnection();
            const reqPayload = {
                model,
                tags: continueFromId ? ['remote-admin', 'continued'] : ['remote-admin'],
                prompt: [{ text: finalPrompt }]
            };
            if (title) reqPayload.title = title;
            else if (continueFromTitle) reqPayload.title = `[延續] ${continueFromTitle}`.slice(0, 80);
            if (conn.projectId) reqPayload.projectId = conn.projectId;

            const created = await callConversationService('CreateConversation', reqPayload);
            const conv = created.conversation || created;
            return sendJson(res, 200, {
                ok: true,
                usedModel: model,
                conversation: formatConversationItem(conv)
            });
        }

        // 8. 遠端觸發三端建置與雲端硬碟上傳
        if (req.method === 'POST' && pathname === '/api/build/start') {
            const body = await readBodyJson(req);
            const job = startRemoteBuildJob(body);
            return sendJson(res, 200, { ok: true, job: { ...job, logs: job.logs.slice(-50) } });
        }

        // 9. 查詢建置狀態與增量串流終端 Log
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

        // 10. 中止執行中的建置任務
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
    console.log('  🤖 LZHCard v15.8.0 遠端中控安全橋接伺服器已啟動');
    console.log(`  本機監聽   : http://${HOST}:${PORT}`);
    console.log(`  配對密鑰檔 : ${SECRET_FILE}`);
    console.log(`  配對密鑰   : ${BRIDGE_SECRET.token}`);
    const conn = getAgyConnection();
    console.log(`  Antigravity: ${conn.configured ? '已載入連線設定（全量對話＋全模型＋Artifacts）' : '待同步連線設定（建置遙控仍可立即使用）'}`);
    console.log('==================================================================');
});

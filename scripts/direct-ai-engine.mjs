#!/usr/bin/env node
/**
 * LZHCard v16.3.0 — 單一持久化直連 AI 對話引擎 (scripts/direct-ai-engine.mjs)
 *
 * 特色：
 * - 使用官方 @google/genai Interactions API（gemini-4-neon / gemini-4-carbon / gemini-4-argon / gemini-4-hydrogen / gemini-3.5-flash-lite）
 * - 100% 單一持久化對話串（存於 .remote-direct-threads/*.json），追問與回答永不開新對話、絕不出現 [延續]
 * - 原生支援 ask_question 工具：AI 呼叫提問後暫停為 RUN_STATE_WAITING_USER，待手機管理員面板提交答案後於原對話立刻續跑
 * - 內建嚴格專案沙盒安全白名單工具（read_file / edit_file / write_file / list_workspace / search_files / run_safe_command）
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { GoogleGenAI } from '@google/genai';

const PROJECT_DIR = 'D:\\lzhcard';
const THREADS_DIR = path.join(PROJECT_DIR, '.remote-direct-threads');
const SECRET_FILE = path.join(PROJECT_DIR, '.remote-bridge.secret.json');
const BLOCKED_BASENAMES = new Set([
    '.remote-bridge.secret.json',
    '.remote-bridge.env.json',
    '.env',
    '.env.local',
    '.env.production',
    '.env.staging'
]);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-widget', '.gradle', 'build', 'Pods', '.remote-direct-threads']);
const MAX_TOOL_ROUNDS = 18;

const SYSTEM_INSTRUCTION = `你是 LZHCard 專案（位於 D:\\lzhcard）專屬的自主開發與維運 AI 助理，透過管理員面板與使用者在「同一個持久化對話」中即時協作。
請嚴格遵守以下規則：
1. 一律使用繁體中文（台灣慣用語）回覆，程式碼、路徑、API 名稱保持原文。
2. 若需求有未明確的產品邏輯或選擇題，請優先呼叫 ask_question 工具提出清楚的選項（附推薦項），等待使用者在手機管理員面板作答後再繼續。
3. 所有修改必須嚴格遵守 Apple HIG 簡潔風格、零 Emoji 堆砌（使用簡約單色 SVG 或純文字）、支援繁中／英文／日文三語，以及測試服優先原則（絕不可未經明確允許部署正式服）。
4. 修改程式碼後，請主動使用 run_safe_command 進行 node_check、vite_build 或 server_tsc 驗證，確認零錯誤後再向使用者回報。`;

const TOOL_DECLARATIONS = [
    {
        type: 'function',
        name: 'ask_question',
        description: '向使用者提出一道或多道選擇題以釐清需求。呼叫此工具後系統會暫停並於管理員面板彈出互動問答卡，收到使用者回答後再於同一對話續跑。',
        parameters: {
            type: 'object',
            properties: {
                questions: {
                    type: 'array',
                    description: '問題清單',
                    items: {
                        type: 'object',
                        properties: {
                            question: { type: 'string', description: '清楚具體的問題描述' },
                            is_multi_select: { type: 'boolean', description: '是否允許多選（預設 false）' },
                            options: {
                                type: 'array',
                                items: { type: 'string' },
                                description: '選項列表（推薦項可於開頭加上 (Recommended)）'
                            }
                        },
                        required: ['question', 'options']
                    }
                }
            },
            required: ['questions']
        }
    },
    {
        type: 'function',
        name: 'list_workspace',
        description: '列出 D:\\lzhcard 專案內指定相對資料夾的檔案與子資料夾。',
        parameters: {
            type: 'object',
            properties: {
                dir: { type: 'string', description: '相對於 D:\\lzhcard 的路徑，留空代表專案根目錄' }
            }
        }
    },
    {
        type: 'function',
        name: 'read_file',
        description: '讀取 D:\\lzhcard 內的文字檔案內容（支援指定行號範圍）。',
        parameters: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '相對於 D:\\lzhcard 的檔案路徑（例如 www/js/library-system.js）' },
                startLine: { type: 'integer', description: '起始行號（1-based，預設 1）' },
                endLine: { type: 'integer', description: '結束行號（預設最多 250 行）' }
            },
            required: ['path']
        }
    },
    {
        type: 'function',
        name: 'edit_file',
        description: '於 D:\\lzhcard 專案檔案中進行精確字串替換。',
        parameters: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '相對於 D:\\lzhcard 的檔案路徑' },
                target: { type: 'string', description: '檔案中現有的精確文字片段' },
                replacement: { type: 'string', description: '替換後的新文字片段' }
            },
            required: ['path', 'target', 'replacement']
        }
    },
    {
        type: 'function',
        name: 'write_file',
        description: '於 D:\\lzhcard 專案內建立新檔案或覆寫現有檔案。',
        parameters: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '相對於 D:\\lzhcard 的檔案路徑' },
                content: { type: 'string', description: '完整檔案內容' }
            },
            required: ['path', 'content']
        }
    },
    {
        type: 'function',
        name: 'search_files',
        description: '在 D:\\lzhcard 指定目錄搜尋關鍵字，回傳符合的檔案與行號。',
        parameters: {
            type: 'object',
            properties: {
                query: { type: 'string', description: '要搜尋的關鍵字（不分大小寫）' },
                subdir: { type: 'string', description: '選填子目錄（例如 www/js 或 server/src）' }
            },
            required: ['query']
        }
    },
    {
        type: 'function',
        name: 'run_safe_command',
        description: '執行受白名單保護的專案檢查、建置或測試服部署指令。',
        parameters: {
            type: 'object',
            properties: {
                action: {
                    type: 'string',
                    enum: ['git_status', 'git_diff', 'git_log', 'node_check', 'vite_build', 'server_tsc', 'deploy_staging'],
                    description: '允許執行的安全動作類型'
                },
                targetPath: {
                    type: 'string',
                    description: '當 action 為 node_check 或 git_diff 時可指定相對檔案路徑'
                }
            },
            required: ['action']
        }
    }
];

function ensureThreadsDir() {
    fs.mkdirSync(THREADS_DIR, { recursive: true });
}

function readJsonSafe(filePath, fallback = null) {
    try {
        if (!fs.existsSync(filePath)) return fallback;
        const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim();
        return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
        return fallback;
    }
}

function writeJsonAtomic(filePath, obj) {
    ensureThreadsDir();
    const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
}

function parseDotEnvKey(envPath, keyNames) {
    try {
        if (!fs.existsSync(envPath)) return '';
        const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#')) continue;
            const eq = line.indexOf('=');
            if (eq <= 0) continue;
            const k = line.slice(0, eq).trim();
            if (!keyNames.includes(k)) continue;
            const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '').trim();
            if (val) return val;
        }
    } catch (_) {}
    return '';
}

export function getDirectApiKey() {
    const envKey = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    if (envKey) return { key: envKey, source: 'env' };

    const sec = readJsonSafe(SECRET_FILE, {});
    if (sec && typeof sec.geminiApiKey === 'string' && sec.geminiApiKey.trim()) {
        return { key: sec.geminiApiKey.trim(), source: 'secret' };
    }

    const fromRootEnv = parseDotEnvKey(path.join(PROJECT_DIR, '.env'), ['GEMINI_API_KEY', 'GOOGLE_API_KEY']);
    if (fromRootEnv) return { key: fromRootEnv, source: '.env' };

    const fromServerEnv = parseDotEnvKey(path.join(PROJECT_DIR, 'server', '.env'), ['GEMINI_API_KEY', 'GOOGLE_API_KEY']);
    if (fromServerEnv) return { key: fromServerEnv, source: 'server/.env' };

    return { key: '', source: '' };
}

export function saveDirectApiKey(apiKey) {
    const clean = String(apiKey || '').trim();
    const sec = readJsonSafe(SECRET_FILE, {}) || {};
    if (!clean) {
        delete sec.geminiApiKey;
        delete sec.geminiKeyUpdatedAt;
    } else {
        sec.geminiApiKey = clean;
        sec.geminiKeyUpdatedAt = new Date().toISOString();
    }
    fs.writeFileSync(SECRET_FILE, JSON.stringify(sec, null, 2), { encoding: 'utf8', mode: 0o600 });
    return getDirectEngineStatus();
}

export function getDirectEngineStatus() {
    const info = getDirectApiKey();
    const threads = listDirectThreadsRaw();
    return {
        configured: Boolean(info.key),
        keySource: info.source || 'none',
        threadCount: threads.length,
        runningCount: threads.filter((t) => t.runState === 'RUN_STATE_RUNNING').length,
        waitingCount: threads.filter((t) => t.runState === 'RUN_STATE_WAITING_USER' && t.pendingQuestion).length
    };
}

export function isDirectThreadId(id) {
    return /^direct_[a-zA-Z0-9_-]{6,64}$/.test(String(id || ''));
}

function threadPath(id) {
    if (!isDirectThreadId(id)) throw Object.assign(new Error('無效的直連對話編號'), { statusCode: 400 });
    return path.join(THREADS_DIR, `${id}.json`);
}

export function loadDirectThread(id) {
    const fp = threadPath(id);
    const data = readJsonSafe(fp, null);
    return data && data.id === id ? data : null;
}

export function saveDirectThread(thread) {
    thread.updateTime = new Date().toISOString();
    writeJsonAtomic(threadPath(thread.id), thread);
    return thread;
}

export function listDirectThreadsRaw() {
    ensureThreadsDir();
    const out = [];
    try {
        for (const entry of fs.readdirSync(THREADS_DIR, { withFileTypes: true })) {
            if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
            const parsed = readJsonSafe(path.join(THREADS_DIR, entry.name), null);
            if (parsed && isDirectThreadId(parsed.id)) out.push(parsed);
        }
    } catch (_) {}
    return out;
}

export function formatDirectThreadSummary(t) {
    const pendingQ = t.pendingQuestion && Array.isArray(t.pendingQuestion.questions) && t.pendingQuestion.questions.length > 0
        ? t.pendingQuestion
        : null;
    return {
        id: t.id,
        engine: 'direct',
        title: t.title || '新直連對話',
        summary: t.summary || '',
        runState: t.runState || 'RUN_STATE_IDLE',
        updateTime: t.updateTime || t.createTime || '',
        createTime: t.createTime || '',
        pinned: Boolean(t.pinned),
        starred: Boolean(t.starred),
        archived: Boolean(t.archived),
        tags: Array.isArray(t.tags) ? t.tags : ['direct'],
        hasTranscript: true,
        lastModel: t.model || 'gemini-4-neon',
        hasPendingQuestion: Boolean(pendingQ),
        pendingQuestionCount: pendingQ ? pendingQ.questions.length : 0,
        mergedCount: 1
    };
}

export function getDirectThreadDetail(id, opts = {}) {
    const t = loadDirectThread(id);
    if (!t) return null;
    const limit = Math.max(10, Math.min(120, Number(opts.limit) || 60));
    const before = opts.before !== undefined && opts.before !== null && opts.before !== '' ? Number(opts.before) : null;
    const allMsgs = Array.isArray(t.messages) ? t.messages : [];
    let filtered = allMsgs;
    if (Number.isFinite(before)) {
        filtered = allMsgs.filter((m) => Number(m.stepIndex) < before);
    }
    const hasMore = filtered.length > limit;
    const slice = filtered.slice(-limit);
    return {
        conversation: formatDirectThreadSummary(t),
        messages: slice,
        totalTurns: allMsgs.length,
        hasMore,
        oldestStepIndex: slice.length > 0 ? slice[0].stepIndex : null,
        artifacts: [],
        pendingQuestion: t.pendingQuestion || null,
        health: {
            level: t.lastError ? 'slow' : 'ok',
            quotaExhausted: false,
            congested: false,
            retryCount: 0,
            lastErrorText: t.lastError || ''
        }
    };
}

export function updateDirectThreadMeta(id, patch) {
    const t = loadDirectThread(id);
    if (!t) throw Object.assign(new Error('找不到指定的直連對話'), { statusCode: 404 });
    if (typeof patch.title === 'string' && patch.title.trim()) t.title = patch.title.trim().slice(0, 120);
    if (typeof patch.pinned === 'boolean') t.pinned = patch.pinned;
    if (typeof patch.starred === 'boolean') t.starred = patch.starred;
    if (typeof patch.archived === 'boolean') t.archived = patch.archived;
    if (Array.isArray(patch.tags)) t.tags = patch.tags.map((x) => String(x).trim()).filter(Boolean).slice(0, 12);
    saveDirectThread(t);
    return formatDirectThreadSummary(t);
}

export function deleteDirectThread(id) {
    const fp = threadPath(id);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    return { deletedId: id };
}

function resolveProjectSafePath(relInput) {
    const clean = String(relInput || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (clean.includes('..') || clean.includes('\0')) {
        throw new Error('路徑包含不允許的字元');
    }
    const root = path.resolve(PROJECT_DIR);
    const full = clean ? path.resolve(root, clean) : root;
    if (full !== root && !full.startsWith(root + path.sep)) {
        throw new Error('禁止存取專案目錄以外的路徑');
    }
    const base = path.basename(full);
    if (BLOCKED_BASENAMES.has(base) || base.startsWith('.env') || clean.startsWith('.git/') || clean === '.git') {
        throw new Error(`基於安全原則，禁止讀寫敏感檔案：${base}`);
    }
    return { full, clean };
}

function execAsync(cmd, args, cwd = PROJECT_DIR, timeoutMs = 120000) {
    return new Promise((resolve) => {
        execFile(cmd, args, { cwd, timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
            resolve({
                ok: !err,
                code: err && typeof err.code === 'number' ? err.code : (err ? 1 : 0),
                stdout: String(stdout || '').slice(0, 10000),
                stderr: String(stderr || '').slice(0, 6000)
            });
        });
    });
}

async function executeWorkspaceTool(name, args = {}) {
    try {
        if (name === 'list_workspace') {
            const { full, clean } = resolveProjectSafePath(args.dir || '');
            if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) return { ok: false, error: '資料夾不存在' };
            const entries = [];
            for (const d of fs.readdirSync(full, { withFileTypes: true })) {
                if (SKIP_DIRS.has(d.name) || BLOCKED_BASENAMES.has(d.name) || d.name.startsWith('.env')) continue;
                entries.push({ name: d.name, kind: d.isDirectory() ? 'dir' : 'file' });
            }
            return { ok: true, dir: clean || '.', entries: entries.slice(0, 150) };
        }

        if (name === 'read_file') {
            const { full, clean } = resolveProjectSafePath(args.path);
            if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return { ok: false, error: `找不到檔案：${clean}` };
            const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
            const start = Math.max(1, Number(args.startLine) || 1);
            const end = Math.min(lines.length, Number(args.endLine) || (start + 249));
            const snippet = lines.slice(start - 1, end).map((l, i) => `${start + i}: ${l}`).join('\n');
            return { ok: true, path: clean, totalLines: lines.length, startLine: start, endLine: end, content: snippet.slice(0, 18000) };
        }

        if (name === 'edit_file') {
            const { full, clean } = resolveProjectSafePath(args.path);
            if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return { ok: false, error: `找不到檔案：${clean}` };
            const target = String(args.target ?? '');
            const replacement = String(args.replacement ?? '');
            if (!target) return { ok: false, error: 'target 不可為空' };
            const orig = fs.readFileSync(full, 'utf8');
            if (!orig.includes(target)) return { ok: false, error: '找不到完全相符的 target 片段，請先用 read_file 確認內容' };
            const updated = orig.split(target).join(replacement);
            fs.writeFileSync(full, updated, 'utf8');
            return { ok: true, path: clean, replaced: true };
        }

        if (name === 'write_file') {
            const { full, clean } = resolveProjectSafePath(args.path);
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, String(args.content ?? ''), 'utf8');
            return { ok: true, path: clean, bytes: Buffer.byteLength(String(args.content ?? ''), 'utf8') };
        }

        if (name === 'search_files') {
            const query = String(args.query || '').trim().toLowerCase();
            if (query.length < 2) return { ok: false, error: '搜尋關鍵字至少需 2 字元' };
            const { full } = resolveProjectSafePath(args.subdir || '');
            const hits = [];
            const walk = (dirPath, depth) => {
                if (depth > 5 || hits.length >= 60) return;
                for (const d of fs.readdirSync(dirPath, { withFileTypes: true })) {
                    if (SKIP_DIRS.has(d.name) || BLOCKED_BASENAMES.has(d.name) || d.name.startsWith('.env')) continue;
                    const fp = path.join(dirPath, d.name);
                    if (d.isDirectory()) {
                        walk(fp, depth + 1);
                    } else if (/\.(js|mjs|ts|html|css|json|md|ps1)$/i.test(d.name)) {
                        try {
                            const st = fs.statSync(fp);
                            if (st.size > 1024 * 1024) continue;
                            const lines = fs.readFileSync(fp, 'utf8').split(/\r?\n/);
                            for (let i = 0; i < lines.length; i++) {
                                if (lines[i].toLowerCase().includes(query)) {
                                    hits.push({
                                        file: path.relative(PROJECT_DIR, fp).replace(/\\/g, '/'),
                                        line: i + 1,
                                        text: lines[i].trim().slice(0, 160)
                                    });
                                    if (hits.length >= 60) return;
                                }
                            }
                        } catch (_) {}
                    }
                }
            };
            walk(full, 0);
            return { ok: true, hits };
        }

        if (name === 'run_safe_command') {
            const action = String(args.action || '');
            if (action === 'git_status') return await execAsync('git', ['status', '--short']);
            if (action === 'git_log') return await execAsync('git', ['log', '-n', '10', '--oneline']);
            if (action === 'git_diff') {
                const diffArgs = ['diff', '--stat'];
                if (args.targetPath) {
                    const { clean } = resolveProjectSafePath(args.targetPath);
                    diffArgs.push('--', clean);
                }
                return await execAsync('git', diffArgs);
            }
            if (action === 'node_check') {
                const { full, clean } = resolveProjectSafePath(args.targetPath || 'scripts/remote-bridge.mjs');
                const res = await execAsync('node', ['--check', full]);
                return { ...res, checked: clean };
            }
            if (action === 'vite_build') {
                return await execAsync('cmd.exe', ['/c', 'npm run build'], PROJECT_DIR, 120000);
            }
            if (action === 'server_tsc') {
                return await execAsync('cmd.exe', ['/c', 'npx tsc -p tsconfig.json'], path.join(PROJECT_DIR, 'server'), 120000);
            }
            if (action === 'deploy_staging') {
                const stagingScript = path.join(PROJECT_DIR, 'scripts', 'deploy-staging-only.ps1');
                if (!fs.existsSync(stagingScript)) return { ok: false, error: '找不到 scripts/deploy-staging-only.ps1' };
                return await execAsync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', stagingScript], PROJECT_DIR, 180000);
            }
            return { ok: false, error: `不允許的指令動作：${action}` };
        }

        return { ok: false, error: `未知工具：${name}` };
    } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
    }
}

function resolveDirectModelAndThinking(rawModel) {
    let m = String(rawModel || 'gemini-4-neon-xhigh').trim().toLowerCase();
    let thinkingLevel = 'high';
    const effMatch = m.match(/-(minimal|low|medium|high|xhigh)$/);
    if (effMatch) {
        thinkingLevel = effMatch[1];
        m = m.slice(0, -effMatch[0].length);
    }
    if (m === 'pro' || m === 'claude-opus-5-5') m = 'gemini-4-neon';
    else if (m === 'flash' || m === 'claude-sonnet-5-5') m = 'gemini-4-hydrogen';
    else if (m === 'flash_lite') m = 'gemini-3.5-flash-lite';

    // 避免使用任何已淘汰的舊版模型字串
    if (/^gemini-(1\.5|2\.0|2\.5)-/.test(m)) {
        m = 'gemini-4-hydrogen';
    }
    const supported = new Set(['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-argon', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
    if (!supported.has(m)) {
        m = 'gemini-4-neon';
    }
    return { model: m, thinkingLevel };
}

function normalizeQuestionPayload(rawArgs) {
    const rawList = Array.isArray(rawArgs?.questions) ? rawArgs.questions : [];
    const cleaned = [];
    for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const q = String(item.question || '').trim();
        const opts = Array.isArray(item.options) ? item.options.map((o) => String(o || '').trim()).filter(Boolean) : [];
        if (!q || opts.length === 0) continue;
        cleaned.push({
            question: q,
            is_multi_select: Boolean(item.is_multi_select),
            options: opts
        });
    }
    return cleaned;
}

const activeRuns = new Set();

async function runDirectAgentLoop(threadId) {
    if (activeRuns.has(threadId)) return;
    activeRuns.add(threadId);
    try {
        const keyInfo = getDirectApiKey();
        if (!keyInfo.key) {
            const t = loadDirectThread(threadId);
            if (t) {
                t.runState = 'RUN_STATE_IDLE';
                t.lastError = '尚未設定 Gemini API Key（請於管理員「設定」頁面填寫或設定本機環境變數 GEMINI_API_KEY）';
                t.messages.push({
                    stepIndex: t.messages.length + 1,
                    role: 'system',
                    kind: 'error',
                    text: t.lastError,
                    timestamp: new Date().toISOString()
                });
                saveDirectThread(t);
            }
            return;
        }

        const ai = new GoogleGenAI({ apiKey: keyInfo.key });

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
            const t = loadDirectThread(threadId);
            if (!t) return;
            const { model, thinkingLevel } = resolveDirectModelAndThinking(t.model);
            t.runState = 'RUN_STATE_RUNNING';
            t.lastError = '';
            saveDirectThread(t);

            const genCfg = {};
            if (model.startsWith('gemini-4-')) {
                genCfg.thinking_level = thinkingLevel;
            }

            const resp = await ai.interactions.create({
                model,
                input: t.steps,
                system_instruction: SYSTEM_INSTRUCTION,
                tools: TOOL_DECLARATIONS,
                ...(Object.keys(genCfg).length > 0 ? { generation_config: genCfg } : {})
            });

            const respSteps = Array.isArray(resp?.steps) ? resp.steps : [];
            if (respSteps.length > 0) {
                t.steps.push(...respSteps);
            }

            const textParts = [];
            const thoughtParts = [];
            const fnCalls = [];

            for (const st of respSteps) {
                if (!st || typeof st !== 'object') continue;
                if (st.type === 'function_call') {
                    fnCalls.push(st);
                } else if (st.type === 'thought') {
                    if (typeof st.summary === 'string') thoughtParts.push(st.summary);
                    else if (Array.isArray(st.summary)) {
                        for (const p of st.summary) if (p && typeof p.text === 'string') thoughtParts.push(p.text);
                    }
                } else if (st.type === 'model_output' || st.type === 'text') {
                    if (typeof st.text === 'string') textParts.push(st.text);
                    else if (Array.isArray(st.content)) {
                        for (const p of st.content) {
                            if (p && p.type === 'text' && typeof p.text === 'string') textParts.push(p.text);
                        }
                    }
                }
            }

            const combinedText = (textParts.join('\n').trim()) || (typeof resp?.output_text === 'string' ? resp.output_text.trim() : '');
            const combinedThought = thoughtParts.join('\n\n').trim();

            // 檢查是否呼叫了 ask_question
            const askCall = fnCalls.find((fc) => fc.name === 'ask_question');
            if (askCall) {
                const parsedQuestions = normalizeQuestionPayload(askCall.arguments || {});
                const stepIdx = t.messages.length + 1;
                const qCard = {
                    id: String(askCall.id || `ask_${Date.now()}`),
                    callId: String(askCall.id || ''),
                    status: 'pending',
                    askedAt: new Date().toISOString(),
                    questions: parsedQuestions,
                    answersText: ''
                };
                t.messages.push({
                    stepIndex: stepIdx,
                    role: 'assistant',
                    kind: 'reply',
                    text: combinedText || '在開始修改前，請先協助確認以下問題：',
                    thinking: combinedThought,
                    toolCalls: [{ name: 'ask_question', detail: `提出 ${parsedQuestions.length} 道確認問題` }],
                    questionCard: qCard,
                    model: `${model}-${thinkingLevel}`,
                    timestamp: new Date().toISOString()
                });
                t.pendingQuestion = {
                    callId: qCard.callId,
                    stepIndex: stepIdx,
                    askedAt: qCard.askedAt,
                    questions: parsedQuestions
                };
                t.runState = 'RUN_STATE_WAITING_USER';
                saveDirectThread(t);
                return;
            }

            if (fnCalls.length === 0) {
                t.messages.push({
                    stepIndex: t.messages.length + 1,
                    role: 'assistant',
                    kind: 'reply',
                    text: combinedText || '（已完成處理）',
                    thinking: combinedThought,
                    toolCalls: [],
                    model: `${model}-${thinkingLevel}`,
                    timestamp: new Date().toISOString()
                });
                t.runState = 'RUN_STATE_IDLE';
                t.summary = (combinedText || t.summary || '').slice(0, 120);
                saveDirectThread(t);
                return;
            }

            // 執行所有白名單專案工具並寫回同一對話
            const toolSummaries = [];
            for (const fc of fnCalls) {
                const result = await executeWorkspaceTool(fc.name, fc.arguments || {});
                toolSummaries.push({
                    name: fc.name,
                    detail: String(fc.arguments?.path || fc.arguments?.action || fc.arguments?.query || fc.arguments?.dir || '').slice(0, 100)
                });
                t.steps.push({
                    type: 'function_result',
                    name: fc.name,
                    call_id: fc.id,
                    result: JSON.stringify(result).slice(0, 18000)
                });
            }

            t.messages.push({
                stepIndex: t.messages.length + 1,
                role: 'assistant',
                kind: combinedText ? 'reply' : 'activity',
                text: combinedText,
                thinking: combinedThought,
                toolCalls: toolSummaries,
                model: `${model}-${thinkingLevel}`,
                timestamp: new Date().toISOString()
            });
            saveDirectThread(t);
        }

        const tEnd = loadDirectThread(threadId);
        if (tEnd) {
            tEnd.runState = 'RUN_STATE_IDLE';
            saveDirectThread(tEnd);
        }
    } catch (err) {
        const t = loadDirectThread(threadId);
        if (t) {
            t.runState = 'RUN_STATE_IDLE';
            t.lastError = err && err.message ? err.message : String(err);
            t.messages.push({
                stepIndex: t.messages.length + 1,
                role: 'system',
                kind: 'error',
                text: `直連引擎執行異常：${t.lastError}`,
                timestamp: new Date().toISOString()
            });
            saveDirectThread(t);
        }
    } finally {
        activeRuns.delete(threadId);
    }
}

export function createDirectThread({ prompt, model, title, attachmentPrefix = '' }) {
    ensureThreadsDir();
    const id = `direct_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const cleanPrompt = String(prompt || '').trim();
    const fullPrompt = `${attachmentPrefix || ''}${cleanPrompt}`.trim();
    const derivedTitle = String(title || cleanPrompt.split(/\r?\n/)[0] || '新直連對話').trim().slice(0, 60);
    const nowIso = new Date().toISOString();

    const thread = {
        id,
        engine: 'direct',
        title: derivedTitle,
        summary: cleanPrompt.slice(0, 120),
        model: String(model || 'gemini-4-neon-xhigh'),
        runState: 'RUN_STATE_RUNNING',
        createTime: nowIso,
        updateTime: nowIso,
        pinned: false,
        starred: false,
        archived: false,
        tags: ['direct'],
        pendingQuestion: null,
        lastError: '',
        steps: [
            {
                type: 'user_input',
                content: [{ type: 'text', text: fullPrompt }]
            }
        ],
        messages: [
            {
                stepIndex: 1,
                role: 'user',
                kind: 'message',
                text: cleanPrompt,
                timestamp: nowIso
            }
        ]
    };

    saveDirectThread(thread);
    void runDirectAgentLoop(id);
    return formatDirectThreadSummary(thread);
}

export function appendDirectMessage(id, { prompt, model, attachmentPrefix = '' }) {
    const t = loadDirectThread(id);
    if (!t) throw Object.assign(new Error('找不到指定的直連對話'), { statusCode: 404 });
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) throw Object.assign(new Error('請輸入訊息內容'), { statusCode: 400 });
    const fullPrompt = `${attachmentPrefix || ''}${cleanPrompt}`.trim();
    const nowIso = new Date().toISOString();

    if (model) t.model = String(model);
    // 若先前有未回答的 ask_question 而使用者選擇直接打字回覆，將文字作為 function_result 送回原對話
    if (t.pendingQuestion && t.pendingQuestion.callId) {
        t.steps.push({
            type: 'function_result',
            name: 'ask_question',
            call_id: t.pendingQuestion.callId,
            result: `使用者直接文字回覆：\n${fullPrompt}`
        });
        for (const m of t.messages) {
            if (m.questionCard && m.questionCard.callId === t.pendingQuestion.callId) {
                m.questionCard.status = 'answered';
                m.questionCard.answersText = cleanPrompt;
            }
        }
        t.pendingQuestion = null;
    } else {
        t.steps.push({
            type: 'user_input',
            content: [{ type: 'text', text: fullPrompt }]
        });
    }

    t.messages.push({
        stepIndex: t.messages.length + 1,
        role: 'user',
        kind: 'message',
        text: cleanPrompt,
        timestamp: nowIso
    });
    t.runState = 'RUN_STATE_RUNNING';
    saveDirectThread(t);
    void runDirectAgentLoop(id);
    return formatDirectThreadSummary(t);
}

export function answerDirectQuestion(id, { answers, rawText, model }) {
    const t = loadDirectThread(id);
    if (!t) throw Object.assign(new Error('找不到指定的直連對話'), { statusCode: 404 });

    const lines = [];
    if (Array.isArray(answers) && answers.length > 0) {
        answers.forEach((ans, idx) => {
            const picked = Array.isArray(ans.selected) ? ans.selected.filter(Boolean) : [];
            const custom = String(ans.customText || '').trim();
            if (custom) picked.push(custom);
            lines.push(`A${idx + 1}: ${picked.join('、') || '（未填寫）'}`);
        });
    }
    const formatted = lines.length > 0 ? lines.join('\n') : String(rawText || '').trim();
    if (!formatted) throw Object.assign(new Error('請至少選擇一個選項或填寫回覆'), { statusCode: 400 });

    const nowIso = new Date().toISOString();
    if (model) t.model = String(model);

    if (t.pendingQuestion && t.pendingQuestion.callId) {
        t.steps.push({
            type: 'function_result',
            name: 'ask_question',
            call_id: t.pendingQuestion.callId,
            result: formatted
        });
        for (const m of t.messages) {
            if (m.questionCard && m.questionCard.callId === t.pendingQuestion.callId) {
                m.questionCard.status = 'answered';
                m.questionCard.answersText = formatted;
            }
        }
        t.pendingQuestion = null;
    } else {
        t.steps.push({
            type: 'user_input',
            content: [{ type: 'text', text: formatted }]
        });
    }

    t.messages.push({
        stepIndex: t.messages.length + 1,
        role: 'user',
        kind: 'message',
        text: formatted,
        timestamp: nowIso
    });
    t.runState = 'RUN_STATE_RUNNING';
    saveDirectThread(t);
    void runDirectAgentLoop(id);
    return formatDirectThreadSummary(t);
}

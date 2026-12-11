#!/usr/bin/env node
/**
 * LZHCard v16.5.0 — 官方 Antigravity CLI (agy) 雙向串流同對話引擎 (scripts/agy-cli-engine.mjs)
 *
 * 特色：
 * 1. 100% 官方公開支援介面：透過 `agy --input-format stream-json --output-format stream-json --dangerously-skip-permissions`
 *    長駐雙向管線驅動單一持久對話，零 GUI 模擬、零 API Key、直接共用本機 Antigravity 會員額度。
 * 2. 真正的同對話續接：同模型多輪對話直接寫入同一個 stdin 管線命中 Prompt Cache；
 *    切換模型或橋接重啟時自動帶 `--conversation <agyConversationId>` 無縫續接同一個官方對話 ID。
 * 3. 即時進度串流與真實配額查詢：逐行解析 NDJSON (`init` / `step_update` / `result`) 即時持久化文字與工具步驟，
 *    並透過官方 `agy usage --json` 回報 Gemini / Claude 模型群組真實 5 小時與每週剩餘配額。
 * 4. 電腦端可隨時開啟終端機執行 `agy --conversation <agyConversationId>` 或雙擊「開啟電腦終端機接手對話.bat」無縫接手。
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';

const PROJECT_DIR = 'D:\\lzhcard';
const CLI_THREADS_DIR = path.join(PROJECT_DIR, '.remote-cli-threads');
const IDLE_REAP_MS = 20 * 60 * 1000;
const USAGE_CACHE_TTL_MS = 60 * 1000;

const FALLBACK_CLI_MODELS = [
    'gemini-4-neon-xhigh',
    'gemini-4-neon-high',
    'gemini-4-neon-medium',
    'gemini-4-neon-low',
    'gemini-4-carbon-high',
    'gemini-4-carbon-medium',
    'gemini-4-carbon-low',
    'gemini-4-hydrogen-xhigh',
    'gemini-4-hydrogen-high',
    'gemini-4-hydrogen-medium',
    'gemini-4-hydrogen-low',
    'gemini-pro-orchestrator-neon',
    'gemini-pro-orchestrator',
    'gemini-pro-orchestrator-argon',
    'claude-opus-5-5-high',
    'claude-opus-5-5-medium',
    'claude-opus-5-5-low',
    'claude-sonnet-5-5-high',
    'claude-sonnet-5-5-medium',
    'claude-sonnet-5-5-low'
];

const MODEL_ALIAS_MAP = {
    pro: 'gemini-4-neon-high',
    flash: 'gemini-4-hydrogen-medium',
    flash_lite: 'gemini-4-hydrogen-low',
    'gemini-3.5-flash-lite': 'gemini-4-hydrogen-low',
    'gemini-4-argon-xhigh': 'gemini-4-carbon-high',
    'gemini-4-argon-high': 'gemini-4-carbon-high',
    'gemini-4-argon-medium': 'gemini-4-carbon-medium',
    'gemini-4-argon-low': 'gemini-4-carbon-low',
    'gemini-4-carbon-xhigh': 'gemini-4-carbon-high'
};

let cachedBinaryPath = null;
let cachedVersion = '';
let cachedModelsSet = new Set(FALLBACK_CLI_MODELS);
let cachedUsage = null;
let cachedUsageAt = 0;
let usageFetchPromise = null;

// { [threadId]: SessionRunner }
const activeSessions = new Map();

function ensureThreadsDir() {
    if (!fs.existsSync(CLI_THREADS_DIR)) {
        fs.mkdirSync(CLI_THREADS_DIR, { recursive: true });
    }
}

export function resolveAgyBinary() {
    if (cachedBinaryPath && fs.existsSync(cachedBinaryPath)) {
        return cachedBinaryPath;
    }
    const candidates = [
        process.env.LZH_AGY_BIN || '',
        path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe'),
        path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe'),
        path.join(os.homedir(), '.local', 'bin', 'agy')
    ].filter(Boolean);

    for (const c of candidates) {
        try {
            if (fs.existsSync(c) && fs.statSync(c).isFile()) {
                cachedBinaryPath = c;
                return c;
            }
        } catch (_) {}
    }
    return '';
}

function runAgyExec(args, timeoutMs = 15000) {
    const bin = resolveAgyBinary();
    if (!bin) return Promise.reject(new Error('本機尚未安裝官方 Antigravity CLI (agy)'));
    return new Promise((resolve, reject) => {
        execFile(
            bin,
            args,
            { cwd: PROJECT_DIR, timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024, windowsHide: true },
            (err, stdout, stderr) => {
                if (err && !stdout) {
                    return reject(new Error(String(stderr || err.message || 'agy 執行失敗').trim()));
                }
                resolve({ stdout: String(stdout || ''), stderr: String(stderr || ''), exitCode: err ? (err.code || 1) : 0 });
            }
        );
    });
}

export async function probeAgyCliInfo() {
    const bin = resolveAgyBinary();
    if (!bin) return { installed: false, version: '', binaryPath: '' };
    try {
        const vRes = await runAgyExec(['--version'], 6000);
        cachedVersion = vRes.stdout.trim().split(/\r?\n/)[0] || cachedVersion || 'installed';
    } catch (_) {}
    try {
        const mRes = await runAgyExec(['models'], 10000);
        const parsed = new Set();
        for (const line of mRes.stdout.split(/\r?\n/)) {
            const slug = line.trim().split(/\s+/)[0];
            if (slug && /^[a-z0-9][a-z0-9._-]{2,63}$/i.test(slug) && slug.toLowerCase() !== 'fetching') {
                parsed.add(slug);
            }
        }
        if (parsed.size > 0) cachedModelsSet = parsed;
    } catch (_) {}
    return { installed: true, version: cachedVersion, binaryPath: bin, modelCount: cachedModelsSet.size };
}

function parseUsageResponse(rawJsonText) {
    const parsed = JSON.parse(rawJsonText);
    const rawGroups = parsed?.command?.data?.groups;
    if (!Array.isArray(rawGroups)) {
        return { ok: false, error: parsed?.error || '無法解析配額格式', groups: [] };
    }
    const groups = rawGroups.map((g) => {
        const name = String(g.name || '');
        const low = name.toLowerCase();
        const shortKey = low.includes('claude') || low.includes('gpt') ? 'claude' : 'gemini';
        const buckets = Array.isArray(g.buckets) ? g.buckets : [];
        const b5h = buckets.find((b) => b.window === '5h' || /5h/i.test(String(b.id || '')));
        const bWk = buckets.find((b) => b.window === 'weekly' || /weekly/i.test(String(b.id || '')));
        const toPct = (b) => (b && Number.isFinite(Number(b.remaining_fraction)))
            ? Math.max(0, Math.min(100, Math.round(Number(b.remaining_fraction) * 100)))
            : null;
        return {
            name,
            shortKey,
            description: String(g.description || ''),
            fiveHourPct: toPct(b5h),
            fiveHourResetAt: b5h?.reset_time || '',
            fiveHourDesc: b5h?.description || '',
            weeklyPct: toPct(bWk),
            weeklyResetAt: bWk?.reset_time || '',
            weeklyDesc: bWk?.description || ''
        };
    });
    return {
        ok: true,
        fetchedAt: new Date().toISOString(),
        summaryText: String(parsed.response || '').trim(),
        groups
    };
}

export async function fetchAgyUsage(force = false) {
    const bin = resolveAgyBinary();
    if (!bin) {
        return { ok: false, error: '尚未安裝官方 agy CLI', groups: [] };
    }
    if (!force && cachedUsage && (Date.now() - cachedUsageAt) < USAGE_CACHE_TTL_MS) {
        return cachedUsage;
    }
    if (usageFetchPromise) return usageFetchPromise;
    usageFetchPromise = (async () => {
        try {
            const res = await runAgyExec(['usage', '--json'], 12000);
            const start = res.stdout.indexOf('{');
            if (start < 0) throw new Error(res.stderr || '未回傳 JSON 配額');
            const out = parseUsageResponse(res.stdout.slice(start));
            if (out.ok) {
                cachedUsage = out;
                cachedUsageAt = Date.now();
            }
            return out;
        } catch (err) {
            return { ok: false, error: err?.message || '讀取配額失敗', groups: cachedUsage?.groups || [] };
        } finally {
            usageFetchPromise = null;
        }
    })();
    return usageFetchPromise;
}

export function getAgyCliStatus() {
    const bin = resolveAgyBinary();
    return {
        installed: Boolean(bin),
        version: cachedVersion || (bin ? '1.5.x' : ''),
        binaryPath: bin,
        permissionMode: 'dangerously-skip-permissions',
        activeSessionCount: activeSessions.size,
        availableModelCount: cachedModelsSet.size,
        usage: cachedUsage || null
    };
}

export function normalizeCliModelSlug(requestedModel) {
    const raw = String(requestedModel || '').trim();
    if (!raw) return 'gemini-4-neon-xhigh';
    if (cachedModelsSet.has(raw)) return raw;
    if (MODEL_ALIAS_MAP[raw]) return MODEL_ALIAS_MAP[raw];
    // 嘗試去除未知 effort 後補回合法預設
    const fam = raw.replace(/-(low|medium|high|xhigh)$/i, '');
    if (cachedModelsSet.has(`${fam}-high`)) return `${fam}-high`;
    if (cachedModelsSet.has(`${fam}-medium`)) return `${fam}-medium`;
    if (cachedModelsSet.has(fam)) return fam;
    return 'gemini-4-neon-high';
}

export function isCliThreadId(id) {
    return typeof id === 'string' && /^cli_[a-z0-9_-]{6,64}$/i.test(id);
}

function threadFilePath(threadId) {
    if (!isCliThreadId(threadId)) throw Object.assign(new Error('不合法的 CLI 對話 ID'), { statusCode: 400 });
    ensureThreadsDir();
    return path.join(CLI_THREADS_DIR, `${threadId}.json`);
}

function loadCliThread(threadId) {
    const fp = threadFilePath(threadId);
    if (!fs.existsSync(fp)) return null;
    try {
        const raw = fs.readFileSync(fp, 'utf8').replace(/^\uFEFF/, '');
        return JSON.parse(raw);
    } catch (_) {
        return null;
    }
}

function saveCliThread(thread) {
    const fp = threadFilePath(thread.id);
    thread.updateTime = new Date().toISOString();
    fs.writeFileSync(fp, JSON.stringify(thread, null, 2), 'utf8');
}

export function listCliThreadsRaw() {
    ensureThreadsDir();
    const out = [];
    for (const name of fs.readdirSync(CLI_THREADS_DIR)) {
        if (!name.endsWith('.json')) continue;
        try {
            const raw = fs.readFileSync(path.join(CLI_THREADS_DIR, name), 'utf8').replace(/^\uFEFF/, '');
            const parsed = JSON.parse(raw);
            if (parsed && parsed.id) {
                // 若上次橋接異常中止留下假 RUNNING 狀態，自動修正為 IDLE
                if (parsed.runState === 'RUN_STATE_RUNNING' && !activeSessions.has(parsed.id)) {
                    parsed.runState = 'RUN_STATE_IDLE';
                    saveCliThread(parsed);
                }
                out.push(parsed);
            }
        } catch (_) {}
    }
    out.sort((a, b) => String(b.updateTime || '').localeCompare(String(a.updateTime || '')));
    return out;
}

export function formatCliThreadSummary(thread) {
    const msgs = Array.isArray(thread.messages) ? thread.messages : [];
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    const lastPending = [...msgs].reverse().find((m) => m.questionCard && m.questionCard.status === 'pending');
    const runner = activeSessions.get(thread.id);
    const isRunningNow = Boolean(runner && runner.turnRunning);
    const hasPendingQ = !isRunningNow && Boolean(lastPending);
    const runState = isRunningNow
        ? 'RUN_STATE_RUNNING'
        : (hasPendingQ ? 'RUN_STATE_WAITING_USER' : 'RUN_STATE_IDLE');

    return {
        id: thread.id,
        agyConversationId: thread.agyConversationId || '',
        engine: 'agy-cli',
        title: String(thread.title || 'Antigravity 對話').trim(),
        summary: lastUser ? String(lastUser.text || '').slice(0, 120) : '',
        runState,
        updateTime: thread.updateTime || thread.createTime || new Date().toISOString(),
        createTime: thread.createTime || new Date().toISOString(),
        pinned: Boolean(thread.pinned),
        starred: Boolean(thread.starred),
        archived: Boolean(thread.archived),
        tags: Array.isArray(thread.tags) ? thread.tags : ['agy-cli'],
        hasTranscript: true,
        lastModel: thread.model || 'gemini-4-neon-xhigh',
        hasPendingQuestion: hasPendingQ,
        pendingQuestionCount: hasPendingQ ? (lastPending.questionCard.questions?.length || 1) : 0,
        streamLive: Boolean(runner && !runner.closed)
    };
}

function pickCrossFamilyFallback(failedModel) {
    const low = String(failedModel || '').toLowerCase();
    if (low.includes('claude')) {
        return { family: 'gemini-4-neon', effort: 'high', label: 'Gemini 4 Neon · 高' };
    }
    return { family: 'claude-sonnet-5-5', effort: 'high', label: 'Claude Sonnet 5.5 · 高' };
}

export function getCliThreadDetail(threadId, opts = {}) {
    const thread = loadCliThread(threadId);
    if (!thread) return null;
    const limit = Math.max(15, Math.min(180, Number(opts.limit) || 60));
    const before = opts.before !== undefined && opts.before !== null && opts.before !== '' ? Number(opts.before) : null;
    const allMsgs = Array.isArray(thread.messages) ? thread.messages : [];
    const totalTurns = allMsgs.length;
    let filtered = allMsgs;
    if (Number.isFinite(before)) {
        filtered = allMsgs.filter((m) => Number(m.stepIndex) < before);
    }
    const hasMore = filtered.length > limit;
    const slice = filtered.slice(-limit);
    const pendingMsg = [...allMsgs].reverse().find((m) => m.questionCard && m.questionCard.status === 'pending');

    const health = thread.health && typeof thread.health === 'object'
        ? thread.health
        : { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 };

    return {
        conversation: formatCliThreadSummary(thread),
        messages: slice,
        totalTurns,
        hasMore,
        oldestStepIndex: slice.length > 0 ? slice[0].stepIndex : null,
        artifacts: [],
        pendingQuestion: pendingMsg ? pendingMsg.questionCard : null,
        health
    };
}

function summarizeToolDetail(toolName, params) {
    if (!params || typeof params !== 'object') return '';
    const picks = [
        params.CommandLine,
        params.command,
        params.Path,
        params.TargetFile,
        params.AbsolutePath,
        params.DirectoryPath,
        params.SearchPath,
        params.Query,
        params.query,
        params.Url,
        params.url,
        params.toolSummary
    ].filter((v) => typeof v === 'string' && v.trim());
    if (picks.length > 0) return picks[0].trim().slice(0, 180);
    try {
        const s = JSON.stringify(params);
        return s.length > 160 ? `${s.slice(0, 160)}…` : s;
    } catch (_) {
        return '';
    }
}

function normalizeQuestionCardFromTool(toolInfo, stepIdx) {
    const qs = toolInfo?.parameters?.questions;
    if (!Array.isArray(qs) || qs.length === 0) return null;
    const normalized = qs
        .filter((q) => q && typeof q.question === 'string')
        .map((q, idx) => ({
            idx,
            question: String(q.question || '').trim(),
            isMultiSelect: Boolean(q.is_multi_select),
            options: Array.isArray(q.options) ? q.options.map((o) => String(o || '').trim()).filter(Boolean) : []
        }));
    if (normalized.length === 0) return null;
    return {
        id: `q_cli_${stepIdx}_${Date.now().toString(36)}`,
        status: 'pending',
        questions: normalized
    };
}

function scheduleRunnerSave(runner) {
    if (runner.saveTimer) return;
    runner.saveTimer = setTimeout(() => {
        runner.saveTimer = null;
        try { saveCliThread(runner.thread); } catch (_) {}
    }, 220);
}

function flushRunnerSave(runner) {
    if (runner.saveTimer) {
        clearTimeout(runner.saveTimer);
        runner.saveTimer = null;
    }
    try { saveCliThread(runner.thread); } catch (_) {}
}

function resetRunnerIdleTimer(runner) {
    if (runner.idleTimer) clearTimeout(runner.idleTimer);
    runner.idleTimer = setTimeout(() => {
        if (!runner.turnRunning && !runner.closed) {
            closeSessionRunner(runner.thread.id, false);
        }
    }, IDLE_REAP_MS);
}

function closeSessionRunner(threadId, forceKill = false) {
    const runner = activeSessions.get(threadId);
    if (!runner) return;
    if (runner.idleTimer) { clearTimeout(runner.idleTimer); runner.idleTimer = null; }
    if (runner.saveTimer) { clearTimeout(runner.saveTimer); runner.saveTimer = null; }
    runner.closed = true;
    activeSessions.delete(threadId);
    try {
        if (forceKill) {
            runner.proc.kill('SIGTERM');
        } else {
            runner.proc.stdin.end();
        }
    } catch (_) {
        try { runner.proc.kill(); } catch (__) {}
    }
}

function ensureActiveAssistantMessage(runner) {
    if (runner.activeAssistantMsg) return runner.activeAssistantMsg;
    const msgs = runner.thread.messages;
    const nextIdx = msgs.length > 0 ? (Number(msgs[msgs.length - 1].stepIndex) || msgs.length) + 1 : 1;
    const msg = {
        stepIndex: nextIdx,
        role: 'assistant',
        kind: 'assistant',
        model: runner.model,
        text: '',
        thinking: '',
        toolCalls: [],
        questionCard: null,
        timestamp: new Date().toISOString()
    };
    msgs.push(msg);
    runner.activeAssistantMsg = msg;
    return msg;
}

function dispatchNextQueuedPrompt(runner) {
    if (runner.closed || runner.turnRunning) return;
    if (!runner.queue || runner.queue.length === 0) {
        resetRunnerIdleTimer(runner);
        return;
    }
    const nextItem = runner.queue.shift();
    runner.turnRunning = true;
    runner.activeAssistantMsg = null;
    runner.thread.runState = 'RUN_STATE_RUNNING';
    runner.thread.health = { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 };
    if (runner.idleTimer) { clearTimeout(runner.idleTimer); runner.idleTimer = null; }
    flushRunnerSave(runner);

    try {
        const line = JSON.stringify({ event: 'user', message: { content: nextItem.content } }) + '\n';
        runner.proc.stdin.write(line);
    } catch (err) {
        runner.turnRunning = false;
        runner.thread.runState = 'RUN_STATE_IDLE';
        const m = ensureActiveAssistantMessage(runner);
        m.text = `送出訊息至 agy CLI 失敗：${err?.message || err}`;
        flushRunnerSave(runner);
        closeSessionRunner(runner.thread.id, true);
    }
}

function handleCliStreamEvent(runner, ev) {
    if (!ev || typeof ev !== 'object') return;
    const evType = String(ev.event || '');

    if (evType === 'init') {
        const cid = String(ev.conversation_id || '').trim();
        if (cid) {
            runner.thread.agyConversationId = cid;
        }
        if (ev.init?.model) {
            runner.model = String(ev.init.model);
            runner.thread.model = runner.model;
        }
        flushRunnerSave(runner);
        return;
    }

    if (evType === 'step_update' && ev.step_update) {
        const su = ev.step_update;
        if (su.conversation_id && !runner.thread.agyConversationId) {
            runner.thread.agyConversationId = String(su.conversation_id);
        }
        const sType = String(su.step_type || '');
        if (sType === 'user_input') return;

        const msg = ensureActiveAssistantMessage(runner);
        if (sType === 'agent_response') {
            if (typeof su.text_delta === 'string' && su.text_delta.length > 0) {
                msg.text += su.text_delta;
            }
            if (typeof su.thinking_delta === 'string' && su.thinking_delta.length > 0) {
                msg.thinking += su.thinking_delta;
            }
            scheduleRunnerSave(runner);
            return;
        }

        if (sType === 'tool' || su.tool_name || su.tool_info) {
            const tName = String(su.tool_name || su.tool_info?.name || 'tool');
            const detail = summarizeToolDetail(tName, su.tool_info?.parameters);
            const toolKey = `${su.step_index ?? ''}:${tName}`;
            const existing = msg.toolCalls.find((t) => t._key === toolKey);
            const dur = Number.isFinite(Number(su.duration_seconds)) ? ` (${Number(su.duration_seconds).toFixed(1)}s)` : '';
            const errSuffix = su.tool_info?.error?.message ? ` [錯誤: ${String(su.tool_info.error.message).slice(0, 80)}]` : '';
            const fullDetail = `${detail}${dur}${errSuffix}`.trim();

            if (existing) {
                existing.detail = fullDetail || existing.detail;
                existing.state = su.state || existing.state;
            } else {
                msg.toolCalls.push({ _key: toolKey, name: tName, detail: fullDetail, state: su.state || 'DONE' });
            }

            if (tName === 'ask_question' && su.tool_info?.parameters) {
                const qCard = normalizeQuestionCardFromTool(su.tool_info, su.step_index || 0);
                if (qCard) msg.questionCard = qCard;
            }
            scheduleRunnerSave(runner);
            return;
        }

        if (su.subagent_info && Array.isArray(su.subagent_info.subagents)) {
            for (const sa of su.subagent_info.subagents) {
                const key = `sa:${sa.conversation_id || sa.role || ''}`;
                if (!msg.toolCalls.some((t) => t._key === key)) {
                    msg.toolCalls.push({
                        _key: key,
                        name: `subagent:${sa.type_name || 'agent'}`,
                        detail: String(sa.role || sa.conversation_id || ''),
                        state: su.state || 'DONE'
                    });
                }
            }
            scheduleRunnerSave(runner);
        }
        return;
    }

    if (evType === 'result' && ev.result) {
        const res = ev.result;
        if (res.conversation_id && !runner.thread.agyConversationId) {
            runner.thread.agyConversationId = String(res.conversation_id);
        }
        const msg = ensureActiveAssistantMessage(runner);
        const status = String(res.status || 'SUCCESS').toUpperCase();
        const finalResp = typeof res.response === 'string' ? res.response.trim() : '';

        if (status === 'ERROR' || res.error) {
            const errMsg = String(res.error || 'Antigravity CLI 執行失敗');
            if (!msg.text.trim()) {
                msg.text = `執行發生錯誤：${errMsg}`;
            } else {
                msg.text += `\n\n（執行錯誤：${errMsg}）`;
            }
            const isQuota = /quota|limit|exhausted|429|rate.?limit|credit/i.test(errMsg);
            const isSlow = /capacity|overloaded|unavailable|503|timeout/i.test(errMsg);
            runner.thread.health = {
                level: isQuota ? 'quota' : (isSlow ? 'slow' : 'ok'),
                quotaExhausted: isQuota,
                congested: isSlow,
                retryCount: 1,
                affectedModel: runner.model,
                lastErrorAt: new Date().toISOString(),
                lastErrorText: errMsg.slice(0, 260),
                suggestedFallback: (isQuota || isSlow) ? pickCrossFamilyFallback(runner.model) : null
            };
        } else if (finalResp && !msg.text.trim()) {
            msg.text = finalResp;
        } else if (finalResp && finalResp.length > msg.text.trim().length + 4) {
            msg.text = finalResp;
        }

        // 清理內部暫存鍵
        if (Array.isArray(msg.toolCalls)) {
            msg.toolCalls = msg.toolCalls.map(({ name, detail, state }) => ({ name, detail, state }));
        }
        msg.timestamp = new Date().toISOString();
        if (res.usage && typeof res.usage === 'object') {
            runner.thread.lastUsage = res.usage;
        }

        runner.turnRunning = false;
        runner.activeAssistantMsg = null;
        runner.thread.runState = msg.questionCard ? 'RUN_STATE_WAITING_USER' : 'RUN_STATE_IDLE';
        flushRunnerSave(runner);

        // 執行完一輪後背景刷新配額快取（不阻塞）
        void fetchAgyUsage(true).catch(() => {});

        dispatchNextQueuedPrompt(runner);
    }
}

function spawnSessionRunner(thread, modelSlug) {
    const bin = resolveAgyBinary();
    if (!bin) {
        throw Object.assign(new Error('本機尚未安裝官方 Antigravity CLI (agy)，請於電腦執行官方安裝腳本'), { statusCode: 503 });
    }
    const effectiveModel = normalizeCliModelSlug(modelSlug || thread.model);
    const args = [
        '--input-format', 'stream-json',
        '--output-format', 'stream-json',
        '--dangerously-skip-permissions',
        '--model', effectiveModel
    ];
    if (thread.agyConversationId) {
        args.push('--conversation', thread.agyConversationId);
    }

    const env = {
        ...process.env,
        PATH: `${path.dirname(bin)}${path.delimiter}${process.env.PATH || ''}`
    };

    const proc = spawn(bin, args, {
        cwd: PROJECT_DIR,
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
    });

    const runner = {
        proc,
        thread,
        model: effectiveModel,
        turnRunning: false,
        activeAssistantMsg: null,
        queue: [],
        stdoutBuf: '',
        stderrTail: [],
        saveTimer: null,
        idleTimer: null,
        closed: false
    };

    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
        runner.stdoutBuf += chunk;
        let nlIdx;
        while ((nlIdx = runner.stdoutBuf.indexOf('\n')) >= 0) {
            const line = runner.stdoutBuf.slice(0, nlIdx).trim();
            runner.stdoutBuf = runner.stdoutBuf.slice(nlIdx + 1);
            if (!line) continue;
            try {
                const parsed = JSON.parse(line);
                handleCliStreamEvent(runner, parsed);
            } catch (_) {
                // 非 JSON 診斷輸出安全忽略
            }
        }
    });

    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
        for (const l of String(chunk || '').split(/\r?\n/)) {
            const trimmed = l.trim();
            if (!trimmed) continue;
            runner.stderrTail.push(trimmed.slice(0, 260));
            if (runner.stderrTail.length > 20) runner.stderrTail.shift();
        }
    });

    proc.on('close', (code) => {
        if (runner.idleTimer) { clearTimeout(runner.idleTimer); runner.idleTimer = null; }
        runner.closed = true;
        if (activeSessions.get(thread.id) === runner) {
            activeSessions.delete(thread.id);
        }
        if (runner.turnRunning) {
            runner.turnRunning = false;
            const msg = ensureActiveAssistantMessage(runner);
            const diag = runner.stderrTail.slice(-3).join(' | ');
            if (!msg.text.trim()) {
                msg.text = diag
                    ? `官方 agy CLI 工作階段結束（代碼 ${code}）：${diag}`
                    : `官方 agy CLI 工作階段已中止（代碼 ${code}）。可隨時繼續輸入訊息自動續接。`;
            }
            if (/auth|login|credential/i.test(diag)) {
                runner.thread.health = {
                    level: 'quota',
                    quotaExhausted: true,
                    congested: false,
                    retryCount: 1,
                    affectedModel: runner.model,
                    lastErrorAt: new Date().toISOString(),
                    lastErrorText: diag.slice(0, 260)
                };
            }
            runner.activeAssistantMsg = null;
            runner.thread.runState = 'RUN_STATE_IDLE';
            flushRunnerSave(runner);
        }
    });

    proc.on('error', (err) => {
        runner.stderrTail.push(String(err?.message || err));
    });

    activeSessions.set(thread.id, runner);
    return runner;
}

function enqueuePromptOnThread(thread, content, modelSlug) {
    const normalizedModel = normalizeCliModelSlug(modelSlug || thread.model);
    let runner = activeSessions.get(thread.id);

    // 若使用者切換了不同模型且當前閒置，無縫以新模型重啟並沿用同一個 agyConversationId
    if (runner && !runner.closed && runner.model !== normalizedModel && !runner.turnRunning && thread.agyConversationId) {
        closeSessionRunner(thread.id, false);
        runner = null;
    }

    if (!runner || runner.closed) {
        runner = spawnSessionRunner(thread, normalizedModel);
    } else {
        runner.thread = thread;
    }

    thread.model = runner.model;
    runner.queue.push({ content });
    dispatchNextQueuedPrompt(runner);
    return runner;
}

export function createCliThread({ prompt, model, title, attachmentPrefix = '' }) {
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) throw Object.assign(new Error('請輸入訊息內容'), { statusCode: 400 });
    const bin = resolveAgyBinary();
    if (!bin) throw Object.assign(new Error('本機尚未安裝官方 Antigravity CLI (agy)'), { statusCode: 503 });

    const nowIso = new Date().toISOString();
    const threadId = `cli_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const normalizedModel = normalizeCliModelSlug(model);
    const derivedTitle = String(title || cleanPrompt.replace(/\s+/g, ' ').slice(0, 32) || 'Antigravity 對話').trim();

    const thread = {
        id: threadId,
        agyConversationId: '',
        engine: 'agy-cli',
        title: derivedTitle,
        model: normalizedModel,
        pinned: false,
        starred: false,
        archived: false,
        tags: ['agy-cli'],
        runState: 'RUN_STATE_RUNNING',
        createTime: nowIso,
        updateTime: nowIso,
        health: { level: 'ok', quotaExhausted: false, congested: false, retryCount: 0 },
        messages: [
            {
                stepIndex: 1,
                role: 'user',
                kind: 'user',
                text: cleanPrompt,
                timestamp: nowIso
            }
        ]
    };

    saveCliThread(thread);
    const fullContent = `${attachmentPrefix || ''}${cleanPrompt}`;
    enqueuePromptOnThread(thread, fullContent, normalizedModel);
    return formatCliThreadSummary(thread);
}

export function appendCliMessage(threadId, { prompt, model, attachmentPrefix = '' }) {
    const thread = loadCliThread(threadId);
    if (!thread) throw Object.assign(new Error('找不到指定的 CLI 對話'), { statusCode: 404 });
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) throw Object.assign(new Error('請輸入訊息內容'), { statusCode: 400 });

    const msgs = Array.isArray(thread.messages) ? thread.messages : [];
    // 若先前有未結案的問答卡，標記為已回答
    for (const m of msgs) {
        if (m.questionCard && m.questionCard.status === 'pending') {
            m.questionCard.status = 'answered';
        }
    }
    const nextIdx = msgs.length > 0 ? (Number(msgs[msgs.length - 1].stepIndex) || msgs.length) + 1 : 1;
    msgs.push({
        stepIndex: nextIdx,
        role: 'user',
        kind: 'user',
        text: cleanPrompt,
        timestamp: new Date().toISOString()
    });
    thread.messages = msgs;
    const normalizedModel = normalizeCliModelSlug(model || thread.model);
    thread.model = normalizedModel;
    saveCliThread(thread);

    const fullContent = `${attachmentPrefix || ''}${cleanPrompt}`;
    enqueuePromptOnThread(thread, fullContent, normalizedModel);
    return formatCliThreadSummary(thread);
}

export function answerCliQuestion(threadId, { answers, rawText, model }) {
    const lines = [];
    if (Array.isArray(answers)) {
        answers.forEach((a, idx) => {
            const picked = Array.isArray(a.selected) ? a.selected.filter(Boolean) : [];
            const custom = String(a.customText || '').trim();
            if (custom) picked.push(custom);
            const qLabel = a.question ? `（${String(a.question).slice(0, 48)}）` : '';
            lines.push(`A${idx + 1}${qLabel}: ${picked.join('、') || '（依推薦方案）'}`);
        });
    }
    const formatted = lines.length > 0 ? lines.join('\n') : String(rawText || '').trim();
    if (!formatted) throw Object.assign(new Error('請至少選擇一個選項或輸入回覆'), { statusCode: 400 });
    return appendCliMessage(threadId, { prompt: formatted, model });
}

export function cancelCliTurn(threadId) {
    const thread = loadCliThread(threadId);
    if (!thread) throw Object.assign(new Error('找不到指定的 CLI 對話'), { statusCode: 404 });
    const runner = activeSessions.get(threadId);
    if (runner) {
        runner.queue = [];
        closeSessionRunner(threadId, true);
    }
    thread.runState = 'RUN_STATE_IDLE';
    saveCliThread(thread);
    return formatCliThreadSummary(thread);
}

export function updateCliThreadMeta(threadId, patch = {}) {
    const thread = loadCliThread(threadId);
    if (!thread) throw Object.assign(new Error('找不到指定的 CLI 對話'), { statusCode: 404 });
    if (typeof patch.title === 'string' && patch.title.trim()) thread.title = patch.title.trim().slice(0, 120);
    if (typeof patch.pinned === 'boolean') thread.pinned = patch.pinned;
    if (typeof patch.starred === 'boolean') thread.starred = patch.starred;
    if (typeof patch.archived === 'boolean') thread.archived = patch.archived;
    if (Array.isArray(patch.tags)) thread.tags = patch.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12);
    saveCliThread(thread);
    return formatCliThreadSummary(thread);
}

export function deleteCliThread(threadId) {
    closeSessionRunner(threadId, true);
    const fp = threadFilePath(threadId);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    return { deletedId: threadId };
}

export function shutdownAllCliSessions() {
    for (const id of Array.from(activeSessions.keys())) {
        closeSessionRunner(id, false);
    }
}

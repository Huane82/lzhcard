/**
 * LZHCard v19.1.0 — 跨網無損互傳核心模組 (scripts/drop-vault.mjs)
 *
 * 設計重點：
 * - 獨立專用資料夾：C:\Users\<user>\Downloads\LZHCard-Drop（與 LocalSend 分離）
 * - 不限副檔名、原始位元組 4 MB 分塊直傳（單檔最高 2 GiB）、完成後串流計算 SHA-256 驗證無損
 * - 7 天自動清理過期實體檔案（啟動、定時每 30 分鐘、存取前皆執行）；文字紀錄上限最新 200 則
 * - 電腦端資料夾自動納管（直接拖入 LZHCard-Drop 的檔案 2 秒內同步至手機）
 * - 支援 Windows 系統剪貼簿 UTF-8 雙向讀寫，以及在檔案總管開啟位置
 * - 透過單檔短效 HMAC-SHA256 票券提供 HTTP 206 Range 串流預覽與原檔無損下載
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';

export const DROP_DIR = path.join(os.homedir(), 'Downloads', 'LZHCard-Drop');
const INDEX_FILE = path.join(DROP_DIR, '.lzhcard-drop-index.json');
const UPLOADS_DIR = path.join(DROP_DIR, '.uploading');

export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB
export const DEFAULT_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB
export const MAX_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB
export const FILE_RETENTION_DAYS = 7;
export const FILE_RETENTION_MS = FILE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const MAX_TEXT_ITEMS = 200;
export const MAX_TEXT_LENGTH = 500_000;
const UPLOAD_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const TICKET_TTL_MS = 10 * 60 * 1000; // 10 分鐘短效下載／預覽票券

const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const MIME_MAP = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.avif': 'image/avif',
    '.svg': 'image/svg+xml',
    '.heic': 'image/heic',
    '.heif': 'image/heif',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.flac': 'audio/flac',
    '.ogg': 'audio/ogg',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.zip': 'application/zip',
    '.7z': 'application/x-7z-compressed',
    '.rar': 'application/vnd.rar',
    '.apk': 'application/vnd.android.package-archive',
    '.ipa': 'application/octet-stream',
    '.exe': 'application/vnd.microsoft.portable-executable'
};

let vaultIndex = {
    version: 1,
    revision: 1,
    updatedAt: Date.now(),
    items: []
};

const uploadSessions = new Map();
let watcherStarted = false;
let cleanupTimer = null;
let lastSyncAt = 0;

function ensureDirs() {
    if (!fs.existsSync(DROP_DIR)) fs.mkdirSync(DROP_DIR, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function guessMimeType(fileName, fallback = 'application/octet-stream') {
    const ext = path.extname(String(fileName || '')).toLowerCase();
    return MIME_MAP[ext] || (fallback && typeof fallback === 'string' ? fallback : 'application/octet-stream');
}

export function sanitizeFileName(rawName) {
    let base = path.basename(String(rawName || 'file.bin').replace(/\\/g, '/')).trim();
    // 移除控制字元與 Windows 禁止字元，保留完整中文、日文、空格與原始副檔名
    base = base.replace(/[\x00-\x1f<>:"/\\|?*]/g, '_').replace(/\.+$/g, '').trim();
    if (!base || base === '.' || base === '..') base = 'file.bin';
    const ext = path.extname(base);
    let stem = ext ? base.slice(0, -ext.length) : base;
    if (!stem) stem = 'file';
    if (WINDOWS_RESERVED_RE.test(stem)) stem = `_${stem}`;
    // 限制檔名長度但完整保留副檔名
    const maxStemLen = Math.max(16, 170 - ext.length);
    if (stem.length > maxStemLen) stem = stem.slice(0, maxStemLen).trim();
    // 禁止以點開頭避免被視為系統隱藏索引檔
    if (stem.startsWith('.')) stem = `file_${stem.replace(/^\.+/, '')}`;
    return `${stem}${ext}`;
}

export function safeResolveDropFile(storedName) {
    const name = String(storedName || '').trim();
    if (!name || name.startsWith('.') || path.basename(name) !== name || name.includes('..') || name.includes('/') || name.includes('\\')) {
        return null;
    }
    const root = path.resolve(DROP_DIR);
    const full = path.resolve(root, name);
    if (!full.startsWith(root + path.sep)) return null;
    return full;
}

function resolveUniqueFileName(safeName) {
    ensureDirs();
    const ext = path.extname(safeName);
    const stem = ext ? safeName.slice(0, -ext.length) : safeName;
    let candidate = safeName;
    let counter = 2;
    while (fs.existsSync(path.join(DROP_DIR, candidate))) {
        candidate = `${stem} (${counter})${ext}`;
        counter += 1;
        if (counter > 9999) {
            candidate = `${stem}_${Date.now()}${ext}`;
            break;
        }
    }
    return candidate;
}

function loadIndexFromDisk() {
    ensureDirs();
    try {
        if (fs.existsSync(INDEX_FILE)) {
            const raw = fs.readFileSync(INDEX_FILE, 'utf8').replace(/^\uFEFF/, '').trim();
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.items)) {
                    vaultIndex = {
                        version: 1,
                        revision: Number(parsed.revision) || 1,
                        updatedAt: Number(parsed.updatedAt) || Date.now(),
                        items: parsed.items
                    };
                }
            }
        }
    } catch (_) {
        vaultIndex = { version: 1, revision: 1, updatedAt: Date.now(), items: [] };
    }
}

function saveIndexToDisk() {
    ensureDirs();
    vaultIndex.updatedAt = Date.now();
    const tmpPath = `${INDEX_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(vaultIndex, null, 2), 'utf8');
    try {
        fs.renameSync(tmpPath, INDEX_FILE);
    } catch (_) {
        fs.copyFileSync(tmpPath, INDEX_FILE);
        try { fs.unlinkSync(tmpPath); } catch (__) {}
    }
}

function bumpRevision() {
    vaultIndex.revision = (Number(vaultIndex.revision) || 0) + 1;
    saveIndexToDisk();
}

function computeFileSha256(absPath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const rs = fs.createReadStream(absPath);
        rs.on('data', (chunk) => hash.update(chunk));
        rs.on('end', () => resolve(hash.digest('hex')));
        rs.on('error', reject);
    });
}

function classifyMediaKind(mime, fileName) {
    const m = String(mime || '').toLowerCase();
    const ext = path.extname(String(fileName || '')).toLowerCase();
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif'].includes(ext) || /^image\/(png|jpeg|webp|gif|bmp|avif)/.test(m)) {
        return 'image';
    }
    if (['.heic', '.heif', '.dng', '.raw', '.cr2', '.nef', '.arw'].includes(ext) || m.startsWith('image/')) {
        return 'image-raw';
    }
    if (['.mp4', '.m4v', '.mov', '.webm'].includes(ext) || /^video\/(mp4|webm|quicktime)/.test(m)) {
        return 'video';
    }
    if (['.mp3', '.wav', '.m4a', '.ogg', '.flac'].includes(ext) || m.startsWith('audio/')) {
        return 'audio';
    }
    return 'file';
}

export function syncFolderWithIndex(force = false) {
    ensureDirs();
    const now = Date.now();
    if (!force && now - lastSyncAt < 800) return false;
    lastSyncAt = now;

    let changed = false;
    let diskEntries = [];
    try {
        diskEntries = fs.readdirSync(DROP_DIR, { withFileTypes: true });
    } catch (_) {
        return false;
    }

    const diskFileMap = new Map();
    for (const ent of diskEntries) {
        if (!ent.isFile()) continue;
        if (ent.name.startsWith('.')) continue;
        const absPath = safeResolveDropFile(ent.name);
        if (!absPath) continue;
        try {
            const st = fs.statSync(absPath);
            diskFileMap.set(ent.name, st);
        } catch (_) {}
    }

    // 1. 移除實體已遭手動刪除的檔案索引
    const nextItems = [];
    const knownStoredNames = new Set();
    for (const item of vaultIndex.items) {
        if (!item) continue;
        if (item.kind === 'file') {
            const st = diskFileMap.get(item.storedName);
            if (!st) {
                changed = true;
                continue;
            }
            knownStoredNames.add(item.storedName);
            if (st.size !== item.size) {
                item.size = st.size;
                changed = true;
            }
        }
        nextItems.push(item);
    }

    // 2. 自動納管電腦端直接拖入 LZHCard-Drop 的新檔案
    for (const [name, st] of diskFileMap.entries()) {
        if (knownStoredNames.has(name)) continue;
        const createdAt = Math.min(now, Math.round(st.mtimeMs || st.birthtimeMs || now));
        const mime = guessMimeType(name);
        const newItem = {
            id: `f_${crypto.randomBytes(8).toString('hex')}`,
            kind: 'file',
            name,
            storedName: name,
            size: st.size,
            mime,
            mediaType: classifyMediaKind(mime, name),
            sha256: '',
            sender: 'Windows 電腦資料夾',
            source: 'pc-folder',
            createdAt,
            expiresAt: createdAt + FILE_RETENTION_MS
        };
        nextItems.unshift(newItem);
        changed = true;
        // 針對 <= 64MB 本機拖入檔背景補算 SHA-256 校驗碼
        if (st.size <= 64 * 1024 * 1024) {
            const absPath = safeResolveDropFile(name);
            if (absPath) {
                computeFileSha256(absPath).then((hex) => {
                    const hit = vaultIndex.items.find((x) => x.id === newItem.id);
                    if (hit && !hit.sha256) {
                        hit.sha256 = hex;
                        bumpRevision();
                    }
                }).catch(() => {});
            }
        }
    }

    if (changed) {
        vaultIndex.items = nextItems;
        bumpRevision();
    }
    return changed;
}

export function runDropCleanup() {
    ensureDirs();
    const now = Date.now();
    let removedFiles = 0;
    let removedTexts = 0;
    let removedParts = 0;
    let changed = false;

    const kept = [];
    const textItems = [];

    for (const item of vaultIndex.items) {
        if (!item) continue;
        if (item.kind === 'file') {
            const expiresAt = Number(item.expiresAt) || (Number(item.createdAt || now) + FILE_RETENTION_MS);
            if (now > expiresAt) {
                const absPath = safeResolveDropFile(item.storedName);
                if (absPath && fs.existsSync(absPath)) {
                    try { fs.unlinkSync(absPath); } catch (_) {}
                }
                removedFiles += 1;
                changed = true;
                continue;
            }
            kept.push(item);
        } else if (item.kind === 'text') {
            textItems.push(item);
        }
    }

    // 文字紀錄保留最新 MAX_TEXT_ITEMS (200) 則
    textItems.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    if (textItems.length > MAX_TEXT_ITEMS) {
        removedTexts = textItems.length - MAX_TEXT_ITEMS;
        textItems.length = MAX_TEXT_ITEMS;
        changed = true;
    }

    const merged = [...kept, ...textItems].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));

    // 清理超過 12 小時未完成的上傳 .part 暫存檔
    for (const [uploadId, sess] of uploadSessions.entries()) {
        if (now - (sess.updatedAt || sess.createdAt) > UPLOAD_SESSION_TTL_MS) {
            try { if (fs.existsSync(sess.partPath)) fs.unlinkSync(sess.partPath); } catch (_) {}
            uploadSessions.delete(uploadId);
            removedParts += 1;
        }
    }
    try {
        for (const ent of fs.readdirSync(UPLOADS_DIR, { withFileTypes: true })) {
            if (!ent.isFile()) continue;
            const p = path.join(UPLOADS_DIR, ent.name);
            const active = Array.from(uploadSessions.values()).some((s) => path.resolve(s.partPath) === path.resolve(p));
            if (active) continue;
            try {
                const st = fs.statSync(p);
                if (now - st.mtimeMs > UPLOAD_SESSION_TTL_MS) {
                    fs.unlinkSync(p);
                    removedParts += 1;
                }
            } catch (_) {}
        }
    } catch (_) {}

    if (changed) {
        vaultIndex.items = merged;
        bumpRevision();
    }

    return { removedFiles, removedTexts, removedParts };
}

export function initDropVault() {
    ensureDirs();
    loadIndexFromDisk();
    syncFolderWithIndex(true);
    runDropCleanup();

    if (!watcherStarted) {
        watcherStarted = true;
        let debounce = null;
        try {
            const w = fs.watch(DROP_DIR, { persistent: false }, (_eventType, filename) => {
                if (filename && String(filename).startsWith('.')) return;
                if (debounce) clearTimeout(debounce);
                debounce = setTimeout(() => {
                    try { syncFolderWithIndex(true); } catch (_) {}
                }, 400);
            });
            w.on('error', () => {});
        } catch (_) {}
    }

    if (!cleanupTimer) {
        cleanupTimer = setInterval(() => {
            try {
                syncFolderWithIndex(true);
                runDropCleanup();
            } catch (_) {}
        }, 30 * 60 * 1000);
        if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();
    }
}

export function getDropState() {
    syncFolderWithIndex(false);
    runDropCleanup();
    let totalBytes = 0;
    let fileCount = 0;
    let textCount = 0;
    const now = Date.now();
    const items = vaultIndex.items
        .slice()
        .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
        .map((item) => {
            if (item.kind === 'file') {
                fileCount += 1;
                totalBytes += Number(item.size) || 0;
                const expiresAt = Number(item.expiresAt) || (Number(item.createdAt) + FILE_RETENTION_MS);
                return {
                    ...item,
                    expiresAt,
                    remainingMs: Math.max(0, expiresAt - now)
                };
            }
            textCount += 1;
            return { ...item };
        });

    return {
        revision: vaultIndex.revision,
        updatedAt: vaultIndex.updatedAt,
        dropDir: DROP_DIR,
        maxFileBytes: MAX_FILE_BYTES,
        chunkBytes: DEFAULT_CHUNK_BYTES,
        retentionDays: FILE_RETENTION_DAYS,
        maxTextItems: MAX_TEXT_ITEMS,
        stats: {
            totalBytes,
            fileCount,
            textCount,
            activeUploads: uploadSessions.size
        },
        items
    };
}

export function addDropText({ text, sender = '未知裝置' }) {
    const rawText = String(text ?? '');
    if (!rawText.trim()) {
        throw Object.assign(new Error('文字內容不可為空'), { statusCode: 400 });
    }
    if (rawText.length > MAX_TEXT_LENGTH) {
        throw Object.assign(new Error(`單則文字長度上限為 ${MAX_TEXT_LENGTH} 字元`), { statusCode: 413 });
    }
    const now = Date.now();
    const item = {
        id: `t_${crypto.randomBytes(8).toString('hex')}`,
        kind: 'text',
        text: rawText,
        length: rawText.length,
        sender: String(sender || '未知裝置').slice(0, 60),
        createdAt: now
    };
    vaultIndex.items.unshift(item);
    // 立即套用 200 則上限
    let seenTexts = 0;
    vaultIndex.items = vaultIndex.items.filter((x) => {
        if (x.kind !== 'text') return true;
        seenTexts += 1;
        return seenTexts <= MAX_TEXT_ITEMS;
    });
    bumpRevision();
    return item;
}

export function initDropUpload({ name, size, mime, sender = '未知裝置' }) {
    ensureDirs();
    const numericSize = Number(size);
    if (!Number.isFinite(numericSize) || numericSize < 0) {
        throw Object.assign(new Error('無效的檔案大小'), { statusCode: 400 });
    }
    if (numericSize > MAX_FILE_BYTES) {
        throw Object.assign(new Error('單一檔案大小不可超過 2 GB'), { statusCode: 413 });
    }
    const safeName = sanitizeFileName(name);
    const uploadId = `up_${crypto.randomBytes(10).toString('hex')}`;
    const partPath = path.join(UPLOADS_DIR, `${uploadId}.part`);
    // 建立空檔供隨機偏移寫入
    fs.writeFileSync(partPath, Buffer.alloc(0));

    const now = Date.now();
    const session = {
        uploadId,
        name: safeName,
        size: numericSize,
        mime: guessMimeType(safeName, mime),
        sender: String(sender || '未知裝置').slice(0, 60),
        partPath,
        receivedBytes: 0,
        createdAt: now,
        updatedAt: now
    };
    uploadSessions.set(uploadId, session);
    return {
        uploadId,
        name: safeName,
        size: numericSize,
        chunkBytes: DEFAULT_CHUNK_BYTES,
        maxFileBytes: MAX_FILE_BYTES
    };
}

export function writeDropUploadChunk(uploadId, offset, req) {
    return new Promise((resolve, reject) => {
        const session = uploadSessions.get(String(uploadId || ''));
        if (!session) {
            return reject(Object.assign(new Error('找不到上傳工作階段或已過期'), { statusCode: 404 }));
        }
        const startOffset = Number(offset);
        if (!Number.isInteger(startOffset) || startOffset < 0 || startOffset > session.size) {
            return reject(Object.assign(new Error('無效的分塊位移 offset'), { statusCode: 400 }));
        }

        const chunks = [];
        let chunkSize = 0;
        let aborted = false;

        req.on('data', (buf) => {
            if (aborted) return;
            chunkSize += buf.length;
            if (chunkSize > MAX_CHUNK_BYTES) {
                aborted = true;
                req.destroy();
                return reject(Object.assign(new Error('單次分塊過大（上限 8 MB）'), { statusCode: 413 }));
            }
            if (startOffset + chunkSize > session.size) {
                aborted = true;
                req.destroy();
                return reject(Object.assign(new Error('上傳位元組超出宣告之檔案總大小'), { statusCode: 400 }));
            }
            chunks.push(buf);
        });

        req.on('error', (err) => {
            if (aborted) return;
            aborted = true;
            reject(err);
        });

        req.on('end', () => {
            if (aborted) return;
            const buffer = Buffer.concat(chunks);
            let fd = null;
            try {
                fd = fs.openSync(session.partPath, 'r+');
                fs.writeSync(fd, buffer, 0, buffer.length, startOffset);
                fs.closeSync(fd);
                fd = null;
                session.receivedBytes = Math.max(session.receivedBytes, startOffset + buffer.length);
                session.updatedAt = Date.now();
                resolve({
                    uploadId: session.uploadId,
                    offset: startOffset,
                    written: buffer.length,
                    receivedBytes: session.receivedBytes,
                    totalBytes: session.size
                });
            } catch (err) {
                if (fd !== null) {
                    try { fs.closeSync(fd); } catch (_) {}
                }
                reject(err);
            }
        });
    });
}

export async function completeDropUpload(uploadId) {
    const session = uploadSessions.get(String(uploadId || ''));
    if (!session) {
        throw Object.assign(new Error('找不到上傳工作階段或已過期'), { statusCode: 404 });
    }
    const st = fs.statSync(session.partPath);
    if (st.size !== session.size) {
        throw Object.assign(
            new Error(`檔案位元組不完整（預期 ${session.size}，實收 ${st.size}），請重試上傳`),
            { statusCode: 400 }
        );
    }

    const sha256 = await computeFileSha256(session.partPath);
    const storedName = resolveUniqueFileName(session.name);
    const destPath = safeResolveDropFile(storedName);
    if (!destPath) {
        throw Object.assign(new Error('不安全的目標檔名'), { statusCode: 400 });
    }

    try {
        fs.renameSync(session.partPath, destPath);
    } catch (_) {
        fs.copyFileSync(session.partPath, destPath);
        try { fs.unlinkSync(session.partPath); } catch (__) {}
    }
    uploadSessions.delete(uploadId);

    const now = Date.now();
    const item = {
        id: `f_${crypto.randomBytes(8).toString('hex')}`,
        kind: 'file',
        name: session.name,
        storedName,
        size: session.size,
        mime: session.mime,
        mediaType: classifyMediaKind(session.mime, storedName),
        sha256,
        sender: session.sender,
        source: 'upload',
        createdAt: now,
        expiresAt: now + FILE_RETENTION_MS
    };
    vaultIndex.items.unshift(item);
    bumpRevision();
    return {
        ...item,
        remainingMs: FILE_RETENTION_MS
    };
}

export function abortDropUpload(uploadId) {
    const session = uploadSessions.get(String(uploadId || ''));
    if (!session) return { aborted: false };
    try { if (fs.existsSync(session.partPath)) fs.unlinkSync(session.partPath); } catch (_) {}
    uploadSessions.delete(uploadId);
    return { aborted: true, uploadId };
}

export function deleteDropItem(itemId) {
    const idx = vaultIndex.items.findIndex((x) => x.id === itemId);
    if (idx === -1) {
        throw Object.assign(new Error('找不到指定的互傳項目'), { statusCode: 404 });
    }
    const [removed] = vaultIndex.items.splice(idx, 1);
    if (removed.kind === 'file') {
        const absPath = safeResolveDropFile(removed.storedName);
        if (absPath && fs.existsSync(absPath)) {
            try { fs.unlinkSync(absPath); } catch (_) {}
        }
    }
    bumpRevision();
    return { deleted: true, id: itemId, kind: removed.kind };
}

export function clearDropItems(scope = 'all') {
    const mode = ['all', 'files', 'texts'].includes(scope) ? scope : 'all';
    let removedFiles = 0;
    let removedTexts = 0;
    const kept = [];

    for (const item of vaultIndex.items) {
        const shouldRemove =
            mode === 'all' ||
            (mode === 'files' && item.kind === 'file') ||
            (mode === 'texts' && item.kind === 'text');
        if (!shouldRemove) {
            kept.push(item);
            continue;
        }
        if (item.kind === 'file') {
            const absPath = safeResolveDropFile(item.storedName);
            if (absPath && fs.existsSync(absPath)) {
                try { fs.unlinkSync(absPath); } catch (_) {}
            }
            removedFiles += 1;
        } else {
            removedTexts += 1;
        }
    }

    vaultIndex.items = kept;
    bumpRevision();
    return { cleared: true, scope: mode, removedFiles, removedTexts };
}

export function createDropStreamTicket(fileId, secretToken) {
    syncFolderWithIndex(false);
    const item = vaultIndex.items.find((x) => x.id === fileId && x.kind === 'file');
    if (!item) {
        throw Object.assign(new Error('找不到指定的檔案'), { statusCode: 404 });
    }
    const absPath = safeResolveDropFile(item.storedName);
    if (!absPath || !fs.existsSync(absPath)) {
        throw Object.assign(new Error('電腦端檔案已不存在'), { statusCode: 404 });
    }
    const exp = Date.now() + TICKET_TTL_MS;
    const expHex = exp.toString(16);
    const sig = crypto
        .createHmac('sha256', String(secretToken || ''))
        .update(`${fileId}|${expHex}`)
        .digest('hex');
    return {
        fileId,
        ticket: `${expHex}.${sig}`,
        expiresAt: exp,
        name: item.name,
        storedName: item.storedName,
        size: item.size,
        mime: item.mime
    };
}

export function verifyDropStreamTicket(fileId, ticket, secretToken) {
    const parts = String(ticket || '').split('.');
    if (parts.length !== 2) return false;
    const [expHex, sigHex] = parts;
    const exp = parseInt(expHex, 16);
    if (!Number.isFinite(exp) || Date.now() > exp) return false;
    const expected = crypto
        .createHmac('sha256', String(secretToken || ''))
        .update(`${fileId}|${expHex}`)
        .digest('hex');
    const a = Buffer.from(sigHex, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function encodeContentDisposition(fileName, asAttachment) {
    const type = asAttachment ? 'attachment' : 'inline';
    const asciiFallback = String(fileName || 'file.bin').replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    const utf8Encoded = encodeURIComponent(String(fileName || 'file.bin'))
        .replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
        .replace(/\*/g, '%2A');
    return `${type}; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}

export function streamDropFile(req, res, fileId, { download = false } = {}) {
    syncFolderWithIndex(false);
    const item = vaultIndex.items.find((x) => x.id === fileId && x.kind === 'file');
    if (!item) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: '找不到指定的檔案' }));
        return;
    }
    const absPath = safeResolveDropFile(item.storedName);
    if (!absPath || !fs.existsSync(absPath)) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: '檔案不存在於磁碟' }));
        return;
    }

    const st = fs.statSync(absPath);
    const total = st.size;
    const mime = download ? 'application/octet-stream' : guessMimeType(item.storedName, item.mime);
    const commonHeaders = {
        'Content-Type': mime,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': encodeContentDisposition(item.name || item.storedName, download)
    };
    if (item.sha256) commonHeaders['X-LZH-Drop-SHA256'] = item.sha256;

    const rangeHeader = String(req.headers.range || '');
    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader) && total > 0) {
        const [startStr, endStr] = rangeHeader.replace(/^bytes=/i, '').split('-');
        let start = startStr === '' ? Math.max(0, total - Number(endStr)) : Number(startStr);
        let end = endStr === '' ? total - 1 : Number(endStr);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= total || start > end) {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` });
            res.end();
            return;
        }
        const chunkLen = end - start + 1;
        res.writeHead(206, {
            ...commonHeaders,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': String(chunkLen)
        });
        if (req.method === 'HEAD') {
            res.end();
            return;
        }
        const rs = fs.createReadStream(absPath, { start, end });
        rs.on('error', () => { try { res.destroy(); } catch (_) {} });
        rs.pipe(res);
        return;
    }

    res.writeHead(200, {
        ...commonHeaders,
        'Content-Length': String(total)
    });
    if (req.method === 'HEAD') {
        res.end();
        return;
    }
    const rs = fs.createReadStream(absPath);
    rs.on('error', () => { try { res.destroy(); } catch (_) {} });
    rs.pipe(res);
}

export function readWindowsClipboard() {
    return new Promise((resolve, reject) => {
        const psCmd = '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $t = Get-Clipboard -Raw -ErrorAction SilentlyContinue; if ($null -ne $t) { [Console]::Out.Write($t) }';
        execFile(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psCmd],
            { windowsHide: true, timeout: 6000, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' },
            (err, stdout) => {
                if (err) return reject(new Error(`讀取電腦剪貼簿失敗：${err.message}`));
                resolve({ text: String(stdout || '') });
            }
        );
    });
}

export function writeWindowsClipboard(text) {
    return new Promise((resolve, reject) => {
        const content = String(text ?? '');
        if (content.length > MAX_TEXT_LENGTH) {
            return reject(Object.assign(new Error('寫入剪貼簿的文字過長'), { statusCode: 413 }));
        }
        const psCmd = '[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false); $t = [Console]::In.ReadToEnd(); Set-Clipboard -Value $t';
        const child = spawn(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', psCmd],
            { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
        );
        let stderr = '';
        const timer = setTimeout(() => {
            try { child.kill('SIGKILL'); } catch (_) {}
            reject(new Error('寫入電腦剪貼簿逾時'));
        }, 6000);

        child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
        child.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });
        child.on('close', (code) => {
            clearTimeout(timer);
            if (code !== 0) {
                return reject(new Error(`寫入電腦剪貼簿失敗：${stderr.trim() || `exit ${code}`}`));
            }
            resolve({ ok: true, length: content.length });
        });
        child.stdin.end(Buffer.from(content, 'utf8'));
    });
}

export function openDropInExplorer(fileId = '') {
    ensureDirs();
    let args = [DROP_DIR];
    if (fileId) {
        const item = vaultIndex.items.find((x) => x.id === fileId && x.kind === 'file');
        if (item) {
            const absPath = safeResolveDropFile(item.storedName);
            if (absPath && fs.existsSync(absPath)) {
                args = [`/select,${absPath}`];
            }
        }
    }
    try {
        const child = spawn('explorer.exe', args, { detached: true, stdio: 'ignore', windowsHide: false });
        child.unref();
        return { opened: true, target: args[0] };
    } catch (err) {
        throw Object.assign(new Error(`無法開啟檔案總管：${err.message}`), { statusCode: 500 });
    }
}

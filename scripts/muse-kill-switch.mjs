#!/usr/bin/env node
/**
 * LZHCard — Meta Muse 緊急切斷／恢復權限獨立工具 (scripts/muse-kill-switch.mjs)
 * 供「緊急切斷Muse權限.bat」與「恢復Muse權限.bat」一鍵呼叫：
 * - --kill    : 立刻切斷本機＋Cloudflare Edge 權限、廢棄舊 Token、中止執行中任務
 * - --restore : 重新簽發全新 Token 並恢復本機＋Cloudflare Edge 權限
 * - --status  : 檢視目前 Muse 安全整合狀態
 * - --sync    : 同步本機設定至 Cloudflare Edge
 */

import {
    killMuseAccess,
    restoreMuseAccess,
    syncStateToCloudflareEdge,
    getMuseStatusForAdmin
} from './muse-mcp-engine.mjs';

const PORT = Number(process.env.LZH_BRIDGE_PORT || 48620);
const args = process.argv.slice(2);
const mode = args.includes('--kill')
    ? 'kill'
    : (args.includes('--restore') ? 'restore' : (args.includes('--sync') ? 'sync' : 'status'));

async function notifyRunningBridge(endpoint, body = {}) {
    try {
        const fs = await import('node:fs');
        const path = await import('node:path');
        const secretPath = path.join('D:\\lzhcard', '.remote-bridge.secret.json');
        if (!fs.existsSync(secretPath)) return null;
        const sec = JSON.parse(fs.readFileSync(secretPath, 'utf8').replace(/^\uFEFF/, ''));
        if (!sec?.token) return null;
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 4000);
        try {
            const res = await fetch(`http://127.0.0.1:${PORT}${endpoint}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Lzh-Bridge-Token': sec.token
                },
                body: JSON.stringify(body),
                signal: controller.signal
            });
            return await res.json().catch(() => ({ ok: res.ok }));
        } finally {
            clearTimeout(t);
        }
    } catch (_) {
        return null;
    }
}

async function main() {
    if (mode === 'kill') {
        const reasonArg = args.find((a) => a.startsWith('--reason='));
        const reason = reasonArg ? reasonArg.slice('--reason='.length) : '主人透過電腦一鍵腳本緊急切斷 Muse 權限';
        // 若本機橋接運行中，透過橋接立即中止記憶體內的 agy 子行程；同時直接寫入檔案並鎖死 Cloudflare Edge
        await notifyRunningBridge('/api/muse/kill', { reason });
        const result = await killMuseAccess(reason);
        console.log('==================================================================');
        console.log('  [已緊急切斷] Meta Muse × Antigravity 權限已全面停用！');
        console.log('==================================================================');
        console.log(`  本機狀態        : 已停用（舊 Muse Token 已永久作廢）`);
        console.log(`  切斷時間        : ${result.revokedAt}`);
        console.log(`  Cloudflare 邊緣 : ${result.edgeResult?.ok ? '已鎖死（立即回傳 403 MUSE_ACCESS_REVOKED）' : `離線同步失敗（${result.edgeResult?.error || '請檢查網路'}）`}`);
        console.log(`  執行中任務中止  : ${result.cancelledThread ? '已立即強制中止' : '無進行中任務'}`);
        console.log('');
        console.log('  ※ 您的手機「管理員面板」配對密鑰完全不受影響。');
        console.log('  ※ 若日後想重新開啟，請雙擊「恢復Muse權限.bat」並重新貼上新 Token。');
        console.log('==================================================================');
        return;
    }

    if (mode === 'restore') {
        const result = await restoreMuseAccess(true);
        await notifyRunningBridge('/api/muse/sync-edge', {});
        console.log('==================================================================');
        console.log('  [已恢復權限] Meta Muse × Antigravity 已重新啟用（已換發新 Token）');
        console.log('==================================================================');
        console.log(`  固定 MCP 網址   : ${result.mcpUrl}`);
        console.log(`  全新 Muse Token : ${result.museToken}`);
        console.log(`  僅允許 IG 帳號  : @lzh_2983`);
        console.log(`  Cloudflare 邊緣 : ${result.edgeResult?.ok ? '已同步上線' : `同步失敗（${result.edgeResult?.error || '請確認 Worker 已部署'}）`}`);
        console.log('');
        console.log('  ※ 請只在 Meta Muse 彈出的「安全憑證視窗」貼上上方 Token，');
        console.log('     切勿直接把 Token 打在一般聊天訊息中！');
        console.log('==================================================================');
        return;
    }

    if (mode === 'sync') {
        const res = await syncStateToCloudflareEdge();
        console.log(JSON.stringify(res, null, 2));
        return;
    }

    const st = getMuseStatusForAdmin(false);
    console.log(JSON.stringify(st, null, 2));
}

main().catch((err) => {
    console.error('[錯誤]', err?.message || err);
    process.exit(1);
});

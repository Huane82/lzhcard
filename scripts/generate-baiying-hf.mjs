/**
 * LZHCard — 藍硯／白影 Hugging Face (Hunyuan3D-2.1) 高精細 PBR 3D 模型生成與 13 骨自動綁骨腳本
 * 使用方式（PowerShell，請勿將 Token 寫進程式碼）：
 *   $env:HF_TOKEN = 'hf_你的權杖'; node scripts/generate-baiying-hf.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const HF_TOKEN = process.env.HF_TOKEN || '';
if (!HF_TOKEN) {
    console.error('[Error] 請先透過環境變數提供 HF_TOKEN，例如：$env:HF_TOKEN="hf_xxx"; node scripts/generate-baiying-hf.mjs');
    process.exit(1);
}

let Client, handle_file;
try {
    ({ Client, handle_file } = await import('@gradio/client'));
} catch (_) {
    console.error('[Error] 請先安裝 @gradio/client：npm install --no-save @gradio/client');
    process.exit(1);
}

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const IMG = path.join(ROOT, 'docs', 'art-concepts', 'baiying_apose_3dready.jpg');
const OUT_GLB = path.join(ROOT, 'www', 'assets-3d', 'characters', 'traveler_female.glb');

function extractGlbUrls(payload) {
    const urls = [];
    const walk = (v) => {
        if (!v) return;
        if (typeof v === 'string' && /\.glb(\?|$)/i.test(v)) urls.push(v);
        else if (Array.isArray(v)) v.forEach(walk);
        else if (typeof v === 'object') {
            if (typeof v.url === 'string' && /\.glb(\?|$)/i.test(v.url)) urls.push(v.url);
            Object.values(v).forEach(walk);
        }
    };
    walk(payload);
    return urls;
}

console.log('[HF 3D] 連線 tencent/Hunyuan3D-2.1 生成白影高精度 PBR 模型...');
const app = await Client.connect('tencent/Hunyuan3D-2.1', { token: HF_TOKEN });
const imgBlob = new Blob([fs.readFileSync(IMG)], { type: 'image/jpeg' });
const result = await app.predict('/generation_all', {
    image: handle_file(imgBlob),
    mv_image_front: null,
    mv_image_back: null,
    mv_image_left: null,
    mv_image_right: null,
    steps: 28,
    guidance_scale: 5.5,
    seed: 42,
    octree_resolution: 256,
    check_box_rembg: true,
    num_chunks: 8000,
    randomize_seed: false
});
const urls = extractGlbUrls(result.data);
const best = urls.find((u) => /tex|paint|color/i.test(u)) || urls[urls.length - 1];
if (!best) throw new Error('未回傳 .glb 連結');
const res = await fetch(best, { headers: { Authorization: `Bearer ${HF_TOKEN}` } });
if (!res.ok) throw new Error(`下載失敗 HTTP ${res.status}`);
const rawBuf = Buffer.from(await res.arrayBuffer());

// 直接複用 13 骨標準人形自動綁骨流程
const rigScript = path.join(ROOT, 'scripts', 'rig-twins-glb.mjs');
const tmpRaw = path.join(ROOT, 'www', 'assets-3d', 'characters', '_tmp_baiying_raw.glb');
fs.writeFileSync(tmpRaw, rawBuf);
console.log(`[HF 3D] 下載完成 (${(rawBuf.length / 1048576).toFixed(2)} MB)，開始自動綁定 13 骨權重...`);
if (fs.existsSync(rigScript)) {
    const { execFileSync } = await import('node:child_process');
    execFileSync(process.execPath, [rigScript, tmpRaw, OUT_GLB, '1.66'], { stdio: 'inherit' });
    fs.unlinkSync(tmpRaw);
} else {
    fs.renameSync(tmpRaw, OUT_GLB);
}
console.log(`[HF 3D] 完成！白影模型已寫入：${OUT_GLB}`);
process.exit(0);

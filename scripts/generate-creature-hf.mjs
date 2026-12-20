/**
 * LZHCard — 高精度 PBR 3D 模型生成腳本
 * 依序嘗試：
 *   1. tencent/Hunyuan3D-2mv (Turbo 全貼圖 PBR，@spaces.GPU duration=90s)
 *   2. Upsampler/stable-fast-3d (/image_to_glb 全貼圖 PBR，duration=30s)
 *   3. Shimti/shimti-stable-fast-3d (/generate 全貼圖 PBR，duration=20s)
 * 用法（請透過環境變數提供 HF_TOKEN，切勿將 Token 寫進程式碼）：
 *   $env:HF_TOKEN='hf_xxx'; node scripts/generate-creature-hf.mjs <input_img> <output_glb> [--rig-humanoid <heightMeters>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client, handle_file } from '@gradio/client';
import { autoRigAPoseGlb } from './rig-twins-glb.mjs';

const HF_TOKEN = process.env.HF_TOKEN || '';
if (!HF_TOKEN) {
    console.error('[Error] 請先透過環境變數提供 HF_TOKEN');
    process.exit(1);
}

const inputImg = process.argv[2];
const outputGlb = process.argv[3];
const rigIdx = process.argv.indexOf('--rig-humanoid');
const rigHeight = rigIdx !== -1 ? (parseFloat(process.argv[rigIdx + 1]) || 1.66) : 0;

if (!inputImg || !outputGlb) {
    console.error('Usage: node scripts/generate-creature-hf.mjs <input_img> <output_glb> [--rig-humanoid 1.66]');
    process.exit(1);
}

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

const imgBuf = fs.readFileSync(inputImg);
const mime = /\.png$/i.test(inputImg) ? 'image/png' : 'image/jpeg';
const makeHandle = () => handle_file(new Blob([imgBuf], { type: mime }));

async function tryHunyuan2Mv() {
    console.log(`[HF 3D] 嘗試 tencent/Hunyuan3D-2mv (Turbo PBR) 生成：${path.basename(outputGlb)} ...`);
    const app = await Client.connect('tencent/Hunyuan3D-2mv', { token: HF_TOKEN });
    const res = await app.predict('/generation_all', {
        caption: null,
        image: makeHandle(),
        mv_image_front: makeHandle(),
        mv_image_back: null,
        mv_image_left: null,
        mv_image_right: null,
        steps: 5,
        guidance_scale: 5.0,
        seed: 42,
        octree_resolution: 256,
        check_box_rembg: true,
        num_chunks: 8000,
        randomize_seed: false
    });
    const urls = extractGlbUrls(res.data);
    // generation_all 回傳 [untextured_path, textured_path, html, stats, seed]
    const textured = urls.find((u) => /textured|paint|color/i.test(u)) || urls[1] || urls[urls.length - 1];
    if (!textured) throw new Error('Hunyuan3D-2mv 未回傳 .glb');
    return { url: textured, provider: 'tencent/Hunyuan3D-2mv' };
}

async function tryUpsamplerSf3d() {
    console.log(`[HF 3D] 嘗試 Upsampler/stable-fast-3d (1024px PBR) 生成：${path.basename(outputGlb)} ...`);
    const app = await Client.connect('Upsampler/stable-fast-3d', { token: HF_TOKEN });
    const res = await app.predict('/image_to_glb', [
        makeHandle(),
        0.85,
        'None',
        -1,
        1024
    ]);
    const urls = extractGlbUrls(res.data);
    if (!urls.length) throw new Error('Upsampler SF3D 未回傳 .glb');
    return { url: urls[0], provider: 'Upsampler/stable-fast-3d' };
}

async function tryShimtiSf3d() {
    console.log(`[HF 3D] 嘗試 Shimti/shimti-stable-fast-3d (1024px PBR) 生成：${path.basename(outputGlb)} ...`);
    const app = await Client.connect('Shimti/shimti-stable-fast-3d', { token: HF_TOKEN });
    const res = await app.predict('/generate', [makeHandle()]);
    const urls = extractGlbUrls(res.data);
    if (!urls.length) throw new Error('Shimti SF3D 未回傳 .glb');
    return { url: urls[0], provider: 'Shimti/shimti-stable-fast-3d' };
}

let result = null;
const providers = [tryHunyuan2Mv, tryUpsamplerSf3d, tryShimtiSf3d];
let lastErr = null;
for (const fn of providers) {
    try {
        result = await fn();
        if (result && result.url) break;
    } catch (e) {
        lastErr = e;
        console.warn(`[HF 3D] 切換備援引擎 (${e?.message?.slice(0, 160) || e})`);
    }
}
if (!result || !result.url) {
    console.error('[HF 3D] 所有雲端 3D 引擎均失敗:', lastErr?.message || lastErr);
    process.exit(1);
}

const dl = await fetch(result.url, { headers: { Authorization: `Bearer ${HF_TOKEN}` } });
if (!dl.ok) throw new Error(`下載失敗 HTTP ${dl.status}`);
let outBuf = Buffer.from(await dl.arrayBuffer());
console.log(`[HF 3D] 下載成功（來源 ${result.provider}）：${(outBuf.length / 1048576).toFixed(2)} MB`);

// 驗證 GLB magic header
if (outBuf.length < 20 || outBuf.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error('下載檔案非有效 glTF/GLB 二進位格式');
}

if (rigHeight > 0) {
    console.log(`[HF 3D] 自動綁定 13 骨人形骨架（身高 ${rigHeight}m）...`);
    outBuf = autoRigAPoseGlb(outBuf, rigHeight);
}

fs.mkdirSync(path.dirname(outputGlb), { recursive: true });
fs.writeFileSync(outputGlb, outBuf);
console.log(`[HF 3D] 完成寫入：${outputGlb} (${(outBuf.length / 1048576).toFixed(2)} MB)`);
process.exit(0);

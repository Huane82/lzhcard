/**
 * LZHCard v18.0.0 — 藍硯／白影高精度 AI 3D 模型生成與 13 骨自動蒙皮工具
 *
 * 用法 A（以免費 HuggingFace Token 呼叫 Microsoft TRELLIS.2 自動生成＋綁骨）：
 *   set HF_TOKEN=hf_你的免費權杖
 *   node scripts/rig-twins-glb.mjs --generate
 *
 * 用法 B（將你用 Meshy / Tripo3D / Hunyuan3D 透過 docs/art-concepts/lanyan_apose_3dready.jpg 與 baiying_apose_3dready.jpg 產出的靜態 .glb 一鍵寫入 13 骨骨架並熱替換至大世界）：
 *   node scripts/rig-twins-glb.mjs --rig-male path/to/lanyan.glb
 *   node scripts/rig-twins-glb.mjs --rig-female path/to/baiying.glb
 */
import fs from 'node:fs';
import path from 'node:path';

function mat4Identity() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
function mat4Mul(a, b) {
    const o = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
            o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        }
    }
    return o;
}
function mat4FromNode(n) {
    if (Array.isArray(n.matrix) && n.matrix.length === 16) return n.matrix.slice();
    const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
    const [x, y, z, w] = q;
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    return [
        (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
        (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
        (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
        t[0], t[1], t[2], 1
    ];
}
function applyMat4Point(m, x, y, z) {
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}

export function autoRigAPoseGlb(rawBuf, targetHeight = 1.68) {
    if (rawBuf.readUInt32LE(0) !== 0x46546C67) throw new Error('Invalid GLB header');
    const jsonLen = rawBuf.readUInt32LE(12);
    const g = JSON.parse(rawBuf.slice(20, 20 + jsonLen).toString('utf8'));
    const binHeaderOff = 20 + jsonLen;
    const binLen = rawBuf.readUInt32LE(binHeaderOff);
    const origBin = rawBuf.slice(binHeaderOff + 8, binHeaderOff + 8 + binLen);

    const worldMats = new Array((g.nodes || []).length).fill(null);
    const roots = (g.scenes && g.scenes[g.scene || 0] && g.scenes[g.scene || 0].nodes) || (g.nodes || []).map((_, i) => i);
    const computeWorld = (ni, parentMat) => {
        const node = g.nodes[ni];
        if (!node) return;
        const wm = mat4Mul(parentMat, mat4FromNode(node));
        worldMats[ni] = wm;
        if (Array.isArray(node.children)) for (const ch of node.children) computeWorld(ch, wm);
    };
    for (const r of roots) computeWorld(r, mat4Identity());

    const meshWorldMat = new Map();
    (g.nodes || []).forEach((n, idx) => {
        if (n.mesh !== undefined && !meshWorldMat.has(n.mesh)) meshWorldMat.set(n.mesh, worldMats[idx] || mat4Identity());
    });

    const binChunks = [Buffer.from(origBin)];
    const pad4 = (len) => (4 - (len % 4)) % 4;
    if (pad4(binChunks[0].length)) binChunks.push(Buffer.alloc(pad4(binChunks[0].length)));
    const modBin = binChunks[0];

    const bakedPosAcc = new Set();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    (g.meshes || []).forEach((m, mIdx) => {
        const wm = meshWorldMat.get(mIdx) || mat4Identity();
        for (const p of (m.primitives || [])) {
            if (p.attributes.POSITION !== undefined && !bakedPosAcc.has(p.attributes.POSITION)) {
                bakedPosAcc.add(p.attributes.POSITION);
                const a = g.accessors[p.attributes.POSITION];
                const bv = g.bufferViews[a.bufferView];
                const stride = bv.byteStride || 12;
                const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
                for (let i = 0; i < a.count; i++) {
                    const off = base + i * stride;
                    const [x, y, z] = applyMat4Point(wm, modBin.readFloatLE(off), modBin.readFloatLE(off + 4), modBin.readFloatLE(off + 8));
                    modBin.writeFloatLE(x, off); modBin.writeFloatLE(y, off + 4); modBin.writeFloatLE(z, off + 8);
                    if (x < minX) minX = x; if (x > maxX) maxX = x;
                    if (y < minY) minY = y; if (y > maxY) maxY = y;
                    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
                }
            }
        }
    });

    const rawH = Math.max(0.001, maxY - minY);
    const scale = targetHeight / rawH;
    const midX = (minX + maxX) * 0.5, midZ = (minZ + maxZ) * 0.5;
    for (const idx of bakedPosAcc) {
        const a = g.accessors[idx], bv = g.bufferViews[a.bufferView];
        const stride = bv.byteStride || 12, base = (bv.byteOffset || 0) + (a.byteOffset || 0);
        const nMin = [Infinity, Infinity, Infinity], nMax = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < a.count; i++) {
            const off = base + i * stride;
            const x = (modBin.readFloatLE(off) - midX) * scale;
            const y = (modBin.readFloatLE(off + 4) - minY) * scale;
            const z = (modBin.readFloatLE(off + 8) - midZ) * scale;
            modBin.writeFloatLE(x, off); modBin.writeFloatLE(y, off + 4); modBin.writeFloatLE(z, off + 8);
            if (x < nMin[0]) nMin[0] = x; if (x > nMax[0]) nMax[0] = x;
            if (y < nMin[1]) nMin[1] = y; if (y > nMax[1]) nMax[1] = y;
            if (z < nMin[2]) nMin[2] = z; if (z > nMax[2]) nMax[2] = z;
        }
        a.min = nMin; a.max = nMax;
    }

    const H = targetHeight;
    const boneDefs = [
        { name: 'Root', parent: -1, world: [0, 0, 0] },
        { name: 'Hips', parent: 0, world: [0, H * 0.50, 0] },
        { name: 'Spine', parent: 1, world: [0, H * 0.60, 0] },
        { name: 'Chest', parent: 2, world: [0, H * 0.72, 0] },
        { name: 'Head', parent: 3, world: [0, H * 0.83, 0] },
        { name: 'UpperArm.L', parent: 3, world: [H * 0.095, H * 0.76, 0] },
        { name: 'LowerArm.L', parent: 5, world: [H * 0.195, H * 0.62, 0] },
        { name: 'UpperArm.R', parent: 3, world: [-H * 0.095, H * 0.76, 0] },
        { name: 'LowerArm.R', parent: 7, world: [-H * 0.195, H * 0.62, 0] },
        { name: 'UpperLeg.L', parent: 1, world: [H * 0.055, H * 0.47, 0] },
        { name: 'LowerLeg.L', parent: 9, world: [H * 0.060, H * 0.25, 0] },
        { name: 'UpperLeg.R', parent: 1, world: [-H * 0.055, H * 0.47, 0] },
        { name: 'LowerLeg.R', parent: 11, world: [-H * 0.060, H * 0.25, 0] }
    ];

    let curByteOff = binChunks.reduce((s, b) => s + b.length, 0);
    const appendBuffer = (buf) => {
        const start = curByteOff;
        binChunks.push(buf); curByteOff += buf.length;
        const p = pad4(curByteOff);
        if (p) { binChunks.push(Buffer.alloc(p)); curByteOff += p; }
        return start;
    };
    const smoothstep = (e0, e1, v) => { const t = Math.max(0, Math.min(1, (v - e0) / Math.max(1e-5, e1 - e0))); return t * t * (3 - 2 * t); };
    const assignWeights = (x, y) => {
        const ny = y / H, ax = Math.abs(x) / H, isL = x >= 0;
        if (ny >= 0.805 && ax < 0.14) { const w = smoothstep(0.805, 0.855, ny); return [[4, w], [3, 1 - w]]; }
        const armLineY = 0.77 - Math.max(0, ax - 0.085) * 1.15;
        if (ax > 0.092 && ny > 0.42 && ny < 0.84 && Math.abs(ny - armLineY) < 0.14) {
            const bUp = isL ? 5 : 7, bLow = isL ? 6 : 8;
            if (ax < 0.135) { const w = smoothstep(0.092, 0.135, ax); return [[bUp, w], [3, 1 - w]]; }
            const w = smoothstep(0.165, 0.225, ax); return [[bLow, w], [bUp, 1 - w]];
        }
        if (ny >= 0.49) {
            if (ny >= 0.67) { const w = smoothstep(0.67, 0.74, ny); return [[3, w], [2, 1 - w]]; }
            if (ny >= 0.56) { const w = smoothstep(0.56, 0.63, ny); return [[2, w], [1, 1 - w]]; }
            return [[1, 1.0]];
        }
        const bT = isL ? 9 : 11, bS = isL ? 10 : 12;
        if (ny > 0.43) { const w = smoothstep(0.49, 0.43, ny); return [[bT, w], [1, 1 - w]]; }
        const w = smoothstep(0.28, 0.21, ny); return [[bS, w], [bT, 1 - w]];
    };

    for (const m of (g.meshes || [])) {
        for (const p of (m.primitives || [])) {
            if (p.attributes.POSITION === undefined) continue;
            const posAcc = g.accessors[p.attributes.POSITION], posBv = g.bufferViews[posAcc.bufferView];
            const stride = posBv.byteStride || 12, base = (posBv.byteOffset || 0) + (posAcc.byteOffset || 0), cnt = posAcc.count;
            const jBuf = Buffer.alloc(cnt * 8), wBuf = Buffer.alloc(cnt * 16);
            for (let i = 0; i < cnt; i++) {
                const off = base + i * stride;
                const pairs = assignWeights(modBin.readFloatLE(off), modBin.readFloatLE(off + 4));
                const j = [0, 0, 0, 0], w = [0, 0, 0, 0]; let sum = 0;
                for (let k = 0; k < Math.min(4, pairs.length); k++) { j[k] = pairs[k][0]; w[k] = Math.max(0, pairs[k][1]); sum += w[k]; }
                if (sum <= 1e-5) { j[0] = 1; w[0] = 1; } else { for (let k = 0; k < 4; k++) w[k] /= sum; }
                for (let k = 0; k < 4; k++) { jBuf.writeUInt16LE(j[k], i * 8 + k * 2); wBuf.writeFloatLE(w[k], i * 16 + k * 4); }
            }
            const jBvIdx = g.bufferViews.length; g.bufferViews.push({ buffer: 0, byteOffset: appendBuffer(jBuf), byteLength: jBuf.length, target: 34962 });
            p.attributes.JOINTS_0 = g.accessors.length; g.accessors.push({ bufferView: jBvIdx, componentType: 5123, count: cnt, type: 'VEC4' });
            const wBvIdx = g.bufferViews.length; g.bufferViews.push({ buffer: 0, byteOffset: appendBuffer(wBuf), byteLength: wBuf.length, target: 34962 });
            p.attributes.WEIGHTS_0 = g.accessors.length; g.accessors.push({ bufferView: wBvIdx, componentType: 5126, count: cnt, type: 'VEC4' });
        }
    }

    const ibmBuf = Buffer.alloc(boneDefs.length * 64);
    boneDefs.forEach((b, idx) => {
        const mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.world[0], -b.world[1], -b.world[2], 1];
        for (let k = 0; k < 16; k++) ibmBuf.writeFloatLE(mat[k], idx * 64 + k * 4);
    });
    const ibmBvIdx = g.bufferViews.length; g.bufferViews.push({ buffer: 0, byteOffset: appendBuffer(ibmBuf), byteLength: ibmBuf.length });
    const ibmAccIdx = g.accessors.length; g.accessors.push({ bufferView: ibmBvIdx, componentType: 5126, count: boneDefs.length, type: 'MAT4' });

    const newNodes = [], meshNodeIds = [];
    (g.meshes || []).forEach((_, mIdx) => { meshNodeIds.push(newNodes.length); newNodes.push({ name: `Mesh_${mIdx}`, mesh: mIdx, skin: 0 }); });
    const boneNodeStart = newNodes.length, jointIndices = [];
    for (let i = 0; i < boneDefs.length; i++) {
        const b = boneDefs[i], pW = b.parent >= 0 ? boneDefs[b.parent].world : [0, 0, 0];
        newNodes.push({ name: b.name, translation: [b.world[0] - pW[0], b.world[1] - pW[1], b.world[2] - pW[2]] });
        jointIndices.push(boneNodeStart + i);
    }
    for (let i = 0; i < boneDefs.length; i++) {
        if (boneDefs[i].parent >= 0) {
            const pNode = newNodes[boneNodeStart + boneDefs[i].parent];
            if (!Array.isArray(pNode.children)) pNode.children = [];
            pNode.children.push(boneNodeStart + i);
        }
    }
    g.nodes = newNodes;
    g.skins = [{ name: 'LzhAnimeHumanoidRig', inverseBindMatrices: ibmAccIdx, skeleton: boneNodeStart, joints: jointIndices }];
    g.scenes = [{ name: 'Scene', nodes: [...meshNodeIds, boneNodeStart] }];
    g.scene = 0; delete g.animations;

    const fullBin = Buffer.concat(binChunks);
    g.buffers = [{ byteLength: fullBin.length }];
    let jsonBuf = Buffer.from(JSON.stringify(g), 'utf8');
    const jPad = pad4(jsonBuf.length); if (jPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jPad, 0x20)]);
    const totalLen = 12 + 8 + jsonBuf.length + 8 + fullBin.length;
    const out = Buffer.alloc(totalLen);
    out.writeUInt32LE(0x46546C67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(totalLen, 8);
    out.writeUInt32LE(jsonBuf.length, 12); out.writeUInt32LE(0x4E4F534A, 16); jsonBuf.copy(out, 20);
    const bOff = 20 + jsonBuf.length;
    out.writeUInt32LE(fullBin.length, bOff); out.writeUInt32LE(0x004E4942, bOff + 4); fullBin.copy(out, bOff + 8);
    return out;
}

const args = process.argv.slice(2);
if (args[0] === '--rig-male' && args[1]) {
    const out = 'D:\\lzhcard\\www\\assets-3d\\characters\\traveler_male.glb';
    fs.writeFileSync(out, autoRigAPoseGlb(fs.readFileSync(args[1]), 1.75));
    console.log('Rigged Lan Yan ->', out);
} else if (args[0] === '--rig-female' && args[1]) {
    const out = 'D:\\lzhcard\\www\\assets-3d\\characters\\traveler_female.glb';
    fs.writeFileSync(out, autoRigAPoseGlb(fs.readFileSync(args[1]), 1.66));
    console.log('Rigged Bai Ying ->', out);
} else if (args[0] === '--generate') {
    const token = process.env.HF_TOKEN || '';
    if (!token) {
        console.error('請先設定免費 HuggingFace Token：set HF_TOKEN=hf_xxx 後再執行 node scripts/rig-twins-glb.mjs --generate');
        process.exit(1);
    }
    const headers = { Authorization: `Bearer ${token}` };
    const host = 'https://microsoft-trellis-2.hf.space';
    const prefix = '/gradio_api';
    const jobs = [
        { img: 'D:\\lzhcard\\docs\\art-concepts\\lanyan_apose_3dready.jpg', out: 'D:\\lzhcard\\www\\assets-3d\\characters\\traveler_male.glb', h: 1.75 },
        { img: 'D:\\lzhcard\\docs\\art-concepts\\baiying_apose_3dready.jpg', out: 'D:\\lzhcard\\www\\assets-3d\\characters\\traveler_female.glb', h: 1.66 }
    ];
    for (const j of jobs) {
        const fd = new FormData();
        fd.append('files', new Blob([fs.readFileSync(j.img)], { type: 'image/jpeg' }), path.basename(j.img));
        const up = await (await fetch(`${host}${prefix}/upload`, { method: 'POST', headers, body: fd })).json();
        const f = { path: up[0], url: `${host}${prefix}/file=${up[0]}`, orig_name: path.basename(j.img), mime_type: 'image/jpeg', meta: { _type: 'gradio.FileData' } };
        const post = await (await fetch(`${host}${prefix}/call/generate_glb`, {
            method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: [f, 42, '1024', 7.5, 0.7, 12, 5, 7.5, 0.5, 12, 3, 1.0, 0.0, 12, 3, 100000, 1024] })
        })).json();
        const sse = await (await fetch(`${host}${prefix}/call/generate_glb/${post.event_id}`, { headers })).text();
        const m = sse.match(/https?:\/\/[^"'\s]+\.glb/i);
        if (!m) throw new Error('TRELLIS.2 failed: ' + sse.slice(-300));
        const buf = Buffer.from(await (await fetch(m[0], { headers })).arrayBuffer());
        fs.writeFileSync(j.out, autoRigAPoseGlb(buf, j.h));
        console.log('Generated & rigged ->', j.out);
    }
}

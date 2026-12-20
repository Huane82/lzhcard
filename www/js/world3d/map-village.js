/**
 * LZHCard v16.0.0 — 原神風異世界動漫新手村地圖與物理幾何建構器 (js/world3d/map-village.js)
 * 整合真實高程地形、多層手繪感地表貼圖、CC0 奇幻村莊建築／自然植被、GPU 風吹草地 InstancedMesh、
 * 動態波紋溪流與石拱橋、可攀爬遺跡石壁、果凍單字史萊姆與深淵魔王祭壇。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});
    const ASSET_V = 'assets-3d/village/';

    function smoothstep(edge0, edge1, x) {
        const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
        return t * t * (3 - 2 * t);
    }

    const WORLD_SIZE = 280;
    const WORLD_HALF = 140;
    const WORLD_PLAYABLE_RADIUS = 118;

    // 城鎮隱形安全區純邏輯範圍（涵蓋新手村廣場、大圖書館、鐵匠鋪、旅館、鐘樓、市集、試煉神殿與周邊農舍；絕不對玩家顯示任何邊界線或提示）
    const TOWN_SAFE_BOX = { minX: -34, maxX: 39, minZ: -24, maxZ: 27 };
    const TOWN_SAFE_RADIUS = 34;

    function isInsideSafeZone(x, z, pad = 0) {
        const p = Number(pad) || 0;
        if (Math.hypot(x, z) <= TOWN_SAFE_RADIUS + p) return true;
        return (
            x >= TOWN_SAFE_BOX.minX - p &&
            x <= TOWN_SAFE_BOX.maxX + p &&
            z >= TOWN_SAFE_BOX.minZ - p &&
            z <= TOWN_SAFE_BOX.maxZ + p
        );
    }

    function getStreamCenterX(z) {
        return 23 + Math.sin(z * 0.045) * 4.5;
    }

    /**
     * 連續高程地形函數（280m × 280m 四倍大世界）：
     * - 中央新手村城鎮平緩開闊
     * - 東側蜿蜒溪谷（z=0 恰好過石拱橋 x=23）
     * - 北境 z < -54 平緩抬升為深淵古遺跡高台（祭壇位於 z = -74）
     * - 南原野／東紅楓溪谷／西古石林層次丘陵，外圍 r > 104 自然山脊環抱
     */
    function getTerrainHeightAt(x, z) {
        const r = Math.hypot(x, z);
        let h = 0;

        // 外圍丘陵起伏（城鎮外開始起伏）
        const outerFactor = smoothstep(26, 48, r);
        const hill =
            Math.sin(x * 0.052) * Math.cos(z * 0.052) * 2.15 +
            Math.sin(x * 0.11 + 1.1) * Math.sin(z * 0.095 - 0.6) * 0.85;
        h += hill * outerFactor;

        // 遠景山脊邊界抬升（r = 104 .. 138）
        const rimFactor = smoothstep(104, 138, r);
        h += rimFactor * 10.5;

        // 北境深淵古遺跡高台（z < -56, |x| < 24）微幅抬升且平台平整
        if (z < -54 && Math.abs(x) < 26) {
            const ridge = smoothstep(-54, -68, z) * (1 - smoothstep(15, 26, Math.abs(x)));
            h = Math.max(h, ridge * 1.45);
            if (Math.hypot(x, z + 74) < 12) {
                const flat = 1 - smoothstep(7, 12, Math.hypot(x, z + 74));
                h = h * (1 - flat) + 1.45 * flat;
            }
        }

        // 東側小溪河床（z=0 時中心恰在 x=23 配合石拱橋）
        const streamDist = Math.abs(x - getStreamCenterX(z));
        if (streamDist < 5.4) {
            const carve = 1 - smoothstep(1.9, 5.4, streamDist);
            h = h * (1 - carve) - 0.98 * carve;
        }

        // 四方十字冒險者大道保持平滑好走（延伸至四方野區）
        if (Math.abs(x) < 3.4 && z > -68 && z < 88) {
            h *= 0.25;
        }
        if (Math.abs(z) < 3.4 && x > -86 && x < 86) {
            const nearStream = Math.abs(x - 23) < 6.2;
            if (!nearStream) h *= 0.25;
        }

        // 西側「無縫走入式大圖書館」地基與門前廣場（x: -18.6..-5.2, z: 0.6..12.4）完全整平
        if (x > -19.5 && x < -4.2 && z > -0.2 && z < 13.2) {
            const fx = smoothstep(-19.5, -17.6, x) * (1 - smoothstep(-6.2, -4.2, x));
            const fz = smoothstep(-0.2, 1.4, z) * (1 - smoothstep(11.6, 13.2, z));
            h *= (1 - fx * fz);
        }

        // 東側「知識試煉大廳（考試官廣場）」地基（x: 11.2..17.6, z: -4.4..2.0）平滑整平
        if (x > 10.2 && x < 18.4 && z > -5.2 && z < 2.8) {
            const ex = smoothstep(10.2, 11.6, x) * (1 - smoothstep(16.8, 18.4, x));
            const ez = smoothstep(-5.2, -3.8, z) * (1 - smoothstep(1.4, 2.8, z));
            h *= (1 - ex * ez);
        }

        return h;
    }

    function createPainterlyTerrainTexture(THREE) {
        const canvas = document.createElement('canvas');
        // 升級至 2048×2048 高精生物群落大圖，搭配 56×56 平鋪 4K 微細草石法線浮雕，告別糊地！
        canvas.width = 2048;
        canvas.height = 2048;
        const ctx = canvas.getContext('2d');
        ctx.scale(2, 2);

        // 1. 基底明亮春日草綠
        ctx.fillStyle = '#5CA858';
        ctx.fillRect(0, 0, 1024, 1024);

        // 2. painterly 草坡色斑 + 手繪細草葉紋理（遠景純貼圖即呈現豐富草地質感，大幅減輕 3D 草面數負擔）
        const greens = ['#6BB65D', '#529B4F', '#7BC165', '#4D8F4B', '#67B05A'];
        for (let i = 0; i < 720; i++) {
            const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 1024;
            const ry = ((Math.sin(i * 78.233) * 19341.123) % 1 + 1) % 1 * 1024;
            const rad = 18 + (i % 38);
            ctx.fillStyle = greens[i % greens.length];
            ctx.globalAlpha = 0.24;
            ctx.beginPath();
            ctx.arc(rx, ry, rad, 0, Math.PI * 2);
            ctx.fill();
        }
        // 手繪遠景草葉貼圖筆觸（原神式遠處草貼圖化）
        const bladeCols = ['#458442', '#7ECC66', '#5BA852', '#8CD66C'];
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.34;
        for (let i = 0; i < 2400; i++) {
            const gx = ((Math.sin(i * 91.713) * 29183.731) % 1 + 1) % 1 * 1024;
            const gy = ((Math.sin(i * 41.327) * 51234.129) % 1 + 1) % 1 * 1024;
            ctx.strokeStyle = bladeCols[i % bladeCols.length];
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx + ((i % 5) - 2) * 1.4, gy - 4 - (i % 4));
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        const worldToPx = (wx, wz) => [
            ((wx + WORLD_HALF) / WORLD_SIZE) * 1024,
            ((wz + WORLD_HALF) / WORLD_SIZE) * 1024
        ];

        // 2.5 四方荒野生態色層（東岸暖秋谷、西境蒼苔石林、南境明媚草海、北境冷灰深淵高台）
        const paintBiome = (wx, wz, radPx, color) => {
            const [bx, by] = worldToPx(wx, wz);
            const g = ctx.createRadialGradient(bx, by, radPx * 0.15, bx, by, radPx);
            g.addColorStop(0, color);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(bx, by, radPx, 0, Math.PI * 2);
            ctx.fill();
        };
        paintBiome(68, 10, 175, 'rgba(186, 152, 86, 0.34)');   // 東岸秋楓溪谷
        paintBiome(-68, 12, 175, 'rgba(72, 122, 92, 0.32)');   // 西境蒼苔古石林
        paintBiome(0, 74, 185, 'rgba(128, 204, 102, 0.28)');   // 南境翠風草原
        paintBiome(0, -74, 160, 'rgba(78, 86, 112, 0.48)');    // 北境深淵高地

        // 3. 十字冒險者石徑＋黃土路（延伸貫通 280m 四方荒野）
        const drawRoad = (x0, z0, x1, z1, widthPx) => {
            const [px0, py0] = worldToPx(x0, z0);
            const [px1, py1] = worldToPx(x1, z1);
            ctx.strokeStyle = '#C9B182';
            ctx.lineCap = 'round';
            ctx.lineWidth = widthPx + 8;
            ctx.globalAlpha = 0.72;
            ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px1, py1); ctx.stroke();

            ctx.strokeStyle = '#DEC99D';
            ctx.lineWidth = widthPx;
            ctx.globalAlpha = 0.92;
            ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px1, py1); ctx.stroke();
            ctx.globalAlpha = 1;
        };
        drawRoad(0, -72, 0, 88, 20);
        drawRoad(-86, 0, 86, 0, 19);

        // 4. 中央噴泉石板圓形廣場
        const [cx, cy] = worldToPx(0, 0);
        const plazaGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 62);
        plazaGrad.addColorStop(0, '#B5A68E');
        plazaGrad.addColorStop(0.78, '#A6967C');
        plazaGrad.addColorStop(1, 'rgba(166, 150, 124, 0)');
        ctx.fillStyle = plazaGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, 62, 0, Math.PI * 2);
        ctx.fill();

        // 石板同心圓細線與放射縫隙
        ctx.strokeStyle = 'rgba(72, 62, 48, 0.42)';
        ctx.lineWidth = 1.6;
        for (const rPx of [19, 34, 48]) {
            ctx.beginPath();
            ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
            ctx.stroke();
        }
        for (let a = 0; a < 16; a++) {
            const ang = (a / 16) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * 11, cy + Math.sin(ang) * 11);
            ctx.lineTo(cx + Math.cos(ang) * 50, cy + Math.sin(ang) * 50);
            ctx.stroke();
        }

        // 5. 東側小溪沙礫河岸（貫穿南北 268m）
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#B7A789';
        ctx.lineWidth = 34;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        for (let z = -134; z <= 134; z += 5) {
            const sx = getStreamCenterX(z);
            const [px, py] = worldToPx(sx, z);
            if (z === -134) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;

        // 6. 北境深淵古遺跡祭壇石圈（外移至 z = -74）
        const [bx, by] = worldToPx(0, -74);
        const altarGrad = ctx.createRadialGradient(bx, by, 8, bx, by, 52);
        altarGrad.addColorStop(0, '#4E566E');
        altarGrad.addColorStop(0.72, '#6A7188');
        altarGrad.addColorStop(1, 'rgba(106, 113, 136, 0)');
        ctx.fillStyle = altarGrad;
        ctx.beginPath();
        ctx.arc(bx, by, 52, 0, Math.PI * 2);
        ctx.fill();

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        return tex;
    }

    /**
     * 原神式 LOD 草地：遠處完全使用地表草貼圖，僅近處 18~30m 內渲染極輕量 2 交叉面風吹草並隨距離平滑縮回地面
     */
    function createWindGrassLayer(THREE, parentGroup, colliderList) {
        const MAX_BLADES = 2200;
        const h = 0.52;
        const w = 0.09;

        const positions = [];
        const uvs = [];
        const indices = [];
        for (let p = 0; p < 2; p++) {
            const ang = (p * Math.PI) / 2 + 0.35;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const baseV = p * 3;
            positions.push(
                -w * ca, 0, -w * sa,
                w * ca, 0, w * sa,
                0.015 * sa, h, 0.015 * ca
            );
            uvs.push(0, 0, 1, 0, 0.5, 1);
            indices.push(baseV, baseV + 1, baseV + 2);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();

        const windUniforms = {
            uTime: { value: 0 },
            uFocusPos: { value: new THREE.Vector3(0, 0, 14) },
            uMaxDist: { value: 30.0 }
        };
        const mat = new THREE.MeshLambertMaterial({
            color: 0x6ECB63,
            side: THREE.DoubleSide
        });
        mat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = windUniforms.uTime;
            shader.uniforms.uFocusPos = windUniforms.uFocusPos;
            shader.uniforms.uMaxDist = windUniforms.uMaxDist;
            shader.vertexShader = `
                uniform float uTime;
                uniform vec3 uFocusPos;
                uniform float uMaxDist;
                varying float vGrassH;
            ` + shader.vertexShader
                .replace(
                    '#include <begin_vertex>',
                    `
                    #include <begin_vertex>
                    vGrassH = clamp(position.y / 0.52, 0.0, 1.0);
                    vec4 instPos = vec4(0.0, 0.0, 0.0, 1.0);
                    #ifdef USE_INSTANCING
                        instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    #endif
                    float distToPlayer = distance(instPos.xz, uFocusPos.xz);
                    float lodScale = 1.0 - smoothstep(uMaxDist * 0.58, uMaxDist, distToPlayer);
                    transformed *= lodScale;
                    float sway = sin(uTime * 2.15 + instPos.x * 0.35 + instPos.z * 0.28) * 0.13 * lodScale;
                    transformed.x += sway * (vGrassH * vGrassH);
                    transformed.z += sway * 0.45 * (vGrassH * vGrassH);
                    `
                );
            shader.fragmentShader = `
                varying float vGrassH;
            ` + shader.fragmentShader.replace(
                '#include <color_fragment>',
                `
                #include <color_fragment>
                vec3 rootCol = vec3(0.24, 0.50, 0.22);
                vec3 tipCol  = vec3(0.56, 0.88, 0.38);
                diffuseColor.rgb *= mix(rootCol, tipCol, smoothstep(0.0, 1.0, vGrassH)) * 1.45;
                `
            );
        };

        const mesh = new THREE.InstancedMesh(geo, mat, MAX_BLADES);
        mesh.frustumCulled = false;

        const dummy = new THREE.Object3D();
        let placed = 0;
        let seed = 1337;
        const rand = () => {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        };

        for (let attempt = 0; attempt < MAX_BLADES * 3 && placed < MAX_BLADES; attempt++) {
            const x = (rand() - 0.5) * 224;
            const z = (rand() - 0.5) * 224;
            const r = Math.hypot(x, z);
            if (r < 14.5) continue;
            if (Math.abs(x) < 3.2 && z > -70 && z < 88) continue;
            if (Math.abs(z) < 3.2 && x > -86 && x < 86) continue;
            const streamX = getStreamCenterX(z);
            if (Math.abs(x - streamX) < 4.8) continue;
            if (Math.hypot(x, z + 74) < 10.5) continue;
            // 排除無縫大圖書館室內外廣場與考試試煉亭範圍（避免草葉穿過室內地板）
            if (x >= -18.2 && x <= -5.2 && z >= 0.8 && z <= 12.2) continue;
            if (x >= 10.8 && x <= 17.6 && z >= -4.6 && z <= 2.2) continue;
            let insideCol = false;
            for (const c of colliderList) {
                if (x >= c.minX - 0.9 && x <= c.maxX + 0.9 && z >= c.minZ - 0.9 && z <= c.maxZ + 0.9) {
                    insideCol = true;
                    break;
                }
            }
            if (insideCol) continue;

            const y = getTerrainHeightAt(x, z);
            dummy.position.set(x, y - 0.04, z);
            dummy.rotation.y = rand() * Math.PI * 2;
            const sc = 0.78 + rand() * 0.7;
            dummy.scale.set(sc, sc * (0.85 + rand() * 0.4), sc);
            dummy.updateMatrix();
            mesh.setMatrixAt(placed, dummy.matrix);
            placed++;
        }
        mesh.count = placed;
        mesh.instanceMatrix.needsUpdate = true;
        parentGroup.add(mesh);

        const maxPlaced = placed;
        return {
            mesh,
            windUniforms,
            applyQuality: (q) => {
                if (q === 'low') {
                    mesh.visible = false;
                } else if (q === 'medium') {
                    mesh.visible = true;
                    mesh.count = Math.floor(maxPlaced * 0.45);
                    windUniforms.uMaxDist.value = 22.0;
                } else {
                    mesh.visible = true;
                    mesh.count = maxPlaced;
                    windUniforms.uMaxDist.value = 32.0;
                }
            }
        };
    }

    function createAnimatedStream(THREE, scene) {
        const streamGeo = new THREE.PlaneGeometry(8.8, 268, 16, 110);
        streamGeo.rotateX(-Math.PI / 2);
        const posAttr = streamGeo.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
            const lx = posAttr.getX(i);
            const lz = posAttr.getZ(i);
            posAttr.setX(i, lx + getStreamCenterX(lz));
        }
        streamGeo.computeVertexNormals();

        const uniforms = { uTime: { value: 0 } };
        const streamMat = new THREE.ShaderMaterial({
            transparent: true,
            uniforms,
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                varying vec2 vUv;
                void main() {
                    float flow = vUv.y * 18.0 - uTime * 1.35;
                    float wave1 = sin(flow + sin(vUv.x * 12.0) * 1.4) * 0.5 + 0.5;
                    float wave2 = cos(vUv.y * 28.0 - uTime * 2.1 + vUv.x * 8.0) * 0.5 + 0.5;
                    float edge = abs(vUv.x - 0.5) * 2.0;
                    float foam = smoothstep(0.72, 0.96, edge + wave1 * 0.14);
                    vec3 deepWater = vec3(0.18, 0.62, 0.88);
                    vec3 brightWater = vec3(0.42, 0.84, 0.96);
                    vec3 col = mix(deepWater, brightWater, wave1 * 0.45 + wave2 * 0.25);
                    col = mix(col, vec3(0.95, 0.99, 1.0), foam * 0.55);
                    float alpha = mix(0.76, 0.35, smoothstep(0.78, 1.0, edge));
                    gl_FragColor = vec4(col, alpha);
                }
            `
        });

        const water = new THREE.Mesh(streamGeo, streamMat);
        water.position.y = -0.34;
        scene.add(water);
        return { water, uniforms };
    }

    function buildStoneBridge(THREE, scene, walkablePlatforms) {
        const bridge = new THREE.Group();
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0xBDB5A7, roughness: 0.88 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x8B7E6D, roughness: 0.85 });

        const deck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.55, 4.6), stoneMat);
        deck.position.set(23, 0.18, 0);
        deck.castShadow = true;
        deck.receiveShadow = true;
        bridge.add(deck);

        for (const rz of [-2.12, 2.12]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.72, 0.32), trimMat);
            rail.position.set(23, 0.76, rz);
            rail.castShadow = true;
            bridge.add(rail);
            for (const px of [17.8, 21.2, 24.8, 28.2]) {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.08, 0.46), trimMat);
                post.position.set(px, 0.92, rz);
                post.castShadow = true;
                bridge.add(post);
            }
        }
        scene.add(bridge);

        walkablePlatforms.push({
            minX: 17.2, maxX: 28.8, minZ: -2.25, maxZ: 2.25, topY: 0.46
        });
    }

    /**
     * 確保怪物生成點與移動座標絕對不在城鎮安全區內，亦不重疊任何建築物、圖書館、涼亭、遺跡牆或溪流
     */
    function isPointBlockedForMonster(x, z, radius, colliders, climbables) {
        const r = Math.max(0.6, Number(radius) || 1.0);
        // 強制排除整座新手村城鎮隱形安全區（怪絕不生在城裡，也不可踏入城鎮）
        if (isInsideSafeZone(x, z, r + 1.6)) return true;
        // 排除無縫大圖書館室內外與考試涼亭
        if (x >= -19.2 - r && x <= -4.4 + r && z >= 0.0 - r && z <= 13.0 + r) return true;
        if (x >= 10.2 - r && x <= 18.4 + r && z >= -5.2 - r && z <= 2.8 + r) return true;
        // 排除溪流主河道
        const streamX = getStreamCenterX(z);
        if (Math.abs(x - streamX) < 3.6 + r) return true;
        // 排除所有建築物與攀爬遺跡碰撞箱
        for (const c of (colliders || [])) {
            if (x >= c.minX - r && x <= c.maxX + r && z >= c.minZ - r && z <= c.maxZ + r) return true;
        }
        for (const b of (climbables || [])) {
            if (x >= b.minX - r && x <= b.maxX + r && z >= b.minZ - r && z <= b.maxZ + r) return true;
        }
        return false;
    }

    function findSafeMonsterSpot(x, z, radius, colliders, climbables) {
        if (!isPointBlockedForMonster(x, z, radius + 0.6, colliders, climbables)) return { x, z };
        for (let ring = 2; ring <= 24; ring += 2) {
            for (let a = 0; a < 16; a++) {
                const ang = (a / 16) * Math.PI * 2;
                const nx = x + Math.cos(ang) * ring;
                const nz = z + Math.sin(ang) * ring;
                if (Math.abs(nx) > 106 || Math.abs(nz) > 106) continue;
                if (!isPointBlockedForMonster(nx, nz, radius + 0.7, colliders, climbables)) {
                    return { x: nx, z: nz };
                }
            }
        }
        return { x, z };
    }

    function createMonsterTelegraphAndHpBar(THREE, parentGroup, radius, barY) {
        // 地面 0.8 秒紅色攻擊預警圈（外圈＋擴張內環）
        const teleGroup = new THREE.Group();
        const outerRing = new THREE.Mesh(
            new THREE.RingGeometry(radius * 1.45, radius * 1.72, 32),
            new THREE.MeshBasicMaterial({ color: 0xFB7185, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
        );
        outerRing.rotation.x = -Math.PI / 2;
        const innerFill = new THREE.Mesh(
            new THREE.CircleGeometry(radius * 1.45, 32),
            new THREE.MeshBasicMaterial({ color: 0xF43F5E, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
        );
        innerFill.rotation.x = -Math.PI / 2;
        innerFill.scale.setScalar(0.1);
        teleGroup.add(outerRing, innerFill);
        teleGroup.position.y = 0.08;
        teleGroup.visible = false;
        parentGroup.add(teleGroup);

        // 怪物頭頂極簡血條（受擊後顯示）
        const hpGroup = new THREE.Group();
        hpGroup.position.y = barY;
        const hpBg = new THREE.Mesh(
            new THREE.PlaneGeometry(1.36, 0.14),
            new THREE.MeshBasicMaterial({ color: 0x0B0E17, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        const hpFillMat = new THREE.MeshBasicMaterial({ color: 0xFB7185, side: THREE.DoubleSide });
        const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.085), hpFillMat);
        hpFill.position.z = 0.01;
        hpGroup.add(hpBg, hpFill);
        hpGroup.visible = false;
        parentGroup.add(hpGroup);

        return { teleGroup, teleInner: innerFill, hpGroup, hpFill };
    }

    function buildElementalSlimeMesh(THREE, spec) {
        const g = new THREE.Group();
        const outerMat = new THREE.MeshPhysicalMaterial({
            color: spec.color,
            roughness: 0.14,
            metalness: 0.05,
            clearcoat: 0.92,
            clearcoatRoughness: 0.12,
            transparent: true,
            opacity: 0.84
        });
        const outer = new THREE.Mesh(new THREE.SphereGeometry(0.92, 22, 16), outerMat);
        outer.scale.set(1.16, 0.78, 1.16);
        outer.position.y = 0.68;
        outer.castShadow = true;

        // 底部柔軟果凍裙邊
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.14, 10, 24), outerMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.16;

        // 內部旋轉發光元素晶核
        const core = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.36, 0),
            new THREE.MeshStandardMaterial({ color: 0xFFFFFF, emissive: spec.color, emissiveIntensity: 0.95, roughness: 0.18 })
        );
        core.position.y = 0.72;

        // 精緻高光動漫大眼＋微光腮紅
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0B0E17 });
        const specMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
        const blushMat = new THREE.MeshBasicMaterial({ color: 0xFDA4AF, transparent: true, opacity: 0.65 });
        for (const sx of [-1, 1]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), eyeMat);
            eye.scale.set(0.88, 1.18, 0.65);
            eye.position.set(sx * 0.30, 0.76, 0.92);
            const hl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), specMat);
            hl.position.set(sx * 0.27, 0.81, 0.98);
            const blush = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), blushMat);
            blush.position.set(sx * 0.44, 0.64, 0.91);
            blush.rotation.y = sx * 0.38;
            g.add(eye, hl, blush);
        }

        // 各屬性專屬立體冠飾（風翼／水冠／烈炎角／岩晶甲）
        const accentMat = new THREE.MeshStandardMaterial({
            color: spec.accent || spec.color,
            emissive: spec.color,
            emissiveIntensity: 0.52,
            roughness: 0.28,
            metalness: 0.35
        });
        if (spec.kind === 'wind') {
            for (const sx of [-1, 1]) {
                const wing = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 4), accentMat);
                wing.scale.set(0.35, 1, 1);
                wing.position.set(sx * 0.82, 1.05, -0.08);
                wing.rotation.z = sx * -0.95;
                g.add(wing);
            }
            const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 5), accentMat);
            leaf.position.set(0, 1.54, 0);
            g.add(leaf);
        } else if (spec.kind === 'water') {
            const tiara = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 20), accentMat);
            tiara.rotation.x = Math.PI / 2;
            tiara.position.y = 1.44;
            const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), accentMat);
            drop.scale.set(0.75, 1.35, 0.75);
            drop.position.y = 1.72;
            g.add(tiara, drop);
        } else if (spec.kind === 'fire') {
            for (const sx of [-1, 1]) {
                const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.64, 7), accentMat);
                horn.position.set(sx * 0.36, 1.48, 0.08);
                horn.rotation.z = sx * -0.42;
                horn.rotation.x = 0.2;
                g.add(horn);
            }
            const crownFlame = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.56, 6), accentMat);
            crownFlame.position.y = 1.62;
            g.add(crownFlame);
        } else {
            // Geo 岩晶皇冠甲片
            for (let k = 0; k < 5; k++) {
                const a = (k / 5) * Math.PI * 2;
                const plate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.12), accentMat);
                plate.position.set(Math.sin(a) * 0.86, 0.92, Math.cos(a) * 0.86);
                plate.rotation.y = a;
                plate.rotation.x = -0.35;
                g.add(plate);
            }
            const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 6), accentMat);
            horn.position.y = 1.52;
            g.add(horn);
        }

        g.add(outer, rim, core);
        g.userData.coreMesh = core;
        g.userData.bodyMesh = outer;
        return g;
    }

    function buildShadowSentinelMesh(THREE) {
        const g = new THREE.Group();
        const armorMat = new THREE.MeshStandardMaterial({ color: 0x1E1B3A, roughness: 0.32, metalness: 0.65 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0xA855F7, emissive: 0x9333EA, emissiveIntensity: 0.85, roughness: 0.2 });
        const visorMat = new THREE.MeshBasicMaterial({ color: 0xF43F5E });

        const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), armorMat);
        torso.scale.set(0.95, 1.35, 0.82);
        torso.position.y = 1.38;
        torso.castShadow = true;

        const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), trimMat);
        chestCore.position.set(0, 1.44, 0.42);

        const helm = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.68, 6), armorMat);
        helm.position.y = 2.28;
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.24), visorMat);
        visor.position.set(0, 2.18, 0.26);

        for (const sx of [-1, 1]) {
            const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 5), armorMat);
            pauldron.position.set(sx * 0.86, 1.68, 0);
            pauldron.rotation.z = sx * -0.72;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 16), trimMat);
            ring.position.set(sx * 0.82, 1.25, 0.15);
            g.add(pauldron, ring);
        }

        // 浮空深淵光刃
        const bladeGrp = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.05), trimMat);
        blade.position.y = 0.65;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.12), armorMat);
        bladeGrp.add(blade, guard);
        bladeGrp.position.set(-0.98, 1.15, 0.35);
        bladeGrp.rotation.set(0.45, 0, -0.25);

        const baseHalo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 8, 28), trimMat);
        baseHalo.rotation.x = Math.PI / 2;
        baseHalo.position.y = 0.25;

        g.add(torso, chestCore, helm, visor, bladeGrp, baseHalo);
        g.userData.coreMesh = chestCore;
        g.userData.bladeMesh = bladeGrp;
        return g;
    }

    function buildSlimesAndCrystals(THREE, scene, entities, walkablePlatforms, villageColliders, climbables) {
        // v18.3.0：12 隻野外元素怪物全面分佈於 280m 四象限荒野（南翠風原野／東紅楓溪谷／西古石林／北深淵外圍），嚴格排除城鎮隱形安全區！
        const monsterDefs = [
            // 南境翠風草原（3 隻）
            { name: '風靈晶核史萊姆', kind: 'wind', color: 0x34D399, accent: 0xA7F3D0, x: -16.0, z: 48.0, hp: 95, dmg: 14, ranged: false },
            { name: '水韻晶核史萊姆', kind: 'water', color: 0x38BDF8, accent: 0xBAE6FD, x: 14.0, z: 58.0, hp: 100, dmg: 14, ranged: false },
            { name: '岩甲巨角史萊姆', kind: 'geo', color: 0xFBBF24, accent: 0xFEF08A, x: -34.0, z: 74.0, hp: 125, dmg: 16, ranged: false },
            // 東岸紅楓溪谷（3 隻）
            { name: '烈炎角冠史萊姆', kind: 'fire', color: 0xFB7185, accent: 0xFDBA74, x: 56.0, z: 24.0, hp: 110, dmg: 16, ranged: true },
            { name: '風靈晶核史萊姆', kind: 'wind', color: 0x34D399, accent: 0xA7F3D0, x: 64.0, z: -20.0, hp: 105, dmg: 15, ranged: false },
            { name: '深淵暗影魔偶', kind: 'sentinel', color: 0xA855F7, accent: 0xF43F5E, x: 78.0, z: 46.0, hp: 155, dmg: 19, ranged: false },
            // 西境古石林遺跡（3 隻）
            { name: '水韻晶核史萊姆', kind: 'water', color: 0x38BDF8, accent: 0xBAE6FD, x: -54.0, z: 16.0, hp: 105, dmg: 15, ranged: false },
            { name: '深淵暗影魔偶', kind: 'sentinel', color: 0xA855F7, accent: 0xF43F5E, x: -68.0, z: -24.0, hp: 150, dmg: 18, ranged: false },
            { name: '岩甲巨角史萊姆', kind: 'geo', color: 0xFBBF24, accent: 0xFEF08A, x: -78.0, z: 44.0, hp: 130, dmg: 17, ranged: false },
            // 北境深淵古道（3 隻，拱衛 z=-74 深淵魔王祭壇）
            { name: '烈炎角冠史萊姆', kind: 'fire', color: 0xFB7185, accent: 0xFDBA74, x: -28.0, z: -46.0, hp: 118, dmg: 17, ranged: true },
            { name: '岩甲巨角史萊姆', kind: 'geo', color: 0xFBBF24, accent: 0xFEF08A, x: 34.0, z: -48.0, hp: 128, dmg: 17, ranged: false },
            { name: '深淵暗影魔偶', kind: 'sentinel', color: 0xA855F7, accent: 0xF43F5E, x: -18.0, z: -64.0, hp: 160, dmg: 20, ranged: false }
        ];

        for (const s of monsterDefs) {
            const rad = s.kind === 'sentinel' ? 1.15 : 1.05;
            const safe = findSafeMonsterSpot(s.x, s.z, rad, villageColliders, climbables);
            const g = s.kind === 'sentinel' ? buildShadowSentinelMesh(THREE) : buildElementalSlimeMesh(THREE, s);
            const hudParts = createMonsterTelegraphAndHpBar(THREE, g, rad, s.kind === 'sentinel' ? 2.85 : 2.15);

            const baseY = getTerrainHeightAt(safe.x, safe.z);
            g.position.set(safe.x, baseY, safe.z);
            scene.add(g);
            entities.push({
                id: `monster_${s.kind}_${Math.round(safe.x)}_${Math.round(safe.z)}`,
                type: 'slime',
                monsterKind: s.kind,
                name: s.name,
                mesh: g,
                baseY,
                homeX: safe.x,
                homeZ: safe.z,
                radius: rad,
                hp: s.hp,
                maxHp: s.hp,
                atkDmg: s.dmg,
                ranged: Boolean(s.ranged),
                aggroRange: s.kind === 'sentinel' ? 12.5 : 10.5,
                atkRange: s.ranged ? 8.2 : 2.75,
                moveSpeed: s.kind === 'sentinel' ? 4.3 : 3.5,
                aiState: 'idle',
                aiTimer: 0,
                aiCooldownUntil: 0,
                lungeDirX: 0,
                lungeDirZ: 1,
                hitAppliedThisStrike: false,
                teleGroup: hudParts.teleGroup,
                teleInner: hudParts.teleInner,
                hpGroup: hudParts.hpGroup,
                hpFill: hudParts.hpFill,
                accentColor: s.color,
                alive: true,
                phase: Math.random() * 6
            });
        }

        const crystalCoords = [
            { x: -16, z: 7, name: '蒼翠記憶結晶' },
            { x: 16, z: -7, name: '星光記憶結晶' },
            { x: 33, z: 6, name: '溪畔靈石結晶' },
            { x: -33, z: -2, name: '風車嶺結晶' },
            { x: -22, z: -62, name: '北境遺跡結晶', onPlatform: true },
            { x: 22, z: -62, name: '瞭望石柱結晶', onPlatform: true },
            { x: 4, z: 66, name: '南境翠風結晶' },
            { x: 64, z: 10, name: '紅楓溪谷結晶' },
            { x: -64, z: 8, name: '古石林結晶', onPlatform: true }
        ];
        for (const c of crystalCoords) {
            const crystal = new THREE.Group();
            const spire = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.32, 0),
                new THREE.MeshPhysicalMaterial({
                    color: 0x7DD3FC,
                    emissive: 0x0284C7,
                    emissiveIntensity: 0.65,
                    roughness: 0.12,
                    metalness: 0.15,
                    clearcoat: 1.0,
                    transparent: true,
                    opacity: 0.92
                })
            );
            spire.scale.set(0.68, 1.65, 0.68);
            spire.castShadow = true;
            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(0.42, 0.022, 8, 28),
                new THREE.MeshBasicMaterial({ color: 0xBAE6FD, transparent: true, opacity: 0.78 })
            );
            ring.rotation.x = Math.PI * 0.42;
            const innerCore = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.14, 0),
                new THREE.MeshBasicMaterial({ color: 0xFFFFFF })
            );
            crystal.add(spire, innerCore, ring);
            let baseY = getTerrainHeightAt(c.x, c.z) + 1.05;
            if (c.onPlatform) {
                for (const p of walkablePlatforms) {
                    if (c.x >= p.minX && c.x <= p.maxX && c.z >= p.minZ && c.z <= p.maxZ) {
                        baseY = Math.max(baseY, p.topY + 0.95);
                    }
                }
            }
            crystal.position.set(c.x, baseY, c.z);
            scene.add(crystal);
            entities.push({
                id: `crystal_${c.x}_${c.z}`,
                type: 'crystal',
                name: c.name,
                mesh: crystal,
                baseY,
                alive: true,
                phase: Math.random() * 6
            });
        }
    }

    function buildClimbableRuinsAndBoss(THREE, scene, climbables, walkablePlatforms, entities) {
        const rockMat = new THREE.MeshStandardMaterial({ color: 0x6D758C, roughness: 0.92, metalness: 0.05 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x949DB5, roughness: 0.75 });
        const runeMat = new THREE.MeshStandardMaterial({ color: 0xFB7185, emissive: 0xE11D48, emissiveIntensity: 0.85 });

        const walls = [
            { x: -22, z: -62, w: 6.4, h: 5.2, d: 4.4, rune: true },
            { x: 22, z: -62, w: 5.8, h: 6.0, d: 5.4, rune: true },
            { x: -64, z: 8, w: 5.2, h: 4.6, d: 4.8, rune: true },
            { x: -72, z: -12, w: 4.8, h: 5.8, d: 4.6, rune: false },
            { x: 56, z: 42, w: 4.6, h: 4.2, d: 4.4, rune: false }
        ];
        for (const cf of walls) {
            const base = getTerrainHeightAt(cf.x, cf.z);
            const g = new THREE.Group();
            const body = new THREE.Mesh(new THREE.BoxGeometry(cf.w, cf.h, cf.d), rockMat);
            body.position.y = cf.h / 2;
            body.castShadow = true;
            body.receiveShadow = true;
            const cap = new THREE.Mesh(new THREE.BoxGeometry(cf.w + 0.35, 0.42, cf.d + 0.35), trimMat);
            cap.position.y = cf.h - 0.18;
            cap.receiveShadow = true;
            g.add(body, cap);
            if (cf.rune) {
                const strip = new THREE.Mesh(new THREE.BoxGeometry(cf.w * 0.55, 0.14, cf.d + 0.08), runeMat);
                strip.position.y = cf.h * 0.56;
                g.add(strip);
            }
            g.position.set(cf.x, base, cf.z);
            scene.add(g);

            const box = {
                minX: cf.x - cf.w / 2,
                maxX: cf.x + cf.w / 2,
                minZ: cf.z - cf.d / 2,
                maxZ: cf.z + cf.d / 2,
                topY: base + cf.h,
                maxY: base + cf.h
            };
            climbables.push(box);
            walkablePlatforms.push(box);
        }

        // 北境深淵魔王祭壇（外擴至 z = -74，完全獨立於城鎮外）
        const altarZ = -74;
        const altarY = getTerrainHeightAt(0, altarZ);
        const altar = new THREE.Mesh(
            new THREE.CylinderGeometry(6.2, 7.0, 0.5, 24),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 })
        );
        altar.position.set(0, altarY + 0.2, altarZ);
        altar.receiveShadow = true;
        scene.add(altar);

        const runeRing = new THREE.Mesh(
            new THREE.TorusGeometry(4.8, 0.14, 8, 40),
            new THREE.MeshStandardMaterial({ color: 0xF43F5E, emissive: 0xE11D48, emissiveIntensity: 1.0 })
        );
        runeRing.rotation.x = Math.PI / 2;
        runeRing.position.set(0, altarY + 0.48, altarZ);
        scene.add(runeRing);

        const bossGroup = new THREE.Group();
        const bossArmorMat = new THREE.MeshStandardMaterial({ color: 0x1A102B, roughness: 0.34, metalness: 0.62 });
        const bossCore = new THREE.Mesh(
            new THREE.OctahedronGeometry(1.18, 1),
            new THREE.MeshStandardMaterial({ color: 0xFB7185, emissive: 0xE11D48, emissiveIntensity: 0.95, roughness: 0.2, metalness: 0.3 })
        );
        bossCore.position.y = 2.65;
        bossCore.castShadow = true;
        // 威嚴黑曜石魔冠與雙角面具
        const bossMask = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.48, 1.05, 6), bossArmorMat);
        bossMask.position.set(0, 3.65, 0.18);
        const bossVisor = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 0.28), new THREE.MeshBasicMaterial({ color: 0xFDE047 }));
        bossVisor.position.set(0, 3.68, 0.65);
        for (const sx of [-1, 1]) {
            const bHorn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.18, 6), runeMat);
            bHorn.position.set(sx * 0.56, 4.35, 0.05);
            bHorn.rotation.z = sx * -0.45;
            const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.15, 0.72), bossArmorMat);
            gauntlet.position.set(sx * 2.15, 2.55, 0.45);
            gauntlet.rotation.z = sx * 0.25;
            const claw = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 5), runeMat);
            claw.position.set(sx * 2.15, 1.85, 0.55);
            claw.rotation.x = Math.PI;
            bossGroup.add(bHorn, gauntlet, claw);
        }
        const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.12, 10, 36), runeMat);
        ring1.position.y = 2.65;
        ring1.rotation.x = 0.7;
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.08, 8, 36), new THREE.MeshStandardMaterial({ color: 0xC084FC, emissive: 0x9333EA, emissiveIntensity: 0.95 }));
        ring2.position.y = 2.65;
        ring2.rotation.y = 0.9;
        bossGroup.add(bossCore, bossMask, bossVisor, ring1, ring2);
        bossGroup.userData.coreMesh = bossCore;
        bossGroup.userData.ring1 = ring1;
        bossGroup.userData.ring2 = ring2;
        const bossHud = createMonsterTelegraphAndHpBar(THREE, bossGroup, 2.35, 5.25);
        bossGroup.position.set(0, altarY + 0.45, altarZ);
        scene.add(bossGroup);

        entities.push({
            id: 'abyss_boss',
            type: 'boss',
            monsterKind: 'boss',
            name: '深淵知識魔王（錯題領主）',
            mesh: bossGroup,
            baseY: altarY + 0.45,
            homeX: 0,
            homeZ: altarZ,
            radius: 2.2,
            hp: 260,
            maxHp: 260,
            atkDmg: 24,
            ranged: true,
            aggroRange: 14.5,
            atkRange: 11.5,
            moveSpeed: 2.2,
            aiState: 'idle',
            aiTimer: 0,
            aiCooldownUntil: 0,
            lungeDirX: 0,
            lungeDirZ: 1,
            hitAppliedThisStrike: false,
            teleGroup: bossHud.teleGroup,
            teleInner: bossHud.teleInner,
            hpGroup: bossHud.hpGroup,
            hpFill: bossHud.hpFill,
            accentColor: 0xF43F5E,
            alive: true,
            phase: 0
        });
    }

    function createAmbientParticles(THREE, scene) {
        const COUNT = 180;
        const pos = new Float32Array(COUNT * 3);
        for (let i = 0; i < COUNT; i++) {
            pos[i * 3 + 0] = (Math.random() - 0.5) * 75;
            pos[i * 3 + 1] = 0.8 + Math.random() * 10;
            pos[i * 3 + 2] = (Math.random() - 0.5) * 75;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({
            color: 0xFFF7E0,
            size: 0.22,
            transparent: true,
            opacity: 0.75,
            depthWrite: false
        });
        const pts = new THREE.Points(geo, mat);
        scene.add(pts);
        return pts;
    }

    /**
     * v16.5.0：建構真正「推門無縫直接走進去」的實體冒險者大圖書館（自動雙開木門＋室內書架／閱讀桌／館員艾琳櫃檯＋屋頂自動切面防遮擋）
     * 以及東側廣場「知識試煉大廳（大世界考試模式考試官 NPC）」
     */
    const LIB_FOOTPRINT = { minX: -17.2, maxX: -6.8, minZ: 1.7, maxZ: 11.3, doorX: -6.9, doorZ: 6.5 };

    function isInsideLibraryFootprint(x, z) {
        return x >= LIB_FOOTPRINT.minX + 0.15 && x <= LIB_FOOTPRINT.maxX - 0.15 &&
            z >= LIB_FOOTPRINT.minZ + 0.15 && z <= LIB_FOOTPRINT.maxZ - 0.15;
    }

    function buildSeamlessGrandLibraryAndExamHall(THREE, villageGroup, villageColliders, villageEntities) {
        const minX = LIB_FOOTPRINT.minX;
        const maxX = LIB_FOOTPRINT.maxX;
        const minZ = LIB_FOOTPRINT.minZ;
        const maxZ = LIB_FOOTPRINT.maxZ;
        const cx = (minX + maxX) / 2; // -12.0
        const cz = (minZ + maxZ) / 2; // 6.5
        const W = maxX - minX;        // 10.4
        const D = maxZ - minZ;        // 9.6
        const H = 5.2;
        const wallT = 0.36;
        const floorY = 0.05;

        const wallExtMat = new THREE.MeshStandardMaterial({ color: 0xF1E8D8, roughness: 0.86 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x6B4C35, roughness: 0.78 });
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x2B4C7E, roughness: 0.72 });
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xF59E0B, emissive: 0xD97706, emissiveIntensity: 0.45, roughness: 0.3 });
        const floorMat = new THREE.MeshStandardMaterial({ color: 0x7A5638, roughness: 0.82 });
        const carpetMat = new THREE.MeshStandardMaterial({ color: 0x1E3A5F, roughness: 0.9 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x5A3A22, roughness: 0.78 });
        const doorGlassMat = new THREE.MeshStandardMaterial({ color: 0xFEF3C7, emissive: 0xF59E0B, emissiveIntensity: 0.28, roughness: 0.25, transparent: true, opacity: 0.78 });

        const libGroup = new THREE.Group();
        villageGroup.add(libGroup);

        // 1. 室內木質地板、石質門廊與紅藍地毯走道
        const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.12, D + 0.4), floorMat);
        floorMesh.position.set(cx, floorY - 0.04, cz);
        floorMesh.receiveShadow = true;
        libGroup.add(floorMesh);

        const porch = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 0.1, 4.2),
            new THREE.MeshStandardMaterial({ color: 0xC8BFA8, roughness: 0.88 })
        );
        porch.position.set(maxX + 1.0, floorY - 0.05, cz);
        porch.receiveShadow = true;
        libGroup.add(porch);

        const carpet = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.5), carpetMat);
        carpet.rotation.x = -Math.PI / 2;
        carpet.position.set(cx + 1.1, floorY + 0.03, cz);
        libGroup.add(carpet);

        // 2. 四面實體牆壁（東側正門 z ∈ [5.0, 8.0] 留設 3.0m 實心無阻礙大門通道）
        const addWall = (w, h, d, x, y, z, collide = true) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallExtMat);
            m.position.set(x, y, z);
            m.castShadow = true;
            m.receiveShadow = true;
            libGroup.add(m);
            if (collide) {
                villageColliders.push({
                    minX: x - w / 2,
                    maxX: x + w / 2,
                    minZ: z - d / 2,
                    maxZ: z + d / 2
                });
            }
        };
        // 西牆、北牆、南牆
        addWall(wallT, H, D, minX, floorY + H / 2, cz, true);
        addWall(W, H, wallT, cx, floorY + H / 2, minZ, true);
        addWall(W, H, wallT, cx, floorY + H / 2, maxZ, true);
        // 東牆北翼 (z: 1.7..5.0)、南翼 (z: 8.0..11.3)、門楣上方 (y: 3.3..5.2)
        const wingD = 3.3;
        addWall(wallT, H, wingD, maxX, floorY + H / 2, minZ + wingD / 2, true);
        addWall(wallT, H, wingD, maxX, floorY + H / 2, maxZ - wingD / 2, true);
        addWall(wallT, H - 3.3, 3.04, maxX, floorY + 3.3 + (H - 3.3) / 2, cz, false);

        // 門框柱與門額裝飾
        const postN = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.35, 0.24), trimMat);
        postN.position.set(maxX, floorY + 1.68, 5.0);
        const postS = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.35, 0.24), trimMat);
        postS.position.set(maxX, floorY + 1.68, 8.0);
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.28, 3.45), trimMat);
        lintel.position.set(maxX, floorY + 3.36, cz);
        libGroup.add(postN, postS, lintel);

        // 3. 雙開自動木門（靠近自動平滑往內敞開，離開自動緩緩闔上）
        const buildDoorLeaf = (dirZ) => {
            const pivot = new THREE.Group();
            const leafW = 0.14;
            const leafH = 3.18;
            const leafD = 1.44;
            const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafD), woodMat);
            panel.position.set(0, leafH / 2, dirZ * (leafD / 2));
            panel.castShadow = true;
            const windowPane = new THREE.Mesh(new THREE.BoxGeometry(leafW + 0.03, 1.15, 0.86), doorGlassMat);
            windowPane.position.set(0, 2.1, dirZ * (leafD / 2));
            const handle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), goldMat);
            handle.position.set(0.11, 1.38, dirZ * (leafD - 0.18));
            const handleIn = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), goldMat);
            handleIn.position.set(-0.11, 1.38, dirZ * (leafD - 0.18));
            pivot.add(panel, windowPane, handle, handleIn);
            return pivot;
        };
        const leftDoorPivot = buildDoorLeaf(1);
        leftDoorPivot.position.set(maxX - 0.04, floorY, 5.04);
        const rightDoorPivot = buildDoorLeaf(-1);
        rightDoorPivot.position.set(maxX - 0.04, floorY, 7.96);
        libGroup.add(leftDoorPivot, rightDoorPivot);

        // 4. 屋頂與上方金色書本徽記群組（玩家走入室內時自動隱藏屋頂切面，鏡頭完全無遮擋）
        const roofGroup = new THREE.Group();
        const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(7.9, 3.2, 4), roofMat);
        roofMesh.rotation.y = Math.PI / 4;
        roofMesh.position.set(cx, floorY + H + 1.55, cz);
        roofMesh.castShadow = true;
        roofGroup.add(roofMesh);

        const emblemBook = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 1.25), goldMat);
        emblemBook.position.set(maxX + 0.45, floorY + 4.35, cz);
        roofGroup.add(emblemBook);
        libGroup.add(roofGroup);

        // 5. 室內溫暖燈光
        const warmLight1 = new THREE.PointLight(0xFFD9A0, 2.4, 18);
        warmLight1.position.set(cx + 1.4, floorY + 4.2, cz);
        const warmLight2 = new THREE.PointLight(0xFFE4BA, 2.0, 16);
        warmLight2.position.set(cx - 2.2, floorY + 4.2, cz);
        libGroup.add(warmLight1, warmLight2);

        // 6. 室內三側彩色高書架
        const bookPalette = [0x1D4ED8, 0xB91C1C, 0x047857, 0xB45309, 0x4338CA, 0x334155];
        const shelfDefs = [
            { x: cx - 1.5, z: minZ + 0.72, rot: Math.PI / 2 },
            { x: cx + 2.0, z: minZ + 0.72, rot: Math.PI / 2 },
            { x: cx - 1.5, z: maxZ - 0.72, rot: Math.PI / 2 },
            { x: cx + 2.0, z: maxZ - 0.72, rot: Math.PI / 2 },
            { x: minX + 0.72, z: cz - 2.6, rot: 0 },
            { x: minX + 0.72, z: cz + 2.6, rot: 0 }
        ];
        shelfDefs.forEach((sc, sIdx) => {
            const shelf = new THREE.Group();
            const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 3.8, 2.6), woodMat);
            frame.position.y = 1.9;
            shelf.add(frame);
            for (let row = 0; row < 4; row++) {
                const strip = new THREE.Mesh(
                    new THREE.BoxGeometry(1.0, 0.48, 2.25),
                    new THREE.MeshStandardMaterial({ color: bookPalette[(sIdx + row) % bookPalette.length], roughness: 0.72 })
                );
                strip.position.y = 0.65 + row * 0.84;
                shelf.add(strip);
            }
            shelf.position.set(sc.x, floorY, sc.z);
            shelf.rotation.y = sc.rot;
            libGroup.add(shelf);
            const hw = sc.rot === Math.PI / 2 ? 1.35 : 0.52;
            const hd = sc.rot === Math.PI / 2 ? 0.52 : 1.35;
            villageColliders.push({ minX: sc.x - hw, maxX: sc.x + hw, minZ: sc.z - hd, maxZ: sc.z + hd });
        });

        // 7. 兩張室內木質閱讀桌與攤開書本
        for (const tz of [cz - 2.2, cz + 2.2]) {
            const tbl = new THREE.Group();
            const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 1.15), woodMat);
            top.position.y = 0.88;
            const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.84, 0.78), woodMat);
            base.position.y = 0.42;
            const openBook = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.34), new THREE.MeshStandardMaterial({ color: 0xFFFDF7, roughness: 0.8 }));
            openBook.position.set(0, 0.98, 0);
            tbl.add(top, base, openBook);
            tbl.position.set(cx + 1.8, floorY, tz);
            libGroup.add(tbl);
            villageColliders.push({ minX: cx + 0.75, maxX: cx + 2.85, minZ: tz - 0.62, maxZ: tz + 0.62 });
        }

        // 8. 西側深處：圖書館接待櫃檯 + 3D 館員艾琳 NPC + 互動金色光環
        const counterX = minX + 2.55;
        const counter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.12, 3.8), woodMat);
        counter.position.set(counterX, floorY + 0.56, cz);
        libGroup.add(counter);
        villageColliders.push({ minX: counterX - 0.65, maxX: counterX + 0.65, minZ: cz - 1.95, maxZ: cz + 1.95 });

        const npc = new THREE.Group();
        const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.05, 12), new THREE.MeshStandardMaterial({ color: 0x1E3A8A, roughness: 0.75 }));
        robe.position.y = 0.65;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), new THREE.MeshStandardMaterial({ color: 0xFFE5D0, roughness: 0.75 }));
        head.position.y = 1.38;
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0x4A3222, roughness: 0.8 }));
        hair.position.set(-0.04, 1.44, 0);
        const haloBook = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
        haloBook.position.y = 2.08;
        npc.add(robe, head, hair, haloBook);
        npc.position.set(counterX - 0.95, floorY, cz);
        libGroup.add(npc);

        const counterRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.95, 0.06, 8, 28),
            new THREE.MeshBasicMaterial({ color: 0xFBBF24, transparent: true, opacity: 0.88 })
        );
        counterRing.rotation.x = Math.PI / 2;
        counterRing.position.set(counterX + 1.45, floorY + 0.06, cz);
        libGroup.add(counterRing);

        const counterMarker = new THREE.Object3D();
        counterMarker.position.set(counterX + 1.45, floorY + 1.0, cz);
        villageGroup.add(counterMarker);
        villageEntities.push({
            id: 'library_counter',
            type: 'library_npc',
            name: '與館員艾琳對話 · 查詢／買書／單字書／寫書',
            mesh: counterMarker,
            npc,
            haloBook,
            baseY: floorY + 1.0,
            alive: true,
            phase: 0
        });

        // --- B. 東側廣場：知識試煉大廳（大世界獨立考試模式 NPC 涼亭）(x = 14.4, z = -1.2) ---
        const ex = 14.4;
        const ez = -1.2;
        const ey = getTerrainHeightAt(ex, ez);
        const examGroup = new THREE.Group();
        const daisMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.78 });
        const examAccent = new THREE.MeshStandardMaterial({ color: 0x007AFF, emissive: 0x0284C7, emissiveIntensity: 0.55, roughness: 0.25 });

        const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.05, 0.28, 24), daisMat);
        dais.position.y = 0.14;
        dais.receiveShadow = true;
        examGroup.add(dais);

        const pillarOffsets = [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]];
        for (const [px, pz] of pillarOffsets) {
            const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.5, 10), daisMat);
            pil.position.set(px, 1.85, pz);
            pil.castShadow = true;
            examGroup.add(pil);
        }
        const pavilionRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.6, 4), new THREE.MeshStandardMaterial({ color: 0x1D4ED8, roughness: 0.65 }));
        pavilionRoof.rotation.y = Math.PI / 4;
        pavilionRoof.position.y = 4.35;
        pavilionRoof.castShadow = true;
        examGroup.add(pavilionRoof);

        const examNpc = new THREE.Group();
        const eRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.08, 12), new THREE.MeshStandardMaterial({ color: 0x0F172A, roughness: 0.72 }));
        eRobe.position.y = 0.66;
        const eHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), new THREE.MeshStandardMaterial({ color: 0xFFE5D0, roughness: 0.75 }));
        eHead.position.y = 1.40;
        const eCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.6 }));
        eCap.position.y = 1.62;
        const eCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), examAccent);
        eCrystal.position.y = 2.18;
        examNpc.add(eRobe, eHead, eCap, eCrystal);
        examNpc.position.set(0, 0.28, -0.55);
        examGroup.add(examNpc);

        const examRing = new THREE.Mesh(
            new THREE.TorusGeometry(1.05, 0.06, 8, 28),
            new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.88 })
        );
        examRing.rotation.x = Math.PI / 2;
        examRing.position.set(0, 0.31, 0.9);
        examGroup.add(examRing);

        examGroup.position.set(ex, ey, ez);
        villageGroup.add(examGroup);

        const examMarker = new THREE.Object3D();
        examMarker.position.set(ex, ey + 1.1, ez + 0.8);
        villageGroup.add(examMarker);
        villageEntities.push({
            id: 'exam_hall_npc',
            type: 'exam_npc',
            name: '知識試煉大廳 · 開始大世界單字考試',
            mesh: examMarker,
            npc: examNpc,
            haloBook: eCrystal,
            baseY: ey + 1.1,
            alive: true,
            phase: 0
        });

        return {
            leftDoorPivot,
            rightDoorPivot,
            roofGroup,
            emblemBook,
            doorOpenT: 0
        };
    }

    /**
     * 建構完整異世界新手村地圖（含原神式 LOD 距離剔除、實體無縫推門大圖書館與考試試煉大廳）
     */
    function buildVillageMap(engine) {
        const { THREE, scene, loadGlbCached } = engine;
        const villageGroup = new THREE.Group();
        scene.add(villageGroup);

        let currentZone = 'village'; // 'village' | 'library'（依角色是否身處圖書館實體空間自動偵測）
        const villageColliders = [];
        const climbables = [];
        const walkablePlatforms = [];
        const entities = [];
        const lodProps = []; // { obj, x, z, maxDistSq, tier }

        // 1. 280m × 280m 四倍寬闊連續地形網格（112×112 分段，兼顧四方荒野起伏與流暢幀率）
        const groundGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 112, 112);
        groundGeo.rotateX(-Math.PI / 2);
        const pos = groundGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            pos.setY(i, getTerrainHeightAt(x, z));
        }
        groundGeo.computeVertexNormals();

        const groundTex = createPainterlyTerrainTexture(THREE);
        // 4K 微細草葉／石粒高頻平鋪凹凸與粗糙度貼圖（平鋪 56×56，近看 15cm 亦清晰立體！）
        const microCanvas = document.createElement('canvas');
        microCanvas.width = 256;
        microCanvas.height = 256;
        const mCtx = microCanvas.getContext('2d');
        mCtx.fillStyle = '#808080';
        mCtx.fillRect(0, 0, 256, 256);
        for (let mi = 0; mi < 1600; mi++) {
            const mx = ((mi * 73) % 256);
            const my = ((mi * 139) % 256);
            const v = 96 + ((mi * 29) % 120);
            mCtx.fillStyle = `rgb(${v},${v},${v})`;
            mCtx.fillRect(mx, my, 2 + (mi % 3), 4 + (mi % 5));
        }
        const microBump = new THREE.CanvasTexture(microCanvas);
        microBump.wrapS = microBump.wrapT = THREE.RepeatWrapping;
        microBump.repeat.set(56, 56);
        microBump.anisotropy = 8;

        const groundMat = new THREE.MeshStandardMaterial({
            map: groundTex,
            bumpMap: microBump,
            bumpScale: 0.16,
            roughness: 0.92,
            metalness: 0.0,
            envMapIntensity: 0.32
        });
        const groundMesh = new THREE.Mesh(groundGeo, groundMat);
        groundMesh.receiveShadow = true;
        villageGroup.add(groundMesh);

        // 2. 東側溪流 + 石拱橋 + 可攀爬遺跡 + 無縫推門實體大圖書館 + 考試試煉大廳（先寫入建築碰撞盒，最後才安全放置怪物！）
        const stream = createAnimatedStream(THREE, villageGroup);
        buildStoneBridge(THREE, villageGroup, walkablePlatforms);
        buildClimbableRuinsAndBoss(THREE, villageGroup, climbables, walkablePlatforms, entities);
        const libCtrl = buildSeamlessGrandLibraryAndExamHall(
            THREE,
            villageGroup,
            villageColliders,
            entities
        );

        // 3. 預先替主建築預約碰撞區（確保草叢與角色一開始就不會穿透未來建物位置）
        const PLACEMENTS = [
            // 廣場中心井泉與涼亭
            { file: 'Well.glb', x: 0, z: 0, rot: 0, targetH: 2.8, collide: 1.4 },
            { file: 'Gazebo.glb', x: 10.5, z: -9.5, rot: -0.6, targetH: 4.5, collide: 1.8 },
            { file: 'Bonfire_Lit.glb', x: 9.2, z: -7.8, rot: 0, targetH: 1.1, light: true },
            { file: 'Bench_1.glb', x: -4.2, z: 4.0, rot: 0.78, targetH: 0.95 },
            { file: 'Bench_1.glb', x: 4.2, z: 4.0, rot: -0.78, targetH: 0.95 },

            // 北側：冒險者公會旅館 & 鐘樓地標
            { file: 'Inn.glb', x: -10.5, z: -14.5, rot: 0.25, targetH: 8.6, collide: 4.2 },
            { file: 'Bell_Tower.glb', x: 11.2, z: -15.5, rot: -0.35, targetH: 11.8, collide: 2.5 },

            // 西區民居與鐵匠鋪（為無縫大圖書館留出寬敞入口廣場）
            { file: 'Blacksmith.glb', x: -17.5, z: -5.2, rot: 1.45, targetH: 6.2, collide: 3.2 },
            { file: 'House_1.glb', x: -24.2, z: 8.5, rot: 1.2, targetH: 5.8, collide: 2.8 },
            { file: 'House_2.glb', x: -12.5, z: 18.8, rot: 2.75, targetH: 5.9, collide: 2.8 },
            { file: 'House_3.glb', x: -25.5, z: -9.0, rot: 1.1, targetH: 5.5, collide: 2.6 },

            // 東區市集與風車農舍（避開溪流 x ≈ 23）
            { file: 'MarketStand_1.glb', x: 9.5, z: 5.5, rot: -1.1, targetH: 2.9, collide: 1.3 },
            { file: 'MarketStand_2.glb', x: 10.2, z: 9.5, rot: -1.45, targetH: 2.8, collide: 1.3 },
            { file: 'House_4.glb', x: 13.5, z: 14.2, rot: -2.4, targetH: 5.4, collide: 2.6 },
            { file: 'Stable.glb', x: 32.5, z: 12.0, rot: -1.8, targetH: 4.9, collide: 3.1 },
            { file: 'Mill.glb', x: 35.0, z: -5.5, rot: -1.5, targetH: 9.6, collide: 2.8 },

            // 村莊生活道具
            { file: 'Cart.glb', x: -12.5, z: -3.2, rot: 0.4, targetH: 1.75, collide: 1.0 },
            { file: 'Barrel.glb', x: -13.6, z: -6.8, rot: 0.2, targetH: 0.95 },
            { file: 'Crate.glb', x: -13.0, z: -7.8, rot: 0.5, targetH: 0.92 },
            { file: 'Fence.glb', x: 29.8, z: 4.2, rot: 0.1, targetH: 1.15 },
            { file: 'Fence.glb', x: 29.8, z: 7.4, rot: 0.1, targetH: 1.15 },

            // 環村自然森林與花叢（多種類樹木層次包圍）
            { file: 'CommonTree_1.glb', x: -22, z: 17, rot: 0.4, targetH: 7.4 },
            { file: 'CommonTree_3.glb', x: -27, z: 2, rot: 1.7, targetH: 6.8 },
            { file: 'BirchTree_1.glb', x: -8, z: 25, rot: 2.2, targetH: 7.8 },
            { file: 'BirchTree_Autumn_2.glb', x: 8, z: 24, rot: 0.9, targetH: 7.5 },
            { file: 'CommonTree_1.glb', x: 17, z: -18, rot: 1.1, targetH: 8.2 },
            { file: 'PineTree_1.glb', x: -22, z: -22, rot: 0.3, targetH: 9.2 },
            { file: 'PineTree_1.glb', x: 20, z: -30, rot: 2.4, targetH: 8.8 },
            { file: 'BirchTree_3.glb', x: 33, z: 20, rot: 0.6, targetH: 7.2 },
            { file: 'BirchTree_Autumn_2.glb', x: 36, z: -19, rot: 1.5, targetH: 7.6 },
            { file: 'CommonTree_3.glb', x: -33, z: -16, rot: 2.8, targetH: 7.9 },
            { file: 'PineTree_1.glb', x: -14, z: -36, rot: 0.5, targetH: 9.5 },
            { file: 'PineTree_1.glb', x: 14, z: -36, rot: 1.8, targetH: 9.5 },
            { file: 'Bush_1.glb', x: -6.5, z: -6.5, rot: 0.3, targetH: 1.2 },
            { file: 'Bush_1.glb', x: 6.5, z: -6.5, rot: 1.9, targetH: 1.15 },
            { file: 'Flowers.glb', x: -5.4, z: 6.2, rot: 0.4, targetH: 0.55 },
            { file: 'Flowers.glb', x: 5.8, z: 6.5, rot: 1.2, targetH: 0.55 },
            { file: 'Flowers.glb', x: 15.8, z: 2.8, rot: 0.8, targetH: 0.55 },
            { file: 'Rock_Moss_1.glb', x: 17.5, z: -13.5, rot: 0.5, targetH: 1.6 },
            { file: 'Rock_1.glb', x: -28.0, z: 12.0, rot: 1.1, targetH: 1.8 },
            { file: 'Lilypad.glb', x: 22.8, z: 7.5, rot: 0.5, targetH: 0.16, waterY: -0.31 },
            { file: 'Lilypad.glb', x: 23.6, z: -6.2, rot: 2.1, targetH: 0.16, waterY: -0.31 },

            // v18.3.0 四方擴充荒野自然林木與岩石地標（南原野／東紅楓溪谷／西古石林／北深淵外圍）
            { file: 'BirchTree_1.glb', x: -24, z: 54, rot: 0.8, targetH: 8.2 },
            { file: 'CommonTree_1.glb', x: 18, z: 68, rot: 2.1, targetH: 8.6 },
            { file: 'BirchTree_3.glb', x: -42, z: 66, rot: 1.4, targetH: 7.9 },
            { file: 'CommonTree_3.glb', x: 38, z: 78, rot: 0.5, targetH: 8.4 },
            { file: 'Rock_Moss_1.glb', x: -6, z: 62, rot: 0.9, targetH: 2.3, collide: 1.3 },
            { file: 'Rock_1.glb', x: 12, z: 82, rot: 2.2, targetH: 2.6, collide: 1.5 },
            { file: 'Flowers.glb', x: -12, z: 56, rot: 0.7, targetH: 0.65 },
            { file: 'Flowers.glb', x: 8, z: 64, rot: 1.9, targetH: 0.65 },

            { file: 'BirchTree_Autumn_2.glb', x: 52, z: 12, rot: 0.3, targetH: 8.6 },
            { file: 'BirchTree_Autumn_2.glb', x: 68, z: -8, rot: 1.7, targetH: 9.0 },
            { file: 'BirchTree_Autumn_2.glb', x: 76, z: 28, rot: 2.6, targetH: 8.4 },
            { file: 'CommonTree_1.glb', x: 58, z: -36, rot: 1.1, targetH: 8.2 },
            { file: 'Rock_Moss_1.glb', x: 62, z: 16, rot: 0.4, targetH: 2.4, collide: 1.4 },
            { file: 'Rock_1.glb', x: 82, z: -18, rot: 1.8, targetH: 2.8, collide: 1.6 },

            { file: 'PineTree_1.glb', x: -54, z: -8, rot: 0.6, targetH: 9.8 },
            { file: 'PineTree_1.glb', x: -68, z: 28, rot: 2.0, targetH: 9.6 },
            { file: 'CommonTree_3.glb', x: -82, z: -18, rot: 1.3, targetH: 8.8 },
            { file: 'PineTree_1.glb', x: -58, z: -42, rot: 2.7, targetH: 10.2 },
            { file: 'Rock_Moss_1.glb', x: -52, z: 24, rot: 0.9, targetH: 2.5, collide: 1.4 },
            { file: 'Rock_1.glb', x: -76, z: 18, rot: 1.6, targetH: 3.1, collide: 1.7 },

            { file: 'PineTree_1.glb', x: -34, z: -56, rot: 0.9, targetH: 10.4 },
            { file: 'PineTree_1.glb', x: 34, z: -58, rot: 2.1, targetH: 10.4 },
            { file: 'PineTree_1.glb', x: -24, z: -84, rot: 1.4, targetH: 10.8 },
            { file: 'PineTree_1.glb', x: 24, z: -84, rot: 0.4, targetH: 10.8 },
            { file: 'Rock_1.glb', x: -16, z: -78, rot: 1.2, targetH: 3.0, collide: 1.6 },
            { file: 'Rock_1.glb', x: 16, z: -78, rot: 2.5, targetH: 3.0, collide: 1.6 }
        ];

        for (const p of PLACEMENTS) {
            if (p.collide) {
                villageColliders.push({
                    minX: p.x - p.collide,
                    maxX: p.x + p.collide,
                    minZ: p.z - p.collide,
                    maxZ: p.z + p.collide
                });
            }
        }

        // 3.5 在所有建築碰撞盒註冊完畢後，於安全開闊區生成美化版大世界怪物、記憶結晶與荒野寶箱（絕不與房屋重疊）
        buildSlimesAndCrystals(THREE, villageGroup, entities, walkablePlatforms, villageColliders, climbables);

        // 3.6 v19.0.0 荒野 4 座可開啟 3D 寶箱（chest_closed.glb → chest_open.glb）與動畫怪物群（Spider / Wasp）
        const animatedMonsterMixers = [];
        const CHEST_SPOTS = [
            { id: 'chest_south_meadow', name: '翠風草原・冒險者寶箱', x: -16, z: 58, rot: 0.45, rarity: 4 },
            { id: 'chest_east_creek', name: '紅楓溪谷・秘藏寶箱', x: 56, z: 18, rot: -1.1, rarity: 4 },
            { id: 'chest_west_stones', name: '古石林・星輝寶箱', x: -58, z: 14, rot: 1.35, rarity: 5 },
            { id: 'chest_north_ruins', name: '深淵遺跡・珍貴寶箱', x: 18, z: -64, rot: 2.6, rarity: 5 }
        ];
        for (const cs of CHEST_SPOTS) {
            const cy = getTerrainHeightAt(cs.x, cs.z);
            const chGrp = new THREE.Group();
            chGrp.position.set(cs.x, cy, cs.z);
            chGrp.rotation.y = cs.rot;
            const glowRing = new THREE.Mesh(
                new THREE.RingGeometry(0.65, 0.92, 24),
                new THREE.MeshBasicMaterial({ color: cs.rarity >= 5 ? 0xFBBF24 : 0x38BDF8, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
            );
            glowRing.rotation.x = -Math.PI / 2;
            glowRing.position.y = 0.04;
            chGrp.add(glowRing);
            villageGroup.add(chGrp);

            const chestEnt = {
                id: cs.id,
                type: 'chest',
                name: cs.name,
                rarity: cs.rarity,
                mesh: chGrp,
                glowRing,
                opened: false,
                baseY: cy,
                alive: true,
                phase: Math.random() * 6,
                setOpenedVisual: () => {
                    if (chestEnt.closedNode) chestEnt.closedNode.visible = false;
                    if (chestEnt.openNode) chestEnt.openNode.visible = true;
                    glowRing.visible = false;
                }
            };
            entities.push(chestEnt);

            Promise.all([
                loadGlbCached('assets-3d/props/chest_closed.glb').catch(() => null),
                loadGlbCached('assets-3d/props/chest_open.glb').catch(() => null)
            ]).then(([closedRes, openRes]) => {
                if (disposed) return;
                const fitChest = (res) => {
                    if (!res || !res.scene) return null;
                    const o = res.scene;
                    o.updateMatrixWorld(true);
                    const b = new THREE.Box3().setFromObject(o);
                    const sz = new THREE.Vector3();
                    b.getSize(sz);
                    o.scale.multiplyScalar(1.15 / Math.max(0.01, sz.y));
                    o.updateMatrixWorld(true);
                    const b2 = new THREE.Box3().setFromObject(o);
                    const c2 = new THREE.Vector3();
                    b2.getCenter(c2);
                    o.position.set(-c2.x, -b2.min.y, -c2.z);
                    o.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
                    return o;
                };
                const cn = fitChest(closedRes);
                const on = fitChest(openRes);
                if (cn) { chGrp.add(cn); chestEnt.closedNode = cn; cn.visible = !chestEnt.opened; }
                if (on) { chGrp.add(on); chestEnt.openNode = on; on.visible = chestEnt.opened; }
            }).catch(() => {});
        }

        // 強化部分荒野怪物改載真實 39 骨／29 骨動畫魔獸（深淵毒蛛／烈焰魔蜂），保留原有戰鬥 AI 與安全區邊界！
        const wildMonsterSkins = [
            { glb: 'assets-3d/characters/monster_spider.glb', targetH: 1.45, tint: 0x581C87 },
            { glb: 'assets-3d/characters/monster_wasp.glb', targetH: 1.55, tint: 0xEA580C }
        ];
        let wildIdx = 0;
        for (const ent of entities) {
            if (ent.type !== 'slime') continue;
            if (wildIdx % 3 === 1) {
                const skin = wildMonsterSkins[wildIdx % wildMonsterSkins.length];
                const targetEnt = ent;
                loadGlbCached(skin.glb).then((res) => {
                    if (disposed || !res || !res.scene || !targetEnt.mesh) return;
                    const mob = res.scene;
                    mob.updateMatrixWorld(true);
                    const b0 = new THREE.Box3().setFromObject(mob);
                    const sz0 = new THREE.Vector3();
                    b0.getSize(sz0);
                    mob.scale.multiplyScalar(skin.targetH / Math.max(0.01, sz0.y));
                    mob.updateMatrixWorld(true);
                    const b1 = new THREE.Box3().setFromObject(mob);
                    const c1 = new THREE.Vector3();
                    b1.getCenter(c1);
                    mob.position.set(-c1.x, -b1.min.y, -c1.z);
                    mob.traverse((o) => {
                        if (!o.isMesh) return;
                        o.castShadow = true;
                        o.receiveShadow = true;
                        if (o.isSkinnedMesh) o.frustumCulled = false;
                    });
                    // 隱藏原始簡易幾何身軀，保留血條與紅圈預警
                    targetEnt.mesh.children.forEach((ch) => {
                        if (ch !== targetEnt.hpGroup && ch !== targetEnt.teleGroup) ch.visible = false;
                    });
                    targetEnt.mesh.add(mob);
                    if (res.animations && res.animations.length > 0) {
                        const mx = new THREE.AnimationMixer(mob);
                        const clip = res.animations.find((a) => /walk|flying|idle/i.test(a.name)) || res.animations[0];
                        if (clip) mx.clipAction(clip).play();
                        animatedMonsterMixers.push(mx);
                    }
                }).catch(() => {});
            }
            wildIdx += 1;
        }

        function resolveMonsterCollisions(nx, nz, radius = 1.0) {
            let rx = Math.max(-114, Math.min(114, nx));
            let rz = Math.max(-114, Math.min(114, nz));
            const r = Math.max(0.65, Number(radius) || 1.0);
            const pushOut = (box) => {
                if (rx > box.minX - r && rx < box.maxX + r && rz > box.minZ - r && rz < box.maxZ + r) {
                    const dL = Math.abs(rx - (box.minX - r));
                    const dR = Math.abs(rx - (box.maxX + r));
                    const dF = Math.abs(rz - (box.maxZ + r));
                    const dB = Math.abs(rz - (box.minZ - r));
                    const m = Math.min(dL, dR, dF, dB);
                    if (m === dL) rx = box.minX - r;
                    else if (m === dR) rx = box.maxX + r;
                    else if (m === dF) rz = box.maxZ + r;
                    else rz = box.minZ - r;
                }
            };
            // 強制阻擋怪物進入城鎮隱形安全區（絕不讓怪物踏進城裡或被擊退進城）
            pushOut({
                minX: TOWN_SAFE_BOX.minX - 0.8,
                maxX: TOWN_SAFE_BOX.maxX + 0.8,
                minZ: TOWN_SAFE_BOX.minZ - 0.8,
                maxZ: TOWN_SAFE_BOX.maxZ + 0.8
            });
            const rFromCenter = Math.hypot(rx, rz);
            const minSafeR = TOWN_SAFE_RADIUS + r + 0.8;
            if (rFromCenter < minSafeR) {
                const ang = rFromCenter > 0.01 ? Math.atan2(rz, rx) : Math.PI / 2;
                rx = Math.cos(ang) * minSafeR;
                rz = Math.sin(ang) * minSafeR;
            }
            pushOut({ minX: -18.8, maxX: -4.8, minZ: 0.4, maxZ: 12.6 }); // 大圖書館外框
            pushOut({ minX: 10.6, maxX: 18.0, minZ: -4.8, maxZ: 2.4 });  // 知識試煉涼亭
            for (const c of villageColliders) pushOut(c);
            for (const b of climbables) pushOut(b);
            return { x: rx, z: rz };
        }

        // 4. 原神式近距 LOD 草地 + 輕量光塵
        const grassLayer = createWindGrassLayer(THREE, villageGroup, villageColliders);
        const ambientPts = createAmbientParticles(THREE, villageGroup);
        grassLayer.applyQuality(engine.getQuality());
        ambientPts.visible = engine.getQuality() === 'high';

        // 5. 背景非同步掛載 CC0 建築與植被，並追蹤完整就緒 Promise 供傳送動畫等待地圖載入完成
        let disposed = false;
        let placementsReady = false;
        const animatedProps = [];

        const placementsReadyPromise = Promise.allSettled(
            PLACEMENTS.map(async (p) => {
                const gltf = await loadGlbCached(ASSET_V + p.file);
                if (disposed || !gltf || !gltf.scene) return;
                const obj = gltf.scene;
                obj.rotation.y = p.rot || 0;
                obj.updateMatrixWorld(true);

                const box0 = new THREE.Box3().setFromObject(obj);
                const size = new THREE.Vector3();
                box0.getSize(size);
                const rawH = Math.max(0.001, size.y);
                const scale = (p.targetH || 4.0) / rawH;
                obj.scale.multiplyScalar(scale);
                obj.updateMatrixWorld(true);

                const box1 = new THREE.Box3().setFromObject(obj);
                const center1 = new THREE.Vector3();
                box1.getCenter(center1);
                const groundY = p.waterY !== undefined ? p.waterY : getTerrainHeightAt(p.x, p.z);

                obj.position.set(
                    p.x - center1.x,
                    groundY - box1.min.y - 0.04,
                    p.z - center1.z
                );

                const isSmallProp = (p.targetH || 1) < 2.2;
                const isTree = /Tree/i.test(p.file);
                obj.traverse((child) => {
                    if (!child.isMesh) return;
                    // 僅大型建築與地標投射陰影，小道具與遠樹不耗 ShadowMap
                    child.castShadow = !isSmallProp && !isTree && (p.targetH || 1) >= 2.6;
                    child.receiveShadow = !isSmallProp;
                    if (child.material && child.material.roughness !== undefined) {
                        child.material.roughness = Math.max(0.65, child.material.roughness);
                    }
                    if (/sail|blade|wing|windmill/i.test(child.name || '')) {
                        animatedProps.push({ node: child, axis: 'z', speed: 1.1 });
                    }
                });

                if (p.light) {
                    const pt = new THREE.PointLight(0xFF9F43, 2.2, 12);
                    pt.position.set(p.x, groundY + 0.9, p.z);
                    villageGroup.add(pt);
                    animatedProps.push({ light: pt, baseIntensity: 2.2 });
                }

                villageGroup.add(obj);
                if (isSmallProp || isTree) {
                    lodProps.push({
                        obj,
                        x: p.x,
                        z: p.z,
                        tier: isSmallProp ? 'small' : 'tree'
                    });
                }
            })
        ).finally(() => {
            placementsReady = true;
        });

        function whenReady(timeoutMs = 2800) {
            if (placementsReady) return Promise.resolve(true);
            return Promise.race([
                placementsReadyPromise.then(() => true),
                new Promise((resolve) => setTimeout(() => resolve(placementsReady), Math.max(400, Number(timeoutMs) || 2800)))
            ]);
        }

        function syncLodAt(fx, fz) {
            if (!lodProps.length) return;
            const q = engine.getQuality();
            const smallMaxSq = q === 'ultra' ? 68 * 68 : (q === 'high' ? 46 * 46 : (q === 'medium' ? 32 * 32 : 18 * 18));
            const treeMaxSq = q === 'ultra' ? 132 * 132 : (q === 'high' ? 92 * 92 : (q === 'medium' ? 68 * 68 : 46 * 46));
            for (let i = 0; i < lodProps.length; i++) {
                const lp = lodProps[i];
                const dx = lp.x - fx;
                const dz = lp.z - fz;
                const dSq = dx * dx + dz * dz;
                const lim = lp.tier === 'small' ? smallMaxSq : treeMaxSq;
                const shouldShow = dSq <= lim;
                if (lp.obj.visible !== shouldShow) lp.obj.visible = shouldShow;
            }
        }

        function forceSyncArea(fx, fz) {
            const x = Number(fx) || 0;
            const z = Number(fz) || 0;
            const y = getSurfaceHeightAt(x, z, 20);
            if (grassLayer && grassLayer.windUniforms) {
                grassLayer.windUniforms.uFocusPos.value.set(x, y, z);
            }
            if (libCtrl) {
                const insideNow = isInsideLibraryFootprint(x, z);
                currentZone = insideNow ? 'library' : 'village';
                libCtrl.roofGroup.visible = !insideNow;
            }
            syncLodAt(x, z);
        }

        function setZone(zone) {
            currentZone = zone === 'library' ? 'library' : 'village';
            return currentZone;
        }

        function getSurfaceHeightAt(x, z, currentY) {
            if (isInsideLibraryFootprint(x, z)) return 0.05;
            let h = getTerrainHeightAt(x, z);
            const cur = Number.isFinite(currentY) ? currentY : 0;
            for (const plat of walkablePlatforms) {
                if (x >= plat.minX && x <= plat.maxX && z >= plat.minZ && z <= plat.maxZ) {
                    if (cur >= plat.topY - 0.72 && plat.topY > h) {
                        h = plat.topY;
                    }
                }
            }
            return h;
        }

        let lodFrameCount = 0;
        function update(dt, nowMs, focusPos) {
            const t = nowMs * 0.001;

            // 無縫雙開木門感應（玩家靠近大門 4.8m 內自動平滑敞開，直接走進室內；走進後隱藏屋頂切面防遮擋）
            if (focusPos && libCtrl) {
                const distDoor = Math.hypot(focusPos.x - LIB_FOOTPRINT.doorX, focusPos.z - LIB_FOOTPRINT.doorZ);
                const insideNow = isInsideLibraryFootprint(focusPos.x, focusPos.z);
                currentZone = insideNow ? 'library' : 'village';
                const targetOpen = (distDoor < 4.8 || (insideNow && focusPos.x > -9.2)) ? 1 : 0;
                libCtrl.doorOpenT += (targetOpen - libCtrl.doorOpenT) * Math.min(1, dt * 6.5);
                const openRad = libCtrl.doorOpenT * 1.72;
                libCtrl.leftDoorPivot.rotation.y = -openRad;
                libCtrl.rightDoorPivot.rotation.y = openRad;
                libCtrl.roofGroup.visible = !insideNow;
                if (libCtrl.emblemBook) libCtrl.emblemBook.rotation.y += dt * 1.1;
            }

            // 館員與考試官漂浮徽記動畫
            for (const ent of entities) {
                if (ent.haloBook) {
                    ent.haloBook.rotation.y += dt * 1.4;
                    ent.haloBook.position.y = 2.08 + Math.sin(t * 2.6) * 0.12;
                }
                if (ent.npc) {
                    ent.npc.position.y = (ent.type === 'exam_npc' ? 0.28 : 0.05) + Math.sin(t * 2.2) * 0.025;
                }
            }

            stream.uniforms.uTime.value = t;
            grassLayer.windUniforms.uTime.value = t;
            if (focusPos) {
                grassLayer.windUniforms.uFocusPos.value.set(focusPos.x, focusPos.y || 0, focusPos.z);
            }

            // 原神式距離剔除：每 6 幀依畫質與距離自動開關遠處小物件與樹木，大幅降低 Draw Calls
            lodFrameCount = (lodFrameCount + 1) % 6;
            if (lodFrameCount === 0 && focusPos && lodProps.length > 0) {
                syncLodAt(focusPos.x, focusPos.z);
            }

            if (ambientPts.visible) {
                const pa = ambientPts.geometry.attributes.position;
                for (let i = 0; i < pa.count; i++) {
                    let y = pa.getY(i) - dt * 0.35;
                    let x = pa.getX(i) + Math.sin(t + i) * dt * 0.25;
                    if (y < 0.3) y = 9.5;
                    pa.setXY(i, x, y);
                }
                pa.needsUpdate = true;
            }

            for (const ap of animatedProps) {
                if (ap.node) ap.node.rotation.z += dt * ap.speed;
                if (ap.light) ap.light.intensity = ap.baseIntensity + Math.sin(t * 7.5) * 0.35;
            }
            for (const mx of animatedMonsterMixers) {
                mx.update(Math.min(0.05, dt || 0.016));
            }
        }

        function applyQuality(q) {
            grassLayer.applyQuality(q === 'ultra' ? 'high' : q);
            ambientPts.visible = q === 'ultra' || q === 'high';
        }

        return {
            villageColliders,
            climbables,
            walkablePlatforms,
            entities,
            libraryEntities: entities.filter((e) => e.type === 'library_npc'),
            setZone,
            getZone: () => currentZone,
            isInsideLibrary: isInsideLibraryFootprint,
            getDoorOpenRatio: () => (libCtrl ? libCtrl.doorOpenT : 0),
            getActiveColliders: () => villageColliders,
            getActiveClimbables: () => climbables,
            getActiveBounds: () => null,
            getActiveEntities: () => entities,
            getTerrainHeightAt,
            getSurfaceHeightAt,
            getWorldRadius: () => WORLD_PLAYABLE_RADIUS,
            isInsideSafeZone,
            whenReady,
            forceSyncArea,
            isMapReady: () => placementsReady,
            resolveMonsterCollisions,
            isPointBlockedForMonster: (x, z, r = 1.0) => isPointBlockedForMonster(x, z, r, villageColliders, climbables),
            update,
            applyQuality,
            dispose: () => { disposed = true; }
        };
    }

    MODS.MapVillage = {
        getTerrainHeightAt,
        isInsideSafeZone,
        buildVillageMap
    };
})(typeof window !== 'undefined' ? window : globalThis);

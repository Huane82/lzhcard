/**
 * LZHCard v17.1.0 — 全角色高精度 3D 模型、動漫比例雙子（藍硯／白影）綁骨建構器、
 *                   紅蓮 悸火自然振袖姿態、全角色專屬待機動作與多部件巨龍引擎
 * (js/world3d/character-loader.js)
 *
 * 1. 自動淨化任何 GLB 的 NaN 蒙皮權重（徹底根治白影模型因損毀 WEIGHTS_0 消失問題）。
 * 2. 藍硯（男主角）與白影（女主角）預設採用符合三視圖設計圖的日系動漫比例 3D 綁骨模型（手繪動漫眼眸貼圖、分層髮絲、
 *    外星高科技皮外套／連體短裙與發光青色紋路）；若日後使用者覆蓋含自訂貼圖之高模 .glb，會自動偵測並無縫熱替換。
 * 3. 修復紅蓮 悸火（guren_kika.glb）雙臂過度抬舉拉扯大袖問題，改採優雅自然垂袖站姿與靈動狐尾搖擺。
 * 4. 為所有角色實作統一的「自然呼吸＋週期性專屬待機演出」（大世界探索、3D 角色展示台、過場演出全面同步）。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});
    const ASSET_C = 'assets-3d/characters/';
    const ASSET_W = 'assets-3d/weapons/';

    const CHAR_POOL = [
        {
            id: 'traveler_female',
            name: '白影',
            nameI18n: { 'zh-TW': '白影', en: 'Bai Ying', ja: '白影（ハクエイ）' },
            gender: 'female',
            rarity: 5,
            element: '無屬性',
            elementId: 'none',
            starter: true,
            glb: ASSET_C + 'traveler_female.glb',
            targetHeight: 1.66,
            bodyHex: 0xF1F5F9,
            accentHex: 0x38BDF8,
            haloHex: 0xBAE6FD,
            hairHex: 0xB8E0F8,
            atkBonus: 1.04,
            speedBonus: 1.04,
            skillName: '雙子鏡像・破空閃'
        },
        {
            id: 'traveler_male',
            name: '藍硯',
            nameI18n: { 'zh-TW': '藍硯', en: 'Lan Yan', ja: '藍硯（ランヤン）' },
            gender: 'male',
            rarity: 5,
            element: '無屬性',
            elementId: 'none',
            starter: true,
            glb: ASSET_C + 'traveler_male.glb?v=18.2.0',
            targetHeight: 1.75,
            bodyHex: 0x1E293B,
            accentHex: 0x38BDF8,
            haloHex: 0x38BDF8,
            hairHex: 0x1B2A52,
            atkBonus: 1.04,
            speedBonus: 1.02,
            skillName: '雙子鏡像・擬態突刺'
        },
        {
            id: 'kohaku_hanabi',
            name: '紅蓮 悸火',
            nameI18n: { 'zh-TW': '紅蓮 悸火', en: 'Guren Kika', ja: '紅蓮 悸火' },
            shortName: '悸火',
            gender: 'female',
            rarity: 5,
            element: '烈炎',
            elementId: 'flame',
            weaponType: 'catalyst',
            starter: false,
            limited: true,
            customRig: 'guren_kika',
            glb: ASSET_C + 'guren_kika.glb',
            targetHeight: 1.68,
            pivotZOffset: -0.09,
            bodyHex: 0xB91C1C,
            accentHex: 0xFF6A2B,
            haloHex: 0xFDBA74,
            atkBonus: 1.48,
            speedBonus: 1.16,
            skillName: '受限動量外放・紅蓮碎星'
        },
        {
            id: 'aria_frost',
            name: '冰霜劍姬・艾莉雅',
            nameI18n: { 'zh-TW': '冰霜劍姬・艾莉雅', en: 'Aria', ja: 'アリア' },
            gender: 'female',
            rarity: 5,
            element: '酸蝕',
            elementId: 'acid',
            starter: false,
            limited: true,
            glb: ASSET_C + 'aria_frost.glb',
            targetHeight: 1.68,
            bodyHex: 0xE0F2FE,
            accentHex: 0x38BDF8,
            haloHex: 0x7DD3FC,
            atkBonus: 1.36,
            speedBonus: 1.09,
            skillName: '極寒制冰刃'
        },
        {
            id: 'ren_thunder',
            name: '雷鳴浪人・蓮',
            nameI18n: { 'zh-TW': '雷鳴浪人・蓮', en: 'Ren', ja: 'レン' },
            gender: 'male',
            rarity: 5,
            element: '雷電',
            elementId: 'electro',
            starter: false,
            limited: true,
            glb: ASSET_C + 'ren_thunder.glb',
            targetHeight: 1.76,
            bodyHex: 0x312E81,
            accentHex: 0xC084FC,
            haloHex: 0xC084FC,
            atkBonus: 1.4,
            speedBonus: 1.15,
            skillName: '自由電子・紫電一閃'
        },
        {
            id: 'lumina_star',
            name: '星海聖女・露米娜',
            nameI18n: { 'zh-TW': '星海聖女・露米娜', en: 'Lumina', ja: 'ルミナ' },
            gender: 'female',
            rarity: 5,
            element: '光輻',
            elementId: 'light',
            starter: false,
            limited: false,
            glb: ASSET_C + 'lumina_star.glb',
            targetHeight: 1.67,
            bodyHex: 0xFFFBEB,
            accentHex: 0xFDE047,
            haloHex: 0xFEF08A,
            atkBonus: 1.32,
            speedBonus: 1.06,
            skillName: '光輻棱鏡・聖療'
        },
        {
            id: 'kaito_wind',
            name: '疾風遊俠・海斗',
            nameI18n: { 'zh-TW': '疾風遊俠・海斗', en: 'Kaito', ja: 'カイト' },
            gender: 'male',
            rarity: 4,
            element: '鑽石',
            elementId: 'diamond',
            starter: false,
            limited: false,
            glb: ASSET_C + 'kaito_wind.glb',
            targetHeight: 1.75,
            bodyHex: 0x065F46,
            accentHex: 0x22C55E,
            haloHex: 0x86EFAC,
            atkBonus: 1.18,
            speedBonus: 1.24,
            skillName: '碳晶連斬'
        },
        {
            id: 'mika_flame',
            name: '熾焰魔導・美佳',
            nameI18n: { 'zh-TW': '熾焰魔導・美佳', en: 'Mika', ja: 'ミカ' },
            gender: 'female',
            rarity: 4,
            element: '烈炎',
            elementId: 'flame',
            starter: false,
            limited: false,
            glb: ASSET_C + 'mika_flame.glb',
            targetHeight: 1.66,
            bodyHex: 0x7F1D1D,
            accentHex: 0xFF6A2B,
            haloHex: 0xFDBA74,
            atkBonus: 1.24,
            speedBonus: 1.06,
            skillName: '紅蓮爆焰'
        }
    ];

    const WEAPON_POOL = [
        { id: 'starter_sword', name: '旅者鐵劍', rarity: 3, shape: 'sword', glb: ASSET_W + 'starter_sword.glb', colorHex: 0xE2E8F0, atkAdd: 0, starter: true, targetLen: 1.12 },
        { id: 'crimson_catalyst', name: '紅蓮五芒星法輪（法器）', rarity: 5, shape: 'catalyst', glb: '', colorHex: 0xFF6A2B, atkAdd: 24, limited: true, starter: true, targetLen: 0.72 },
        { id: 'skyward_blade', name: '天空之刃', rarity: 5, shape: 'sword', glb: ASSET_W + 'skyward_blade.glb', colorHex: 0x7DD3FC, atkAdd: 18, limited: true, targetLen: 1.25 },
        { id: 'crimson_claymore', name: '赤炎狼末大劍', rarity: 5, shape: 'claymore', glb: ASSET_W + 'crimson_claymore.glb', colorHex: 0xFDA4AF, atkAdd: 22, limited: true, targetLen: 1.45 },
        { id: 'astral_staff', name: '星穹巡禮法典（法器）', rarity: 5, shape: 'catalyst', glb: ASSET_W + 'astral_staff.glb', colorHex: 0xFDE047, atkAdd: 20, limited: false, targetLen: 0.78 },
        { id: 'emerald_spear', name: '蒼翠破風槍', rarity: 4, shape: 'spear', glb: ASSET_W + 'emerald_spear.glb', colorHex: 0x6EE7B7, atkAdd: 10, limited: false, targetLen: 1.52 },
        { id: 'frost_saber', name: '寒霜太刀', rarity: 4, shape: 'sword', glb: ASSET_W + 'frost_saber.glb', colorHex: 0xBAE6FD, atkAdd: 10, limited: false, targetLen: 1.26 }
    ];

    /**
     * 打造紅蓮 悸火專屬「烈炎法器（浮游五芒星炎輪＋核心星火）」3D 模型
     */
    function buildCrimsonCatalystMesh(THREE, accentHex = 0xFF6A2B) {
        const g = new THREE.Group();
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xFBBF24, metalness: 0.78, roughness: 0.22, emissive: 0x92400E, emissiveIntensity: 0.35 });
        const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xFFF7ED });
        const flameAuraMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
        const petalMat = new THREE.MeshBasicMaterial({ color: 0xFB7185, transparent: true, opacity: 0.9, side: THREE.DoubleSide });

        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), flameCoreMat);
        const aura = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), flameAuraMat);
        const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 10, 32), goldMat);
        const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.012, 8, 24), flameAuraMat);
        innerRing.rotation.x = Math.PI / 3;
        innerRing.rotation.y = Math.PI / 4;

        // 五枚環繞緋炎花瓣符片
        const petals = new THREE.Group();
        for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2;
            const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), petalMat);
            p.scale.set(0.65, 1.45, 0.35);
            p.position.set(Math.cos(ang) * 0.29, Math.sin(ang) * 0.29, 0);
            p.rotation.z = ang - Math.PI / 2;
            petals.add(p);
        }
        g.add(core, aura, outerRing, innerRing, petals);
        g.userData = { outerRing, innerRing, petals, core };
        return g;
    }

    // 共用暫存向量／四元數（避免每幀 GC）
    let cachedFaceTextures = {};

    function sanitizeSkinnedGeometry(rootObj) {
        if (!rootObj) return;
        rootObj.traverse((node) => {
            if (!node.isMesh || !node.geometry) return;
            if (node.isSkinnedMesh) node.frustumCulled = false;
            const sw = node.geometry.getAttribute('skinWeight');
            if (sw && sw.array) {
                let changed = false;
                for (let i = 0; i < sw.count; i++) {
                    const x = sw.getX(i);
                    const y = sw.getY(i);
                    const z = sw.getZ(i);
                    const w = sw.getW(i);
                    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(w)) {
                        sw.setXYZW(i, 1, 0, 0, 0);
                        changed = true;
                    } else {
                        const sum = x + y + z + w;
                        if (sum <= 0.0001) {
                            sw.setXYZW(i, 1, 0, 0, 0);
                            changed = true;
                        }
                    }
                }
                if (changed) sw.needsUpdate = true;
            }
            const pos = node.geometry.getAttribute('position');
            if (pos && pos.array) {
                let changed = false;
                for (let i = 0; i < pos.array.length; i++) {
                    if (!Number.isFinite(pos.array[i])) {
                        pos.array[i] = 0;
                        changed = true;
                    }
                }
                if (changed) {
                    pos.needsUpdate = true;
                    node.geometry.computeBoundingBox();
                    node.geometry.computeBoundingSphere();
                }
            }
        });
    }

    function computeSafeBox3(THREE, obj) {
        const box = new THREE.Box3().setFromObject(obj);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        if (Number.isFinite(sz.y) && sz.y > 0.001 && Number.isFinite(box.min.y)) {
            return { box, size: sz };
        }
        // 若 SkinnedMesh 尚未初始化骨架矩陣導致空或 NaN 包圍盒，改採固定備援尺度
        const fallbackBox = new THREE.Box3(new THREE.Vector3(-0.35, 0, -0.35), new THREE.Vector3(0.35, 1.68, 0.35));
        return { box: fallbackBox, size: new THREE.Vector3(0.7, 1.68, 0.7) };
    }

    /**
     * 判斷使用者是否已用 Blender/Tripo3D 自訂高模覆蓋 traveler_male.glb / traveler_female.glb：
     * 內建 CC0 佔位模型僅包含 Adventurer_Body 且完全無貼圖；只要偵測到自訂貼圖或非預設網格即優先載入該 .glb。
     */
    function isCustomUserReplacedGlb(gltfScene) {
        if (!gltfScene) return false;
        let hasTexture = false;
        let hasAdventurerPlaceholder = false;
        gltfScene.traverse((o) => {
            if (!o.isMesh) return;
            const n = String(o.name || '').toLowerCase();
            if (n.includes('adventurer_body') || n.includes('adventurer_head')) {
                hasAdventurerPlaceholder = true;
            }
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
                if (m && m.map) hasTexture = true;
            }
        });
        return hasTexture || !hasAdventurerPlaceholder;
    }

    /**
     * 繪製高解析 512x512 日系動漫臉部 CanvasTexture（精準對準球面正前方 +Z，零接縫）
     */
    function getAnimeFaceTexture(THREE, isLanYan) {
        const key = isLanYan ? 'lanyan' : 'baiying';
        if (cachedFaceTextures[key]) return cachedFaceTextures[key];
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        // 柔和日系瓷白膚色底
        const skinGrad = ctx.createLinearGradient(0, 0, 0, 512);
        skinGrad.addColorStop(0, '#FDECE0');
        skinGrad.addColorStop(0.72, '#FBE2D3');
        skinGrad.addColorStop(1, '#F2CEBE');
        ctx.fillStyle = skinGrad;
        ctx.fillRect(0, 0, 512, 512);

        // 臉部中心位在 u=0.5 (x=256), v=0.45 (y=282，確保雙眼位在瀏海下方正中清晰可見)
        const cx = 256;
        const cy = 282;

        // 淡淡腮紅
        const drawBlush = (bx, by) => {
            const g = ctx.createRadialGradient(bx, by, 2, bx, by, 26);
            g.addColorStop(0, isLanYan ? 'rgba(244, 150, 150, 0.24)' : 'rgba(251, 130, 165, 0.38)');
            g.addColorStop(1, 'rgba(251, 146, 170, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(bx, by, 26, 12, 0, 0, Math.PI * 2);
            ctx.fill();
        };
        drawBlush(cx - 58, cy + 32);
        drawBlush(cx + 58, cy + 32);

        // 精緻日系動漫大眼眸（藍硯：銳利深藍電光瞳；白影：清冷冰藍星瞳）
        const drawEye = (ex, ey, dir) => {
            ctx.save();
            ctx.translate(ex, ey);
            const eyeW = isLanYan ? 31 : 33;
            const eyeH = isLanYan ? 23 : 29;

            // 眼白
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.ellipse(0, 2, eyeW, eyeH * 0.84, 0, 0, Math.PI * 2);
            ctx.fill();

            // 虹膜漸層
            const irisGrad = ctx.createLinearGradient(0, -eyeH * 0.72, 0, eyeH * 0.82);
            if (isLanYan) {
                irisGrad.addColorStop(0, '#0F1B3D');
                irisGrad.addColorStop(0.45, '#1D4ED8');
                irisGrad.addColorStop(0.85, '#38BDF8');
                irisGrad.addColorStop(1, '#BAE6FD');
            } else {
                irisGrad.addColorStop(0, '#163560');
                irisGrad.addColorStop(0.42, '#0EA5E9');
                irisGrad.addColorStop(0.82, '#7DD3FC');
                irisGrad.addColorStop(1, '#E0F2FE');
            }
            ctx.fillStyle = irisGrad;
            ctx.beginPath();
            ctx.ellipse(dir * -1.5, 2, eyeW * 0.65, eyeH * 0.76, 0, 0, Math.PI * 2);
            ctx.fill();

            // 瞳孔
            ctx.fillStyle = '#091124';
            ctx.beginPath();
            ctx.ellipse(dir * -1.5, 1, eyeW * 0.30, eyeH * 0.38, 0, 0, Math.PI * 2);
            ctx.fill();

            // 下半發光反光月牙
            ctx.strokeStyle = isLanYan ? 'rgba(186,230,253,0.92)' : 'rgba(224,242,254,0.98)';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(dir * -1.5, 5, eyeW * 0.38, 0.25 * Math.PI, 0.75 * Math.PI);
            ctx.stroke();

            // 雙高光點（動漫靈魂光點）
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(dir * -8, -7, 6.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(dir * 7, 8, 3.0, 0, Math.PI * 2);
            ctx.fill();

            // 上睫毛線
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = isLanYan ? 6.0 : 6.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-eyeW * 0.98, isLanYan ? -3 : -2);
            ctx.quadraticCurveTo(0, -eyeH * 1.15, eyeW * 1.02, isLanYan ? -5 : -3);
            ctx.stroke();

            // 雙眼皮細線
            ctx.strokeStyle = 'rgba(120, 72, 60, 0.55)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(-eyeW * 0.72, -eyeH * 1.08);
            ctx.quadraticCurveTo(0, -eyeH * 1.48, eyeW * 0.72, -eyeH * 1.08);
            ctx.stroke();

            // 下眼瞼細線
            ctx.strokeStyle = 'rgba(55, 65, 81, 0.5)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-eyeW * 0.58, eyeH * 0.76);
            ctx.quadraticCurveTo(0, eyeH * 0.94, eyeW * 0.58, eyeH * 0.76);
            ctx.stroke();

            ctx.restore();
        };

        drawEye(cx - 44, cy, -1);
        drawEye(cx + 44, cy, 1);

        // 眉毛
        ctx.strokeStyle = isLanYan ? '#172554' : '#4E98CA';
        ctx.lineWidth = isLanYan ? 4.8 : 3.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 72, cy - 34);
        ctx.quadraticCurveTo(cx - 44, cy - (isLanYan ? 42 : 44), cx - 16, cy - (isLanYan ? 34 : 38));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + 72, cy - 34);
        ctx.quadraticCurveTo(cx + 44, cy - (isLanYan ? 42 : 44), cx + 16, cy - (isLanYan ? 34 : 38));
        ctx.stroke();

        // 精緻小鼻影
        ctx.fillStyle = 'rgba(175, 115, 100, 0.62)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 24, 2.8, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();

        // 嘴型（藍硯冷峻微揚、白影平靜優雅）
        ctx.strokeStyle = '#9D5B56';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (isLanYan) {
            ctx.moveTo(cx - 15, cy + 46);
            ctx.quadraticCurveTo(cx + 2, cy + 50, cx + 16, cy + 44);
        } else {
            ctx.moveTo(cx - 13, cy + 46);
            ctx.quadraticCurveTo(cx, cy + 51, cx + 13, cy + 46);
        }
        ctx.stroke();

        const tex = new THREE.CanvasTexture(canvas);
        if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        cachedFaceTextures[key] = tex;
        return tex;
    }

    /**
     * 打造日系動漫比例、完整關節綁骨的藍硯（男主角）與白影（女主角）實機 3D 角色模型
     * 嚴格對應已確認的三視圖設計圖，並輸出與 GLB 完全一致的 bones 字典供動畫與武器系統共用！
     */
    function buildAnimeSiblingRig(THREE, ch) {
        const isLanYan = ch.id === 'traveler_male';
        const root = new THREE.Group();
        root.name = isLanYan ? 'AnimeLanYanRig' : 'AnimeBaiYingRig';

        // 材質組（柔光賽璐璐質感，避免黑面與硬塑膠反光）
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xFCE5D6, roughness: 0.78, metalness: 0.02 });
        const faceTex = getAnimeFaceTexture(THREE, isLanYan);
        const faceMat = new THREE.MeshStandardMaterial({
            map: faceTex,
            roughness: 0.82,
            metalness: 0.0,
            emissive: new THREE.Color(0xFFFFFF),
            emissiveMap: faceTex,
            emissiveIntensity: 0.16
        });
        const hairMainMat = new THREE.MeshStandardMaterial({
            color: isLanYan ? 0x1A2952 : 0xB8E2FC,
            roughness: 0.56,
            metalness: 0.08,
            emissive: isLanYan ? 0x0B1530 : 0x4C88B8,
            emissiveIntensity: isLanYan ? 0.16 : 0.18
        });
        const hairAccentMat = new THREE.MeshStandardMaterial({
            color: isLanYan ? 0x283E7A : 0xD8F1FF,
            roughness: 0.5,
            metalness: 0.08
        });
        // 建立高解析度動漫服飾紋理（精細縫線、科技發光紋路、光影漸層，徹底告別單色幾何塊）
        const buildOutfitTexture = (mode) => {
            const c = document.createElement('canvas');
            c.width = 512;
            c.height = 512;
            const g = c.getContext('2d');
            if (mode === 'lanyan_coat') {
                const bg = g.createLinearGradient(0, 0, 0, 512);
                bg.addColorStop(0, '#2B4068');
                bg.addColorStop(0.55, '#1D2D4E');
                bg.addColorStop(1, '#111B33');
                g.fillStyle = bg;
                g.fillRect(0, 0, 512, 512);
                // 夾克縫線與雙襟銀灰拉鍊
                g.strokeStyle = 'rgba(148,163,184,0.35)';
                g.lineWidth = 4;
                for (let x = 64; x < 512; x += 128) {
                    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke();
                }
                // 外星科技發光青色導能線
                g.strokeStyle = '#38BDF8';
                g.lineWidth = 6;
                g.beginPath(); g.moveTo(0, 448); g.lineTo(512, 448); g.stroke();
                g.strokeStyle = 'rgba(125,211,252,0.75)';
                g.lineWidth = 3;
                g.beginPath(); g.moveTo(0, 88); g.lineTo(512, 88); g.stroke();
                g.fillStyle = '#0F172A';
                g.fillRect(0, 466, 512, 46);
            } else {
                const bg = g.createLinearGradient(0, 0, 0, 512);
                bg.addColorStop(0, '#FFFFFF');
                bg.addColorStop(0.65, '#EBF5FF');
                bg.addColorStop(1, '#CFE5FA');
                g.fillStyle = bg;
                g.fillRect(0, 0, 512, 512);
                // 細緻百褶裙陰影與科技青線飾邊
                for (let i = 0; i < 16; i++) {
                    g.fillStyle = i % 2 === 0 ? 'rgba(30,58,138,0.06)' : 'rgba(255,255,255,0.22)';
                    g.fillRect(i * 32, 0, 16, 512);
                }
                g.fillStyle = '#1E3A8A';
                g.fillRect(0, 456, 512, 34);
                g.fillStyle = '#38BDF8';
                g.fillRect(0, 444, 512, 10);
                g.fillStyle = 'rgba(56,189,248,0.45)';
                g.fillRect(0, 58, 512, 6);
            }
            const tex = new THREE.CanvasTexture(c);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            return tex;
        };

        const outfitTex = buildOutfitTexture(isLanYan ? 'lanyan_coat' : 'baiying_dress');
        const outfitMainMat = new THREE.MeshStandardMaterial({
            map: outfitTex,
            color: 0xFFFFFF,
            roughness: 0.62,
            metalness: 0.08,
            emissive: new THREE.Color(0xFFFFFF),
            emissiveMap: outfitTex,
            emissiveIntensity: 0.14
        });
        const outfitSubMat = new THREE.MeshStandardMaterial({
            color: isLanYan ? 0x0F172A : 0x1E293B,
            roughness: 0.56,
            metalness: 0.16
        });
        const innerShirtMat = new THREE.MeshStandardMaterial({
            color: isLanYan ? 0xF1F5F9 : 0xE0F2FE,
            roughness: 0.65
        });
        const metalMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.24, metalness: 0.80 });
        const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8 });
        const cyanSoftMat = new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.84, side: THREE.DoubleSide });

        // 輔助函式：建立有機圓滑的彎曲動漫髮絲束（徹底取代生硬圓錐）
        const makeCurvedHairStrand = (pts, baseR, tipR, mat) => {
            const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
            const segs = 12;
            const radial = 8;
            const geo = new THREE.TubeGeometry(curve, segs, baseR, radial, false);
            const pos = geo.attributes.position;
            const ringLen = radial + 1;
            for (let i = 0; i <= segs; i++) {
                const t = i / segs;
                const center = curve.getPoint(t);
                const radScale = (1 - t) * 1.0 + t * (tipR / Math.max(0.001, baseR));
                const flatZ = 0.62;
                for (let j = 0; j < ringLen; j++) {
                    const vi = i * ringLen + j;
                    if (vi >= pos.count) continue;
                    const dx = (pos.getX(vi) - center.x) * radScale;
                    const dy = (pos.getY(vi) - center.y) * radScale;
                    const dz = (pos.getZ(vi) - center.z) * radScale * flatZ;
                    pos.setXYZ(vi, center.x + dx, center.y + dy, center.z + dz);
                }
            }
            geo.computeVertexNormals();
            return new THREE.Mesh(geo, mat);
        };

        // ===== 層級化關節骨架（clean local axes: +X 左肩方向 / +Y 上 / +Z 前方） =====
        const hips = new THREE.Group();
        hips.name = 'Hips';
        hips.position.set(0, isLanYan ? 0.90 : 0.86, 0);
        root.add(hips);

        // 有機 LatheGeometry 曲線骨盆與百褶裙／流線長擺外套
        if (isLanYan) {
            const pelvisPts = [
                new THREE.Vector2(0.118, -0.09),
                new THREE.Vector2(0.146, -0.02),
                new THREE.Vector2(0.142, 0.07)
            ];
            const pelvis = new THREE.Mesh(new THREE.LatheGeometry(pelvisPts, 24), outfitSubMat);
            hips.add(pelvis);
            // 流線長外套分片下擺（左右與後方弧形開衩）
            const tailPts = [
                new THREE.Vector2(0.142, 0.04),
                new THREE.Vector2(0.165, -0.08),
                new THREE.Vector2(0.195, -0.25)
            ];
            const coatTail = new THREE.Mesh(new THREE.LatheGeometry(tailPts, 24, Math.PI * 0.28, Math.PI * 1.44), outfitMainMat);
            coatTail.rotation.y = Math.PI;
            coatTail.material = outfitMainMat.clone();
            coatTail.material.side = THREE.DoubleSide;
            hips.add(coatTail);
        } else {
            // 白影：優雅弧線高腰傘狀連體裙（LatheGeometry 雙層自然褶裙）
            const skirtPts = [
                new THREE.Vector2(0.112, 0.08),
                new THREE.Vector2(0.148, 0.00),
                new THREE.Vector2(0.205, -0.10),
                new THREE.Vector2(0.252, -0.23)
            ];
            const skirtMat = outfitMainMat.clone();
            skirtMat.side = THREE.DoubleSide;
            const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 32), skirtMat);
            hips.add(skirt);
            const skirtUnder = new THREE.Mesh(new THREE.LatheGeometry([
                new THREE.Vector2(0.105, 0.06),
                new THREE.Vector2(0.175, -0.10),
                new THREE.Vector2(0.222, -0.21)
            ], 24), outfitSubMat);
            hips.add(skirtUnder);
            const skirtGlow = new THREE.Mesh(new THREE.TorusGeometry(0.246, 0.007, 8, 32), cyanGlowMat);
            skirtGlow.rotation.x = Math.PI / 2;
            skirtGlow.position.set(0, -0.222, 0);
            hips.add(skirtGlow);
            // 精緻斜掛機能腰包
            const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.102, 0.052), outfitSubMat);
            pouch.position.set(0.175, -0.055, 0.042);
            pouch.rotation.z = -0.18;
            const pouchGlow = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.013, 0.056), cyanGlowMat);
            pouchGlow.position.set(0.175, -0.03, 0.042);
            pouchGlow.rotation.z = -0.18;
            hips.add(pouch, pouchGlow);
        }

        // 高科技腰帶與發光扣環
        const belt = new THREE.Mesh(new THREE.TorusGeometry(isLanYan ? 0.146 : 0.122, 0.016, 10, 28), outfitSubMat);
        belt.rotation.x = Math.PI / 2;
        belt.position.y = 0.06;
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.028, 0.026), metalMat);
        buckle.position.set(0, 0.06, isLanYan ? 0.15 : 0.128);
        const buckleGlow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.030), cyanGlowMat);
        buckleGlow.position.set(0, 0.06, isLanYan ? 0.151 : 0.129);
        hips.add(belt, buckle, buckleGlow);

        // 軀幹與胸腔（有機沙漏曲線 LatheGeometry）
        const torso = new THREE.Group();
        torso.name = 'Torso';
        torso.position.set(0, 0.08, 0);
        hips.add(torso);

        const waistPts = isLanYan
            ? [new THREE.Vector2(0.132, 0.0), new THREE.Vector2(0.126, 0.10), new THREE.Vector2(0.146, 0.22)]
            : [new THREE.Vector2(0.114, 0.0), new THREE.Vector2(0.098, 0.10), new THREE.Vector2(0.126, 0.22)];
        const waistMesh = new THREE.Mesh(new THREE.LatheGeometry(waistPts, 24), outfitMainMat);
        waistMesh.scale.set(1.04, 1, 0.80);
        torso.add(waistMesh);

        const chest = new THREE.Group();
        chest.name = 'Chest';
        chest.position.set(0, 0.22, 0);
        torso.add(chest);

        const chestPts = isLanYan
            ? [new THREE.Vector2(0.146, 0.0), new THREE.Vector2(0.172, 0.14), new THREE.Vector2(0.162, 0.23), new THREE.Vector2(0.072, 0.265)]
            : [new THREE.Vector2(0.124, 0.0), new THREE.Vector2(0.142, 0.13), new THREE.Vector2(0.132, 0.215), new THREE.Vector2(0.062, 0.252)];
        const chestMesh = new THREE.Mesh(new THREE.LatheGeometry(chestPts, 26), outfitMainMat);
        chestMesh.scale.set(1.06, 1, 0.78);
        chest.add(chestMesh);

        if (isLanYan) {
            // 藍硯：白色 V 領內搭＋立領皮外套＋雙肩青色科技光線
            const vShirt = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.20, 4), innerShirtMat);
            vShirt.rotation.x = Math.PI;
            vShirt.position.set(0, 0.14, 0.095);
            chest.add(vShirt);

            const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 0.095, 16, 1, true, -Math.PI * 0.75, Math.PI * 1.5), outfitMainMat);
            collar.position.set(0, 0.255, -0.008);
            chest.add(collar);

            const collarGlow = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.008, 8, 22, Math.PI * 1.4), cyanGlowMat);
            collarGlow.rotation.x = Math.PI / 2;
            collarGlow.rotation.z = Math.PI * 0.8;
            collarGlow.position.set(0, 0.295, -0.005);
            chest.add(collarGlow);

            // 左右前襟發光青線
            for (const s of [-1, 1]) {
                const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.24, 0.02), cyanGlowMat);
                lapel.position.set(s * 0.068, 0.11, 0.118);
                lapel.rotation.z = s * -0.14;
                chest.add(lapel);
                const shPad = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.028, 0.095), outfitSubMat);
                shPad.position.set(s * 0.165, 0.22, 0);
                shPad.rotation.z = s * -0.18;
                chest.add(shPad);
            }
        } else {
            // 白影：優雅柔和胸線＋深藍繞頸衣領＋胸前青色菱形光核
            const bust = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), outfitMainMat);
            bust.scale.set(1.18, 0.82, 0.86);
            bust.position.set(0, 0.11, 0.055);
            chest.add(bust);

            const halter = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 8, 20), outfitSubMat);
            halter.rotation.x = Math.PI / 2;
            halter.position.set(0, 0.235, 0.006);
            chest.add(halter);

            const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), cyanGlowMat);
            coreGem.position.set(0, 0.165, 0.135);
            chest.add(coreGem);

            const chestArc = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.007, 8, 24, Math.PI), cyanGlowMat);
            chestArc.rotation.x = Math.PI / 2;
            chestArc.position.set(0, 0.02, 0.02);
            chest.add(chestArc);
        }

        // 頸部與精緻動漫頭部
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.09, 12), skinMat);
        neck.position.set(0, 0.26, 0);
        chest.add(neck);

        const head = new THREE.Group();
        head.name = 'Head';
        head.position.set(0, 0.30, 0);
        chest.add(head);

        // 臉部球體（旋轉 -PI/2 使 u=0.5 臉孔精準面向 +Z 前方！）
        const headR = isLanYan ? 0.138 : 0.135;
        const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headR, 28, 24), faceMat);
        headMesh.scale.set(0.96, 1.03, 0.94);
        headMesh.rotation.y = -Math.PI / 2;
        headMesh.position.set(0, headR * 0.95, 0.004);
        head.add(headMesh);

        // 柔和小耳（左右）
        for (const s of [-1, 1]) {
            const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinMat);
            ear.scale.set(0.55, 1.05, 0.72);
            ear.position.set(s * (headR * 0.92), headR * 0.88, -0.01);
            head.add(ear);
        }

        // 動漫層次頭髮（頭冠向後微傾，讓正臉額頭與大眼眸 100% 清晰露出不被遮蓋！）
        const hairCap = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.07, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMainMat);
        hairCap.position.set(0, headR * 1.05, -0.018);
        hairCap.rotation.x = 0.36;
        head.add(hairCap);

        // 後腦飽滿髮量罩
        const backSkullHair = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.08, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.68), hairMainMat);
        backSkullHair.position.set(0, headR * 0.96, -0.038);
        backSkullHair.rotation.x = 1.25;
        head.add(backSkullHair);

        // 前額柔順曲線動漫瀏海（CatmullRomCurve3 有機弧線髮片，絕非尖銳角錐！）
        const bangCurves = isLanYan
            ? [
                [[-0.02, 0.265, 0.055], [-0.075, 0.235, 0.118], [-0.105, 0.172, 0.112]],
                [[0.0, 0.272, 0.062], [-0.038, 0.238, 0.132], [-0.052, 0.184, 0.126]],
                [[0.01, 0.274, 0.065], [0.008, 0.242, 0.136], [0.002, 0.192, 0.132]],
                [[0.02, 0.272, 0.062], [0.048, 0.238, 0.130], [0.062, 0.184, 0.124]],
                [[0.03, 0.265, 0.055], [0.082, 0.232, 0.116], [0.108, 0.170, 0.110]]
            ]
            : [
                [[-0.015, 0.265, 0.055], [-0.072, 0.232, 0.118], [-0.098, 0.168, 0.112]],
                [[0.0, 0.270, 0.062], [-0.035, 0.236, 0.130], [-0.045, 0.185, 0.126]],
                [[0.006, 0.272, 0.064], [0.004, 0.240, 0.134], [0.000, 0.192, 0.130]],
                [[0.015, 0.270, 0.062], [0.042, 0.236, 0.130], [0.052, 0.184, 0.125]],
                [[0.025, 0.265, 0.055], [0.078, 0.230, 0.116], [0.102, 0.166, 0.110]]
            ];
        bangCurves.forEach((pts, idx) => {
            head.add(makeCurvedHairStrand(pts, 0.024, 0.004, idx % 2 === 0 ? hairMainMat : hairAccentMat));
        });

        // 兩側自然貼面弧形修容鬢髮
        for (const s of [-1, 1]) {
            head.add(makeCurvedHairStrand([
                [s * 0.092, 0.228, 0.055],
                [s * 0.134, 0.145, 0.078],
                [s * 0.122, isLanYan ? 0.045 : -0.055, 0.065],
                [s * 0.105, isLanYan ? 0.005 : -0.145, 0.048]
            ], 0.028, 0.005, hairMainMat));
        }

        if (isLanYan) {
            // 藍硯：層次飄逸深藍後短髮＋帥氣頂部翹髮
            for (let i = -3; i <= 3; i++) {
                const x = i * 0.036;
                head.add(makeCurvedHairStrand([
                    [x * 0.7, 0.245, -0.055],
                    [x * 1.05, 0.135, -0.142],
                    [x * 1.15, 0.015, -0.132 - Math.abs(i) * 0.006]
                ], 0.034, 0.006, i % 2 === 0 ? hairMainMat : hairAccentMat));
            }
            head.add(makeCurvedHairStrand([
                [-0.01, 0.262, 0.01], [-0.035, 0.305, -0.005], [-0.065, 0.292, -0.02]
            ], 0.016, 0.003, hairAccentMat));
        } else {
            // 白影：絲滑飄逸冰藍及腰長髮＋深藍蝴蝶結半束髮帶
            const ribbonBand = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 16), outfitSubMat);
            ribbonBand.position.set(0, 0.175, -0.135);
            ribbonBand.rotation.x = Math.PI / 3;
            head.add(ribbonBand);

            for (const s of [-1, 1]) {
                const bow = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 10), outfitSubMat);
                bow.scale.set(1.35, 0.72, 0.55);
                bow.position.set(s * 0.042, 0.175, -0.145);
                bow.rotation.z = s * 0.35;
                head.add(bow);
            }

            const backHairGroup = new THREE.Group();
            backHairGroup.name = 'BaiYingBackHair';
            backHairGroup.position.set(0, 0.14, -0.105);
            for (let i = -3; i <= 3; i++) {
                const x = i * 0.038;
                const drop = 0.50 - Math.abs(i) * 0.032;
                backHairGroup.add(makeCurvedHairStrand([
                    [x * 0.72, 0.06, -0.01],
                    [x * 1.04, -drop * 0.35, -0.055],
                    [x * 1.12, -drop * 0.72, -0.048],
                    [x * 1.05, -drop, -0.075]
                ], 0.038, 0.008, Math.abs(i) % 2 === 1 ? hairAccentMat : hairMainMat));
            }
            head.add(backHairGroup);
            root.userData.hairSwayNode = backHairGroup;
        }

        // ===== 雙臂（無縫肩肘球體過渡＋自然垂直向下建構，零縫隙！） =====
        const buildArm = (isLeft) => {
            const s = isLeft ? 1 : -1;
            const upperArm = new THREE.Group();
            upperArm.name = isLeft ? 'UpperArm.L' : 'UpperArm.R';
            upperArm.position.set(s * (isLanYan ? 0.188 : 0.154), 0.195, 0);
            chest.add(upperArm);

            const upperLen = isLanYan ? 0.26 : 0.24;
            const uRadius = isLanYan ? 0.048 : 0.036;
            const shoulderCap = new THREE.Mesh(
                new THREE.SphereGeometry(uRadius * 1.06, 12, 10),
                isLanYan ? outfitMainMat : skinMat
            );
            upperArm.add(shoulderCap);

            const upperMesh = new THREE.Mesh(
                new THREE.CapsuleGeometry(uRadius, upperLen - uRadius * 1.4, 8, 14),
                isLanYan ? outfitMainMat : skinMat
            );
            upperMesh.position.y = -upperLen * 0.5;
            upperArm.add(upperMesh);

            const lowerArm = new THREE.Group();
            lowerArm.name = isLeft ? 'LowerArm.L' : 'LowerArm.R';
            lowerArm.position.set(0, -upperLen, 0);
            upperArm.add(lowerArm);

            const lowerLen = isLanYan ? 0.25 : 0.23;
            const lRadius = isLanYan ? 0.040 : 0.032;
            const elbowCap = new THREE.Mesh(
                new THREE.SphereGeometry(lRadius * 1.02, 10, 10),
                isLanYan ? outfitMainMat : outfitMainMat
            );
            lowerArm.add(elbowCap);

            const lowerMesh = new THREE.Mesh(
                new THREE.CapsuleGeometry(lRadius, lowerLen - lRadius * 1.4, 8, 14),
                outfitMainMat
            );
            lowerMesh.position.y = -lowerLen * 0.5;
            lowerArm.add(lowerMesh);

            // 發光青色袖口導能環
            const cuffRing = new THREE.Mesh(new THREE.TorusGeometry(lRadius * 1.12, 0.007, 8, 18), cyanGlowMat);
            cuffRing.rotation.x = Math.PI / 2;
            cuffRing.position.y = -lowerLen * 0.86;
            lowerArm.add(cuffRing);

            const hand = new THREE.Group();
            hand.name = isLeft ? 'Hand.L' : 'Hand.R';
            hand.position.set(0, -lowerLen, 0);
            lowerArm.add(hand);

            const handMesh = new THREE.Mesh(
                new THREE.SphereGeometry(isLanYan ? 0.036 : 0.030, 10, 8),
                isLanYan ? outfitSubMat : skinMat
            );
            handMesh.scale.set(0.85, 1.15, 0.72);
            handMesh.position.y = -0.022;
            hand.add(handMesh);

            return { upperArm, lowerArm, hand };
        };

        const armL = buildArm(true);
        const armR = buildArm(false);

        // ===== 專屬待機特效掛點（藍硯：左手全息腕儀；白影：右手星光棱鏡） =====
        const idleFxNode = new THREE.Group();
        idleFxNode.visible = false;
        if (isLanYan) {
            const holoRing = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.075, 24), cyanSoftMat);
            holoRing.rotation.x = Math.PI / 2;
            const holoPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.09), cyanSoftMat);
            holoPanel.position.set(0, 0.07, 0.03);
            idleFxNode.add(holoRing, holoPanel);
            idleFxNode.position.set(0, -0.15, 0.05);
            armL.lowerArm.add(idleFxNode);
        } else {
            const prism = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.055, 0),
                new THREE.MeshBasicMaterial({ color: 0xBAE6FD, transparent: true, opacity: 0.92 })
            );
            const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.006, 8, 24), cyanGlowMat);
            orbit.rotation.x = Math.PI / 3;
            idleFxNode.add(prism, orbit);
            idleFxNode.position.set(0, -0.06, 0.11);
            armR.hand.add(idleFxNode);
        }
        root.userData.idleFxNode = idleFxNode;

        // ===== 雙腿與高筒靴 =====
        const buildLeg = (isLeft) => {
            const s = isLeft ? 1 : -1;
            const upperLeg = new THREE.Group();
            upperLeg.name = isLeft ? 'UpperLeg.L' : 'UpperLeg.R';
            upperLeg.position.set(s * (isLanYan ? 0.092 : 0.082), -0.04, 0);
            hips.add(upperLeg);

            const thighLen = isLanYan ? 0.42 : 0.40;
            const thighMesh = new THREE.Mesh(
                new THREE.CapsuleGeometry(isLanYan ? 0.064 : 0.054, thighLen - 0.12, 6, 12),
                isLanYan ? outfitSubMat : skinMat
            );
            thighMesh.position.y = -thighLen * 0.5;
            upperLeg.add(thighMesh);

            if (!isLanYan) {
                // 白影：深藍高筒靴襪口＋銀環
                const bootTop = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.052, 0.12, 14), outfitSubMat);
                bootTop.position.y = -thighLen + 0.055;
                const bootBand = new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.006, 8, 18), metalMat);
                bootBand.rotation.x = Math.PI / 2;
                bootBand.position.y = -thighLen + 0.112;
                upperLeg.add(bootTop, bootBand);
            } else {
                const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.04), outfitMainMat);
                kneePad.position.set(0, -thighLen + 0.02, 0.052);
                upperLeg.add(kneePad);
            }

            const lowerLeg = new THREE.Group();
            lowerLeg.name = isLeft ? 'LowerLeg.L' : 'LowerLeg.R';
            lowerLeg.position.set(0, -thighLen, 0);
            upperLeg.add(lowerLeg);

            const shinLen = isLanYan ? 0.40 : 0.38;
            const shinMesh = new THREE.Mesh(
                new THREE.CapsuleGeometry(isLanYan ? 0.050 : 0.042, shinLen - 0.10, 6, 12),
                outfitSubMat
            );
            shinMesh.position.y = -shinLen * 0.5;
            lowerLeg.add(shinMesh);

            // 戰術短靴／長靴足部與青色鞋底邊線
            const foot = new THREE.Mesh(new THREE.BoxGeometry(isLanYan ? 0.095 : 0.082, 0.068, 0.175), outfitSubMat);
            foot.position.set(0, -shinLen - 0.01, 0.038);
            const sole = new THREE.Mesh(new THREE.BoxGeometry(isLanYan ? 0.098 : 0.084, 0.014, 0.18), cyanGlowMat);
            sole.position.set(0, -shinLen - 0.042, 0.038);
            lowerLeg.add(foot, sole);

            return { upperLeg, lowerLeg };
        };

        buildLeg(true);
        buildLeg(false);

        root.traverse((o) => {
            if (o.isMesh) {
                o.castShadow = true;
                o.receiveShadow = true;
            }
        });

        // 精準校正貼地高度與目標身高
        root.updateMatrixWorld(true);
        const { box: b0, size: sz0 } = computeSafeBox3(THREE, root);
        const sc = (ch.targetHeight || 1.68) / Math.max(0.001, sz0.y);
        root.scale.multiplyScalar(sc);
        root.updateMatrixWorld(true);
        const { box: b1 } = computeSafeBox3(THREE, root);
        root.position.y = -b1.min.y;
        root.userData.isAnimeProceduralRig = true;
        return root;
    }

    /**
     * 調整角色材質，防止硬塑膠反光與背光面發黑，呈現日系清爽通透感
     */
    function applyAnimeMaterialPolish(THREE, rootObj, isKika) {
        rootObj.traverse((node) => {
            if (!node.isMesh) return;
            // 若為舊版低模 Quaternius 冒險者，隱藏多餘的登山背包
            if (String(node.name || '').toLowerCase().includes('backpack')) {
                node.visible = false;
                return;
            }
            node.castShadow = true;
            node.receiveShadow = true;
            if (node.isSkinnedMesh) {
                node.frustumCulled = false;
            }
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (const m of mats) {
                if (!m) continue;
                if (m.roughness !== undefined) m.roughness = Math.max(isKika ? 0.78 : 0.68, m.roughness);
                if (m.metalness !== undefined) m.metalness = Math.min(isKika ? 0.04 : 0.14, m.metalness);
                if ('envMapIntensity' in m) m.envMapIntensity = isKika ? 0.45 : 0.62;
                if (m.map && 'emissive' in m) {
                    m.emissive = new THREE.Color(0xFFFFFF);
                    m.emissiveMap = m.map;
                    m.emissiveIntensity = isKika ? 0.24 : 0.14;
                }
                m.needsUpdate = true;
            }
        });
    }

    function collectBoneMap(rootObj) {
        const bones = {};
        const norm = (s) => String(s || '').replace(/[._\-\s]/g, '').toLowerCase();
        const pick = (patterns) => {
            const normPats = patterns.map(norm);
            let fallbackFound = null;
            let exactBoneFound = null;
            rootObj.traverse((o) => {
                if (exactBoneFound || !o.name) return;
                const n = norm(o.name);
                for (const p of normPats) {
                    if (n === p || n.endsWith(p)) {
                        if (o.isBone) {
                            exactBoneFound = o;
                            break;
                        } else if (!fallbackFound) {
                            fallbackFound = o;
                        }
                    }
                }
            });
            return exactBoneFound || fallbackFound;
        };

        const def = {
            hips: ['Hips', 'Root'],
            spine: ['Spine'],
            torso: ['Torso', 'Abdomen', 'Spine'],
            chest: ['Chest'],
            head: ['Head'],
            upperArmL: ['UpperArm.L'],
            lowerArmL: ['LowerArm.L'],
            handL: ['Hand.L', 'Palm.L'],
            upperArmR: ['UpperArm.R'],
            lowerArmR: ['LowerArm.R'],
            handR: ['Hand.R', 'Palm.R'],
            upperLegL: ['UpperLeg.L', 'Thigh.L'],
            lowerLegL: ['LowerLeg.L'],
            upperLegR: ['UpperLeg.R', 'Thigh.R'],
            lowerLegR: ['LowerLeg.R'],
            tailBase: ['TailBase'],
            tailTip: ['TailTip']
        };
        for (const [k, pats] of Object.entries(def)) {
            const b = pick(pats);
            if (b) {
                b.userData.restQ = b.quaternion.clone();
                b.userData.restPosY = b.position.y;
                bones[k] = b;
            }
        }
        return bones;
    }

    /**
     * 統一骨骼相對旋轉助手（支援任何骨骼基準四元數）
     */
    function applyBoneOffset(THREE, bone, rx, ry, rz, tmpEuler, tmpQuat) {
        if (!bone || !bone.userData.restQ) return;
        tmpEuler.set(rx, ry, rz, 'XYZ');
        tmpQuat.setFromEuler(tmpEuler);
        bone.quaternion.copy(bone.userData.restQ).multiply(tmpQuat);
    }

    /**
     * 紅蓮 悸火專屬浮游法器（烈炎五芒星法輪，於角色展示台、隊伍配置與大世界均常駐優雅浮游於右掌側！）
     */
    function attachKikaIdleHanabiFx(THREE, modelRoot) {
        const cat = buildCrimsonCatalystMesh(THREE, 0xFF6A2B);
        cat.scale.setScalar(0.50);
        cat.position.set(-0.44, 1.04, 0.24);
        modelRoot.add(cat);
        modelRoot.userData.catalystOrb = cat;
        modelRoot.userData.idleFxNode = null;
    }

    /**
     * 全角色專屬流暢待機動作引擎（徹底消除 T-Pose／大袖張開，並內建每 ~6.5 秒專屬待機動作演出！）
     * 同時驅動：大世界站立待機、角色詳情 3D 展示台、序章結尾展示。
     */
    function applyCharacterIdlePose(THREE, bones, modelRoot, tSec, charId, tmpEuler, tmpQuat) {
        if (!bones) return;
        const isKika = charId === 'kohaku_hanabi';
        const isLanYan = charId === 'traveler_male';
        const isBaiYing = charId === 'traveler_female';
        const isProcedural = Boolean(modelRoot && modelRoot.userData && modelRoot.userData.isAnimeProceduralRig);

        const br = Math.sin(tSec * 2.05);
        const sway = Math.sin(tSec * 1.05);
        const look = Math.sin(tSec * 0.68);

        // 週期性專屬待機演出（每 6.8 秒觸發一段持續 2.6 秒的流暢平滑動作，鐘形緩入緩出）
        const cycle = tSec % 6.8;
        let emote = 0;
        if (cycle > 3.6 && cycle < 6.2) {
            const u = (cycle - 3.6) / 2.6;
            emote = Math.sin(u * Math.PI);
            emote = emote * emote * (3 - 2 * emote); // smoothstep peak
        }

        const fxNode = modelRoot && modelRoot.userData ? modelRoot.userData.idleFxNode : null;
        if (fxNode) {
            fxNode.visible = emote > 0.08;
            if (fxNode.visible) {
                const sc = 0.25 + emote * 0.85;
                fxNode.scale.setScalar(sc);
                fxNode.rotation.y = tSec * 2.4;
                fxNode.rotation.z = Math.sin(tSec * 3.0) * 0.3;
            }
        }

        // 白影飄逸長髮微風輕擺
        const hairNode = modelRoot && modelRoot.userData ? modelRoot.userData.hairSwayNode : null;
        if (hairNode) {
            hairNode.rotation.x = 0.04 + Math.sin(tSec * 1.8) * 0.045;
            hairNode.rotation.z = Math.sin(tSec * 1.15) * 0.04;
        }

        if (isKika) {
            // 紅蓮 悸火（烈炎法師・法器）：雙手自然靈動微抬引導浮游法器，絕不貼死在身體兩側！
            applyBoneOffset(THREE, bones.spine, br * 0.024, sway * 0.04, sway * 0.022, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.chest, br * 0.026, -0.05 + sway * 0.03 - emote * 0.10, 0, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.head, -0.02 + br * 0.018 + emote * 0.05, look * 0.12 - emote * 0.18, sway * 0.035 + emote * 0.08, tmpEuler, tmpQuat);

            // 左手優雅微彎離身托焰，右手自然前舉引導浮游烈炎法輪
            applyBoneOffset(THREE, bones.upperArmL, -0.22 + br * 0.03 - emote * 0.18, 0.14, -0.24 - br * 0.02, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmL, -0.46 - br * 0.03 - emote * 0.22, 0.12, -0.14, tmpEuler, tmpQuat);

            applyBoneOffset(THREE, bones.upperArmR, -0.36 - emote * 0.28 + br * 0.025, -0.16 - emote * 0.12, 0.28 + emote * 0.06, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmR, -0.62 - emote * 0.30, -0.14, 0.12, tmpEuler, tmpQuat);

            applyBoneOffset(THREE, bones.upperLegL, 0.03, 0.05, 0.02, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerLegL, -0.02, 0, 0, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.upperLegR, -0.03, -0.05, -0.02, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerLegR, 0.03, 0, 0, tmpEuler, tmpQuat);

            // 驅動浮游烈炎法器旋轉與星火呼吸
            const cat = modelRoot && modelRoot.userData ? modelRoot.userData.catalystOrb : null;
            if (cat) {
                cat.visible = true;
                cat.position.set(-0.46 - emote * 0.05, 1.14 + Math.sin(tSec * 2.6) * 0.055 + emote * 0.08, 0.34 + emote * 0.08);
                if (cat.userData?.outerRing) cat.userData.outerRing.rotation.z = tSec * (1.2 + emote * 2.5);
                if (cat.userData?.innerRing) {
                    cat.userData.innerRing.rotation.x = tSec * 1.6;
                    cat.userData.innerRing.rotation.y = tSec * 1.1;
                }
                if (cat.userData?.petals) cat.userData.petals.rotation.z = -tSec * (1.8 + emote * 3.0);
                const cSc = 0.86 + emote * 0.18 + Math.sin(tSec * 4) * 0.03;
                cat.scale.setScalar(cSc);
            }

            if (bones.tailBase) {
                const tf = 2.3 + emote * 1.5;
                const ta = 0.15 + emote * 0.12;
                const tw = Math.sin(tSec * tf) * ta;
                applyBoneOffset(THREE, bones.tailBase, 0.05 + Math.cos(tSec * tf * 0.5) * 0.05, tw, tw * 0.35, tmpEuler, tmpQuat);
                if (bones.tailTip) {
                    applyBoneOffset(THREE, bones.tailTip, Math.sin(tSec * tf - 0.8) * 0.1, tw * 1.2, tw * 0.25, tmpEuler, tmpQuat);
                }
            }
            return;
        }

        if (isProcedural && (isLanYan || isBaiYing)) {
            if (isLanYan) {
                // 藍硯：沉穩冷峻英姿站立＋定期抬左臂檢視青色全息腕儀
                applyBoneOffset(THREE, bones.torso, br * 0.02, -0.08 + sway * 0.03 + emote * 0.12, sway * 0.018, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.chest, br * 0.022, 0.04 - emote * 0.06, 0, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.head, 0.02 + emote * 0.16, look * 0.11 + emote * 0.24, -0.02 + emote * 0.05, tmpEuler, tmpQuat);

                // 左臂：平時自然微垂，演出時曲肘抬起檢視全息投影
                applyBoneOffset(THREE, bones.upperArmL, 0.06 - emote * 0.72, 0.08 + emote * 0.36, 0.11 - emote * 0.10, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerArmL, -0.18 - emote * 0.92, emote * 0.25, 0, tmpEuler, tmpQuat);
                // 右臂：自然微彎叉於身側
                applyBoneOffset(THREE, bones.upperArmR, 0.08 + br * 0.02, -0.08, -0.13 - emote * 0.08, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerArmR, -0.22 - emote * 0.18, 0, 0.06, tmpEuler, tmpQuat);

                // 英雄微開步重心站姿
                applyBoneOffset(THREE, bones.upperLegL, -0.04, 0.08, 0.06, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerLegL, 0.05, 0, 0, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.upperLegR, 0.05, -0.08, -0.05, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerLegR, 0.03, 0, 0, tmpEuler, tmpQuat);
            } else {
                // 白影：冷靜幹練優雅站姿＋定期輕抬右手召喚旋轉青色星光棱鏡
                applyBoneOffset(THREE, bones.torso, br * 0.02, 0.06 + sway * 0.03 - emote * 0.10, sway * 0.02, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.chest, br * 0.024, -0.03 + emote * 0.06, 0, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.head, -0.02 + emote * 0.08, look * 0.12 - emote * 0.18, sway * 0.025 - emote * 0.07, tmpEuler, tmpQuat);

                // 左臂優雅微收
                applyBoneOffset(THREE, bones.upperArmL, 0.05 + br * 0.02, 0.06, 0.10 + br * 0.015, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerArmL, -0.16, 0, -0.04, tmpEuler, tmpQuat);
                // 右臂平時自然垂放，演出時優雅前抬托起星光棱鏡
                applyBoneOffset(THREE, bones.upperArmR, 0.04 - emote * 0.78, -0.06 - emote * 0.16, -0.10 + emote * 0.04, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerArmR, -0.18 - emote * 0.62, 0, 0.04, tmpEuler, tmpQuat);

                // 優雅併步微錯腳站姿
                applyBoneOffset(THREE, bones.upperLegL, 0.03, 0.06, 0.03, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerLegL, 0.02, 0, 0, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.upperLegR, -0.04, -0.05, -0.03, tmpEuler, tmpQuat);
                applyBoneOffset(THREE, bones.lowerLegR, 0.06, 0, 0, tmpEuler, tmpQuat);
            }
            return;
        }

        if (!isProcedural && (isLanYan || isBaiYing)) {
            // HF 高精細 A-Pose PBR 綁骨雙子：自然垂放雙肩告別 A-Pose 僵硬感＋自然呼吸與週期性待機神態
            applyBoneOffset(THREE, bones.torso, br * 0.022, (isLanYan ? -0.06 : 0.06) + sway * 0.035, sway * 0.015, tmpEuler, tmpQuat);
            if (bones.chest) applyBoneOffset(THREE, bones.chest, br * 0.02, sway * 0.02, 0, tmpEuler, tmpQuat);
            if (bones.head) applyBoneOffset(THREE, bones.head, -0.02 + br * 0.016, look * 0.14 + (isLanYan ? emote * 0.14 : -emote * 0.14), sway * 0.02, tmpEuler, tmpQuat);
            // 收攏 A-Pose 雙臂自然垂於身側＋輕微曲肘
            applyBoneOffset(THREE, bones.upperArmL, 0.08 + br * 0.02 - (isLanYan ? emote * 0.32 : 0), 0.06, -0.34 - br * 0.015, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmL, -0.18 - (isLanYan ? emote * 0.36 : 0), 0, -0.06, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.upperArmR, 0.08 - br * 0.02 - (!isLanYan ? emote * 0.32 : 0), -0.06, 0.34 + br * 0.015, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmR, -0.18 - (!isLanYan ? emote * 0.36 : 0), 0, 0.06, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.upperLegL, -0.02, 0.04, 0.02, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerLegL, 0.02, 0, 0, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.upperLegR, 0.02, -0.04, -0.02, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerLegR, 0.02, 0, 0, tmpEuler, tmpQuat);
            return;
        }

        // 其他 CC0 綁骨角色（艾莉雅／蓮／露米娜／海斗／美佳 或使用者替換的自訂 GLB）
        applyBoneOffset(THREE, bones.torso, br * 0.025, sway * 0.04, 0, tmpEuler, tmpQuat);
        if (bones.chest) applyBoneOffset(THREE, bones.chest, br * 0.02, 0, 0, tmpEuler, tmpQuat);
        if (bones.head) applyBoneOffset(THREE, bones.head, br * 0.015, look * 0.12, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.upperArmL, 0.08 + br * 0.025, 0, -0.16, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.lowerArmL, -0.16, 0, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.upperArmR, 0.08 - br * 0.025 - emote * 0.35, 0, 0.16, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.lowerArmR, -0.18 - emote * 0.35, 0, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.upperLegL, 0, 0, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.lowerLegL, 0, 0, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.upperLegR, 0, 0, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.lowerLegR, 0, 0, 0, tmpEuler, tmpQuat);
    }

    /**
     * 序章天界神戰專用：藍硯與白影的英勇迎敵作戰姿態（完全告別僵硬站樁）
     */
    function applyCharacterCombatStance(THREE, bones, tSec, charId, tmpEuler, tmpQuat) {
        if (!bones) return;
        const pulse = Math.sin(tSec * 4.2);
        const isLanYan = charId === 'traveler_male';
        applyBoneOffset(THREE, bones.torso, 0.14 + pulse * 0.03, isLanYan ? -0.32 : 0.32, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.chest, 0.08, isLanYan ? 0.18 : -0.18, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.head, -0.10, isLanYan ? 0.14 : -0.14, 0, tmpEuler, tmpQuat);
        if (isLanYan) {
            applyBoneOffset(THREE, bones.upperArmR, -0.95 + pulse * 0.14, -0.25, -0.22, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmR, -0.75, 0, 0, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.upperArmL, -0.42 - pulse * 0.1, 0.25, 0.38, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmL, -0.55, 0, 0, tmpEuler, tmpQuat);
        } else {
            applyBoneOffset(THREE, bones.upperArmL, -0.92 + pulse * 0.14, 0.22, 0.24, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmL, -0.68, 0, 0, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.upperArmR, -0.48 - pulse * 0.1, -0.25, -0.35, tmpEuler, tmpQuat);
            applyBoneOffset(THREE, bones.lowerArmR, -0.52, 0, 0, tmpEuler, tmpQuat);
        }
        applyBoneOffset(THREE, bones.upperLegL, -0.28, 0.1, 0.1, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.lowerLegL, 0.36, 0, 0, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.upperLegR, 0.24, -0.1, -0.08, tmpEuler, tmpQuat);
        applyBoneOffset(THREE, bones.lowerLegR, 0.26, 0, 0, tmpEuler, tmpQuat);
    }

    async function loadCharacterVisualRoot(engine, ch) {
        const { THREE, loadGlbCached } = engine;
        const isSibling = ch.id === 'traveler_male' || ch.id === 'traveler_female';
        const isKika = ch.customRig === 'guren_kika';

        if (isSibling) {
            // 檢查使用者是否已自行替換含貼圖之高模 .glb；否則直接使用精緻動漫比例雙子綁骨模型！
            try {
                const gltf = await loadGlbCached(ch.glb);
                if (gltf && gltf.scene && isCustomUserReplacedGlb(gltf.scene)) {
                    const m = gltf.scene;
                    sanitizeSkinnedGeometry(m);
                    m.updateMatrixWorld(true);
                    const { size: sz0 } = computeSafeBox3(THREE, m);
                    const scale = (ch.targetHeight || 1.68) / Math.max(0.001, sz0.y);
                    m.scale.multiplyScalar(scale);
                    m.updateMatrixWorld(true);
                    const { box: b1 } = computeSafeBox3(THREE, m);
                    const ctr = new THREE.Vector3();
                    b1.getCenter(ctr);
                    m.position.set(-ctr.x, -b1.min.y, -ctr.z);
                    applyAnimeMaterialPolish(THREE, m, false);
                    return { modelRoot: m, animations: gltf.animations || [] };
                }
            } catch (_) {}
            return { modelRoot: buildAnimeSiblingRig(THREE, ch), animations: [] };
        }

        const charRes = await loadGlbCached(ch.glb).catch(() => null);
        if (charRes && charRes.scene) {
            const m = charRes.scene;
            sanitizeSkinnedGeometry(m);
            m.updateMatrixWorld(true);
            const { size: sz0 } = computeSafeBox3(THREE, m);
            const scale = (ch.targetHeight || 1.68) / Math.max(0.001, sz0.y);
            m.scale.multiplyScalar(scale);
            m.updateMatrixWorld(true);
            const { box: b1 } = computeSafeBox3(THREE, m);
            const ctr = new THREE.Vector3();
            b1.getCenter(ctr);
            m.position.set(-ctr.x, -b1.min.y, isKika ? (ch.pivotZOffset || -0.09) : -ctr.z);
            applyAnimeMaterialPolish(THREE, m, isKika);
            return { modelRoot: m, animations: charRes.animations || [] };
        }

        return { modelRoot: buildAnimeSiblingRig(THREE, ch), animations: [] };
    }

    async function loadWeaponMesh(engine, wp) {
        const { THREE, loadGlbCached } = engine;
        try {
            const gltf = await loadGlbCached(wp.glb);
            const obj = gltf.scene;
            obj.updateMatrixWorld(true);
            const { size } = computeSafeBox3(THREE, obj);
            const maxDim = Math.max(0.001, size.x, size.y, size.z);
            const targetLen = wp.targetLen || 1.2;
            obj.scale.multiplyScalar(targetLen / maxDim);
            obj.updateMatrixWorld(true);
            const { box: box1 } = computeSafeBox3(THREE, obj);
            const ctr = new THREE.Vector3();
            box1.getCenter(ctr);
            obj.position.sub(new THREE.Vector3(ctr.x, box1.min.y, ctr.z));
            obj.traverse((c) => {
                if (c.isMesh) {
                    c.castShadow = true;
                    if (c.material && 'emissiveIntensity' in c.material) {
                        c.material.emissiveIntensity = Math.max(c.material.emissiveIntensity || 0, 0.14);
                    }
                }
            });
            return obj;
        } catch (_) {
            const g = new THREE.Group();
            const blade = new THREE.Mesh(
                new THREE.BoxGeometry(0.08, 1.15, 0.03),
                new THREE.MeshStandardMaterial({ color: wp.colorHex, metalness: 0.55, roughness: 0.25 })
            );
            blade.position.y = 0.62;
            g.add(blade);
            return g;
        }
    }

    /**
     * 建立角色控制器：外層 playerGroup（位移/面朝），內層 visualPivot（呼吸/前傾/跳躍拉伸/旋轉斬擊）
     */
    async function createPlayerRig(engine, ch, wp) {
        const { THREE, scene } = engine;
        const playerGroup = new THREE.Group();
        const visualPivot = new THREE.Group();
        playerGroup.add(visualPivot);

        const footRing = new THREE.Mesh(
            new THREE.RingGeometry(0.36, 0.41, 32),
            new THREE.MeshBasicMaterial({
                color: 0xFFFFFF,
                transparent: true,
                opacity: 0.22,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        footRing.rotation.x = -Math.PI / 2;
        footRing.position.y = 0.03;
        playerGroup.add(footRing);

        const invulnRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.66, 36),
            new THREE.MeshBasicMaterial({
                color: 0xFFFFFF,
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        invulnRing.rotation.x = -Math.PI / 2;
        invulnRing.position.y = 0.06;
        playerGroup.add(invulnRing);

        const faceFill = new THREE.PointLight(0xFFF6F0, 0.6, 4.5);
        faceFill.position.set(0, 1.45, 1.35);
        playerGroup.add(faceFill);

        let bones = {};
        let mixer = null;
        let mixerActions = {};
        const isKikaModel = ch.customRig === 'guren_kika';
        let weaponPivot = new THREE.Group();
        let weaponMesh = null;
        const tmpEuler = new THREE.Euler();
        const tmpQuat = new THREE.Quaternion();
        const activeVfx = [];
        const afterimages = [];
        let lastAfterimageMs = 0;

        const [visualRes, wpObj] = await Promise.all([
            loadCharacterVisualRoot(engine, ch),
            loadWeaponMesh(engine, wp)
        ]);

        const modelRoot = visualRes.modelRoot;
        visualPivot.add(modelRoot);
        bones = collectBoneMap(modelRoot);
        if (isKikaModel) attachKikaIdleHanabiFx(THREE, modelRoot, bones);

        if (visualRes.animations && visualRes.animations.length > 0 && !isKikaModel) {
            mixer = new THREE.AnimationMixer(modelRoot);
            for (const clip of visualRes.animations) {
                const low = (clip.name || '').toLowerCase();
                const act = mixer.clipAction(clip);
                if (low.includes('idle')) mixerActions.idle = act;
                else if (low.includes('jump')) mixerActions.jump = act;
                else if (low.includes('roll') || low.includes('dash')) mixerActions.dash = act;
                else if (low.includes('run')) mixerActions.run = act;
                else if (low.includes('walk')) mixerActions.walk = act;
            }
            if (mixerActions.idle) {
                mixerActions.idle.play();
                mixerActions.active = mixerActions.idle;
            }
        }

        // 初始立即套用自然待機姿態，第一幀即告別僵硬 T-Pose
        applyCharacterIdlePose(THREE, bones, modelRoot, 0, ch.id, tmpEuler, tmpQuat);

        const attachWeapon = (obj) => {
            if (weaponMesh && weaponMesh.parent) weaponMesh.parent.remove(weaponMesh);
            if (ch.weaponType === 'catalyst' || isKikaModel) {
                // 法器型角色：改以浮游旋轉的「紅蓮五芒星烈炎法輪」常駐於手側，徹底取代浮游劍
                weaponMesh = buildCrimsonCatalystMesh(THREE, ch.accentHex || 0xFF6A2B);
                weaponPivot = new THREE.Group();
                weaponPivot.position.set(-0.50, 1.18, 0.32);
                weaponPivot.add(weaponMesh);
                visualPivot.add(weaponPivot);
                if (modelRoot.userData && modelRoot.userData.catalystOrb) {
                    modelRoot.userData.catalystOrb.visible = false; // 大世界使用可動態發射法彈的 weaponPivot
                }
                return;
            }
            weaponMesh = obj;
            const gripBone = bones.handR || bones.lowerArmR;
            if (gripBone) {
                weaponPivot = new THREE.Group();
                if (bones.handR) {
                    weaponPivot.position.set(0, -0.02, 0.04);
                    weaponPivot.rotation.set(Math.PI * 0.46, 0, -Math.PI * 0.06);
                } else {
                    weaponPivot.position.set(-0.08, -0.26, 0.06);
                    weaponPivot.rotation.set(Math.PI * 0.44, 0, -Math.PI * 0.14);
                }
                weaponPivot.add(weaponMesh);
                gripBone.add(weaponPivot);
            } else {
                weaponPivot = new THREE.Group();
                weaponPivot.position.set(0.52, 1.12, -0.26);
                weaponPivot.rotation.set(0.25, 0, -0.35);
                weaponPivot.add(weaponMesh);
                visualPivot.add(weaponPivot);
            }
        };
        attachWeapon(wpObj);

        function setBoneOffset(bone, rx, ry, rz) {
            applyBoneOffset(THREE, bone, rx, ry, rz, tmpEuler, tmpQuat);
        }

        function spawnSlashArc(comboStep, accentHex) {
            if (ch.weaponType === 'catalyst' || isKikaModel) {
                // 烈炎法器普攻：射出多枚追蹤烈炎花火法彈向前飛馳並綻放火花！
                const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), playerGroup.rotation.y);
                const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), playerGroup.rotation.y);
                const count = comboStep === 3 ? 3 : 1;
                for (let i = 0; i < count; i++) {
                    const spread = count === 3 ? (i - 1) * 0.34 : (comboStep === 2 ? -0.14 : 0.14);
                    const orbGrp = new THREE.Group();
                    const cMat = new THREE.MeshBasicMaterial({ color: 0xFFF7ED, transparent: true, opacity: 0.95 });
                    const gMat = new THREE.MeshBasicMaterial({ color: accentHex || 0xFF6A2B, transparent: true, opacity: 0.72, depthWrite: false });
                    orbGrp.add(
                        new THREE.Mesh(new THREE.SphereGeometry(comboStep === 3 ? 0.22 : 0.16, 12, 10), cMat),
                        new THREE.Mesh(new THREE.SphereGeometry(comboStep === 3 ? 0.36 : 0.26, 12, 10), gMat)
                    );
                    orbGrp.position.copy(playerGroup.position).addScaledVector(forward, 0.7).addScaledVector(right, spread);
                    orbGrp.position.y += 1.18;
                    scene.add(orbGrp);
                    const vel = forward.clone().addScaledVector(right, spread * 0.45).normalize().multiplyScalar(15.5);
                    activeVfx.push({
                        mesh: orbGrp,
                        mats: [cMat, gMat],
                        age: 0,
                        life: 0.44,
                        velocity: vel,
                        spinSpeed: 8.0
                    });
                }
                return;
            }
            const innerR = comboStep === 3 ? 1.15 : 1.0;
            const outerR = comboStep === 3 ? 2.55 : 2.15;
            const arcSpan = comboStep === 3 ? Math.PI * 1.65 : Math.PI * 1.12;
            const geo = new THREE.RingGeometry(innerR, outerR, 28, 1, -arcSpan / 2, arcSpan);

            const coreMat = new THREE.MeshBasicMaterial({
                color: 0xFFFFFF,
                transparent: true,
                opacity: 0.92,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const glowMat = new THREE.MeshBasicMaterial({
                color: accentHex || 0xFB7185,
                transparent: true,
                opacity: 0.65,
                side: THREE.DoubleSide,
                depthWrite: false
            });

            const grp = new THREE.Group();
            const m1 = new THREE.Mesh(geo, coreMat);
            const m2 = new THREE.Mesh(geo, glowMat);
            m2.scale.setScalar(1.06);
            grp.add(m1, m2);

            const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), playerGroup.rotation.y);
            grp.position.copy(playerGroup.position).addScaledVector(forward, 0.55);
            grp.position.y += 1.05;
            grp.rotation.y = playerGroup.rotation.y;

            if (comboStep === 1) grp.rotation.order = 'YXZ', grp.rotation.x = Math.PI / 2 - 0.25, grp.rotation.z = 0.28;
            else if (comboStep === 2) grp.rotation.order = 'YXZ', grp.rotation.x = Math.PI / 2 + 0.35, grp.rotation.z = -0.38;
            else grp.rotation.order = 'YXZ', grp.rotation.x = Math.PI / 2;

            scene.add(grp);
            activeVfx.push({
                mesh: grp,
                mats: [coreMat, glowMat],
                age: 0,
                life: comboStep === 3 ? 0.32 : 0.22,
                spinSpeed: comboStep === 2 ? -9.5 : 10.5
            });
        }

        function spawnSkillBurst(accentHex) {
            const grp = new THREE.Group();
            const ringGeo = new THREE.RingGeometry(0.6, 0.9, 40);
            const ringMat = new THREE.MeshBasicMaterial({
                color: 0xFFFFFF,
                transparent: true,
                opacity: 0.9,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const ringMesh = new THREE.Mesh(ringGeo, ringMat);
            ringMesh.rotation.x = -Math.PI / 2;

            const starMat = new THREE.MeshBasicMaterial({
                color: accentHex || 0xFB7185,
                transparent: true,
                opacity: 0.85,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const starGroup = new THREE.Group();
            for (let i = 0; i < 5; i++) {
                const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 3.6), starMat);
                beam.rotation.x = -Math.PI / 2;
                beam.rotation.z = (i / 5) * Math.PI * 2;
                starGroup.add(beam);
            }

            grp.add(ringMesh, starGroup);
            grp.position.copy(playerGroup.position);
            grp.position.y += 0.16;
            scene.add(grp);
            activeVfx.push({
                mesh: grp,
                mats: [ringMat, starMat],
                age: 0,
                life: 0.52,
                expandSpeed: 5.8,
                spinSpeed: 4.5
            });
        }

        function spawnAfterimage() {
            const ghost = new THREE.Group();
            const mat = new THREE.MeshBasicMaterial({
                color: 0xFFFFFF,
                transparent: true,
                opacity: 0.34,
                depthWrite: false
            });
            const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.78, 5, 8), mat);
            body.position.y = 0.84;
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), mat);
            head.position.y = 1.46;
            ghost.add(body, head);
            ghost.position.copy(playerGroup.position);
            ghost.rotation.copy(playerGroup.rotation);
            scene.add(ghost);
            afterimages.push({ mesh: ghost, mat, age: 0, life: 0.30 });
        }

        function updateVfx(dt) {
            for (let i = activeVfx.length - 1; i >= 0; i--) {
                const v = activeVfx[i];
                v.age += dt;
                const p = Math.min(1, v.age / v.life);
                if (v.velocity) {
                    v.mesh.position.addScaledVector(v.velocity, dt);
                }
                if (v.spinSpeed) v.mesh.rotation.z += v.spinSpeed * dt;
                if (v.expandSpeed) {
                    const sc = 1 + v.expandSpeed * v.age;
                    v.mesh.scale.set(sc, sc, sc);
                } else {
                    const sc = 0.88 + p * 0.35;
                    v.mesh.scale.set(sc, sc, sc);
                }
                v.mats.forEach((m, idx) => {
                    m.opacity = (idx === 0 ? 0.92 : 0.65) * (1 - p);
                });
                if (p >= 1) {
                    scene.remove(v.mesh);
                    activeVfx.splice(i, 1);
                }
            }
            for (let i = afterimages.length - 1; i >= 0; i--) {
                const a = afterimages[i];
                a.age += dt;
                const p = Math.min(1, a.age / a.life);
                a.mat.opacity = 0.34 * (1 - p);
                if (p >= 1) {
                    scene.remove(a.mesh);
                    afterimages.splice(i, 1);
                }
            }
        }

        let walkPhase = 0;

        function updateAnimation(dt, nowMs, animState) {
            updateVfx(dt);

            const {
                horizSpeed = 0,
                speed = 0,
                vy = 0,
                isGrounded = true,
                isClimbing = false,
                isDashing = false,
                isInvuln = false,
                attackTimer = 0,
                attackDuration = 0,
                comboStep = 1,
                skillTimer = 0,
                turnDelta = 0
            } = animState || {};

            const moveSpd = Math.max(Number(horizSpeed) || 0, Number(speed) || 0);

            if (isInvuln) {
                const pulse = 0.35 + Math.sin(nowMs * 0.03) * 0.15;
                invulnRing.material.opacity = pulse;
                const s = 1.0 + Math.sin(nowMs * 0.025) * 0.08;
                invulnRing.scale.set(s, s, 1);
            } else {
                invulnRing.material.opacity = 0;
            }

            if (isDashing && nowMs - lastAfterimageMs > 58) {
                lastAfterimageMs = nowMs;
                spawnAfterimage();
            }

            const tSec = nowMs * 0.001;
            const speedNorm = Math.min(1.6, moveSpd / 9.2);
            if (speedNorm > 0.05 && isGrounded && !isClimbing) {
                walkPhase += dt * (4.8 + speedNorm * 6.5);
            }

            let targetPitch = 0;
            let targetRoll = Math.max(-0.22, Math.min(0.22, (turnDelta || 0) * 1.4));
            let targetYaw = 0;
            let targetY = 0;
            let scaleY = 1.0;

            if (isDashing) {
                targetPitch = 0.30;
                scaleY = 0.94;
            } else if (skillTimer > 0) {
                const sp = 1 - Math.min(1, skillTimer / 0.45);
                targetYaw = sp * Math.PI * 2;
                targetY = Math.sin(sp * Math.PI) * 0.34;
            } else if (attackTimer > 0 && attackDuration > 0) {
                const p = 1 - Math.min(1, attackTimer / attackDuration);
                const ease = Math.sin(p * Math.PI);
                if (comboStep === 1) {
                    targetYaw = -0.52 + p * 1.18;
                    targetPitch = 0.16 * ease;
                } else if (comboStep === 2) {
                    targetYaw = 0.60 - p * 1.28;
                    targetPitch = -0.05 + 0.16 * ease;
                } else {
                    targetYaw = p * Math.PI * 2;
                    targetPitch = 0.20 * ease;
                }
            } else if (!isGrounded && !isClimbing) {
                targetPitch = Math.max(-0.16, Math.min(0.20, -vy * 0.014 + speedNorm * 0.10));
                scaleY = vy > 2 ? 1.03 : 0.98;
            } else if (speedNorm > 0.08 && !isClimbing) {
                targetPitch = 0.06 + speedNorm * 0.10;
                targetY = Math.abs(Math.sin(walkPhase)) * (isKikaModel ? 0.055 : 0.042) * Math.min(1, speedNorm);
            } else if (!isClimbing) {
                targetY = Math.sin(tSec * 2.05) * 0.012;
            }

            const blend = 1 - Math.exp(-16 * dt);
            visualPivot.rotation.x += (targetPitch - visualPivot.rotation.x) * blend;
            visualPivot.rotation.z += (targetRoll - visualPivot.rotation.z) * blend;
            visualPivot.rotation.y += (targetYaw - visualPivot.rotation.y) * Math.min(1, blend * 1.35);
            visualPivot.position.y += (targetY - visualPivot.position.y) * blend;
            const nextScaleY = visualPivot.scale.y + (scaleY - visualPivot.scale.y) * blend;
            visualPivot.scale.set(1 / Math.sqrt(nextScaleY), nextScaleY, 1 / Math.sqrt(nextScaleY));

            if (((!bones.handR && !bones.lowerArmR) || isKikaModel || ch.weaponType === 'catalyst') && weaponPivot) {
                if (ch.weaponType === 'catalyst' || isKikaModel) {
                    const ud = weaponMesh && weaponMesh.userData ? weaponMesh.userData : null;
                    if (ud?.outerRing) ud.outerRing.rotation.z = tSec * (attackTimer > 0 ? 7.5 : 1.4);
                    if (ud?.innerRing) { ud.innerRing.rotation.x = tSec * 2.0; ud.innerRing.rotation.y = tSec * 1.4; }
                    if (ud?.petals) ud.petals.rotation.z = -tSec * (attackTimer > 0 ? 9.0 : 2.0);
                    if (attackTimer > 0 && attackDuration > 0) {
                        const p = 1 - Math.min(1, attackTimer / attackDuration);
                        weaponPivot.position.set(-0.28 + Math.sin(p * Math.PI) * 0.25, 1.24 + Math.sin(p * Math.PI) * 0.14, 0.68);
                        weaponPivot.scale.setScalar(1.05 + Math.sin(p * Math.PI) * 0.35);
                    } else {
                        const armBob = speedNorm > 0.08 ? Math.sin(walkPhase) * 0.05 : Math.sin(tSec * 2.5) * 0.06;
                        weaponPivot.position.set(-0.50, 1.18 + armBob, 0.34);
                        weaponPivot.scale.setScalar(0.92);
                    }
                } else if (attackTimer > 0 && attackDuration > 0) {
                    const p = 1 - Math.min(1, attackTimer / attackDuration);
                    const sweep = comboStep === 2 ? (0.5 - p) * 2.5 : (p - 0.5) * 2.6;
                    weaponPivot.position.set(Math.sin(sweep) * 0.92, 0.98 + Math.sin(p * Math.PI) * 0.16, Math.cos(sweep) * 0.95);
                    weaponPivot.rotation.set(Math.PI / 2, sweep, comboStep === 3 ? p * Math.PI * 1.4 : -0.42);
                } else {
                    const armBob = speedNorm > 0.08 ? Math.sin(walkPhase) * 0.06 : Math.sin(tSec * 2.4) * 0.07;
                    weaponPivot.position.set(0.56, 1.08 + armBob, -0.28);
                    weaponPivot.rotation.set(0.28, tSec * 0.65, -0.32);
                }
            }

            const inAttack = attackTimer > 0 && attackDuration > 0;
            if (mixer && !inAttack && !isClimbing) {
                mixer.update(dt);
                const next =
                    isDashing ? (mixerActions.dash || mixerActions.jump || mixerActions.idle)
                        : (!isGrounded ? (mixerActions.jump || mixerActions.idle)
                            : (speedNorm > 0.1 ? (mixerActions.run || mixerActions.walk || mixerActions.idle) : mixerActions.idle));
                if (next && mixerActions.active !== next) {
                    if (mixerActions.active) mixerActions.active.fadeOut(0.14);
                    next.reset().fadeIn(0.14).play();
                    mixerActions.active = next;
                }
                return;
            }

            // 隱藏待機光效（非站立待機時）
            const isStandingIdle = !isClimbing && !inAttack && isGrounded && speedNorm <= 0.08 && !isDashing && skillTimer <= 0;
            if (!isStandingIdle && modelRoot.userData && modelRoot.userData.idleFxNode) {
                modelRoot.userData.idleFxNode.visible = false;
            }

            if (bones.upperArmR || bones.upperLegL) {
                if (isClimbing) {
                    const c = Math.sin(tSec * 6.0) * 0.48;
                    setBoneOffset(bones.upperArmL, -2.1 + c, 0, -0.2);
                    setBoneOffset(bones.upperArmR, -2.1 - c, 0, 0.2);
                    setBoneOffset(bones.upperLegL, -0.45 - c * 0.6, 0, 0);
                    setBoneOffset(bones.upperLegR, -0.45 + c * 0.6, 0, 0);
                    setBoneOffset(bones.lowerLegL, 0.65, 0, 0);
                    setBoneOffset(bones.lowerLegR, 0.65, 0, 0);
                } else if (inAttack) {
                    const p = 1 - Math.min(1, attackTimer / attackDuration);
                    const arc = Math.sin(p * Math.PI);
                    const slashRx = comboStep === 1
                        ? (-1.65 + p * 2.35)
                        : (comboStep === 2 ? (0.42 - p * 2.05) : (-1.10 + arc * 0.35));
                    const slashRy = comboStep === 2 ? ((0.5 - p) * 1.45) : ((p - 0.5) * 1.65);
                    const torsoYaw = comboStep === 2 ? (0.42 * arc) : (comboStep === 3 ? (p * 0.88) : (-0.48 * arc));
                    setBoneOffset(bones.torso, 0.16 * arc, torsoYaw, 0);
                    if (bones.chest) setBoneOffset(bones.chest, 0.10 * arc, torsoYaw * 0.55, 0);
                    setBoneOffset(bones.upperArmR, slashRx, slashRy, isKikaModel ? 0.12 : -0.25);
                    setBoneOffset(bones.lowerArmR, -0.52 - 0.25 * arc, 0, 0);
                    setBoneOffset(bones.upperArmL, 0.35, -torsoYaw * 0.4, isKikaModel ? -0.15 : 0.28);
                    setBoneOffset(bones.lowerArmL, -0.32, 0, 0);
                    setBoneOffset(bones.upperLegL, -0.36 * arc, 0, 0);
                    setBoneOffset(bones.lowerLegL, 0.30 * arc, 0, 0);
                    setBoneOffset(bones.upperLegR, 0.32 * arc, 0, 0);
                    setBoneOffset(bones.lowerLegR, 0.22 * arc, 0, 0);
                } else if (!isGrounded) {
                    setBoneOffset(bones.torso, 0.08, 0, 0);
                    if (bones.chest) setBoneOffset(bones.chest, 0.04, 0, 0);
                    setBoneOffset(bones.upperArmL, -0.45, 0, isKikaModel ? -0.10 : 0.35);
                    setBoneOffset(bones.upperArmR, -0.40, 0, isKikaModel ? 0.10 : -0.35);
                    setBoneOffset(bones.upperLegL, -0.48, 0, 0);
                    setBoneOffset(bones.lowerLegL, 0.82, 0, 0);
                    setBoneOffset(bones.upperLegR, 0.22, 0, 0);
                    setBoneOffset(bones.lowerLegR, 0.34, 0, 0);
                } else if (speedNorm > 0.08) {
                    const amp = 0.52 + Math.min(0.40, speedNorm * 0.34);
                    const sw = Math.sin(walkPhase) * amp;
                    setBoneOffset(bones.torso, 0.06 + speedNorm * 0.08, -sw * 0.10, 0);
                    if (bones.chest) setBoneOffset(bones.chest, 0.03, sw * 0.08, 0);
                    if (bones.head) setBoneOffset(bones.head, -0.04, 0, 0);
                    setBoneOffset(bones.upperLegL, -sw, 0, 0);
                    setBoneOffset(bones.lowerLegL, Math.max(0.05, Math.cos(walkPhase) * 0.72), 0, 0);
                    setBoneOffset(bones.upperLegR, sw, 0, 0);
                    setBoneOffset(bones.lowerLegR, Math.max(0.05, -Math.cos(walkPhase) * 0.72), 0, 0);
                    const armSw = isKikaModel ? sw * 0.42 : sw * 0.76;
                    const armZ = isKikaModel ? -0.14 : 0.10;
                    setBoneOffset(bones.upperArmL, armSw, 0, armZ);
                    setBoneOffset(bones.lowerArmL, -0.30 - Math.max(0, Math.sin(walkPhase)) * 0.22, 0, 0);
                    setBoneOffset(bones.upperArmR, -armSw, 0, -armZ);
                    setBoneOffset(bones.lowerArmR, -0.32 - Math.max(0, -Math.sin(walkPhase)) * 0.22, 0, 0);
                    if (bones.tailBase) {
                        const tw = Math.sin(tSec * 6.0) * 0.24;
                        setBoneOffset(bones.tailBase, 0.12, tw, tw * 0.35);
                        if (bones.tailTip) setBoneOffset(bones.tailTip, Math.sin(tSec * 6.0 - 0.8) * 0.12, tw * 1.15, tw * 0.25);
                    }
                    if (modelRoot.userData && modelRoot.userData.hairSwayNode) {
                        modelRoot.userData.hairSwayNode.rotation.x = 0.20 + Math.abs(sw) * 0.16;
                        modelRoot.userData.hairSwayNode.rotation.z = sw * 0.12;
                    }
                } else {
                    // 站立待機：播放每個角色的專屬流暢待機與定期互動演出！
                    applyCharacterIdlePose(THREE, bones, modelRoot, tSec, ch.id, tmpEuler, tmpQuat);
                }
            }
        }

        function setWeaponVisible(visible) {
            if (weaponPivot) weaponPivot.visible = Boolean(visible);
        }

        function dispose() {
            for (const v of activeVfx) scene.remove(v.mesh);
            for (const a of afterimages) scene.remove(a.mesh);
            activeVfx.length = 0;
            afterimages.length = 0;
        }

        return {
            playerGroup,
            visualPivot,
            updateAnimation,
            spawnSlashArc,
            spawnSkillBurst,
            spawnAfterimage,
            setWeaponVisible,
            hasMixer: () => Boolean(mixer),
            getBoneNames: () => Object.keys(bones),
            dispose
        };
    }

    /**
     * 獨立角色模型載入器（供過場實機 3D 動畫與原神風角色展示台複用，內建每幀專屬待機／戰鬥姿態更新器）
     */
    async function createActorModel(engine, ch) {
        const { THREE } = engine;
        const root = new THREE.Group();
        const isKika = ch.customRig === 'guren_kika';
        const visualRes = await loadCharacterVisualRoot(engine, ch);
        const m = visualRes.modelRoot;
        root.add(m);
        const bones = collectBoneMap(m);
        if (isKika) attachKikaIdleHanabiFx(THREE, m, bones);

        let actorMixer = null;
        if (visualRes.animations && visualRes.animations.length > 0 && !isKika) {
            actorMixer = new THREE.AnimationMixer(m);
            const idleClip = visualRes.animations.find((c) => (c.name || '').toLowerCase().includes('idle')) || visualRes.animations[0];
            if (idleClip) {
                actorMixer.clipAction(idleClip).play();
                actorMixer.update(0.05);
            }
        }

        const tmpEuler = new THREE.Euler();
        const tmpQuat = new THREE.Quaternion();
        // 載入完成立即套用自然優雅站姿（完全告別紅蓮悸火開袖或雙子 T-Pose）
        if (!actorMixer) {
            applyCharacterIdlePose(THREE, bones, m, 0.2, ch.id, tmpEuler, tmpQuat);
        }

        const updateIdle = (tSec, dt = 0.016) => {
            if (actorMixer) {
                actorMixer.update(dt);
                return;
            }
            applyCharacterIdlePose(THREE, bones, m, tSec, ch.id, tmpEuler, tmpQuat);
        };

        const updateCombatStance = (tSec) => {
            applyCharacterCombatStance(THREE, bones, tSec, ch.id, tmpEuler, tmpQuat);
        };

        return { group: root, model: m, bones, mixer: actorMixer, updateIdle, updateCombatStance };
    }

    /**
     * 過場實機 3D 角色：全身發光、看不清面容的天界神明
     */
    function buildGlowingDeityRig(THREE) {
        const g = new THREE.Group();
        const coreMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
        const glowMat = new THREE.MeshBasicMaterial({ color: 0xFFF3C4, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false });
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xFDE68A, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false });

        const robe = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.85, 24), coreMat);
        robe.position.y = 1.42;
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 10, 18), coreMat);
        torso.position.y = 2.42;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 18), coreMat);
        head.position.y = 3.28;
        const auraSphere = new THREE.Mesh(new THREE.SphereGeometry(1.75, 20, 16), glowMat);
        auraSphere.position.y = 2.4;

        const armR = new THREE.Group();
        armR.position.set(0.55, 2.75, 0.1);
        const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.78, 8, 12), coreMat);
        armRMesh.position.set(0.35, -0.25, 0.12);
        armRMesh.rotation.z = -0.85;
        armR.add(armRMesh);

        const armL = new THREE.Group();
        armL.position.set(-0.55, 2.75, 0.1);
        const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.78, 8, 12), coreMat);
        armLMesh.position.set(-0.35, -0.25, 0.08);
        armLMesh.rotation.z = 0.72;
        armL.add(armLMesh);

        const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.045, 10, 48), ringMat);
        haloOuter.position.set(0, 3.15, -0.35);
        const haloInner = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.032, 8, 36), ringMat);
        haloInner.position.set(0, 3.15, -0.30);

        const light = new THREE.PointLight(0xFFF6D6, 4.5, 24);
        light.position.set(0, 2.8, 1.2);

        g.add(robe, torso, head, auraSphere, armR, armL, haloOuter, haloInner, light);
        g.userData = { armR, armL, haloOuter, haloInner, auraSphere };
        return g;
    }

    /**
     * 過場實機 3D 角色：與兄妹並肩作戰的「赤炎九尾妖狐」惡魔同伴
     * （外型暗藏紅蓮悸火全盛型態伏筆：雪白胸毛、赤金火焰紋、九條獨立動態搖曳的白尖赤炎狐尾）
     */
    function buildDemonAllyRig(THREE) {
        const g = new THREE.Group();
        const furCrimson = new THREE.MeshStandardMaterial({ color: 0x991B1B, emissive: 0x450A0A, emissiveIntensity: 0.25, roughness: 0.58, metalness: 0.08 });
        const furDark = new THREE.MeshStandardMaterial({ color: 0x3B0A16, roughness: 0.65, metalness: 0.12 });
        const furIvory = new THREE.MeshStandardMaterial({ color: 0xFFF7ED, emissive: 0xFED7AA, emissiveIntensity: 0.18, roughness: 0.55 });
        const flameGlow = new THREE.MeshBasicMaterial({ color: 0xFF6A2B, transparent: true, opacity: 0.92 });
        const goldEmber = new THREE.MeshBasicMaterial({ color: 0xFDE047 });

        // 修長優雅的四足妖狐軀幹（微微騰空蓄勢撲擊姿態）
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.28, 10, 18), furCrimson);
        torso.rotation.x = Math.PI / 2 - 0.12;
        torso.position.set(0, 1.08, 0);
        g.add(torso);

        // 蓬鬆雪白胸襟毛領
        const chestRuff = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), furIvory);
        chestRuff.scale.set(0.95, 1.05, 0.85);
        chestRuff.position.set(0, 1.12, 0.62);
        g.add(chestRuff);

        // 頸部與銳利妖狐頭顱
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.62, 14), furCrimson);
        neck.position.set(0, 1.48, 0.72);
        neck.rotation.x = 0.28;
        g.add(neck);

        const headGrp = new THREE.Group();
        headGrp.position.set(0, 1.76, 0.92);
        const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), furCrimson);
        cranium.scale.set(1.02, 0.92, 1.08);
        const snout = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.46, 12), furIvory);
        snout.rotation.x = Math.PI / 2;
        snout.position.set(0, -0.06, 0.36);
        const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), furDark);
        nose.position.set(0, -0.04, 0.58);
        // 額心赤炎神紋
        const foreheadMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), goldEmber);
        foreheadMark.scale.set(0.7, 1.4, 0.35);
        foreheadMark.position.set(0, 0.14, 0.30);
        // 尖長大狐耳（黑尖＋雪白內耳毛）
        for (const sx of [-1, 1]) {
            const earOuter = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 8), furCrimson);
            earOuter.position.set(sx * 0.20, 0.36, -0.02);
            earOuter.rotation.z = sx * -0.26;
            earOuter.rotation.x = 0.14;
            const earTip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.22, 8), furDark);
            earTip.position.set(sx * 0.26, 0.56, 0.02);
            earTip.rotation.z = sx * -0.26;
            const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 6), furIvory);
            earInner.position.set(sx * 0.19, 0.34, 0.05);
            earInner.rotation.z = sx * -0.26;
            const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.04), goldEmber);
            eye.position.set(sx * 0.14, 0.04, 0.27);
            eye.rotation.z = sx * -0.22;
            const cheekFluff = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), furIvory);
            cheekFluff.position.set(sx * 0.28, -0.06, 0.08);
            cheekFluff.rotation.z = sx * -1.15;
            headGrp.add(earOuter, earTip, earInner, eye, cheekFluff);
        }
        headGrp.add(cranium, snout, nose, foreheadMark);
        g.add(headGrp);

        // 四肢與烈炎腳環
        const legCoords = [
            [-0.28, 0.56, 0.54, -0.22],
            [0.28, 0.56, 0.54, 0.18],
            [-0.30, 0.52, -0.58, 0.28],
            [0.30, 0.52, -0.58, -0.18]
        ];
        for (const [lx, ly, lz, rx] of legCoords) {
            const leg = new THREE.Group();
            const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.72, 6, 10), furCrimson);
            limb.position.y = -0.32;
            const paw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), furDark);
            paw.scale.set(1, 0.65, 1.35);
            paw.position.set(0, -0.72, 0.06);
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 16), flameGlow);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = -0.56;
            leg.add(limb, paw, ring);
            leg.position.set(lx, ly + 0.42, lz);
            leg.rotation.x = rx;
            g.add(leg);
        }

        // 九條獨立多段蓬鬆狐尾（扇形如紅蓮綻放，每條皆由赤紅過渡至發光雪白尾尖！）
        const tailsRoot = new THREE.Group();
        tailsRoot.position.set(0, 1.15, -0.82);
        const tails = [];
        for (let i = 0; i < 9; i++) {
            const norm = (i - 4) / 4; // -1 .. +1
            const yawAng = norm * 1.38;
            const pitchAng = 0.42 + (1 - Math.abs(norm)) * 0.48;
            const tailPivot = new THREE.Group();
            tailPivot.rotation.set(pitchAng, yawAng, -norm * 0.62);

            const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.72, 6, 10), furCrimson);
            seg1.position.set(0, 0.42, -0.14);
            seg1.rotation.x = -0.25;

            const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.88, 6, 10), furCrimson);
            seg2.position.set(0, 1.12, -0.36);
            seg2.rotation.x = -0.12;

            const tip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.68, 10), furIvory);
            tip.position.set(0, 1.88, -0.40);
            tip.rotation.x = 0.14;

            const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), flameGlow);
            wisp.position.set(0, 2.26, -0.36);

            tailPivot.add(seg1, seg2, tip, wisp);
            tailsRoot.add(tailPivot);
            tails.push({ pivot: tailPivot, baseRx: pitchAng, baseRy: yawAng, baseRz: -norm * 0.62, idx: i });
        }
        g.add(tailsRoot);

        // 背後微光赤炎法陣＋溫暖火光
        const foxAura = new THREE.Mesh(
            new THREE.TorusGeometry(1.45, 0.045, 8, 36),
            new THREE.MeshBasicMaterial({ color: 0xFF6A2B, transparent: true, opacity: 0.65, depthWrite: false })
        );
        foxAura.position.set(0, 1.65, -0.55);
        const foxLight = new THREE.PointLight(0xFF6A2B, 3.2, 14);
        foxLight.position.set(0, 1.8, 0.2);
        g.add(foxAura, foxLight);

        const updateTailMotion = (sec) => {
            for (const item of tails) {
                const ph = sec * 3.4 + item.idx * 0.55;
                item.pivot.rotation.x = item.baseRx + Math.sin(ph) * 0.16;
                item.pivot.rotation.z = item.baseRz + Math.cos(ph * 0.85) * 0.12;
            }
            foxAura.rotation.z = sec * 1.1;
            headGrp.rotation.x = Math.sin(sec * 2.6) * 0.06;
        };

        g.userData = { tails, foxAura, headGrp, updateTailMotion };
        return g;
    }

    /**
     * 程序化巨龍鱗片高質感 PBR 紋理（深黑曜紫鱗甲＋反光凹槽）
     */
    function createDragonScaleTextures(THREE) {
        const size = 512;
        const cCol = document.createElement('canvas');
        cCol.width = size; cCol.height = size;
        const ctx = cCol.getContext('2d');
        ctx.fillStyle = '#1E1128';
        ctx.fillRect(0, 0, size, size);

        const cBump = document.createElement('canvas');
        cBump.width = size; cBump.height = size;
        const bctx = cBump.getContext('2d');
        bctx.fillStyle = '#202020';
        bctx.fillRect(0, 0, size, size);

        const rows = 16, cols = 14;
        const cw = size / cols, ch = size / rows;
        for (let r = 0; r <= rows; r++) {
            for (let c = -1; c <= cols + 1; c++) {
                const ox = (r % 2 === 0 ? 0 : cw * 0.5) + c * cw;
                const oy = r * ch;
                const grad = ctx.createRadialGradient(ox, oy - ch * 0.15, 2, ox, oy, cw * 0.72);
                grad.addColorStop(0, '#4A245E');
                grad.addColorStop(0.55, '#2A143B');
                grad.addColorStop(1, '#12081B');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.moveTo(ox, oy - ch * 0.65);
                ctx.quadraticCurveTo(ox + cw * 0.56, oy, ox, oy + ch * 0.62);
                ctx.quadraticCurveTo(ox - cw * 0.56, oy, ox, oy - ch * 0.65);
                ctx.fill();
                ctx.strokeStyle = 'rgba(139, 92, 246, 0.22)';
                ctx.lineWidth = 1.2;
                ctx.stroke();

                const bGrad = bctx.createRadialGradient(ox, oy - ch * 0.1, 2, ox, oy, cw * 0.65);
                bGrad.addColorStop(0, '#F0F0F0');
                bGrad.addColorStop(0.75, '#787878');
                bGrad.addColorStop(1, '#101010');
                bctx.fillStyle = bGrad;
                bctx.beginPath();
                bctx.arc(ox, oy, cw * 0.48, 0, Math.PI * 2);
                bctx.fill();
            }
        }
        const map = new THREE.CanvasTexture(cCol);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(3, 2);
        map.colorSpace = THREE.SRGBColorSpace;
        const bumpMap = new THREE.CanvasTexture(cBump);
        bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
        bumpMap.repeat.set(3, 2);
        return { map, bumpMap };
    }

    /**
     * 過場實機 3D 模型：立體精細深淵巨龍（鱗片 PBR、尖牙龍首雙角、大片膜翼骨節、四肢龍爪、鋸齒背棘長尾與腹部剖開青光切口）
     */
    function buildFallenDragonRig(THREE) {
        const g = new THREE.Group();
        const scaleTex = createDragonScaleTextures(THREE);
        const scaleMat = new THREE.MeshStandardMaterial({
            map: scaleTex.map,
            bumpMap: scaleTex.bumpMap,
            bumpScale: 0.12,
            roughness: 0.52,
            metalness: 0.28
        });
        const bellyMat = new THREE.MeshStandardMaterial({ color: 0x5B2844, roughness: 0.68, metalness: 0.12 });
        const hornMat = new THREE.MeshStandardMaterial({ color: 0xE2D4BC, roughness: 0.42, metalness: 0.22 });
        const clawMat = new THREE.MeshStandardMaterial({ color: 0x1E1B2E, roughness: 0.35, metalness: 0.55 });
        const wingBoneMat = new THREE.MeshStandardMaterial({ color: 0x2F163D, roughness: 0.55, metalness: 0.25 });
        const wingMemMat = new THREE.MeshStandardMaterial({ color: 0x4A193B, emissive: 0x26091E, emissiveIntensity: 0.28, roughness: 0.72, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
        const slashGlow = new THREE.MeshBasicMaterial({ color: 0x38BDF8, side: THREE.DoubleSide });
        const fleshRimMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.35, metalness: 0.1 });

        // 1. 壯碩流線巨龍胸腹軀幹（多段收腰身形＋腹部橫紋鱗甲）
        const chest = new THREE.Mesh(new THREE.SphereGeometry(1.52, 22, 18), scaleMat);
        chest.scale.set(1.45, 0.95, 1.05);
        chest.position.set(0.85, 1.28, 0);
        const abdomen = new THREE.Mesh(new THREE.SphereGeometry(1.26, 20, 16), scaleMat);
        abdomen.scale.set(1.55, 0.88, 0.96);
        abdomen.position.set(-1.15, 1.12, -0.08);
        g.add(chest, abdomen);

        for (let i = 0; i < 6; i++) {
            const plate = new THREE.Mesh(new THREE.TorusGeometry(1.12 - Math.abs(i - 2.5) * 0.08, 0.14, 8, 16, Math.PI), bellyMat);
            plate.position.set(1.6 - i * 0.68, 0.92, 0.28);
            plate.rotation.y = Math.PI / 2;
            plate.rotation.x = Math.PI * 0.35;
            g.add(plate);
        }

        // 腹部被劍剖開的裂口與泛光邊緣
        const gashRim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.12, 8, 20), fleshRimMat);
        gashRim.scale.set(1.25, 0.36, 0.6);
        gashRim.position.set(0.18, 1.12, 1.38);
        gashRim.rotation.z = 0.12;
        const slash = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.42), slashGlow);
        slash.position.set(0.18, 1.12, 1.41);
        slash.rotation.z = 0.12;
        const gashLight = new THREE.PointLight(0x38BDF8, 2.2, 8);
        gashLight.position.set(0.18, 1.2, 2.1);
        g.add(gashRim, slash, gashLight);

        // 2. S 型修長鱗片龍頸
        const neckSegs = [
            { pos: [2.45, 1.35, 0.18], rotZ: -0.45, r1: 0.72, r2: 0.92, len: 1.35 },
            { pos: [3.42, 1.12, 0.48], rotZ: -0.95, r1: 0.56, r2: 0.74, len: 1.35 },
            { pos: [4.25, 0.85, 0.78], rotZ: -1.32, r1: 0.48, r2: 0.58, len: 1.15 }
        ];
        for (const ns of neckSegs) {
            const seg = new THREE.Mesh(new THREE.CylinderGeometry(ns.r1, ns.r2, ns.len, 14), scaleMat);
            seg.position.set(ns.pos[0], ns.pos[1], ns.pos[2]);
            seg.rotation.z = ns.rotZ;
            seg.rotation.y = -0.25;
            g.add(seg);
        }

        // 3. 威嚴立體龍首（雙彎角、尖牙上下顎、龍眼、頰刺）
        const headGrp = new THREE.Group();
        headGrp.position.set(4.85, 0.74, 0.96);
        headGrp.rotation.set(0.18, 0.42, -0.14);
        const skull = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.76, 0.98), scaleMat);
        const upperJaw = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.36, 0.68), scaleMat);
        upperJaw.position.set(1.06, 0.04, 0);
        const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.58), bellyMat);
        lowerJaw.position.set(0.95, -0.32, 0);
        lowerJaw.rotation.z = -0.24; // 微張龍口
        const mouthGlow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xFB7185, transparent: true, opacity: 0.65 }));
        mouthGlow.position.set(0.82, -0.12, 0);
        headGrp.add(skull, upperJaw, lowerJaw, mouthGlow);

        // 尖利龍牙列
        for (let t = 0; t < 4; t++) {
            for (const sz of [-0.26, 0.26]) {
                const fang = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), hornMat);
                fang.position.set(0.68 + t * 0.26, -0.18, sz);
                fang.rotation.z = Math.PI;
                headGrp.add(fang);
            }
        }
        // 後掠雙彎巨角＋雙目＋鼻脊
        for (const sz of [-1, 1]) {
            const hBase = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.17, 1.05, 8), hornMat);
            hBase.position.set(-0.48, 0.56, sz * 0.36);
            hBase.rotation.set(sz * 0.35, 0, 0.92);
            const hTip = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.92, 8), hornMat);
            hTip.position.set(-1.18, 0.96, sz * 0.62);
            hTip.rotation.set(sz * 0.22, 0, 1.25);
            const brow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.16), scaleMat);
            brow.position.set(0.32, 0.24, sz * 0.46);
            const eye = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0xF59E0B }));
            eye.position.set(0.36, 0.14, sz * 0.49);
            headGrp.add(hBase, hTip, brow, eye);
        }
        g.add(headGrp);

        // 4. 雙側大型關節龍翼（翼臂＋放射狀指骨＋寬大膜翼）
        const buildDragonWing = (side) => {
            const wGrp = new THREE.Group();
            const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.2, 8), wingBoneMat);
            arm1.position.set(0, 1.05, 0);
            arm1.rotation.z = -0.25;
            wGrp.add(arm1);
            const fingers = [
                { len: 3.4, rotZ: -0.95, rotX: 0.12 },
                { len: 3.8, rotZ: -1.38, rotX: 0.05 },
                { len: 3.1, rotZ: -1.82, rotX: -0.05 },
                { len: 2.3, rotZ: -2.28, rotX: -0.14 }
            ];
            const pts = [];
            for (const f of fingers) {
                const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, f.len, 6), wingBoneMat);
                const dx = -Math.sin(f.rotZ) * f.len * 0.5;
                const dy = Math.cos(f.rotZ) * f.len * 0.5;
                bone.position.set(0.25 + dx, 2.0 + dy, 0);
                bone.rotation.z = f.rotZ;
                wGrp.add(bone);
                pts.push(new THREE.Vector3(0.25 - Math.sin(f.rotZ) * f.len, 2.0 + Math.cos(f.rotZ) * f.len, 0));
            }
            // 用三角網格構建真實膜翼曲面
            const shoulderPt = new THREE.Vector3(0.25, 2.0, 0);
            const rootPt = new THREE.Vector3(-0.35, 0.1, 0);
            const memVerts = [];
            for (let i = 0; i < pts.length - 1; i++) {
                memVerts.push(
                    shoulderPt.x, shoulderPt.y, 0,
                    pts[i].x, pts[i].y, 0,
                    pts[i + 1].x, pts[i + 1].y, 0
                );
            }
            memVerts.push(
                shoulderPt.x, shoulderPt.y, 0,
                pts[pts.length - 1].x, pts[pts.length - 1].y, 0,
                rootPt.x, rootPt.y, 0
            );
            const memGeo = new THREE.BufferGeometry();
            memGeo.setAttribute('position', new THREE.Float32BufferAttribute(memVerts, 3));
            memGeo.computeVertexNormals();
            wGrp.add(new THREE.Mesh(memGeo, wingMemMat));

            if (side < 0) {
                // 背側高聳展開破翼
                wGrp.position.set(0.35, 1.95, -0.95);
                wGrp.rotation.set(-0.55, 0.25, 0.22);
            } else {
                // 前側向後展開之巨翼（完全不遮擋威嚴龍首與尖牙！）
                wGrp.position.set(-0.35, 1.75, 0.72);
                wGrp.rotation.set(0.88, -0.78, 0.36);
            }
            return wGrp;
        };
        g.add(buildDragonWing(-1), buildDragonWing(1));

        // 5. 四隻粗壯龍肢與三趾巨爪
        const dragonLegs = [
            [1.65, 0.55, 1.18, 0.35],
            [1.55, 0.55, -1.12, -0.25],
            [-1.55, 0.55, 1.05, -0.42],
            [-1.65, 0.55, -1.02, 0.32]
        ];
        for (const [lx, ly, lz, ry] of dragonLegs) {
            const lg = new THREE.Group();
            const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.72, 6, 10), scaleMat);
            thigh.rotation.z = 0.55;
            const paw = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.62), scaleMat);
            paw.position.set(0.45, -0.35, 0.12);
            for (let c = -1; c <= 1; c++) {
                const claw = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 6), clawMat);
                claw.position.set(0.82, -0.38, 0.12 + c * 0.20);
                claw.rotation.z = -Math.PI / 2.2;
                lg.add(claw);
            }
            lg.add(thigh, paw);
            lg.position.set(lx, ly, lz);
            lg.rotation.y = ry;
            g.add(lg);
        }

        // 6. 沿背脊至長尾的鋸齒龍棘與尾刃
        for (let i = -3; i <= 3; i++) {
            const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.58 + (i === 0 ? 0.18 : 0), 6), hornMat);
            sp.position.set(i * 0.72, 2.38 - Math.abs(i) * 0.10, -0.18);
            sp.rotation.z = -0.24;
            g.add(sp);
        }
        for (let i = 0; i < 6; i++) {
            const rTop = Math.max(0.10, 0.58 - i * 0.085);
            const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rTop + 0.09, 1.15, 10), scaleMat);
            const curveZ = -0.2 - Math.sin(i * 0.52) * 1.15;
            seg.position.set(-2.65 - i * 0.96, 0.72 - i * 0.08, curveZ);
            seg.rotation.z = Math.PI / 2 - 0.08;
            seg.rotation.y = -Math.cos(i * 0.52) * 0.38;
            g.add(seg);
            const tSpike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 5), hornMat);
            tSpike.position.set(-2.65 - i * 0.96, 1.18 - i * 0.10, curveZ);
            g.add(tSpike);
        }
        const tailBlade = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.25, 4), clawMat);
        tailBlade.scale.set(0.28, 1, 1);
        tailBlade.rotation.z = Math.PI / 2;
        tailBlade.position.set(-8.6, 0.25, -0.95);
        g.add(tailBlade);

        g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        return g;
    }

    /**
     * 過場實機 3D 載具：異世界轉生大卡車（衝向鏡頭＋雙遠光燈）
     */
    function buildIsekaiTruckRig(THREE) {
        const g = new THREE.Group();
        const cabMat = new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.4, metalness: 0.25 });
        const cargoMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.55 });
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x0F172A, roughness: 0.15, metalness: 0.7 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.85 });
        const lampMat = new THREE.MeshBasicMaterial({ color: 0xFFFBEB });

        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 2.4), cabMat);
        cab.position.set(0, 1.65, 2.2);
        const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 0.12), glassMat);
        windshield.position.set(0, 2.15, 3.4);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 0.12), darkMat);
        grille.position.set(0, 1.05, 3.42);
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.34, 0.25), darkMat);
        bumper.position.set(0, 0.58, 3.46);
        const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.75, 3.1, 5.6), cargoMat);
        cargo.position.set(0, 2.1, -1.9);

        const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.12), lampMat);
        lampL.position.set(-0.96, 1.05, 3.44);
        const lampR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.12), lampMat);
        lampR.position.set(0.96, 1.05, 3.44);

        const beamMat = new THREE.MeshBasicMaterial({ color: 0xFEF9C3, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false });
        const beamL = new THREE.Mesh(new THREE.ConeGeometry(1.6, 10, 16, 1, true), beamMat);
        beamL.rotation.x = -Math.PI / 2;
        beamL.position.set(-0.96, 1.0, 8.5);
        const beamR = new THREE.Mesh(new THREE.ConeGeometry(1.6, 10, 16, 1, true), beamMat);
        beamR.rotation.x = -Math.PI / 2;
        beamR.position.set(0.96, 1.0, 8.5);

        const headLight = new THREE.PointLight(0xFFFBEB, 5.5, 30);
        headLight.position.set(0, 1.3, 4.4);

        for (const [wx, wz] of [[-1.32, 2.2], [1.32, 2.2], [-1.32, -2.8], [1.32, -2.8]]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.32, 16), darkMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(wx, 0.54, wz);
            g.add(wheel);
        }
        g.add(cab, windshield, grille, bumper, cargo, lampL, lampR, beamL, beamR, headLight);
        return g;
    }

    /**
     * 過場實機 3D 角色：巨龍外圍受傷的新手冒險者小隊（具包紮細節與自然揮手動作）
     */
    function buildAdventurerPartyRig(THREE) {
        const grp = new THREE.Group();
        const colors = [0x475569, 0x3F6212, 0x7C2D12];
        const offsets = [[-2.2, 0, 1.3], [0.2, 0, 2.1], [2.3, 0, 1.1]];
        const members = [];
        offsets.forEach(([x, y, z], idx) => {
            const p = new THREE.Group();
            const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.68, 8, 12), new THREE.MeshStandardMaterial({ color: colors[idx], roughness: 0.78 }));
            body.position.y = 0.76;
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), new THREE.MeshStandardMaterial({ color: 0xFDE2C8, roughness: 0.75 }));
            head.position.y = 1.34;
            const bandage = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.03, 6, 14), new THREE.MeshBasicMaterial({ color: 0xFFFFFF }));
            bandage.rotation.x = Math.PI / 2 + 0.18;
            bandage.position.y = 1.40;
            const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.38, 6, 8), new THREE.MeshStandardMaterial({ color: colors[idx], roughness: 0.78 }));
            armR.position.set(-0.28, 1.12, 0.08);
            armR.rotation.z = -0.55;
            p.add(body, head, bandage, armR);
            p.position.set(x, y, z);
            p.rotation.y = Math.atan2(-x, -z);
            p.userData.armR = armR;
            grp.add(p);
            members.push(p);
        });
        grp.userData.members = members;
        return grp;
    }

    /**
     * 建構派蒙式嚮導「狐安」（僅於開啟選單時彈出跟隨在角色肩旁）
     */
    function createHuanGuideMesh(THREE, scene) {
        const g = new THREE.Group();
        const coatMat = new THREE.MeshStandardMaterial({ color: 0xFB923C, roughness: 0.72 });
        const scarfMat = new THREE.MeshStandardMaterial({ color: 0x007AFF, roughness: 0.65 });
        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xFFFBF5, roughness: 0.78 });

        const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), coatMat);
        body.scale.set(0.95, 1.1, 0.9);
        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), whiteMat);
        belly.position.set(0, -0.02, 0.1);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), coatMat);
        head.position.y = 0.34;
        const earGeo = new THREE.ConeGeometry(0.085, 0.24, 8);
        const earL = new THREE.Mesh(earGeo, coatMat);
        earL.position.set(-0.14, 0.58, 0);
        earL.rotation.z = 0.28;
        const earR = new THREE.Mesh(earGeo, coatMat);
        earR.position.set(0.14, 0.58, 0);
        earR.rotation.z = -0.28;
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.048, 8, 18), scarfMat);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 0.16;
        const halo = new THREE.Mesh(
            new THREE.TorusGeometry(0.32, 0.02, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0x93C5FD })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 0.66;

        g.add(body, belly, head, earL, earR, scarf, halo);
        g.visible = false;
        scene.add(g);
        return g;
    }

    MODS.CharacterLoader = {
        CHAR_POOL,
        WEAPON_POOL,
        createPlayerRig,
        createActorModel,
        createHuanGuideMesh,
        buildGlowingDeityRig,
        buildDemonAllyRig,
        buildFallenDragonRig,
        buildIsekaiTruckRig,
        buildAdventurerPartyRig
    };
})(typeof window !== 'undefined' ? window : globalThis);

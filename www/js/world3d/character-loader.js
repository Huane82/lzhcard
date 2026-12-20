/**
 * LZHCard v19.0.0 — 原神級 VRM 標準動漫骨骼角色系統、動畫小狐「狐安」、51 骨九尾妖狐惡魔與高精 NPC 載入器
 * (js/world3d/character-loader.js)
 *
 * 徹底推翻舊版模糊 SF3D 單視角模型與 13 骨僵硬程序扭動：
 *  1. 全部 8 位可操作角色全面升級為標準 VRoid 動漫 VRM 骨骼模型（101–125 骨＋手繪動漫眼眸＋SpringBone 髮絲衣襬物理＋自動眨眼），
 *     搭配「保亮重繪（Luma-Preserving Recolor）」精準重現每位角色的專屬髮色、瞳色與戰衣配色，並保留自訂 .vrm / .glb 熱替換接口。
 *  2. 透過 VrmAnimator (THREE.AnimationMixer + crossFadeTo) 驅動官方 VRMA 待機與真實關鍵幀步態／三段連招／法器施法／拋進裂縫動畫。
 *  3. 小狐「狐安」升級為 51 骨真實動畫 3D 狐狸（huan_fox.glb）＋藍白冒險圍巾與導引光環（徹底淘汰球體圓錐）。
 *  4. 序章赤炎九尾妖狐惡魔升級為 51 骨動畫狐身＋岩漿赤紅光紋＋9 條掛載於真實尾骨的獨立動態白尖烈炎狐尾（會吼叫、撲擊與戰敗倒地！）。
 *  5. 第七幕受傷新手冒險者全面升級為 31 骨動畫裝甲騎士（adventurer_knight.glb）搭配真實 3D 盾牌與長矛；深淵飛龍重調伏地姿態貼合草地。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});
    const ASSET_C = 'assets-3d/characters/';
    const ASSET_V = 'assets-3d/vrm/';
    const ASSET_W = 'assets-3d/weapons/';
    const ASSET_P = 'assets-3d/props/';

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
            vrm: ASSET_V + 'avatar_female_baiying.vrm',
            glb: ASSET_C + 'traveler_female.glb?v=19.0.0',
            targetHeight: 1.66,
            bodyHex: 0xF1F5F9,
            accentHex: 0x38BDF8,
            haloHex: 0xBAE6FD,
            hairHex: 0xCBEBFF,
            palette: {
                hair: ['#5D8FB8', '#B8E0FA', '#F2FAFF'],
                iris: ['#0284C7', '#38BDF8', '#E0F2FE'],
                tops: ['#CBD5E1', '#F8FAFC', '#FFFFFF'],
                bottoms: ['#1E293B', '#334155', '#64748B'],
                shoes: ['#0F172A', '#1E293B', '#38BDF8']
            },
            atkBonus: 1.05,
            speedBonus: 1.05,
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
            vrm: ASSET_V + 'avatar_male_lanyan.vrm',
            glb: ASSET_C + 'traveler_male.glb?v=19.0.0',
            targetHeight: 1.75,
            bodyHex: 0x1E293B,
            accentHex: 0x38BDF8,
            haloHex: 0x38BDF8,
            hairHex: 0x1B2A52,
            palette: {
                hair: ['#0C152E', '#1E3A6E', '#4F77B8'],
                iris: ['#0369A1', '#38BDF8', '#E0F2FE'],
                tops: ['#0F172A', '#1E293B', '#38BDF8'],
                bottoms: ['#090E1A', '#1E293B', '#334155'],
                shoes: ['#0B1120', '#1E293B', '#38BDF8']
            },
            atkBonus: 1.05,
            speedBonus: 1.03,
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
            hasFoxFeatures: true,
            vrm: ASSET_V + 'avatar_female_kika.vrm',
            glb: ASSET_C + 'guren_kika.glb',
            targetHeight: 1.68,
            bodyHex: 0xB91C1C,
            accentHex: 0xFF6A2B,
            haloHex: 0xFDBA74,
            palette: {
                hair: ['#280810', '#5E1320', '#B91C1C'],
                iris: ['#991B1B', '#F97316', '#FEF08A'],
                tops: ['#7F1D1D', '#C81E2B', '#FCA5A5'],
                bottoms: ['#450A0A', '#881337', '#F59E0B'],
                shoes: ['#2C0A12', '#7F1D1D', '#FBBF24']
            },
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
            vrm: ASSET_V + 'avatar_female_baiying.vrm',
            glb: ASSET_C + 'aria_frost.glb',
            targetHeight: 1.68,
            bodyHex: 0xE0F2FE,
            accentHex: 0x38BDF8,
            haloHex: 0x7DD3FC,
            palette: {
                hair: ['#1D4E89', '#7DD3FC', '#F0F9FF'],
                iris: ['#0284C7', '#67E8F9', '#FFFFFF'],
                tops: ['#0C4A6E', '#0284C7', '#E0F2FE'],
                bottoms: ['#082F49', '#0369A1', '#7DD3FC'],
                shoes: ['#0F172A', '#0369A1', '#BAE6FD']
            },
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
            vrm: ASSET_V + 'avatar_male_lanyan.vrm',
            glb: ASSET_C + 'ren_thunder.glb',
            targetHeight: 1.76,
            bodyHex: 0x312E81,
            accentHex: 0xC084FC,
            haloHex: 0xC084FC,
            palette: {
                hair: ['#1E1B4B', '#4C1D95', '#A78BFA'],
                iris: ['#6D28D9', '#C084FC', '#F3E8FF'],
                tops: ['#1E1B4B', '#312E81', '#818CF8'],
                bottoms: ['#0F0E26', '#1E1B4B', '#4338CA'],
                shoes: ['#09091A', '#312E81', '#C084FC']
            },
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
            weaponType: 'catalyst',
            starter: false,
            limited: false,
            vrm: ASSET_V + 'avatar_female_kika.vrm',
            glb: ASSET_C + 'lumina_star.glb',
            targetHeight: 1.67,
            bodyHex: 0xFFFBEB,
            accentHex: 0xFDE047,
            haloHex: 0xFEF08A,
            palette: {
                hair: ['#B45309', '#FCD34D', '#FEFCE8'],
                iris: ['#D97706', '#FDE047', '#FFFFFF'],
                tops: ['#D4B982', '#FEF9C3', '#FFFFFF'],
                bottoms: ['#92400E', '#D97706', '#FDE68A'],
                shoes: ['#78350F', '#B45309', '#FEF08A']
            },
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
            vrm: ASSET_V + 'avatar_male_lanyan.vrm',
            glb: ASSET_C + 'kaito_wind.glb',
            targetHeight: 1.75,
            bodyHex: 0x065F46,
            accentHex: 0x22C55E,
            haloHex: 0x86EFAC,
            palette: {
                hair: ['#064E3B', '#10B981', '#A7F3D0'],
                iris: ['#059669', '#34D399', '#ECFDF5'],
                tops: ['#064E3B', '#047857', '#6EE7B7'],
                bottoms: ['#142822', '#1F3D34', '#34D399'],
                shoes: ['#0B1F19', '#065F46', '#6EE7B7']
            },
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
            weaponType: 'catalyst',
            starter: false,
            limited: false,
            vrm: ASSET_V + 'avatar_female_baiying.vrm',
            glb: ASSET_C + 'mika_flame.glb',
            targetHeight: 1.66,
            bodyHex: 0x7F1D1D,
            accentHex: 0xFF6A2B,
            haloHex: 0xFDBA74,
            palette: {
                hair: ['#7C2D12', '#EA580C', '#FED7AA'],
                iris: ['#C2410C', '#FB923C', '#FEF3C7'],
                tops: ['#7F1D1D', '#DC2626', '#FCA5A5'],
                bottoms: ['#450A0A', '#7F1D1D', '#F97316'],
                shoes: ['#290909', '#991B1B', '#FDBA74']
            },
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

    const recoloredTexCache = new Map();

    function hexToRgb(hex) {
        const s = String(hex || '#FFFFFF').replace('#', '');
        const n = parseInt(s, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    /**
     * 保亮重繪（Luma-Preserving Anime Recolor）：
     * 完整保留 VRoid 原始高解析手繪髮絲、瞳孔高光與布料褶皺明暗，精準映射至目標角色的三階動漫色盤！
     */
    function recolorTextureLuma(THREE, srcTex, rampHex3, cacheKey) {
        if (!srcTex || !srcTex.image || !Array.isArray(rampHex3) || rampHex3.length < 3) return srcTex;
        if (cacheKey && recoloredTexCache.has(cacheKey)) {
            return recoloredTexCache.get(cacheKey);
        }
        try {
            const img = srcTex.image;
            const w = Math.min(1024, img.width || 512);
            const h = Math.min(1024, img.height || 512);
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const d = imgData.data;
            const c0 = hexToRgb(rampHex3[0]);
            const c1 = hexToRgb(rampHex3[1]);
            const c2 = hexToRgb(rampHex3[2]);

            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 8) continue;
                const luma = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
                // 增強暗部線條對比度並平順映射到 [陰影色 → 主色 → 高光色]
                const t = Math.pow(Math.max(0, Math.min(1, luma)), 0.88);
                let r, g, b;
                if (t < 0.52) {
                    const k = t / 0.52;
                    r = c0[0] + (c1[0] - c0[0]) * k;
                    g = c0[1] + (c1[1] - c0[1]) * k;
                    b = c0[2] + (c1[2] - c0[2]) * k;
                } else {
                    const k = (t - 0.52) / 0.48;
                    r = c1[0] + (c2[0] - c1[0]) * k;
                    g = c1[1] + (c2[1] - c1[1]) * k;
                    b = c1[2] + (c2[2] - c1[2]) * k;
                }
                d[i] = Math.min(255, Math.round(r));
                d[i + 1] = Math.min(255, Math.round(g));
                d[i + 2] = Math.min(255, Math.round(b));
            }
            ctx.putImageData(imgData, 0, 0);
            const outTex = new THREE.CanvasTexture(canvas);
            outTex.colorSpace = THREE.SRGBColorSpace;
            outTex.flipY = srcTex.flipY;
            outTex.wrapS = srcTex.wrapS;
            outTex.wrapT = srcTex.wrapT;
            outTex.anisotropy = 8;
            outTex.needsUpdate = true;
            if (cacheKey) recoloredTexCache.set(cacheKey, outTex);
            return outTex;
        } catch (_) {
            return srcTex;
        }
    }

    /**
     * 套用角色專屬動漫 MToon 色彩（臉皮、眼白、睫毛、高光維持 100% 原生手繪精緻質感！）
     */
    function applyVrmCharacterPalette(THREE, vrmScene, ch) {
        if (!vrmScene || !ch || !ch.palette) return;
        const pal = ch.palette;
        const seenMats = new Set();
        vrmScene.traverse((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
                if (!m || seenMats.has(m)) continue;
                seenMats.add(m);
                const n = String(m.name || '').toLowerCase();
                let ramp = null;
                let slotKey = '';
                if (n.includes('hair')) { ramp = pal.hair; slotKey = 'hair'; }
                else if (n.includes('eyeiris')) { ramp = pal.iris; slotKey = 'iris'; }
                else if (n.includes('tops')) { ramp = pal.tops; slotKey = 'tops'; }
                else if (n.includes('bottoms')) { ramp = pal.bottoms; slotKey = 'bottoms'; }
                else if (n.includes('shoes')) { ramp = pal.shoes; slotKey = 'shoes'; }

                if (ramp && m.map) {
                    const key = `${ch.id}_${slotKey}_${m.name}`;
                    m.map = recolorTextureLuma(THREE, m.map, ramp, key);
                    if (m.shadeMultiplyTexture) {
                        m.shadeMultiplyTexture = m.map;
                    }
                    if (m.shadeColorFactor && typeof m.shadeColorFactor.set === 'function') {
                        m.shadeColorFactor.set(ramp[0]);
                    }
                    if (m.parametricRimColorFactor && typeof m.parametricRimColorFactor.set === 'function') {
                        m.parametricRimColorFactor.set(ch.accentHex || 0xBAE6FD);
                        m.parametricRimFresnelPowerFactor = 3.2;
                        m.parametricRimLiftFactor = 0.16;
                    }
                    m.needsUpdate = true;
                } else if (m.parametricRimColorFactor && typeof m.parametricRimColorFactor.set === 'function') {
                    // 皮膚與臉部僅加微弱通透暖光輪廓緣光，零塑膠髒感
                    m.parametricRimColorFactor.set(0xFFF3E6);
                    m.parametricRimFresnelPowerFactor = 4.6;
                    m.parametricRimLiftFactor = 0.08;
                    m.needsUpdate = true;
                }
            }
        });
    }

    /**
     * 打造紅蓮 悸火專屬「烈炎法器（浮游五芒星炎輪＋核心星火）」3D 模型
     */
    function buildCrimsonCatalystMesh(THREE, accentHex = 0xFF6A2B) {
        const g = new THREE.Group();
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xFBBF24, metalness: 0.78, roughness: 0.22, emissive: 0x92400E, emissiveIntensity: 0.35 });
        const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xFFF7ED });
        const flameAuraMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
        const petalMat = new THREE.MeshBasicMaterial({ color: 0xFB7185, transparent: true, opacity: 0.92, side: THREE.DoubleSide });

        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), flameCoreMat);
        const aura = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), flameAuraMat);
        const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.017, 10, 36), goldMat);
        const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.013, 8, 28), flameAuraMat);
        innerRing.rotation.x = Math.PI / 3;
        innerRing.rotation.y = Math.PI / 4;

        const petals = new THREE.Group();
        for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2;
            const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), petalMat);
            p.scale.set(0.65, 1.48, 0.35);
            p.position.set(Math.cos(ang) * 0.29, Math.sin(ang) * 0.29, 0);
            p.rotation.z = ang - Math.PI / 2;
            petals.add(p);
        }
        g.add(core, aura, outerRing, innerRing, petals);
        g.userData = { outerRing, innerRing, petals, core };
        return g;
    }

    /**
     * 為紅蓮 悸火（VRM 動漫標準模型）直接掛載於頭部／腰部真實骨骼上的精緻雙狐耳與多段搖曳蓬鬆雪白尖赤紅狐尾！
     */
    function attachKikaFoxFeaturesToVrm(THREE, vrm) {
        if (!vrm || !vrm.humanoid) return null;
        const headBone = vrm.humanoid.getRawBoneNode('head');
        const hipsBone = vrm.humanoid.getRawBoneNode('hips');
        const furRed = new THREE.MeshStandardMaterial({ color: 0xB91C1C, emissive: 0x450A0A, emissiveIntensity: 0.16, roughness: 0.62 });
        const furDark = new THREE.MeshStandardMaterial({ color: 0x2A0810, roughness: 0.68 });
        const furCream = new THREE.MeshStandardMaterial({ color: 0xFFF7ED, emissive: 0xFED7AA, emissiveIntensity: 0.12, roughness: 0.58 });
        const goldBell = new THREE.MeshStandardMaterial({ color: 0xFBBF24, metalness: 0.8, roughness: 0.22 });

        if (headBone) {
            const earsGrp = new THREE.Group();
            earsGrp.position.set(0, 0.145, 0.01);
            for (const sx of [-1, 1]) {
                const ear = new THREE.Group();
                const outer = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.175, 10), furRed);
                outer.scale.set(0.85, 1.0, 0.52);
                const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.068, 8), furDark);
                tip.position.y = 0.072;
                const inner = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.115, 8), furCream);
                inner.scale.set(0.85, 1.0, 0.42);
                inner.position.set(0, -0.012, 0.016);
                ear.add(outer, tip, inner);
                ear.position.set(sx * 0.088, 0.065, 0);
                ear.rotation.z = sx * -0.34;
                ear.rotation.x = 0.12;
                earsGrp.add(ear);
            }
            headBone.add(earsGrp);
        }

        const tailSegs = [];
        if (hipsBone) {
            const tailRoot = new THREE.Group();
            // VRM 0.x 經 rotateVRM0 後，局部後方為 -Z
            tailRoot.position.set(0, 0.04, -0.10);
            const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), goldBell);
            bell.position.set(0, 0.02, -0.04);
            tailRoot.add(bell);

            let parentNode = tailRoot;
            const segSpecs = [
                { r: 0.078, len: 0.26, mat: furRed },
                { r: 0.115, len: 0.30, mat: furRed },
                { r: 0.132, len: 0.32, mat: furRed },
                { r: 0.105, len: 0.30, mat: furCream, cone: true }
            ];
            segSpecs.forEach((sp, i) => {
                const piv = new THREE.Group();
                piv.position.set(0, i === 0 ? 0 : 0.12, i === 0 ? -0.05 : -0.22);
                const mesh = sp.cone
                    ? new THREE.Mesh(new THREE.ConeGeometry(sp.r, sp.len, 12), sp.mat)
                    : new THREE.Mesh(new THREE.CapsuleGeometry(sp.r, sp.len * 0.55, 8, 12), sp.mat);
                mesh.rotation.x = -Math.PI * 0.34;
                mesh.position.set(0, 0.06, -sp.len * 0.38);
                piv.add(mesh);
                parentNode.add(piv);
                parentNode = piv;
                tailSegs.push(piv);
            });
            hipsBone.add(tailRoot);
        }

        return {
            updateFoxTail: (tSec, moveSpd = 0) => {
                const freq = 2.6 + Math.min(4.2, moveSpd * 0.45);
                const amp = 0.14 + Math.min(0.16, moveSpd * 0.015);
                tailSegs.forEach((seg, idx) => {
                    seg.rotation.y = Math.sin(tSec * freq - idx * 0.65) * amp * (1 + idx * 0.25);
                    seg.rotation.x = Math.cos(tSec * freq * 0.5 - idx * 0.5) * 0.06;
                });
            }
        };
    }

    function computeSafeBox3(THREE, obj) {
        const box = new THREE.Box3().setFromObject(obj);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        if (Number.isFinite(sz.y) && sz.y > 0.001 && Number.isFinite(box.min.y)) {
            return { box, size: sz };
        }
        const fb = new THREE.Box3(new THREE.Vector3(-0.35, 0, -0.35), new THREE.Vector3(0.35, 1.68, 0.35));
        return { box: fb, size: new THREE.Vector3(0.7, 1.68, 0.7) };
    }

    /**
     * 核心角色視覺載入：優先載入 VRM 標準動漫模型（101-125 骨＋MToon＋SpringBone＋VrmAnimator）；
     * 若日後使用者放入自訂 GLB 或網路離線則無縫降級至既有 GLB 確保零中斷。
     */
    async function loadCharacterVrmOrGlb(engine, ch) {
        const { THREE } = engine;
        if (ch.vrm && typeof engine.loadVrmInstance === 'function') {
            try {
                const res = await engine.loadVrmInstance(ch.vrm);
                if (res && res.vrm && res.scene) {
                    const m = res.scene;
                    applyVrmCharacterPalette(THREE, m, ch);
                    m.updateMatrixWorld(true);
                    const { size: sz0 } = computeSafeBox3(THREE, m);
                    const scale = (ch.targetHeight || 1.68) / Math.max(0.01, sz0.y);
                    m.scale.multiplyScalar(scale);
                    m.updateMatrixWorld(true);
                    const { box: b1 } = computeSafeBox3(THREE, m);
                    const ctr = new THREE.Vector3();
                    b1.getCenter(ctr);
                    m.position.set(-ctr.x, -b1.min.y, -ctr.z);

                    const foxFx = ch.hasFoxFeatures ? attachKikaFoxFeaturesToVrm(THREE, res.vrm) : null;
                    const animator = MODS.VrmAnimator
                        ? await MODS.VrmAnimator.createVrmAnimator(engine, res.vrm, { initialState: 'idle' })
                        : null;

                    return {
                        modelRoot: m,
                        vrm: res.vrm,
                        animator,
                        foxFx,
                        animations: []
                    };
                }
            } catch (err) {
                console.warn('[World3D] VRM load fallback to GLB for', ch.id, err?.message || err);
            }
        }

        // 備援：既有 GLB 模型
        const charRes = await engine.loadGlbCached(ch.glb).catch(() => null);
        if (charRes && charRes.scene) {
            const m = charRes.scene;
            m.updateMatrixWorld(true);
            const { size: sz0 } = computeSafeBox3(THREE, m);
            const scale = (ch.targetHeight || 1.68) / Math.max(0.01, sz0.y);
            m.scale.multiplyScalar(scale);
            m.updateMatrixWorld(true);
            const { box: b1 } = computeSafeBox3(THREE, m);
            const ctr = new THREE.Vector3();
            b1.getCenter(ctr);
            m.position.set(-ctr.x, -b1.min.y, -ctr.z);
            return { modelRoot: m, vrm: null, animator: null, foxFx: null, animations: charRes.animations || [] };
        }

        // 最後保底安全節點
        const fallback = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.0, 8, 12), new THREE.MeshStandardMaterial({ color: ch.bodyHex || 0x38BDF8 }));
        body.position.y = 0.85;
        fallback.add(body);
        return { modelRoot: fallback, vrm: null, animator: null, foxFx: null, animations: [] };
    }

    async function loadWeaponMesh(engine, wp) {
        const { THREE, loadGlbCached } = engine;
        if (!wp || !wp.glb) {
            return buildCrimsonCatalystMesh(THREE, wp?.colorHex || 0xFF6A2B);
        }
        try {
            const gltf = await loadGlbCached(wp.glb);
            const obj = gltf.scene;
            obj.updateMatrixWorld(true);
            const { size } = computeSafeBox3(THREE, obj);
            const maxDim = Math.max(0.001, size.x, size.y, size.z);
            const targetLen = wp.targetLen || 1.15;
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
                        c.material.emissiveIntensity = Math.max(c.material.emissiveIntensity || 0, 0.16);
                    }
                }
            });
            return obj;
        } catch (_) {
            const g = new THREE.Group();
            const blade = new THREE.Mesh(
                new THREE.BoxGeometry(0.06, 1.12, 0.025),
                new THREE.MeshStandardMaterial({ color: wp.colorHex || 0xE2E8F0, metalness: 0.65, roughness: 0.22 })
            );
            blade.position.y = 0.56;
            g.add(blade);
            return g;
        }
    }

    /**
     * 建立可操作主角控制器（大世界探索、戰鬥、序章巨龍腹中實機互動共用）
     */
    async function createPlayerRig(engine, ch, wp) {
        const { THREE, scene } = engine;
        const playerGroup = new THREE.Group();
        const visualPivot = new THREE.Group();
        playerGroup.add(visualPivot);

        const footRing = new THREE.Mesh(
            new THREE.RingGeometry(0.36, 0.41, 32),
            new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
        );
        footRing.rotation.x = -Math.PI / 2;
        footRing.position.y = 0.03;
        playerGroup.add(footRing);

        const invulnRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.66, 36),
            new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
        );
        invulnRing.rotation.x = -Math.PI / 2;
        invulnRing.position.y = 0.06;
        playerGroup.add(invulnRing);

        // 柔和臉部補光（確保陰影面依舊通透明亮）
        const faceFill = new THREE.PointLight(0xFFF6F0, 0.45, 4.0);
        faceFill.position.set(0, 1.48, 1.15);
        playerGroup.add(faceFill);

        const isCatalyst = ch.weaponType === 'catalyst' || ch.customRig === 'guren_kika';
        let weaponPivot = new THREE.Group();
        let handWeaponSlot = null;
        let backWeaponSlot = null;
        let weaponMesh = null;
        let forceHoldWeapon = false;
        let combatHoldTimer = 0;
        let weaponInHand = false;
        let weaponVisibleFlag = true;
        const activeVfx = [];
        const afterimages = [];
        let lastAfterimageMs = 0;
        let pickupAnimTimer = 0;
        let lastComboPlayed = 0;

        // 建立柔邊新月劍氣漸層透明貼圖（告別硬邊平面扇形）
        const slashTexCanvas = document.createElement('canvas');
        slashTexCanvas.width = 256; slashTexCanvas.height = 64;
        const stCtx = slashTexCanvas.getContext('2d');
        const stGrad = stCtx.createLinearGradient(0, 0, 256, 0);
        stGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
        stGrad.addColorStop(0.28, 'rgba(255,255,255,0.65)');
        stGrad.addColorStop(0.75, 'rgba(255,255,255,1)');
        stGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
        stCtx.fillStyle = stGrad;
        stCtx.fillRect(0, 0, 256, 64);
        const stMask = stCtx.createLinearGradient(0, 0, 0, 64);
        stMask.addColorStop(0, 'rgba(0,0,0,0)');
        stMask.addColorStop(0.45, 'rgba(0,0,0,1)');
        stMask.addColorStop(0.88, 'rgba(0,0,0,1)');
        stMask.addColorStop(1, 'rgba(0,0,0,0)');
        stCtx.globalCompositeOperation = 'destination-in';
        stCtx.fillStyle = stMask;
        stCtx.fillRect(0, 0, 256, 64);
        const slashCrescentTex = new THREE.CanvasTexture(slashTexCanvas);

        const [visualRes, wpObj] = await Promise.all([
            loadCharacterVrmOrGlb(engine, ch),
            loadWeaponMesh(engine, wp)
        ]);

        const modelRoot = visualRes.modelRoot;
        const vrm = visualRes.vrm;
        const animator = visualRes.animator;
        const foxFx = visualRes.foxFx;
        visualPivot.add(modelRoot);

        const syncWeaponMount = (shouldHoldInHand) => {
            if (isCatalyst || !weaponMesh) return;
            weaponInHand = Boolean(shouldHoldInHand);
            if (handWeaponSlot && backWeaponSlot) {
                const targetSlot = weaponInHand ? handWeaponSlot : backWeaponSlot;
                if (weaponMesh.parent !== targetSlot) {
                    targetSlot.add(weaponMesh);
                }
                handWeaponSlot.visible = weaponVisibleFlag && weaponInHand;
                backWeaponSlot.visible = weaponVisibleFlag && !weaponInHand;
            } else if (weaponPivot) {
                weaponPivot.visible = weaponVisibleFlag;
            }
        };

        // 掛載武器：法器角色採浮游烈炎法輪；劍士角色採原神雙掛槽（平時斜背於背部，出招時瞬切至右手掌握劍！）
        const attachWeapon = (obj) => {
            if (weaponMesh && weaponMesh.parent) weaponMesh.parent.remove(weaponMesh);
            if (isCatalyst) {
                weaponMesh = buildCrimsonCatalystMesh(THREE, ch.accentHex || 0xFF6A2B);
                weaponPivot = new THREE.Group();
                weaponPivot.position.set(-0.48, 1.18, 0.34);
                weaponPivot.add(weaponMesh);
                visualPivot.add(weaponPivot);
                return;
            }
            weaponMesh = obj;
            const rightHandBone = vrm && vrm.humanoid ? vrm.humanoid.getRawBoneNode('rightHand') : null;
            const chestBone = vrm && vrm.humanoid ? (vrm.humanoid.getRawBoneNode('upperChest') || vrm.humanoid.getRawBoneNode('chest')) : null;
            if (rightHandBone) {
                handWeaponSlot = new THREE.Group();
                // VRM 0.x 右手掌心座標：+X 沿手指方向，-Z 為正前方，-Y 為掌心朝下
                handWeaponSlot.position.set(0.06, -0.025, -0.01);
                handWeaponSlot.rotation.set(-Math.PI * 0.46, 0.08, -0.10);
                rightHandBone.add(handWeaponSlot);

                if (chestBone) {
                    backWeaponSlot = new THREE.Group();
                    // VRM 0.x 胸骨局部後方為 +Z：劍柄位於右肩上方、劍身斜掛背部
                    backWeaponSlot.position.set(0.06, 0.24, 0.16);
                    backWeaponSlot.rotation.set(0.10, 0, -2.56);
                    chestBone.add(backWeaponSlot);
                } else {
                    backWeaponSlot = handWeaponSlot;
                }
                weaponPivot = handWeaponSlot;
                syncWeaponMount(forceHoldWeapon);
            } else {
                weaponPivot = new THREE.Group();
                weaponPivot.position.set(0.46, 1.05, 0.16);
                weaponPivot.rotation.set(0.32, 0, -0.25);
                weaponPivot.add(weaponMesh);
                visualPivot.add(weaponPivot);
            }
        };
        attachWeapon(wpObj);

        function spawnSlashArc(comboStep, accentHex) {
            if (isCatalyst) {
                const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), playerGroup.rotation.y);
                const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), playerGroup.rotation.y);
                const count = comboStep === 3 ? 3 : 1;
                for (let i = 0; i < count; i++) {
                    const spread = count === 3 ? (i - 1) * 0.34 : (comboStep === 2 ? -0.14 : 0.14);
                    const orbGrp = new THREE.Group();
                    const cMat = new THREE.MeshBasicMaterial({ color: 0xFFF7ED, transparent: true, opacity: 0.95 });
                    const gMat = new THREE.MeshBasicMaterial({ color: accentHex || 0xFF6A2B, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending });
                    orbGrp.add(
                        new THREE.Mesh(new THREE.SphereGeometry(comboStep === 3 ? 0.22 : 0.16, 12, 10), cMat),
                        new THREE.Mesh(new THREE.SphereGeometry(comboStep === 3 ? 0.38 : 0.28, 12, 10), gMat)
                    );
                    orbGrp.position.copy(playerGroup.position).addScaledVector(forward, 0.75).addScaledVector(right, spread);
                    orbGrp.position.y += 1.18;
                    scene.add(orbGrp);
                    const vel = forward.clone().addScaledVector(right, spread * 0.42).normalize().multiplyScalar(17.5);
                    activeVfx.push({ mesh: orbGrp, mats: [cMat, gMat], age: 0, life: 0.46, velocity: vel, spinSpeed: 8.5 });
                }
                return;
            }
            const innerR = comboStep === 3 ? 1.18 : 1.02;
            const outerR = comboStep === 3 ? 2.48 : 2.10;
            const arcSpan = comboStep === 3 ? Math.PI * 1.55 : Math.PI * 1.08;
            const geo = new THREE.RingGeometry(innerR, outerR, 32, 1, -arcSpan / 2, arcSpan);
            const coreMat = new THREE.MeshBasicMaterial({ map: slashCrescentTex, color: 0xFFFFFF, transparent: true, opacity: 0.90, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
            const glowMat = new THREE.MeshBasicMaterial({ map: slashCrescentTex, color: accentHex || 0x38BDF8, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
            const grp = new THREE.Group();
            const m1 = new THREE.Mesh(geo, coreMat);
            const m2 = new THREE.Mesh(geo, glowMat);
            m2.scale.setScalar(1.08);
            grp.add(m1, m2);

            const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), playerGroup.rotation.y);
            grp.position.copy(playerGroup.position).addScaledVector(forward, 0.58);
            grp.position.y += 1.06;
            grp.rotation.y = playerGroup.rotation.y;
            grp.rotation.order = 'YXZ';
            if (comboStep === 1) { grp.rotation.x = Math.PI / 2 - 0.25; grp.rotation.z = 0.28; }
            else if (comboStep === 2) { grp.rotation.x = Math.PI / 2 + 0.32; grp.rotation.z = -0.36; }
            else { grp.rotation.x = Math.PI / 2; }

            scene.add(grp);
            activeVfx.push({ mesh: grp, mats: [coreMat, glowMat], age: 0, life: comboStep === 3 ? 0.34 : 0.24, spinSpeed: comboStep === 2 ? -10.5 : 11.2 });
        }

        function spawnSkillBurst(accentHex) {
            const grp = new THREE.Group();
            const ringMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
            const glowMat = new THREE.MeshBasicMaterial({ color: accentHex || 0x38BDF8, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
            const r1 = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.92, 40), ringMat);
            r1.rotation.x = -Math.PI / 2;
            const r2 = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.85, 36), glowMat);
            r2.rotation.x = -Math.PI / 2;
            r2.position.y = 0.15;
            grp.add(r1, r2);
            grp.position.copy(playerGroup.position);
            grp.position.y += 0.25;
            scene.add(grp);
            activeVfx.push({ mesh: grp, mats: [ringMat, glowMat], age: 0, life: 0.48, expandSpeed: 8.6, spinSpeed: 6.0 });
        }

        function spawnAfterimage() {
            const ghostMat = new THREE.MeshBasicMaterial({ color: ch.accentHex || 0x38BDF8, transparent: true, opacity: 0.36, depthWrite: false, blending: THREE.AdditiveBlending });
            const ghost = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.02, 6, 10), ghostMat);
            ghost.position.copy(playerGroup.position);
            ghost.position.y += 0.85;
            ghost.rotation.y = playerGroup.rotation.y;
            scene.add(ghost);
            afterimages.push({ mesh: ghost, mat: ghostMat, age: 0, life: 0.26 });
        }

        function triggerPickupAnim() {
            pickupAnimTimer = 0.34;
            if (animator) animator.play('pickup', 0.08, 1.15, true);
        }

        function updateAnimation(dt, nowMs, state) {
            const tSec = nowMs / 1000;
            const {
                horizSpeed = 0,
                speed = 0,
                vy = 0,
                isDashing = false,
                isInvuln = false,
                isGrounded = true,
                isClimbing = false,
                isStumbling = false,
                attackTimer = 0,
                attackDuration = 0,
                comboStep = 1,
                skillTimer = 0,
                turnDelta = 0
            } = state || {};

            const moveSpd = Math.max(horizSpeed, speed);
            pickupAnimTimer = Math.max(0, pickupAnimTimer - dt);
            if (attackTimer > 0 || skillTimer > 0) {
                combatHoldTimer = 3.2;
            } else {
                combatHoldTimer = Math.max(0, combatHoldTimer - dt);
            }
            const wantInHand = forceHoldWeapon || combatHoldTimer > 0;
            if (!isCatalyst && wantInHand !== weaponInHand) {
                syncWeaponMount(wantInHand);
            }

            for (let i = activeVfx.length - 1; i >= 0; i--) {
                const v = activeVfx[i];
                v.age += dt;
                const k = v.age / v.life;
                if (k >= 1) {
                    scene.remove(v.mesh);
                    activeVfx.splice(i, 1);
                    continue;
                }
                if (v.velocity) v.mesh.position.addScaledVector(v.velocity, dt);
                if (v.expandSpeed) v.mesh.scale.setScalar(1 + k * v.expandSpeed * 0.55);
                if (v.spinSpeed) v.mesh.rotation.z += dt * v.spinSpeed;
                for (const m of v.mats) m.opacity = Math.max(0, (1 - k) * 0.9);
            }
            for (let i = afterimages.length - 1; i >= 0; i--) {
                const a = afterimages[i];
                a.age += dt;
                if (a.age >= a.life) {
                    scene.remove(a.mesh);
                    a.mesh.geometry.dispose();
                    a.mat.dispose();
                    afterimages.splice(i, 1);
                    continue;
                }
                a.mat.opacity = 0.36 * (1 - a.age / a.life);
            }

            if (isInvuln) {
                invulnRing.material.opacity = 0.58;
                invulnRing.rotation.z = tSec * 12;
                if (isDashing && nowMs - lastAfterimageMs > 60) {
                    lastAfterimageMs = nowMs;
                    spawnAfterimage();
                }
            } else {
                invulnRing.material.opacity = 0;
            }

            // 輕微物理傾側感（保留視覺重量感，不再用它替代真實骨骼動作！）
            const targetRoll = Math.max(-0.14, Math.min(0.14, (turnDelta || 0) * 1.1));
            const blend = 1 - Math.exp(-14 * dt);
            visualPivot.rotation.z += (targetRoll - visualPivot.rotation.z) * blend;
            visualPivot.rotation.x += (0 - visualPivot.rotation.x) * blend;
            visualPivot.rotation.y += (0 - visualPivot.rotation.y) * blend;

            // 法器浮游動畫
            if (isCatalyst && weaponPivot) {
                const ud = weaponMesh && weaponMesh.userData ? weaponMesh.userData : null;
                if (ud?.outerRing) ud.outerRing.rotation.z = tSec * (attackTimer > 0 ? 7.8 : 1.5);
                if (ud?.innerRing) { ud.innerRing.rotation.x = tSec * 2.1; ud.innerRing.rotation.y = tSec * 1.4; }
                if (ud?.petals) ud.petals.rotation.z = -tSec * (attackTimer > 0 ? 9.5 : 2.2);
                if (attackTimer > 0 && attackDuration > 0) {
                    const p = 1 - Math.min(1, attackTimer / attackDuration);
                    weaponPivot.position.set(-0.24 + Math.sin(p * Math.PI) * 0.28, 1.24 + Math.sin(p * Math.PI) * 0.14, 0.72);
                    weaponPivot.scale.setScalar(1.05 + Math.sin(p * Math.PI) * 0.36);
                } else {
                    weaponPivot.position.set(-0.48, 1.18 + Math.sin(tSec * 2.5) * 0.055, 0.34);
                    weaponPivot.scale.setScalar(0.92);
                }
            }

            // 驅動 100% 真實 VRM 骨骼動作狀態機！
            if (animator) {
                if (isStumbling) {
                    animator.play('stumble', 0.1, 1.1);
                    animator.setExpression('surprised');
                } else if (skillTimer > 0) {
                    animator.play('skill', 0.08, 1.15);
                    animator.setExpression('angry');
                } else if (attackTimer > 0 && attackDuration > 0) {
                    const stName = isCatalyst ? 'catalyst' : (`attack${Math.max(1, Math.min(3, comboStep))}`);
                    const shouldRestart = lastComboPlayed !== comboStep;
                    lastComboPlayed = comboStep;
                    animator.play(stName, 0.07, 1.15, shouldRestart);
                    animator.setExpression('angry');
                } else {
                    lastComboPlayed = 0;
                    if (isClimbing) {
                        animator.play('climb', 0.12, moveSpd > 0.3 ? 1.1 : 0.05);
                        animator.setExpression('neutral');
                    } else if (isDashing) {
                        animator.play('dash', 0.08, 1.2);
                        animator.setExpression('angry');
                    } else if (!isGrounded) {
                        animator.play('jump', 0.1, vy > 0 ? 1.0 : 0.75);
                        animator.setExpression('neutral');
                    } else if (pickupAnimTimer > 0) {
                        animator.play('pickup', 0.08, 1.1);
                    } else if (moveSpd > 5.2) {
                        animator.play('run', 0.12, Math.min(1.5, moveSpd / 6.5));
                        animator.setExpression('neutral');
                    } else if (moveSpd > 0.35) {
                        animator.play('walk', 0.14, Math.min(1.35, Math.max(0.75, moveSpd / 3.2)));
                        animator.setExpression('neutral');
                    } else {
                        animator.play('idle', 0.18, 1.0);
                        animator.setExpression('relaxed');
                    }
                }
                animator.update(dt);
            }

            if (foxFx && typeof foxFx.updateFoxTail === 'function') {
                foxFx.updateFoxTail(tSec, moveSpd);
            }
        }

        function setWeaponVisible(visible) {
            weaponVisibleFlag = Boolean(visible);
            if (isCatalyst) {
                if (weaponPivot) weaponPivot.visible = weaponVisibleFlag;
            } else {
                syncWeaponMount(forceHoldWeapon || combatHoldTimer > 0);
            }
        }

        function setForceHoldWeapon(hold) {
            forceHoldWeapon = Boolean(hold);
            syncWeaponMount(forceHoldWeapon || combatHoldTimer > 0);
        }

        function dispose() {
            try { slashCrescentTex.dispose(); } catch (_) {}
            for (const v of activeVfx) scene.remove(v.mesh);
            for (const a of afterimages) {
                scene.remove(a.mesh);
                if (a.mesh.geometry) a.mesh.geometry.dispose();
                if (a.mat) a.mat.dispose();
            }
            activeVfx.length = 0;
            afterimages.length = 0;
        }

        return {
            playerGroup,
            visualPivot,
            vrm,
            animator,
            updateAnimation,
            spawnSlashArc,
            spawnSkillBurst,
            spawnAfterimage,
            setWeaponVisible,
            setForceHoldWeapon,
            triggerPickupAnim,
            hasMixer: () => Boolean(animator),
            getBoneNames: () => (vrm && vrm.humanoid ? Object.keys(vrm.humanoid.humanBones || {}) : []),
            dispose
        };
    }

    /**
     * 獨立角色模型載入器（供過場實機 3D 動畫、原神角色詳情頁與 4 人隊伍展示台共用！）
     */
    async function createActorModel(engine, ch) {
        const { THREE } = engine;
        const root = new THREE.Group();
        const visualRes = await loadCharacterVrmOrGlb(engine, ch);
        const m = visualRes.modelRoot;
        const vrm = visualRes.vrm;
        const animator = visualRes.animator;
        const foxFx = visualRes.foxFx;
        root.add(m);

        // 法器角色展示台亦配掛浮游旋轉烈炎法輪
        let showcaseCatalyst = null;
        if (ch.weaponType === 'catalyst' || ch.customRig === 'guren_kika') {
            showcaseCatalyst = buildCrimsonCatalystMesh(THREE, ch.accentHex || 0xFF6A2B);
            showcaseCatalyst.position.set(-0.48, 1.15, 0.34);
            root.add(showcaseCatalyst);
        }

        const playState = (stateName, fadeSec = 0.14, timeScale = 1.0, forceRestart = false) => {
            if (animator) animator.play(stateName, fadeSec, timeScale, forceRestart);
        };
        const setExpression = (expr) => {
            if (animator) animator.setExpression(expr);
        };

        const updateVisuals = (tSec, dt) => {
            if (animator) animator.update(dt || 0.016);
            if (foxFx) foxFx.updateFoxTail(tSec, 0.5);
            if (showcaseCatalyst && showcaseCatalyst.userData) {
                showcaseCatalyst.position.y = 1.15 + Math.sin(tSec * 2.4) * 0.05;
                if (showcaseCatalyst.userData.outerRing) showcaseCatalyst.userData.outerRing.rotation.z = tSec * 1.5;
                if (showcaseCatalyst.userData.innerRing) showcaseCatalyst.userData.innerRing.rotation.x = tSec * 2.0;
                if (showcaseCatalyst.userData.petals) showcaseCatalyst.userData.petals.rotation.z = -tSec * 2.2;
            }
        };

        const updateIdle = (tSec, dt = 0.016) => {
            if (animator && animator.getCurrentState() !== 'idle') animator.play('idle', 0.18, 1.0);
            updateVisuals(tSec, dt);
        };

        const updateCombatStance = (tSec, dt = 0.016) => {
            if (animator && animator.getCurrentState() !== 'combatReady') {
                animator.play('combatReady', 0.16, 1.0);
                animator.setExpression('angry');
            }
            updateVisuals(tSec, dt);
        };

        return {
            group: root,
            model: m,
            vrm,
            animator,
            bones: {},
            mixer: animator ? animator.mixer : null,
            playState,
            setExpression,
            updateIdle,
            updateCombatStance,
            updateFrame: updateVisuals
        };
    }

    /**
     * 過場實機 3D 角色：全身發光、看不清面容的天界神明（多層聖環與神聖威壓光柱）
     */
    function buildGlowingDeityRig(THREE) {
        const g = new THREE.Group();
        const coreMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
        const glowMat = new THREE.MeshBasicMaterial({ color: 0xFFF3C4, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xFDE68A, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

        const robe = new THREE.Mesh(new THREE.ConeGeometry(1.02, 2.95, 28), coreMat);
        robe.position.y = 1.48;
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.44, 0.92, 12, 20), coreMat);
        torso.position.y = 2.48;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 18), coreMat);
        head.position.y = 3.34;
        const auraSphere = new THREE.Mesh(new THREE.SphereGeometry(1.85, 22, 18), glowMat);
        auraSphere.position.y = 2.45;

        const armR = new THREE.Group();
        armR.position.set(0.56, 2.82, 0.1);
        const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.80, 8, 12), coreMat);
        armRMesh.position.set(0.36, -0.25, 0.12);
        armRMesh.rotation.z = -0.85;
        armR.add(armRMesh);

        const armL = new THREE.Group();
        armL.position.set(-0.56, 2.82, 0.1);
        const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.80, 8, 12), coreMat);
        armLMesh.position.set(-0.36, -0.25, 0.08);
        armLMesh.rotation.z = 0.72;
        armL.add(armLMesh);

        const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.052, 12, 56), ringMat);
        haloOuter.position.set(0, 3.22, -0.35);
        const haloInner = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.036, 10, 40), ringMat);
        haloInner.position.set(0, 3.22, -0.30);

        const light = new THREE.PointLight(0xFFF6D6, 5.2, 28);
        light.position.set(0, 2.9, 1.4);

        g.add(robe, torso, head, auraSphere, armR, armL, haloOuter, haloInner, light);
        g.userData = { armR, armL, haloOuter, haloInner, auraSphere };
        return g;
    }

    /**
     * 序章高精度「51 骨動畫赤炎九尾妖狐（惡魔）」：
     * 採用真實 51 骨動畫狐狸骨架（huan_fox.glb）重繪赤黑岩漿皮毛＋額心金印＋
     * 9 條獨立掛載於狐狸尾部骨骼、由赤紅漸層至雪白尖端的立體動態烈炎狐尾，
     * 完整播放真實骨骼 Idle / Attack / Gallop / Death 動畫！
     */
    async function createDemonAllyActor(engine) {
        const { THREE } = engine;
        try {
            const res = await engine.loadGlbCached(ASSET_C + 'huan_fox.glb');
            if (res && res.scene) {
                const wrap = new THREE.Group();
                const foxModel = res.scene;
                foxModel.updateMatrixWorld(true);
                const box0 = new THREE.Box3().setFromObject(foxModel);
                const sz0 = new THREE.Vector3();
                box0.getSize(sz0);
                const scale = 1.95 / Math.max(0.01, sz0.y);
                foxModel.scale.multiplyScalar(scale);
                foxModel.updateMatrixWorld(true);
                const box1 = new THREE.Box3().setFromObject(foxModel);
                const c1 = new THREE.Vector3();
                box1.getCenter(c1);
                foxModel.position.set(-c1.x, -box1.min.y, -c1.z);

                // 重繪為威嚴「赤炎妖狐（悸火全盛型態伏筆）」高質感材質
                let tailAttachBone = null;
                let headAttachBone = null;
                foxModel.traverse((o) => {
                    if (o.isBone) {
                        const bn = String(o.name || '').toLowerCase();
                        if (!tailAttachBone && (bn.includes('tail') || bn.includes('hips') || bn.includes('spine'))) {
                            if (bn.includes('tail')) tailAttachBone = o;
                        }
                        if (!headAttachBone && bn.includes('head')) headAttachBone = o;
                    }
                    if (!o.isMesh) return;
                    o.castShadow = true;
                    o.receiveShadow = true;
                    if (o.isSkinnedMesh) o.frustumCulled = false;
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    const nextMats = mats.map((orig) => {
                        const m = orig ? orig.clone() : new THREE.MeshStandardMaterial();
                        const mn = String(m.name || '').toLowerCase();
                        if (mn.includes('eyes')) {
                            m.color.setHex(0xFDE047);
                            m.emissive = new THREE.Color(0xF59E0B);
                            m.emissiveIntensity = 1.4;
                        } else if (mn.includes('light')) {
                            // 雪白胸襟與耳內毛
                            m.color.setHex(0xFFF7ED);
                            m.emissive = new THREE.Color(0x7C2D12);
                            m.emissiveIntensity = 0.14;
                            m.roughness = 0.62;
                        } else if (mn.includes('black') || mn.includes('grey')) {
                            // 曜黑爪尖與耳尖
                            m.color.setHex(0x240710);
                            m.emissive = new THREE.Color(0x450A0A);
                            m.emissiveIntensity = 0.22;
                            m.roughness = 0.55;
                        } else {
                            // 深緋紅魔炎毛皮
                            m.color.setHex(0xB91C1C);
                            m.emissive = new THREE.Color(0x7F1D1D);
                            m.emissiveIntensity = 0.34;
                            m.roughness = 0.56;
                        }
                        return m;
                    });
                    o.material = Array.isArray(o.material) ? nextMats : nextMats[0];
                });

                // 額心金色神紋（悸火神力伏筆）
                if (headAttachBone) {
                    const seal = new THREE.Mesh(
                        new THREE.OctahedronGeometry(0.11, 0),
                        new THREE.MeshBasicMaterial({ color: 0xFDE047 })
                    );
                    seal.scale.set(0.65, 1.35, 0.35);
                    seal.position.set(0, 0.22, 0.28);
                    headAttachBone.add(seal);
                }

                // 9 條寬闊扇形綻放的流暢立體赤炎白尖狐尾（孔雀開屏式九尾神獸輪廓，不再直立擠成一束！）
                const tailsGrp = new THREE.Group();
                tailsGrp.position.set(0, 1.06, -0.82);
                const furRed = new THREE.MeshStandardMaterial({ color: 0xDC2626, emissive: 0x7F1D1D, emissiveIntensity: 0.36, roughness: 0.50 });
                const furIvory = new THREE.MeshStandardMaterial({ color: 0xFFF7ED, emissive: 0xFDBA74, emissiveIntensity: 0.44, roughness: 0.42 });
                const wispMat = new THREE.MeshBasicMaterial({ color: 0xFF6A2B, transparent: true, opacity: 0.84, blending: THREE.AdditiveBlending, depthWrite: false });

                const tails = [];
                for (let i = 0; i < 9; i++) {
                    const norm = (i - 4) / 4; // -1 .. +1
                    const absN = Math.abs(norm);
                    const piv = new THREE.Group();
                    // 寬幅對稱展開（±72° 橫向扇面＋優雅後仰弧度）
                    const baseRx = -0.34 - (1 - absN) * 0.22;
                    const baseRy = norm * 0.42;
                    const baseRz = -norm * 1.18;
                    piv.rotation.set(baseRx, baseRy, baseRz);
                    const lenScale = 0.88 + (1 - absN) * 0.22;
                    piv.scale.setScalar(lenScale);

                    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.72, 8, 12), furRed);
                    seg1.position.set(0, 0.42, -0.16);
                    seg1.rotation.x = -0.26;
                    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.90, 8, 12), furRed);
                    seg2.position.set(0, 1.12, -0.44);
                    seg2.rotation.x = -0.32;
                    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.74, 12), furIvory);
                    tip.position.set(0, 1.84, -0.66);
                    tip.rotation.x = -0.18;
                    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), wispMat);
                    wisp.position.set(0, 2.24, -0.72);

                    piv.add(seg1, seg2, tip, wisp);
                    tailsGrp.add(piv);
                    tails.push({ piv, baseRx, baseRy, baseRz, idx: i });
                }

                // 地面赤炎神紋光環＋9 顆環繞星火
                const emberRing = new THREE.Mesh(
                    new THREE.TorusGeometry(1.65, 0.042, 10, 42),
                    new THREE.MeshBasicMaterial({ color: 0xFF6A2B, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending })
                );
                emberRing.rotation.x = Math.PI / 2;
                emberRing.position.y = 0.06;

                const demonGlow = new THREE.PointLight(0xFF5A1F, 3.6, 14);
                demonGlow.position.set(0, 1.6, 0.6);

                wrap.add(foxModel, tailsGrp, emberRing, demonGlow);

                // 啟動真實 51 骨狐狸骨骼動畫機（Idle / Attack / Gallop / Death）
                const mixer = new THREE.AnimationMixer(foxModel);
                const clipMap = {};
                for (const c of (res.animations || [])) {
                    const low = String(c.name || '').toLowerCase();
                    if (low.includes('attack')) clipMap.attack = mixer.clipAction(c);
                    else if (low.includes('death')) {
                        const a = mixer.clipAction(c);
                        a.setLoop(THREE.LoopOnce, 1);
                        a.clampWhenFinished = true;
                        clipMap.death = a;
                    } else if (low.includes('gallop') && !low.includes('jump')) clipMap.gallop = mixer.clipAction(c);
                    else if (low.endsWith('|idle')) clipMap.idle = mixer.clipAction(c);
                    else if (low.includes('idle_2') && !low.includes('head')) clipMap.idle2 = mixer.clipAction(c);
                }
                let activeClip = clipMap.attack || clipMap.idle2 || clipMap.idle || null;
                if (activeClip) activeClip.play();

                const playFoxAnim = (key) => {
                    const next = clipMap[key] || clipMap.idle;
                    if (!next || next === activeClip) return;
                    next.reset().play();
                    if (activeClip) activeClip.crossFadeTo(next, 0.22, false);
                    activeClip = next;
                };

                wrap.userData.isHighDetailGlb = true;
                wrap.userData.playFoxAnim = playFoxAnim;
                wrap.userData.updateTailMotion = (sec, dt = 0.016) => {
                    mixer.update(Math.min(0.05, dt || 0.016));
                    for (const t of tails) {
                        const ph = sec * 3.8 + t.idx * 0.55;
                        t.piv.rotation.x = t.baseRx + Math.sin(ph) * 0.16;
                        t.piv.rotation.z = t.baseRz + Math.cos(ph * 0.85) * 0.12;
                    }
                    emberRing.rotation.z = sec * 1.15;
                };
                return wrap;
            }
        } catch (err) {
            console.warn('[World3D] 51-bone Nine-Tailed Fox Demon load fallback:', err?.message || err);
        }
        return buildDemonAllyRig(THREE);
    }

    function buildDemonAllyRig(THREE) {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 12), new THREE.MeshStandardMaterial({ color: 0xB91C1C }));
        m.position.y = 1.0;
        g.add(m);
        g.userData.updateTailMotion = () => {};
        return g;
    }

    /**
     * 第七幕：徹底重創俯臥倒地的黑曜紫深淵巨龍（前胸與雙翼平攤壓實於草面、零翼尖撐地懸空、附腹側細長青白破腹劍痕）
     */
    async function createFallenDragonActor(engine) {
        const { THREE } = engine;
        try {
            const gltf = await engine.loadGlbCached(ASSET_C + 'abyss_dragon.glb?v=19.0.0');
            if (gltf && gltf.scene) {
                const wrap = new THREE.Group();
                const model = gltf.scene;
                // 前俯伏地平趴（rx = PI * 0.45 讓巨龍胸腹與雙翼完整平攤貼合草坡，不再單側翼尖撐地懸空！）
                model.rotation.order = 'YXZ';
                model.rotation.set(Math.PI * 0.45, Math.PI * 0.18, 0.14);
                model.updateMatrixWorld(true);
                const box0 = new THREE.Box3().setFromObject(model);
                const sz0 = new THREE.Vector3();
                box0.getSize(sz0);
                const scale = 9.8 / Math.max(0.01, sz0.x, sz0.y, sz0.z);
                model.scale.multiplyScalar(scale);
                model.updateMatrixWorld(true);
                const box1 = new THREE.Box3().setFromObject(model);
                const c1 = new THREE.Vector3();
                const sz1 = new THREE.Vector3();
                box1.getCenter(c1);
                box1.getSize(sz1);
                // 讓巨龍厚重軀體沉實伏臥於草地上（適度壓低底部外突角刺，使龍身、龍頸與雙翼紮實貼地！）
                model.position.set(-c1.x, -box1.min.y - sz1.y * 0.34, -c1.z);
                model.traverse((o) => {
                    if (!o.isMesh) return;
                    o.castShadow = true;
                    o.receiveShadow = true;
                    if (o.material) {
                        const mats = Array.isArray(o.material) ? o.material : [o.material];
                        mats.forEach((m) => {
                            if (!m) return;
                            if (m.color) m.color.setHex(0x5B4772);
                            if (m.roughness !== undefined) m.roughness = Math.max(0.66, m.roughness);
                            if (m.metalness !== undefined) m.metalness = Math.min(0.18, m.metalness);
                            if ('emissive' in m) {
                                m.emissive = new THREE.Color(0x160726);
                                m.emissiveIntensity = 0.16;
                            }
                            m.needsUpdate = true;
                        });
                    }
                });
                wrap.add(model);

                // 巨龍腹側柔和青白靈力微光（不放懸空平面面片，避免遮擋或浮空殘影！）
                const slashLight = new THREE.PointLight(0x38BDF8, 1.8, 7.5);
                slashLight.position.set(0.15, 0.85, 1.35);
                wrap.add(slashLight);
                wrap.userData.isHighDetailGlb = true;
                return wrap;
            }
        } catch (err) {
            console.warn('[World3D] abyss_dragon.glb fallback:', err?.message || err);
        }
        return buildFallenDragonRig(THREE);
    }

    function buildFallenDragonRig(THREE) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 5.2, 10, 18), new THREE.MeshStandardMaterial({ color: 0x3B1D4A, roughness: 0.65 }));
        body.rotation.z = Math.PI / 2;
        body.position.y = 1.4;
        g.add(body);
        return g;
    }

    /**
     * 第一幕高精重型日系廂型貨車（鍍鉻四柵水箱罩、雙雨刷、懸臂後照鏡、6 旋轉輪胎、貼地遠光倒影與橫向鏡頭耀光）
     */
    function buildIsekaiTruckRig(THREE) {
        const g = new THREE.Group();
        const cabMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.34, metalness: 0.25 });
        const cabTrimMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.52, metalness: 0.42 });
        const chromeMat = new THREE.MeshStandardMaterial({ color: 0xF1F5F9, roughness: 0.16, metalness: 0.88 });
        const cargoMat = new THREE.MeshStandardMaterial({ color: 0xCBD5E1, roughness: 0.42, metalness: 0.22 });
        const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0B1528, roughness: 0.08, metalness: 0.35, clearcoat: 1.0, clearcoatRoughness: 0.06 });
        const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 });
        const lampMat = new THREE.MeshBasicMaterial({ color: 0xFFFBEB });
        const amberMat = new THREE.MeshBasicMaterial({ color: 0xF59E0B });
        const hazardMat = new THREE.MeshStandardMaterial({ color: 0xFACC15, emissive: 0x854D0E, emissiveIntensity: 0.35, roughness: 0.4 });

        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.68, 2.38, 2.35), cabMat);
        cab.position.set(0, 1.72, 2.35);
        cab.castShadow = true;

        const roofDeflector = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.72, 1.65), cabMat);
        roofDeflector.position.set(0, 3.16, 1.98);
        roofDeflector.rotation.x = 0.26;

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.96, 0.08), glassMat);
        windshield.position.set(0, 2.26, 3.53);
        windshield.rotation.x = -0.08;
        for (const wx of [-0.52, 0.52]) {
            const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.04), cabTrimMat);
            wiper.position.set(wx, 1.84, 3.58);
            wiper.rotation.z = 0.22;
            g.add(wiper);
        }

        for (const mx of [-0.42, 0, 0.42]) {
            const marker = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.1), amberMat);
            marker.position.set(mx, 2.94, 3.48);
            g.add(marker);
        }
        for (const sx of [-1.26, 1.26]) {
            const sideLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.14), amberMat);
            sideLamp.position.set(sx, 2.92, 3.44);
            const armTop = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 6), chromeMat);
            armTop.rotation.z = Math.PI / 2;
            armTop.position.set(sx * 1.15, 2.45, 3.44);
            const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.12), cabTrimMat);
            mirror.position.set(sx * 1.32, 2.22, 3.48);
            g.add(sideLamp, armTop, mirror);
        }

        const grilleBack = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.66, 0.1), cabTrimMat);
        grilleBack.position.set(0, 1.32, 3.53);
        for (let r = 0; r < 4; r++) {
            const slat = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.055, 0.06), chromeMat);
            slat.position.set(0, 1.10 + r * 0.15, 3.58);
            g.add(slat);
        }
        const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), chromeMat);
        badge.scale.set(1.4, 0.85, 0.4);
        badge.position.set(0, 1.66, 3.58);

        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.44, 0.34), cabTrimMat);
        bumper.position.set(0, 0.68, 3.58);
        const bumperChrome = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.08, 0.36), chromeMat);
        bumperChrome.position.set(0, 0.88, 3.59);
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.04), new THREE.MeshStandardMaterial({ color: 0xF8FAFC, emissive: 0xE2E8F0, emissiveIntensity: 0.24, roughness: 0.4 }));
        plate.position.set(0, 0.66, 3.76);

        const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.86, 3.25, 6.4), cargoMat);
        cargo.position.set(0, 2.28, -2.18);
        cargo.castShadow = true;
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.38, 8.2), cabTrimMat);
        chassis.position.set(0, 0.68, -0.6);
        for (let z = -5.1; z <= 0.7; z += 1.15) {
            for (const sx of [-1.44, 1.44]) {
                const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.16, 0.09), chromeMat);
                rib.position.set(sx, 2.28, z);
                g.add(rib);
            }
        }
        for (const sx of [-1.44, 1.44]) {
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 6.2), hazardMat);
            stripe.position.set(sx, 1.18, -2.18);
            g.add(stripe);
        }

        const flareCanvas = document.createElement('canvas');
        flareCanvas.width = 128; flareCanvas.height = 128;
        const fCtx = flareCanvas.getContext('2d');
        const fg = fCtx.createRadialGradient(64, 64, 3, 64, 64, 62);
        fg.addColorStop(0, 'rgba(255,255,255,1)');
        fg.addColorStop(0.24, 'rgba(254,249,195,0.88)');
        fg.addColorStop(0.55, 'rgba(253,224,71,0.28)');
        fg.addColorStop(1, 'rgba(253,224,71,0)');
        fCtx.fillStyle = fg;
        fCtx.fillRect(0, 0, 128, 128);
        const flareTex = new THREE.CanvasTexture(flareCanvas);
        const flareMat = new THREE.SpriteMaterial({ map: flareTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
        const anamorphicMat = new THREE.SpriteMaterial({ map: flareTex, color: 0xFEF08A, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });

        const poolCanvas = document.createElement('canvas');
        poolCanvas.width = 128; poolCanvas.height = 256;
        const pCtx = poolCanvas.getContext('2d');
        const pg = pCtx.createLinearGradient(64, 256, 64, 0);
        pg.addColorStop(0, 'rgba(255,252,230,0.74)');
        pg.addColorStop(0.38, 'rgba(254,240,138,0.34)');
        pg.addColorStop(1, 'rgba(254,240,138,0)');
        pCtx.fillStyle = pg;
        pCtx.beginPath();
        pCtx.moveTo(46, 256); pCtx.lineTo(82, 256);
        pCtx.lineTo(124, 0); pCtx.lineTo(4, 0);
        pCtx.closePath();
        pCtx.fill();
        const poolTex = new THREE.CanvasTexture(poolCanvas);
        const roadPoolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.56, depthWrite: false, blending: THREE.AdditiveBlending });

        const flares = [];
        for (const sx of [-1.02, 1.02]) {
            const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.1), lampMat);
            lamp.position.set(sx, 1.12, 3.55);
            const fogLamp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.08), amberMat);
            fogLamp.position.set(sx * 0.96, 0.66, 3.74);
            const flare = new THREE.Sprite(flareMat);
            flare.position.set(sx, 1.12, 3.82);
            flare.scale.set(2.1, 2.1, 1);
            flares.push(flare);
            const streak = new THREE.Sprite(anamorphicMat);
            streak.position.set(sx, 1.12, 3.85);
            streak.scale.set(5.4, 0.36, 1);
            const roadPool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 16), roadPoolMat);
            roadPool.rotation.x = -Math.PI / 2;
            roadPool.position.set(sx * 0.85, 0.06, 11.4);
            g.add(lamp, fogLamp, flare, streak, roadPool);
        }

        const headLight = new THREE.PointLight(0xFFFBEB, 9.0, 44);
        headLight.position.set(0, 1.35, 5.2);

        const wheels = [];
        for (const [wx, wz] of [[-1.36, 2.3], [1.36, 2.3], [-1.36, -2.5], [1.36, -2.5], [-1.36, -3.9], [1.36, -3.9]]) {
            const wGrp = new THREE.Group();
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.36, 20), tireMat);
            tire.rotation.z = Math.PI / 2;
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.39, 12), chromeMat);
            rim.rotation.z = Math.PI / 2;
            const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.46, 0.09), cabTrimMat);
            wGrp.add(tire, rim, spoke);
            wGrp.position.set(wx, 0.56, wz);
            g.add(wGrp);
            wheels.push(wGrp);
        }

        g.add(cab, roofDeflector, windshield, grilleBack, badge, bumper, bumperChrome, plate, cargo, chassis, headLight);
        g.userData.wheels = wheels;
        g.userData.flares = flares;
        g.userData.headLight = headLight;
        g.userData.updateTruckMotion = (dt, speedRatio = 1) => {
            const spin = dt * (14 + speedRatio * 26);
            for (const w of wheels) w.rotation.x += spin;
            const pulse = 2.1 + speedRatio * 2.8;
            for (const fl of flares) fl.scale.set(pulse, pulse, 1);
            headLight.intensity = 6.8 + speedRatio * 9.0;
        };
        return g;
    }

    /**
     * 第七幕：3 位動漫 VRM 新手冒險者小隊（複用快取 VRM 動漫骨架＋專屬冒險者公會配色與真實 3D 盾牌／長矛，
     * 徹底告別光頭低模人偶，站位呈左右半圓弧迎向主角，絕不遮擋鏡頭與後方倒地深淵巨龍！）
     */
    async function createAdventurerPartyActor(engine) {
        const { THREE } = engine;
        const grp = new THREE.Group();
        const specs = [
            {
                id: 'adv_vanguard',
                pos: [-2.65, 0, -0.35],
                rotY: 0.82,
                gear: 'shield',
                ch: {
                    id: 'adv_vanguard',
                    vrm: ASSET_V + 'avatar_male_lanyan.vrm',
                    targetHeight: 1.74,
                    accentHex: 0x3B82F6,
                    palette: {
                        hair: ['#78350F', '#D97706', '#FDE68A'],
                        iris: ['#1D4ED8', '#3B82F6', '#DBEAFE'],
                        tops: ['#1E3A8A', '#2563EB', '#93C5FD'],
                        bottoms: ['#1E293B', '#334155', '#64748B'],
                        shoes: ['#1C1917', '#44403C', '#78716C']
                    }
                }
            },
            {
                id: 'adv_scout',
                pos: [2.55, 0, -0.45],
                rotY: -0.78,
                gear: 'spear',
                ch: {
                    id: 'adv_scout',
                    vrm: ASSET_V + 'avatar_female_baiying.vrm',
                    targetHeight: 1.64,
                    accentHex: 0x10B981,
                    palette: {
                        hair: ['#7C2D12', '#C2410C', '#FDBA74'],
                        iris: ['#047857', '#10B981', '#D1FAE5'],
                        tops: ['#064E3B', '#059669', '#A7F3D0'],
                        bottoms: ['#1F2937', '#374151', '#6B7280'],
                        shoes: ['#292524', '#57534E', '#A8A29E']
                    }
                }
            },
            {
                id: 'adv_cleric',
                pos: [-1.45, 0, 0.95],
                rotY: 2.38,
                gear: 'none',
                ch: {
                    id: 'adv_cleric',
                    vrm: ASSET_V + 'avatar_female_kika.vrm',
                    targetHeight: 1.62,
                    accentHex: 0xF59E0B,
                    palette: {
                        hair: ['#4C1D95', '#7C3AED', '#DDD6FE'],
                        iris: ['#B45309', '#F59E0B', '#FEF3C7'],
                        tops: ['#7F1D1D', '#B91C1C', '#FECACA'],
                        bottoms: ['#292524', '#44403C', '#A8A29E'],
                        shoes: ['#1C1917', '#44403C', '#D6D3D1']
                    }
                }
            }
        ];

        const actors = [];
        try {
            const [shieldRes, spearRes, ...builtActors] = await Promise.all([
                engine.loadGlbCached(ASSET_P + 'shield_heater.glb').catch(() => null),
                engine.loadGlbCached(ASSET_P + 'spear.glb').catch(() => null),
                ...specs.map((sp) => createActorModel(engine, sp.ch))
            ]);

            builtActors.forEach((act, idx) => {
                if (!act || !act.group) return;
                const sp = specs[idx];
                const holder = new THREE.Group();
                holder.add(act.group);
                if (typeof act.playState === 'function') act.playState('idle', 0.05, 0.95 + idx * 0.08);
                if (typeof act.setExpression === 'function') act.setExpression('happy');

                if (sp.gear === 'shield' && shieldRes && shieldRes.scene) {
                    const sh = shieldRes.scene.clone(true);
                    sh.updateMatrixWorld(true);
                    const sb = new THREE.Box3().setFromObject(sh);
                    const ssz = new THREE.Vector3(); sb.getSize(ssz);
                    sh.scale.multiplyScalar(0.76 / Math.max(0.01, ssz.x, ssz.y, ssz.z));
                    sh.position.set(0.38, 0.88, 0.16);
                    sh.rotation.set(0.10, 0.45, 0.12);
                    holder.add(sh);
                } else if (sp.gear === 'spear' && spearRes && spearRes.scene) {
                    const spMesh = spearRes.scene.clone(true);
                    spMesh.updateMatrixWorld(true);
                    const pb = new THREE.Box3().setFromObject(spMesh);
                    const psz = new THREE.Vector3(); pb.getSize(psz);
                    spMesh.scale.multiplyScalar(1.88 / Math.max(0.01, psz.x, psz.y, psz.z));
                    spMesh.updateMatrixWorld(true);
                    const pb1 = new THREE.Box3().setFromObject(spMesh);
                    // 精準等比長矛（1.88m）優雅斜靠在游俠身旁草地，絕不衝天遮擋畫面！
                    spMesh.position.set(-0.36, -pb1.min.y, 0.08);
                    spMesh.rotation.set(0.10, 0.12, 0.18);
                    holder.add(spMesh);
                }

                holder.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
                holder.rotation.y = sp.rotY;
                grp.add(holder);
                actors.push(act);
            });

            let partySec = 0;
            grp.userData.updateParty = (dt) => {
                const safeDt = Math.min(0.05, dt || 0.016);
                partySec += safeDt;
                for (let i = 0; i < actors.length; i++) {
                    if (typeof actors[i].updateIdle === 'function') {
                        actors[i].updateIdle(partySec + i * 0.6, safeDt);
                    }
                }
            };
            if (grp.children.length > 0) return grp;
        } catch (err) {
            console.warn('[World3D] VRM adventurer party fallback:', err?.message || err);
        }
        return buildAdventurerPartyRig(THREE);
    }

    function buildAdventurerPartyRig(THREE) {
        const grp = new THREE.Group();
        grp.userData.updateParty = () => {};
        return grp;
    }

    /**
     * 全面重製小狐嚮導「狐安」（51 骨真實動畫 3D 狐狸 huan_fox.glb ＋ 冒險藍圍巾與輕盈引導光環，
     * 大世界常駐伴飛＋開啟暫停選單時清晰飛至右側前景，徹底取代貼圖與球體圓錐！）
     */
    function createHuanGuideMesh(THREE, scene, engine) {
        const g = new THREE.Group();
        g.visible = true;

        // 柔和引導天藍光環（派蒙式跟隨光環）
        const halo = new THREE.Mesh(
            new THREE.TorusGeometry(0.32, 0.020, 10, 32),
            new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.90 })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 0.80;
        const glowLight = new THREE.PointLight(0xFFF7ED, 1.9, 5.2);
        glowLight.position.set(0.15, 0.55, 0.45);
        g.add(halo, glowLight);

        let mixer = null;
        const foxHolder = new THREE.Group();
        g.add(foxHolder);

        const loadFox = async () => {
            try {
                if (!engine || typeof engine.loadGlbCached !== 'function') return;
                const res = await engine.loadGlbCached(ASSET_C + 'huan_fox.glb');
                if (!res || !res.scene) return;
                const fox = res.scene;
                fox.updateMatrixWorld(true);
                const b0 = new THREE.Box3().setFromObject(fox);
                const sz = new THREE.Vector3();
                b0.getSize(sz);
                const scale = 0.68 / Math.max(0.01, sz.y);
                fox.scale.multiplyScalar(scale);
                fox.updateMatrixWorld(true);
                const b1 = new THREE.Box3().setFromObject(fox);
                const c1 = new THREE.Vector3();
                b1.getCenter(c1);
                fox.position.set(-c1.x, -b1.min.y, -c1.z);

                fox.traverse((o) => {
                    if (!o.isMesh) return;
                    o.castShadow = true;
                    if (o.isSkinnedMesh) o.frustumCulled = false;
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    const next = mats.map((orig) => {
                        const m = orig ? orig.clone() : new THREE.MeshStandardMaterial();
                        const mn = String(m.name || '').toLowerCase();
                        if (mn.includes('light')) {
                            m.color.setHex(0xFFFDF8);
                            m.roughness = 0.62;
                        } else if (mn.includes('black') || mn.includes('eyes')) {
                            m.color.setHex(0x1E1B18);
                            m.roughness = 0.32;
                        } else if (mn.includes('main')) {
                            // 溫暖明亮的赤橘毛色（對齊狐安角色設定）
                            m.color.setHex(0xFB923C);
                            m.emissive = new THREE.Color(0x9A3412);
                            m.emissiveIntensity = 0.18;
                            m.roughness = 0.58;
                        }
                        return m;
                    });
                    o.material = Array.isArray(o.material) ? next : next[0];
                });

                // 招牌皇家藍小領巾（貼合頸圍細緻包覆，絕不橫向穿出胸口！）
                const scarf = new THREE.Mesh(
                    new THREE.TorusGeometry(0.086, 0.020, 8, 22),
                    new THREE.MeshStandardMaterial({ color: 0x0A84FF, emissive: 0x0369A1, emissiveIntensity: 0.25, roughness: 0.48 })
                );
                scarf.rotation.x = Math.PI * 0.34;
                scarf.position.set(0, 0.43, 0.20);
                foxHolder.add(fox, scarf);

                if (res.animations && res.animations.length > 0) {
                    mixer = new THREE.AnimationMixer(fox);
                    const clip = res.animations.find((c) => /idle_2$|idle$/i.test(c.name)) || res.animations[0];
                    if (clip) mixer.clipAction(clip).play();
                }
            } catch (err) {
                console.warn('[World3D] huan_fox.glb load failed:', err?.message || err);
            }
        };
        loadFox();

        g.userData.updateGuide = (dt, tSec) => {
            if (mixer) mixer.update(Math.min(0.05, dt || 0.016));
            halo.rotation.z = (tSec || 0) * 1.4;
            foxHolder.position.y = Math.sin((tSec || 0) * 3.2) * 0.045;
        };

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
        createDemonAllyActor,
        buildFallenDragonRig,
        createFallenDragonActor,
        buildIsekaiTruckRig,
        buildAdventurerPartyRig,
        createAdventurerPartyActor
    };
})(typeof window !== 'undefined' ? window : globalThis);

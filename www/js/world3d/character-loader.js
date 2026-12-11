/**
 * LZHCard v16.0.0 — 全角色高精度 GLB 載入、日系柔光著色、武器連招與殘影特效引擎 (js/world3d/character-loader.js)
 *
 * 1. 「紅蓮 悸火（Guren Kika）」使用 D:\model.glb 最佳化高精度模型（guren_kika.glb），
 *    搭配面部補光、動態姿態樞紐、浮游御劍與五芒星花火刀光。
 * 2. 其餘 7 位角色全數使用 CC0 綁骨人形 GLB，並以真實骨骼（UpperArm / LowerArm / UpperLeg / LowerLeg / Torso / Hips）
 *    進行平滑程序化待機、行走、奔跑、跳躍、無敵幀衝刺與三段連招揮擊。
 * 3. 提供 6 把 CC0 3D 武器 GLB、月牙刀光 Mesh（Slash Arc）與點按衝刺純白半透明殘影分身（Afterimages）。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});
    const ASSET_C = 'assets-3d/characters/';
    const ASSET_W = 'assets-3d/weapons/';

    const CHAR_POOL = [
        {
            id: 'traveler_female',
            name: '旅者・月（女主角）',
            nameI18n: { 'zh-TW': '旅者・月', en: 'Traveler Luna', ja: '旅人・ルナ' },
            gender: 'female',
            rarity: 4,
            element: '星光',
            starter: true,
            glb: ASSET_C + 'traveler_female.glb',
            targetHeight: 1.66,
            bodyHex: 0xF8FAFC,
            accentHex: 0x60A5FA,
            haloHex: 0x93C5FD,
            atkBonus: 1.0,
            speedBonus: 1.0,
            skillName: '星辰斬擊'
        },
        {
            id: 'traveler_male',
            name: '旅者・星（男主角）',
            nameI18n: { 'zh-TW': '旅者・星', en: 'Traveler Nova', ja: '旅人・ノヴァ' },
            gender: 'male',
            rarity: 4,
            element: '蒼穹',
            starter: true,
            glb: ASSET_C + 'traveler_male.glb',
            targetHeight: 1.74,
            bodyHex: 0x1E293B,
            accentHex: 0x38BDF8,
            haloHex: 0x38BDF8,
            atkBonus: 1.0,
            speedBonus: 1.0,
            skillName: '蒼穹突刺'
        },
        {
            id: 'kohaku_hanabi',
            name: '紅蓮 悸火',
            nameI18n: { 'zh-TW': '紅蓮 悸火', en: 'Guren Kika', ja: '紅蓮 悸火' },
            shortName: '悸火',
            gender: 'female',
            rarity: 5,
            element: '花火',
            starter: false,
            limited: true,
            customRig: 'guren_kika',
            glb: ASSET_C + 'guren_kika.glb',
            targetHeight: 1.68,
            pivotZOffset: -0.09,
            bodyHex: 0xB91C1C,
            accentHex: 0xFB7185,
            haloHex: 0xFDA4AF,
            atkBonus: 1.48,
            speedBonus: 1.16,
            skillName: '五芒花火・狐舞'
        },
        {
            id: 'aria_frost',
            name: '冰霜劍姬・艾莉雅',
            nameI18n: { 'zh-TW': '冰霜劍姬・艾莉雅', en: 'Aria (Frost)', ja: '氷霜剣姫・アリア' },
            gender: 'female',
            rarity: 5,
            element: '冰',
            starter: false,
            limited: true,
            glb: ASSET_C + 'aria_frost.glb',
            targetHeight: 1.68,
            bodyHex: 0xE0F2FE,
            accentHex: 0x38BDF8,
            haloHex: 0x7DD3FC,
            atkBonus: 1.36,
            speedBonus: 1.09,
            skillName: '極寒絕影'
        },
        {
            id: 'ren_thunder',
            name: '雷鳴浪人・蓮',
            nameI18n: { 'zh-TW': '雷鳴浪人・蓮', en: 'Ren (Thunder)', ja: '雷鳴浪人・レン' },
            gender: 'male',
            rarity: 5,
            element: '雷',
            starter: false,
            limited: true,
            glb: ASSET_C + 'ren_thunder.glb',
            targetHeight: 1.76,
            bodyHex: 0x312E81,
            accentHex: 0xC084FC,
            haloHex: 0xC084FC,
            atkBonus: 1.4,
            speedBonus: 1.15,
            skillName: '紫電一閃'
        },
        {
            id: 'lumina_star',
            name: '星海聖女・露米娜',
            nameI18n: { 'zh-TW': '星海聖女・露米娜', en: 'Lumina (Light)', ja: '星海聖女・ルミナ' },
            gender: 'female',
            rarity: 5,
            element: '光',
            starter: false,
            limited: false,
            glb: ASSET_C + 'lumina_star.glb',
            targetHeight: 1.67,
            bodyHex: 0xFFFBEB,
            accentHex: 0xFBBF24,
            haloHex: 0xFDE68A,
            atkBonus: 1.32,
            speedBonus: 1.06,
            skillName: '天星裁決'
        },
        {
            id: 'kaito_wind',
            name: '疾風遊俠・海斗',
            nameI18n: { 'zh-TW': '疾風遊俠・海斗', en: 'Kaito (Wind)', ja: '疾風遊侠・カイト' },
            gender: 'male',
            rarity: 4,
            element: '風',
            starter: false,
            limited: false,
            glb: ASSET_C + 'kaito_wind.glb',
            targetHeight: 1.75,
            bodyHex: 0x065F46,
            accentHex: 0x34D399,
            haloHex: 0x6EE7B7,
            atkBonus: 1.18,
            speedBonus: 1.24,
            skillName: '翠風連斬'
        },
        {
            id: 'mika_flame',
            name: '熾焰魔導・美佳',
            nameI18n: { 'zh-TW': '熾焰魔導・美佳', en: 'Mika (Flame)', ja: '熾焔魔導・ミカ' },
            gender: 'female',
            rarity: 4,
            element: '火',
            starter: false,
            limited: false,
            glb: ASSET_C + 'mika_flame.glb',
            targetHeight: 1.66,
            bodyHex: 0x7F1D1D,
            accentHex: 0xFB923C,
            haloHex: 0xFDBA74,
            atkBonus: 1.24,
            speedBonus: 1.06,
            skillName: '紅蓮爆焰'
        }
    ];

    const WEAPON_POOL = [
        { id: 'starter_sword', name: '旅者鐵劍', rarity: 3, shape: 'sword', glb: ASSET_W + 'starter_sword.glb', colorHex: 0xE2E8F0, atkAdd: 0, starter: true, targetLen: 1.12 },
        { id: 'skyward_blade', name: '天空之刃', rarity: 5, shape: 'sword', glb: ASSET_W + 'skyward_blade.glb', colorHex: 0x7DD3FC, atkAdd: 18, limited: true, targetLen: 1.25 },
        { id: 'crimson_claymore', name: '赤炎狼末大劍', rarity: 5, shape: 'claymore', glb: ASSET_W + 'crimson_claymore.glb', colorHex: 0xFDA4AF, atkAdd: 22, limited: true, targetLen: 1.45 },
        { id: 'astral_staff', name: '星穹巡禮鐮杖', rarity: 5, shape: 'staff', glb: ASSET_W + 'astral_staff.glb', colorHex: 0xFDE047, atkAdd: 20, limited: false, targetLen: 1.48 },
        { id: 'emerald_spear', name: '蒼翠破風槍', rarity: 4, shape: 'spear', glb: ASSET_W + 'emerald_spear.glb', colorHex: 0x6EE7B7, atkAdd: 10, limited: false, targetLen: 1.52 },
        { id: 'frost_saber', name: '寒霜太刀', rarity: 4, shape: 'sword', glb: ASSET_W + 'frost_saber.glb', colorHex: 0xBAE6FD, atkAdd: 10, limited: false, targetLen: 1.26 }
    ];

    function buildTemporaryPlaceholder(THREE, ch) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.24, 0.78, 6, 12),
            new THREE.MeshStandardMaterial({ color: ch.bodyHex, roughness: 0.72 })
        );
        body.position.y = 0.84;
        body.castShadow = true;
        const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 12, 10),
            new THREE.MeshStandardMaterial({ color: 0xFFE8D6, roughness: 0.75 })
        );
        head.position.y = 1.48;
        head.castShadow = true;
        g.add(body, head);
        return g;
    }

    /**
     * 調整角色材質，防止硬塑膠反光與背光面發黑，呈現日系清爽通透感
     */
    function applyAnimeMaterialPolish(THREE, rootObj, isKika) {
        rootObj.traverse((node) => {
            if (!node.isMesh) return;
            node.castShadow = true;
            node.receiveShadow = true;
            if (node.isSkinnedMesh) {
                node.frustumCulled = false;
            }
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (const m of mats) {
                if (!m) continue;
                if (m.roughness !== undefined) m.roughness = Math.max(isKika ? 0.78 : 0.72, m.roughness);
                if (m.metalness !== undefined) m.metalness = Math.min(isKika ? 0.04 : 0.12, m.metalness);
                if ('envMapIntensity' in m) m.envMapIntensity = isKika ? 0.45 : 0.65;
                // 微弱自發光貼圖提亮暗部，讓角色臉部與花紋在任何角度都乾淨透亮
                if (m.map && 'emissive' in m) {
                    m.emissive = new THREE.Color(0xFFFFFF);
                    m.emissiveMap = m.map;
                    m.emissiveIntensity = isKika ? 0.24 : 0.12;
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

    async function loadWeaponMesh(engine, wp) {
        const { THREE, loadGlbCached } = engine;
        try {
            const gltf = await loadGlbCached(wp.glb);
            const obj = gltf.scene;
            obj.updateMatrixWorld(true);
            const box0 = new THREE.Box3().setFromObject(obj);
            const size = new THREE.Vector3();
            box0.getSize(size);
            const maxDim = Math.max(0.001, size.x, size.y, size.z);
            const targetLen = wp.targetLen || 1.2;
            obj.scale.multiplyScalar(targetLen / maxDim);
            obj.updateMatrixWorld(true);
            const box1 = new THREE.Box3().setFromObject(obj);
            const ctr = new THREE.Vector3();
            box1.getCenter(ctr);
            obj.position.sub(new THREE.Vector3(ctr.x, box1.min.y, ctr.z));
            obj.traverse((c) => {
                if (c.isMesh) {
                    c.castShadow = true;
                    if (c.material && 'emissiveIntensity' in c.material) {
                        c.material.emissiveIntensity = Math.max(c.material.emissiveIntensity || 0, 0.12);
                    }
                }
            });
            return obj;
        } catch (_) {
            // 極簡高質感備援劍身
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
        const { THREE, scene, loadGlbCached } = engine;
        const playerGroup = new THREE.Group();
        const visualPivot = new THREE.Group();
        playerGroup.add(visualPivot);

        // 腳底柔和接地面陰影光圈（極簡純白圓環，強化地面距離感）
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

        // 無敵幀外擴白環（僅於閃避無敵幀顯示）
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

        // 角色正面柔白補光（讓紅蓮 悸火在背陽時臉部依舊清透）
        const faceFill = new THREE.PointLight(0xFFF6F0, 0.55, 4.5);
        faceFill.position.set(0, 1.45, 1.35);
        playerGroup.add(faceFill);

        // 暫時佔位模型，GLB 載入完成立即替換
        let modelRoot = buildTemporaryPlaceholder(THREE, ch);
        visualPivot.add(modelRoot);

        let bones = {};
        let mixer = null;
        let mixerActions = {};
        let isKikaModel = ch.customRig === 'guren_kika';
        let weaponPivot = new THREE.Group();
        let weaponMesh = null;
        const tmpEuler = new THREE.Euler();
        const tmpQuat = new THREE.Quaternion();
        const activeVfx = [];
        const afterimages = [];
        let lastAfterimageMs = 0;

        const attachWeapon = (wpObj) => {
            if (weaponMesh && weaponMesh.parent) weaponMesh.parent.remove(weaponMesh);
            weaponMesh = wpObj;
            if (bones.handR) {
                weaponPivot = new THREE.Group();
                weaponPivot.position.set(0, 0.04, 0.04);
                weaponPivot.rotation.set(Math.PI * 0.48, 0, -Math.PI * 0.08);
                weaponPivot.add(weaponMesh);
                bones.handR.add(weaponPivot);
            } else {
                // 紅蓮 悸火：優雅浮游於右肩後方（攻擊時瞬移至身前配合三段斬揮砍！）
                weaponPivot = new THREE.Group();
                weaponPivot.position.set(0.52, 1.12, -0.26);
                weaponPivot.rotation.set(0.25, 0, -0.35);
                weaponPivot.add(weaponMesh);
                visualPivot.add(weaponPivot);
            }
        };

        // 平行載入角色與武器 GLB
        const [charRes, wpObj] = await Promise.all([
            loadGlbCached(ch.glb).catch(() => null),
            loadWeaponMesh(engine, wp)
        ]);

        if (charRes && charRes.scene) {
            visualPivot.remove(modelRoot);
            modelRoot = charRes.scene;
            modelRoot.updateMatrixWorld(true);

            const box0 = new THREE.Box3().setFromObject(modelRoot);
            const size = new THREE.Vector3();
            box0.getSize(size);
            const targetH = ch.targetHeight || 1.68;
            const scale = targetH / Math.max(0.001, size.y);
            modelRoot.scale.multiplyScalar(scale);
            modelRoot.updateMatrixWorld(true);

            const box1 = new THREE.Box3().setFromObject(modelRoot);
            const ctr = new THREE.Vector3();
            box1.getCenter(ctr);

            modelRoot.position.set(
                -ctr.x,
                -box1.min.y,
                (isKikaModel ? (ch.pivotZOffset || -0.09) : -ctr.z)
            );

            applyAnimeMaterialPolish(THREE, modelRoot, isKikaModel);
            visualPivot.add(modelRoot);

            bones = collectBoneMap(modelRoot);
            if (charRes.animations && charRes.animations.length > 0 && !isKikaModel) {
                mixer = new THREE.AnimationMixer(modelRoot);
                for (const clip of charRes.animations) {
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
        }

        attachWeapon(wpObj);

        function setBoneOffset(bone, rx, ry, rz) {
            if (!bone || !bone.userData.restQ) return;
            tmpEuler.set(rx, ry, rz, 'XYZ');
            tmpQuat.setFromEuler(tmpEuler);
            bone.quaternion.copy(bone.userData.restQ).multiply(tmpQuat);
        }

        function spawnSlashArc(comboStep, accentHex) {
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

            // 各段斬擊角度不同：1 斜斬、2 上挑、3 水平 360 迴旋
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

            // 五芒星花瓣光陣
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
                mode,
                horizSpeed,
                vy,
                isGrounded,
                isClimbing,
                isDashing,
                isInvuln,
                attackTimer,
                attackDuration,
                comboStep,
                skillTimer,
                turnDelta
            } = animState;

            // 無敵幀圓環提示（極簡純白閃光）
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
            const speedNorm = Math.min(1.6, horizSpeed / 9.2);
            if (speedNorm > 0.05 && isGrounded && !isClimbing) {
                walkPhase += dt * (4.8 + speedNorm * 6.5);
            }

            // 1. 通用 visualPivot 動態（前傾、衝刺壓低身形、跳躍彈性伸縮、三段斬轉體）
            let targetPitch = 0;
            let targetRoll = Math.max(-0.22, Math.min(0.22, (turnDelta || 0) * 1.4));
            let targetYaw = 0;
            let targetY = 0;
            let scaleY = 1.0;

            if (isDashing) {
                targetPitch = 0.32;
                scaleY = 0.93;
            } else if (skillTimer > 0) {
                const sp = 1 - Math.min(1, skillTimer / 0.45);
                targetYaw = sp * Math.PI * 2;
                targetY = Math.sin(sp * Math.PI) * 0.35;
            } else if (attackTimer > 0 && attackDuration > 0) {
                const p = 1 - Math.min(1, attackTimer / attackDuration);
                const ease = Math.sin(p * Math.PI);
                if (comboStep === 1) {
                    targetYaw = -0.55 + p * 1.25;
                    targetPitch = 0.18 * ease;
                } else if (comboStep === 2) {
                    targetYaw = 0.65 - p * 1.35;
                    targetPitch = -0.06 + 0.18 * ease;
                } else {
                    targetYaw = p * Math.PI * 2;
                    targetPitch = 0.22 * ease;
                }
            } else if (!isGrounded && !isClimbing) {
                targetPitch = Math.max(-0.18, Math.min(0.22, -vy * 0.015 + speedNorm * 0.12));
                scaleY = vy > 2 ? 1.04 : 0.98;
            } else if (speedNorm > 0.08 && !isClimbing) {
                targetPitch = 0.08 + speedNorm * 0.12;
                targetY = Math.abs(Math.sin(walkPhase)) * (isKikaModel ? 0.065 : 0.045) * Math.min(1, speedNorm);
            } else if (!isClimbing) {
                targetY = Math.sin(tSec * 2.2) * (isKikaModel ? 0.025 : 0.012);
            }

            const blend = 1 - Math.exp(-16 * dt);
            visualPivot.rotation.x += (targetPitch - visualPivot.rotation.x) * blend;
            visualPivot.rotation.z += (targetRoll - visualPivot.rotation.z) * blend;
            visualPivot.rotation.y += (targetYaw - visualPivot.rotation.y) * Math.min(1, blend * 1.35);
            visualPivot.position.y += (targetY - visualPivot.position.y) * blend;
            const nextScaleY = visualPivot.scale.y + (scaleY - visualPivot.scale.y) * blend;
            visualPivot.scale.set(1 / Math.sqrt(nextScaleY), nextScaleY, 1 / Math.sqrt(nextScaleY));

            // 2. 武器跟隨：紅蓮 悸火無 handR 節點時由浮游御劍與右臂同步揮砍；具 handR 者握持於右手
            if (!bones.handR && weaponPivot) {
                if (attackTimer > 0 && attackDuration > 0) {
                    const p = 1 - Math.min(1, attackTimer / attackDuration);
                    const sweep = comboStep === 2 ? (0.5 - p) * 2.5 : (p - 0.5) * 2.6;
                    weaponPivot.position.set(Math.sin(sweep) * 0.92, 0.98 + Math.sin(p * Math.PI) * 0.16, Math.cos(sweep) * 0.95);
                    weaponPivot.rotation.set(Math.PI / 2, sweep, comboStep === 3 ? p * Math.PI * 1.4 : -0.42);
                } else {
                    const armBob = speedNorm > 0.08 ? Math.sin(walkPhase) * 0.06 : Math.sin(tSec * 2.6) * 0.08;
                    weaponPivot.position.set(0.56, 1.08 + armBob, -0.28);
                    weaponPivot.rotation.set(0.28, tSec * 0.65, -0.32);
                }
            }

            // 狐尾獨立柔和搖擺（紅蓮 悸火雙節尾巴骨骼）
            if (bones.tailBase) {
                const tailFreq = speedNorm > 0.1 ? 6.2 : 2.3;
                const tailAmp = speedNorm > 0.1 ? 0.24 : 0.14;
                const sway = Math.sin(tSec * tailFreq) * tailAmp;
                const lift = speedNorm > 0.1 ? 0.12 : 0.04;
                setBoneOffset(bones.tailBase, lift + Math.cos(tSec * tailFreq * 0.5) * 0.05, sway, sway * 0.35);
                if (bones.tailTip) {
                    setBoneOffset(bones.tailTip, Math.sin(tSec * tailFreq - 0.8) * 0.1, sway * 1.15, sway * 0.25);
                }
            }

            // 3. 綁骨角色（攻擊中優先驅動清晰三段揮砍骨骼；非攻擊時若有內建 mixer 播放待機/奔跑，否則驅動程序化雙足與雙臂骨骼）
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

            if (bones.upperArmR || bones.upperLegL) {
                if (isClimbing) {
                    const c = Math.sin(tSec * 6.0) * 0.48;
                    setBoneOffset(bones.upperArmL, -2.1 + c, 0, -0.25);
                    setBoneOffset(bones.upperArmR, -2.1 - c, 0, 0.25);
                    setBoneOffset(bones.upperLegL, -0.45 - c * 0.6, 0, 0);
                    setBoneOffset(bones.upperLegR, -0.45 + c * 0.6, 0, 0);
                    setBoneOffset(bones.lowerLegL, 0.65, 0, 0);
                    setBoneOffset(bones.lowerLegR, 0.65, 0, 0);
                } else if (inAttack) {
                    const p = 1 - Math.min(1, attackTimer / attackDuration);
                    const arc = Math.sin(p * Math.PI);
                    // 三段連招各自有鮮明骨骼姿勢：1 右斜斬 / 2 左上挑 / 3 全身旋風橫掃
                    const slashRx = comboStep === 1
                        ? (-1.75 + p * 2.45)
                        : (comboStep === 2 ? (0.45 - p * 2.15) : (-1.15 + arc * 0.35));
                    const slashRy = comboStep === 2 ? ((0.5 - p) * 1.55) : ((p - 0.5) * 1.75);
                    const torsoYaw = comboStep === 2 ? (0.45 * arc) : (comboStep === 3 ? (p * 0.95) : (-0.52 * arc));
                    setBoneOffset(bones.torso, 0.18 * arc, torsoYaw, 0);
                    if (bones.chest) setBoneOffset(bones.chest, 0.12 * arc, torsoYaw * 0.6, 0);
                    setBoneOffset(bones.upperArmR, slashRx, slashRy, 0.45);
                    setBoneOffset(bones.lowerArmR, -0.58 - 0.25 * arc, 0, 0);
                    setBoneOffset(bones.upperArmL, 0.42, -torsoYaw * 0.4, -0.42);
                    setBoneOffset(bones.lowerArmL, -0.35, 0, 0);
                    setBoneOffset(bones.upperLegL, -0.38 * arc, 0, 0);
                    setBoneOffset(bones.lowerLegL, 0.32 * arc, 0, 0);
                    setBoneOffset(bones.upperLegR, 0.34 * arc, 0, 0);
                    setBoneOffset(bones.lowerLegR, 0.22 * arc, 0, 0);
                } else if (!isGrounded) {
                    setBoneOffset(bones.torso, 0.08, 0, 0);
                    if (bones.chest) setBoneOffset(bones.chest, 0.04, 0, 0);
                    setBoneOffset(bones.upperArmL, -0.68, 0, -0.52);
                    setBoneOffset(bones.upperArmR, -0.58, 0, 0.52);
                    setBoneOffset(bones.upperLegL, -0.52, 0, 0);
                    setBoneOffset(bones.lowerLegL, 0.88, 0, 0);
                    setBoneOffset(bones.upperLegR, 0.24, 0, 0);
                    setBoneOffset(bones.lowerLegR, 0.38, 0, 0);
                } else if (speedNorm > 0.08) {
                    const amp = 0.54 + Math.min(0.42, speedNorm * 0.36);
                    const sw = Math.sin(walkPhase) * amp;
                    setBoneOffset(bones.torso, 0.07 + speedNorm * 0.08, -sw * 0.11, 0);
                    if (bones.chest) setBoneOffset(bones.chest, 0.03, sw * 0.08, 0);
                    setBoneOffset(bones.upperLegL, -sw, 0, 0);
                    setBoneOffset(bones.lowerLegL, Math.max(0.06, Math.cos(walkPhase) * 0.78), 0, 0);
                    setBoneOffset(bones.upperLegR, sw, 0, 0);
                    setBoneOffset(bones.lowerLegR, Math.max(0.06, -Math.cos(walkPhase) * 0.78), 0, 0);
                    setBoneOffset(bones.upperArmL, sw * 0.82, 0, -0.14);
                    setBoneOffset(bones.lowerArmL, -0.34 - Math.max(0, Math.sin(walkPhase)) * 0.22, 0, 0);
                    setBoneOffset(bones.upperArmR, -sw * 0.82, 0, 0.14);
                    setBoneOffset(bones.lowerArmR, -0.36 - Math.max(0, -Math.sin(walkPhase)) * 0.22, 0, 0);
                } else {
                    const br = Math.sin(tSec * 2.1);
                    setBoneOffset(bones.torso, br * 0.025, 0, 0);
                    if (bones.chest) setBoneOffset(bones.chest, br * 0.018, 0, 0);
                    setBoneOffset(bones.upperArmL, 0.06 + br * 0.02, 0, -0.12);
                    setBoneOffset(bones.lowerArmL, -0.14, 0, 0);
                    setBoneOffset(bones.upperArmR, 0.06 - br * 0.02, 0, 0.12);
                    setBoneOffset(bones.lowerArmR, -0.16, 0, 0);
                    setBoneOffset(bones.upperLegL, 0, 0, 0);
                    setBoneOffset(bones.lowerLegL, 0, 0, 0);
                    setBoneOffset(bones.upperLegR, 0, 0, 0);
                    setBoneOffset(bones.lowerLegR, 0, 0, 0);
                }
            }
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
            hasMixer: () => Boolean(mixer),
            getBoneNames: () => Object.keys(bones),
            dispose
        };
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
        createHuanGuideMesh
    };
})(typeof window !== 'undefined' ? window : globalThis);

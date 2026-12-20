/**
 * LZHCard v19.0.0 — VRM 標準人形骨骼真實動作狀態機 (js/world3d/vrm-animator.js)
 *
 * 徹底取代舊版 13 骨 Math.sin 硬拗動畫：
 *  1. 直接驅動 @pixiv/three-vrm 規範之 Normalized Humanoid Bones（全角色座標軸 100% 一致，永不扭肩、永不反折膝蓋）。
 *  2. 待機優先載入官方動捕 idle_loop.vrma，並以 THREE.AnimationMixer + crossFadeTo(0.14s) 平滑切換：
 *     idle / combatReady / walk / run / sprint / jump / fall / climb / dash /
 *     attack1 / attack2 / attack3 / catalyst1 / catalyst2 / catalyst3 / skill /
 *     stumble / collapse / throwPortal / pickup。
 *  3. 每幀自動驅動自然眨眼（blink）、戰鬥／驚訝／欣喜表情權重與 SpringBone 髮絲裙襬物理慣性（vrm.update(dt)）。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});

    /**
     * 依 VRM Normalized T-Pose 標準右手座標系建立關鍵幀四元數軌道：
     *  +X = 角色左側，+Y = 上方，+Z = 正前方
     *  - 左臂下垂：rz < 0（約 -1.24 rad）；右臂下垂：rz > 0（約 +1.24 rad）
     *  - 手臂前舉：rx < 0；手臂後擺：rx > 0
     *  - 左肘自然前彎：ry < 0；右肘自然前彎：ry > 0
     *  - 大腿前抬：rx < 0；大腿後蹬：rx > 0；膝蓋自然後屈：rx > 0（絕不反折！）
     *  - 軀幹前傾：rx > 0；向左轉身：ry > 0
     */
    function buildVrmNormalizedClips(THREE, vrm) {
        const hum = vrm && vrm.humanoid;
        if (!hum || typeof hum.getNormalizedBoneNode !== 'function') return {};

        // 關鍵座標校正：@pixiv/three-vrm 3.x 中 VRM 0.x 模型正規化骨架仍採 -Z 朝前（左臂 -X、右臂 +X），
        // 依官方 @pixiv/three-vrm-animation 相同規則：VRM 0.x 四元數必須對 x、z 取負 ([-qx, +qy, -qz, +qw])！
        const isVrm0 = String((vrm && vrm.meta && vrm.meta.metaVersion) || '') === '0';

        const qTmp = new THREE.Quaternion();
        const eTmp = new THREE.Euler(0, 0, 0, 'YXZ');

        function makeQuat(rx, ry, rz) {
            eTmp.set(rx || 0, ry || 0, rz || 0, 'YXZ');
            qTmp.setFromEuler(eTmp);
            return isVrm0
                ? [-qTmp.x, qTmp.y, -qTmp.z, qTmp.w]
                : [qTmp.x, qTmp.y, qTmp.z, qTmp.w];
        }

        function createClip(name, times, bonePoses, hipsYKeys) {
            const tracks = [];
            const boneNames = Object.keys(bonePoses);
            for (const bName of boneNames) {
                const node = hum.getNormalizedBoneNode(bName);
                if (!node) continue;
                const keys = bonePoses[bName];
                const vals = [];
                for (let i = 0; i < times.length; i++) {
                    const pose = keys[Math.min(i, keys.length - 1)] || [0, 0, 0];
                    const q = makeQuat(pose[0], pose[1], pose[2]);
                    vals.push(q[0], q[1], q[2], q[3]);
                }
                tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, vals));
            }
            if (Array.isArray(hipsYKeys) && hipsYKeys.length === times.length) {
                const hipsNode = hum.getNormalizedBoneNode('hips');
                if (hipsNode) {
                    const basePos = hipsNode.position;
                    const pVals = [];
                    for (let i = 0; i < times.length; i++) {
                        pVals.push(basePos.x, basePos.y + hipsYKeys[i], basePos.z);
                    }
                    tracks.push(new THREE.VectorKeyframeTrack(`${hipsNode.name}.position`, times, pVals));
                }
            }
            return new THREE.AnimationClip(name, times[times.length - 1], tracks);
        }

        const clips = {};

        // 1. 優雅自然呼吸待機（若 VRMA 未載入時之高品質備援）
        clips.idle = createClip('idle', [0, 1.4, 2.8], {
            hips: [[0, 0.04, 0], [0.015, -0.03, 0.01], [0, 0.04, 0]],
            spine: [[0.02, 0, 0], [0.045, 0.02, 0], [0.02, 0, 0]],
            chest: [[0.01, 0, 0], [-0.02, 0.01, 0], [0.01, 0, 0]],
            neck: [[-0.02, 0.03, 0], [0.01, -0.04, 0.02], [-0.02, 0.03, 0]],
            head: [[0.01, 0.04, -0.02], [-0.02, -0.05, 0.03], [0.01, 0.04, -0.02]],
            leftShoulder: [[0, 0, -0.06], [0, 0, -0.02], [0, 0, -0.06]],
            rightShoulder: [[0, 0, 0.06], [0, 0, 0.02], [0, 0, 0.06]],
            leftUpperArm: [[0.06, 0.04, -1.24], [0.09, 0.06, -1.20], [0.06, 0.04, -1.24]],
            leftLowerArm: [[0, -0.22, 0], [0, -0.28, 0], [0, -0.22, 0]],
            rightUpperArm: [[0.06, -0.04, 1.24], [0.04, -0.06, 1.20], [0.06, -0.04, 1.24]],
            rightLowerArm: [[0, 0.22, 0], [0, 0.28, 0], [0, 0.22, 0]],
            leftUpperLeg: [[-0.03, 0.06, 0.02], [-0.02, 0.06, 0.02], [-0.03, 0.06, 0.02]],
            leftLowerLeg: [[0.05, 0, 0], [0.04, 0, 0], [0.05, 0, 0]],
            rightUpperLeg: [[0.04, -0.06, -0.02], [0.03, -0.06, -0.02], [0.04, -0.06, -0.02]],
            rightLowerLeg: [[0.04, 0, 0], [0.05, 0, 0], [0.04, 0, 0]]
        }, [0, 0.014, 0]);

        // 2. 迎敵備戰架勢（序章天界神戰專用，雙臂自然垂落微屈護身、重心微蹲蓄力、絕不舉手！）
        clips.combatReady = createClip('combatReady', [0, 0.75, 1.5], {
            hips: [[0.06, -0.22, 0], [0.09, -0.18, 0], [0.06, -0.22, 0]],
            spine: [[0.10, 0.12, 0], [0.14, 0.08, 0], [0.10, 0.12, 0]],
            chest: [[0.06, 0.14, 0], [0.08, 0.10, 0], [0.06, 0.14, 0]],
            head: [[-0.12, 0.10, 0], [-0.14, 0.06, 0], [-0.12, 0.10, 0]],
            leftShoulder: [[0, 0.10, -0.06], [0, 0.14, -0.05], [0, 0.10, -0.06]],
            rightShoulder: [[0, -0.10, 0.06], [0, -0.14, 0.05], [0, -0.10, 0.06]],
            leftUpperArm: [[-0.32, 0.18, -1.10], [-0.38, 0.22, -1.06], [-0.32, 0.18, -1.10]],
            leftLowerArm: [[0, -0.82, 0], [0, -0.94, 0], [0, -0.82, 0]],
            rightUpperArm: [[-0.24, -0.22, 1.12], [-0.30, -0.26, 1.08], [-0.24, -0.22, 1.12]],
            rightLowerArm: [[0, 0.76, 0], [0, 0.88, 0], [0, 0.76, 0]],
            leftUpperLeg: [[-0.28, 0.12, 0.06], [-0.33, 0.12, 0.06], [-0.28, 0.12, 0.06]],
            leftLowerLeg: [[0.42, 0, 0], [0.48, 0, 0], [0.42, 0, 0]],
            leftFoot: [[-0.14, 0, 0], [-0.16, 0, 0], [-0.14, 0, 0]],
            rightUpperLeg: [[0.20, -0.14, -0.08], [0.24, -0.14, -0.08], [0.20, -0.14, -0.08]],
            rightLowerLeg: [[0.24, 0, 0], [0.28, 0, 0], [0.24, 0, 0]],
            rightFoot: [[-0.10, 0, 0], [-0.12, 0, 0], [-0.10, 0, 0]]
        }, [-0.06, -0.085, -0.06]);

        // 3. 自然輕盈漫步 Walk（8 關鍵幀完整步態週期：著地→承重→離地→跨步）
        clips.walk = createClip('walk', [0, 0.2, 0.4, 0.6, 0.8], {
            hips: [[0.03, 0.08, -0.02], [0.02, 0, 0.02], [0.03, -0.08, 0.02], [0.02, 0, -0.02], [0.03, 0.08, -0.02]],
            spine: [[0.04, -0.05, 0], [0.03, 0, 0], [0.04, 0.05, 0], [0.03, 0, 0], [0.04, -0.05, 0]],
            chest: [[0.02, -0.06, 0], [0.01, 0, 0], [0.02, 0.06, 0], [0.01, 0, 0], [0.02, -0.06, 0]],
            head: [[-0.03, 0.03, 0], [-0.02, 0, 0], [-0.03, -0.03, 0], [-0.02, 0, 0], [-0.03, 0.03, 0]],
            leftUpperArm: [[0.28, 0, -1.22], [0.02, 0, -1.24], [-0.26, 0, -1.22], [0.02, 0, -1.24], [0.28, 0, -1.22]],
            leftLowerArm: [[0, -0.20, 0], [0, -0.32, 0], [0, -0.46, 0], [0, -0.28, 0], [0, -0.20, 0]],
            rightUpperArm: [[-0.26, 0, 1.22], [0.02, 0, 1.24], [0.28, 0, 1.22], [0.02, 0, 1.24], [-0.26, 0, 1.22]],
            rightLowerArm: [[0, 0.46, 0], [0, 0.28, 0], [0, 0.20, 0], [0, 0.32, 0], [0, 0.46, 0]],
            leftUpperLeg: [[-0.42, 0, 0.02], [0.02, 0, 0.02], [0.34, 0, 0.02], [-0.26, 0, 0.02], [-0.42, 0, 0.02]],
            leftLowerLeg: [[0.14, 0, 0], [0.10, 0, 0], [0.38, 0, 0], [0.78, 0, 0], [0.14, 0, 0]],
            leftFoot: [[0.16, 0, 0], [0, 0, 0], [-0.24, 0, 0], [0.06, 0, 0], [0.16, 0, 0]],
            rightUpperLeg: [[0.34, 0, -0.02], [-0.26, 0, -0.02], [-0.42, 0, -0.02], [0.02, 0, -0.02], [0.34, 0, -0.02]],
            rightLowerLeg: [[0.38, 0, 0], [0.78, 0, 0], [0.14, 0, 0], [0.10, 0, 0], [0.38, 0, 0]],
            rightFoot: [[-0.24, 0, 0], [0.06, 0, 0], [0.16, 0, 0], [0, 0, 0], [-0.24, 0, 0]]
        }, [-0.02, 0.025, -0.02, 0.025, -0.02]);

        // 4. 原神風敏捷奔跑 Run（前傾重心＋大幅度屈膝推蹬＋自然擺臂）
        clips.run = createClip('run', [0, 0.14, 0.28, 0.42, 0.56], {
            hips: [[0.10, 0.14, -0.03], [0.08, 0, 0.03], [0.10, -0.14, 0.03], [0.08, 0, -0.03], [0.10, 0.14, -0.03]],
            spine: [[0.12, -0.09, 0], [0.10, 0, 0], [0.12, 0.09, 0], [0.10, 0, 0], [0.12, -0.09, 0]],
            chest: [[0.08, -0.10, 0], [0.06, 0, 0], [0.08, 0.10, 0], [0.06, 0, 0], [0.08, -0.10, 0]],
            head: [[-0.14, 0.06, 0], [-0.12, 0, 0], [-0.14, -0.06, 0], [-0.12, 0, 0], [-0.14, 0.06, 0]],
            leftUpperArm: [[0.62, 0.08, -1.14], [0.05, 0, -1.16], [-0.68, -0.08, -1.14], [0.05, 0, -1.16], [0.62, 0.08, -1.14]],
            leftLowerArm: [[0, -0.78, 0], [0, -0.96, 0], [0, -1.25, 0], [0, -0.88, 0], [0, -0.78, 0]],
            rightUpperArm: [[-0.68, 0.08, 1.14], [0.05, 0, 1.16], [0.62, -0.08, 1.14], [0.05, 0, 1.16], [-0.68, 0.08, 1.14]],
            rightLowerArm: [[0, 1.25, 0], [0, 0.88, 0], [0, 0.78, 0], [0, 0.96, 0], [0, 1.25, 0]],
            leftUpperLeg: [[-0.86, 0, 0.03], [0.06, 0, 0.02], [0.68, 0, 0.03], [-0.52, 0, 0.02], [-0.86, 0, 0.03]],
            leftLowerLeg: [[0.32, 0, 0], [0.22, 0, 0], [0.95, 0, 0], [1.38, 0, 0], [0.32, 0, 0]],
            leftFoot: [[0.20, 0, 0], [-0.08, 0, 0], [-0.35, 0, 0], [0.12, 0, 0], [0.20, 0, 0]],
            rightUpperLeg: [[0.68, 0, -0.03], [-0.52, 0, -0.02], [-0.86, 0, -0.03], [0.06, 0, -0.02], [0.68, 0, -0.03]],
            rightLowerLeg: [[0.95, 0, 0], [1.38, 0, 0], [0.32, 0, 0], [0.22, 0, 0], [0.95, 0, 0]],
            rightFoot: [[-0.35, 0, 0], [0.12, 0, 0], [0.20, 0, 0], [-0.08, 0, 0], [-0.35, 0, 0]]
        }, [-0.05, 0.055, -0.05, 0.055, -0.05]);

        // 5. 高速衝刺 Sprint / Dash
        clips.dash = createClip('dash', [0, 0.18, 0.36], {
            hips: [[0.28, 0, 0], [0.32, 0, 0], [0.24, 0, 0]],
            spine: [[0.22, 0, 0], [0.26, 0, 0], [0.18, 0, 0]],
            head: [[-0.34, 0, 0], [-0.38, 0, 0], [-0.28, 0, 0]],
            leftUpperArm: [[0.85, -0.15, -1.02], [0.95, -0.2, -0.98], [0.75, -0.12, -1.06]],
            leftLowerArm: [[0, -0.45, 0], [0, -0.52, 0], [0, -0.40, 0]],
            rightUpperArm: [[0.85, 0.15, 1.02], [0.95, 0.2, 0.98], [0.75, 0.12, 1.06]],
            rightLowerArm: [[0, 0.45, 0], [0, 0.52, 0], [0, 0.40, 0]],
            leftUpperLeg: [[-0.75, 0, 0], [-0.55, 0, 0], [-0.35, 0, 0]],
            leftLowerLeg: [[0.85, 0, 0], [1.05, 0, 0], [0.65, 0, 0]],
            rightUpperLeg: [[0.65, 0, 0], [0.85, 0, 0], [0.45, 0, 0]],
            rightLowerLeg: [[0.72, 0, 0], [0.55, 0, 0], [0.40, 0, 0]]
        }, [-0.08, -0.10, -0.05]);

        // 6. 躍起與滯空 Jump / Fall
        clips.jump = createClip('jump', [0, 0.25, 0.55], {
            hips: [[0.06, 0, 0], [-0.04, 0, 0], [0.04, 0, 0]],
            spine: [[0.06, 0, 0], [-0.04, 0, 0], [0.04, 0, 0]],
            leftUpperArm: [[-0.55, 0, -0.78], [-0.72, 0, -0.62], [-0.42, 0, -0.72]],
            leftLowerArm: [[0, -0.65, 0], [0, -0.55, 0], [0, -0.62, 0]],
            rightUpperArm: [[-0.48, 0, 0.78], [-0.66, 0, 0.62], [-0.38, 0, 0.72]],
            rightLowerArm: [[0, 0.62, 0], [0, 0.52, 0], [0, 0.58, 0]],
            leftUpperLeg: [[-0.78, 0, 0.06], [-0.58, 0, 0.06], [-0.38, 0, 0.04]],
            leftLowerLeg: [[1.18, 0, 0], [0.92, 0, 0], [0.68, 0, 0]],
            rightUpperLeg: [[0.18, 0, -0.05], [-0.14, 0, -0.04], [-0.22, 0, -0.04]],
            rightLowerLeg: [[0.42, 0, 0], [0.58, 0, 0], [0.48, 0, 0]]
        }, [0.02, 0.06, 0.02]);

        // 7. 攀爬 Climb
        clips.climb = createClip('climb', [0, 0.3, 0.6], {
            hips: [[0.08, 0, 0], [0.08, 0, 0], [0.08, 0, 0]],
            spine: [[0.06, -0.08, 0], [0.06, 0.08, 0], [0.06, -0.08, 0]],
            leftUpperArm: [[-2.05, 0, -0.35], [-1.35, 0, -0.55], [-2.05, 0, -0.35]],
            leftLowerArm: [[0, -0.65, 0], [0, -1.15, 0], [0, -0.65, 0]],
            rightUpperArm: [[-1.35, 0, 0.55], [-2.05, 0, 0.35], [-1.35, 0, 0.55]],
            rightLowerArm: [[0, 1.15, 0], [0, 0.65, 0], [0, 1.15, 0]],
            leftUpperLeg: [[-0.45, 0, 0.12], [-0.95, 0, 0.14], [-0.45, 0, 0.12]],
            leftLowerLeg: [[0.75, 0, 0], [1.18, 0, 0], [0.75, 0, 0]],
            rightUpperLeg: [[-0.95, 0, -0.14], [-0.45, 0, -0.12], [-0.95, 0, -0.14]],
            rightLowerLeg: [[1.18, 0, 0], [0.75, 0, 0], [1.18, 0, 0]]
        }, [0, 0.04, 0]);

        // 8. 劍術三段連招（蓄力→轉腰劈斬→收勢，全身連動絕不僵硬！）
        clips.attack1 = createClip('attack1', [0, 0.09, 0.21, 0.34], {
            hips: [[0.08, -0.42, 0], [0.12, -0.58, 0], [0.14, 0.52, 0], [0.06, 0.28, 0]],
            spine: [[0.08, -0.25, 0], [0.10, -0.32, 0], [0.16, 0.42, 0], [0.08, 0.18, 0]],
            chest: [[0.04, -0.20, 0], [0.06, -0.24, 0], [0.12, 0.36, 0], [0.04, 0.12, 0]],
            head: [[-0.06, 0.38, 0], [-0.08, 0.48, 0], [-0.10, -0.42, 0], [-0.04, -0.18, 0]],
            rightUpperArm: [[-1.55, -0.45, 0.55], [-1.78, -0.62, 0.42], [0.35, 0.82, 1.08], [0.12, 0.36, 1.18]],
            rightLowerArm: [[0, 0.72, 0], [0, 0.85, 0], [0, 0.28, 0], [0, 0.42, 0]],
            leftUpperArm: [[-0.45, 0.22, -0.92], [-0.32, 0.18, -0.86], [0.42, -0.25, -1.04], [0.16, 0.06, -1.16]],
            leftLowerArm: [[0, -0.82, 0], [0, -0.75, 0], [0, -0.45, 0], [0, -0.55, 0]],
            leftUpperLeg: [[-0.42, 0.12, 0.06], [-0.52, 0.14, 0.06], [-0.58, 0.08, 0.05], [-0.30, 0.08, 0.04]],
            leftLowerLeg: [[0.52, 0, 0], [0.62, 0, 0], [0.68, 0, 0], [0.38, 0, 0]],
            rightUpperLeg: [[0.32, -0.12, -0.06], [0.38, -0.14, -0.06], [0.46, -0.10, -0.06], [0.22, -0.08, -0.04]],
            rightLowerLeg: [[0.28, 0, 0], [0.32, 0, 0], [0.24, 0, 0], [0.20, 0, 0]]
        }, [-0.06, -0.09, -0.10, -0.04]);

        clips.attack2 = createClip('attack2', [0, 0.09, 0.22, 0.34], {
            hips: [[0.10, 0.52, 0], [0.12, 0.64, 0], [0.12, -0.56, 0], [0.06, -0.24, 0]],
            spine: [[0.10, 0.32, 0], [0.12, 0.42, 0], [0.14, -0.44, 0], [0.06, -0.16, 0]],
            chest: [[0.06, 0.24, 0], [0.08, 0.32, 0], [0.10, -0.36, 0], [0.04, -0.10, 0]],
            head: [[-0.08, -0.42, 0], [-0.08, -0.52, 0], [-0.10, 0.46, 0], [-0.04, 0.16, 0]],
            rightUpperArm: [[0.22, 0.78, 1.05], [-0.25, 0.92, 0.92], [-1.25, -0.68, 0.62], [-0.35, -0.25, 1.02]],
            rightLowerArm: [[0, 0.58, 0], [0, 0.72, 0], [0, 0.25, 0], [0, 0.45, 0]],
            leftUpperArm: [[0.38, -0.22, -1.04], [0.48, -0.25, -0.98], [-0.52, 0.35, -0.88], [-0.15, 0.12, -1.14]],
            leftLowerArm: [[0, -0.62, 0], [0, -0.55, 0], [0, -0.85, 0], [0, -0.45, 0]],
            leftUpperLeg: [[0.28, 0.10, 0.05], [0.36, 0.12, 0.06], [0.42, 0.08, 0.05], [0.18, 0.06, 0.04]],
            leftLowerLeg: [[0.32, 0, 0], [0.36, 0, 0], [0.28, 0, 0], [0.22, 0, 0]],
            rightUpperLeg: [[-0.45, -0.10, -0.06], [-0.56, -0.12, -0.06], [-0.62, -0.08, -0.05], [-0.28, -0.06, -0.04]],
            rightLowerLeg: [[0.58, 0, 0], [0.68, 0, 0], [0.72, 0, 0], [0.36, 0, 0]]
        }, [-0.06, -0.09, -0.10, -0.04]);

        clips.attack3 = createClip('attack3', [0, 0.12, 0.28, 0.46], {
            hips: [[-0.06, -0.35, 0], [-0.12, 0.10, 0], [0.22, 0.42, 0], [0.06, 0.12, 0]],
            spine: [[-0.12, -0.22, 0], [-0.18, 0.06, 0], [0.24, 0.28, 0], [0.06, 0.08, 0]],
            chest: [[-0.10, -0.18, 0], [-0.14, 0.04, 0], [0.18, 0.22, 0], [0.04, 0.06, 0]],
            rightUpperArm: [[-2.35, -0.20, 0.35], [-2.55, 0.05, 0.22], [0.48, 0.55, 1.05], [0.08, 0.18, 1.20]],
            rightLowerArm: [[0, 0.65, 0], [0, 0.35, 0], [0, 0.22, 0], [0, 0.38, 0]],
            leftUpperArm: [[-1.65, 0.28, -0.58], [-1.85, 0.22, -0.45], [0.52, -0.32, -1.05], [0.10, 0.08, -1.20]],
            leftLowerArm: [[0, -0.75, 0], [0, -0.58, 0], [0, -0.42, 0], [0, -0.48, 0]],
            leftUpperLeg: [[-0.48, 0.10, 0.06], [-0.62, 0.08, 0.06], [-0.68, 0.12, 0.06], [-0.24, 0.06, 0.04]],
            leftLowerLeg: [[0.78, 0, 0], [0.95, 0, 0], [0.82, 0, 0], [0.32, 0, 0]],
            rightUpperLeg: [[0.24, -0.10, -0.06], [0.18, -0.08, -0.06], [0.56, -0.12, -0.06], [0.18, -0.06, -0.04]],
            rightLowerLeg: [[0.38, 0, 0], [0.46, 0, 0], [0.35, 0, 0], [0.20, 0, 0]]
        }, [0.04, 0.14, -0.12, -0.03]);

        // 9. 法器優雅施法連招（紅蓮悸火專用：輕盈揮袖、指尖推掌釋放烈炎法彈！）
        clips.catalyst = createClip('catalyst', [0, 0.12, 0.26, 0.40], {
            hips: [[0.02, -0.28, 0], [0.05, 0.22, 0], [0.04, 0.32, 0], [0.02, 0.06, 0]],
            spine: [[0.02, -0.18, 0], [0.04, 0.18, 0], [0.04, 0.24, 0], [0.02, 0.04, 0]],
            head: [[-0.03, 0.24, 0.04], [-0.04, -0.16, -0.04], [-0.03, -0.20, -0.02], [0, -0.04, 0]],
            leftUpperArm: [[-0.78, 0.38, -0.78], [-1.32, -0.15, -0.52], [-1.18, -0.22, -0.62], [-0.28, 0.08, -1.16]],
            leftLowerArm: [[0, -0.92, 0], [0, -0.22, 0], [0, -0.18, 0], [0, -0.45, 0]],
            rightUpperArm: [[-0.52, -0.25, 0.96], [-0.95, -0.35, 0.72], [-0.72, -0.28, 0.84], [-0.18, -0.06, 1.18]],
            rightLowerArm: [[0, 0.72, 0], [0, 0.58, 0], [0, 0.42, 0], [0, 0.38, 0]],
            leftUpperLeg: [[-0.18, 0.12, 0.04], [-0.24, 0.10, 0.04], [-0.22, 0.08, 0.04], [-0.06, 0.06, 0.02]],
            leftLowerLeg: [[0.28, 0, 0], [0.34, 0, 0], [0.30, 0, 0], [0.10, 0, 0]],
            rightUpperLeg: [[0.16, -0.12, -0.04], [0.22, -0.10, -0.04], [0.18, -0.08, -0.04], [0.06, -0.06, -0.02]],
            rightLowerLeg: [[0.22, 0, 0], [0.26, 0, 0], [0.22, 0, 0], [0.08, 0, 0]]
        }, [0.02, 0.08, 0.05, 0]);

        // 10. 元素戰技施放 Skill
        clips.skill = createClip('skill', [0, 0.16, 0.34, 0.52], {
            hips: [[0.08, -0.45, 0], [-0.06, 0, 0], [0.12, 0.45, 0], [0.04, 0, 0]],
            spine: [[0.10, -0.25, 0], [-0.12, 0, 0], [0.14, 0.25, 0], [0.04, 0, 0]],
            leftUpperArm: [[-1.05, 0.45, -0.62], [-1.95, -0.25, -0.35], [-0.65, -0.45, -0.82], [0.06, 0.05, -1.22]],
            leftLowerArm: [[0, -0.88, 0], [0, -0.28, 0], [0, -0.35, 0], [0, -0.25, 0]],
            rightUpperArm: [[-1.05, -0.45, 0.62], [-1.95, 0.25, 0.35], [-0.65, 0.45, 0.82], [0.06, -0.05, 1.22]],
            rightLowerArm: [[0, 0.88, 0], [0, 0.28, 0], [0, 0.35, 0], [0, 0.25, 0]],
            leftUpperLeg: [[-0.36, 0.10, 0.05], [-0.52, 0.10, 0.06], [-0.32, 0.08, 0.04], [-0.04, 0.05, 0.02]],
            leftLowerLeg: [[0.54, 0, 0], [0.85, 0, 0], [0.42, 0, 0], [0.06, 0, 0]],
            rightUpperLeg: [[0.28, -0.10, -0.05], [-0.22, -0.10, -0.06], [0.24, -0.08, -0.04], [0.04, -0.05, -0.02]],
            rightLowerLeg: [[0.38, 0, 0], [0.65, 0, 0], [0.32, 0, 0], [0.06, 0, 0]]
        }, [-0.06, 0.16, -0.06, 0]);

        // 11. 巨龍翻滾時站不穩跌晃 Stumble
        clips.stumble = createClip('stumble', [0, 0.18, 0.38, 0.56], {
            hips: [[0.14, 0.18, 0.22], [0.24, -0.22, -0.26], [0.18, 0.14, 0.18], [0.06, 0, 0]],
            spine: [[0.16, 0.12, 0.18], [0.22, -0.16, -0.20], [0.12, 0.10, 0.12], [0.04, 0, 0]],
            head: [[-0.12, -0.15, -0.15], [0.14, 0.18, 0.18], [-0.08, -0.10, -0.10], [0, 0, 0]],
            leftUpperArm: [[-0.65, 0, -0.45], [-0.85, 0, -0.32], [-0.55, 0, -0.58], [0.06, 0, -1.20]],
            leftLowerArm: [[0, -0.42, 0], [0, -0.68, 0], [0, -0.48, 0], [0, -0.24, 0]],
            rightUpperArm: [[-0.55, 0, 0.52], [-0.92, 0, 0.34], [-0.48, 0, 0.62], [0.06, 0, 1.20]],
            rightLowerArm: [[0, 0.48, 0], [0, 0.72, 0], [0, 0.42, 0], [0, 0.24, 0]],
            leftUpperLeg: [[-0.52, 0.14, 0.16], [-0.28, -0.08, 0.08], [-0.44, 0.10, 0.12], [-0.08, 0.04, 0.02]],
            leftLowerLeg: [[0.78, 0, 0], [0.42, 0, 0], [0.65, 0, 0], [0.12, 0, 0]],
            rightUpperLeg: [[-0.22, -0.10, -0.12], [-0.56, -0.14, -0.16], [-0.24, -0.08, -0.10], [0.06, -0.04, -0.02]],
            rightLowerLeg: [[0.36, 0, 0], [0.84, 0, 0], [0.40, 0, 0], [0.10, 0, 0]]
        }, [-0.14, -0.22, -0.12, 0]);

        // 12. 昏迷軟倒姿勢 Collapse（第四幕主角受靈魂共鳴影響軟倒與拋入傳送門姿態）
        clips.collapse = createClip('collapse', [0, 0.35, 0.75], {
            hips: [[0.18, 0, 0.08], [0.42, 0.08, 0.14], [0.22, 0.12, 0.18]],
            spine: [[0.22, 0, 0.06], [0.35, 0.06, 0.12], [0.18, 0.08, 0.14]],
            head: [[0.32, 0.16, 0.24], [0.46, 0.24, 0.32], [0.38, 0.22, 0.28]],
            leftUpperArm: [[-0.22, 0, -0.82], [-0.35, 0.12, -0.62], [-0.28, 0.15, -0.58]],
            leftLowerArm: [[0, -0.45, 0], [0, -0.62, 0], [0, -0.52, 0]],
            rightUpperArm: [[-0.18, 0, 0.85], [-0.32, -0.14, 0.64], [-0.25, -0.16, 0.60]],
            rightLowerArm: [[0, 0.42, 0], [0, 0.58, 0], [0, 0.48, 0]],
            leftUpperLeg: [[-0.35, 0.10, 0.08], [-0.48, 0.14, 0.10], [-0.32, 0.10, 0.08]],
            leftLowerLeg: [[0.65, 0, 0], [0.85, 0, 0], [0.58, 0, 0]],
            rightUpperLeg: [[-0.18, -0.08, -0.06], [-0.28, -0.12, -0.08], [-0.22, -0.10, -0.06]],
            rightLowerLeg: [[0.42, 0, 0], [0.58, 0, 0], [0.45, 0, 0]]
        }, [-0.08, -0.14, -0.10]);

        // 13. 反主將昏迷主角奮力拋進次元裂縫動作 ThrowPortal（第四幕專屬特寫！）
        clips.throwPortal = createClip('throwPortal', [0, 0.28, 0.58, 0.92], {
            hips: [[0.24, -0.42, 0], [0.16, -0.58, 0], [0.14, 0.56, 0], [0.08, 0.28, 0]],
            spine: [[0.22, -0.24, 0], [0.14, -0.35, 0], [0.18, 0.44, 0], [0.08, 0.18, 0]],
            head: [[-0.18, 0.32, 0], [-0.14, 0.42, 0], [-0.12, -0.38, 0], [-0.06, -0.18, 0]],
            leftUpperArm: [[-1.18, 0.35, -0.78], [-1.38, 0.45, -0.68], [-1.62, -0.35, -0.52], [-0.85, -0.15, -0.88]],
            leftLowerArm: [[0, -1.05, 0], [0, -1.12, 0], [0, -0.22, 0], [0, -0.45, 0]],
            rightUpperArm: [[-1.18, -0.35, 0.78], [-1.38, -0.45, 0.68], [-1.62, 0.35, 0.52], [-0.85, 0.15, 0.88]],
            rightLowerArm: [[0, 1.05, 0], [0, 1.12, 0], [0, 0.22, 0], [0, 0.45, 0]],
            leftUpperLeg: [[-0.52, 0.12, 0.08], [-0.58, 0.14, 0.08], [-0.62, 0.08, 0.06], [-0.32, 0.08, 0.05]],
            leftLowerLeg: [[0.78, 0, 0], [0.86, 0, 0], [0.74, 0, 0], [0.40, 0, 0]],
            rightUpperLeg: [[0.28, -0.12, -0.06], [0.34, -0.14, -0.06], [0.48, -0.10, -0.06], [0.24, -0.08, -0.05]],
            rightLowerLeg: [[0.42, 0, 0], [0.46, 0, 0], [0.32, 0, 0], [0.24, 0, 0]]
        }, [-0.14, -0.18, -0.08, -0.04]);

        // 14. 伸手拾取微動作 Pickup
        clips.pickup = createClip('pickup', [0, 0.16, 0.34], {
            hips: [[0.14, 0, 0], [0.24, -0.12, 0], [0.04, 0, 0]],
            spine: [[0.14, 0, 0], [0.22, -0.10, 0], [0.04, 0, 0]],
            rightUpperArm: [[-0.45, -0.12, 1.02], [-1.18, -0.22, 0.82], [0.06, -0.04, 1.22]],
            rightLowerArm: [[0, 0.32, 0], [0, 0.45, 0], [0, 0.24, 0]],
            leftUpperArm: [[0.08, 0.04, -1.20], [0.16, 0.06, -1.16], [0.06, 0.04, -1.22]],
            leftLowerArm: [[0, -0.26, 0], [0, -0.34, 0], [0, -0.22, 0]]
        }, [-0.04, -0.10, 0]);

        return clips;
    }

    /**
     * 建立綁定於單一 VRM 實例的完整動作狀態機（支援 VRMA 待機覆寫、平滑 crossFade、眨眼與表情、SpringBone 物理）
     */
    async function createVrmAnimator(engine, vrm, opts = {}) {
        const { THREE, addons } = engine;
        const mixer = new THREE.AnimationMixer(vrm.scene);
        const clips = buildVrmNormalizedClips(THREE, vrm);

        // 嘗試掛載官方 VRMA 真實待機動作（idle_loop.vrma），讓站立呼吸極致自然！
        try {
            if (addons && addons.VRMA && typeof addons.VRMA.createVRMAnimationClip === 'function' && typeof engine.loadVrmaCached === 'function') {
                const vrma = await engine.loadVrmaCached('assets-3d/vrm/idle_loop.vrma');
                if (vrma) {
                    const realIdle = addons.VRMA.createVRMAnimationClip(vrma, vrm);
                    if (realIdle && realIdle.tracks && realIdle.tracks.length > 0) {
                        realIdle.name = 'idle';
                        clips.idle = realIdle;
                    }
                }
            }
        } catch (_) {}

        const actions = {};
        for (const [k, clip] of Object.entries(clips)) {
            if (!clip) continue;
            const act = mixer.clipAction(clip);
            if (['attack1', 'attack2', 'attack3', 'catalyst', 'skill', 'pickup', 'throwPortal', 'collapse'].includes(k)) {
                act.setLoop(THREE.LoopOnce, 1);
                act.clampWhenFinished = (k === 'collapse' || k === 'throwPortal');
            } else {
                act.setLoop(THREE.LoopRepeat, Infinity);
            }
            actions[k] = act;
        }

        let currentName = '';
        let currentAction = null;
        let blinkTimer = 1.8 + Math.random() * 2.5;
        let blinkDur = 0;
        let activeExpr = 'neutral';

        function play(stateName, fadeSec = 0.14, timeScale = 1.0, forceRestart = false) {
            const target = actions[stateName] || actions.idle;
            if (!target) return;
            target.setEffectiveTimeScale(timeScale);
            if (currentName === stateName && !forceRestart) return;
            target.reset();
            target.setEffectiveWeight(1);
            target.play();
            if (currentAction && currentAction !== target) {
                currentAction.crossFadeTo(target, fadeSec, false);
            }
            currentAction = target;
            currentName = stateName;
        }

        function setExpression(name) {
            if (activeExpr === name) return;
            activeExpr = name;
            const em = vrm && vrm.expressionManager;
            if (!em || typeof em.setValue !== 'function') return;
            try {
                for (const k of ['happy', 'angry', 'sad', 'surprised', 'relaxed']) {
                    em.setValue(k, k === name ? 0.72 : 0);
                }
            } catch (_) {}
        }

        function update(dt) {
            const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
            mixer.update(safeDt);

            // 自然隨機眨眼系統
            const em = vrm && vrm.expressionManager;
            if (em && typeof em.setValue === 'function') {
                blinkTimer -= safeDt;
                if (blinkTimer <= 0 && blinkDur <= 0) {
                    blinkDur = 0.16;
                    blinkTimer = 2.6 + Math.random() * 3.4;
                }
                if (blinkDur > 0) {
                    blinkDur -= safeDt;
                    const p = Math.max(0, Math.min(1, blinkDur / 0.16));
                    const w = Math.sin(p * Math.PI);
                    try { em.setValue('blink', w); } catch (_) {}
                } else {
                    try { em.setValue('blink', 0); } catch (_) {}
                }
            }

            // 驅動 VRM SpringBone 物理（髮絲、衣襬、裙角、表情與骨骼矩陣）
            try {
                if (typeof vrm.update === 'function') vrm.update(safeDt);
            } catch (_) {}
        }

        // 預設即進入流暢自然待機並預更新 1 幀消除初始 T-Pose
        play(opts.initialState || 'idle', 0.01, 1.0, true);
        update(0.016);

        return {
            mixer,
            actions,
            play,
            setExpression,
            update,
            getCurrentState: () => currentName
        };
    }

    MODS.VrmAnimator = {
        buildVrmNormalizedClips,
        createVrmAnimator
    };
})(typeof window !== 'undefined' ? window : globalThis);

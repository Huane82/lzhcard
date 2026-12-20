/**
 * LZHCard v16.0.0 — 原神／動作遊戲級物理狀態機、多點觸控與連招無敵幀控制器 (js/world3d/controller.js)
 *
 * 徹底重構底層操作邏輯：
 *  1. 多點觸控完全解耦：左搖桿 / 視角拖曳 / 跳躍 / 衝刺 / 普攻 / 戰技各自追蹤 pointerId，可一邊跑一邊無延遲跳躍、衝刺、連招。
 *  2. 武器隨時可自由空揮：三段連招 + 預輸入緩衝 + 步法前移 + 月牙刀光特效；前方有結晶／史萊姆／魔王時順暢鎖定觸發互動。
 *  3. 點按衝刺＝0.38 秒無敵幀（i-frames）瞬移閃避＋殘影分身＋即時取消攻擊後搖；按住不放則無縫接續持續奔跑。
 *  4. 空中保留水平動量並允許方向微調 + 土狼時間（120ms）+ 跳躍預輸入緩衝（140ms）+ 彈簧阻尼防穿牆鏡頭。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});

    const MAX_STAMINA = 100;
    const GRAVITY = -28.0;
    const JUMP_IMPULSE = 11.4;
    const PLAYER_RADIUS = 0.56;
    const WORLD_BOUND = 118;
    const IFRAME_MS = 380;
    const STEP_OFFSET = 0.48;
    const MAX_SLOPE_TAN = Math.tan((42 * Math.PI) / 180);

    function normalizeAngle(a) {
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        return a;
    }

    function createWorldController(opts) {
        const { engine, mapData, getChar, onAttackHitEntity, onSkillHitEntity, onMagicStoneRepair, onInteractKey, onHudTick, isModalBlocked } = opts;
        const { THREE, camera } = engine;

        let playerRig = null;
        let huanGuide = null;
        let pauseMenuMode = false;

        // 位置與物理動量狀態（原神式鏡頭距離範圍 2.8m ~ 11.5m）
        const CAM_DIST_MIN = 2.8;
        const CAM_DIST_MAX = 11.5;
        let yaw = 0;
        let pitch = 0.24;
        let camTargetDist = 6.4;
        let camCurrentDist = 6.4;
        let camCurrentFov = 58;
        let camPosInitialized = false;

        let vx = 0;
        let vz = 0;
        let vy = 0;
        let isGrounded = true;
        let lastGroundedMs = Date.now();
        let jumpBufferUntil = 0;

        let isClimbing = false;
        let climbBox = null;
        let climbNormal = { x: 0, z: 1 };

        // 體力、衝刺無敵幀與奔跑狀態
        let stamina = MAX_STAMINA;
        let dashHeld = false;
        let dashPressedAt = 0;
        let dashTimer = 0;
        let dashCooldownUntil = 0;
        let invulnUntil = 0;
        let dashDirX = 0;
        let dashDirZ = 1;

        // 三段自由空揮連招與元素戰技狀態
        let comboStep = 0;
        let attackTimer = 0;
        let attackDuration = 0;
        let comboResetAt = 0;
        let attackQueued = false;
        let attackHitChecked = false;
        let skillTimer = 0;
        let skillCooldownUntil = 0;
        const SKILL_CD_MS = 6000;
        let hitstopUntil = 0;

        // 多點觸控 / 雙指縮放 / 鍵鼠輸入追蹤
        const keys = {};
        const joyVec = { x: 0, z: 0 };
        let joyPointerId = null;
        const camPointers = new Map(); // pointerId -> { x, y }
        let lastPinchDist = 0;
        let sensitivity = opts.initialSensitivity || 1.0;
        let sensX = Number(opts.initialSensX || sensitivity || 1.0);
        let sensY = Number(opts.initialSensY || sensitivity || 1.0);
        let autoRecenter = opts.initialAutoRecenter !== false;

        function setCamDist(d) {
            camTargetDist = Math.max(CAM_DIST_MIN, Math.min(CAM_DIST_MAX, Number(d) || 6.4));
            return camTargetDist;
        }

        function setCameraConfig(cfg = {}) {
            if (cfg.sensX !== undefined) sensX = Math.max(0.4, Math.min(2.4, Number(cfg.sensX) || 1.0));
            if (cfg.sensY !== undefined) sensY = Math.max(0.4, Math.min(2.4, Number(cfg.sensY) || 1.0));
            if (typeof cfg.autoRecenter === 'boolean') autoRecenter = cfg.autoRecenter;
            if (cfg.defaultCamDist !== undefined) setCamDist(cfg.defaultCamDist);
            sensitivity = sensX;
        }

        function isCssLandscape() {
            return Boolean(typeof document !== 'undefined' && document.body && document.body.classList.contains('lzh-w3d-css-landscape'));
        }

        // 當瀏覽器強制 CSS 90° 橫屏時，將物理螢幕座標轉成旋轉後橫屏座標
        function mapPointerXY(clientX, clientY) {
            if (!isCssLandscape()) return { x: clientX, y: clientY };
            const vw = global.innerWidth || 390;
            return { x: clientY, y: vw - clientX };
        }

        function setRig(rig, huan) {
            playerRig = rig;
            huanGuide = huan;
            if (playerRig && playerRig.playerGroup) {
                const startY = mapData.getSurfaceHeightAt(0, 14, 2);
                playerRig.playerGroup.position.set(0, startY, 14);
                playerRig.playerGroup.rotation.y = Math.PI;
            }
        }

        function setSensitivity(s) {
            sensitivity = Math.max(0.4, Math.min(2.2, Number(s) || 1.0));
        }

        function getDesiredWorldDir() {
            let ix = joyVec.x;
            let iz = joyVec.z;
            if (keys.KeyW || keys.ArrowUp) iz -= 1;
            if (keys.KeyS || keys.ArrowDown) iz += 1;
            if (keys.KeyA || keys.ArrowLeft) ix -= 1;
            if (keys.KeyD || keys.ArrowRight) ix += 1;
            const len = Math.hypot(ix, iz);
            if (len < 0.06) return { active: false, nx: 0, nz: 0, wx: 0, wz: 0, mag: 0 };
            const mag = Math.min(1, len);
            const nx = (ix / len) * mag;
            const nz = (iz / len) * mag;
            const sin = Math.sin(yaw);
            const cos = Math.cos(yaw);
            const wx = nx * cos + nz * sin;
            const wz = -nx * sin + nz * cos;
            return { active: true, nx, nz, wx, wz, mag };
        }

        function isInvulnerable(nowMs) {
            return (nowMs || Date.now()) < invulnUntil;
        }

        /**
         * 跳躍觸發：支援地面即時起跳、邊跑邊跳（保留水平衝量）、土狼時間 120ms、跳躍預輸入 140ms 與攀爬躍升
         */
        function triggerJump() {
            if (!playerRig || (isModalBlocked && isModalBlocked())) return false;
            const now = Date.now();
            if (isClimbing && climbBox) {
                if (stamina >= 16) {
                    stamina = Math.max(0, stamina - 16);
                    playerRig.playerGroup.position.y = Math.min(climbBox.maxY, playerRig.playerGroup.position.y + 1.45);
                    if (playerRig.playerGroup.position.y >= climbBox.maxY - 0.35) {
                        completeClimbMantle();
                    }
                    return true;
                }
                return false;
            }
            // 跳躍可取消攻擊後搖
            if (attackTimer > 0 && attackTimer < attackDuration * 0.65) {
                attackTimer = 0;
                attackQueued = false;
            }
            const canCoyote = isGrounded || (now - lastGroundedMs <= 120);
            if (canCoyote) {
                vy = JUMP_IMPULSE;
                isGrounded = false;
                lastGroundedMs = 0;
                jumpBufferUntil = 0;
                return true;
            }
            // 空中略早按下跳躍鍵時緩存 140ms，落地瞬間自動無縫連跳
            jumpBufferUntil = now + 140;
            return false;
        }

        function completeClimbMantle() {
            if (!playerRig || !climbBox) return;
            playerRig.playerGroup.position.y = climbBox.maxY;
            playerRig.playerGroup.position.x -= climbNormal.x * 0.72;
            playerRig.playerGroup.position.z -= climbNormal.z * 0.72;
            isClimbing = false;
            climbBox = null;
            vy = 0;
            isGrounded = true;
            lastGroundedMs = Date.now();
        }

        /**
         * 點按衝刺＝瞬發閃避（0.38s 無敵幀 + 殘影 + 取消攻擊後搖）；按住＝接續高速奔跑
         */
        function triggerDashDown() {
            if (!playerRig || (isModalBlocked && isModalBlocked())) return false;
            const now = Date.now();
            dashHeld = true;
            dashPressedAt = now;

            if (isClimbing) {
                isClimbing = false;
                climbBox = null;
                vy = -1.5;
                return true;
            }

            if (now < dashCooldownUntil || stamina < 15) {
                return false;
            }

            stamina = Math.max(0, stamina - 15);
            dashCooldownUntil = now + 450;
            dashTimer = 0.26;
            invulnUntil = now + IFRAME_MS;

            // 閃避可立即取消任何攻擊動畫與後搖！
            attackTimer = 0;
            attackQueued = false;

            const dir = getDesiredWorldDir();
            if (dir.active) {
                const l = Math.hypot(dir.wx, dir.wz) || 1;
                dashDirX = dir.wx / l;
                dashDirZ = dir.wz / l;
                playerRig.playerGroup.rotation.y = Math.atan2(dashDirX, dashDirZ);
            } else {
                const rotY = playerRig.playerGroup.rotation.y;
                dashDirX = Math.sin(rotY);
                dashDirZ = Math.cos(rotY);
            }
            vx = dashDirX * 19.5;
            vz = dashDirZ * 19.5;
            if (typeof playerRig.spawnAfterimage === 'function') {
                playerRig.spawnAfterimage();
            }
            return true;
        }

        function triggerDashUp() {
            dashHeld = false;
        }

        function beginAttackSwing(now) {
            const ch = getChar();
            if (now > comboResetAt || comboStep >= 3) comboStep = 1;
            else comboStep += 1;

            attackDuration = comboStep === 3 ? 0.46 : 0.32;
            attackTimer = attackDuration;
            comboResetAt = now + 1100;
            attackQueued = false;
            attackHitChecked = false;

            // 僅軟鎖定合理距離內敵人（近戰 3.8m / 法器 10.5m），逼真動作手感絕不超遠距離自動轉頭吸怪
            const pg = playerRig.playerGroup;
            const isCatalyst = ch && (ch.weaponType === 'catalyst' || ch.customRig === 'guren_kika');
            let bestTarget = null;
            let bestDist = isCatalyst ? 10.5 : 3.85;
            for (const ent of mapData.entities) {
                if (!ent.alive) continue;
                if (ent.type !== 'slime' && ent.type !== 'boss') continue;
                const d = pg.position.distanceTo(ent.mesh.position);
                if (d < bestDist) {
                    bestDist = d;
                    bestTarget = ent;
                }
            }
            if (bestTarget) {
                const dx = bestTarget.mesh.position.x - pg.position.x;
                const dz = bestTarget.mesh.position.z - pg.position.z;
                pg.rotation.y = Math.atan2(dx, dz);
            } else {
                const dir = getDesiredWorldDir();
                if (dir.active) pg.rotation.y = Math.atan2(dir.wx, dir.wz);
            }

            const fRot = pg.rotation.y;
            const lunge = comboStep === 3 ? 8.5 : 5.2;
            vx = Math.sin(fRot) * lunge;
            vz = Math.cos(fRot) * lunge;

            if (typeof playerRig.spawnSlashArc === 'function') {
                playerRig.spawnSlashArc(comboStep, ch.accentHex || 0xFB7185);
            }
        }

        /**
         * 武器攻擊：隨時可空揮打出三段連招 + 預輸入緩衝；命中前方敵人／結晶自動互動
         */
        function triggerAttack() {
            if (!playerRig || (isModalBlocked && isModalBlocked())) return false;
            if (isClimbing) return false;
            const now = Date.now();
            if (attackTimer > 0) {
                if (attackTimer <= attackDuration * 0.72) {
                    attackQueued = true;
                }
                return true;
            }
            beginAttackSwing(now);
            return true;
        }

        /**
         * 元素戰技：隨時可釋放範圍技（CD 6s）
         */
        function triggerSkill() {
            if (!playerRig || (isModalBlocked && isModalBlocked())) return false;
            if (isClimbing) return false;
            const now = Date.now();
            if (now < skillCooldownUntil) return false;
            const ch = getChar();
            skillCooldownUntil = now + SKILL_CD_MS;
            skillTimer = 0.45;
            invulnUntil = Math.max(invulnUntil, now + 260);
            attackTimer = 0;
            attackQueued = false;
            if (typeof playerRig.spawnSkillBurst === 'function') {
                playerRig.spawnSkillBurst(ch.accentHex || 0xFB7185);
            }
            if (typeof onSkillHitEntity === 'function') {
                const pg = playerRig.playerGroup;
                const near = mapData.entities.find((e) => e.alive && pg.position.distanceTo(e.mesh.position) <= 6.5);
                if (near) {
                    setTimeout(() => onSkillHitEntity(near), 220);
                }
            }
            return true;
        }

        function resolveHorizontalCollisions(curX, curZ, nextX, nextZ, curY, moveNz) {
            const bounds = typeof mapData.getActiveBounds === 'function' ? mapData.getActiveBounds() : null;
            let rx = bounds
                ? Math.max(bounds.minX + PLAYER_RADIUS, Math.min(bounds.maxX - PLAYER_RADIUS, nextX))
                : Math.max(-WORLD_BOUND, Math.min(WORLD_BOUND, nextX));
            let rz = bounds
                ? Math.max(bounds.minZ + PLAYER_RADIUS, Math.min(bounds.maxZ - PLAYER_RADIUS, nextZ))
                : Math.max(-WORLD_BOUND, Math.min(WORLD_BOUND, nextZ));

            const activeCols = typeof mapData.getActiveColliders === 'function' ? mapData.getActiveColliders() : mapData.villageColliders;
            for (const col of activeCols) {
                if (rx > col.minX - PLAYER_RADIUS && rx < col.maxX + PLAYER_RADIUS &&
                    rz > col.minZ - PLAYER_RADIUS && rz < col.maxZ + PLAYER_RADIUS) {
                    const dL = Math.abs(curX - (col.minX - PLAYER_RADIUS));
                    const dR = Math.abs(curX - (col.maxX + PLAYER_RADIUS));
                    const dF = Math.abs(curZ - (col.maxZ + PLAYER_RADIUS));
                    const dB = Math.abs(curZ - (col.minZ - PLAYER_RADIUS));
                    const m = Math.min(dL, dR, dF, dB);
                    if (m === dL) rx = col.minX - PLAYER_RADIUS;
                    else if (m === dR) rx = col.maxX + PLAYER_RADIUS;
                    else if (m === dF) rz = col.maxZ + PLAYER_RADIUS;
                    else rz = col.minZ - PLAYER_RADIUS;
                }
            }

            const activeClimbables = typeof mapData.getActiveClimbables === 'function' ? mapData.getActiveClimbables() : mapData.climbables;
            for (const box of activeClimbables) {
                if (curY < box.maxY - 0.42) {
                    const insideX = rx > box.minX - PLAYER_RADIUS && rx < box.maxX + PLAYER_RADIUS;
                    const insideZ = rz > box.minZ - PLAYER_RADIUS && rz < box.maxZ + PLAYER_RADIUS;
                    if (insideX && insideZ) {
                        const dL = Math.abs(curX - (box.minX - PLAYER_RADIUS));
                        const dR = Math.abs(curX - (box.maxX + PLAYER_RADIUS));
                        const dF = Math.abs(curZ - (box.maxZ + PLAYER_RADIUS));
                        const dB = Math.abs(curZ - (box.minZ - PLAYER_RADIUS));
                        const m = Math.min(dL, dR, dF, dB);
                        if (m === dL) { rx = box.minX - PLAYER_RADIUS; climbNormal = { x: -1, z: 0 }; }
                        else if (m === dR) { rx = box.maxX + PLAYER_RADIUS; climbNormal = { x: 1, z: 0 }; }
                        else if (m === dF) { rz = box.maxZ + PLAYER_RADIUS; climbNormal = { x: 0, z: 1 }; }
                        else { rz = box.minZ - PLAYER_RADIUS; climbNormal = { x: 0, z: -1 }; }

                        if (stamina > 10 && moveNz < -0.15) {
                            isClimbing = true;
                            climbBox = box;
                            isGrounded = false;
                            vy = 0;
                            playerRig.playerGroup.position.y = Math.max(curY, mapData.getTerrainHeightAt(rx, rz) + 0.35);
                        }
                        break;
                    }
                }
            }
            return { x: rx, z: rz };
        }

        function step(rawDt, nowMs) {
            if (!playerRig || !playerRig.playerGroup) return;
            if (nowMs < hitstopUntil) return;
            const dt = Math.min(rawDt, 0.05);
            const pg = playerRig.playerGroup;
            const ch = getChar();
            const blocked = Boolean(isModalBlocked && isModalBlocked());

            let turnDelta = 0;

            if (!blocked) {
                const dir = getDesiredWorldDir();

                if (skillTimer > 0) skillTimer = Math.max(0, skillTimer - dt);

                if (attackTimer > 0) {
                    attackTimer = Math.max(0, attackTimer - dt);
                    // 真實空間近戰碰撞箱＋揮斬扇形角判定（近戰必須真正走近並朝向目標揮劍才有效；法器採前方鎖定射程！）
                    if (!attackHitChecked && attackTimer <= attackDuration * 0.6) {
                        attackHitChecked = true;
                        const isCatalyst = ch && (ch.weaponType === 'catalyst' || ch.customRig === 'guren_kika');
                        const maxReach = isCatalyst ? 11.2 : 2.85;
                        const minCos = isCatalyst ? 0.52 : 0.22; // 近戰前方 ±77° 刀光扇區，背後無效！
                        const fwdX = Math.sin(pg.rotation.y);
                        const fwdZ = Math.cos(pg.rotation.y);
                        let hitEnt = null;
                        let bestSurfaceDist = maxReach;
                        for (const e of mapData.entities) {
                            if (!e.alive) continue;
                            if (e.type !== 'slime' && e.type !== 'boss') continue;
                            const dx = e.mesh.position.x - pg.position.x;
                            const dz = e.mesh.position.z - pg.position.z;
                            const horizDist = Math.hypot(dx, dz);
                            const surfaceDist = Math.max(0, horizDist - (e.radius || 0.95));
                            if (surfaceDist > bestSurfaceDist) continue;
                            if (horizDist > 0.35) {
                                const dot = (dx * fwdX + dz * fwdZ) / horizDist;
                                if (dot < minCos) continue;
                            }
                            bestSurfaceDist = surfaceDist;
                            hitEnt = e;
                        }
                        if (hitEnt && typeof onAttackHitEntity === 'function') {
                            hitstopUntil = nowMs + 48;
                            onAttackHitEntity(hitEnt, comboStep);
                        }
                    }
                    if (attackTimer <= 0 && attackQueued) {
                        beginAttackSwing(nowMs);
                    }
                }

                if (isClimbing && climbBox) {
                    const climbSpeed = 4.2;
                    const upInput = dir.active ? -dir.nz : 0;
                    const sideInput = dir.active ? dir.nx : 0;
                    pg.position.y += upInput * climbSpeed * dt;
                    const tanX = -climbNormal.z;
                    const tanZ = climbNormal.x;
                    pg.position.x += tanX * sideInput * (climbSpeed * 0.75) * dt;
                    pg.position.z += tanZ * sideInput * (climbSpeed * 0.75) * dt;
                    pg.rotation.y = Math.atan2(-climbNormal.x, -climbNormal.z);

                    const drain = dir.active ? 14 * dt : 2.5 * dt;
                    stamina = Math.max(0, stamina - drain);

                    const baseFloor = mapData.getTerrainHeightAt(pg.position.x, pg.position.z);
                    if (pg.position.y >= climbBox.maxY - 0.35 && upInput > 0.1) {
                        completeClimbMantle();
                    } else if (pg.position.y <= baseFloor + 0.08 && upInput < -0.1) {
                        pg.position.y = baseFloor;
                        isClimbing = false;
                        climbBox = null;
                        isGrounded = true;
                        lastGroundedMs = nowMs;
                    } else {
                        const outX = pg.position.x < climbBox.minX - PLAYER_RADIUS - 0.25 || pg.position.x > climbBox.maxX + PLAYER_RADIUS + 0.25;
                        const outZ = pg.position.z < climbBox.minZ - PLAYER_RADIUS - 0.25 || pg.position.z > climbBox.maxZ + PLAYER_RADIUS + 0.25;
                        if (outX || outZ || stamina <= 0.1) {
                            isClimbing = false;
                            climbBox = null;
                            isGrounded = false;
                            vy = 0;
                        }
                    }
                } else {
                    const holdSprinting = (dashHeld && nowMs - dashPressedAt > 180) || keys.ShiftLeft || keys.ShiftRight;
                    const isSprinting = dir.active && holdSprinting && stamina > 2 && dashTimer <= 0;
                    const isDashing = dashTimer > 0;

                    if (isDashing) {
                        dashTimer = Math.max(0, dashTimer - dt);
                        const decay = Math.exp(-3.2 * dt);
                        vx *= decay;
                        vz *= decay;
                    } else {
                        if (isSprinting) stamina = Math.max(0, stamina - 16 * dt);
                        else if (isGrounded) stamina = Math.min(MAX_STAMINA, stamina + 26 * dt);

                        const baseSpeed = 9.2 * (ch.speedBonus || 1) * (isSprinting ? 1.52 : 1.0);
                        if (attackTimer > 0) {
                            // 揮刀步法衰減慣性，不會鎖死也不會無限飄
                            const attDecay = Math.exp(-7.5 * dt);
                            vx *= attDecay;
                            vz *= attDecay;
                        } else if (dir.active) {
                            const targetVx = dir.wx * baseSpeed;
                            const targetVz = dir.wz * baseSpeed;
                            // 空中保留起跳水平速度並可微調方向（一邊跑一邊跳不卡頓！）
                            const accel = isGrounded ? 18.0 : 6.2;
                            const k = 1 - Math.exp(-accel * dt);
                            vx += (targetVx - vx) * k;
                            vz += (targetVz - vz) * k;

                            const desiredYaw = Math.atan2(dir.wx, dir.wz);
                            const diff = normalizeAngle(desiredYaw - pg.rotation.y);
                            const stepTurn = diff * Math.min(1, 14 * dt);
                            pg.rotation.y = normalizeAngle(pg.rotation.y + stepTurn);
                            turnDelta = stepTurn / Math.max(dt, 0.001);
                        } else {
                            const decel = isGrounded ? 15.0 : 1.8;
                            const k = Math.exp(-decel * dt);
                            vx *= k;
                            vz *= k;
                        }
                    }

                    const curX = pg.position.x;
                    const curZ = pg.position.z;
                    const resolved = resolveHorizontalCollisions(
                        curX, curZ,
                        curX + vx * dt, curZ + vz * dt,
                        pg.position.y,
                        dir.nz
                    );
                    pg.position.x = resolved.x;
                    pg.position.z = resolved.z;

                    // 垂直重力與地面／橋面／遺跡高台碰撞 + 跳躍預輸入緩衝
                    if (!isClimbing) {
                        const surfaceY = mapData.getSurfaceHeightAt(pg.position.x, pg.position.z, pg.position.y);
                        if (!isGrounded || pg.position.y > surfaceY + 0.03) {
                            vy += GRAVITY * dt;
                            pg.position.y += vy * dt;
                            if (pg.position.y <= surfaceY) {
                                pg.position.y = surfaceY;
                                vy = 0;
                                isGrounded = true;
                                lastGroundedMs = nowMs;
                                if (nowMs <= jumpBufferUntil) {
                                    jumpBufferUntil = 0;
                                    vy = JUMP_IMPULSE;
                                    isGrounded = false;
                                }
                            } else {
                                isGrounded = false;
                            }
                        } else {
                            pg.position.y = surfaceY;
                            vy = 0;
                            isGrounded = true;
                            lastGroundedMs = nowMs;
                        }
                    }
                }

                playerRig.updateAnimation(dt, nowMs, {
                    mode: isClimbing ? 'climb' : dashTimer > 0 ? 'dash' : attackTimer > 0 ? 'attack' : !isGrounded ? 'air' : 'move',
                    horizSpeed: Math.hypot(vx, vz),
                    vy,
                    isGrounded,
                    isClimbing,
                    isDashing: dashTimer > 0,
                    isInvuln: isInvulnerable(nowMs),
                    attackTimer,
                    attackDuration,
                    comboStep,
                    skillTimer,
                    turnDelta
                });
            }

            // 彈簧平滑鏡頭（原神式雙指／滾輪縮放範圍 2.8m~11.5m ＋ 室內外自動約束 ＋ FOV 衝刺拉伸）
            const isFast = dashTimer > 0 || ((dashHeld || keys.ShiftLeft || keys.ShiftRight) && Math.hypot(vx, vz) > 10.5);
            const targetFov = isFast ? 64 : 58;
            camCurrentFov += (targetFov - camCurrentFov) * Math.min(1, 8 * dt);
            if (Math.abs(camera.fov - camCurrentFov) > 0.05) {
                camera.fov = camCurrentFov;
                camera.updateProjectionMatrix();
            }

            const activeBounds = typeof mapData.getActiveBounds === 'function' ? mapData.getActiveBounds() : null;
            const inSeamlessLib = Boolean(typeof mapData.isInsideLibrary === 'function' && mapData.isInsideLibrary(pg.position.x, pg.position.z));
            const effTargetDist = activeBounds ? Math.min(camTargetDist, 6.2) : (inSeamlessLib ? Math.min(camTargetDist, 4.0) : camTargetDist);
            camCurrentDist += (effTargetDist - camCurrentDist) * Math.min(1, 11 * dt);
            const camDist = camCurrentDist;
            const lookY = pg.position.y + 1.38;
            let idealX = pg.position.x + Math.sin(yaw) * Math.cos(pitch) * camDist;
            let idealZ = pg.position.z + Math.cos(yaw) * Math.cos(pitch) * camDist;
            if (activeBounds) {
                idealX = Math.max(activeBounds.minX + 0.55, Math.min(activeBounds.maxX - 0.55, idealX));
                idealZ = Math.max(activeBounds.minZ + 0.55, Math.min(activeBounds.maxZ - 0.55, idealZ));
            } else if (inSeamlessLib) {
                // 室內無縫圖書館鏡頭邊界約束：嚴格避開四周牆壁與書架（北 z=2.88、南 z=10.12、西 x=-16.02、東 x=-6.98）
                idealX = Math.max(-15.5, Math.min(-7.5, idealX));
                idealZ = Math.max(3.35, Math.min(9.65, idealZ));
            }
            const minCamGround = mapData.getTerrainHeightAt(idealX, idealZ) + 0.72;
            const maxCamCeiling = activeBounds ? (activeBounds.ceilingY || 6.4) : (inSeamlessLib ? 4.65 : 120);
            const idealY = Math.min(maxCamCeiling, Math.max(minCamGround, pg.position.y + 1.52 + Math.sin(pitch) * camDist));

            if (!camPosInitialized) {
                camera.position.set(idealX, idealY, idealZ);
                camPosInitialized = true;
            } else {
                const camBlend = 1 - Math.exp(-13 * dt);
                camera.position.lerp(new THREE.Vector3(idealX, idealY, idealZ), camBlend);
            }
            camera.lookAt(pg.position.x, lookY, pg.position.z);
            engine.updateShadowFocus(pg.position.x, pg.position.z);

            // 派蒙式 51 骨動畫 3D 小狐嚮導「狐安」：
            // 探索時常駐漂浮於角色右肩後方；開啟暫停選單時立刻飛到畫面右側前景、正對鏡頭伴隨顯示！
            if (huanGuide && huanGuide.visible) {
                if (pauseMenuMode) {
                    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
                    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
                    const targetPos = camera.position.clone()
                        .addScaledVector(camFwd, 2.45)
                        .addScaledVector(camRight, 0.52);
                    targetPos.y -= 0.08 - Math.sin(nowMs * 0.0045) * 0.055;
                    huanGuide.position.lerp(targetPos, 0.24);
                    huanGuide.scale.lerp(new THREE.Vector3(0.76, 0.76, 0.76), 0.18);
                    huanGuide.lookAt(camera.position.x, targetPos.y + 0.06, camera.position.z);
                    huanGuide.rotateY(-0.34);
                } else {
                    const hx = pg.position.x + Math.cos(yaw) * 1.12 + Math.sin(yaw) * 0.72;
                    const hz = pg.position.z - Math.sin(yaw) * 1.12 + Math.cos(yaw) * 0.72;
                    const hy = pg.position.y + 1.38 + Math.sin(nowMs * 0.0042) * 0.09;
                    huanGuide.position.lerp(new THREE.Vector3(hx, hy, hz), 0.14);
                    huanGuide.scale.lerp(new THREE.Vector3(0.88, 0.88, 0.88), 0.15);
                    huanGuide.lookAt(camera.position.x, hy, camera.position.z);
                }
                if (huanGuide.userData && typeof huanGuide.userData.updateGuide === 'function') {
                    huanGuide.userData.updateGuide(dt, nowMs / 1000);
                }
            }

            if (typeof onHudTick === 'function') {
                const skillRemain = Math.max(0, skillCooldownUntil - nowMs);
                onHudTick({
                    stamina,
                    maxStamina: MAX_STAMINA,
                    isClimbing,
                    isInvuln: isInvulnerable(nowMs),
                    comboStep,
                    skillRatio: 1 - skillRemain / SKILL_CD_MS,
                    skillRemainSec: Math.ceil(skillRemain / 1000)
                });
            }
        }

        function bindInputs(containerEl, joyZone, joyBase, joyKnob, buttons) {
            const maxR = 46;
            let originX = 0;
            let originY = 0;

            const resetStick = () => {
                joyVec.x = 0;
                joyVec.z = 0;
                if (joyBase) {
                    joyBase.style.left = '24px';
                    joyBase.style.top = 'auto';
                    joyBase.style.bottom = '24px';
                    joyBase.style.opacity = '0.55';
                }
                if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
            };

            const updateStick = (cx, cy) => {
                let dx = cx - originX;
                let dy = cy - originY;
                const d = Math.hypot(dx, dy);
                if (d > maxR) {
                    dx = (dx / d) * maxR;
                    dy = (dy / d) * maxR;
                }
                if (joyKnob) joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
                joyVec.x = dx / maxR;
                joyVec.z = dy / maxR;
            };

            const onJoyDown = (e) => {
                if (joyPointerId !== null || (isModalBlocked && isModalBlocked())) return;
                e.stopPropagation();
                joyPointerId = e.pointerId;
                try { joyZone.setPointerCapture(e.pointerId); } catch (_) {}
                const pt = mapPointerXY(e.clientX, e.clientY);
                const rect = joyZone.getBoundingClientRect();
                const rot = isCssLandscape();
                const vw = global.innerWidth || 390;
                const zoneLeft = rot ? rect.top : rect.left;
                const zoneTop = rot ? (vw - rect.right) : rect.top;
                const zoneW = rot ? rect.height : rect.width;
                const zoneH = rot ? rect.width : rect.height;
                const half = 60;
                const lx = Math.min(Math.max(half, pt.x - zoneLeft), Math.max(half, zoneW - half));
                const ly = Math.min(Math.max(half, pt.y - zoneTop), Math.max(half, zoneH - half));
                originX = zoneLeft + lx;
                originY = zoneTop + ly;
                if (joyBase) {
                    joyBase.style.left = `${Math.round(lx - half)}px`;
                    joyBase.style.top = `${Math.round(ly - half)}px`;
                    joyBase.style.bottom = 'auto';
                    joyBase.style.opacity = '0.88';
                }
                updateStick(pt.x, pt.y);
            };
            const onJoyMove = (e) => {
                if (e.pointerId !== joyPointerId) return;
                e.stopPropagation();
                const pt = mapPointerXY(e.clientX, e.clientY);
                updateStick(pt.x, pt.y);
            };
            const onJoyUp = (e) => {
                if (e.pointerId !== joyPointerId) return;
                joyPointerId = null;
                resetStick();
            };

            if (joyZone) {
                joyZone.addEventListener('pointerdown', onJoyDown);
                joyZone.addEventListener('pointermove', onJoyMove);
                joyZone.addEventListener('pointerup', onJoyUp);
                joyZone.addEventListener('pointercancel', onJoyUp);
            }

            // 空白背景與畫布區域：單指旋轉視角 ＋ 原神式雙指捏合縮放（2.8m ~ 11.5m）＋ 電腦滑鼠滾輪縮放
            const computePinchDist = () => {
                if (camPointers.size < 2) return 0;
                const pts = Array.from(camPointers.values());
                return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            };
            let camDownX = 0;
            let camDownY = 0;
            let camDownAt = 0;
            let camMovedDist = 0;
            let camMouseBtn = -1;

            const onCamDown = (e) => {
                if (e.target && e.target.closest && e.target.closest('button, [data-w3d-no-cam="1"]')) return;
                if (isModalBlocked && isModalBlocked()) return;
                if (e.pointerId === joyPointerId) return;
                // 點擊 3D 畫布時自動釋放任何按鈕焦點並讓大世界取得鍵盤控制權
                try {
                    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
                        document.activeElement.blur();
                    }
                    const hostEl = document.getElementById('lzhWorld3dHost');
                    if (hostEl && typeof hostEl.focus === 'function') hostEl.focus({ preventScroll: true });
                } catch (_) {}
                if (e.pointerType === 'mouse' && e.button === 2) {
                    triggerDashDown();
                    return;
                }
                const pt = mapPointerXY(e.clientX, e.clientY);
                camDownX = pt.x;
                camDownY = pt.y;
                camDownAt = Date.now();
                camMovedDist = 0;
                camMouseBtn = e.pointerType === 'mouse' ? e.button : -1;
                camPointers.set(e.pointerId, { x: pt.x, y: pt.y });
                if (camPointers.size === 2) {
                    lastPinchDist = computePinchDist();
                }
            };
            const onCamMove = (e) => {
                if (!camPointers.has(e.pointerId)) return;
                const prev = camPointers.get(e.pointerId);
                const pt = mapPointerXY(e.clientX, e.clientY);
                camPointers.set(e.pointerId, { x: pt.x, y: pt.y });

                if (camPointers.size >= 2) {
                    const curDist = computePinchDist();
                    if (lastPinchDist > 4 && curDist > 4) {
                        const delta = lastPinchDist - curDist;
                        camTargetDist = Math.max(CAM_DIST_MIN, Math.min(CAM_DIST_MAX, camTargetDist + delta * 0.024));
                    }
                    lastPinchDist = curDist;
                    return;
                }
                const dx = pt.x - prev.x;
                const dy = pt.y - prev.y;
                camMovedDist += Math.hypot(dx, dy);
                yaw -= dx * 0.0065 * sensX;
                pitch = Math.max(-0.08, Math.min(1.12, pitch + dy * 0.0065 * sensY));
            };
            const onCamUp = (e) => {
                if (e.pointerType === 'mouse' && e.button === 2) {
                    triggerDashUp();
                }
                if (camPointers.has(e.pointerId)) {
                    camPointers.delete(e.pointerId);
                    if (camMouseBtn === 0 && camMovedDist < 6 && (Date.now() - camDownAt) < 240 && !(isModalBlocked && isModalBlocked())) {
                        triggerAttack();
                    }
                    camMouseBtn = -1;
                    lastPinchDist = camPointers.size >= 2 ? computePinchDist() : 0;
                }
            };
            const onContextMenu = (e) => {
                if (isModalBlocked && isModalBlocked()) return;
                if (e.target && e.target.closest && e.target.closest('[data-w3d-no-cam="1"]')) return;
                e.preventDefault();
            };
            const onWheel = (e) => {
                if (isModalBlocked && isModalBlocked()) return;
                if (e.target && e.target.closest && e.target.closest('[data-w3d-no-cam="1"]')) return;
                e.preventDefault();
                const delta = Math.sign(e.deltaY) * Math.min(1.1, Math.abs(e.deltaY) * 0.008 + 0.35);
                camTargetDist = Math.max(CAM_DIST_MIN, Math.min(CAM_DIST_MAX, camTargetDist + delta));
            };
            containerEl.addEventListener('pointerdown', onCamDown);
            containerEl.addEventListener('contextmenu', onContextMenu);
            containerEl.addEventListener('wheel', onWheel, { passive: false });
            global.addEventListener('pointermove', onCamMove);
            global.addEventListener('pointerup', onCamUp);
            global.addEventListener('pointercancel', onCamUp);

            // 即時零延遲按鈕綁定（pointerdown 觸發，右手多指同步按不卡頓）
            const bindPressBtn = (el, onDown, onUp) => {
                if (!el) return;
                el.addEventListener('pointerdown', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onDown(e);
                });
                if (onUp) {
                    el.addEventListener('pointerup', (e) => {
                        e.stopPropagation();
                        onUp(e);
                    });
                    el.addEventListener('pointercancel', (e) => {
                        e.stopPropagation();
                        onUp(e);
                    });
                }
            };
            bindPressBtn(buttons.jumpBtn, () => triggerJump());
            bindPressBtn(buttons.dashBtn, () => triggerDashDown(), () => triggerDashUp());
            bindPressBtn(buttons.attackBtn, () => triggerAttack());
            bindPressBtn(buttons.skillBtn, () => triggerSkill());

            // 徹底解決 Windows Chrome/Edge 中文注音輸入法 (IME Process/229) 與按鈕焦點吞鍵問題：
            // 1. 同時辨識 e.code / e.key / e.keyCode
            // 2. 掛載於 document 捕獲階段 (capture: true)，避免任何外層元件截斷事件
            // 3. 探索狀態下自動 blur() 非輸入框按鈕並 preventDefault()，避免空白鍵誤觸按鈕或捲動頁面
            const GAME_KEY_SET = new Set([
                'KeyW', 'KeyA', 'KeyS', 'KeyD',
                'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
                'Space', 'ShiftLeft', 'ShiftRight',
                'KeyJ', 'KeyF', 'KeyE', 'KeyR'
            ]);
            const normalizeGameKey = (e) => {
                if (e.code && GAME_KEY_SET.has(e.code)) return e.code;
                const k = String(e.key || '').toLowerCase();
                if (k === 'w') return 'KeyW';
                if (k === 'a') return 'KeyA';
                if (k === 's') return 'KeyS';
                if (k === 'd') return 'KeyD';
                if (k === 'j') return 'KeyJ';
                if (k === 'f') return 'KeyF';
                if (k === 'e') return 'KeyE';
                if (k === 'r') return 'KeyR';
                if (k === ' ' || k === 'spacebar') return 'Space';
                if (k === 'shift') return 'ShiftLeft';
                if (k === 'arrowup') return 'ArrowUp';
                if (k === 'arrowdown') return 'ArrowDown';
                if (k === 'arrowleft') return 'ArrowLeft';
                if (k === 'arrowright') return 'ArrowRight';
                const kc = Number(e.keyCode || e.which) || 0;
                if (kc === 87) return 'KeyW';
                if (kc === 65) return 'KeyA';
                if (kc === 83) return 'KeyS';
                if (kc === 68) return 'KeyD';
                if (kc === 38) return 'ArrowUp';
                if (kc === 40) return 'ArrowDown';
                if (kc === 37) return 'ArrowLeft';
                if (kc === 39) return 'ArrowRight';
                if (kc === 32) return 'Space';
                if (kc === 16) return 'ShiftLeft';
                if (kc === 74) return 'KeyJ';
                if (kc === 70) return 'KeyF';
                if (kc === 69) return 'KeyE';
                if (kc === 82) return 'KeyR';
                return '';
            };
            const isTypingElement = (el) => {
                if (!el) return false;
                const tag = String(el.tagName || '').toUpperCase();
                return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
            };
            const clearAllKeys = () => {
                Object.keys(keys).forEach((k) => { keys[k] = false; });
                dashHeld = false;
            };

            const onKeyDown = (e) => {
                if (isModalBlocked && isModalBlocked()) return;
                if (isTypingElement(e.target) || isTypingElement(document.activeElement)) return;
                const code = normalizeGameKey(e);
                if (!code) return;
                if (document.activeElement && document.activeElement.tagName === 'BUTTON' && typeof document.activeElement.blur === 'function') {
                    try { document.activeElement.blur(); } catch (_) {}
                }
                e.preventDefault();
                const wasDown = Boolean(keys[code]);
                keys[code] = true;
                if (!wasDown) {
                    if (code === 'Space') triggerJump();
                    else if (code === 'ShiftLeft' || code === 'ShiftRight') triggerDashDown();
                    else if (code === 'KeyJ') triggerAttack();
                    else if (code === 'KeyF') {
                        if (!(typeof onInteractKey === 'function' && onInteractKey())) triggerAttack();
                    }
                    else if (code === 'KeyE') triggerSkill();
                    else if (code === 'KeyR' && typeof onMagicStoneRepair === 'function') onMagicStoneRepair();
                }
            };
            const onKeyUp = (e) => {
                const code = normalizeGameKey(e);
                if (!code) return;
                if (!(isModalBlocked && isModalBlocked()) && !isTypingElement(e.target)) {
                    e.preventDefault();
                }
                keys[code] = false;
                if (code === 'ShiftLeft' || code === 'ShiftRight') {
                    keys.ShiftLeft = false;
                    keys.ShiftRight = false;
                    triggerDashUp();
                }
            };
            const onVisChange = () => { if (document.hidden) clearAllKeys(); };
            document.addEventListener('keydown', onKeyDown, true);
            document.addEventListener('keyup', onKeyUp, true);
            global.addEventListener('blur', clearAllKeys);
            document.addEventListener('visibilitychange', onVisChange);

            return () => {
                clearAllKeys();
                containerEl.removeEventListener('pointerdown', onCamDown);
                containerEl.removeEventListener('contextmenu', onContextMenu);
                containerEl.removeEventListener('wheel', onWheel);
                global.removeEventListener('pointermove', onCamMove);
                global.removeEventListener('pointerup', onCamUp);
                global.removeEventListener('pointercancel', onCamUp);
                document.removeEventListener('keydown', onKeyDown, true);
                document.removeEventListener('keyup', onKeyUp, true);
                global.removeEventListener('blur', clearAllKeys);
                document.removeEventListener('visibilitychange', onVisChange);
            };
        }

        function teleportTo(x, z) {
            if (!playerRig || !playerRig.playerGroup) return;
            isClimbing = false;
            climbBox = null;
            vx = 0;
            vz = 0;
            vy = 0;
            isGrounded = true;
            const limit = (mapData && typeof mapData.getWorldRadius === 'function') ? mapData.getWorldRadius() : WORLD_BOUND;
            const cx = Math.max(-limit, Math.min(limit, Number(x) || 0));
            const cz = Math.max(-limit, Math.min(limit, Number(z) || 0));
            const y = mapData.getSurfaceHeightAt(cx, cz, 24);
            playerRig.playerGroup.position.set(cx, y, cz);
            camPosInitialized = false;
            if (mapData && typeof mapData.forceSyncArea === 'function') {
                mapData.forceSyncArea(cx, cz);
            }
        }

        function setPauseMenuMode(active) {
            pauseMenuMode = Boolean(active);
        }

        return {
            setRig,
            setPauseMenuMode,
            setSensitivity,
            setCameraConfig,
            setCamDist,
            step,
            bindInputs,
            triggerJump,
            triggerDashDown,
            triggerDashUp,
            triggerAttack,
            triggerSkill,
            teleportTo,
            isInvulnerable,
            getDebugState: () => ({
                isGrounded,
                isClimbing,
                stamina: Math.round(stamina),
                invulnUntil,
                isInvuln: isInvulnerable(),
                comboStep,
                attackTimer,
                stepOffset: STEP_OFFSET,
                maxSlopeDeg: 42,
                sensX,
                sensY,
                autoRecenter,
                camDist: +camCurrentDist.toFixed(2),
                camTargetDist: +camTargetDist.toFixed(2),
                camDistMin: CAM_DIST_MIN,
                camDistMax: CAM_DIST_MAX,
                vx: +vx.toFixed(2),
                vz: +vz.toFixed(2),
                vy: +vy.toFixed(2)
            })
        };
    }

    MODS.Controller = {
        createWorldController
    };
})(typeof window !== 'undefined' ? window : globalThis);

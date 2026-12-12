/**
 * LZHCard v17.0.0 — 3D 大世界三套實機演出與載入動畫引擎 (js/world3d/cutscenes.js)
 *
 * 1. 第三動畫（全域載入過場）：七大屬性向量圖標圍成光環平滑旋轉（showElementalLoader / hideElementalLoader）。
 * 2. 第一動畫（首次進入完整轉生序章）：實機 Three.js 3D 模型演算（直接讀 traveler_male / traveler_female .glb，日後換模立即同步）
 *    - 卡車直衝鏡頭 → 撞擊全黑 → 純白天界雲層 → 發光神明揮手 → 藍硯＋白影＋惡魔 vs 神明（即時 3D 選角）
 *    - 所選主角護你受擊暈厥 → 惡魔戰死 → 另一人撕開次元裂縫丟入下墜 → 神明察覺你的靈魂彈指強制吸魂
 *    - 第一人稱視角低頭看雙手、見裂縫關閉、再暈厥 → 實機互動關「巨龍腹中拾劍破腹（揮拳→拾劍→翻滾跌倒→掌握破腹）」
 *    - 巨龍外受傷的新手冒險者小隊獲救並帶你回新手村。
 * 3. 第二動畫（第二次起進場演出）：不再重播選角與轉生，直接於真實新手村場景上方執行「天界降魂回主角身上」，
 *    降魂期間周圍萬物時間完全停止，降魂落地衝擊波瞬間恢復時間流動！
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});

    function getUiLang() {
        try {
            const raw = (typeof global.getCurrentLanguage === 'function' ? global.getCurrentLanguage() : '')
                || localStorage.getItem('lzhcard_native_lang')
                || localStorage.getItem('user_native_lang')
                || localStorage.getItem('lzhcard_ui_lang')
                || 'zh-TW';
            const low = String(raw || '').toLowerCase();
            if (low.startsWith('ja')) return 'ja';
            if (low.startsWith('en')) return 'en';
        } catch (_) {}
        return 'zh-TW';
    }

    function tr(zh, en, ja) {
        const l = getUiLang();
        if (l === 'en') return en;
        if (l === 'ja') return ja;
        return zh;
    }

    function ensureCutsceneStyles() {
        if (document.getElementById('lzhW3dCutsceneStyle')) return;
        const st = document.createElement('style');
        st.id = 'lzhW3dCutsceneStyle';
        st.textContent = `
            @keyframes lzhSevenElemOrbitSpin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
            }
            @keyframes lzhSevenElemCounterSpin {
                from { transform: rotate(0deg); }
                to { transform: rotate(-360deg); }
            }
            @keyframes lzhTimeStopPulse {
                0% { opacity: 0.75; transform: scale(0.92); }
                50% { opacity: 0.95; transform: scale(1.04); }
                100% { opacity: 0.75; transform: scale(0.92); }
            }
            .lzh-seven-orbit-wheel {
                animation: lzhSevenElemOrbitSpin 7.2s linear infinite;
            }
            .lzh-seven-orbit-icon {
                animation: lzhSevenElemCounterSpin 7.2s linear infinite;
            }
        `;
        document.head.appendChild(st);
    }

    /**
     * 第三動畫：七大屬性圓環旋轉載入過場
     */
    function showElementalLoader(hostEl, caption = '') {
        ensureCutsceneStyles();
        if (!hostEl) return null;
        let el = hostEl.querySelector('#lzhW3dElementLoader');
        const wd = MODS.WorldData;
        const elems = wd ? wd.getSevenElements() : [
            { id: 'flame' }, { id: 'acid' }, { id: 'diamond' }, { id: 'geo' },
            { id: 'electro' }, { id: 'light' }, { id: 'gravity' }
        ];
        const radius = 64;
        const nodesHtml = elems.map((e, idx) => {
            const angle = (idx / elems.length) * Math.PI * 2 - Math.PI / 2;
            const x = Math.round(Math.cos(angle) * radius);
            const y = Math.round(Math.sin(angle) * radius);
            const svg = wd ? wd.renderElementSvg(e.id, 30) : '';
            return `
                <div class="absolute left-1/2 top-1/2 -ml-[15px] -mt-[15px]" style="transform:translate(${x}px,${y}px);">
                    <div class="lzh-seven-orbit-icon">${svg}</div>
                </div>
            `;
        }).join('');

        if (!el) {
            el = document.createElement('div');
            el.id = 'lzhW3dElementLoader';
            el.className = 'absolute inset-0 z-[72] bg-[#070B14]/95 backdrop-blur-xl flex flex-col items-center justify-center gap-6 select-none transition-opacity duration-300';
            hostEl.appendChild(el);
        }
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.innerHTML = `
            <div class="relative w-[176px] h-[176px] flex items-center justify-center">
                <div class="absolute inset-[18px] rounded-full border border-sky-400/20"></div>
                <div class="absolute inset-[46px] rounded-full border border-white/15 animate-pulse"></div>
                <div class="lzh-seven-orbit-wheel relative w-full h-full">
                    ${nodesHtml}
                </div>
                <div class="absolute w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_20px_rgba(56,189,248,0.95)]"></div>
            </div>
            <div class="text-center space-y-1 px-4">
                <div class="text-xs font-bold tracking-[0.22em] text-white/90 uppercase">${caption || tr('七元迴路同步中', 'Synchronizing Seven Elements', '七属性回路を同期中')}</div>
                <div class="text-[10.5px] text-slate-400">${tr('烈炎・酸蝕・鑽石・磐岩・雷電・光輻・重力', 'Flame · Acid · Diamond · Geo · Electro · Radiance · Gravity', '烈炎・酸蝕・金剛・磐岩・雷電・光輻・重力')}</div>
            </div>
        `;
        return el;
    }

    function hideElementalLoader(hostEl) {
        if (!hostEl) return;
        const el = hostEl.querySelector('#lzhW3dElementLoader');
        if (!el) return;
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        setTimeout(() => {
            if (el && el.parentElement && el.style.opacity === '0') el.remove();
        }, 320);
    }

    /**
     * 第二動畫（第二次起進場）：天界降魂回主角身上＋周圍世界時間完全停止
     */
    async function playReEntrySoulDescent(engine, playerRig, hostEl, onSetTimeStopped) {
        if (!engine || !playerRig || !playerRig.playerGroup) return;
        ensureCutsceneStyles();
        const { THREE, scene, camera } = engine;
        const pg = playerRig.playerGroup;
        if (typeof onSetTimeStopped === 'function') onSetTimeStopped(true);

        // 時間停止覆蓋層（微去飽和晶體邊框＋精簡提示）
        const overlay = document.createElement('div');
        overlay.id = 'lzhW3dSoulDescentOverlay';
        overlay.className = 'pointer-events-none absolute inset-0 z-[48] flex flex-col items-center justify-between py-6 px-4 transition-opacity duration-500';
        overlay.style.background = 'radial-gradient(circle at center, transparent 42%, rgba(12, 22, 46, 0.56) 100%)';
        overlay.innerHTML = `
            <div class="px-4 py-1.5 rounded-full bg-slate-950/65 backdrop-blur-md border border-sky-300/35 text-[11px] font-bold tracking-[0.18em] text-sky-100">
                ${tr('時間靜止 · 靈魂自天界降臨', 'TIME FROZEN · SOUL DESCENT', '時間停止・天界より降魂')}
            </div>
            <div class="text-[11px] text-white/75 tracking-wider"></div>
        `;
        if (hostEl) hostEl.appendChild(overlay);

        // 3D 天界雲門、靜止懸浮微粒、降魂流星與落地衝擊波
        const fxGroup = new THREE.Group();
        scene.add(fxGroup);

        const portalMat = new THREE.MeshBasicMaterial({ color: 0xE0F2FE, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
        const portalRing = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.35, 44), portalMat);
        portalRing.rotation.x = Math.PI / 2;
        portalRing.position.set(pg.position.x, pg.position.y + 18, pg.position.z);
        fxGroup.add(portalRing);

        const portalInnerMat = new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
        const portalInner = new THREE.Mesh(new THREE.RingGeometry(0.65, 1.05, 36), portalInnerMat);
        portalInner.rotation.x = Math.PI / 2;
        portalInner.position.set(pg.position.x, pg.position.y + 17.85, pg.position.z);
        fxGroup.add(portalInner);

        // 時間靜止懸浮晶塵（凝滯在半空，直到降魂解凍瞬間散去）
        const motePts = [];
        for (let i = 0; i < 90; i++) {
            const ang = (i / 90) * Math.PI * 6;
            const rad = 1.6 + (i % 7) * 0.95;
            motePts.push(pg.position.x + Math.cos(ang) * rad, pg.position.y + 0.5 + (i % 11) * 1.1, pg.position.z + Math.sin(ang) * rad);
        }
        const moteGeo = new THREE.BufferGeometry();
        moteGeo.setAttribute('position', new THREE.Float32BufferAttribute(motePts, 3));
        const moteMat = new THREE.PointsMaterial({ color: 0xBAE6FD, size: 0.14, transparent: true, opacity: 0.82 });
        const motes = new THREE.Points(moteGeo, moteMat);
        fxGroup.add(motes);

        const soulMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
        const soulHaloMat = new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.65, depthWrite: false });
        const soulGroup = new THREE.Group();
        soulGroup.add(
            new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), soulMat),
            new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 16), soulHaloMat)
        );
        const soulTrailMat = new THREE.MeshBasicMaterial({ color: 0xBAE6FD, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
        const soulTrail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 5.4, 16, 1, true), soulTrailMat);
        soulTrail.position.y = 2.7;
        soulGroup.add(soulTrail);
        soulGroup.position.set(pg.position.x, pg.position.y + 18, pg.position.z);
        fxGroup.add(soulGroup);

        const waveMat = new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
        const waveRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.95, 48), waveMat);
        waveRing.rotation.x = -Math.PI / 2;
        waveRing.position.set(pg.position.x, pg.position.y + 0.14, pg.position.z);
        fxGroup.add(waveRing);

        const totalMs = 2400;
        const impactAt = 0.64;
        let released = false;

        try {
            await new Promise((resolve) => {
                const t0 = performance.now();
                const step = (now) => {
                    const p = Math.min(1, (now - t0) / totalMs);
                    if (p < impactAt) {
                        const k = p / impactAt;
                        const ease = k * k * k * (k * (k * 6 - 15) + 10);
                        const sy = pg.position.y + 18 * (1 - ease) + 1.05 * ease;
                        soulGroup.position.set(pg.position.x, sy, pg.position.z);
                        portalRing.rotation.z += 0.035;
                        portalInner.rotation.z -= 0.055;
                        const orbitAng = (1 - ease) * 1.15;
                        const radius = 5.4 + ease * 1.1;
                        camera.position.set(
                            pg.position.x + Math.sin(orbitAng) * radius,
                            Math.max(pg.position.y + 2.3, sy + 2.2 - ease * 1.1),
                            pg.position.z + Math.cos(orbitAng) * radius
                        );
                        camera.lookAt(pg.position.x, sy * 0.55 + (pg.position.y + 1.25) * 0.45, pg.position.z);
                    } else {
                        if (!released) {
                            released = true;
                            soulGroup.visible = false;
                            if (typeof onSetTimeStopped === 'function') onSetTimeStopped(false);
                            overlay.style.opacity = '0';
                        }
                        const k2 = (p - impactAt) / (1 - impactAt);
                        const outEase = 1 - Math.pow(1 - k2, 3);
                        waveMat.opacity = (1 - k2) * 0.88;
                        const sc = 1 + outEase * 17;
                        waveRing.scale.set(sc, sc, 1);
                        moteMat.opacity = Math.max(0, 0.82 * (1 - k2 * 1.6));
                        portalMat.opacity = Math.max(0, 0.78 * (1 - k2 * 1.8));
                        portalInnerMat.opacity = Math.max(0, 0.55 * (1 - k2 * 1.8));
                        camera.position.lerp(new THREE.Vector3(pg.position.x, pg.position.y + 2.9, pg.position.z + 6.4), 0.14);
                        camera.lookAt(pg.position.x, pg.position.y + 1.38, pg.position.z);
                    }

                    try { engine.renderFrame(); } catch (_) {}
                    if (p < 1) {
                        requestAnimationFrame(step);
                    } else {
                        resolve();
                    }
                };
                requestAnimationFrame(step);
            });
        } finally {
            try {
                fxGroup.traverse((o) => {
                    if (o.geometry) o.geometry.dispose();
                    if (o.material) o.material.dispose();
                });
                scene.remove(fxGroup);
            } catch (_) {}
            try { overlay.remove(); } catch (_) {}
            if (typeof onSetTimeStopped === 'function') onSetTimeStopped(false);
        }
    }

    /**
     * 第一動畫（首次轉生完整實機 3D 演出＋互動巨龍腹內教學）
     * @param {HTMLElement} hostEl
     * @param {Object} opts { forcedCharId, quality, onChooseStarter(charId), onComplete(charId) }
     */
    async function playFirstTimePrologue(hostEl, opts = {}) {
        ensureCutsceneStyles();
        if (!hostEl || !MODS.Engine || !MODS.CharacterLoader) {
            if (typeof opts.onComplete === 'function') opts.onComplete(opts.forcedCharId || 'traveler_male');
            return;
        }

        const isReplay = Boolean(opts.forcedCharId);
        let chosenCharId = opts.forcedCharId || '';
        let disposed = false;

        hostEl.innerHTML = `
            <div id="lzhPrologueRoot" class="relative w-full h-full bg-black overflow-hidden select-none">
                <div id="lzhPrologueCanvasMount" class="absolute inset-0"></div>
                <div id="lzhPrologueFlash" class="pointer-events-none absolute inset-0 z-[25] bg-black opacity-0 transition-opacity duration-200"></div>
                <div id="lzhPrologueFpvHands" class="pointer-events-none hidden absolute inset-0 z-[24] overflow-hidden"></div>
                <div id="lzhPrologueUiLayer" class="absolute inset-0 z-[30] pointer-events-none flex flex-col justify-between p-4 sm:p-6"></div>
            </div>
        `;

        const rootEl = hostEl.querySelector('#lzhPrologueRoot');
        const mountEl = hostEl.querySelector('#lzhPrologueCanvasMount');
        const flashEl = hostEl.querySelector('#lzhPrologueFlash');
        const fpvHandsEl = hostEl.querySelector('#lzhPrologueFpvHands');
        const uiLayer = hostEl.querySelector('#lzhPrologueUiLayer');

        showElementalLoader(rootEl, tr('正在載入轉生序章實機演出', 'Loading Prologue Cutscene', '転生プロローグを読み込み中'));

        let engine = null;
        try {
            engine = await MODS.Engine.createEngine(mountEl, opts.quality || 'medium');
        } catch (err) {
            hideElementalLoader(rootEl);
            if (typeof opts.onComplete === 'function') opts.onComplete(chosenCharId || 'traveler_male');
            return;
        }

        const { THREE, scene, camera } = engine;
        const CL = MODS.CharacterLoader;
        const maleMeta = CL.CHAR_POOL.find((c) => c.id === 'traveler_male');
        const femaleMeta = CL.CHAR_POOL.find((c) => c.id === 'traveler_female');

        // 預載藍硯與白影真實 GLB 模型（日後覆蓋 .glb 即自動換角！）
        const [lanYanActor, baiYingActor] = await Promise.all([
            CL.createActorModel(engine, maleMeta),
            CL.createActorModel(engine, femaleMeta)
        ]);
        hideElementalLoader(rootEl);

        const stageGroup = new THREE.Group();
        scene.add(stageGroup);

        const clearStage = () => {
            while (stageGroup.children.length > 0) {
                const child = stageGroup.children[0];
                stageGroup.remove(child);
                if (child !== lanYanActor.group && child !== baiYingActor.group) {
                    child.traverse((o) => {
                        if (o.geometry) o.geometry.dispose();
                        if (o.material) {
                            const mats = Array.isArray(o.material) ? o.material : [o.material];
                            mats.forEach((m) => m && m.dispose && m.dispose());
                        }
                    });
                }
            }
        };

        const setSubtitle = (speaker, line, extraTopRightHtml = '') => {
            uiLayer.innerHTML = `
                <div class="flex items-center justify-between gap-2 pointer-events-auto">
                    <div class="px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10.5px] font-semibold text-white/80 tracking-wider">
                        ${tr('序章 · 異界轉生', 'PROLOGUE · REINCARNATION', 'プロローグ・異界転生')}
                    </div>
                    <div class="flex items-center gap-2">${extraTopRightHtml}</div>
                </div>
                <div class="max-w-2xl w-full mx-auto mb-2 px-5 py-3.5 rounded-2xl bg-slate-950/85 backdrop-blur-xl border border-white/15 text-center shadow-2xl">
                    ${speaker ? `<div class="text-[11px] font-bold tracking-wider text-sky-300 mb-1">${speaker}</div>` : ''}
                    <div class="text-xs sm:text-sm font-medium text-white leading-relaxed">${line}</div>
                </div>
            `;
        };

        const runTimeline = (durationMs, onTick, allowSkip = false) => new Promise((resolve) => {
            let skipped = false;
            let raf = 0;
            const t0 = performance.now();
            const finish = () => {
                if (raf) cancelAnimationFrame(raf);
                resolve(skipped);
            };
            const bindSkip = () => {
                const btn = uiLayer.querySelector('#lzhPrologueSkipActBtn');
                if (btn) btn.onclick = () => { skipped = true; finish(); };
            };
            const step = (now) => {
                if (disposed || skipped) return finish();
                const t = Math.min(1, (now - t0) / durationMs);
                onTick(t, (now - t0) / 1000);
                try { engine.renderFrame(); } catch (_) {}
                if (allowSkip) bindSkip();
                if (t < 1) raf = requestAnimationFrame(step);
                else finish();
            };
            raf = requestAnimationFrame(step);
        });

        const skipBtnHtml = isReplay
            ? `<button type="button" id="lzhPrologueSkipActBtn" class="px-3 py-1 rounded-full bg-white/14 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer">${tr('快轉下幕', 'Next', '次へ')}</button>`
            : '';

        // 隱藏預設藍天，依各幕動態切換氛圍
        scene.children.forEach((c) => {
            if (c.isMesh && c.geometry && c.geometry.type === 'SphereGeometry') c.visible = false;
        });

        // ====================================================================
        // 第一幕：深夜馬路 → 大卡車高速撞向鏡頭 → 撞擊瞬間全黑
        // ====================================================================
        scene.background = new THREE.Color(0x060913);
        scene.fog = new THREE.FogExp2(0x060913, 0.03);
        const road = new THREE.Mesh(
            new THREE.PlaneGeometry(14, 140),
            new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.78 })
        );
        road.rotation.x = -Math.PI / 2;
        stageGroup.add(road);
        for (let z = -60; z <= 10; z += 8) {
            const stripe = new THREE.Mesh(
                new THREE.PlaneGeometry(0.26, 3.2),
                new THREE.MeshBasicMaterial({ color: 0xF8FAFC })
            );
            stripe.rotation.x = -Math.PI / 2;
            stripe.position.set(0, 0.02, z);
            stageGroup.add(stripe);
        }
        // 夜間道路兩側路燈光柱（強化卡車迎面加速的速度感）
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
        const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xFEF3C7 });
        for (let z = -52; z <= 2; z += 14) {
            for (const sx of [-6.4, 6.4]) {
                const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 8), poleMat);
                pole.position.set(sx, 3.1, z);
                const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), lampGlowMat);
                bulb.position.set(sx * 0.88, 6.0, z);
                stageGroup.add(pole, bulb);
            }
        }
        const truck = CL.buildIsekaiTruckRig(THREE);
        truck.position.set(0, 0, -56);
        stageGroup.add(truck);

        setSubtitle('', tr('夜色深沉的十字路口，一輛失控的卡車正朝你的方向呼嘯而來……', 'At a quiet midnight intersection, blinding headlights hurtle straight toward you...', '深夜の交差点、眩しいヘッドライトを放つトラックが真っ直ぐ迫ってくる……'), skipBtnHtml);

        await runTimeline(2700, (t) => {
            const accel = t * t * (0.45 + 0.75 * t);
            truck.position.z = -56 + accel * 55;
            const shake = t > 0.62 ? Math.pow((t - 0.62) / 0.38, 2) * 0.28 : 0;
            camera.position.set(Math.sin(t * 95) * shake, 1.55 + Math.cos(t * 78) * shake * 0.7, 4.4 - t * 0.35);
            camera.lookAt(0, 1.48, truck.position.z + 2.4);
            if (t > 0.86) {
                flashEl.style.background = '#FFFFFF';
                flashEl.style.opacity = String(Math.min(1, (t - 0.86) / 0.1));
            }
        }, isReplay);

        // 撞擊瞬間切純黑靜默
        flashEl.style.background = '#000000';
        flashEl.style.opacity = '1';
        clearStage();
        uiLayer.innerHTML = '';
        await new Promise((r) => setTimeout(r, 720));

        // ====================================================================
        // 第二幕：純白天界雲海（空無一物）→ 全身發光神明現身揮手
        // ====================================================================
        scene.background = new THREE.Color(0xD8EAFF);
        scene.fog = new THREE.FogExp2(0xE6F2FF, 0.015);

        const cloudFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(160, 160),
            new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.96 })
        );
        cloudFloor.rotation.x = -Math.PI / 2;
        stageGroup.add(cloudFloor);

        const cloudPuffs = [];
        const puffMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.92, transparent: true, opacity: 0.9 });
        for (let i = 0; i < 36; i++) {
            const puff = new THREE.Mesh(new THREE.SphereGeometry(1.4 + (i % 4) * 0.7, 10, 8), puffMat);
            puff.scale.set(1.8, 0.45, 1.4);
            puff.position.set(((i * 19) % 44) - 22, -0.15 + (i % 3) * 0.14, ((i * 23) % 44) - 26);
            stageGroup.add(puff);
            cloudPuffs.push(puff);
        }

        const deity = CL.buildGlowingDeityRig(THREE);
        deity.position.set(0, 5.5, -13);
        deity.scale.setScalar(0.01);
        stageGroup.add(deity);

        flashEl.style.opacity = '0';
        setSubtitle('', tr('回過神時，雙腳正踏在純白無邊的天界雲層之上。四周空無一物……', 'You awaken standing upon endless pure-white heavenly clouds. Nothing else exists...', '気づけば真っ白な天界の雲の上に立っていた。見渡す限り何もない……'), skipBtnHtml);

        await runTimeline(3400, (t, sec) => {
            camera.position.set(Math.sin(sec * 0.35) * 0.65, 1.88, 5.4 - t * 0.65);
            camera.lookAt(0, 2.35, -10);
            cloudPuffs.forEach((p, idx) => { p.position.x += Math.sin(sec * 0.3 + idx) * 0.002; });
            if (t > 0.38) {
                const rawK = Math.min(1, (t - 0.38) / 0.36);
                const k = 1 - Math.pow(1 - rawK, 3);
                deity.scale.setScalar(0.01 + 1.15 * k);
                deity.position.y = 4.5 - 2.1 * k + Math.sin(sec * 2.1) * 0.14;
                deity.userData.haloOuter.rotation.z = sec * 0.6;
                deity.userData.haloInner.rotation.z = -sec * 0.9;
                if (t > 0.72) {
                    const waveK = (t - 0.72) / 0.28;
                    deity.userData.armR.rotation.z = Math.sin(waveK * Math.PI * 1.5) * 0.75;
                    setSubtitle(
                        tr('未知的發光神明', 'Luminous Deity', '光を纏う神'),
                        tr('全身散發刺眼光芒、看不清面容的神明輕輕一揮手，眼前的空間驟然裂開景象——', 'A blinding, faceless deity descends and waves a hand—parting the void before you.', '全身が眩く光り素顔の知れぬ神が手を振ると、目の前に戦場の光景が浮かび上がった——'),
                        skipBtnHtml
                    );
                }
            }
        }, isReplay);

        // ====================================================================
        // 第三幕：實機 3D 雙子（藍硯＆白影）＋惡魔並肩與神作戰 → 選擇主角
        // ====================================================================
        // 讓雙子呈 3/4 側前英勇戰鬥姿態，確保鏡頭清楚看見藍硯與白影兩人面容與裝備！
        lanYanActor.group.position.set(-1.55, 0.28, -3.6);
        lanYanActor.group.rotation.set(0, 0.42, 0);
        baiYingActor.group.position.set(1.55, 0.28, -3.6);
        baiYingActor.group.rotation.set(0, -0.42, 0);
        const demon = CL.buildDemonAllyRig(THREE);
        demon.position.set(0.15, 0.55, -6.2);
        demon.rotation.y = Math.PI * 0.74;
        stageGroup.add(lanYanActor.group, baiYingActor.group, demon);

        // 戰鬥能量碰撞光球與雙子能量光束
        const clashMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.78, depthWrite: false });
        const clashOrb = new THREE.Mesh(new THREE.SphereGeometry(0.72, 18, 16), clashMat);
        clashOrb.position.set(0, 2.4, -10.2);
        const clashRing = new THREE.Mesh(
            new THREE.RingGeometry(0.95, 1.35, 36),
            new THREE.MeshBasicMaterial({ color: 0xFDE68A, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
        );
        clashRing.position.copy(clashOrb.position);
        stageGroup.add(clashOrb, clashRing);

        const updateAct3Motion = (sec) => {
            if (typeof lanYanActor.updateCombatStance === 'function') lanYanActor.updateCombatStance(sec);
            if (typeof baiYingActor.updateCombatStance === 'function') baiYingActor.updateCombatStance(sec + 0.4);
            lanYanActor.group.position.y = 0.28 + Math.sin(sec * 3.0) * 0.06;
            baiYingActor.group.position.y = 0.28 + Math.cos(sec * 3.0) * 0.06;
            demon.position.y = 0.52 + Math.sin(sec * 3.6) * 0.14;
            if (demon.userData && typeof demon.userData.updateTailMotion === 'function') {
                demon.userData.updateTailMotion(sec);
            }
            deity.userData.haloOuter.rotation.z = sec * 0.7;
            deity.userData.haloInner.rotation.z = -sec * 1.0;
            clashOrb.scale.setScalar(0.86 + Math.sin(sec * 11) * 0.25);
            clashRing.rotation.z = sec * 2.2;
        };

        const wd = MODS.WorldData;
        const pickStarterLive = () => new Promise((resolve) => {
            if (chosenCharId) {
                setSubtitle(
                    tr('天界戰場', 'Celestial Clash', '天界の決戦'),
                    tr('藍硯與白影正帶著赤炎九尾妖狐惡魔並肩與神明激戰！', 'Lan Yan and Bai Ying fight side-by-side with their Crimson Nine-Tailed Fox Demon ally against the deity!', '藍硯と白影が赤炎の九尾妖狐（悪魔）と共に神と激突している！'),
                    skipBtnHtml
                );
                runTimeline(2100, (t, sec) => {
                    updateAct3Motion(sec);
                    camera.position.set(Math.sin(sec * 0.45) * 1.6, 1.95, 1.35);
                    camera.lookAt(0, 1.35, -5.0);
                }, isReplay).then(() => resolve(chosenCharId));
                return;
            }

            let picking = true;
            const animateBattle = (now) => {
                if (!picking || disposed) return;
                const sec = now / 1000;
                updateAct3Motion(sec);
                camera.position.set(Math.sin(sec * 0.28) * 1.1, 1.88, 1.15);
                camera.lookAt(0, 1.32, -4.6);
                try { engine.renderFrame(); } catch (_) {}
                requestAnimationFrame(animateBattle);
            };
            requestAnimationFrame(animateBattle);

            uiLayer.innerHTML = `
                <div class="flex items-center justify-between pointer-events-auto">
                    <div class="px-3.5 py-1.5 rounded-full bg-slate-950/85 backdrop-blur-md border border-sky-300/45 text-[11px] font-bold text-white shadow-lg">
                        ${tr('藍硯與白影正攜九尾妖狐惡魔與神明激戰 · 請選擇你注視的主角', 'Lan Yan, Bai Ying & Nine-Tailed Fox Demon clash with the Deity — Choose Your Protagonist', '藍硯・白影と九尾妖狐（悪魔）が神と激突中・主人公を選択してください')}
                    </div>
                </div>
                <div class="pointer-events-auto max-w-2xl w-full mx-auto space-y-2.5">
                    <div class="grid grid-cols-2 gap-3">
                        <button type="button" data-prologue-pick="traveler_male"
                            class="p-3.5 rounded-2xl bg-slate-950/90 hover:bg-slate-900/95 backdrop-blur-xl border border-sky-400/50 hover:border-sky-300 text-left flex items-center gap-3 transition cursor-pointer shadow-2xl">
                            <img src="images/world3d/lanyan_avatar.jpg" alt="藍硯" class="w-14 h-14 rounded-xl object-cover object-top border border-white/25 shrink-0 bg-slate-800">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-sm font-extrabold text-white">${tr('藍硯（哥哥）', 'Lan Yan (Brother)', '藍硯（兄）')}</span>
                                    <span class="px-1.5 py-0.5 rounded bg-white/15 text-[9.5px] font-bold text-slate-200">${tr('無屬性', 'None', '無属性')}</span>
                                </div>
                                <div class="text-[11px] text-slate-300 mt-0.5 line-clamp-2">${tr('眼神銳利・深藍髮・外星高科技皮外套戰衣', 'Sharp eyes · Dark blue hair · Sci-fi tactical jacket', '鋭い瞳・深藍髪・異星ハイテク戦闘服')}</div>
                            </div>
                        </button>
                        <button type="button" data-prologue-pick="traveler_female"
                            class="p-3.5 rounded-2xl bg-slate-950/90 hover:bg-slate-900/95 backdrop-blur-xl border border-sky-300/50 hover:border-sky-200 text-left flex items-center gap-3 transition cursor-pointer shadow-2xl">
                            <img src="images/world3d/baiying_avatar.jpg" alt="白影" class="w-14 h-14 rounded-xl object-cover object-top border border-white/25 shrink-0 bg-slate-800">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-sm font-extrabold text-white">${tr('白影（妹妹）', 'Bai Ying (Sister)', '白影（妹）')}</span>
                                    <span class="px-1.5 py-0.5 rounded bg-white/15 text-[9.5px] font-bold text-slate-200">${tr('無屬性', 'None', '無属性')}</span>
                                </div>
                                <div class="text-[11px] text-slate-300 mt-0.5 line-clamp-2">${tr('幹練冷靜・淺藍髮・外星高科技連體短裙', 'Composed · Ice-blue hair · Sci-fi combat dress', '有能で冷静・浅藍髪・異星ハイテク短裙')}</div>
                            </div>
                        </button>
                    </div>
                    <div class="text-center text-[10.5px] text-slate-900 bg-white/90 backdrop-blur-sm rounded-full py-1 px-3 mx-auto w-fit font-semibold shadow-md">
                        ${tr('選定後將永久鎖定該主角軀體，無法再次重選或切換另一位主角', 'Permanent choice: locks your protagonist permanently', '決定後は永久固定され、再選択や切替はできません')}
                    </div>
                </div>
            `;

            uiLayer.querySelectorAll('[data-prologue-pick]').forEach((btn) => {
                btn.onclick = () => {
                    const id = btn.getAttribute('data-prologue-pick');
                    if (!id) return;
                    picking = false;
                    chosenCharId = id;
                    if (typeof opts.onChooseStarter === 'function') opts.onChooseStarter(id);
                    resolve(id);
                };
            });
        });

        chosenCharId = await pickStarterLive();
        if (disposed) { engine.dispose(); return; }

        const pickedActor = chosenCharId === 'traveler_male' ? lanYanActor : baiYingActor;
        const siblingActor = chosenCharId === 'traveler_male' ? baiYingActor : lanYanActor;
        const pickedName = chosenCharId === 'traveler_male' ? tr('藍硯', 'Lan Yan', '藍硯') : tr('白影', 'Bai Ying', '白影');
        const siblingName = chosenCharId === 'traveler_male' ? tr('白影', 'Bai Ying', '白影') : tr('藍硯', 'Lan Yan', '藍硯');

        // ====================================================================
        // 第四幕（精確分鏡）：
        //  4A：所選主角疑受你的靈魂共鳴影響原地昏迷 ＋ 同時九尾狐惡魔率先遭神明重擊
        //  4B：反主趁機衝過來撕開次元裂縫丟入主角 → 此時九尾狐惡魔已戰敗消散 → 神明攻擊反主迫其縱身跳開
        //  4C：神明察覺次元裂縫，打了一個響指 → 將尚未進入裂縫、仍以第三人稱觀戰的「你」強行吸進裂縫灌入主角身體！
        // ====================================================================
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xFEF08A, transparent: true, opacity: 0.92, depthWrite: false });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.42, 16, 12), beamMat);
        beam.rotation.x = Math.PI / 2;
        beam.position.set(0, 2.0, -9.5);
        beam.visible = false;
        stageGroup.add(beam);

        // 靈魂共鳴波紋（引發主角原地昏迷的青白光環）
        const soulRippleMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
        const soulRipple = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.55, 32), soulRippleMat);
        soulRipple.rotation.x = -Math.PI / 2;
        soulRipple.position.set(pickedActor.group.position.x, 0.36, pickedActor.group.position.z);
        soulRipple.scale.setScalar(0.1);
        stageGroup.add(soulRipple);

        // 次元裂縫雙層光環
        const riftGroup = new THREE.Group();
        const riftMat = new THREE.MeshBasicMaterial({ color: 0x7C3AED, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
        const riftRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 2.35, 40), riftMat);
        riftRing.rotation.x = -Math.PI / 2;
        const riftCore = new THREE.Mesh(
            new THREE.CircleGeometry(1.75, 32),
            new THREE.MeshBasicMaterial({ color: 0x050714, transparent: true, opacity: 0.94, side: THREE.DoubleSide })
        );
        riftCore.rotation.x = -Math.PI / 2;
        riftCore.position.y = -0.02;
        riftGroup.add(riftRing, riftCore);
        riftGroup.position.set(pickedActor.group.position.x * 0.65, 0.14, -3.4);
        riftGroup.scale.setScalar(0.001);
        stageGroup.add(riftGroup);

        // 神明響指衝擊波紋
        const snapRingMat = new THREE.MeshBasicMaterial({ color: 0xFDE68A, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
        const snapRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.55, 36), snapRingMat);
        snapRing.visible = false;
        stageGroup.add(snapRing);

        const pickedStartX = pickedActor.group.position.x;
        const siblingStartX = siblingActor.group.position.x;

        // 4A：所選主角受你靈魂影響突然原地昏迷 ＋ 同時九尾狐惡魔先遭神明光束重擊
        setSubtitle(
            pickedName,
            tr(`就在你凝視${pickedName}的瞬間，${pickedName}彷彿受到你靈魂的莫名共鳴衝擊，驟然失去意識原地昏迷倒下！同一時間，前線的九尾妖狐惡魔率先遭到神明耀眼光束正面重擊！`, `The moment your gaze locks onto ${pickedName}, an inexplicable resonance from your soul strikes—${pickedName} collapses unconscious on the spot! At that exact instant, the Nine-Tailed Fox Demon takes the first devastating blast from the deity!`, `${pickedName}に視線を定めた瞬間、君の魂の共鳴を受けたかのように${pickedName}がその場で意識を失い倒れ込む！同時に前線の九尾妖狐（悪魔）が神の光撃を真っ先に受けた！`),
            skipBtnHtml
        );
        await runTimeline(3000, (t, sec) => {
            if (typeof siblingActor.updateCombatStance === 'function') siblingActor.updateCombatStance(sec);
            if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec * 1.4);
            deity.userData.haloOuter.rotation.z = sec * 1.1;
            deity.userData.haloInner.rotation.z = -sec * 1.4;

            // 所選主角受靈魂波動影響原地昏迷傾倒
            soulRipple.scale.setScalar(0.2 + t * 3.8);
            soulRippleMat.opacity = Math.max(0, 0.85 * (1 - t));
            const fallK = Math.min(1, Math.max(0, (t - 0.12) / 0.55));
            const smoothFall = fallK * fallK * (3 - 2 * fallK);
            pickedActor.group.rotation.x = -smoothFall * (Math.PI * 0.48);
            pickedActor.group.position.y = Math.max(0.18, 0.28 - smoothFall * 0.14);

            // 神明先攻擊九尾狐惡魔（光束直擊九尾狐）
            if (t > 0.34) {
                const hitK = (t - 0.34) / 0.66;
                beam.visible = hitK < 0.72;
                beam.position.set(0, 1.85, -10.2 + hitK * 2.2);
                deity.userData.armR.rotation.z = -1.25;
                demon.position.z = -7.4 + hitK * 1.1;
                demon.rotation.x = hitK * 0.45;
                clashOrb.scale.setScalar(1.2 + hitK * 0.8);
                clashOrb.position.set(0, 1.8, -7.2);
            }
            camera.position.set(pickedStartX * 0.35, 2.05, 2.15);
            camera.lookAt(pickedStartX * 0.4, 1.25, -4.8);
        }, isReplay);
        beam.visible = false;
        soulRipple.visible = false;

        // 4B：反主趁此空隙急忙衝過來撕開次元裂縫丟進主角 → 此時九尾狐惡魔已被擊敗 → 神明襲擊反主迫其縱身跳開
        setSubtitle(
            siblingName,
            tr(`${siblingName}趁神明壓制惡魔的空隙火速衝到身旁，奮力撕開次元裂縫將昏迷的${pickedName}丟入其中！然而此時九尾妖狐惡魔已遭擊敗消散，神明隨即襲向${siblingName}——${siblingName}為了躲避致命一擊，只能縱身跳開！`, `${siblingName} seizes the opening, rushes over to tear open a dimensional rift, and throws unconscious ${pickedName} inside! By now the Nine-Tailed Fox Demon has already fallen—the deity strikes at ${siblingName}, forcing ${siblingName} to leap away!`, `${siblingName}はその隙に駆け寄り次元裂縫を切り裂き、意識を失った${pickedName}を中へ投げ込んだ！だが九尾妖狐は既に撃破され、神の追撃を躱すため${siblingName}は跳び退くしかなかった！`),
            skipBtnHtml
        );
        await runTimeline(3600, (t, sec) => {
            deity.userData.haloOuter.rotation.z = sec * 1.2;
            if (t < 0.56) {
                const k = t / 0.56;
                const sk = 1 - Math.pow(1 - k, 3);
                // 反主衝向主角並撕開裂縫
                siblingActor.group.position.set(
                    siblingStartX + (pickedStartX * 0.55 - siblingStartX) * sk,
                    0.30,
                    -3.6 + Math.sin(k * Math.PI) * 0.35
                );
                riftGroup.scale.setScalar(0.01 + sk * 1.15);
                riftRing.rotation.z += 0.14;
                // 主角被丟進裂縫中下墜
                if (k > 0.35) {
                    const dropK = (k - 0.35) / 0.65;
                    pickedActor.group.position.set(
                        pickedStartX + (riftGroup.position.x - pickedStartX) * dropK,
                        0.22 - dropK * 4.4,
                        -3.4
                    );
                }
                // 九尾狐惡魔已遭擊敗逐步消散
                demon.scale.setScalar(Math.max(0.01, 1 - k * 1.25));
                demon.position.y += 0.014;
                clashOrb.visible = k < 0.45;
                clashRing.visible = k < 0.45;
                camera.position.set(0.3, 2.4, 2.2);
                camera.lookAt(riftGroup.position.x * 0.7, 0.85, -3.6);
            } else {
                demon.visible = false;
                const k = (t - 0.56) / 0.44;
                riftRing.rotation.z += 0.14;
                // 神明攻擊反主，反主縱身跳開閃避！
                beam.visible = k < 0.62;
                beam.position.set(riftGroup.position.x, 1.55, -8.5 + k * 5.2);
                const dodgeSign = siblingStartX >= 0 ? 1 : -1;
                siblingActor.group.position.x = pickedStartX * 0.55 + dodgeSign * k * 4.4;
                siblingActor.group.position.y = 0.3 + Math.sin(k * Math.PI) * 1.75;
                siblingActor.group.rotation.z = -dodgeSign * Math.sin(k * Math.PI) * 0.48;
                camera.position.set(0.2, 2.35, 2.35);
                camera.lookAt(riftGroup.position.x * 0.5, 1.2, -5.0);
            }
        }, isReplay);
        beam.visible = false;
        demon.visible = false;

        // 4C：神明察覺次元裂縫，打了一個響指 → 將尚未進入裂縫、仍以第三人稱觀戰的「你」吸進裂縫灌入主角身體！
        const soulBeamMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.92, depthWrite: false });
        const soulTether = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, 10, 12), soulBeamMat);
        soulTether.visible = false;
        stageGroup.add(soulTether);

        setSubtitle(
            tr('未知的發光神明', 'Luminous Deity', '光を纏う神'),
            tr(`神明垂眸望見腳下敞開的次元裂縫，抬手輕輕打了個響指——「啪！」強大引力瞬間鎖定仍在裂縫外以第三人稱觀戰的「你」，將你的靈魂硬生生吸進裂縫、貫入${pickedName}的身體！`, `The deity spots the open dimensional rift and snaps its fingers—"SNAP!" An unstoppable pull locks onto YOU—still watching outside in 3rd person—yanking your soul straight into the rift and into ${pickedName}'s body!`, `神は開いた次元裂縫に気付き、指を鳴らした——「パチン！」まだ裂縫の外で第三者として観戦していた「君」の魂が強烈に吸い込まれ、${pickedName}の身体へと強制的に引き込まれた！`),
            skipBtnHtml
        );
        await runTimeline(3200, (t, sec) => {
            riftRing.rotation.z += 0.16;
            deity.userData.haloOuter.rotation.z = sec * 1.5;
            if (t < 0.38) {
                // 神明逼近並抬手打響指
                const k = t / 0.38;
                deity.position.z = -13 + k * 4.5;
                deity.userData.armR.rotation.z = -1.45;
                if (k > 0.65) {
                    const sk = (k - 0.65) / 0.35;
                    snapRing.visible = true;
                    snapRing.position.set(0.85, 2.75, deity.position.z + 0.8);
                    snapRing.scale.setScalar(0.3 + sk * 6.5);
                    snapRingMat.opacity = Math.max(0, 1 - sk);
                }
                camera.position.set(0, 2.35, 2.4);
                camera.lookAt(0, 2.1, deity.position.z);
            } else {
                // 你的第三人稱視角被 violently 吸進裂縫與主角軀體！
                snapRing.visible = false;
                const k = (t - 0.38) / 0.62;
                const ek = k * k;
                soulTether.visible = true;
                soulTether.position.set(riftGroup.position.x * 0.5, 1.3 - ek * 2.5, 0.2 - ek * 2.8);
                soulTether.rotation.x = Math.PI / 2.5;
                camera.position.set(
                    riftGroup.position.x * ek,
                    2.35 - ek * 6.0,
                    2.4 - ek * 5.8
                );
                camera.lookAt(riftGroup.position.x, -4.2, -3.4);
                if (k > 0.78) {
                    flashEl.style.background = '#38BDF8';
                    flashEl.style.opacity = String((k - 0.78) / 0.22);
                }
            }
        }, isReplay);

        // ====================================================================
        // 第五幕：切換第一人稱視角 → 低頭端詳自己的雙手 → 慢慢仰望次元裂縫緩緩關閉 → 再次暈厥
        // ====================================================================
        clearStage();
        scene.background = new THREE.Color(0x050714);
        scene.fog = new THREE.FogExp2(0x050714, 0.025);
        // 異空間星塵流
        const starGeo = new THREE.BufferGeometry();
        const starPts = [];
        for (let i = 0; i < 240; i++) {
            starPts.push((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 32, (Math.random() - 0.5) * 26);
        }
        starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPts, 3));
        const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x93C5FD, size: 0.14 }));
        stageGroup.add(stars);

        const closingRiftGrp = new THREE.Group();
        const closingRift = new THREE.Mesh(
            new THREE.RingGeometry(0.18, 2.85, 44),
            new THREE.MeshBasicMaterial({ color: 0xA855F7, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
        );
        const closingRiftInner = new THREE.Mesh(
            new THREE.RingGeometry(0.06, 1.25, 36),
            new THREE.MeshBasicMaterial({ color: 0xE0F2FE, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
        );
        closingRiftGrp.add(closingRift, closingRiftInner);
        closingRiftGrp.rotation.x = Math.PI / 2;
        closingRiftGrp.position.set(0, 9.5, -1.5);
        stageGroup.add(closingRiftGrp);

        // 第一人稱雙手視覺疊層（貼合藍硯深灰藍露指手套／白影純白袖套配色）
        const sleeveCol = chosenCharId === 'traveler_male' ? '#1E293B' : '#F1F5F9';
        const trimCol = '#38BDF8';
        fpvHandsEl.classList.remove('hidden');
        fpvHandsEl.innerHTML = `
            <div id="lzhFpvHandsInner" class="absolute inset-x-0 bottom-0 flex justify-between px-[12%] sm:px-[20%] transition-transform duration-500" style="transform:translateY(36px);">
                <svg class="w-40 sm:w-52 h-44 drop-shadow-[0_0_18px_rgba(56,189,248,0.45)]" viewBox="0 0 180 180" fill="none">
                    <path d="M35 180 L55 102 C58 88 76 74 88 76 C95 77 95 92 92 102 L104 62 C107 52 118 54 117 65 L108 100 L124 64 C128 55 138 59 135 70 L122 105 L140 76 C144 69 154 74 149 84 L126 128 L108 180 Z" fill="#FDE2C8" stroke="#0F172A" stroke-width="2.5"/>
                    <path d="M34 180 L54 106 L124 128 L108 180 Z" fill="${sleeveCol}" stroke="${trimCol}" stroke-width="2.5"/>
                </svg>
                <svg class="w-40 sm:w-52 h-44 scale-x-[-1] drop-shadow-[0_0_18px_rgba(56,189,248,0.45)]" viewBox="0 0 180 180" fill="none">
                    <path d="M35 180 L55 102 C58 88 76 74 88 76 C95 77 95 92 92 102 L104 62 C107 52 118 54 117 65 L108 100 L124 64 C128 55 138 59 135 70 L122 105 L140 76 C144 69 154 74 149 84 L126 128 L108 180 Z" fill="#FDE2C8" stroke="#0F172A" stroke-width="2.5"/>
                    <path d="M34 180 L54 106 L124 128 L108 180 Z" fill="${sleeveCol}" stroke="${trimCol}" stroke-width="2.5"/>
                </svg>
            </div>
        `;
        flashEl.style.opacity = '0';
        setSubtitle(
            `${pickedName}（${tr('第一人稱視角', '1st-Person POV', '一人称視点')}）`,
            tr('視角驟然切換為第一人稱——你顫抖著抬起這具陌生的雙手，隨後緩緩仰頭，無力地注視著上方那道次元裂縫一點一點慢慢合攏關閉，意識再度沉入深邃黑暗……', 'Your vision snaps into 1st-person—you stare at your unfamiliar hands, then tilt your head upward and slowly watch the dimensional rift narrow and seal shut above you before blacking out once more...', '視界が一人称へと切り替わる——震える見知らぬ両手を見つめ、やがて頭上の次元裂縫がゆっくりと閉じていくのを最後に見届け、意識は再び闇へ沈んだ……'),
            skipBtnHtml
        );

        await runTimeline(4200, (t) => {
            stars.position.y = (stars.position.y + 0.34) % 10;
            const handsInner = fpvHandsEl.querySelector('#lzhFpvHandsInner');
            if (t < 0.34) {
                camera.position.set(0, 0, 0);
                camera.lookAt(0, -1.8, -3);
                if (handsInner) handsInner.style.transform = `translateY(${Math.round(36 - (t / 0.34) * 34)}px)`;
            } else {
                const k = (t - 0.34) / 0.66;
                const ease = k * k * (3 - 2 * k);
                camera.lookAt(0, -1.8 + Math.min(1, ease * 1.35) * 9.8, -2.2);
                // 裂縫緩慢縮小扁平收合，最後歸於一點微光消散
                const shrink = Math.max(0.002, 1 - ease * 0.998);
                closingRiftGrp.scale.set(shrink, shrink * (1 - ease * 0.45), shrink);
                closingRift.rotation.z += 0.08;
                closingRiftInner.rotation.z -= 0.12;
                if (handsInner) handsInner.style.transform = `translateY(${Math.round(Math.min(1, k * 2.2) * 95)}px)`;
                if (k > 0.78) {
                    flashEl.style.background = '#000000';
                    flashEl.style.opacity = String((k - 0.78) / 0.22);
                }
            }
        }, isReplay);
        fpvHandsEl.classList.add('hidden');
        fpvHandsEl.innerHTML = '';

        // ====================================================================
        // 第六幕：實機互動教學關——巨龍胃內（堆疊肉壁＋水光濕潤反光＋脈動血管血絲 PBR）
        // ====================================================================
        clearStage();
        scene.background = new THREE.Color(0x16050B);
        scene.fog = new THREE.FogExp2(0x1E0710, 0.056);

        // 程序化高質感有機胃壁 PBR 貼圖組（堆疊肌理肉褶＋水光濕潤高光＋分支血管與微細血絲）
        const createOrganicBellyTextures = () => {
            const S = 512;
            const cAlb = document.createElement('canvas'); cAlb.width = S; cAlb.height = S;
            const aCtx = cAlb.getContext('2d');
            const cBump = document.createElement('canvas'); cBump.width = S; cBump.height = S;
            const bCtx = cBump.getContext('2d');
            const cRough = document.createElement('canvas'); cRough.width = S; cRough.height = S;
            const rCtx = cRough.getContext('2d');
            const cEm = document.createElement('canvas'); cEm.width = S; cEm.height = S;
            const eCtx = cEm.getContext('2d');

            // 1. 深紅肉質基底
            aCtx.fillStyle = '#4B1020';
            aCtx.fillRect(0, 0, S, S);
            bCtx.fillStyle = '#505050';
            bCtx.fillRect(0, 0, S, S);
            rCtx.fillStyle = '#3A3A3A'; // 整體偏向低粗糙度濕潤反光
            rCtx.fillRect(0, 0, S, S);
            eCtx.fillStyle = '#000000';
            eCtx.fillRect(0, 0, S, S);

            // 2. 多層堆疊肉褶與柔軟肌肉隆起（陰影凹溝＋紅潤高光隆起）
            let seed = 4242;
            const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
            for (let i = 0; i < 65; i++) {
                const cx = rnd() * S;
                const cy = rnd() * S;
                const rx = 42 + rnd() * 92;
                const ry = 18 + rnd() * 44;
                const ang = (rnd() - 0.5) * 0.7;
                aCtx.save();
                aCtx.translate(cx, cy);
                aCtx.rotate(ang);
                const g = aCtx.createRadialGradient(0, -ry * 0.25, 3, 0, 0, rx);
                g.addColorStop(0, '#9E2A45');
                g.addColorStop(0.52, '#6E172E');
                g.addColorStop(0.88, '#340A16');
                g.addColorStop(1, 'rgba(52,10,22,0)');
                aCtx.fillStyle = g;
                aCtx.beginPath();
                aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
                aCtx.fill();
                aCtx.restore();

                // 對應 Bump 隆起高度
                bCtx.save();
                bCtx.translate(cx, cy);
                bCtx.rotate(ang);
                const bg = bCtx.createRadialGradient(0, 0, 2, 0, 0, rx);
                bg.addColorStop(0, '#F5F5F5');
                bg.addColorStop(0.65, '#8A8A8A');
                bg.addColorStop(1, 'rgba(20,20,20,0)');
                bCtx.fillStyle = bg;
                bCtx.beginPath();
                bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
                bCtx.fill();
                bCtx.restore();

                // 濕潤黏液高光斑（越深代表粗糙度越低、水光感越強）
                rCtx.save();
                rCtx.translate(cx, cy - ry * 0.18);
                rCtx.rotate(ang);
                const rg = rCtx.createRadialGradient(0, 0, 1, 0, 0, rx * 0.65);
                rg.addColorStop(0, '#0C0C0C');
                rg.addColorStop(0.65, '#262626');
                rg.addColorStop(1, 'rgba(90,90,90,0)');
                rCtx.fillStyle = rg;
                rCtx.beginPath();
                rCtx.ellipse(0, 0, rx * 0.65, ry * 0.55, 0, 0, Math.PI * 2);
                rCtx.fill();
                rCtx.restore();
            }

            // 3. 遞迴分支粗血管與細密微血管血絲網路（同時繪於 Albedo、Bump 與微弱脈動 Emissive）
            const drawVeinBranch = (x, y, ang, len, width, depth) => {
                if (depth <= 0 || len < 5) return;
                const x2 = x + Math.cos(ang) * len;
                const y2 = y + Math.sin(ang) * len;
                const mx = (x + x2) * 0.5 + (rnd() - 0.5) * len * 0.35;
                const my = (y + y2) * 0.5 + (rnd() - 0.5) * len * 0.35;

                // 深紫紅粗血管＋亮緋紅毛細血絲
                aCtx.strokeStyle = depth >= 3 ? 'rgba(95, 10, 38, 0.88)' : 'rgba(218, 42, 82, 0.72)';
                aCtx.lineWidth = width;
                aCtx.lineCap = 'round';
                aCtx.beginPath(); aCtx.moveTo(x, y); aCtx.quadraticCurveTo(mx, my, x2, y2); aCtx.stroke();

                bCtx.strokeStyle = depth >= 3 ? 'rgba(235,235,235,0.85)' : 'rgba(180,180,180,0.55)';
                bCtx.lineWidth = width * 1.15;
                bCtx.beginPath(); bCtx.moveTo(x, y); bCtx.quadraticCurveTo(mx, my, x2, y2); bCtx.stroke();

                if (depth >= 2) {
                    eCtx.strokeStyle = depth >= 3 ? 'rgba(225, 29, 72, 0.65)' : 'rgba(251, 113, 133, 0.42)';
                    eCtx.lineWidth = width * 0.75;
                    eCtx.beginPath(); eCtx.moveTo(x, y); eCtx.quadraticCurveTo(mx, my, x2, y2); eCtx.stroke();
                }

                const branches = depth >= 3 ? 2 : (rnd() < 0.78 ? 2 : 1);
                for (let b = 0; b < branches; b++) {
                    drawVeinBranch(x2, y2, ang + (rnd() - 0.5) * 1.05, len * (0.64 + rnd() * 0.22), width * 0.66, depth - 1);
                }
            };
            for (let v = 0; v < 16; v++) {
                drawVeinBranch(rnd() * S, rnd() * S, rnd() * Math.PI * 2, 46 + rnd() * 44, 4.2 + rnd() * 2.4, 4);
            }
            // 微細表面血絲與濕潤水珠點
            for (let s = 0; s < 140; s++) {
                const sx = rnd() * S, sy = rnd() * S;
                aCtx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
                aCtx.lineWidth = 0.75;
                aCtx.beginPath();
                aCtx.moveTo(sx, sy);
                aCtx.quadraticCurveTo(sx + (rnd() - 0.5) * 18, sy + (rnd() - 0.5) * 18, sx + (rnd() - 0.5) * 28, sy + (rnd() - 0.5) * 28);
                aCtx.stroke();
            }

            const makeTex = (canvas, isColor) => {
                const tex = new THREE.CanvasTexture(canvas);
                tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
                tex.repeat.set(3, 3);
                if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
                return tex;
            };
            return {
                map: makeTex(cAlb, true),
                bumpMap: makeTex(cBump, false),
                roughnessMap: makeTex(cRough, false),
                emissiveMap: makeTex(cEm, true)
            };
        };

        const bellyTex = createOrganicBellyTextures();
        const wetFleshMat = new THREE.MeshPhysicalMaterial({
            map: bellyTex.map,
            bumpMap: bellyTex.bumpMap,
            bumpScale: 0.42,
            roughnessMap: bellyTex.roughnessMap,
            roughness: 0.24,
            metalness: 0.06,
            clearcoat: 1.0,
            clearcoatRoughness: 0.09,
            reflectivity: 1.0,
            emissive: new THREE.Color(0x9F1239),
            emissiveMap: bellyTex.emissiveMap,
            emissiveIntensity: 0.55
        });
        const wetAcidFloorMat = new THREE.MeshPhysicalMaterial({
            map: bellyTex.map,
            bumpMap: bellyTex.bumpMap,
            bumpScale: 0.26,
            color: 0x6B182E,
            roughness: 0.12,
            metalness: 0.08,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            emissive: new THREE.Color(0x881337),
            emissiveMap: bellyTex.emissiveMap,
            emissiveIntensity: 0.42
        });

        // 濕潤反光胃底肉層＋微光薄層胃液鏡面
        const bellyFloor = new THREE.Mesh(new THREE.CircleGeometry(10.2, 40), wetAcidFloorMat);
        bellyFloor.rotation.x = -Math.PI / 2;
        stageGroup.add(bellyFloor);

        const gastricPool = new THREE.Mesh(
            new THREE.CircleGeometry(7.8, 36),
            new THREE.MeshPhysicalMaterial({
                color: 0x881337,
                roughness: 0.06,
                metalness: 0.12,
                clearcoat: 1.0,
                clearcoatRoughness: 0.04,
                transparent: true,
                opacity: 0.36
            })
        );
        gastricPool.rotation.x = -Math.PI / 2;
        gastricPool.position.y = 0.03;
        stageGroup.add(gastricPool);

        // 有機堆疊肉壁拱肋（帶不規則肉褶起伏）＋ 兩側層層堆疊肉團
        const fleshyRibs = [];
        for (let i = 0; i < 8; i++) {
            const ribGeo = new THREE.TorusGeometry(6.45 - Math.sin(i * 0.4) * 0.35, 0.56 + (i % 2) * 0.16, 14, 32, Math.PI);
            const rPos = ribGeo.attributes.position;
            for (let k = 0; k < rPos.count; k++) {
                const vx = rPos.getX(k), vy = rPos.getY(k), vz = rPos.getZ(k);
                const lump = 1 + Math.sin(vx * 1.8 + i) * 0.08 + Math.cos(vy * 2.2 - i) * 0.06;
                rPos.setXYZ(k, vx * lump, vy * lump, vz * lump);
            }
            ribGeo.computeVertexNormals();
            const rib = new THREE.Mesh(ribGeo, wetFleshMat);
            rib.position.set(0, -0.1, -6.8 + i * 2.0);
            stageGroup.add(rib);
            fleshyRibs.push(rib);
        }

        // 環狀 U 型堆疊厚實肉塊與蠕動血管肉柱（刻意避開鏡頭後方走廊 z > 2.4，確保視野開闊零遮擋！）
        const fleshMounds = [];
        for (let i = 0; i < 18; i++) {
            // 僅配置於前壁與左右兩側（角度 -155° ~ +15° 跨過 -Z 前方）
            const ang = Math.PI * 0.08 + (i / 17) * Math.PI * 1.18; // sin>0 -> 映射到 -Z 前壁與左右壁
            const dist = 6.4 + (i % 3) * 0.85;
            const mx = Math.cos(ang) * dist;
            const mz = -Math.sin(ang) * dist + 1.2;
            if (mz > 2.2) continue;
            const mound = new THREE.Mesh(new THREE.SphereGeometry(1.35 + (i % 4) * 0.34, 16, 12), wetFleshMat);
            mound.scale.set(1.32, 0.75 + (i % 3) * 0.24, 1.12);
            mound.position.set(mx, 0.55 + (i % 3) * 0.92, mz);
            stageGroup.add(mound);
            fleshMounds.push({ mesh: mound, baseScaleY: mound.scale.y, phase: i * 0.7 });
        }

        // 前方強烈脈動的血管薄弱腹壁（玩家揮劍剖開的目標！）
        const weakWallMat = new THREE.MeshPhysicalMaterial({
            map: bellyTex.map,
            bumpMap: bellyTex.bumpMap,
            bumpScale: 0.55,
            color: 0xBE123C,
            emissive: new THREE.Color(0xFB7185),
            emissiveMap: bellyTex.emissiveMap,
            emissiveIntensity: 0.95,
            roughness: 0.16,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06
        });
        const weakWall = new THREE.Mesh(new THREE.SphereGeometry(2.55, 22, 18), weakWallMat);
        weakWall.scale.set(1.25, 0.95, 0.55);
        weakWall.position.set(0, 1.75, -6.35);
        stageGroup.add(weakWall);

        // 漂浮濕潤胃酸氣泡（強化水光潮濕氛圍）
        const acidBubbles = [];
        const bubbleMat = new THREE.MeshPhysicalMaterial({
            color: 0xFDA4AF,
            emissive: 0xF43F5E,
            emissiveIntensity: 0.35,
            roughness: 0.05,
            clearcoat: 1.0,
            transparent: true,
            opacity: 0.55
        });
        for (let b = 0; b < 14; b++) {
            const bub = new THREE.Mesh(new THREE.SphereGeometry(0.08 + (b % 3) * 0.06, 10, 8), bubbleMat);
            bub.position.set(((b * 37) % 10) - 5, 0.1 + (b % 5) * 0.4, ((b * 29) % 10) - 5);
            stageGroup.add(bub);
            acidBubbles.push({ mesh: bub, speed: 0.45 + (b % 4) * 0.18 });
        }

        // 多角度高光打燈：暖赤肉光＋濕潤頂光＋古劍青藍冷反射光（把水光濕潤感打出來！）
        const bellyLight = new THREE.PointLight(0xFF7A9A, 4.2, 22);
        bellyLight.position.set(0, 4.6, -1.2);
        const wetRimLight = new THREE.PointLight(0xFFE4E6, 2.8, 18);
        wetRimLight.position.set(-3.8, 3.2, 2.6);
        const swordGlowLight = new THREE.PointLight(0x38BDF8, 2.4, 10);
        swordGlowLight.position.set(2.1, 1.2, -1.8);
        stageGroup.add(bellyLight, wetRimLight, swordGlowLight);

        // 未被消化的古劍（發光可拾取）
        const swordPickupGrp = new THREE.Group();
        const bladeMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, 1.25, 0.035),
            new THREE.MeshStandardMaterial({ color: 0xE2E8F0, emissive: 0x38BDF8, emissiveIntensity: 0.45, metalness: 0.75, roughness: 0.2 })
        );
        bladeMesh.position.y = 0.65;
        const hiltMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.09), new THREE.MeshStandardMaterial({ color: 0xF59E0B, metalness: 0.6 }));
        hiltMesh.position.y = 0.14;
        const swordRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.72, 28),
            new THREE.MeshBasicMaterial({ color: 0x38BDF8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        swordRing.rotation.x = -Math.PI / 2;
        swordRing.position.y = 0.05;
        swordPickupGrp.add(bladeMesh, hiltMesh, swordRing);
        swordPickupGrp.position.set(2.1, 0, -1.8);
        stageGroup.add(swordPickupGrp);

        // 載入所選主角實機控制器模型（初始空手無劍！）
        const activeCharMeta = chosenCharId === 'traveler_male' ? maleMeta : femaleMeta;
        const starterWpMeta = CL.WEAPON_POOL[0];
        const bellyRig = await CL.createPlayerRig(engine, activeCharMeta, starterWpMeta);
        bellyRig.setWeaponVisible(false); // 撿到劍之前只會揮拳！
        bellyRig.playerGroup.position.set(0, 0, 2.6);
        bellyRig.playerGroup.rotation.y = Math.PI;
        stageGroup.add(bellyRig.playerGroup);

        flashEl.style.opacity = '0';

        // 實機互動狀態
        let hasSword = false;
        let bellyHp = 100;
        let swordHits = 0;
        let stumbleTimer = 0;
        let nextRollAt = performance.now() + 2600;
        let rollShake = 0;
        let attackAnimTimer = 0;
        let statusHint = tr('醒來發現自己身處巨龍腹中！請移動撿起前方發光的「未消化之劍」。', 'You awaken inside a giant dragon’s belly! Move to pick up the gleaming undigested sword.', '目を覚ますと巨龍の腹の中！前方の光る未消化の剣を拾ってください。');
        const joyInput = { x: 0, y: 0 };
        const keyMap = {};

        const renderBellyHud = () => {
            const masteryPct = Math.min(100, swordHits * 25);
            uiLayer.innerHTML = `
                <div class="flex items-start justify-between gap-2 pointer-events-auto">
                    <div class="px-3.5 py-2 rounded-2xl bg-slate-950/85 backdrop-blur-md border border-rose-400/40 text-white space-y-1 max-w-xs">
                        <div class="flex items-center justify-between gap-3 text-[11px] font-bold">
                            <span class="text-rose-300">${tr('巨龍腹壁耐久', 'Dragon Belly Wall', '巨龍の腹壁')}</span>
                            <span class="font-mono">${Math.max(0, Math.round(bellyHp))}%</span>
                        </div>
                        <div class="w-44 h-2 rounded-full bg-white/15 overflow-hidden">
                            <div class="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-200" style="width:${Math.max(0, bellyHp)}%"></div>
                        </div>
                        <div class="text-[10px] text-sky-300 font-semibold">${tr(`身體掌握度 ${masteryPct}% · 普攻：${hasSword ? '揮劍' : '揮拳（無武器）'}`, `Body Sync ${masteryPct}% · Attack: ${hasSword ? 'Sword' : 'Punch'}`, `身体同調 ${masteryPct}%・通常攻撃：${hasSword ? '剣斬り' : '素手'}`)}</div>
                    </div>
                    ${isReplay ? `<button type="button" id="lzhBellySkipBtn" class="px-3 py-1.5 rounded-full bg-white/14 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer">${tr('跳過教學', 'Skip', 'スキップ')}</button>` : ''}
                </div>

                <div class="pointer-events-none max-w-xl mx-auto px-4 py-2 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-white/14 text-center text-xs font-semibold text-white">
                    ${statusHint}
                </div>

                <div class="flex items-end justify-between pointer-events-auto pb-1">
                    <!-- 簡易實機虛擬方向盤 -->
                    <div id="lzhBellyJoyPad" class="relative w-28 h-28 rounded-full bg-white/10 border border-white/25 backdrop-blur-md touch-none flex items-center justify-center">
                        <div id="lzhBellyJoyKnob" class="w-11 h-11 rounded-full bg-white/75 shadow-lg pointer-events-none"></div>
                    </div>
                    <div class="flex items-center gap-2.5">
                        ${!hasSword ? `
                            <button type="button" id="lzhBellyPickupBtn" class="px-4 py-3 rounded-2xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-extrabold shadow-lg cursor-pointer">
                                ${tr('拾取古劍', 'Pick Up Sword', '剣を拾う')}
                            </button>
                        ` : ''}
                        <button type="button" id="lzhBellyAttackBtn" class="w-20 h-20 rounded-full ${hasSword ? 'bg-sky-500/85 border-sky-200' : 'bg-amber-500/80 border-amber-200'} border-2 text-white text-xs font-extrabold shadow-2xl active:scale-95 transition cursor-pointer flex flex-col items-center justify-center">
                            <span>${hasSword ? tr('揮劍', 'Slash', '斬る') : tr('揮拳', 'Punch', '殴る')}</span>
                        </button>
                    </div>
                </div>
            `;
        };
        renderBellyHud();

        await new Promise((resolve) => {
            let done = false;
            const finishBelly = () => {
                if (done) return;
                done = true;
                document.removeEventListener('keydown', onKeyDown, true);
                document.removeEventListener('keyup', onKeyUp, true);
                resolve();
            };

            const doPickup = () => {
                if (hasSword) return;
                hasSword = true;
                swordPickupGrp.visible = false;
                bellyRig.setWeaponVisible(true);
                bellyRig.spawnSkillBurst(0x38BDF8);
                statusHint = tr('已拾取未消化的劍！普攻已切換為「揮劍」——快朝前方紅色腹壁斬擊！', 'Picked up the undigested sword! Attack upgraded to Sword Slash — strike the pulsing wall ahead!', '未消化の剣を入手！通常攻撃が「剣斬り」へ変化——前方の赤い腹壁を斬れ！');
                renderBellyHud();
                bindBellyButtons();
            };

            const doAttack = () => {
                if (stumbleTimer > 0.15) {
                    statusHint = tr('巨龍正在劇烈翻滾，你失去平衡跌倒了！站穩後繼續揮劍！', 'The dragon rolls violently—you stumble and fall! Regain your footing!', '巨龍が暴れて転倒した！体勢を立て直して斬り続けろ！');
                    renderBellyHud();
                    bindBellyButtons();
                    return;
                }
                attackAnimTimer = 0.34;
                if (!hasSword) {
                    // 揮拳無力提示
                    bellyRig.spawnSlashArc(1, 0xF59E0B);
                    statusHint = tr('徒手揮拳幾乎沒有效果！請先拾取地上未被消化的劍！', 'Bare-handed punches barely scratch it! Pick up the undigested sword first!', '素手では歯が立たない！まず地面の剣を拾おう！');
                    renderBellyHud();
                    bindBellyButtons();
                    return;
                }
                swordHits += 1;
                bellyRig.spawnSlashArc(((swordHits - 1) % 3) + 1, 0x38BDF8);
                // 前兩刀砍不太動，第三刀起逐漸掌握這具身體，第五刀徹底剖開！
                if (swordHits === 1) {
                    bellyHp -= 8;
                    stumbleTimer = 0.65;
                    statusHint = tr('砍不太動……這具身體還沒完全適應，巨龍又晃動讓你差點跌倒！', 'Barely cut through... Your body feels stiff and unsteady as the dragon shakes!', 'うまく斬れない……身体がまだ馴染まず、揺れでよろめいた！');
                } else if (swordHits === 2) {
                    bellyHp -= 14;
                    stumbleTimer = 0.45;
                    statusHint = tr('再多揮幾次！肌肉與劍勢開始漸漸聽從你的意識了！', 'Keep slashing! The body is starting to respond to your will!', 'もう少しだ！この身体が徐々に意識へ応じ始めた！');
                } else if (swordHits === 3) {
                    bellyHp -= 26;
                    statusHint = tr('感覺到了——身體同步率大幅提升！劍鋒正切開巨龍內壁！', 'Body sync surging! Your blade is slicing deep into the dragon!', '掴んだ——身体同調が急上昇！刃が龍の腹壁を切り裂く！');
                } else if (swordHits === 4) {
                    bellyHp -= 32;
                    bellyRig.spawnSkillBurst(0x38BDF8);
                    statusHint = tr('完全掌握這具身體了！再來最後一擊剖開這隻巨龍！', 'Full mastery achieved! One final slash to cleave the dragon open!', '完全に身体を掌握した！最後の一撃で巨龍を切り裂け！');
                } else {
                    bellyHp = 0;
                    bellyRig.spawnSkillBurst(0xFFFFFF);
                    flashEl.style.background = '#FFFFFF';
                    flashEl.style.opacity = '1';
                    setTimeout(finishBelly, 420);
                    return;
                }
                renderBellyHud();
                bindBellyButtons();
            };

            const bindBellyButtons = () => {
                const skipB = uiLayer.querySelector('#lzhBellySkipBtn');
                if (skipB) skipB.onclick = finishBelly;
                const pickB = uiLayer.querySelector('#lzhBellyPickupBtn');
                if (pickB) pickB.onclick = doPickup;
                const atkB = uiLayer.querySelector('#lzhBellyAttackBtn');
                if (atkB) atkB.onclick = doAttack;

                const pad = uiLayer.querySelector('#lzhBellyJoyPad');
                const knob = uiLayer.querySelector('#lzhBellyJoyKnob');
                if (pad && knob) {
                    let dragging = false;
                    const updateJoy = (cx, cy) => {
                        const r = pad.getBoundingClientRect();
                        const dx = cx - (r.left + r.width / 2);
                        const dy = cy - (r.top + r.height / 2);
                        const dist = Math.hypot(dx, dy);
                        const maxR = 36;
                        const clamped = Math.min(dist, maxR);
                        const ang = Math.atan2(dy, dx);
                        joyInput.x = dist > 4 ? (Math.cos(ang) * clamped) / maxR : 0;
                        joyInput.y = dist > 4 ? (Math.sin(ang) * clamped) / maxR : 0;
                        knob.style.transform = `translate(${joyInput.x * 28}px, ${joyInput.y * 28}px)`;
                    };
                    pad.onpointerdown = (e) => { dragging = true; pad.setPointerCapture(e.pointerId); updateJoy(e.clientX, e.clientY); };
                    pad.onpointermove = (e) => { if (dragging) updateJoy(e.clientX, e.clientY); };
                    const endJoy = () => { dragging = false; joyInput.x = 0; joyInput.y = 0; knob.style.transform = ''; };
                    pad.onpointerup = endJoy;
                    pad.onpointercancel = endJoy;
                }
            };
            bindBellyButtons();

            const normBellyKey = (e) => {
                if (e.code) return e.code;
                const k = String(e.key || '').toLowerCase();
                if (k === 'w') return 'KeyW'; if (k === 'a') return 'KeyA';
                if (k === 's') return 'KeyS'; if (k === 'd') return 'KeyD';
                if (k === 'f') return 'KeyF'; if (k === 'e') return 'KeyE';
                if (k === 'j') return 'KeyJ'; if (k === ' ') return 'Space';
                return '';
            };
            const onKeyDown = (e) => {
                const c = normBellyKey(e);
                if (!c) return;
                if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF', 'KeyE', 'KeyJ'].includes(c)) {
                    e.preventDefault();
                }
                keyMap[c] = true;
                if (c === 'KeyF' || c === 'KeyE') doPickup();
                if (c === 'Space' || c === 'KeyJ') doAttack();
            };
            const onKeyUp = (e) => {
                const c = normBellyKey(e);
                if (c) keyMap[c] = false;
            };
            document.addEventListener('keydown', onKeyDown, true);
            document.addEventListener('keyup', onKeyUp, true);

            let prev = performance.now();
            const bellyTick = (now) => {
                if (done || disposed) return;
                const dt = Math.min(0.05, (now - prev) / 1000);
                prev = now;
                const sec = now / 1000;

                // 巨龍不時劇烈翻滾，讓玩家滑倒站不穩
                if (now > nextRollAt && swordHits < 4) {
                    nextRollAt = now + 3800 + Math.random() * 1800;
                    rollShake = 1.0;
                    stumbleTimer = Math.max(stumbleTimer, 0.72);
                }
                rollShake = Math.max(0, rollShake - dt * 1.15);
                stumbleTimer = Math.max(0, stumbleTimer - dt);
                attackAnimTimer = Math.max(0, attackAnimTimer - dt);

                let mx = joyInput.x + (keyMap.KeyD || keyMap.ArrowRight ? 1 : 0) - (keyMap.KeyA || keyMap.ArrowLeft ? 1 : 0);
                let mz = joyInput.y + (keyMap.KeyS || keyMap.ArrowDown ? 1 : 0) - (keyMap.KeyW || keyMap.ArrowUp ? 1 : 0);
                const mag = Math.hypot(mx, mz);
                const spd = stumbleTimer > 0 ? 1.4 : 4.6;
                if (mag > 0.08) {
                    mx /= Math.max(1, mag);
                    mz /= Math.max(1, mag);
                    bellyRig.playerGroup.position.x = Math.max(-5.2, Math.min(5.2, bellyRig.playerGroup.position.x + mx * spd * dt));
                    bellyRig.playerGroup.position.z = Math.max(-4.8, Math.min(5.2, bellyRig.playerGroup.position.z + mz * spd * dt));
                    bellyRig.playerGroup.rotation.y = Math.atan2(mx, mz);
                }

                // 靠近古劍自動觸發拾取
                if (!hasSword && bellyRig.playerGroup.position.distanceTo(swordPickupGrp.position) < 1.55) {
                    doPickup();
                }

                // 翻滾跌倒視覺傾斜（平滑緩動，避免鏡頭劇烈跳動）
                const tilt = Math.sin(sec * 6.2) * rollShake * 0.22;
                bellyRig.visualPivot.rotation.z += ((stumbleTimer > 0 ? (0.36 * Math.sin(sec * 9)) : 0) - bellyRig.visualPivot.rotation.z) * Math.min(1, dt * 10);
                bellyRig.updateAnimation(dt, now, {
                    horizSpeed: mag > 0.08 ? spd : 0,
                    speed: mag > 0.08 ? spd : 0,
                    isSprinting: false,
                    isGrounded: true,
                    isClimbing: false,
                    isInvuln: false,
                    attackTimer: attackAnimTimer,
                    attackDuration: 0.34,
                    comboStep: ((swordHits % 3) + 1),
                    skillTimer: 0,
                    turnDelta: 0
                });

                swordPickupGrp.rotation.y = sec * 2.2;
                const pulseBeat = 0.5 + 0.5 * Math.sin(sec * 3.8);
                weakWallMat.emissiveIntensity = 0.55 + pulseBeat * 0.65;
                wetFleshMat.emissiveIntensity = 0.35 + pulseBeat * 0.32;
                weakWall.scale.set(1.25 + pulseBeat * 0.06, 0.95 - pulseBeat * 0.04, 0.55 + pulseBeat * 0.05);
                for (const m of fleshMounds) {
                    m.mesh.scale.y = m.baseScaleY + Math.sin(sec * 2.4 + m.phase) * 0.06;
                }
                for (const b of acidBubbles) {
                    b.mesh.position.y += b.speed * dt;
                    if (b.mesh.position.y > 2.8) b.mesh.position.y = 0.08;
                }
                bellyLight.intensity = 3.8 + Math.sin(sec * 3.8) * 0.75;

                const px = bellyRig.playerGroup.position.x;
                const pz = bellyRig.playerGroup.position.z;
                camera.position.set(px * 0.65, 2.75 + Math.sin(sec * 3) * 0.08, pz + 4.8);
                camera.lookAt(px * 0.3, 1.35, -3.5);
                camera.rotation.z += tilt;

                try { engine.renderFrame(); } catch (_) {}
                requestAnimationFrame(bellyTick);
            };
            requestAnimationFrame(bellyTick);
        });

        // ====================================================================
        // 第七幕：破腹逃出！外頭受傷的弱小冒險者小隊獲救，護送你回新手村
        // ====================================================================
        clearStage();
        scene.children.forEach((c) => {
            if (c.isMesh && c.geometry && c.geometry.type === 'SphereGeometry') c.visible = true;
        });
        scene.background = new THREE.Color(0x9FD8FF);
        scene.fog = new THREE.FogExp2(0xCCE8FA, 0.012);

        const meadow = new THREE.Mesh(
            new THREE.PlaneGeometry(120, 120),
            new THREE.MeshStandardMaterial({ color: 0x6AA84F, roughness: 0.92 })
        );
        meadow.rotation.x = -Math.PI / 2;
        stageGroup.add(meadow);

        // 倒下的多部件關節 3D 巨龍（含頭顱、雙角、巨翼、背棘、長尾與剖開的腹部青光裂痕）
        const dragonRig = typeof CL.buildFallenDragonRig === 'function'
            ? CL.buildFallenDragonRig(THREE)
            : new THREE.Mesh(
                new THREE.CapsuleGeometry(1.7, 5.2, 8, 14),
                new THREE.MeshStandardMaterial({ color: 0x3B1D36, roughness: 0.85 })
            );
        dragonRig.position.set(-1.35, 0, -6.8);
        dragonRig.rotation.y = -0.18;
        stageGroup.add(dragonRig);

        const party = CL.buildAdventurerPartyRig(THREE);
        party.position.set(0, 0, -1.6);
        stageGroup.add(party);

        pickedActor.group.position.set(0, 0, -3.4);
        pickedActor.group.rotation.set(0, 0, 0);
        stageGroup.add(pickedActor.group);

        flashEl.style.opacity = '0';

        await new Promise((resolve) => {
            let waiting = true;
            const spinEnd = (now) => {
                if (!waiting || disposed) return;
                const sec = now / 1000;
                if (typeof pickedActor.updateIdle === 'function') pickedActor.updateIdle(sec, 0.016);
                if (party.userData && Array.isArray(party.userData.members)) {
                    party.userData.members.forEach((m, idx) => {
                        if (m.userData?.armR) m.userData.armR.rotation.z = -0.55 + Math.sin(sec * 4.5 + idx) * 0.28;
                    });
                }
                camera.position.set(Math.sin(sec * 0.26) * 1.4, 2.05, 4.1);
                camera.lookAt(0, 1.22, -2.8);
                try { engine.renderFrame(); } catch (_) {}
                requestAnimationFrame(spinEnd);
            };
            requestAnimationFrame(spinEnd);

            uiLayer.innerHTML = `
                <div class="flex items-center justify-between pointer-events-auto">
                    <div class="px-3.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md border border-white/18 text-[11px] font-bold text-white">
                        ${tr('序章尾聲 · 巨龍之外', 'Prologue Finale · Saved Adventurers', 'プロローグ終盤・冒険者との出会い')}
                    </div>
                </div>
                <div class="pointer-events-auto max-w-2xl w-full mx-auto p-4 rounded-2xl bg-slate-950/90 backdrop-blur-xl border border-white/20 space-y-3 shadow-2xl">
                    <div class="text-[11px] font-bold text-amber-300">${tr('受傷的新手冒險者小隊', 'Injured Beginner Adventurers', '負傷した新米冒険者たち')}</div>
                    <div class="text-xs sm:text-sm text-white leading-relaxed">
                        ${tr(
                            '「太不可思議了……我們剛剛與這頭巨龍苦戰差點全滅，你居然直接從牠肚子裡剖開逃出來救了我們！你身上也帶著傷吧？快跟我們一起回前方的【異界新手村】休養！」',
                            '"Unbelievable... We were barely surviving against that dragon, and you sliced your way right out of its belly and saved us! Come with us back to the Starter Village to recover!"',
                            '「信じられない……俺たちが全滅しかけていた魔龍を、腹の中から切り裂いて助けてくれるなんて！さあ、すぐ先の【始まりの村】へ一緒に戻ろう！」'
                        )}
                    </div>
                    <div class="flex justify-end">
                        <button type="button" id="lzhPrologueEnterVillageBtn" class="px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-extrabold cursor-pointer shadow-lg">
                            ${tr('跟隨冒險者前往新手村', 'Follow to Starter Village', '始まりの村へ向かう')}
                        </button>
                    </div>
                </div>
            `;
            const goBtn = uiLayer.querySelector('#lzhPrologueEnterVillageBtn');
            if (goBtn) goBtn.onclick = () => { waiting = false; resolve(); };
        });

        // 清理序章獨立 3D 引擎並銜接進入新手村
        disposed = true;
        clearStage();
        try { engine.dispose(); } catch (_) {}
        if (typeof opts.onComplete === 'function') opts.onComplete(chosenCharId || 'traveler_male');
    }

    MODS.Cutscenes = {
        showElementalLoader,
        hideElementalLoader,
        playFirstTimePrologue,
        playReEntrySoulDescent
    };
})(typeof window !== 'undefined' ? window : globalThis);

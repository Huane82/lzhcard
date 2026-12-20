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
            @keyframes lzhTeleportWarpIn {
                0% { opacity: 0; transform: scale(1.22); }
                100% { opacity: 1; transform: scale(1); }
            }
            @keyframes lzhTeleportRingPulse {
                0% { transform: scale(0.75); opacity: 0.9; }
                100% { transform: scale(2.15); opacity: 0; }
            }
            @keyframes lzhWishCardPop {
                0% { opacity: 0; transform: translateY(22px) scale(0.86); }
                100% { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes lzhWishFlashFade {
                0% { opacity: 0.96; }
                100% { opacity: 0; }
            }
            .lzh-teleport-overlay-enter {
                animation: lzhTeleportWarpIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            .lzh-teleport-pulse {
                animation: lzhTeleportRingPulse 1.15s cubic-bezier(0.16, 1, 0.3, 1) infinite;
            }
            .lzh-wish-card-pop {
                animation: lzhWishCardPop 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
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
            <div id="lzhPrologueRoot" class="absolute inset-0 w-full h-full bg-black overflow-hidden select-none">
                <div id="lzhPrologueCanvasMount" class="absolute inset-0 w-full h-full overflow-hidden"></div>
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

        showElementalLoader(rootEl, tr('正在載入 4K 轉生序章與高精動漫模型', 'Loading 4K Prologue & Anime Avatars', '4Kプロローグと高精細モデルを読み込み中'));

        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

        let engine = null;
        try {
            engine = await MODS.Engine.createEngine(mountEl, opts.quality || undefined);
        } catch (err) {
            hideElementalLoader(rootEl);
            if (typeof opts.onComplete === 'function') opts.onComplete(chosenCharId || 'traveler_male');
            return;
        }

        if (typeof opts.onEngineReady === 'function') {
            try { opts.onEngineReady(engine); } catch (_) {}
        }

        const syncPrologueViewport = () => {
            if (!disposed && engine && typeof engine.handleResize === 'function') {
                engine.handleResize();
            }
        };
        let prologueResizeObs = null;
        if (typeof ResizeObserver !== 'undefined') {
            try {
                prologueResizeObs = new ResizeObserver(syncPrologueViewport);
                prologueResizeObs.observe(mountEl);
            } catch (_) {}
        }
        global.addEventListener('resize', syncPrologueViewport);
        global.addEventListener('orientationchange', syncPrologueViewport);
        if (global.visualViewport) global.visualViewport.addEventListener('resize', syncPrologueViewport);
        const settleIds = [50, 180, 420, 800].map((ms) => setTimeout(syncPrologueViewport, ms));

        const cleanupPrologueListeners = () => {
            settleIds.forEach((id) => clearTimeout(id));
            if (prologueResizeObs) {
                try { prologueResizeObs.disconnect(); } catch (_) {}
                prologueResizeObs = null;
            }
            global.removeEventListener('resize', syncPrologueViewport);
            global.removeEventListener('orientationchange', syncPrologueViewport);
            if (global.visualViewport) global.visualViewport.removeEventListener('resize', syncPrologueViewport);
            if (typeof opts.onEngineReady === 'function') {
                try { opts.onEngineReady(null); } catch (_) {}
            }
        };

        const { THREE, scene, camera } = engine;
        const CL = MODS.CharacterLoader;
        const maleMeta = CL.CHAR_POOL.find((c) => c.id === 'traveler_male');
        const femaleMeta = CL.CHAR_POOL.find((c) => c.id === 'traveler_female');

        // 預載標準 101-125 骨動漫 VRM 藍硯與白影（支援 SpringBone 與真實動畫狀態機！）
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

        const skipBtnHtml = isReplay
            ? `<button type="button" id="lzhPrologueSkipActBtn" class="px-3.5 py-1 rounded-full text-white text-[11px] font-bold cursor-pointer backdrop-blur-md shadow-lg" style="background:rgba(15,23,42,0.78);border:1px solid rgba(255,255,255,0.26);">${tr('快轉下幕', 'Next', '次へ')}</button>`
            : '';

        // 嚴格逐句點擊推進對話引擎（每跳一句話與每個動作細分節點都等待玩家點擊！）
        const dlg = MODS.DialogueRunner.createDialogueRunner({
            rootEl,
            uiLayer,
            engine,
            skipBtnHtml,
            isDisposed: () => disposed
        });

        const playPrologueSfx = (kind) => {
            try {
                const Ctx = global.AudioContext || global.webkitAudioContext;
                if (!Ctx) return;
                const ctx = new Ctx();
                const now = ctx.currentTime;
                if (kind === 'truck_horn') {
                    [185, 233].forEach((freq) => {
                        const osc = ctx.createOscillator();
                        const filt = ctx.createBiquadFilter();
                        const gain = ctx.createGain();
                        osc.type = 'sawtooth';
                        osc.frequency.setValueAtTime(freq, now);
                        osc.frequency.linearRampToValueAtTime(freq * 1.08, now + 1.9);
                        filt.type = 'lowpass';
                        filt.frequency.setValueAtTime(680, now);
                        gain.gain.setValueAtTime(0.001, now);
                        gain.gain.linearRampToValueAtTime(0.065, now + 0.25);
                        gain.gain.linearRampToValueAtTime(0.095, now + 2.05);
                        gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.38);
                        osc.connect(filt); filt.connect(gain); gain.connect(ctx.destination);
                        osc.start(now); osc.stop(now + 2.42);
                    });
                    const impact = ctx.createOscillator();
                    const impGain = ctx.createGain();
                    impact.type = 'triangle';
                    impact.frequency.setValueAtTime(112, now + 2.15);
                    impact.frequency.exponentialRampToValueAtTime(26, now + 2.55);
                    impGain.gain.setValueAtTime(0.0001, now + 2.14);
                    impGain.gain.linearRampToValueAtTime(0.18, now + 2.17);
                    impGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.58);
                    impact.connect(impGain); impGain.connect(ctx.destination);
                    impact.start(now + 2.14); impact.stop(now + 2.6);
                } else if (kind === 'rift_tear') {
                    const slash = ctx.createOscillator();
                    const sg = ctx.createGain();
                    slash.type = 'sawtooth';
                    slash.frequency.setValueAtTime(1950, now);
                    slash.frequency.exponentialRampToValueAtTime(175, now + 0.48);
                    sg.gain.setValueAtTime(0.001, now);
                    sg.gain.linearRampToValueAtTime(0.09, now + 0.04);
                    sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.52);
                    slash.connect(sg); sg.connect(ctx.destination);
                    slash.start(now); slash.stop(now + 0.55);
                    const boom = ctx.createOscillator();
                    const bg = ctx.createGain();
                    boom.type = 'sine';
                    boom.frequency.setValueAtTime(88, now + 0.06);
                    boom.frequency.exponentialRampToValueAtTime(34, now + 0.85);
                    bg.gain.setValueAtTime(0.13, now + 0.06);
                    bg.gain.exponentialRampToValueAtTime(0.0008, now + 0.9);
                    boom.connect(bg); bg.connect(ctx.destination);
                    boom.start(now + 0.06); boom.stop(now + 0.92);
                } else if (kind === 'portal_whoosh') {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(320, now);
                    osc.frequency.exponentialRampToValueAtTime(980, now + 0.35);
                    osc.frequency.exponentialRampToValueAtTime(140, now + 0.72);
                    g.gain.setValueAtTime(0.08, now);
                    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.76);
                    osc.connect(g); g.connect(ctx.destination);
                    osc.start(now); osc.stop(now + 0.78);
                } else if (kind === 'deity_snap') {
                    const snap = ctx.createOscillator();
                    const snG = ctx.createGain();
                    snap.type = 'triangle';
                    snap.frequency.setValueAtTime(2400, now);
                    snap.frequency.exponentialRampToValueAtTime(420, now + 0.07);
                    snG.gain.setValueAtTime(0.14, now);
                    snG.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
                    snap.connect(snG); snG.connect(ctx.destination);
                    snap.start(now); snap.stop(now + 0.1);
                } else if (kind === 'sword_hit') {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(520, now);
                    osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
                    g.gain.setValueAtTime(0.085, now);
                    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
                    osc.connect(g); g.connect(ctx.destination);
                    osc.start(now); osc.stop(now + 0.18);
                } else if (kind === 'sword_miss') {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(360, now);
                    osc.frequency.exponentialRampToValueAtTime(210, now + 0.09);
                    g.gain.setValueAtTime(0.03, now);
                    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
                    osc.connect(g); g.connect(ctx.destination);
                    osc.start(now); osc.stop(now + 0.11);
                }
                setTimeout(() => { try { ctx.close(); } catch (_) {} }, 3100);
            } catch (_) {}
        };

        /**
         * 立體鋸齒空間裂縫建構器（深黑星海旋渦、紫青割裂邊緣、8 道 3D 立體閃電、16 片空間碎鏡結晶）
         */
        const buildDimensionalRiftRig = () => {
            const g = new THREE.Group();
            const makeJaggedShape = (scaleX, scaleY) => {
                const pts = [
                    [0.0, 2.08], [0.24, 1.54], [0.60, 1.20], [0.46, 0.72],
                    [0.94, 0.25], [0.76, -0.28], [0.90, -0.80], [0.45, -1.24],
                    [0.24, -1.70], [0.0, -2.10], [-0.26, -1.62], [-0.54, -1.16],
                    [-0.88, -0.68], [-0.66, -0.18], [-0.96, 0.34], [-0.48, 0.82],
                    [-0.60, 1.32], [-0.20, 1.68]
                ];
                const shape = new THREE.Shape();
                pts.forEach(([x, y], i) => {
                    if (i === 0) shape.moveTo(x * scaleX, y * scaleY);
                    else shape.lineTo(x * scaleX, y * scaleY);
                });
                shape.closePath();
                return shape;
            };
            const makeNormalizedShapeGeo = (scaleX, scaleY) => {
                const geo = new THREE.ShapeGeometry(makeJaggedShape(scaleX, scaleY));
                geo.computeBoundingBox();
                const bb = geo.boundingBox;
                const dx = Math.max(0.001, bb.max.x - bb.min.x);
                const dy = Math.max(0.001, bb.max.y - bb.min.y);
                const pos = geo.attributes.position;
                const uv = geo.attributes.uv;
                for (let i = 0; i < pos.count; i++) {
                    uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
                }
                uv.needsUpdate = true;
                return geo;
            };

            const outerAura = new THREE.Mesh(
                makeNormalizedShapeGeo(1.32, 1.14),
                new THREE.MeshBasicMaterial({ color: 0x3B0764, transparent: true, opacity: 0.74, side: THREE.DoubleSide, depthWrite: false })
            );
            outerAura.position.z = -0.06;

            const midRim = new THREE.Mesh(
                makeNormalizedShapeGeo(1.12, 1.05),
                new THREE.MeshBasicMaterial({ color: 0x9333EA, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false })
            );
            midRim.position.z = -0.025;

            const razorRim = new THREE.Mesh(
                makeNormalizedShapeGeo(0.98, 1.00),
                new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false })
            );

            const voidCoreCanvas = document.createElement('canvas');
            voidCoreCanvas.width = 512; voidCoreCanvas.height = 512;
            const vc = voidCoreCanvas.getContext('2d');
            const vg = vc.createRadialGradient(256, 256, 12, 256, 256, 250);
            vg.addColorStop(0, '#010208');
            vg.addColorStop(0.46, '#09041C');
            vg.addColorStop(0.76, '#2E1065');
            vg.addColorStop(0.93, '#7C3AED');
            vg.addColorStop(1, '#38BDF8');
            vc.fillStyle = vg;
            vc.fillRect(0, 0, 512, 512);
            vc.strokeStyle = 'rgba(168, 85, 247, 0.36)';
            vc.lineWidth = 4;
            for (let a = 0; a < 5; a++) {
                vc.beginPath();
                for (let r = 12; r < 235; r += 6) {
                    const th = a * (Math.PI * 2 / 5) + r * 0.026;
                    const px = 256 + Math.cos(th) * r * 0.72;
                    const py = 256 + Math.sin(th) * r;
                    if (r === 12) vc.moveTo(px, py); else vc.lineTo(px, py);
                }
                vc.stroke();
            }
            for (let i = 0; i < 140; i++) {
                vc.fillStyle = i % 3 === 0 ? '#38BDF8' : (i % 3 === 1 ? '#F0ABFC' : '#FFFFFF');
                vc.globalAlpha = 0.55 + (i % 5) * 0.09;
                vc.beginPath();
                vc.arc(((i * 97) % 480) + 16, ((i * 173) % 480) + 16, 1.2 + (i % 3) * 1.1, 0, Math.PI * 2);
                vc.fill();
            }
            vc.globalAlpha = 1;
            const voidTex = new THREE.CanvasTexture(voidCoreCanvas);
            voidTex.colorSpace = THREE.SRGBColorSpace;
            const voidCore = new THREE.Mesh(
                makeNormalizedShapeGeo(0.86, 0.93),
                new THREE.MeshBasicMaterial({ map: voidTex, side: THREE.DoubleSide })
            );
            voidCore.position.z = 0.035;

            const bolts = [];
            const boltMatCyan = new THREE.MeshBasicMaterial({ color: 0xE0F2FE, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
            const boltMatViolet = new THREE.MeshBasicMaterial({ color: 0xC084FC, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
            const segGeo = new THREE.PlaneGeometry(0.055, 0.62);
            for (let b = 0; b < 8; b++) {
                const segs = [];
                for (let s = 0; s < 5; s++) {
                    const seg = new THREE.Mesh(segGeo, b % 2 === 0 ? boltMatCyan : boltMatViolet);
                    g.add(seg);
                    segs.push(seg);
                }
                bolts.push({ segs, seed: b * 2.13, side: b % 2 === 0 ? 1 : -1 });
            }

            const shards = [];
            const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
            const shardMat = new THREE.MeshPhysicalMaterial({
                color: 0xDDD6FE, emissive: 0x7C3AED, emissiveIntensity: 0.95,
                roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.9
            });
            for (let s = 0; s < 16; s++) {
                const m = new THREE.Mesh(shardGeo, shardMat);
                const sc = 0.55 + (s % 4) * 0.35;
                m.scale.set(sc * 0.65, sc * 1.55, sc * 0.25);
                const ang = (s / 16) * Math.PI * 2;
                g.add(m);
                shards.push({ mesh: m, ang, radX: 0.95 + (s % 3) * 0.36, radY: 1.65 + (s % 4) * 0.28, zOff: ((s % 5) - 2) * 0.16, spd: 0.55 + (s % 3) * 0.32 });
            }

            const slashBladeMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
            const slashBlade = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 6.0), slashBladeMat);
            slashBlade.position.z = 0.14;

            // 角色投入傳送門時的空間漣漪衝擊波
            const entryRippleMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
            const entryRipple = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.75, 36), entryRippleMat);
            entryRipple.position.z = 0.16;

            const riftLight = new THREE.PointLight(0xA855F7, 5.0, 18);
            riftLight.position.set(0, 0, 1.4);

            g.add(outerAura, midRim, razorRim, voidCore, slashBlade, entryRipple, riftLight);
            g.userData.entryRipple = entryRipple;
            g.userData.entryRippleMat = entryRippleMat;
            g.userData.updateRift = (sec, slashFlashAlpha = 0) => {
                const pulse = 1 + Math.sin(sec * 7.5) * 0.045;
                outerAura.scale.set(pulse * 1.04, pulse, 1);
                midRim.scale.set(1 + Math.cos(sec * 9) * 0.03, 1, 1);
                riftLight.intensity = 4.4 + Math.sin(sec * 11) * 1.4;
                slashBladeMat.opacity = Math.max(0, Math.min(1, slashFlashAlpha));
                slashBlade.scale.set(1 + slashFlashAlpha * 2.4, 1, 1);
                for (let i = 0; i < bolts.length; i++) {
                    const b = bolts[i];
                    const flicker = Math.floor(sec * 14 + b.seed);
                    for (let p = 0; p < b.segs.length; p++) {
                        const seg = b.segs[p];
                        const frac = (p + 0.5) / b.segs.length;
                        const y = (frac - 0.5) * 3.5;
                        const jitter = Math.sin(flicker * 13.7 + p * 7.1 + i * 3.3) * 0.28;
                        const x = b.side * (0.58 + Math.sin(frac * Math.PI) * 0.45) + jitter;
                        const z = 0.10 + Math.cos(flicker * 9.1 + p * 4.3) * 0.14;
                        seg.position.set(x, y, z);
                        seg.rotation.z = Math.sin(flicker * 5.3 + p * 4.1) * 0.65;
                        seg.visible = ((flicker + p + i) % 3) !== 0;
                    }
                }
                for (const sh of shards) {
                    const a = sh.ang + sec * sh.spd;
                    sh.mesh.position.set(Math.cos(a) * sh.radX, Math.sin(a) * sh.radY, sh.zOff + Math.sin(sec * 2.5 + sh.ang) * 0.14);
                    sh.mesh.rotation.x = sec * 1.8 + sh.ang;
                    sh.mesh.rotation.y = sec * 2.4 - sh.ang;
                }
            };
            return g;
        };

        const runTimeline = (durationMs, onTick, allowSkip = false) => new Promise((resolve) => {
            let skipped = false;
            let raf = 0;
            const t0 = performance.now();
            let prev = t0;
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
                const elapsedMs = Math.max(0, now - t0);
                const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
                prev = now;
                const t = Math.max(0, Math.min(1, elapsedMs / durationMs));
                onTick(t, elapsedMs / 1000, dt);
                try { engine.renderFrame(); } catch (_) {}
                if (allowSkip) bindSkip();
                if (t < 1) raf = requestAnimationFrame(step);
                else finish();
            };
            raf = requestAnimationFrame(step);
        });

        scene.children.forEach((c) => {
            if (c.isMesh && c.geometry && c.geometry.type === 'SphereGeometry') c.visible = false;
        });

        // ====================================================================
        // 第一幕（4K 電影級重製）：深夜雨落十字路口（真實 3D 紅綠燈與路燈、濕潤反光柏油＋水窪漣漪、高精卡車）
        // ====================================================================
        scene.background = new THREE.Color(0x030612);
        scene.fog = new THREE.FogExp2(0x050A18, 0.022);

        const roadCanvas = document.createElement('canvas');
        roadCanvas.width = 1024; roadCanvas.height = 2048;
        const rCtx = roadCanvas.getContext('2d');
        rCtx.scale(2, 2);
        rCtx.fillStyle = '#0F172A';
        rCtx.fillRect(0, 0, 512, 1024);
        for (let i = 0; i < 950; i++) {
            rCtx.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.07)' : 'rgba(15,23,42,0.28)';
            rCtx.fillRect(((i * 97) % 500), ((i * 173) % 1010), 10 + (i % 26), 4 + (i % 16));
        }
        rCtx.fillStyle = '#EAB308';
        rCtx.fillRect(246, 0, 6, 820);
        rCtx.fillRect(260, 0, 6, 820);
        rCtx.fillStyle = 'rgba(248,250,252,0.88)';
        rCtx.fillRect(34, 0, 8, 1024);
        rCtx.fillRect(470, 0, 8, 1024);
        rCtx.fillStyle = '#F8FAFC';
        rCtx.fillRect(46, 828, 420, 12);
        for (let sx = 66; sx <= 430; sx += 56) {
            rCtx.fillRect(sx, 862, 34, 134);
        }
        const roadTex = new THREE.CanvasTexture(roadCanvas);
        roadTex.colorSpace = THREE.SRGBColorSpace;
        roadTex.anisotropy = 8;
        const road = new THREE.Mesh(
            new THREE.PlaneGeometry(16, 110),
            new THREE.MeshPhysicalMaterial({ map: roadTex, roughness: 0.18, metalness: 0.16, clearcoat: 0.92, clearcoatRoughness: 0.12 })
        );
        road.rotation.x = -Math.PI / 2;
        road.position.set(0, 0, -40);
        stageGroup.add(road);

        // 路面雨水漣漪光環
        const puddleRipples = [];
        const rippleGeo = new THREE.RingGeometry(0.10, 0.15, 20);
        const rippleMat = new THREE.MeshBasicMaterial({ color: 0xBAE6FD, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
        for (let ri = 0; ri < 14; ri++) {
            const rp = new THREE.Mesh(rippleGeo, rippleMat.clone());
            rp.rotation.x = -Math.PI / 2;
            rp.position.set(((ri * 37) % 10) - 5, 0.025, 2.5 - (ri * 1.9));
            stageGroup.add(rp);
            puddleRipples.push({ mesh: rp, phase: ri * 0.45 });
        }

        const curbMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68 });
        const buildCanvas = document.createElement('canvas');
        buildCanvas.width = 256; buildCanvas.height = 512;
        const bCtx = buildCanvas.getContext('2d');
        bCtx.scale(2, 2);
        bCtx.fillStyle = '#070C19';
        bCtx.fillRect(0, 0, 128, 256);
        for (let wy = 16; wy < 236; wy += 24) {
            for (let wx = 14; wx < 114; wx += 22) {
                if ((wx * 7 + wy * 13) % 5 !== 0) {
                    bCtx.fillStyle = (wx + wy) % 3 === 0 ? 'rgba(254,243,199,0.78)' : 'rgba(186,230,253,0.46)';
                    bCtx.fillRect(wx, wy, 13, 15);
                }
            }
        }
        const buildTex = new THREE.CanvasTexture(buildCanvas);
        buildTex.colorSpace = THREE.SRGBColorSpace;
        const buildMat = new THREE.MeshStandardMaterial({ map: buildTex, emissiveMap: buildTex, emissive: new THREE.Color(0x94A3B8), emissiveIntensity: 0.52, roughness: 0.78 });
        for (const side of [-1, 1]) {
            const curb = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 110), curbMat);
            curb.position.set(side * 9.4, 0.12, -40);
            stageGroup.add(curb);
            for (let bz = -6; bz >= -78; bz -= 12) {
                const bh = 16 + ((Math.abs(bz) * 7 + (side > 0 ? 5 : 2)) % 18);
                const bldg = new THREE.Mesh(new THREE.BoxGeometry(8.5, bh, 9.6), buildMat);
                bldg.position.set(side * 14.5, bh / 2, bz);
                stageGroup.add(bldg);
            }
            // 商店霓虹冷藍／琥珀招牌點綴雨夜街道立體層次
            const neon = new THREE.Mesh(
                new THREE.BoxGeometry(0.18, 2.2, 1.1),
                new THREE.MeshBasicMaterial({ color: side < 0 ? 0x38BDF8 : 0xFB7185 })
            );
            neon.position.set(side * 9.8, 4.2, -14);
            stageGroup.add(neon);
        }

        // 載入真實 3D 紅綠燈與雙臂街燈模型（正規化為真實街道比例：紅綠燈 5.2m、雙臂路燈 6.4m，光暈精準對位燈頭！）
        const redGlow = new THREE.PointLight(0xEF4444, 2.6, 16);
        redGlow.position.set(7.35, 4.55, -7.85);
        stageGroup.add(redGlow);
        const redBulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshBasicMaterial({ color: 0xEF4444 }));
        redBulb.position.set(7.35, 4.55, -7.85);
        stageGroup.add(redBulb);

        const [tlRes, slRes] = await Promise.all([
            engine.loadGlbCached('assets-3d/props/traffic_light.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/props/streetlight_double.glb').catch(() => null)
        ]);
        if (tlRes && tlRes.scene) {
            const tl = tlRes.scene;
            tl.updateMatrixWorld(true);
            const tb0 = new THREE.Box3().setFromObject(tl);
            const tsz = new THREE.Vector3(); tb0.getSize(tsz);
            tl.scale.multiplyScalar(5.2 / Math.max(0.01, tsz.y));
            tl.updateMatrixWorld(true);
            const tb1 = new THREE.Box3().setFromObject(tl);
            tl.position.set(7.8, -tb1.min.y, -8.2);
            tl.rotation.y = -Math.PI / 2;
            stageGroup.add(tl);
        }
        let slScale = 1.0;
        let slMinY = 0;
        if (slRes && slRes.scene) {
            slRes.scene.updateMatrixWorld(true);
            const sb0 = new THREE.Box3().setFromObject(slRes.scene);
            const ssz = new THREE.Vector3(); sb0.getSize(ssz);
            slScale = 6.4 / Math.max(0.01, ssz.y);
            slMinY = -sb0.min.y * slScale;
        }
        const haloCanvas = document.createElement('canvas');
        haloCanvas.width = 64; haloCanvas.height = 64;
        const hCtx = haloCanvas.getContext('2d');
        const hg = hCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
        hg.addColorStop(0, 'rgba(255,252,220,0.92)');
        hg.addColorStop(0.38, 'rgba(253,224,71,0.34)');
        hg.addColorStop(1, 'rgba(253,224,71,0)');
        hCtx.fillStyle = hg; hCtx.fillRect(0, 0, 64, 64);
        const lampHaloMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(haloCanvas), transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false });
        for (let z = -10; z >= -64; z -= 16) {
            for (const side of [-1, 1]) {
                if (slRes && slRes.scene) {
                    const sl = slRes.scene.clone(true);
                    sl.scale.multiplyScalar(slScale);
                    sl.position.set(side * 8.4, slMinY, z);
                    sl.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
                    stageGroup.add(sl);
                }
                const halo = new THREE.Sprite(lampHaloMat);
                halo.position.set(side * 7.55, 5.95, z);
                halo.scale.set(1.45, 1.45, 1);
                stageGroup.add(halo);
            }
        }

        // 260 條斜落雨絲
        const RAIN_COUNT = 260;
        const rainPos = new Float32Array(RAIN_COUNT * 6);
        const rainDrops = [];
        for (let i = 0; i < RAIN_COUNT; i++) {
            rainDrops.push({ x: (Math.random() - 0.5) * 26, y: Math.random() * 14, z: 4 - Math.random() * 68, spd: 18 + Math.random() * 11 });
        }
        const rainGeo = new THREE.BufferGeometry();
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        const rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xBAE6FD, transparent: true, opacity: 0.48 }));
        stageGroup.add(rainLines);
        const updateRain = (sec, dt) => {
            const arr = rainGeo.attributes.position.array;
            for (let i = 0; i < RAIN_COUNT; i++) {
                const d = rainDrops[i];
                d.y -= d.spd * dt;
                d.x -= 1.5 * dt;
                if (d.y < 0) { d.y = 12 + Math.random() * 4; d.x = (Math.random() - 0.5) * 26; }
                const idx = i * 6;
                arr[idx] = d.x; arr[idx + 1] = d.y; arr[idx + 2] = d.z;
                arr[idx + 3] = d.x + 0.08; arr[idx + 4] = d.y + 0.68; arr[idx + 5] = d.z;
            }
            rainGeo.attributes.position.needsUpdate = true;
            for (const r of puddleRipples) {
                const k = (sec * 1.45 + r.phase) % 1;
                r.mesh.scale.setScalar(0.5 + k * 2.6);
                r.mesh.material.opacity = (1 - k) * 0.42;
            }
        };
        updateRain(0, 0.016);

        const truck = CL.buildIsekaiTruckRig(THREE);
        truck.position.set(0, 0, -56);
        stageGroup.add(truck);

        const tickAct1Idle = (sec, dt) => {
            updateRain(sec, dt);
            if (truck.userData?.updateTruckMotion) truck.userData.updateTruckMotion(dt, 0.4);
            truck.position.z = -54 + Math.sin(sec * 2.2) * 0.35;
            redGlow.intensity = 2.0 + Math.sin(sec * 6.5) * 0.9;
            camera.position.set(Math.sin(sec * 0.45) * 0.2, 1.58, 5.2);
            camera.lookAt(0, 1.45, -24);
        };

        // 嚴格逐句點擊推進（第一幕兩句皆停格等點擊！）
        await dlg.saySequence([
            { text: tr('深夜細雨打濕了柏油路，你孤身站在空無一人的斑馬線上，耳邊只剩雨聲與滴答作響的紅綠燈。', 'Midnight rain slicks the crosswalk. Alone beneath the humming traffic light, only the downpour fills the silence.', '深夜の雨が横断歩道を濡らす。人影のない交差点に響くのは雨音と信号の電子音だけ。') },
            { text: tr('突然間，遠方傳來刺耳的引擎咆哮——一輛失控的重型貨車闖過紅燈，雪亮遠光燈正筆直朝你呼嘯而來！', 'Suddenly an engine roars in the distance—a runaway box truck blows the red light, blinding headlights barreling straight toward you!', '突如、遠くから轟音が響いた——赤信号を無視した大型トラックの眩しいヘッドライトが真っ直ぐこちらへ迫ってくる！') }
        ], tickAct1Idle);

        dlg.showActionBanner('', tr('刺耳氣笛撕裂雨夜！你還來不及邁開腳步，耀眼白光已瞬間吞沒整個視野——', 'A deafening air horn shatters the rain! Before you can take a step, blinding white light swallows everything—', '轟くクラクションが雨夜を切り裂く！足を動かす間もなく、眩い閃光が視界を飲み込んだ——'));
        playPrologueSfx('truck_horn');

        await runTimeline(2550, (t, sec, dt) => {
            updateRain(sec, dt);
            const accel = t * t * (0.42 + 0.78 * t);
            truck.position.z = -54 + accel * 53.5;
            if (truck.userData?.updateTruckMotion) truck.userData.updateTruckMotion(dt, 0.65 + t * 2.2);
            const shake = t > 0.56 ? Math.pow((t - 0.56) / 0.44, 2) * 0.36 : 0;
            camera.position.set(Math.sin(t * 110) * shake, 1.52 + Math.cos(t * 88) * shake * 0.75, 5.2 - t * 0.65);
            camera.lookAt(0, 1.45, truck.position.z + 2.8);
            if (t > 0.85) {
                flashEl.style.background = '#FFFFFF';
                flashEl.style.opacity = String(Math.min(1, (t - 0.85) / 0.11));
            }
        }, isReplay);

        flashEl.style.background = '#000000';
        flashEl.style.opacity = '1';
        clearStage();
        uiLayer.innerHTML = '';
        await new Promise((r) => setTimeout(r, 620));

        // ====================================================================
        // 第二幕：純白天界雲海（立體雲階＋神聖天界光柱）→ 發光神明現身揮手（每句嚴格等待點擊）
        // ====================================================================
        scene.background = new THREE.Color(0xD8EAFF);
        scene.fog = new THREE.FogExp2(0xE8F3FF, 0.011);

        const cloudFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(180, 180),
            new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.94 })
        );
        cloudFloor.rotation.x = -Math.PI / 2;
        stageGroup.add(cloudFloor);

        // 兩側遠景天界聖白石柱與光束（豐富天界場景層次感且絕不遮擋中央角色）
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.45, metalness: 0.15 });
        const goldRingMat = new THREE.MeshStandardMaterial({ color: 0xFDE68A, emissive: 0xB45309, emissiveIntensity: 0.35, metalness: 0.8, roughness: 0.25 });
        for (const [px, pz, ph] of [[-11, -12, 14], [11, -12, 14], [-15, -20, 18], [15, -20, 18], [-8.5, -24, 16], [8.5, -24, 16]]) {
            const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, ph, 14), pillarMat);
            pil.position.set(px, ph / 2 - 0.4, pz);
            const cap = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.10, 8, 20), goldRingMat);
            cap.rotation.x = Math.PI / 2;
            cap.position.set(px, ph - 1.2, pz);
            stageGroup.add(pil, cap);
        }

        const cloudPuffs = [];
        const puffMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.92, transparent: true, opacity: 0.88 });
        for (let i = 0; i < 36; i++) {
            const px = ((i * 19) % 44) - 22;
            const pz = ((i * 23) % 44) - 26;
            const inCenterStage = Math.abs(px) < 6.8 && pz > -11 && pz < 4;
            const puff = new THREE.Mesh(new THREE.SphereGeometry(1.4 + (i % 4) * 0.7, 10, 8), puffMat);
            puff.scale.set(1.85, inCenterStage ? 0.12 : 0.34, 1.45);
            puff.position.set(px, inCenterStage ? -0.34 : (-0.36 + (i % 3) * 0.12), pz);
            stageGroup.add(puff);
            cloudPuffs.push(puff);
        }

        const deity = CL.buildGlowingDeityRig(THREE);
        deity.position.set(0, 5.6, -13.2);
        deity.scale.setScalar(0.01);
        stageGroup.add(deity);

        flashEl.style.opacity = '0';
        await dlg.say(
            '',
            tr('回過神時，雙腳正踏在純白無邊的天界雲層之上。四周空無一物，彷彿時間也隨之靜止……', 'You awaken standing upon endless pure-white heavenly clouds. Nothing else exists—as though time itself froze...', '気づけば真っ白な天界の雲海の上に立っていた。見渡す限り何もなく、時間さえ止まったかのようだ……'),
            (sec) => {
                camera.position.set(Math.sin(sec * 0.35) * 0.6, 1.88, 5.2);
                camera.lookAt(0, 2.25, -10);
                cloudPuffs.forEach((p, idx) => { p.position.x += Math.sin(sec * 0.3 + idx) * 0.002; });
            }
        );

        dlg.showActionBanner(
            tr('未知的發光神明', 'Luminous Deity', '光を纏う神'),
            tr('耀眼光輝驟然撕裂雲穹，一位全身散發刺眼光芒、看不清面容的神明憑空降臨……', 'Blinding light parts the sky as a faceless, radiant deity descends before you...', '眩い光が雲を裂き、素顔の知れぬ神が突如として降臨する……')
        );
        await runTimeline(1750, (t, sec) => {
            const k = 1 - Math.pow(1 - t, 3);
            deity.scale.setScalar(0.01 + 1.15 * k);
            deity.position.y = 4.6 - 2.1 * k + Math.sin(sec * 2.1) * 0.14;
            deity.userData.haloOuter.rotation.z = sec * 0.6;
            deity.userData.haloInner.rotation.z = -sec * 0.9;
            if (t > 0.45) {
                const waveK = (t - 0.45) / 0.55;
                deity.userData.armR.rotation.z = Math.sin(waveK * Math.PI * 1.5) * 0.75;
            }
            camera.position.set(Math.sin(sec * 0.35) * 0.42, 1.88, 5.2 - t * 0.55);
            camera.lookAt(0, 2.35, -10);
        }, isReplay);

        await dlg.say(
            tr('未知的發光神明', 'Luminous Deity', '光を纏う神'),
            tr('神明輕輕揮了揮手——純白雲霧如幕布般分開，眼前的空間驟然浮現一場驚天動地的激戰！', 'The radiant deity gently waves a hand—parting the mist to unveil a cataclysmic battle!', '神が軽く手を振ると白い霧が晴れ、目の前に壮絶な戦場が浮かび上がった！'),
            (sec) => {
                deity.position.y = 2.5 + Math.sin(sec * 2.1) * 0.14;
                deity.userData.haloOuter.rotation.z = sec * 0.6;
                deity.userData.haloInner.rotation.z = -sec * 0.9;
                camera.position.set(Math.sin(sec * 0.32) * 0.42, 1.88, 4.65);
                camera.lookAt(0, 2.35, -10);
            }
        );

        // ====================================================================
        // 第三幕：VRM 高精雙子（藍硯＆白影）＋ 51 骨動畫赤炎九尾妖狐惡魔並肩與神作戰 → 永久選角
        // ====================================================================
        lanYanActor.group.position.set(-1.75, 0.02, -3.4);
        lanYanActor.group.rotation.set(0, 0.32, 0);
        lanYanActor.group.scale.setScalar(1);
        lanYanActor.group.visible = true;
        baiYingActor.group.position.set(1.75, 0.02, -3.4);
        baiYingActor.group.rotation.set(0, -0.32, 0);
        baiYingActor.group.scale.setScalar(1);
        baiYingActor.group.visible = true;

        const demon = await CL.createDemonAllyActor(engine);
        demon.position.set(0.0, 0.04, -6.2);
        demon.rotation.y = -0.34;
        stageGroup.add(lanYanActor.group, baiYingActor.group, demon);

        const clashOrb = new THREE.Mesh(
            new THREE.SphereGeometry(0.74, 20, 16),
            new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        clashOrb.position.set(0, 2.5, -10.2);
        const clashRing = new THREE.Mesh(
            new THREE.RingGeometry(0.95, 1.35, 36),
            new THREE.MeshBasicMaterial({ color: 0xFDE68A, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        clashRing.position.copy(clashOrb.position);
        stageGroup.add(clashOrb, clashRing);

        const updateAct3Motion = (sec, dt = 0.016) => {
            if (typeof lanYanActor.updateCombatStance === 'function') lanYanActor.updateCombatStance(sec, dt);
            if (typeof baiYingActor.updateCombatStance === 'function') baiYingActor.updateCombatStance(sec, dt);
            if (demon.userData && typeof demon.userData.updateTailMotion === 'function') {
                demon.userData.updateTailMotion(sec, dt);
            }
            deity.userData.haloOuter.rotation.z = sec * 0.7;
            deity.userData.haloInner.rotation.z = -sec * 1.0;
            clashOrb.scale.setScalar(0.86 + Math.sin(sec * 11) * 0.24);
            clashRing.rotation.z = sec * 2.2;
        };

        // 先停格欣賞高精雙子與 51 骨九尾妖狐惡魔（嚴格等點擊！）
        await dlg.say(
            tr('天界戰場', 'Celestial Clash', '天界の決戦'),
            tr('在你面前，藍硯與白影正帶著威嚴的赤炎九尾妖狐惡魔，並肩與高踞雲端的神明展開生死激戰！', 'Before your eyes, Lan Yan and Bai Ying stand beside a majestic Crimson Nine-Tailed Fox Demon in mortal battle against the deity!', '目の前で藍硯と白影が威厳ある赤炎の九尾妖狐（悪魔）と共に、神と生死を懸けた激戦を繰り広げている！'),
            (sec, dt) => {
                updateAct3Motion(sec, dt);
                camera.position.set(Math.sin(sec * 0.35) * 1.25, 1.88, 1.55);
                camera.lookAt(0, 1.32, -4.6);
            }
        );

        const pickStarterLive = () => new Promise((resolve) => {
            if (chosenCharId) {
                resolve(chosenCharId);
                return;
            }
            let picking = true;
            let prevNow = performance.now();
            const animateBattle = (now) => {
                if (!picking || disposed) return;
                const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
                prevNow = now;
                const sec = now / 1000;
                updateAct3Motion(sec, dt);
                camera.position.set(Math.sin(sec * 0.26) * 1.0, 1.82, 1.25);
                camera.lookAt(0, 1.28, -4.4);
                try { engine.renderFrame(); } catch (_) {}
                requestAnimationFrame(animateBattle);
            };
            requestAnimationFrame(animateBattle);

            uiLayer.innerHTML = `
                <div class="flex items-center justify-between pointer-events-auto">
                    <div class="px-3.5 py-1.5 rounded-full backdrop-blur-md text-[11px] font-bold text-white shadow-lg" style="background:rgba(8,12,24,0.88);border:1px solid rgba(56,189,248,0.45);">
                        ${tr('請選擇你注視的主角軀體（選定後將永久鎖定）', 'Choose Your Protagonist (Permanent Choice)', '主人公を選択してください（決定後は固定）')}
                    </div>
                </div>
                <div class="pointer-events-auto max-w-2xl w-full mx-auto space-y-2.5">
                    <div class="grid grid-cols-2 gap-3">
                        <button type="button" data-prologue-pick="traveler_male"
                            class="p-3.5 rounded-2xl backdrop-blur-xl text-left flex items-center gap-3 transition cursor-pointer shadow-2xl hover:scale-[1.01]" style="background:rgba(8,12,24,0.92);border:1px solid rgba(56,189,248,0.5);">
                            <img src="images/world3d/lanyan_avatar.jpg" alt="藍硯" class="w-14 h-14 rounded-xl object-cover object-top border border-white/25 shrink-0 bg-slate-800">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-sm font-extrabold text-white">${tr('藍硯（哥哥）', 'Lan Yan (Brother)', '藍硯（兄）')}</span>
                                    <span class="px-1.5 py-0.5 rounded bg-white/15 text-[9.5px] font-bold text-slate-200">${tr('無屬性', 'None', '無属性')}</span>
                                </div>
                                <div class="text-[11px] text-slate-300 mt-0.5 line-clamp-2">${tr('深藍髮・高精動漫骨骼・暗藍戰術外套', 'Navy hair · VRM Anime Rig · Obsidian tactical coat', '深藍髪・高精細VRM・暗藍ジャケット')}</div>
                            </div>
                        </button>
                        <button type="button" data-prologue-pick="traveler_female"
                            class="p-3.5 rounded-2xl backdrop-blur-xl text-left flex items-center gap-3 transition cursor-pointer shadow-2xl hover:scale-[1.01]" style="background:rgba(8,12,24,0.92);border:1px solid rgba(125,211,252,0.5);">
                            <img src="images/world3d/baiying_avatar.jpg" alt="白影" class="w-14 h-14 rounded-xl object-cover object-top border border-white/25 shrink-0 bg-slate-800">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-sm font-extrabold text-white">${tr('白影（妹妹）', 'Bai Ying (Sister)', '白影（妹）')}</span>
                                    <span class="px-1.5 py-0.5 rounded bg-white/15 text-[9.5px] font-bold text-slate-200">${tr('無屬性', 'None', '無属性')}</span>
                                </div>
                                <div class="text-[11px] text-slate-300 mt-0.5 line-clamp-2">${tr('冰藍髮・高精動漫骨骼・純白青紋戰衣', 'Ice-blue hair · VRM Anime Rig · White-cyan combat dress', '氷藍髪・高精細VRM・純白青紋戦闘服')}</div>
                            </div>
                        </button>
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
        if (disposed) { dlg.dispose(); engine.dispose(); return; }

        const pickedActor = chosenCharId === 'traveler_male' ? lanYanActor : baiYingActor;
        const siblingActor = chosenCharId === 'traveler_male' ? baiYingActor : lanYanActor;
        const pickedName = chosenCharId === 'traveler_male' ? tr('藍硯', 'Lan Yan', '藍硯') : tr('白影', 'Bai Ying', '白影');
        const siblingName = chosenCharId === 'traveler_male' ? tr('白影', 'Bai Ying', '白影') : tr('藍硯', 'Lan Yan', '藍硯');

        // ====================================================================
        // 第四幕（完全視覺小說逐句點擊節奏 ＋ 明確「反主把昏迷主角丟進傳送門」中近景大特寫！）
        // ====================================================================
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.46, 16, 12),
            new THREE.MeshBasicMaterial({ color: 0xFEF08A, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        beam.rotation.x = Math.PI / 2;
        beam.position.set(0, 2.0, -9.5);
        beam.visible = false;
        stageGroup.add(beam);

        const soulRippleMat = new THREE.MeshBasicMaterial({ color: 0x38BDF8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
        const soulRipple = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.58, 32), soulRippleMat);
        soulRipple.rotation.x = -Math.PI / 2;
        soulRipple.position.set(pickedActor.group.position.x, 0.25, pickedActor.group.position.z);
        soulRipple.scale.setScalar(0.1);
        stageGroup.add(soulRipple);

        // 巨大常駐次元裂縫（擺放在主角外側 2.8m 處，讓反主從側邊抱起主角「橫向拋飛穿過傳送門」畫面極度清晰！）
        const riftSide = pickedActor.group.position.x >= 0 ? 1 : -1;
        const riftX = pickedActor.group.position.x + riftSide * 2.1;
        const riftZ = -3.4;
        const riftGroup = buildDimensionalRiftRig();
        riftGroup.position.set(riftX, 2.45, riftZ);
        riftGroup.rotation.y = riftSide > 0 ? -0.42 : 0.42;
        riftGroup.rotation.z = riftSide > 0 ? -0.10 : 0.10;
        riftGroup.scale.set(0.001, 0.001, 0.001);
        stageGroup.add(riftGroup);

        // 拋進傳送門瞬間的 24 顆紫藍星芒碎晶爆發粒子
        const portalSparks = [];
        const sparkGeo = new THREE.OctahedronGeometry(0.12, 0);
        const sparkMat = new THREE.MeshBasicMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0 });
        for (let si = 0; si < 24; si++) {
            const sp = new THREE.Mesh(sparkGeo, sparkMat.clone());
            sp.visible = false;
            stageGroup.add(sp);
            const a = (si / 24) * Math.PI * 2;
            portalSparks.push({ mesh: sp, vx: Math.cos(a) * (2.2 + (si % 4)), vy: Math.sin(a) * (2.4 + (si % 3)), vz: ((si % 5) - 2) * 0.9 });
        }

        const snapRingMat = new THREE.MeshBasicMaterial({ color: 0xFDE68A, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
        const snapRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.58, 36), snapRingMat);
        snapRing.visible = false;
        stageGroup.add(snapRing);

        const pickedStartX = pickedActor.group.position.x;
        const siblingStartX = siblingActor.group.position.x;

        // 【4A】主角受你靈魂共鳴影響突然昏迷倒地 ＋ 九尾妖狐惡魔率先遭神明重創
        if (typeof pickedActor.playState === 'function') pickedActor.playState('collapse', 0.12, 1.0, true);
        dlg.showActionBanner(
            pickedName,
            tr(`就在你凝視${pickedName}的瞬間，一股無形靈魂共鳴震盪開來——`, `The instant your gaze locks onto ${pickedName}, an unseen soul resonance surges—`, `${pickedName}を見つめた瞬間、見知らぬ魂の共鳴が迸った——`)
        );
        await runTimeline(1950, (t, sec, dt) => {
            if (typeof siblingActor.updateCombatStance === 'function') siblingActor.updateCombatStance(sec, dt);
            if (typeof pickedActor.updateFrame === 'function') pickedActor.updateFrame(sec, dt);
            if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
            deity.userData.haloOuter.rotation.z = sec * 1.1;
            deity.userData.haloInner.rotation.z = -sec * 1.4;
            soulRipple.scale.setScalar(0.2 + t * 3.8);
            soulRippleMat.opacity = Math.max(0, 0.85 * (1 - t));
            const fallK = Math.min(1, Math.max(0, (t - 0.12) / 0.55));
            const smoothFall = fallK * fallK * (3 - 2 * fallK);
            pickedActor.group.rotation.x = -smoothFall * (Math.PI * 0.46);
            pickedActor.group.position.y = Math.max(0.14, 0.04 + smoothFall * 0.12);
            if (t > 0.34) {
                const hitK = (t - 0.34) / 0.66;
                beam.visible = hitK < 0.72;
                beam.position.set(0, 1.85, -10.2 + hitK * 2.4);
                deity.userData.armR.rotation.z = -1.25;
                demon.position.z = -6.2 + hitK * 0.9;
                clashOrb.scale.setScalar(1.2 + hitK * 0.8);
                clashOrb.position.set(0, 1.8, -7.0);
            }
            camera.position.set(pickedStartX * 0.38, 1.95, 2.05);
            camera.lookAt(pickedStartX * 0.5, 1.05, -4.2);
        }, isReplay);
        beam.visible = false;
        soulRipple.visible = false;

        await dlg.saySequence([
            {
                speaker: pickedName,
                text: tr(`${pickedName}彷彿受到你靈魂的莫名影響，瞬間失去意識原地昏迷倒下！`, `Struck by your soul's inexplicable resonance, ${pickedName} collapses unconscious on the spot!`, `${pickedName}は君の魂の共鳴を受けたかのように、その場で意識を失い倒れ込んだ！`)
            },
            {
                speaker: tr('天界戰場', 'Celestial Clash', '天界の決戦'),
                text: tr('與此同時，前線護衛的赤炎九尾妖狐惡魔率先遭到神明光束正面重擊，被迫大幅退卻！', 'At that exact instant, the Crimson Nine-Tailed Fox Demon takes a devastating golden blast from the deity!', '同時に、前線の赤炎九尾妖狐（悪魔）が神の光撃を真っ先に受け、大きく吹き飛ばされた！')
            }
        ], (sec, dt) => {
            if (typeof siblingActor.updateCombatStance === 'function') siblingActor.updateCombatStance(sec, dt);
            if (typeof pickedActor.updateFrame === 'function') pickedActor.updateFrame(sec, dt);
            if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
            deity.userData.haloOuter.rotation.z = sec * 1.1;
            camera.position.set(pickedStartX * 0.38 + Math.sin(sec * 0.4) * 0.18, 1.95, 2.05);
            camera.lookAt(pickedStartX * 0.5, 1.05, -4.2);
        });

        // 【4B-1】反主疾馳而來、凌空一斬撕開巨大立體鋸齒次元裂縫（常駐停留在半空！）
        await dlg.say(
            siblingName,
            tr(`「${pickedName}——！可惡，沒時間了！只能硬生生撕開次元通道！」`, `"${pickedName}—! Damn it, no time left! I have to rip open a dimensional rift right here!"`, `「${pickedName}——！くそっ、時間がない！強引に次元裂縫を切り開くしかない！」`),
            (sec, dt) => {
                if (typeof siblingActor.updateCombatStance === 'function') siblingActor.updateCombatStance(sec, dt);
                if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
                camera.position.set(pickedStartX * 0.35, 1.92, 2.1);
                camera.lookAt(pickedStartX * 0.6, 1.3, -3.8);
            }
        );

        dlg.showActionBanner(
            siblingName,
            tr(`${siblingName}趁神明壓制惡魔的空隙疾馳而來，反手凌空一劃——空間應聲碎裂！`, `${siblingName} dashes in and slashes cleanly through mid-air—shattering space itself!`, `${siblingName}は駆け寄り虚空を一閃——空間が砕け散る！`)
        );
        playPrologueSfx('rift_tear');
        if (typeof siblingActor.playState === 'function') siblingActor.playState('attack1', 0.08, 1.1, true);

        await runTimeline(1850, (t, sec, dt) => {
            if (typeof siblingActor.updateFrame === 'function') siblingActor.updateFrame(sec, dt);
            if (typeof pickedActor.updateFrame === 'function') pickedActor.updateFrame(sec, dt);
            if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
            deity.userData.haloOuter.rotation.z = sec * 1.2;
            const k = Math.min(1, t / 0.55);
            const sk = 1 - Math.pow(1 - k, 3);
            siblingActor.group.position.set(
                siblingStartX + (pickedStartX - riftSide * 0.85 - siblingStartX) * sk,
                0.04,
                -3.4 + Math.sin(k * Math.PI) * 0.3
            );
            siblingActor.group.rotation.y = riftSide > 0 ? 1.25 : -1.25;
            const openH = Math.min(1.22, sk * 1.22);
            const openW = t < 0.25 ? (0.14 + (t / 0.25) * 0.24) : Math.min(1.18, 0.38 + ((t - 0.25) / 0.35) * 0.80);
            riftGroup.scale.set(openW, openH, 1.0);
            riftGroup.userData.updateRift(sec, t < 0.34 ? (1 - t / 0.34) : 0);
            camera.position.set(pickedStartX * 0.55, 2.08, 2.55);
            camera.lookAt(pickedStartX + riftSide * 0.85, 1.95, -3.4);
        }, isReplay);

        await dlg.say(
            siblingName,
            tr('一道紫電翻騰、星海深邃的巨大次元裂縫被硬生生撕開，赫然懸浮在戰場半空！', 'A towering, crackling dimensional rift tears wide open, hovering right across the battlefield!', '紫電渦巻く巨大な次元裂縫が虚空に刻まれ、戦場の中空にそのまま居座り続ける！'),
            (sec, dt) => {
                if (typeof siblingActor.updateCombatStance === 'function') siblingActor.updateCombatStance(sec, dt);
                if (typeof pickedActor.updateFrame === 'function') pickedActor.updateFrame(sec, dt);
                if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
                riftGroup.userData.updateRift(sec, 0);
                camera.position.set(pickedStartX * 0.55 + Math.sin(sec * 0.4) * 0.2, 2.08, 2.55);
                camera.lookAt(pickedStartX + riftSide * 0.85, 1.95, -3.4);
            }
        );

        // 【4B-2】本次重點特寫：清晰呈現「反主抱起並奮力將昏迷主角整個丟進傳送門」的完整拋物線與吞噬畫面！
        await dlg.say(
            siblingName,
            tr(`「抓緊時間……不論被送到哪個世界，都一定要活下來！」${siblingName}抱起昏迷的${pickedName}，轉身朝張開的次元傳送門奮力拋出！`, `"Hold on... whatever world lies beyond, survive!" ${siblingName} lifts unconscious ${pickedName} and hurls them straight into the open portal!`, `「どの世界へ飛ばされても、必ず生き延びて！」${siblingName}は意識を失った${pickedName}を抱え上げ、開いた次元門めがけて力強く投げ放った！`),
            (sec, dt) => {
                if (typeof siblingActor.updateFrame === 'function') siblingActor.updateFrame(sec, dt);
                if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
                riftGroup.userData.updateRift(sec, 0);
                // 切至中近景側角，完整同框「反主＋昏迷主角＋右側巨大次元傳送門」
                camera.position.set(pickedStartX + riftSide * 0.35, 2.15, 1.85);
                camera.lookAt(pickedStartX + riftSide * 0.95, 1.75, -3.4);
            }
        );

        dlg.showActionBanner(
            siblingName,
            tr(`${pickedName}的身影在空中劃出弧線，筆直飛入紫藍電光翻湧的傳送門深處——`, `${pickedName}'s body arcs cleanly through the air straight into the swirling violet portal—`, `${pickedName}の身体が宙を舞い、紫電渦巻く次元門の奥へと真っ直ぐ吸い込まれていく——`)
        );
        if (typeof siblingActor.playState === 'function') siblingActor.playState('throwPortal', 0.06, 0.92, true);
        if (typeof pickedActor.playState === 'function') pickedActor.playState('collapse', 0.08, 1.0, true);
        playPrologueSfx('portal_whoosh');

        await runTimeline(2350, (t, sec, dt) => {
            if (typeof siblingActor.updateFrame === 'function') siblingActor.updateFrame(sec, dt);
            if (typeof pickedActor.updateFrame === 'function') pickedActor.updateFrame(sec, dt);
            if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
            riftGroup.userData.updateRift(sec, t > 0.62 && t < 0.85 ? (1 - Math.abs(t - 0.72) * 6) : 0);

            // 前 26%：反主把昏迷主角自地面明顯舉起至胸肩高度準備投擲
            if (t < 0.28) {
                const lift = t / 0.28;
                const sl = lift * lift * (3 - 2 * lift);
                pickedActor.group.position.set(pickedStartX, 0.14 + sl * 1.18, -3.35);
                pickedActor.group.rotation.set(-Math.PI * 0.42 * (1 - sl * 0.35), riftSide > 0 ? 0.6 : -0.6, riftSide * sl * 0.45);
                pickedActor.group.scale.setScalar(1.0);
            } else if (t < 0.88) {
                // 28% ~ 88%：精準飛越拋物線並筆直貫穿巨大次元傳送門核心漩渦！
                const fly = (t - 0.28) / 0.60;
                const arcY = 1.24 + Math.sin(fly * Math.PI) * 1.02 + fly * 0.96;
                const curX = pickedStartX + (riftX - pickedStartX) * fly;
                const curZ = -3.35 + (riftZ - (-3.35)) * fly - Math.max(0, fly - 0.68) * 1.35;
                pickedActor.group.position.set(curX, arcY, curZ);
                pickedActor.group.rotation.set(
                    -0.45 - fly * 1.35,
                    (riftSide > 0 ? 0.6 : -0.6) + fly * 1.6,
                    riftSide * (0.45 + fly * 1.85)
                );
                // 直到抵達傳送門光膜（fly > 0.72）前全程保持 100% 完整大尺寸清晰可見，穿越門面瞬間再被空間拉長吸入！
                if (fly <= 0.72) {
                    pickedActor.group.scale.setScalar(1.0);
                } else {
                    const absorb = (fly - 0.72) / 0.28;
                    const shrink = Math.max(0.02, 1 - absorb);
                    pickedActor.group.scale.set(shrink * 0.75, shrink * 1.35, shrink);
                    // 觸發傳送門入口星芒漣漪與 24 顆紫藍碎晶爆射！
                    riftGroup.userData.entryRipple.scale.setScalar(0.5 + absorb * 3.8);
                    riftGroup.userData.entryRippleMat.opacity = Math.max(0, (1 - absorb) * 0.92);
                    for (const sp of portalSparks) {
                        sp.mesh.visible = true;
                        sp.mesh.position.set(riftX + sp.vx * absorb * 0.9, 2.35 + sp.vy * absorb * 0.9, riftZ + 0.25 + sp.vz * absorb * 0.7);
                        sp.mesh.rotation.x = sec * 6;
                        sp.mesh.material.opacity = Math.max(0, 1 - absorb);
                    }
                }
            } else {
                pickedActor.group.visible = false;
                riftGroup.userData.entryRippleMat.opacity = 0;
                for (const sp of portalSparks) sp.mesh.visible = false;
            }

            // 動態追焦鏡頭緊緊鎖定主角被拋飛穿過傳送門的全過程！
            const camTrackX = pickedStartX + riftSide * (0.35 + Math.min(1, t) * 0.85);
            camera.position.set(camTrackX, 2.18, 1.95 - t * 0.25);
            camera.lookAt(pickedStartX + riftSide * (0.8 + t * 1.05), 1.95 + Math.sin(t * Math.PI) * 0.35, -3.4);
        }, isReplay);
        pickedActor.group.visible = false;
        riftGroup.userData.entryRippleMat.opacity = 0;
        for (const sp of portalSparks) sp.mesh.visible = false;

        await dlg.say(
            siblingName,
            tr(`你親眼看著昏迷的${pickedName}被整個人拋飛進紫電翻湧的次元傳送門裡，在星芒四濺中徹底消失於異空間深處——而那道裂縫仍赫然張開在戰場半空！`, `You watch unconscious ${pickedName} soar straight through the crackling dimensional portal and vanish in a burst of starlight—while the jagged rift remains torn wide open in mid-air!`, `意識を失った${pickedName}が紫電渦巻く次元門へと投げ込まれ、星屑の閃光と共に異空間の奥へ消えていった——裂縫は今も戦場の中空に開いたままだ！`),
            (sec, dt) => {
                if (typeof siblingActor.updateCombatStance === 'function') siblingActor.updateCombatStance(sec, dt);
                if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
                riftGroup.userData.updateRift(sec, 0);
                camera.position.set(pickedStartX + riftSide * 1.05, 2.15, 2.25);
                camera.lookAt(riftX, 2.25, riftZ);
            }
        );

        // 【4B-3】九尾妖狐惡魔戰敗倒地消散 → 神明攻擊反主迫使其縱身閃開
        if (demon.userData?.playFoxAnim) demon.userData.playFoxAnim('death');
        dlg.showActionBanner(
            siblingName,
            tr('就在此刻，前線苦撐的九尾妖狐惡魔耗盡力量轟然崩散，神明的耀眼光束隨即朝反主猛劈而來！', 'At that very moment, the Nine-Tailed Fox Demon finally collapses into embers as the deity fires a blinding beam straight at your sibling!', 'その瞬間、前線を支えていた九尾妖狐が力尽きて砕け散り、神の光撃がもう一人の主人公へ襲いかかる！')
        );
        await runTimeline(1850, (t, sec, dt) => {
            if (typeof siblingActor.updateFrame === 'function') siblingActor.updateFrame(sec, dt);
            if (demon.userData?.updateTailMotion) demon.userData.updateTailMotion(sec, dt);
            deity.userData.haloOuter.rotation.z = sec * 1.4;
            riftGroup.userData.updateRift(sec, 0);
            const demonFade = Math.min(1, t / 0.55);
            demon.scale.setScalar(Math.max(0.01, 1 - demonFade));
            demon.position.y = 0.04 + demonFade * 0.7;
            if (demonFade >= 0.99) demon.visible = false;
            if (t > 0.36) {
                const atkK = (t - 0.36) / 0.64;
                beam.visible = atkK < 0.68;
                beam.position.set(siblingActor.group.position.x * 0.5, 1.85, -9.2 + atkK * 3.8);
                const dodgeX = pickedStartX - riftSide * (0.85 + atkK * 4.4);
                siblingActor.group.position.set(dodgeX, 0.04 + Math.sin(atkK * Math.PI) * 1.65, -3.2 + atkK * 1.2);
                if (atkK < 0.25 && typeof siblingActor.playState === 'function') siblingActor.playState('dash', 0.06, 1.3);
            }
            camera.position.set(pickedStartX * 0.45, 2.25, 3.25);
            camera.lookAt(riftX * 0.7, 2.0, -4.4);
        }, isReplay);
        beam.visible = false;
        demon.visible = false;

        await dlg.say(
            siblingName,
            tr(`惡魔徹底戰敗消散！面對神明的致命追擊，${siblingName}被迫縱身遠遠閃開，只剩下那道紫電裂縫孤零零懸在雲海中央。`, `With the Fox Demon defeated and shattered, ${siblingName} is forced to leap far clear of the deity's blast—leaving the crackling rift hanging wide open alone.`, `悪魔は砕け散り、神の追撃をかわすため${siblingName}は大きく跳び退くしかなかった。戦場には開いたままの次元裂縫だけが残される。`),
            (sec, dt) => {
                if (typeof siblingActor.updateCombatStance === 'function') siblingActor.updateCombatStance(sec, dt);
                deity.userData.haloOuter.rotation.z = sec * 1.3;
                riftGroup.userData.updateRift(sec, 0);
                camera.position.set(pickedStartX * 0.45 + Math.sin(sec * 0.35) * 0.25, 2.25, 3.25);
                camera.lookAt(riftX * 0.7, 2.0, -4.4);
            }
        );

        // 【4C】神明目光鎖定尚存的次元裂縫與第三人稱的「你」→ 輕打響指 → 強制吸魂飛進裂縫！
        await dlg.say(
            tr('未知的發光神明', 'Luminous Deity', '光を纏う神'),
            tr('神明冰冷的視線猛然停在尚未閉合的次元裂縫上——接著轉向至今仍以第三人稱旁觀一切的「你的靈魂」，緩緩舉起右手打了一個響指！', 'The deity fixes its gaze on the still-open rift—then turns straight toward YOUR observing third-person soul and snaps its fingers!', '神の視線が開いたままの次元裂縫に留まり——やがて第三者として見守っていた「君の魂」を捉え、ゆっくりと指を鳴らした！'),
            (sec) => {
                deity.userData.haloOuter.rotation.z = sec * 1.5;
                deity.userData.armR.rotation.z = -1.55;
                riftGroup.userData.updateRift(sec, 0);
                camera.position.set(riftX * 0.4, 2.45, 3.4);
                camera.lookAt(0, 2.65, -10.5);
            }
        );

        playPrologueSfx('deity_snap');
        snapRing.visible = true;
        snapRing.position.set(0.65, 2.95, -11.5);
        dlg.showActionBanner(
            tr('未知的發光神明', 'Luminous Deity', '光を纏う神'),
            tr('清脆響指震碎空間！一股無法抗拒的引力從次元裂縫深處轟然爆發，瞬間拽住你的靈魂！', 'The crisp snap shatters reality—an unstoppable vortex erupts from the open rift, seizing your soul!', '鋭い指パッチンが空間を震わせる！裂縫の奥から抗えぬ引力が迸り、君の魂を鷲掴みにした！')
        );
        await runTimeline(950, (t, sec) => {
            deity.userData.haloOuter.rotation.z = sec * 2.5;
            riftGroup.userData.updateRift(sec, 0.75 * (1 - t));
            snapRing.scale.setScalar(0.3 + t * 9.5);
            snapRingMat.opacity = Math.max(0, 0.95 * (1 - t));
            camera.position.set(riftX * 0.4 + Math.sin(t * 70) * 0.14, 2.45, 3.4);
            camera.lookAt(riftX * 0.6, 2.45, riftZ);
        }, isReplay);
        snapRing.visible = false;

        await dlg.say(
            tr('未知的發光神明', 'Luminous Deity', '光を纏う神'),
            tr('你的靈魂被強制吸向那道紫電裂縫，筆直墜往剛被投入其中的主角軀體——', 'Your soul is forcefully dragged straight into the crackling rift toward the protagonist waiting inside—', '君の魂は強制的にあの紫電の裂縫へと引きずり込まれ、主人公の身体めがけて落ちていく——'),
            (sec) => {
                deity.userData.haloOuter.rotation.z = sec * 2.2;
                riftGroup.userData.updateRift(sec, 0.25);
                camera.position.set(riftX * 0.55, 2.45, 2.6);
                camera.lookAt(riftX, 2.45, riftZ);
            }
        );

        dlg.showActionBanner('', tr('靈魂高速貫穿次元裂縫，與主角的意識猛烈合而為一！', 'Your soul rockets through the dimensional rift and slams into the protagonist’s body!', '魂が次元裂縫を貫き、主人公の身体へと激しく融合する！'));
        await runTimeline(1500, (t, sec) => {
            const pull = t * t;
            riftGroup.userData.updateRift(sec, 0.45);
            camera.position.set(
                riftX * 0.55 + (riftX - riftX * 0.55) * pull,
                2.45,
                2.6 + (riftZ + 0.2 - 2.6) * pull
            );
            camera.lookAt(riftX, 2.45, riftZ - 4);
            camera.rotation.z = pull * 0.95;
            if (t > 0.74) {
                flashEl.style.background = '#FFFFFF';
                flashEl.style.opacity = String((t - 0.74) / 0.26);
            }
        }, isReplay);
        camera.rotation.z = 0;

        // ====================================================================
        // 第五幕：第一人稱視角低頭看雙手 → 仰望上方鋸齒裂縫緩緩閉合 → 再度昏厥（每句等點擊）
        // ====================================================================
        clearStage();
        scene.background = new THREE.Color(0x040310);
        scene.fog = new THREE.FogExp2(0x0B0820, 0.032);

        const starGeo = new THREE.BufferGeometry();
        const starPts = new Float32Array(780 * 3);
        for (let i = 0; i < 780; i++) {
            starPts[i * 3] = (Math.random() - 0.5) * 44;
            starPts[i * 3 + 1] = (Math.random() - 0.5) * 52;
            starPts[i * 3 + 2] = (Math.random() - 0.5) * 44;
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPts, 3));
        const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x93C5FD, size: 0.16, transparent: true, opacity: 0.88 }));
        stageGroup.add(stars);

        const closingRiftGrp = buildDimensionalRiftRig();
        closingRiftGrp.rotation.x = Math.PI / 2;
        closingRiftGrp.position.set(0, 8.8, -1.5);
        closingRiftGrp.scale.set(1.38, 1.38, 1.0);
        stageGroup.add(closingRiftGrp);

        const sleeveCol = chosenCharId === 'traveler_male' ? '#1E293B' : '#F1F5F9';
        fpvHandsEl.classList.remove('hidden');
        fpvHandsEl.innerHTML = `
            <div id="lzhFpvHandsInner" class="absolute inset-x-0 bottom-0 flex justify-between px-[12%] sm:px-[20%] transition-transform duration-500" style="transform:translateY(30px);">
                <svg class="w-40 sm:w-52 h-44 drop-shadow-[0_0_18px_rgba(56,189,248,0.45)]" viewBox="0 0 180 180" fill="none">
                    <path d="M35 180 L55 102 C58 88 76 74 88 76 C95 77 95 92 92 102 L104 62 C107 52 118 54 117 65 L108 100 L124 64 C128 55 138 59 135 70 L122 105 L140 76 C144 69 154 74 149 84 L126 128 L108 180 Z" fill="#FDE2C8" stroke="#0F172A" stroke-width="2.5"/>
                    <path d="M34 180 L54 106 L124 128 L108 180 Z" fill="${sleeveCol}" stroke="#38BDF8" stroke-width="2.5"/>
                </svg>
                <svg class="w-40 sm:w-52 h-44 scale-x-[-1] drop-shadow-[0_0_18px_rgba(56,189,248,0.45)]" viewBox="0 0 180 180" fill="none">
                    <path d="M35 180 L55 102 C58 88 76 74 88 76 C95 77 95 92 92 102 L104 62 C107 52 118 54 117 65 L108 100 L124 64 C128 55 138 59 135 70 L122 105 L140 76 C144 69 154 74 149 84 L126 128 L108 180 Z" fill="#FDE2C8" stroke="#0F172A" stroke-width="2.5"/>
                    <path d="M34 180 L54 106 L124 128 L108 180 Z" fill="${sleeveCol}" stroke="#38BDF8" stroke-width="2.5"/>
                </svg>
            </div>
        `;
        flashEl.style.opacity = '0';

        await dlg.saySequence([
            {
                speaker: `${pickedName}（${tr('第一人稱視角', '1st-Person POV', '一人称視点')}）`,
                text: tr('視角驟然切換為第一人稱——你在失重的星海異空間下墜，顫抖著低頭端詳這雙陌生卻無比真實的雙手……', 'Your vision snaps into 1st-person—falling through the astral void, you stare in disbelief at these unfamiliar yet vividly real hands...', '視界が一人称へ切り替わる——無重力の星海を落下しながら、震える見知らぬ両手を見つめた……')
            },
            {
                speaker: `${pickedName}（${tr('第一人稱視角', '1st-Person POV', '一人称視点')}）`,
                text: tr('「這是……我的身體嗎……？」你緩緩仰起頭望向高空。', '"Is this... my body now...?" Slowly you tilt your head toward the sky above.', '「これが……今の私の身体……？」ゆっくりと頭上の虚空を見上げた。')
            }
        ], (sec) => {
            stars.position.y = (stars.position.y + 0.24) % 10;
            closingRiftGrp.userData.updateRift(sec, 0);
            camera.position.set(0, 0, 0);
            camera.lookAt(0, -1.75, -3);
            const handsInner = fpvHandsEl.querySelector('#lzhFpvHandsInner');
            if (handsInner) handsInner.style.transform = `translateY(${Math.round(4 + Math.sin(sec * 2.5) * 4)}px)`;
        });

        dlg.showActionBanner(
            `${pickedName}（${tr('第一人稱視角', '1st-Person POV', '一人称視点')}）`,
            tr('上方那道鋸齒次元裂縫在紫電閃爍中一點一點收攏閉合，你的意識也隨之再度沉入黑暗……', 'Above you, the jagged dimensional rift sparks and stitches shut as darkness claims your senses once more...', '頭上の鋸歯状の次元裂縫が紫電と共に閉じていき、意識は再び深い闇へ沈んでいった……')
        );
        await runTimeline(2550, (t, sec) => {
            stars.position.y = (stars.position.y + 0.34) % 10;
            const ease = t * t * (3 - 2 * t);
            camera.lookAt(0, -1.75 + Math.min(1, ease * 1.35) * 9.8, -2.0);
            const shrinkX = Math.max(0.002, 1.38 * (1 - ease * 0.998));
            const shrinkY = Math.max(0.002, 1.38 * (1 - Math.pow(ease, 1.55) * 0.998));
            closingRiftGrp.scale.set(shrinkX, shrinkY, 1.0);
            closingRiftGrp.userData.updateRift(sec, t > 0.72 && t < 0.88 ? 0.65 : 0);
            const handsInner = fpvHandsEl.querySelector('#lzhFpvHandsInner');
            if (handsInner) handsInner.style.transform = `translateY(${Math.round(Math.min(1, t * 2.2) * 100)}px)`;
            if (t > 0.78) {
                flashEl.style.background = '#000000';
                flashEl.style.opacity = String((t - 0.78) / 0.22);
            }
        }, isReplay);
        fpvHandsEl.classList.add('hidden');
        fpvHandsEl.innerHTML = '';

        // ====================================================================
        // 第六幕（全面原神化重構）：巨龍胃內（全遊戲統一靠近拾取清單、徹底刪除獨立拾取鈕、貼近肉塊揮劍才有效！）
        // ====================================================================
        clearStage();
        scene.background = new THREE.Color(0x16050B);
        scene.fog = new THREE.FogExp2(0x1E0710, 0.048);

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

            aCtx.fillStyle = '#4B1020'; aCtx.fillRect(0, 0, S, S);
            bCtx.fillStyle = '#505050'; bCtx.fillRect(0, 0, S, S);
            rCtx.fillStyle = '#363636'; rCtx.fillRect(0, 0, S, S);
            eCtx.fillStyle = '#000000'; eCtx.fillRect(0, 0, S, S);

            let seed = 4242;
            const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
            for (let i = 0; i < 68; i++) {
                const cx = rnd() * S, cy = rnd() * S, rx = 42 + rnd() * 92, ry = 18 + rnd() * 44, ang = (rnd() - 0.5) * 0.7;
                aCtx.save(); aCtx.translate(cx, cy); aCtx.rotate(ang);
                const g = aCtx.createRadialGradient(0, -ry * 0.25, 3, 0, 0, rx);
                g.addColorStop(0, '#A52B49'); g.addColorStop(0.52, '#6E172E'); g.addColorStop(0.88, '#340A16'); g.addColorStop(1, 'rgba(52,10,22,0)');
                aCtx.fillStyle = g; aCtx.beginPath(); aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); aCtx.fill(); aCtx.restore();

                bCtx.save(); bCtx.translate(cx, cy); bCtx.rotate(ang);
                const bg = bCtx.createRadialGradient(0, 0, 2, 0, 0, rx);
                bg.addColorStop(0, '#F5F5F5'); bg.addColorStop(0.65, '#8A8A8A'); bg.addColorStop(1, 'rgba(20,20,20,0)');
                bCtx.fillStyle = bg; bCtx.beginPath(); bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); bCtx.fill(); bCtx.restore();

                rCtx.save(); rCtx.translate(cx, cy - ry * 0.18); rCtx.rotate(ang);
                const rg = rCtx.createRadialGradient(0, 0, 1, 0, 0, rx * 0.65);
                rg.addColorStop(0, '#0C0C0C'); rg.addColorStop(0.65, '#262626'); rg.addColorStop(1, 'rgba(90,90,90,0)');
                rCtx.fillStyle = rg; rCtx.beginPath(); rCtx.ellipse(0, 0, rx * 0.65, ry * 0.55, 0, 0, Math.PI * 2); rCtx.fill(); rCtx.restore();
            }
            const drawVeinBranch = (x, y, ang, len, width, depth) => {
                if (depth <= 0 || len < 5) return;
                const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
                const mx = (x + x2) * 0.5 + (rnd() - 0.5) * len * 0.35, my = (y + y2) * 0.5 + (rnd() - 0.5) * len * 0.35;
                aCtx.strokeStyle = depth >= 3 ? 'rgba(95, 10, 38, 0.88)' : 'rgba(225, 42, 85, 0.74)';
                aCtx.lineWidth = width; aCtx.lineCap = 'round';
                aCtx.beginPath(); aCtx.moveTo(x, y); aCtx.quadraticCurveTo(mx, my, x2, y2); aCtx.stroke();
                bCtx.strokeStyle = depth >= 3 ? 'rgba(235,235,235,0.85)' : 'rgba(180,180,180,0.55)';
                bCtx.lineWidth = width * 1.15;
                bCtx.beginPath(); bCtx.moveTo(x, y); bCtx.quadraticCurveTo(mx, my, x2, y2); bCtx.stroke();
                if (depth >= 2) {
                    eCtx.strokeStyle = depth >= 3 ? 'rgba(225, 29, 72, 0.68)' : 'rgba(251, 113, 133, 0.44)';
                    eCtx.lineWidth = width * 0.75;
                    eCtx.beginPath(); eCtx.moveTo(x, y); eCtx.quadraticCurveTo(mx, my, x2, y2); eCtx.stroke();
                }
                const branches = depth >= 3 ? 2 : (rnd() < 0.78 ? 2 : 1);
                for (let b = 0; b < branches; b++) drawVeinBranch(x2, y2, ang + (rnd() - 0.5) * 1.05, len * (0.64 + rnd() * 0.22), width * 0.66, depth - 1);
            };
            for (let v = 0; v < 18; v++) drawVeinBranch(rnd() * S, rnd() * S, rnd() * Math.PI * 2, 46 + rnd() * 44, 4.2 + rnd() * 2.4, 4);
            const makeTex = (canvas, isColor) => {
                const tex = new THREE.CanvasTexture(canvas);
                tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
                tex.repeat.set(3, 3);
                if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
                return tex;
            };
            return { map: makeTex(cAlb, true), bumpMap: makeTex(cBump, false), roughnessMap: makeTex(cRough, false), emissiveMap: makeTex(cEm, true) };
        };

        const bellyTex = createOrganicBellyTextures();
        const wetFleshMat = new THREE.MeshPhysicalMaterial({
            map: bellyTex.map, bumpMap: bellyTex.bumpMap, bumpScale: 0.42, roughnessMap: bellyTex.roughnessMap,
            roughness: 0.22, metalness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.08,
            emissive: new THREE.Color(0x9F1239), emissiveMap: bellyTex.emissiveMap, emissiveIntensity: 0.55
        });
        const wetAcidFloorMat = new THREE.MeshPhysicalMaterial({
            map: bellyTex.map, bumpMap: bellyTex.bumpMap, bumpScale: 0.26, color: 0x6B182E,
            roughness: 0.12, metalness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.05,
            emissive: new THREE.Color(0x881337), emissiveMap: bellyTex.emissiveMap, emissiveIntensity: 0.42
        });

        const cavityDome = new THREE.Mesh(
            new THREE.SphereGeometry(14.8, 24, 18),
            new THREE.MeshPhysicalMaterial({
                map: bellyTex.map, bumpMap: bellyTex.bumpMap, bumpScale: 0.32, color: 0x3B0A18,
                emissive: new THREE.Color(0x4C0519), emissiveIntensity: 0.35, roughness: 0.32, clearcoat: 0.85, side: THREE.BackSide
            })
        );
        cavityDome.position.set(0, 1.5, -1.0);
        stageGroup.add(cavityDome);

        const bellyFloor = new THREE.Mesh(new THREE.CircleGeometry(10.2, 40), wetAcidFloorMat);
        bellyFloor.rotation.x = -Math.PI / 2;
        stageGroup.add(bellyFloor);

        const gastricPool = new THREE.Mesh(
            new THREE.CircleGeometry(7.8, 36),
            new THREE.MeshPhysicalMaterial({ color: 0x881337, roughness: 0.06, metalness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.04, transparent: true, opacity: 0.38 })
        );
        gastricPool.rotation.x = -Math.PI / 2;
        gastricPool.position.y = 0.03;
        stageGroup.add(gastricPool);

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

        const fleshMounds = [];
        for (let i = 0; i < 16; i++) {
            const ang = Math.PI * 0.08 + (i / 15) * Math.PI * 1.18;
            const dist = 7.65 + (i % 3) * 0.85;
            const mx = Math.cos(ang) * dist;
            const mz = -Math.sin(ang) * dist + 1.1;
            if (mz > 1.8) continue;
            const mound = new THREE.Mesh(new THREE.SphereGeometry(1.22 + (i % 4) * 0.28, 16, 12), wetFleshMat);
            mound.scale.set(1.28, 0.72 + (i % 3) * 0.20, 1.06);
            mound.position.set(mx, 0.48 + (i % 3) * 0.84, mz);
            stageGroup.add(mound);
            fleshMounds.push({ mesh: mound, baseScaleY: mound.scale.y, phase: i * 0.7 });
        }

        // 前方脈動薄弱肉塊（真實近戰目標！位置明確設在 z = -5.2，角色需走進有效近戰距離內面向它揮劍才有效！）
        const WEAK_WALL_POS = new THREE.Vector3(0, 1.65, -5.25);
        const WEAK_WALL_RADIUS = 1.95;
        const weakWallMat = new THREE.MeshPhysicalMaterial({
            map: bellyTex.map, bumpMap: bellyTex.bumpMap, bumpScale: 0.58, color: 0xDC2626,
            emissive: new THREE.Color(0xFB7185), emissiveMap: bellyTex.emissiveMap, emissiveIntensity: 1.05,
            roughness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.06
        });
        const weakWall = new THREE.Mesh(new THREE.SphereGeometry(WEAK_WALL_RADIUS, 24, 18), weakWallMat);
        weakWall.scale.set(1.18, 0.95, 0.65);
        weakWall.position.copy(WEAK_WALL_POS);
        stageGroup.add(weakWall);

        // 薄弱肉塊腳下近戰有效距離指引光環（走近時自動亮成天藍，清楚引導玩家貼近揮劍！）
        const weakTargetRingMat = new THREE.MeshBasicMaterial({ color: 0xFB7185, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
        const weakTargetRing = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.05, 36), weakTargetRingMat);
        weakTargetRing.rotation.x = -Math.PI / 2;
        weakTargetRing.position.set(WEAK_WALL_POS.x, 0.06, WEAK_WALL_POS.z + 0.95);
        stageGroup.add(weakTargetRing);

        // 真實 3D 冒險者半消化遺物（骸骨、頭骨、破損金屬甲與盾牌）＋ 垂掛濕潤肉柱
        Promise.all([
            engine.loadGlbCached('assets-3d/props/relic_bone.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/props/relic_skull.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/props/relic_armor.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/props/shield_heater.glb').catch(() => null)
        ]).then(([boneRes, skullRes, armorRes, shRes]) => {
            if (disposed) return;
            if (boneRes?.scene) {
                for (let bi = 0; bi < 3; bi++) {
                    const b = boneRes.scene.clone(true);
                    b.scale.setScalar(1.3);
                    b.position.set(-4.0 + bi * 0.55, 0.16, -2.5 + bi * 0.45);
                    b.rotation.set(0.3, bi * 1.1, 0.4);
                    stageGroup.add(b);
                }
            }
            if (skullRes?.scene) {
                const sk = skullRes.scene;
                sk.scale.setScalar(0.95);
                sk.position.set(3.85, 0.22, -3.2);
                sk.rotation.set(0.15, -0.6, 0.2);
                stageGroup.add(sk);
            }
            if (armorRes?.scene) {
                const ar = armorRes.scene;
                ar.scale.setScalar(0.9);
                ar.position.set(-4.35, 0.35, -3.4);
                ar.rotation.set(0.45, 0.65, 0.3);
                stageGroup.add(ar);
            }
            if (shRes?.scene) {
                const sh = shRes.scene;
                sh.scale.setScalar(0.82);
                sh.position.set(4.2, 0.25, -2.1);
                sh.rotation.set(-0.9, -0.4, 0.2);
                stageGroup.add(sh);
            }
        });

        for (let ti = 0; ti < 7; ti++) {
            const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.26 + (ti % 3) * 0.1, 1.85 + (ti % 3) * 0.45, 10), wetFleshMat);
            tendril.rotation.x = Math.PI;
            tendril.position.set(((ti - 3) * 1.65), 5.65, -4.6 + (ti % 3) * 1.8);
            stageGroup.add(tendril);
        }

        const cutShape = new THREE.Shape();
        cutShape.moveTo(0, 1.45); cutShape.lineTo(0.11, 0.56); cutShape.lineTo(0.15, 0.0);
        cutShape.lineTo(0.09, -0.58); cutShape.lineTo(0, -1.45); cutShape.lineTo(-0.09, -0.56);
        cutShape.lineTo(-0.14, 0.04); cutShape.lineTo(-0.10, 0.58); cutShape.closePath();
        const bellyCutCrackMat = new THREE.MeshBasicMaterial({ color: 0xE0F2FE, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        const bellyCutCrack = new THREE.Mesh(new THREE.ShapeGeometry(cutShape), bellyCutCrackMat);
        bellyCutCrack.position.set(0, 1.85, WEAK_WALL_POS.z + 1.38);
        bellyCutCrack.rotation.z = -0.26;
        stageGroup.add(bellyCutCrack);

        const acidBubbles = [];
        const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xFB7185, emissive: 0x9F1239, emissiveIntensity: 0.35, roughness: 0.06, clearcoat: 1.0, transparent: true, opacity: 0.32, depthWrite: false });
        for (let i = 0; i < 16; i++) {
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.036 + (i % 4) * 0.014, 10, 8), bubbleMat);
            b.position.set(((i * 17) % 10) - 5, 0.12 + (i % 5) * 0.45, ((i * 23) % 7) - 4.8);
            stageGroup.add(b);
            acidBubbles.push({ mesh: b, speed: 0.42 + (i % 3) * 0.22 });
        }

        const bellyLight = new THREE.PointLight(0xFB7185, 4.4, 24);
        bellyLight.position.set(0, 3.8, -1.2);
        const rimBellyLight = new THREE.PointLight(0x38BDF8, 1.8, 15);
        rimBellyLight.position.set(2.2, 2.2, 2.5);
        stageGroup.add(bellyLight, rimBellyLight);

        // 真實 3D 未消化古劍（ancient_sword.glb）斜插在發光金藍光柱中（無任何寫死拾取鈕，全交給統一靠近拾取清單！）
        const SWORD_POS = new THREE.Vector3(2.25, 0, -1.55);
        const swordPickupGrp = new THREE.Group();
        swordPickupGrp.position.copy(SWORD_POS);
        const swordPillar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.30, 2.8, 12, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xFBBF24, transparent: true, opacity: 0.46, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        swordPillar.position.y = 1.4;
        const swordRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.74, 28),
            new THREE.MeshBasicMaterial({ color: 0xFBBF24, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
        );
        swordRing.rotation.x = -Math.PI / 2;
        swordRing.position.y = 0.05;
        swordPickupGrp.add(swordPillar, swordRing);
        stageGroup.add(swordPickupGrp);

        engine.loadGlbCached('assets-3d/props/ancient_sword.glb').then((res) => {
            if (disposed || !res?.scene) return;
            const sw = res.scene;
            sw.scale.setScalar(0.95);
            sw.position.set(0, 0.65, 0);
            sw.rotation.set(0.22, 0.4, Math.PI + 0.18);
            swordPickupGrp.add(sw);
        }).catch(() => {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.03), new THREE.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.45, metalness: 0.8, roughness: 0.2 }));
            blade.position.y = 0.72;
            swordPickupGrp.add(blade);
        });

        const activeCharMeta = chosenCharId === 'traveler_male' ? maleMeta : femaleMeta;
        const starterWpMeta = CL.WEAPON_POOL[0];
        const bellyRig = await CL.createPlayerRig(engine, activeCharMeta, starterWpMeta);
        bellyRig.setWeaponVisible(false);
        bellyRig.playerGroup.position.set(0, 0, 2.45);
        bellyRig.playerGroup.rotation.y = Math.PI;
        stageGroup.add(bellyRig.playerGroup);

        flashEl.style.opacity = '0';

        // 醒來先播一句逐字點擊台詞，再無縫切換至實機探索與戰鬥！
        await dlg.say(
            pickedName,
            tr('「唔……這股灼熱又潮濕的氣味……我居然在一頭巨獸的肚子裡？！」前方那把插在骸骨旁的古劍正散發微光——快走過去拾取它！', '"Ugh... this scorching, humid stench... Am I inside a giant beast’s stomach?!" An undigested sword gleams nearby—walk up to pick it up!', '「うっ……この熱気と湿気……巨大な魔物の腹の中にいるのか！？」前方に光る未消化の古剣がある——近づいて拾おう！'),
            (sec, dt) => {
                bellyRig.updateAnimation(dt, sec * 1000, { horizSpeed: 0, isGrounded: true });
                camera.position.set(0, 2.65, 7.1);
                camera.lookAt(0.4, 1.25, -2.5);
            }
        );

        let hasSword = false;
        let bellyHp = 100;
        let swordHits = 0;
        let stumbleTimer = 0;
        let nextRollAt = performance.now() + 3400;
        let rollShake = 0;
        let attackAnimTimer = 0;
        let hitstopUntil = 0;
        let wallFlashTimer = 0;
        let statusHint = tr('請操控角色走向右側發光的「未消化古劍」，靠近後從右側互動清單拾取。', 'Walk close to the gleaming Ancient Sword and pick it up from the right-side prompt.', '光る未消化の古剣へ近づき、右側のインタラクトリストから拾ってください。');
        const joyInput = { x: 0, y: 0 };
        const keyMap = {};

        // 掛載全遊戲完全同一套原神式右側懸浮靠近拾取清單（徹底沒有專屬藍色拾取按鈕！）
        const bellyInteractMgr = MODS.InteractionSystem.createInteractionManager({
            mountEl: rootEl,
            engine,
            getTerrainHeight: () => 0
        });

        const renderBellyHud = () => {
            const masteryPct = Math.min(100, swordHits * 25);
            uiLayer.innerHTML = `
                <div class="flex flex-col gap-2 pointer-events-none">
                    <div class="flex items-start justify-between gap-2 pointer-events-auto">
                        <div class="px-3.5 py-2 rounded-2xl backdrop-blur-md text-white space-y-1 max-w-xs" style="background:rgba(8,12,24,0.88);border:1px solid rgba(251,113,133,0.42);">
                            <div class="flex items-center justify-between gap-3 text-[11px] font-bold">
                                <span class="text-rose-300">${tr('巨龍薄弱腹壁耐久', 'Dragon Weak Wall HP', '巨龍の弱点腹壁')}</span>
                                <span class="font-mono">${Math.max(0, Math.round(bellyHp))}%</span>
                            </div>
                            <div class="w-44 h-2 rounded-full bg-white/15 overflow-hidden">
                                <div class="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-200" style="width:${Math.max(0, bellyHp)}%"></div>
                            </div>
                            <div class="text-[10px] text-sky-300 font-semibold">${tr(`身體掌握度 ${masteryPct}% · 普攻：${hasSword ? '揮劍（靠近前方肉塊有效）' : '揮拳（無武器）'}`, `Body Sync ${masteryPct}% · ${hasSword ? 'Sword (Strike Close to Wall)' : 'Unarmed'}`, `身体同調 ${masteryPct}%・${hasSword ? '剣斬り（肉壁へ接近して攻撃）' : '素手'}`)}</div>
                        </div>
                        ${isReplay ? `<button type="button" id="lzhBellySkipBtn" class="px-3.5 py-1.5 rounded-full text-white text-[11px] font-bold cursor-pointer backdrop-blur-md" style="background:rgba(15,23,42,0.8);border:1px solid rgba(255,255,255,0.25);">${tr('跳過教學', 'Skip', 'スキップ')}</button>` : ''}
                    </div>
                    <div class="pointer-events-none max-w-lg mx-auto px-4 py-1.5 rounded-full backdrop-blur-md text-center text-[11.5px] font-semibold text-white shadow-xl" style="background:rgba(8,12,24,0.86);border:1px solid rgba(255,255,255,0.18);">
                        ${statusHint}
                    </div>
                </div>

                <div class="flex-1 pointer-events-none"></div>

                <div class="flex items-end justify-between pointer-events-auto pb-1">
                    <div id="lzhBellyJoyPad" class="relative w-28 h-28 rounded-full bg-white/10 border border-white/25 backdrop-blur-md touch-none flex items-center justify-center">
                        <div id="lzhBellyJoyKnob" class="w-11 h-11 rounded-full bg-white/75 shadow-lg pointer-events-none"></div>
                    </div>
                    <div class="flex items-center gap-2.5">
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
                bellyInteractMgr.unregister('ancient_sword_pickup');
                if (bellyRig.setForceHoldWeapon) bellyRig.setForceHoldWeapon(true);
                bellyRig.setWeaponVisible(true);
                if (bellyRig.triggerPickupAnim) bellyRig.triggerPickupAnim();
                bellyRig.spawnSkillBurst(0x38BDF8);
                statusHint = tr('已拾取未消化之古劍！請移動「靠近」前方發光脈動的暗紅肉塊並面向它揮劍！', 'Ancient Sword acquired! Move CLOSE to the glowing pulsing flesh wall ahead and slash it!', '未消化の古剣を入手！前方の光る赤い肉壁へ近づき、正面から剣を振るおう！');
                renderBellyHud();
                bindBellyButtons();
            };

            // 註冊進全遊戲統一的原神右側懸浮互動清單（僅在靠近古劍 2.85m 內才浮現！）
            bellyInteractMgr.register({
                id: 'ancient_sword_pickup',
                getPos: () => SWORD_POS,
                radius: 2.85,
                priority: 20,
                icon: 'sword',
                rarity: 5,
                label: tr('拾取 未消化之古劍', 'Pick up Ancient Sword', '拾う 未消化の古剣'),
                isEnabled: () => !hasSword,
                onInteract: doPickup
            });

            const doAttack = () => {
                if (stumbleTimer > 0.15) {
                    statusHint = tr('巨龍正在劇烈翻滾，你失去平衡跌晃了！站穩後再貼近肉壁揮劍！', 'The dragon rolls violently—you stumble! Regain your footing first!', '巨龍が暴れて体勢が崩れた！立て直してから斬り続けろ！');
                    renderBellyHud();
                    bindBellyButtons();
                    return;
                }
                attackAnimTimer = 0.36;
                if (!hasSword) {
                    bellyRig.spawnSlashArc(1, 0xF59E0B);
                    playPrologueSfx('sword_miss');
                    statusHint = tr('徒手揮拳幾乎沒有效果！請先走近右側發光處拾取「未消化之古劍」！', 'Bare hands barely scratch it! Walk close to the gleaming sword to pick it up first!', '素手では歯が立たない！まずは光る古剣へ近づいて拾おう！');
                    renderBellyHud();
                    bindBellyButtons();
                    return;
                }

                // 真實近戰距離＋扇形朝向判定：必須走近脈動肉塊（表面距離 <= 2.75m）並朝向它揮劍才有效！
                const pPos = bellyRig.playerGroup.position;
                const dx = WEAK_WALL_POS.x - pPos.x;
                const dz = WEAK_WALL_POS.z - pPos.z;
                const horizDist = Math.hypot(dx, dz);
                const surfaceDist = Math.max(0, horizDist - WEAK_WALL_RADIUS);
                const fwdX = Math.sin(bellyRig.playerGroup.rotation.y);
                const fwdZ = Math.cos(bellyRig.playerGroup.rotation.y);
                const dot = horizDist > 0.2 ? (dx * fwdX + dz * fwdZ) / horizDist : 1;

                bellyRig.spawnSlashArc(((swordHits) % 3) + 1, 0x38BDF8);

                if (surfaceDist > 2.75) {
                    playPrologueSfx('sword_miss');
                    statusHint = tr(`揮空了！距離前方脈動肉塊還差約 ${(surfaceDist - 2.2).toFixed(1)}m，請走近肉塊再揮劍！`, `Missed! Move closer to the glowing pulsing flesh wall ahead (${surfaceDist.toFixed(1)}m away)!`, `空振り！前方の光る肉壁にもっと近づいてから斬ろう！`);
                    renderBellyHud();
                    bindBellyButtons();
                    return;
                }
                if (dot < 0.22) {
                    // 靠近肉塊但背對時，提示轉向面對肉塊
                    playPrologueSfx('sword_miss');
                    statusHint = tr('請面向前方發光脈動的肉塊揮劍！', 'Face the pulsing flesh wall ahead when slashing!', '前方の光る肉壁の方を向いて斬ろう！');
                    renderBellyHud();
                    bindBellyButtons();
                    return;
                }

                // 確實近身命中肉塊！觸發 48ms 頓幀、肉壁爆閃與斬擊音效！
                hitstopUntil = performance.now() + 48;
                wallFlashTimer = 0.24;
                playPrologueSfx('sword_hit');
                swordHits += 1;

                if (swordHits === 1) {
                    bellyHp -= 10;
                    stumbleTimer = 0.58;
                    statusHint = tr('命中肉壁但砍不太動……這具身體還沒完全適應，巨龍劇烈晃動讓你差點跌倒！', 'Struck the wall, barely cutting in... Your body feels stiff as the dragon thrashes!', '肉壁に命中！まだ身体が馴染まず、揺れでよろめいた！');
                } else if (swordHits === 2) {
                    bellyHp -= 16;
                    stumbleTimer = 0.42;
                    statusHint = tr('再靠近多揮幾次！劍勢開始聽從你的意識，肉壁被劃出一道傷口！', 'Keep slashing up close! Your blade carves a glowing gash into the flesh!', 'もう少しだ！刃が肉壁に鮮やかな裂け目を刻み始めた！');
                } else if (swordHits === 3) {
                    bellyHp -= 24;
                    statusHint = tr('感覺到了——身體同步率大幅提升！劍鋒正切開巨龍腹壁！', 'Body sync surging! Your blade is slicing deep through the dragon’s belly!', '掴んだ——身体同調が急上昇！刃が龍の腹壁を切り裂く！');
                } else if (swordHits === 4) {
                    bellyHp -= 30;
                    bellyRig.spawnSkillBurst(0x38BDF8);
                    statusHint = tr('完全掌握這具身體了！再補上最後一記貼身重斬剖開這隻巨龍！', 'Full mastery achieved! One final close-range slash to cleave the dragon open!', '完全に身体を掌握した！最後の一撃で巨龍を切り裂け！');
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
                if (k === 'f') return 'KeyF'; if (k === 'j') return 'KeyJ';
                if (k === ' ') return 'Space';
                return '';
            };
            const onKeyDown = (e) => {
                const c = normBellyKey(e);
                if (!c) return;
                if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF', 'KeyJ'].includes(c)) {
                    e.preventDefault();
                }
                keyMap[c] = true;
                // 與大世界完全統一的 [F] 靠近拾取熱鍵！
                if (c === 'KeyF') bellyInteractMgr.triggerPrimary();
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
                const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
                prev = now;
                if (now < hitstopUntil) {
                    try { engine.renderFrame(); } catch (_) {}
                    requestAnimationFrame(bellyTick);
                    return;
                }
                const sec = now / 1000;

                if (now > nextRollAt && swordHits < 4) {
                    nextRollAt = now + 4200 + Math.random() * 1800;
                    rollShake = 1.0;
                    stumbleTimer = Math.max(stumbleTimer, 0.65);
                }
                rollShake = Math.max(0, rollShake - dt * 1.15);
                stumbleTimer = Math.max(0, stumbleTimer - dt);
                attackAnimTimer = Math.max(0, attackAnimTimer - dt);
                wallFlashTimer = Math.max(0, wallFlashTimer - dt);

                let mx = joyInput.x + (keyMap.KeyD || keyMap.ArrowRight ? 1 : 0) - (keyMap.KeyA || keyMap.ArrowLeft ? 1 : 0);
                let mz = joyInput.y + (keyMap.KeyS || keyMap.ArrowDown ? 1 : 0) - (keyMap.KeyW || keyMap.ArrowUp ? 1 : 0);
                const mag = Math.hypot(mx, mz);
                const spd = stumbleTimer > 0 ? 1.6 : 5.2;
                if (mag > 0.08) {
                    mx /= Math.max(1, mag);
                    mz /= Math.max(1, mag);
                    // 確保能順暢走到距離弱點肉壁表面 1.2m 的近戰有效區，絕不被隱形牆擋在攻擊範圍外！
                    bellyRig.playerGroup.position.x = Math.max(-4.8, Math.min(4.8, bellyRig.playerGroup.position.x + mx * spd * dt));
                    bellyRig.playerGroup.position.z = Math.max(-3.6, Math.min(4.8, bellyRig.playerGroup.position.z + mz * spd * dt));
                    bellyRig.playerGroup.rotation.y = Math.atan2(mx, mz);
                }

                // 驅動全遊戲統一原神式右側靠近互動清單（走近古劍即浮現「拾取 未消化之古劍」）
                bellyInteractMgr.update(dt, bellyRig.playerGroup.position, sec);

                // 近戰距離即時光圈回饋（進入揮劍有效區立刻亮起天藍光環！）
                const dWall = Math.max(0, Math.hypot(bellyRig.playerGroup.position.x - WEAK_WALL_POS.x, bellyRig.playerGroup.position.z - WEAK_WALL_POS.z) - WEAK_WALL_RADIUS);
                const inMeleeRange = hasSword && dWall <= 2.75;
                weakTargetRingMat.color.setHex(inMeleeRange ? 0x38BDF8 : 0xFB7185);
                weakTargetRingMat.opacity = inMeleeRange ? (0.65 + Math.sin(sec * 8) * 0.25) : 0.36;

                const tilt = Math.sin(sec * 6.2) * rollShake * 0.18;
                bellyRig.updateAnimation(dt, now, {
                    horizSpeed: mag > 0.08 ? spd : 0,
                    speed: mag > 0.08 ? spd : 0,
                    isGrounded: true,
                    isClimbing: false,
                    isStumbling: stumbleTimer > 0.08,
                    attackTimer: attackAnimTimer,
                    attackDuration: 0.36,
                    comboStep: ((swordHits % 3) + 1),
                    skillTimer: 0,
                    turnDelta: 0
                });

                swordPickupGrp.rotation.y = sec * 2.1;
                const pulseBeat = 0.5 + 0.5 * Math.sin(sec * 3.8);
                weakWallMat.emissive.setHex(wallFlashTimer > 0 ? 0xFFFFFF : 0xFB7185);
                weakWallMat.emissiveIntensity = wallFlashTimer > 0 ? 2.4 : (0.62 + pulseBeat * 0.65);
                wetFleshMat.emissiveIntensity = 0.36 + pulseBeat * 0.32;
                const hitBump = wallFlashTimer > 0 ? 0.12 : 0;
                weakWall.scale.set(1.18 + pulseBeat * 0.06 - hitBump, 0.95 - pulseBeat * 0.04 + hitBump, 0.65 + pulseBeat * 0.05);
                for (let ri = 0; ri < fleshyRibs.length; ri++) {
                    const ribWave = Math.sin(sec * 2.8 - ri * 0.65) * 0.045;
                    fleshyRibs[ri].scale.set(1 + ribWave, 1 - ribWave * 0.7, 1);
                }
                if (swordHits > 0) {
                    const cutProg = Math.min(1, swordHits / 4);
                    bellyCutCrackMat.opacity = 0.32 + cutProg * 0.68;
                    bellyCutCrack.scale.set(0.55 + cutProg * 1.45, 0.65 + cutProg * 0.85, 1);
                }
                for (const m of fleshMounds) {
                    m.mesh.scale.y = m.baseScaleY + Math.sin(sec * 2.4 + m.phase) * 0.06;
                }
                for (const b of acidBubbles) {
                    b.mesh.position.y += b.speed * dt;
                    if (b.mesh.position.y > 2.8) b.mesh.position.y = 0.08;
                }
                bellyLight.intensity = 4.0 + Math.sin(sec * 3.8) * 0.75;

                const px = bellyRig.playerGroup.position.x;
                const pz = bellyRig.playerGroup.position.z;
                camera.position.set(px * 0.62, 2.92 + Math.sin(sec * 3) * 0.06, pz + 5.35);
                camera.lookAt(px * 0.28, 1.32, -3.95);
                camera.rotation.z += tilt + (wallFlashTimer > 0 ? (Math.sin(sec * 65) * 0.04) : 0);

                try { engine.renderFrame(); } catch (_) {}
                requestAnimationFrame(bellyTick);
            };
            requestAnimationFrame(bellyTick);
        });

        // 徹底清除第六幕互動清單與爆發特效，絕不殘留至第七幕！
        bellyInteractMgr.dispose();
        if (bellyRig && typeof bellyRig.dispose === 'function') bellyRig.dispose();

        // ====================================================================
        // 第七幕：破腹逃出！31 骨動畫裝甲冒險者小隊獲救，護送你回新手村（逐句點擊推進）
        // ====================================================================
        clearStage();
        scene.children.forEach((c) => {
            if (c.isMesh && c.geometry && c.geometry.type === 'SphereGeometry') c.visible = true;
        });
        scene.background = new THREE.Color(0x9FD8FF);
        scene.fog = new THREE.FogExp2(0xD8EEFF, 0.004);

        // 高解析柔和原野草坡＋小花紋理（徹底告別像素方格草皮！）
        const grassCanvas = document.createElement('canvas');
        grassCanvas.width = 1024; grassCanvas.height = 1024;
        const gCtx = grassCanvas.getContext('2d');
        gCtx.fillStyle = '#56933E';
        gCtx.fillRect(0, 0, 1024, 1024);
        let gSeed = 1337;
        const gRnd = () => { gSeed = (gSeed * 16807) % 2147483647; return (gSeed - 1) / 2147483646; };
        for (let gi = 0; gi < 420; gi++) {
            const gx = gRnd() * 1024, gy = gRnd() * 1024, gr = 26 + gRnd() * 78;
            const gg = gCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
            const warm = gi % 3 === 0;
            gg.addColorStop(0, warm ? 'rgba(138, 198, 76, 0.34)' : 'rgba(56, 108, 42, 0.28)');
            gg.addColorStop(1, 'rgba(86, 147, 62, 0)');
            gCtx.fillStyle = gg;
            gCtx.beginPath();
            gCtx.arc(gx, gy, gr, 0, Math.PI * 2);
            gCtx.fill();
        }
        // 細膩草葉筆觸與陽光小野花點綴
        for (let bi = 0; bi < 1600; bi++) {
            const bx = gRnd() * 1024, by = gRnd() * 1024;
            gCtx.strokeStyle = bi % 2 === 0 ? 'rgba(164, 218, 96, 0.38)' : 'rgba(42, 86, 34, 0.34)';
            gCtx.lineWidth = 1.6;
            gCtx.beginPath();
            gCtx.moveTo(bx, by);
            gCtx.lineTo(bx + (gRnd() - 0.5) * 6, by - 7 - gRnd() * 8);
            gCtx.stroke();
        }
        for (let fi = 0; fi < 140; fi++) {
            gCtx.fillStyle = fi % 3 === 0 ? 'rgba(254, 249, 195, 0.82)' : 'rgba(255, 255, 255, 0.78)';
            gCtx.beginPath();
            gCtx.arc(gRnd() * 1024, gRnd() * 1024, 2.2 + gRnd() * 2.2, 0, Math.PI * 2);
            gCtx.fill();
        }
        const grassTex = new THREE.CanvasTexture(grassCanvas);
        grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
        grassTex.repeat.set(14, 14);
        grassTex.anisotropy = 8;
        grassTex.colorSpace = THREE.SRGBColorSpace;
        const meadow = new THREE.Mesh(
            new THREE.PlaneGeometry(140, 140),
            new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.90 })
        );
        meadow.rotation.x = -Math.PI / 2;
        meadow.receiveShadow = true;
        stageGroup.add(meadow);

        // 載入真實 3D 松樹、樺樹、橡樹、灌木與苔岩（全面取代積木圓錐樹！）
        const [pineRes, birchRes, oakRes, rockRes, bushRes, dragonRig, party] = await Promise.all([
            engine.loadGlbCached('assets-3d/village/PineTree_1.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/village/BirchTree_1.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/village/CommonTree_1.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/village/Rock_Moss_1.glb').catch(() => null),
            engine.loadGlbCached('assets-3d/village/Bush_1.glb').catch(() => null),
            CL.createFallenDragonActor(engine),
            CL.createAdventurerPartyActor(engine)
        ]);
        const treeDefs = [
            { res: pineRes, x: -10.5, z: -14.5, h: 8.6, ry: 0.4 },
            { res: birchRes, x: -7.2, z: -15.5, h: 7.4, ry: 1.8 },
            { res: oakRes, x: 8.8, z: -13.2, h: 7.8, ry: -0.9 },
            { res: pineRes, x: 12.2, z: -15.0, h: 9.2, ry: 2.3 },
            { res: birchRes, x: -13.0, z: -8.5, h: 7.0, ry: 0.9 },
            { res: oakRes, x: 12.5, z: -8.0, h: 7.2, ry: -1.4 }
        ];
        for (const td of treeDefs) {
            if (!td.res?.scene) continue;
            const tObj = td.res.scene.clone(true);
            tObj.updateMatrixWorld(true);
            const tb = new THREE.Box3().setFromObject(tObj);
            const ts = new THREE.Vector3(); tb.getSize(ts);
            tObj.scale.multiplyScalar(td.h / Math.max(0.01, ts.y));
            tObj.updateMatrixWorld(true);
            const tb1 = new THREE.Box3().setFromObject(tObj);
            tObj.position.set(td.x, -tb1.min.y, td.z);
            tObj.rotation.y = td.ry;
            tObj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
            stageGroup.add(tObj);
        }
        [[-5.8, -8.2, 1.3], [6.2, -7.6, 1.45], [-4.8, -4.4, 0.95]].forEach(([rx, rz, sc], ri) => {
            if (rockRes?.scene) {
                const rk = rockRes.scene.clone(true);
                rk.scale.setScalar(sc);
                rk.position.set(rx, 0, rz);
                rk.rotation.y = ri * 1.4;
                stageGroup.add(rk);
            }
            if (bushRes?.scene) {
                const bs = bushRes.scene.clone(true);
                bs.scale.setScalar(sc * 0.85);
                bs.position.set(rx + (ri % 2 === 0 ? 1.1 : -1.1), 0, rz + 0.6);
                stageGroup.add(bs);
            }
        });

        dragonRig.position.set(-1.35, 0, -9.2);
        dragonRig.rotation.y = 0.38;
        stageGroup.add(dragonRig);

        party.position.set(0, 0, -2.1);
        stageGroup.add(party);

        pickedActor.group.visible = true;
        pickedActor.group.scale.setScalar(1);
        pickedActor.group.position.set(0.18, 0, -2.55);
        pickedActor.group.rotation.set(0, 0.08, 0);
        if (typeof pickedActor.playState === 'function') pickedActor.playState('idle', 0.15, 1.0);
        stageGroup.add(pickedActor.group);

        flashEl.style.opacity = '0';

        const tickAct7 = (sec, dt) => {
            if (typeof pickedActor.updateIdle === 'function') pickedActor.updateIdle(sec, dt);
            if (party.userData && typeof party.userData.updateParty === 'function') party.userData.updateParty(dt);
            camera.position.set(0.35 + Math.sin(sec * 0.22) * 0.95, 2.02, 3.85);
            camera.lookAt(0.05, 1.18, -3.55);
        };

        await dlg.saySequence([
            {
                speaker: tr('受傷的新手冒險者小隊', 'Injured Beginner Adventurers', '負傷した新米冒険者たち'),
                text: tr('「太不可思議了……我們剛剛與這頭深淵巨龍苦戰差點全滅，你居然直接從牠肚子裡剖開逃出來救了我們！」', '"Unbelievable... We were almost wiped out fighting this Abyssal Dragon, and you sliced right out of its belly and saved us!"', '「信じられない……俺たちが全滅しかけていた深淵の魔龍を、腹の中から切り裂いて救ってくれるなんて！」'),
                options: { badge: tr('序章尾聲 · 巨龍之外', 'Prologue Finale · Saved Adventurers', 'プロローグ終盤・冒険者との出会い') }
            },
            {
                speaker: tr('受傷的新手冒險者小隊', 'Injured Beginner Adventurers', '負傷した新米冒険者たち'),
                text: tr('「你看起來也歷經了一場大戰吧？快跟我們一起回前方的【異界新手村】休養，村裡的大圖書館與嚮導狐安會幫你弄清楚這個世界的法則！」', '"You look exhausted too—come with us to the Starter Village ahead to recover! The Grand Library and Hu-an will help you uncover this world’s secrets!"', '「君も傷ついているんだろう？すぐ先の【始まりの村】へ一緒に戻ろう！大図書館とこあんがこの世界の法則を教えてくれるはずだ！」'),
                options: { badge: tr('序章尾聲 · 巨龍之外', 'Prologue Finale · Saved Adventurers', 'プロローグ終盤・冒険者との出会い') }
            }
        ], tickAct7);

        await new Promise((resolve) => {
            let waiting = true;
            let prev = performance.now();
            const spinEnd = (now) => {
                if (!waiting || disposed) return;
                const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
                prev = now;
                tickAct7(now / 1000, dt);
                try { engine.renderFrame(); } catch (_) {}
                requestAnimationFrame(spinEnd);
            };
            requestAnimationFrame(spinEnd);

            uiLayer.innerHTML = `
                <div class="flex items-center justify-between pointer-events-auto">
                    <div class="px-3.5 py-1 rounded-full backdrop-blur-md text-[11px] font-bold text-white shadow-lg" style="background:rgba(8,12,24,0.82);border:1px solid rgba(255,255,255,0.2);">
                        ${tr('序章尾聲 · 前往異界新手村', 'Prologue Complete · Enter Starter Village', 'プロローグ完結・始まりの村へ')}
                    </div>
                </div>
                <div class="pointer-events-auto max-w-xl w-full mx-auto p-4 rounded-2xl backdrop-blur-xl flex items-center justify-between gap-4 shadow-2xl" style="background:rgba(8,12,24,0.92);border:1px solid rgba(255,255,255,0.22);">
                    <div class="text-xs sm:text-sm font-semibold text-white">
                        ${tr('已準備就緒，與冒險者小隊一同踏入異界新手村！', 'Ready to embark with the adventurers into the Starter Village!', '冒険者たちと共に【始まりの村】へ旅立とう！')}
                    </div>
                    <button type="button" id="lzhPrologueEnterVillageBtn" class="px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-extrabold cursor-pointer shadow-lg shrink-0">
                        ${tr('前往新手村', 'Enter Village', '村へ向かう')}
                    </button>
                </div>
            `;
            const goBtn = uiLayer.querySelector('#lzhPrologueEnterVillageBtn');
            if (goBtn) goBtn.onclick = () => { waiting = false; resolve(); };
        });

        disposed = true;
        dlg.dispose();
        cleanupPrologueListeners();
        clearStage();
        try { engine.dispose(); } catch (_) {}
        if (typeof opts.onComplete === 'function') opts.onComplete(chosenCharId || 'traveler_male');
    }

    /**
     * 傳送過場動畫：量子星環收束 → 七大屬性圓環旋轉載入並等待目標區地形／模型／LOD 完全就緒 → 平滑揭示抵達
     */
    async function playTeleportTransition(hostEl, opts = {}) {
        ensureCutsceneStyles();
        const destLabel = opts.destinationName || tr('目標錨點', 'Destination', '目的地');
        const minHoldMs = Math.max(380, Number(opts.minHoldMs) || 680);

        if (!hostEl) {
            if (typeof opts.onMidpoint === 'function') await opts.onMidpoint();
            return;
        }

        const existing = hostEl.querySelector('#lzhW3dTeleportVeil');
        if (existing) existing.remove();

        const wd = MODS.WorldData;
        const elems = wd ? wd.getSevenElements() : [
            { id: 'flame' }, { id: 'acid' }, { id: 'diamond' }, { id: 'geo' },
            { id: 'electro' }, { id: 'light' }, { id: 'gravity' }
        ];
        const radius = 58;
        const nodesHtml = elems.map((e, idx) => {
            const angle = (idx / elems.length) * Math.PI * 2 - Math.PI / 2;
            const x = Math.round(Math.cos(angle) * radius);
            const y = Math.round(Math.sin(angle) * radius);
            const svg = wd ? wd.renderElementSvg(e.id, 26) : '';
            return `
                <div class="absolute left-1/2 top-1/2 -ml-[13px] -mt-[13px]" style="transform:translate(${x}px,${y}px);">
                    <div class="lzh-seven-orbit-icon">${svg}</div>
                </div>
            `;
        }).join('');

        const veil = document.createElement('div');
        veil.id = 'lzhW3dTeleportVeil';
        veil.className = 'lzh-teleport-overlay-enter absolute inset-0 z-[76] backdrop-blur-2xl flex flex-col items-center justify-center gap-5 select-none transition-opacity duration-300';
        veil.style.cssText = 'opacity:1;background:rgba(7,11,20,0.92);';
        veil.innerHTML = `
            <div class="relative w-[164px] h-[164px] flex items-center justify-center">
                <div class="lzh-teleport-pulse absolute inset-2 rounded-full border border-[#0A84FF]/60"></div>
                <div class="absolute inset-[18px] rounded-full border border-sky-300/25"></div>
                <div class="lzh-seven-orbit-wheel relative w-full h-full">${nodesHtml}</div>
                <div class="absolute w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_24px_rgba(10,132,255,0.98)]"></div>
            </div>
            <div class="text-center space-y-1.5 px-6">
                <div class="text-[11px] font-bold tracking-[0.22em] text-[#38BDF8] uppercase">${tr('空間錨點躍遷中', 'QUANTUM WAYPOINT WARP', '空間アンカー転移中')}</div>
                <div class="text-base font-black tracking-tight text-white">${destLabel}</div>
                <div id="lzhW3dTeleportSub" class="text-[11px] text-slate-400">${tr('正在同步地形高程與周圍場景資源...', 'Syncing terrain & nearby world assets...', '地形と周辺マップを読み込み中...')}</div>
            </div>
        `;
        hostEl.appendChild(veil);

        const startedAt = performance.now();
        // 階段一：確保過場完全遮蔽畫面（300ms）
        await new Promise((r) => setTimeout(r, 300));

        // 階段二：執行實際傳送、等待地圖模型與 LOD 就緒、並預渲染數幀
        try {
            if (typeof opts.onMidpoint === 'function') {
                await opts.onMidpoint((statusText) => {
                    const sub = veil.querySelector('#lzhW3dTeleportSub');
                    if (sub && statusText) sub.textContent = statusText;
                });
            }
        } catch (err) {
            console.warn('[World3D Teleport Midpoint Error]:', err);
        }

        const elapsed = performance.now() - startedAt;
        if (elapsed < minHoldMs) {
            await new Promise((r) => setTimeout(r, minHoldMs - elapsed));
        }

        const sub = veil.querySelector('#lzhW3dTeleportSub');
        if (sub) sub.textContent = tr('場景載入完成 · 正在展開空間', 'Area ready · Materializing', 'マップ読込完了・空間展開');

        // 階段三：平滑淡出揭曉目標場景
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        veil.style.opacity = '0';
        veil.style.pointerEvents = 'none';
        await new Promise((r) => setTimeout(r, 320));
        try { veil.remove(); } catch (_) {}
    }

    /**
     * 星海祈願抽卡動畫（原神式完整演出：夜空流星依最高星級藍→紫→金變色墜落 → 星爆閃光 → 5★／4★／新角全螢幕揭曉 → 十連縱向星柱總覽，附右上角略過鍵）
     */
    function playWishSynthSfx(stage, rarity) {
        try {
            const Ctx = global.AudioContext || global.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const now = ctx.currentTime;
            if (stage === 'meteor') {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(320, now);
                osc.frequency.exponentialRampToValueAtTime(rarity === 5 ? 980 : (rarity === 4 ? 760 : 580), now + 1.45);
                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(0.08, now + 0.35);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 1.65);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + 1.7);
            } else if (stage === 'burst') {
                const notes = rarity === 5
                    ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
                    : (rarity === 4 ? [440, 554.37, 659.25, 880] : [392, 493.88, 587.33]);
                notes.forEach((freq, idx) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = rarity === 5 ? 'triangle' : 'sine';
                    const t0 = now + idx * 0.055;
                    osc.frequency.setValueAtTime(freq, t0);
                    gain.gain.setValueAtTime(0.001, t0);
                    gain.gain.linearRampToValueAtTime(rarity === 5 ? 0.11 : 0.075, t0 + 0.04);
                    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + (rarity === 5 ? 1.1 : 0.65));
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(t0);
                    osc.stop(t0 + 1.15);
                });
            }
            setTimeout(() => { try { ctx.close(); } catch (_) {} }, 2200);
        } catch (_) {}
    }

    function resolveWishItemArtwork(entry) {
        const id = String((entry && entry.item && entry.item.id) || '').toLowerCase();
        if (id === 'kohaku_hanabi') return 'images/companions/kohaku_happy.png';
        if (id === 'traveler_male') return 'images/world3d/lanyan_avatar.jpg';
        if (id === 'traveler_female') return 'images/world3d/baiying_avatar.jpg';
        return '';
    }

    function renderWishItemEmblemSvg(kind, rarity) {
        const stroke = rarity === 5 ? '#FDE047' : (rarity === 4 ? '#E9D5FF' : '#7DD3FC');
        if (kind === 'char') {
            return `<svg class="w-16 h-16" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-4.2 5-6 8-6s6.4 1.8 8 6"/></svg>`;
        }
        return `<svg class="w-16 h-16" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/></svg>`;
    }

    async function playWishAnimation(hostEl, results, opts = {}) {
        ensureCutsceneStyles();
        if (!hostEl || !Array.isArray(results) || results.length === 0) return;

        const old = hostEl.querySelector('#lzhW3dWishAnimOverlay');
        if (old) old.remove();

        const maxRarity = results.reduce((m, r) => Math.max(m, Number(r && r.rarity) || 3), 3);
        const byproducts = opts.byproducts || {};
        const poolLabel = opts.poolType === 'limited'
            ? tr('緋焰限定祈願', 'Limited Event Wish', '限定イベント祈願')
            : tr('櫻風常駐祈願', 'Standard Wish', '恒常祈願');

        const paletteFor = (r) => {
            if (r === 5) return { core: '#FFFBEB', mid: '#FBBF24', glow: 'rgba(251,191,36,0.92)', hex: '#FBBF24', bg: 'from-[#2A1B05] via-[#120E08] to-[#070B14]', border: 'border-amber-300/75', text: 'text-amber-300' };
            if (r === 4) return { core: '#FAF5FF', mid: '#C084FC', glow: 'rgba(192,132,252,0.88)', hex: '#C084FC', bg: 'from-[#220F38] via-[#120B22] to-[#070B14]', border: 'border-purple-400/70', text: 'text-purple-300' };
            return { core: '#F0F9FF', mid: '#38BDF8', glow: 'rgba(56,189,248,0.85)', hex: '#38BDF8', bg: 'from-[#0A1E38] via-[#0A1326] to-[#070B14]', border: 'border-sky-400/55', text: 'text-sky-300' };
        };

        const root = document.createElement('div');
        root.id = 'lzhW3dWishAnimOverlay';
        root.className = 'absolute inset-0 z-[82] text-white overflow-hidden select-none';
        root.style.background = '#040712';
        root.innerHTML = `
            <canvas id="lzhWishMeteorCanvas" class="absolute inset-0 w-full h-full block"></canvas>
            <div id="lzhWishFlashLayer" class="pointer-events-none absolute inset-0 z-[15] bg-white opacity-0 transition-opacity duration-300"></div>
            <div id="lzhWishStageLayer" class="absolute inset-0 z-[20] flex flex-col items-center justify-center p-4 sm:p-6"></div>
            <button type="button" id="lzhWishSkipBtn"
                class="absolute top-4 right-4 z-[35] px-4 py-2 rounded-full bg-black/55 hover:bg-white/20 backdrop-blur-md border border-white/25 text-xs font-bold text-white tracking-wider flex items-center gap-1.5 cursor-pointer transition">
                <span>${tr('略過', 'Skip', 'スキップ')}</span>
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>
            </button>
        `;
        hostEl.appendChild(root);

        const canvas = root.querySelector('#lzhWishMeteorCanvas');
        const flashLayer = root.querySelector('#lzhWishFlashLayer');
        const stageLayer = root.querySelector('#lzhWishStageLayer');
        const skipBtn = root.querySelector('#lzhWishSkipBtn');

        let skipToSummary = false;
        let finishResolve = null;

        // 階段一：星海流星墜落動畫（2D Canvas 60fps，依最高星級於途中由藍轉紫或轉金！）
        await new Promise((resolveMeteor) => {
            let done = false;
            let rafId = 0;
            const finishMeteor = () => {
                if (done) return;
                done = true;
                if (rafId) cancelAnimationFrame(rafId);
                resolveMeteor();
            };
            skipBtn.onclick = () => {
                skipToSummary = true;
                finishMeteor();
            };

            const ctx = canvas.getContext('2d');
            if (!ctx) return finishMeteor();

            const syncSize = () => {
                const w = Math.max(320, root.clientWidth || 800);
                const h = Math.max(240, root.clientHeight || 480);
                const dpr = Math.min(global.devicePixelRatio || 1, 2);
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                return { w, h };
            };
            let dims = syncSize();

            // 生成滿天星辰與遠方星雲微粒
            const stars = Array.from({ length: 130 }, (_, i) => ({
                x: ((Math.sin(i * 19.13) * 43758.5) % 1 + 1) % 1,
                y: ((Math.sin(i * 73.71) * 19341.2) % 1 + 1) % 1,
                r: 0.7 + (i % 4) * 0.55,
                phase: i * 0.7
            }));
            const sparks = [];
            const durMs = 2450;
            const startTs = performance.now();
            let playedBurstSfx = false;
            playWishSynthSfx('meteor', maxRarity);

            const drawFrame = (now) => {
                if (done) return;
                dims = syncSize();
                const { w, h } = dims;
                const elapsedMs = Math.max(0, (Number(now) || performance.now()) - startTs);
                const t = Math.max(0, Math.min(1, elapsedMs / durMs));

                // 夜空漸層
                const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
                skyGrad.addColorStop(0, '#030612');
                skyGrad.addColorStop(0.55, '#0B1733');
                skyGrad.addColorStop(1, '#122244');
                ctx.fillStyle = skyGrad;
                ctx.fillRect(0, 0, w, h);

                // 閃爍星海
                for (const s of stars) {
                    const alpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(now * 0.003 + s.phase));
                    ctx.fillStyle = `rgba(226,242,255,${alpha.toFixed(2)})`;
                    ctx.beginPath();
                    ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
                    ctx.fill();
                }

                // 遠景雲海弧帶
                const cloudGrad = ctx.createRadialGradient(w * 0.5, h * 1.08, h * 0.08, w * 0.5, h * 1.08, w * 0.78);
                cloudGrad.addColorStop(0, maxRarity === 5 && t > 0.52 ? 'rgba(251,191,36,0.22)' : (maxRarity === 4 && t > 0.52 ? 'rgba(192,132,252,0.22)' : 'rgba(56,189,248,0.18)'));
                cloudGrad.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = cloudGrad;
                ctx.fillRect(0, 0, w, h);

                // 流星變色階段（前半一律清透湛藍，t > 0.50 瞬間覺醒為最高星級紫光或璀璨金光！）
                const shifted = t >= 0.48;
                const activeRarity = shifted ? maxRarity : 3;
                const pal = paletteFor(activeRarity);

                // 二次貝茲曲線流星軌跡（自左上高空劃弧直墜畫面中心偏下）
                const normT = Math.max(0, Math.min(1, t / 0.84));
                const ease = t < 0.84 ? Math.pow(normT, 1.35) : 1;
                const p0x = w * 0.08, p0y = h * 0.08;
                const p1x = w * 0.62, p1y = h * 0.16;
                const p2x = w * 0.50, p2y = h * 0.54;
                const u = 1 - ease;
                const mx = u * u * p0x + 2 * u * ease * p1x + ease * ease * p2x;
                const my = u * u * p0y + 2 * u * ease * p1y + ease * ease * p2y;
                if (!Number.isFinite(mx) || !Number.isFinite(my)) {
                    rafId = requestAnimationFrame(drawFrame);
                    return;
                }

                // 十連額外伴飛小流星
                if (results.length > 1 && t < 0.86) {
                    const countSub = Math.min(6, results.length - 1);
                    for (let k = 0; k < countSub; k++) {
                        const lag = Math.max(0, ease - 0.045 * (k + 1));
                        const lu = 1 - lag;
                        const ox = (k % 2 === 0 ? 1 : -1) * (14 + k * 9);
                        const oy = (k % 3 - 1) * 11;
                        const sx = lu * lu * p0x + 2 * lu * lag * p1x + lag * lag * p2x + ox;
                        const sy = lu * lu * p0y + 2 * lu * lag * p1y + lag * lag * p2y + oy;
                        const subR = Number(results[k + 1]?.rarity) || 3;
                        const subPal = paletteFor(shifted ? subR : 3);
                        ctx.fillStyle = subPal.mid;
                        ctx.beginPath();
                        ctx.arc(sx, sy, subR >= 4 ? 3.8 : 2.5, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                // 彗星主尾跡
                if (t < 0.90) {
                    const tailLen = 28;
                    for (let step = 0; step < tailLen; step++) {
                        const bt = Math.max(0, ease - step * 0.011);
                        const bu = 1 - bt;
                        const tx = bu * bu * p0x + 2 * bu * bt * p1x + bt * bt * p2x;
                        const ty = bu * bu * p0y + 2 * bu * bt * p1y + bt * bt * p2y;
                        const frac = 1 - step / tailLen;
                        ctx.fillStyle = pal.glow.replace(/[\d.]+\)$/, `${(frac * 0.55).toFixed(2)})`);
                        ctx.beginPath();
                        ctx.arc(tx, ty, (2.2 + frac * (activeRarity === 5 ? 11.5 : 8.5)), 0, Math.PI * 2);
                        ctx.fill();
                    }

                    // 噴射星塵微粒
                    for (let sp = 0; sp < (activeRarity === 5 ? 4 : 2); sp++) {
                        sparks.push({
                            x: mx + (Math.random() - 0.5) * 12,
                            y: my + (Math.random() - 0.5) * 12,
                            vx: (Math.random() - 0.5) * 1.8,
                            vy: (Math.random() - 0.5) * 1.8,
                            life: 1,
                            color: pal.mid,
                            size: 1.4 + Math.random() * 2.4
                        });
                    }

                    // 流星主星芒十字耀斑
                    const glowRad = activeRarity === 5 ? 68 : (activeRarity === 4 ? 54 : 40);
                    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, glowRad);
                    mg.addColorStop(0, '#FFFFFF');
                    mg.addColorStop(0.28, pal.mid);
                    mg.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.fillStyle = mg;
                    ctx.beginPath();
                    ctx.arc(mx, my, glowRad, 0, Math.PI * 2);
                    ctx.fill();

                    // 四芒星十字線
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = activeRarity === 5 ? 2.4 : 1.7;
                    const arm = activeRarity === 5 ? 36 : 24;
                    ctx.beginPath();
                    ctx.moveTo(mx - arm, my); ctx.lineTo(mx + arm, my);
                    ctx.moveTo(mx, my - arm * 0.72); ctx.lineTo(mx, my + arm * 0.72);
                    ctx.stroke();
                }

                // 更新星塵微粒
                for (let i = sparks.length - 1; i >= 0; i--) {
                    const p = sparks[i];
                    p.x += p.vx;
                    p.y += p.vy;
                    p.life -= 0.032;
                    if (p.life <= 0) {
                        sparks.splice(i, 1);
                        continue;
                    }
                    ctx.globalAlpha = p.life;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.globalAlpha = 1;

                // 變色瞬間震盪波（t = 0.48..0.68）
                if (maxRarity >= 4 && t >= 0.48 && t <= 0.72) {
                    const k = (t - 0.48) / 0.24;
                    ctx.strokeStyle = pal.mid;
                    ctx.globalAlpha = (1 - k) * 0.85;
                    ctx.lineWidth = 3 * (1 - k) + 1;
                    ctx.beginPath();
                    ctx.arc(mx, my, 18 + k * 140, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.globalAlpha = 1;
                }

                // 墜落星爆閃白（t = 0.82..1.0）
                if (t >= 0.82) {
                    if (!playedBurstSfx) {
                        playedBurstSfx = true;
                        playWishSynthSfx('burst', maxRarity);
                    }
                    const k = (t - 0.82) / 0.18;
                    const br = Math.max(w, h) * (0.12 + k * 1.15);
                    const bg = ctx.createRadialGradient(p2x, p2y, 4, p2x, p2y, br);
                    bg.addColorStop(0, '#FFFFFF');
                    bg.addColorStop(0.55, pal.mid);
                    bg.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.fillStyle = bg;
                    ctx.fillRect(0, 0, w, h);
                    flashLayer.style.opacity = String(Math.min(0.96, k * 1.25));
                }

                if (t < 1) {
                    rafId = requestAnimationFrame(drawFrame);
                } else {
                    finishMeteor();
                }
            };
            rafId = requestAnimationFrame(drawFrame);
        });

        // 淡出閃白，進入揭曉畫面
        flashLayer.style.opacity = '0';
        canvas.style.opacity = '0.28';
        canvas.style.transition = 'opacity 0.45s ease';

        // 階段二：全螢幕焦點揭曉（單抽直接展示；十連先依序展示 5★／4★／新解鎖焦點卡，點擊即看下一張或略過直達總覽）
        const spotlightList = results.length === 1
            ? results
            : results.filter((r) => Number(r.rarity) >= 4 || r.isNew).sort((a, b) => (b.rarity || 3) - (a.rarity || 3));

        if (!skipToSummary && spotlightList.length > 0) {
            for (let i = 0; i < spotlightList.length; i++) {
                if (skipToSummary) break;
                const entry = spotlightList[i];
                const rarity = Number(entry.rarity) || 3;
                const pal = paletteFor(rarity);
                const art = resolveWishItemArtwork(entry);
                const kindLabel = entry.kind === 'char'
                    ? tr('夥伴角色', 'Companion', '仲間キャラ')
                    : tr('武器神兵', 'Weapon', '武器');

                await new Promise((resolveCard) => {
                    let closed = false;
                    const nextCard = () => {
                        if (closed) return;
                        closed = true;
                        resolveCard();
                    };
                    skipBtn.onclick = () => {
                        skipToSummary = true;
                        nextCard();
                    };

                    stageLayer.innerHTML = `
                        <div id="lzhWishSpotlightClick" class="w-full h-full flex flex-col items-center justify-center cursor-pointer">
                            <div class="lzh-wish-card-pop relative max-w-xl w-full p-6 sm:p-8 rounded-3xl bg-gradient-to-b ${pal.bg} border ${pal.border} shadow-[0_24px_80px_rgba(0,0,0,0.85)] text-center space-y-4">
                                <div class="flex items-center justify-center gap-2">
                                    <span class="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-bold tracking-widest text-slate-200 uppercase">${poolLabel} · ${kindLabel}</span>
                                    ${entry.isNew ? `<span class="px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-emerald-300 text-[10px] font-black tracking-wider">NEW</span>` : ''}
                                </div>
                                <div class="mx-auto w-36 h-36 sm:w-44 sm:h-44 rounded-3xl overflow-hidden border-2 ${pal.border} bg-[#0B0E17]/80 flex items-center justify-center shadow-[0_0_48px_${pal.glow}]">
                                    ${art ? `<img src="${art}" alt="${entry.item?.name || ''}" class="w-full h-full object-cover object-top">` : renderWishItemEmblemSvg(entry.kind, rarity)}
                                </div>
                                <div class="space-y-1.5">
                                    <div class="text-lg sm:text-xl tracking-[0.25em] font-black ${pal.text}">${'★'.repeat(rarity)}</div>
                                    <div class="text-2xl sm:text-3xl font-black tracking-tight text-white">${entry.item?.name || ''}</div>
                                    ${entry.shardBonus ? `<div class="text-xs font-bold text-amber-300">${tr(`重複轉化 · 額外獲得百面鈴碎片 +${entry.shardBonus}`, `Duplicate Bonus · Bell Shards +${entry.shardBonus}`, `重複ボーナス・欠片 +${entry.shardBonus}`)}</div>` : ''}
                                    ${entry.dewBonus ? `<div class="text-xs font-bold text-purple-300">${tr(`附贈面影露 +${entry.dewBonus}`, `Bonus Omokage Dew +${entry.dewBonus}`, `面影露 +${entry.dewBonus}`)}</div>` : ''}
                                </div>
                                <div class="pt-2 text-[11px] text-slate-400 tracking-wider">
                                    ${results.length === 1
                                        ? tr('點擊畫面任一處完成祈願', 'Tap anywhere to continue', '画面をタップして続ける')
                                        : tr(`點擊畫面繼續 (${i + 1} / ${spotlightList.length})`, `Tap anywhere for next (${i + 1} / ${spotlightList.length})`, `タップして次へ (${i + 1} / ${spotlightList.length})`)}
                                </div>
                            </div>
                        </div>
                    `;
                    const clickEl = stageLayer.querySelector('#lzhWishSpotlightClick');
                    if (clickEl) clickEl.onclick = nextCard;
                });
            }
        }

        // 階段三：十連總覽（單抽時已看過特寫且未略過則直接結束，十連必顯示華麗 10 格縱向光柱總覽）
        if (results.length > 1 || skipToSummary) {
            skipBtn.style.display = 'none';
            await new Promise((resolveSummary) => {
                finishResolve = resolveSummary;
                const sorted = [...results].sort((a, b) => (b.rarity || 3) - (a.rarity || 3));
                stageLayer.innerHTML = `
                    <div class="lzh-wish-card-pop w-full max-w-5xl max-h-full flex flex-col justify-between gap-4 py-2">
                        <div class="flex items-center justify-between flex-wrap gap-2 px-1">
                            <div>
                                <div class="text-xs font-bold tracking-[0.2em] text-[#38BDF8] uppercase">${poolLabel}</div>
                                <div class="text-lg sm:text-xl font-black text-white">${tr(`本次祈願總覽（共 ${results.length} 抽）`, `Wish Summary (${results.length} Pulls)`, `祈願結果一覧（${results.length}連）`)}</div>
                            </div>
                            <div class="flex items-center gap-2 text-xs font-bold">
                                ${byproducts.dew ? `<span class="px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/40 text-purple-200">${tr('面影露', 'Dew', '面影露')} +${byproducts.dew}</span>` : ''}
                                ${byproducts.shards ? `<span class="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200">${tr('百面鈴碎片', 'Shards', '欠片')} +${byproducts.shards}</span>` : ''}
                            </div>
                        </div>

                        <div class="grid ${results.length === 1 ? 'grid-cols-1 max-w-xs mx-auto' : 'grid-cols-2 sm:grid-cols-5'} gap-2.5 overflow-y-auto px-1 py-1">
                            ${sorted.map((r, idx) => {
                                const rr = Number(r.rarity) || 3;
                                const pal = paletteFor(rr);
                                const art = resolveWishItemArtwork(r);
                                return `
                                    <div class="lzh-wish-card-pop relative rounded-2xl p-3 bg-gradient-to-b ${pal.bg} border ${pal.border} flex flex-col items-center justify-between gap-2 text-center shadow-xl" style="animation-delay:${idx * 35}ms;">
                                        ${r.isNew ? '<span class="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-400/60 text-emerald-300 text-[9px] font-black">NEW</span>' : ''}
                                        <div class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-white/15 bg-black/45 flex items-center justify-center mt-1">
                                            ${art ? `<img src="${art}" alt="" class="w-full h-full object-cover object-top">` : renderWishItemEmblemSvg(r.kind, rr)}
                                        </div>
                                        <div class="space-y-0.5 w-full">
                                            <div class="text-[11px] font-black ${pal.text} tracking-wider">${'★'.repeat(rr)}</div>
                                            <div class="text-xs font-extrabold text-white truncate">${r.item?.name || ''}</div>
                                            <div class="text-[10px] text-slate-400">${r.kind === 'char' ? tr('夥伴', 'Character', 'キャラ') : tr('武器', 'Weapon', '武器')}</div>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>

                        <div class="flex justify-end px-1">
                            <button type="button" id="lzhWishSummaryConfirmBtn"
                                class="px-6 py-2.5 rounded-2xl bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-extrabold tracking-wider shadow-lg cursor-pointer transition active:scale-95">
                                ${tr('收下祈願結果', 'Collect Rewards', '結果を受け取る')}
                            </button>
                        </div>
                    </div>
                `;
                const okBtn = stageLayer.querySelector('#lzhWishSummaryConfirmBtn');
                if (okBtn) okBtn.onclick = () => { if (finishResolve) finishResolve(); };
            });
        }

        root.style.opacity = '0';
        root.style.transition = 'opacity 0.24s ease';
        await new Promise((r) => setTimeout(r, 250));
        try { root.remove(); } catch (_) {}
    }

    MODS.Cutscenes = {
        showElementalLoader,
        hideElementalLoader,
        playTeleportTransition,
        playWishAnimation,
        playFirstTimePrologue,
        playReEntrySoulDescent
    };
})(typeof window !== 'undefined' ? window : globalThis);

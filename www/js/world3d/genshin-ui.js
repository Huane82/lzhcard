/**
 * LZHCard v18.0.0 — 原創深曜黑玻璃角色詳情、實機 3D 四人列陣「隊伍配置」、
 *                   零崩潰常駐單一 WebGL 展示台與系統設定介面 (js/world3d/genshin-ui.js)
 *
 * 核心架構升級：
 * 1. 徹底根治角色面板開久當機：採單一常駐 WebGLRenderer 重複掛載，切換分頁／抽屜完全不重建 Context！
 * 2. 隊伍配置改採單一寬螢幕 3D 舞台同時實機站立展示 1–4 名角色＋反光星曜地板＋底部「快速編隊」「出戰」。
 * 3. 全面去原神象牙配色，統一採用原創「深曜黑玻璃 (#0B0E17 / #141926) ＋ 蘋果冷藍 (#0A84FF) ＋ 銀白極細邊框」。
 * 4. 零 Emoji、三語完整支援（zh-TW / en / ja）。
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

    function esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    const UI_SVG = {
        close: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        coin: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v10"/></svg>',
        diamond: '<svg class="w-2.5 h-2.5" viewBox="0 0 12 12" fill="currentColor"><polygon points="6,1 11,6 6,11 1,6"/></svg>',
        check: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        spark: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3z"/></svg>',
        sword: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/></svg>',
        shield: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 2 4 6v6c0 5.5 3.8 9.7 8 10 4.2-.3 8-4.5 8-10V6l-8-4Z"/></svg>',
        orbit: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(30 12 12)"/></svg>',
        book: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
        party: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        settings: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        plus: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>'
    };

    // 原創深曜黑星淵調色盤（保留極微元素光暈識別，絕不複製亮彩介面）
    const ELEMENT_BG_THEMES = {
        unknown: { bg: 'radial-gradient(ellipse at 50% 38%, #1A1228 0%, #0E121E 54%, #070A12 100%)', accent: '#38BDF8', glow: 'rgba(56,189,248,0.65)' },
        flame: { bg: 'radial-gradient(ellipse at 50% 38%, #2B1216 0%, #111420 54%, #070A12 100%)', accent: '#FF6A2B', glow: 'rgba(255,106,43,0.68)' },
        acid: { bg: 'radial-gradient(ellipse at 50% 38%, #0E2338 0%, #0C1322 54%, #070A12 100%)', accent: '#38BDF8', glow: 'rgba(56,189,248,0.68)' },
        diamond: { bg: 'radial-gradient(ellipse at 50% 38%, #0C2621 0%, #0B141C 54%, #070A12 100%)', accent: '#34D399', glow: 'rgba(52,211,153,0.68)' },
        geo: { bg: 'radial-gradient(ellipse at 50% 38%, #261D0E 0%, #11131D 54%, #070A12 100%)', accent: '#FBBF24', glow: 'rgba(251,191,36,0.68)' },
        electro: { bg: 'radial-gradient(ellipse at 50% 38%, #1F1236 0%, #0E1120 54%, #070A12 100%)', accent: '#C084FC', glow: 'rgba(192,132,252,0.72)' },
        light: { bg: 'radial-gradient(ellipse at 50% 38%, #262010 0%, #10131F 54%, #070A12 100%)', accent: '#FDE047', glow: 'rgba(253,224,71,0.68)' },
        gravity: { bg: 'radial-gradient(ellipse at 50% 38%, #181236 0%, #0C1020 54%, #070A12 100%)', accent: '#A78BFA', glow: 'rgba(167,139,250,0.72)' },
        none: { bg: 'radial-gradient(ellipse at 50% 38%, #0E1D38 0%, #0B1120 54%, #070A12 100%)', accent: '#0A84FF', glow: 'rgba(10,132,255,0.72)' }
    };

    const RECON_TIER_ICONS = [UI_SVG.spark, UI_SVG.orbit, UI_SVG.sword, UI_SVG.shield, UI_SVG.spark, UI_SVG.orbit];
    const TALENT_ICONS = [UI_SVG.sword, UI_SVG.spark, UI_SVG.orbit, UI_SVG.shield];

    // =========================================================================
    // 單一常駐 WebGL 展示舞台（徹底根治角色面板長時間開啟／切換分頁崩潰！）
    // =========================================================================
    const persistentStage = {
        mode: '', // 'character' | 'party'
        engine: null,
        raf: 0,
        paused: false,
        charId: '',
        partySig: '',
        actors: [],
        pedRings: [],
        rimLight: null,
        rotY: 0.14,
        dragBoundEl: null,
        dragCleanup: null,
        mountSeq: 0
    };

    function clearStageActors() {
        if (!persistentStage.engine || !persistentStage.engine.scene) {
            persistentStage.actors = [];
            persistentStage.pedRings = [];
            return;
        }
        const sc = persistentStage.engine.scene;
        for (const a of persistentStage.actors) {
            if (a && a.group) sc.remove(a.group);
            if (a && typeof a.dispose === 'function') {
                try { a.dispose(); } catch (_) {}
            }
        }
        for (const r of persistentStage.pedRings) {
            if (r) {
                sc.remove(r);
                if (r.geometry) r.geometry.dispose();
                if (r.material) r.material.dispose();
            }
        }
        persistentStage.actors = [];
        persistentStage.pedRings = [];
    }

    function pauseActiveStage() {
        persistentStage.paused = true;
        if (persistentStage.raf) {
            cancelAnimationFrame(persistentStage.raf);
            persistentStage.raf = 0;
        }
    }

    function disposeActiveStage() {
        persistentStage.mountSeq += 1;
        pauseActiveStage();
        if (typeof persistentStage.dragCleanup === 'function') {
            try { persistentStage.dragCleanup(); } catch (_) {}
            persistentStage.dragCleanup = null;
        }
        persistentStage.dragBoundEl = null;
        clearStageActors();
        if (persistentStage.engine) {
            try { persistentStage.engine.dispose(); } catch (_) {}
            persistentStage.engine = null;
        }
        persistentStage.mode = '';
        persistentStage.charId = '';
        persistentStage.partySig = '';
        persistentStage.rimLight = null;
    }

    async function ensureSharedStageEngine(containerEl) {
        if (!containerEl || !MODS.Engine) return null;
        if (persistentStage.engine && persistentStage.engine.renderer) {
            const dom = persistentStage.engine.renderer.domElement;
            if (dom && dom.parentElement !== containerEl) {
                containerEl.innerHTML = '';
                containerEl.appendChild(dom);
            }
            if (typeof persistentStage.engine.handleResize === 'function') {
                persistentStage.engine.handleResize();
            }
            return persistentStage.engine;
        }
        const eng = await MODS.Engine.createEngine(containerEl, 'low');
        const { THREE, scene, renderer } = eng;
        renderer.setClearColor(0x000000, 0);
        scene.background = null;
        scene.fog = null;
        scene.children.forEach((c) => {
            if (c.isMesh && c.geometry && c.geometry.type === 'SphereGeometry') c.visible = false;
        });
        const frontKey = new THREE.DirectionalLight(0xFFF9F2, 0.92);
        frontKey.position.set(1.6, 2.8, 4.0);
        scene.add(frontKey);
        const rim = new THREE.PointLight(0x0A84FF, 2.1, 14);
        rim.position.set(-1.6, 2.2, -1.8);
        scene.add(rim);
        persistentStage.engine = eng;
        persistentStage.rimLight = rim;
        return eng;
    }

    function startStageLoop() {
        if (persistentStage.raf) cancelAnimationFrame(persistentStage.raf);
        persistentStage.paused = false;
        const tStart = performance.now();
        let lastFrame = tStart;
        const loop = (now) => {
            if (persistentStage.paused || !persistentStage.engine) return;
            const dt = Math.min(0.05, (now - lastFrame) / 1000);
            lastFrame = now;
            const elapsedSec = (now - tStart) / 1000;
            if (persistentStage.mode === 'character') {
                if (!persistentStage._dragging) persistentStage.rotY += 0.0022;
                const a = persistentStage.actors[0];
                if (a && a.group) a.group.rotation.y = persistentStage.rotY;
                if (a && typeof a.updateIdle === 'function') a.updateIdle(elapsedSec, dt);
                else if (a && a.mixer) a.mixer.update(dt);
                if (persistentStage.pedRings[0]) persistentStage.pedRings[0].rotation.z += 0.006;
            } else if (persistentStage.mode === 'party') {
                persistentStage.actors.forEach((a, idx) => {
                    if (!a) return;
                    if (typeof a.updateIdle === 'function') a.updateIdle(elapsedSec + idx * 0.7, dt);
                    else if (a.mixer) a.mixer.update(dt);
                });
                persistentStage.pedRings.forEach((r, idx) => {
                    if (r) r.rotation.z += 0.004 * (idx % 2 === 0 ? 1 : -1);
                });
            }
            try { persistentStage.engine.renderFrame(); } catch (_) {}
            persistentStage.raf = requestAnimationFrame(loop);
        };
        persistentStage.raf = requestAnimationFrame(loop);
    }

    /**
     * 角色詳情頁中央實機 3D 模型旋轉展示台（重用同一 WebGLRenderer，0 洩漏、0 當機！）
     */
    async function mountCharacter3dTurntable(containerEl, charMeta) {
        if (!containerEl || !charMeta || !MODS.Engine || !MODS.CharacterLoader) return;
        const mySeq = ++persistentStage.mountSeq;
        try {
            const eng = await ensureSharedStageEngine(containerEl);
            if (!eng || mySeq !== persistentStage.mountSeq) return;
            const { THREE, scene, camera } = eng;

            // 僅於模式切換或角色更換時重載模型，其餘切換分頁／抽屜直接重用原模型！
            if (persistentStage.mode !== 'character' || persistentStage.charId !== charMeta.id || persistentStage.actors.length === 0) {
                clearStageActors();
                persistentStage.mode = 'character';
                persistentStage.charId = charMeta.id;
                persistentStage.partySig = '';
                persistentStage.rotY = 0.14;
                if (persistentStage.rimLight) persistentStage.rimLight.color.setHex(charMeta.accentHex || 0x0A84FF);

                const pedRing = new THREE.Mesh(
                    new THREE.RingGeometry(0.64, 0.72, 44),
                    new THREE.MeshBasicMaterial({ color: charMeta.accentHex || 0x0A84FF, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
                );
                pedRing.rotation.x = -Math.PI / 2;
                pedRing.position.y = 0.02;
                scene.add(pedRing);
                persistentStage.pedRings.push(pedRing);

                const actor = await MODS.CharacterLoader.createActorModel(eng, charMeta);
                if (mySeq !== persistentStage.mountSeq) {
                    if (actor && typeof actor.dispose === 'function') actor.dispose();
                    return;
                }
                scene.add(actor.group);
                persistentStage.actors.push(actor);
            }

            if (typeof persistentStage.dragCleanup === 'function') {
                try { persistentStage.dragCleanup(); } catch (_) {}
                persistentStage.dragCleanup = null;
            }
            let lastX = 0;
            const onDown = (e) => { persistentStage._dragging = true; lastX = e.clientX; };
            const onMove = (e) => {
                if (!persistentStage._dragging) return;
                persistentStage.rotY += (e.clientX - lastX) * 0.012;
                lastX = e.clientX;
            };
            const onUp = () => { persistentStage._dragging = false; };
            containerEl.addEventListener('pointerdown', onDown);
            global.addEventListener('pointermove', onMove);
            global.addEventListener('pointerup', onUp);
            persistentStage.dragCleanup = () => {
                persistentStage._dragging = false;
                containerEl.removeEventListener('pointerdown', onDown);
                global.removeEventListener('pointermove', onMove);
                global.removeEventListener('pointerup', onUp);
            };

            camera.fov = 38;
            camera.updateProjectionMatrix();
            camera.position.set(0, 1.06, 2.75);
            camera.lookAt(0, 0.90, 0);
            if (typeof eng.handleResize === 'function') eng.handleResize();
            startStageLoop();
        } catch (_) {
            const prof = MODS.WorldData ? MODS.WorldData.getCharacterProfile(charMeta.id) : null;
            if (prof?.portrait && containerEl) {
                containerEl.innerHTML = `<div class="w-full h-full flex items-center justify-center p-4"><img src="${esc(prof.portrait)}" alt="" class="max-h-full rounded-2xl object-contain shadow-2xl border border-white/15"></div>`;
            }
        }
    }

    /**
     * 獨立全螢幕「隊伍配置」實機 3D 四人列陣舞台（單一共享 WebGL，並排站立＋反光底座＋即時待機動作！）
     */
    async function mountParty3dStage(containerEl, partyChars, selectedSlotIdx = 0) {
        if (!containerEl || !MODS.Engine || !MODS.CharacterLoader) return;
        const mySeq = ++persistentStage.mountSeq;
        const sig = `${(partyChars || []).map((c) => (c ? c.id : '_')).join('|')}@${selectedSlotIdx}`;
        try {
            const eng = await ensureSharedStageEngine(containerEl);
            if (!eng || mySeq !== persistentStage.mountSeq) return;
            const { THREE, scene, camera } = eng;
            if (typeof persistentStage.dragCleanup === 'function') {
                try { persistentStage.dragCleanup(); } catch (_) {}
                persistentStage.dragCleanup = null;
            }

            if (persistentStage.mode !== 'party' || persistentStage.partySig !== sig) {
                clearStageActors();
                persistentStage.mode = 'party';
                persistentStage.charId = '';
                persistentStage.partySig = sig;
                if (persistentStage.rimLight) persistentStage.rimLight.color.setHex(0x0A84FF);

                // 深曜反光舞台底板
                const floorDisc = new THREE.Mesh(
                    new THREE.CircleGeometry(5.6, 56),
                    new THREE.MeshStandardMaterial({ color: 0x0B1325, roughness: 0.22, metalness: 0.55, transparent: true, opacity: 0.85 })
                );
                floorDisc.rotation.x = -Math.PI / 2;
                floorDisc.position.set(0, -0.01, 0);
                scene.add(floorDisc);
                persistentStage.pedRings.push(floorDisc);

                const slotXs = [-2.15, -0.72, 0.72, 2.15];
                for (let i = 0; i < 4; i++) {
                    const ch = partyChars[i] || null;
                    const isSel = i === selectedSlotIdx;
                    const ringColor = isSel ? 0x0A84FF : (ch ? (ch.accentHex || 0x38BDF8) : 0x334155);
                    const ring = new THREE.Mesh(
                        new THREE.RingGeometry(0.46, 0.53, 36),
                        new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: isSel ? 0.85 : (ch ? 0.42 : 0.22), side: THREE.DoubleSide })
                    );
                    ring.rotation.x = -Math.PI / 2;
                    ring.position.set(slotXs[i], 0.015, isSel ? 0.18 : 0);
                    scene.add(ring);
                    persistentStage.pedRings.push(ring);

                    if (ch) {
                        const actor = await MODS.CharacterLoader.createActorModel(eng, ch);
                        if (mySeq !== persistentStage.mountSeq) {
                            if (actor && typeof actor.dispose === 'function') actor.dispose();
                            return;
                        }
                        actor.group.position.set(slotXs[i], 0, isSel ? 0.18 : 0);
                        actor.group.rotation.y = -slotXs[i] * 0.08;
                        scene.add(actor.group);
                        persistentStage.actors.push(actor);
                    } else {
                        persistentStage.actors.push(null);
                    }
                }
            }

            camera.fov = 34;
            camera.updateProjectionMatrix();
            camera.position.set(0, 1.32, 6.25);
            camera.lookAt(0, 0.92, 0);
            if (typeof eng.handleResize === 'function') eng.handleResize();
            startStageLoop();
        } catch (_) {}
    }

    function renderConstellationStarMapSvg(curCharId, reconTier, selectedTier, accentHex, glowRgba) {
        const pts = [
            { tier: 1, x: 188, y: 48 },
            { tier: 2, x: 248, y: 122 },
            { tier: 3, x: 148, y: 112 },
            { tier: 4, x: 108, y: 192 },
            { tier: 5, x: 214, y: 238 },
            { tier: 6, x: 156, y: 298 }
        ];
        const lines = [[0, 1], [1, 4], [4, 5], [5, 3], [3, 2], [2, 0], [2, 4]];
        const motif = curCharId === 'kohaku_hanabi'
            ? `<g opacity="0.22" stroke="${accentHex}" stroke-width="1.6" fill="none">
                    <path d="M115 95 L138 44 L165 82 C188 78 212 90 226 112 C252 146 246 218 206 264 C168 308 102 292 86 236 C74 192 98 156 124 142"/>
                    <path d="M180 76 L216 40 L218 96"/>
                    <circle cx="170" cy="176" r="108" stroke-dasharray="4 6"/>
               </g>`
            : `<g opacity="0.20" stroke="${accentHex}" stroke-width="1.6" fill="none">
                    <polygon points="175,30 280,175 175,320 70,175"/>
                    <circle cx="175" cy="175" r="112" stroke-dasharray="5 6"/>
                    <circle cx="175" cy="175" r="70" opacity="0.65"/>
               </g>`;

        const linesSvg = lines.map(([a, b]) => {
            const pA = pts[a], pB = pts[b];
            const lit = reconTier >= Math.max(pA.tier, pB.tier);
            return `<line x1="${pA.x}" y1="${pA.y}" x2="${pB.x}" y2="${pB.y}" stroke="${lit ? accentHex : 'rgba(255,255,255,0.22)'}" stroke-width="${lit ? 2.4 : 1.3}" ${lit ? `style="filter:drop-shadow(0 0 6px ${glowRgba});"` : ''}/>`;
        }).join('');

        const nodesSvg = pts.map((p) => {
            const lit = reconTier >= p.tier;
            const active = selectedTier === p.tier;
            return `
                <g data-recon-pick="${p.tier}" class="cursor-pointer">
                    <circle cx="${p.x}" cy="${p.y}" r="${active ? 22 : 16}" fill="${lit ? glowRgba : 'rgba(255,255,255,0.06)'}" opacity="${active ? 0.55 : (lit ? 0.32 : 0.25)}"/>
                    <circle cx="${p.x}" cy="${p.y}" r="${active ? 10 : 7.5}" fill="${lit ? '#FFFFFF' : 'rgba(226,232,240,0.42)'}" stroke="${active ? '#FFFFFF' : accentHex}" stroke-width="${active ? 2.6 : 1.5}" ${lit ? `style="filter:drop-shadow(0 0 10px ${glowRgba});"` : ''}/>
                    <path d="M${p.x} ${p.y - 14} L${p.x} ${p.y + 14} M${p.x - 14} ${p.y} L${p.x + 14} ${p.y}" stroke="#FFFFFF" stroke-width="${lit ? 1.5 : 0.7}" opacity="${lit ? 0.9 : 0.35}"/>
                </g>
            `;
        }).join('');

        return `<svg class="w-full h-full max-w-[360px] max-h-[340px] select-none" viewBox="0 0 340 340">${motif}${linesSvg}${nodesSvg}</svg>`;
    }

    /**
     * 深曜黑玻璃全螢幕角色詳情介面（屬性｜武器｜量子鎧｜重構率｜天賦｜資料）
     */
    function renderCharacterDetailHtml(ctx) {
        const {
            save, charPool, weaponPool, selectedCharId, activeTab,
            selectedQaSlot, selectedQaItemId, selectedReconTier,
            selectedTalentIdx, talentSubTab, selectedProfileTopic, qaFeedbackMsg, coins
        } = ctx;

        const wd = MODS.WorldData;
        const ownedIds = (Array.isArray(save.ownedChars) ? save.ownedChars : []).filter((id) => charPool.some((c) => c.id === id));
        const curChar = charPool.find((c) => c.id === selectedCharId) || charPool.find((c) => c.id === ownedIds[0]) || charPool[0];
        const prof = wd ? wd.getCharacterProfile(curChar.id) : null;
        const elId = prof?.elementId || curChar.elementId || 'none';
        const theme = ELEMENT_BG_THEMES[elId] || ELEMENT_BG_THEMES.none;
        const elMeta = wd ? wd.getElementMeta(elId) : { name: { 'zh-TW': curChar.element || '無屬性' }, color: '#94A3B8' };
        const classMeta = wd ? wd.getClassMeta(prof?.classId || 'none') : { name: { 'zh-TW': '無' }, summary: { 'zh-TW': '' } };
        const eqWp = weaponPool.find((w) => w.id === save.equippedWeaponId) || weaponPool[0];
        const stats = wd ? wd.computeCharacterEffectiveStats(curChar.id, save, curChar, eqWp) : { level: 1, reconTier: 0, reconPct: 0, hp: 1100, atk: 120, def: 65, critRate: 0.12, stoneEfficiency: 1.0, equippedPieces: [] };
        const charDisplayName = (prof && wd) ? wd.pickLang(prof.name, curChar.name) : curChar.name;
        const elName = wd ? wd.pickLang(elMeta.name, curChar.element) : (curChar.element || '');
        const elSvg = wd ? wd.renderElementSvg(elId, 22) : '';
        const isPartyActive = save.equippedCharId === curChar.id;

        const tabs = [
            { id: 'attributes', label: tr('屬性', 'Attributes', 'ステータス') },
            { id: 'weapon', label: tr('武器', 'Weapon', '武器') },
            { id: 'quantum_armor', label: tr('量子鎧', 'Quantum Armor', '量子鎧') },
            { id: 'reconstruction', label: tr('重構率', 'Reconstruction', '再構成率') },
            { id: 'talents', label: tr('天賦', 'Talents', '天賦') },
            { id: 'profile', label: tr('資料', 'Profile', 'プロフィール') }
        ];

        const avatarStripHtml = ownedIds.map((cid) => {
            const c = charPool.find((x) => x.id === cid);
            if (!c) return '';
            const cp = wd ? wd.getCharacterProfile(cid) : null;
            const active = cid === curChar.id;
            const cName = (cp && wd) ? wd.pickLang(cp.name, c.name) : c.name;
            const thumb = cp?.portrait
                ? `<img src="${esc(cp.portrait)}" alt="${esc(cName)}" class="w-full h-full object-cover object-top">`
                : `<span class="text-[11px] font-extrabold text-white">${esc(cName.slice(0, 1))}</span>`;
            return `
                <button type="button" data-gchar-select="${esc(cid)}" title="${esc(cName)}"
                    class="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shrink-0 transition cursor-pointer border-2 ${active ? 'border-[#0A84FF] scale-110 shadow-[0_0_14px_rgba(10,132,255,0.65)]' : 'border-white/20 opacity-70 hover:opacity-100'}"
                    style="background:#141926;">
                    ${thumb}
                </button>
            `;
        }).join('');

        let leftDrawerHtml = '';
        let centerStageHtml = `
            <div id="lzhGchar3dStage" class="w-full h-full min-h-[220px] cursor-grab active:cursor-grabbing"></div>
            <div class="pointer-events-none absolute bottom-2 px-3 py-1 rounded-full bg-[#0B0E17]/75 backdrop-blur-sm border border-white/10 text-[10px] text-slate-300">
                ${tr('左右拖曳旋轉 · 實機專屬待機動作', 'Drag to rotate · Live custom idle pose', '左右ドラッグで回転・専用待機モーション')}
            </div>
        `;
        let rightContentHtml = '';

        if (activeTab === 'attributes') {
            const upCost = 60 + stats.level * 25;
            rightContentHtml = `
                <div class="space-y-3 px-1">
                    <div>
                        <div class="text-xl font-black text-white tracking-tight">${esc(charDisplayName)}</div>
                        <div class="text-[11px] font-bold mt-0.5" style="color:${theme.accent};">${esc(prof && wd ? wd.pickLang(prof.title) : '')}</div>
                    </div>
                    <div class="flex items-baseline justify-between border-b border-white/10 pb-2">
                        <span class="text-xs text-slate-400 font-semibold">${tr('等級', 'Level', 'レベル')}</span>
                        <span class="font-mono text-base font-extrabold text-white">Lv.${stats.level} <span class="text-xs text-slate-500">/ 90</span></span>
                    </div>
                    <div class="space-y-1 text-xs">
                        <div class="flex justify-between py-1.5 px-3 rounded-xl bg-[#141926]/90 border border-white/5"><span class="text-slate-400">${tr('生命上限', 'Max HP', 'HP上限')}</span><span class="font-mono font-bold text-white">${stats.hp}</span></div>
                        <div class="flex justify-between py-1.5 px-3 rounded-xl bg-white/[0.03]"><span class="text-slate-400">${tr('攻擊力', 'ATK', '攻撃力')}</span><span class="font-mono font-bold text-white">${stats.atk}</span></div>
                        <div class="flex justify-between py-1.5 px-3 rounded-xl bg-[#141926]/90 border border-white/5"><span class="text-slate-400">${tr('防禦力', 'DEF', '防御力')}</span><span class="font-mono font-bold text-white">${stats.def}</span></div>
                        <div class="flex justify-between py-1.5 px-3 rounded-xl bg-white/[0.03]"><span class="text-slate-400">${tr('暴擊率', 'Crit Rate', '会心率')}</span><span class="font-mono font-bold text-white">${Math.round(stats.critRate * 100)}%</span></div>
                        <div class="flex justify-between py-1.5 px-3 rounded-xl bg-[#141926]/90 border border-white/5"><span class="text-slate-400">${tr('魔石轉換率', 'Stone Efficiency', '魔石変換効率')}</span><span class="font-mono font-bold text-sky-300">${Math.round(stats.stoneEfficiency * 100)}%</span></div>
                        <div class="flex justify-between py-1.5 px-3 rounded-xl bg-white/[0.03]"><span class="text-slate-400">${tr('重構率', 'Reconstruction', '再構成率')}</span><span class="font-mono font-bold text-amber-300">R${stats.reconTier} · ${stats.reconPct}%</span></div>
                        <div class="flex justify-between py-1.5 px-3 rounded-xl bg-[#141926]/90 border border-white/5"><span class="text-slate-400">${tr('量子鎧', 'Quantum Armor', '量子鎧')}</span><span class="font-mono font-bold text-emerald-300">${stats.equippedPieces.length} / 5</span></div>
                    </div>
                    <div class="flex gap-2 pt-2">
                        <button type="button" id="lzhGcharLevelUpBtn" class="flex-1 py-2.5 rounded-full bg-[#141926] hover:bg-[#1E263A] border border-white/15 text-white text-[11px] font-bold cursor-pointer transition">
                            ${tr(`升級 (${upCost})`, `Level Up (${upCost})`, `強化 (${upCost})`)}
                        </button>
                        <button type="button" id="lzhGcharOpenPartyBtn" class="flex-1 py-2.5 rounded-full ${isPartyActive ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200' : 'bg-[#0A84FF] hover:bg-[#0070E0] text-white'} text-[11px] font-extrabold cursor-pointer transition">
                            ${isPartyActive ? tr('隊伍配置（出戰中）', 'Party (Active)', '編成（出撃中）') : tr('前往隊伍配置', 'Party Setup', 'チーム編成')}
                        </button>
                    </div>
                </div>
            `;
        } else if (activeTab === 'weapon') {
            const ownedWps = weaponPool.filter((w) => Array.isArray(save.ownedWeapons) && save.ownedWeapons.includes(w.id));
            const wpTypeLabel = (curChar.weaponType === 'catalyst' || prof?.weaponType === 'catalyst')
                ? tr('武器類型：法器', 'Weapon Type: Catalyst', '武器タイプ：法器')
                : tr('武器類型：單手劍', 'Weapon Type: Sword', '武器タイプ：片手剣');
            rightContentHtml = `
                <div class="space-y-2.5 px-1">
                    <div class="flex items-center justify-between text-xs font-bold">
                        <span class="text-white">${tr('武器配置', 'Weapon', '武器')}</span>
                        <span class="text-[10.5px] text-sky-300">${wpTypeLabel}</span>
                    </div>
                    <div class="space-y-1.5 max-h-[58vh] overflow-y-auto pr-1">
                        ${ownedWps.map((w) => {
                            const active = w.id === save.equippedWeaponId;
                            return `
                                <button type="button" data-gchar-equip-wp="${esc(w.id)}"
                                    class="w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${active ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#141926] border-white/10 text-slate-300 hover:bg-white/10'}">
                                    <div class="min-w-0">
                                        <div class="text-xs font-bold truncate">${esc(w.name)}</div>
                                        <div class="text-[10px] text-slate-400">ATK +${Number(w.atkAdd) || 0} · ${'★'.repeat(w.rarity || 3)}</div>
                                    </div>
                                    <span class="text-[10px] font-bold shrink-0 ${active ? 'text-sky-300' : 'text-slate-500'}">${active ? tr('裝備中', 'Equipped', '装備中') : tr('換裝', 'Equip', '装備')}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else if (activeTab === 'quantum_armor') {
            const slots = wd ? wd.getQuantumArmorSlots() : [];
            const allItems = wd ? wd.getQuantumArmorItems() : [];
            const rules = wd ? wd.getQuantumArmorTypeRules() : {};
            const recognized = new Set(Array.isArray(save.recognizedQuantumArmor) ? save.recognizedQuantumArmor : []);
            const eqMap = (save.equippedQuantumArmor && save.equippedQuantumArmor[curChar.id]) || {};
            const curSlot = slots.find((s) => s.id === selectedQaSlot) || slots[0];
            const recognizedMatching = allItems.filter((it) => {
                if (!recognized.has(it.id)) return false;
                const r = rules[it.type];
                return r && Array.isArray(r.allowedSlots) && r.allowedSlots.includes(curSlot.id);
            });
            const eqInCurSlot = eqMap[curSlot.id] || '';
            const inspectedItem = selectedQaItemId ? recognizedMatching.find((it) => it.id === selectedQaItemId) : null;

            if (inspectedItem) {
                const isEqHere = eqInCurSlot === inspectedItem.id;
                const rMeta = rules[inspectedItem.type];
                leftDrawerHtml = `
                    <div class="w-[260px] sm:w-[300px] h-full bg-[#0B0E17]/95 backdrop-blur-2xl border-r border-white/10 p-4 flex flex-col justify-between shadow-2xl">
                        <div class="space-y-3 overflow-y-auto pr-1">
                            <div class="flex items-start justify-between gap-2">
                                <div>
                                    <div class="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">${tr('量子鎧詳細', 'Quantum Armor', '量子鎧詳細')}</div>
                                    <div class="text-base font-extrabold text-white mt-0.5">${esc(wd.pickLang(inspectedItem.name))}</div>
                                    <div class="text-[11px] text-slate-400 mt-0.5">${esc(wd.pickLang(rMeta?.label || inspectedItem.type))}</div>
                                </div>
                                <button type="button" id="lzhGcharCloseDetailDrawer" class="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0">${UI_SVG.close}</button>
                            </div>
                            <div class="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                                <div class="p-2 rounded-xl bg-[#141926] border border-white/10"><div class="text-[9.5px] text-slate-400">HP</div><div class="font-mono font-bold text-white">+${inspectedItem.stats.hp}</div></div>
                                <div class="p-2 rounded-xl bg-[#141926] border border-white/10"><div class="text-[9.5px] text-slate-400">ATK</div><div class="font-mono font-bold text-white">+${inspectedItem.stats.atk}</div></div>
                                <div class="p-2 rounded-xl bg-[#141926] border border-white/10"><div class="text-[9.5px] text-slate-400">DEF</div><div class="font-mono font-bold text-white">+${inspectedItem.stats.def}</div></div>
                            </div>
                            <div class="p-3 rounded-xl bg-[#141926] border border-white/10 text-[11px] text-slate-300 leading-relaxed space-y-1.5">
                                <div class="text-[10px] font-bold text-[#38BDF8]">${tr('無形穿戴特性', 'Intangible Resonance', '不可視装着特性')}</div>
                                <div>${tr('平時可視；穿戴時化為無形並賦予 BUFF，穿脫全憑使用者主觀意識決定。', 'Visible at rest; becomes intangible when worn by pure will.', '平常は視認可能。装着時は不可視・無形となり意識で着脱。')}</div>
                                ${inspectedItem.lore ? `<div class="text-slate-400 pt-1 border-t border-white/10">${esc(wd.pickLang(inspectedItem.lore))}</div>` : ''}
                            </div>
                        </div>
                        <div class="pt-3">
                            ${isEqHere
                                ? `<button type="button" id="lzhQaUnequipSlotBtn" class="w-full py-2.5 rounded-full bg-rose-500/80 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer">${tr('意識卸下', 'Unequip by Will', '意識で解除')}</button>`
                                : `<button type="button" data-qa-equip-item="${esc(inspectedItem.id)}" class="w-full py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-extrabold cursor-pointer">${tr('意識穿戴於此部位', 'Wear on This Slot', 'この枠に装着')}</button>`}
                        </div>
                    </div>
                `;
            }

            rightContentHtml = `
                <div class="space-y-3 px-1">
                    <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-white">${tr('量子鎧（5 部位）', 'Quantum Armor (5 Slots)', '量子鎧（5枠）')}</span>
                        <span class="text-[10.5px] font-mono text-emerald-300 font-bold">${stats.equippedPieces.length} / 5</span>
                    </div>
                    <div class="grid grid-cols-5 gap-1.5">
                        ${slots.map((s) => {
                            const active = s.id === curSlot.id;
                            const eqIt = eqMap[s.id] && wd ? wd.getQuantumArmorItem(eqMap[s.id]) : null;
                            return `
                                <button type="button" data-qa-slot="${esc(s.id)}"
                                    class="py-2 px-1 rounded-xl border text-center cursor-pointer transition ${active ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#141926] border-white/10 text-slate-300 hover:bg-white/10'}">
                                    <div class="text-[10px] font-bold truncate">${esc(wd.pickLang(s.name).replace('自由位 ', '自由'))}</div>
                                    <div class="text-[9px] mt-0.5 truncate ${eqIt ? 'text-emerald-300 font-bold' : 'text-slate-500'}">${eqIt ? esc(wd.pickLang(eqIt.name).slice(0, 3)) : '—'}</div>
                                </button>
                            `;
                        }).join('')}
                    </div>
                    ${qaFeedbackMsg ? `<div class="p-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-[10.5px] text-rose-200 font-semibold">${esc(qaFeedbackMsg)}</div>` : ''}
                    <div class="space-y-1.5 max-h-[46vh] overflow-y-auto pr-1">
                        ${recognizedMatching.length > 0 ? recognizedMatching.map((it) => {
                            const isEqHere = eqInCurSlot === it.id;
                            const isPicked = selectedQaItemId === it.id;
                            const rMeta = rules[it.type];
                            return `
                                <button type="button" data-qa-inspect="${esc(it.id)}"
                                    class="w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${isPicked ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : (isEqHere ? 'bg-emerald-500/15 border-emerald-400/45 text-white' : 'bg-[#141926] border-white/10 text-slate-200 hover:bg-white/10')}">
                                    <div class="min-w-0">
                                        <div class="text-xs font-bold truncate">${esc(wd.pickLang(it.name))}</div>
                                        <div class="text-[10px] text-slate-400 truncate">${esc(wd.pickLang(rMeta?.label || it.type).split('（')[0])}</div>
                                    </div>
                                    <span class="text-[10px] font-bold shrink-0 ${isEqHere ? 'text-emerald-300' : 'text-slate-500'}">${isEqHere ? tr('穿戴中', 'Worn', '装着中') : tr('查看', 'Inspect', '詳細')}</span>
                                </button>
                            `;
                        }).join('') : `<div class="py-8 px-3 text-center rounded-xl bg-[#141926] border border-white/10 text-[11px] text-slate-400">${tr('此部位尚無已認可的量子鎧', 'No recognized Quantum Armor yet', '認可済み量子鎧はありません')}</div>`}
                    </div>
                </div>
            `;
        } else if (activeTab === 'reconstruction') {
            const tiers = Array.isArray(prof?.reconstructions) && prof.reconstructions.length === 6
                ? prof.reconstructions
                : [1, 2, 3, 4, 5, 6].map((n) => ({
                    tier: n, pct: n === 6 ? 100 : Math.round((n / 6) * 100),
                    title: { 'zh-TW': `第 ${n} 階重構`, en: `Tier ${n}`, ja: `第 ${n} 段階` },
                    effect: { 'zh-TW': `角色全數值與技能威力強化 +${n * 5}%`, en: `All stats & skill power +${n * 5}%`, ja: `全ステータス＋スキル威力 +${n * 5}%` }
                }));

            centerStageHtml = `
                <div class="w-full h-full flex flex-col items-center justify-center relative">
                    ${renderConstellationStarMapSvg(curChar.id, stats.reconTier, selectedReconTier, theme.accent, theme.glow)}
                    <div class="pointer-events-none absolute bottom-2 px-3 py-1 rounded-full bg-[#0B0E17]/80 border border-white/10 text-[10.5px] text-slate-200 font-mono">
                        ${tr('重構率', 'Reconstruction', '再構成率')} ${stats.reconPct}% · R${stats.reconTier} / 6
                    </div>
                </div>
            `;

            const pickedTierObj = selectedReconTier ? tiers.find((t) => t.tier === selectedReconTier) : null;
            if (pickedTierObj) {
                const unlocked = stats.reconTier >= pickedTierObj.tier;
                leftDrawerHtml = `
                    <div class="w-[260px] sm:w-[300px] h-full bg-[#0B0E17]/95 backdrop-blur-2xl border-r border-white/10 p-4 flex flex-col justify-between shadow-2xl">
                        <div class="space-y-3 overflow-y-auto pr-1">
                            <div class="flex items-start justify-between gap-2">
                                <div class="flex items-center gap-2.5">
                                    <div class="w-10 h-10 rounded-full flex items-center justify-center border-2 shrink-0" style="border-color:${theme.accent};background:rgba(255,255,255,0.06);box-shadow:0 0 14px ${theme.glow};">
                                        ${RECON_TIER_ICONS[(pickedTierObj.tier - 1) % 6]}
                                    </div>
                                    <div>
                                        <div class="text-[10px] font-bold tracking-wider" style="color:${theme.accent};">${tr(`第 ${pickedTierObj.tier} 階重構 · ${pickedTierObj.pct}%`, `Tier ${pickedTierObj.tier} · ${pickedTierObj.pct}%`, `第 ${pickedTierObj.tier} 段階・${pickedTierObj.pct}%`)}</div>
                                        <div class="text-sm font-extrabold text-white">${esc(wd ? wd.pickLang(pickedTierObj.title) : '')}</div>
                                    </div>
                                </div>
                                <button type="button" id="lzhGcharCloseDetailDrawer" class="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0">${UI_SVG.close}</button>
                            </div>
                            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold ${unlocked ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35' : 'bg-white/10 text-slate-400 border border-white/10'}">
                                ${unlocked ? tr('已完成重構', 'Reconstructed', '再構成済み') : tr('尚未達成', 'Locked', '未解放')}
                            </div>
                            <p class="text-xs text-slate-200 leading-relaxed pt-1">${esc(wd ? wd.pickLang(pickedTierObj.effect) : '')}</p>
                        </div>
                        <button type="button" id="lzhGcharGotoWishBtn" class="w-full py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#0070E0] text-white text-xs font-extrabold cursor-pointer transition">
                            ${tr('前往星海祈願', 'Go to Wish', '祈願へ進む')}
                        </button>
                    </div>
                `;
            }

            const arcIndent = [28, 10, 0, 0, 10, 28];
            rightContentHtml = `
                <div class="h-full flex flex-col justify-center gap-2.5 pr-1">
                    ${tiers.map((r, idx) => {
                        const unlocked = stats.reconTier >= r.tier;
                        const active = selectedReconTier === r.tier;
                        return `
                            <button type="button" data-recon-pick="${r.tier}" style="margin-left:${arcIndent[idx]}px;"
                                class="group flex items-center gap-3 py-1 px-2 rounded-full transition cursor-pointer text-left ${active ? 'bg-[#0A84FF]/20' : 'hover:bg-white/10'}">
                                <span class="w-10 h-10 rounded-full flex items-center justify-center border-2 shrink-0 transition ${unlocked ? 'text-white' : 'text-slate-500'}"
                                    style="border-color:${active ? '#FFFFFF' : (unlocked ? theme.accent : 'rgba(255,255,255,0.2)')};background:${unlocked ? 'rgba(255,255,255,0.08)' : '#141926'};">
                                    ${RECON_TIER_ICONS[idx % 6]}
                                </span>
                                <span class="min-w-0"><span class="block text-xs font-bold truncate ${unlocked ? 'text-white' : 'text-slate-400'}">${esc(wd ? wd.pickLang(r.title) : '')}</span></span>
                            </button>
                        `;
                    }).join('')}
                </div>
            `;
        } else if (activeTab === 'talents') {
            const tals = Array.isArray(prof?.talents) && prof.talents.length > 0
                ? prof.talents
                : [{ name: { 'zh-TW': '普通攻擊', en: 'Normal Attack', ja: '通常攻撃' }, desc: { 'zh-TW': '施展連招。', en: 'Performs combo.', ja: '連撃。' } }];
            const activeTalIdx = typeof selectedTalentIdx === 'number' && selectedTalentIdx >= 0 && selectedTalentIdx < tals.length ? selectedTalentIdx : -1;
            const pickedTal = activeTalIdx >= 0 ? tals[activeTalIdx] : null;
            const subTab = talentSubTab === 'stats' ? 'stats' : 'intro';

            if (pickedTal) {
                const talLv = Math.min(10, 1 + Math.floor(stats.level / 10) + (activeTalIdx === 1 && stats.reconTier >= 5 ? 2 : 0));
                const dmgPct = 100 + talLv * 18 + activeTalIdx * 45;
                leftDrawerHtml = `
                    <div class="w-[270px] sm:w-[315px] h-full bg-[#0B0E17]/95 backdrop-blur-2xl border-r border-white/10 p-4 flex flex-col justify-between shadow-2xl">
                        <div class="space-y-3 overflow-y-auto pr-1">
                            <div class="flex items-start justify-between">
                                <div class="w-7"></div>
                                <div class="text-center space-y-1">
                                    <div class="text-[10px] text-slate-400 font-semibold">${activeTalIdx === 0 ? tr('普通攻擊', 'Normal Attack', '通常攻撃') : tr('戰鬥天賦', 'Combat Talent', '戦闘天賦')}</div>
                                    <div class="w-11 h-11 mx-auto rounded-full border-2 flex items-center justify-center text-white" style="border-color:${theme.accent};background:#141926;">
                                        ${TALENT_ICONS[activeTalIdx % TALENT_ICONS.length]}
                                    </div>
                                    <div class="text-sm font-extrabold text-white">${esc(wd ? wd.pickLang(pickedTal.name) : '')}</div>
                                    <div class="text-xs font-mono font-bold text-[#38BDF8]">Lv.${talLv}</div>
                                </div>
                                <button type="button" id="lzhGcharCloseDetailDrawer" class="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0">${UI_SVG.close}</button>
                            </div>
                            <div class="grid grid-cols-2 p-1 rounded-full bg-[#141926] border border-white/10 text-[11px] font-bold">
                                <button type="button" data-talent-subtab="intro" class="py-1.5 rounded-full cursor-pointer transition ${subTab === 'intro' ? 'bg-[#0A84FF] text-white' : 'text-slate-400 hover:text-white'}">${tr('天賦介紹', 'Info', '説明')}</button>
                                <button type="button" data-talent-subtab="stats" class="py-1.5 rounded-full cursor-pointer transition ${subTab === 'stats' ? 'bg-[#0A84FF] text-white' : 'text-slate-400 hover:text-white'}">${tr('詳細屬性', 'Stats', '詳細')}</button>
                            </div>
                            ${subTab === 'intro'
                                ? `<p class="text-xs text-slate-200 leading-relaxed pt-1">${esc(wd ? wd.pickLang(pickedTal.desc) : '')}</p>`
                                : `<div class="space-y-1.5 text-xs pt-1">
                                    <div class="flex justify-between py-1.5 px-2.5 rounded-lg bg-[#141926]"><span class="text-slate-400">${tr('技能倍率', 'Skill DMG', 'スキル倍率')}</span><span class="font-mono font-bold text-white">${dmgPct}%</span></div>
                                    <div class="flex justify-between py-1.5 px-2.5 rounded-lg bg-white/[0.03]"><span class="text-slate-400">${tr('魔石耐久消耗', 'Stone Cost', '魔石消費')}</span><span class="font-mono font-bold text-sky-300">${activeTalIdx === 0 ? '0%' : '8%'}</span></div>
                                    <div class="flex justify-between py-1.5 px-2.5 rounded-lg bg-[#141926]"><span class="text-slate-400">${tr('重構率加成', 'Recon Bonus', '再構成ボーナス')}</span><span class="font-mono font-bold text-amber-300">+${stats.reconTier * 5}%</span></div>
                                   </div>`}
                        </div>
                    </div>
                `;
            }

            rightContentHtml = `
                <div class="h-full flex flex-col justify-center gap-3 pr-1">
                    ${tals.map((t, idx) => {
                        const talLv = Math.min(10, 1 + Math.floor(stats.level / 10) + (idx === 1 && stats.reconTier >= 5 ? 2 : 0));
                        const active = activeTalIdx === idx;
                        return `
                            <button type="button" data-talent-pick="${idx}"
                                class="group w-full py-1.5 px-3 rounded-full flex items-center justify-end gap-3 transition cursor-pointer ${active ? 'bg-gradient-to-l from-[#0A84FF]/30 via-[#0A84FF]/10 to-transparent' : 'hover:bg-white/10'}">
                                <div class="text-right min-w-0">
                                    <div class="text-xs font-bold text-white truncate">${esc(wd ? wd.pickLang(t.name) : '')}</div>
                                    <div class="text-[11px] font-mono font-bold ${active ? 'text-[#38BDF8]' : 'text-slate-400'}">Lv.${talLv}</div>
                                </div>
                                <span class="w-11 h-11 rounded-full border-2 flex items-center justify-center text-white shrink-0 transition"
                                    style="border-color:${active ? '#0A84FF' : 'rgba(255,255,255,0.22)'};background:#141926;">
                                    ${TALENT_ICONS[idx % TALENT_ICONS.length]}
                                </span>
                            </button>
                        `;
                    }).join('')}
                </div>
            `;
        } else {
            const bday = (prof && wd) ? wd.pickLang(prof.birthday, tr('未知', 'Unknown', '不明')) : tr('未知', 'Unknown', '不明');
            const lore = (prof && wd) ? wd.pickLang(prof.lore, '') : '';
            if (selectedProfileTopic) {
                const topicTitle = selectedProfileTopic === 'class'
                    ? `${tr('職業說明', 'Class', '職業')} · ${wd ? wd.pickLang(classMeta.name) : ''}`
                    : `${charDisplayName} · ${tr('角色檔案', 'Dossier', '資料')}`;
                const topicBody = selectedProfileTopic === 'class'
                    ? `<p class="text-xs text-slate-200 leading-relaxed">${esc(wd ? wd.pickLang(classMeta.summary) : '')}</p>`
                    : `<p class="text-xs text-slate-200 leading-relaxed">${esc(lore || tr('關於此角色的過去仍籠罩在星海迷霧之中。', 'Past shrouded in mystery.', '過去は霧に包まれている。'))}</p>`;
                leftDrawerHtml = `
                    <div class="w-[270px] sm:w-[320px] h-full bg-[#0B0E17]/95 backdrop-blur-2xl border-r border-white/10 p-4 flex flex-col shadow-2xl">
                        <div class="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                            <div class="text-sm font-extrabold text-white">${esc(topicTitle)}</div>
                            <button type="button" id="lzhGcharCloseDetailDrawer" class="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0">${UI_SVG.close}</button>
                        </div>
                        <div class="flex-1 min-h-0 overflow-y-auto pt-3 pr-1">${topicBody}</div>
                    </div>
                `;
            }

            rightContentHtml = `
                <div class="space-y-3 px-1">
                    <div class="grid grid-cols-2 gap-2 text-[11px]">
                        <div class="p-2.5 rounded-xl bg-[#141926] border border-white/10">
                            <div class="text-[10px] text-slate-400">${tr('職業', 'Class', '職業')}</div>
                            <div class="font-bold text-white mt-0.5 truncate">${esc(wd ? wd.pickLang(classMeta.name) : tr('無', 'None', 'なし'))}</div>
                        </div>
                        <div class="p-2.5 rounded-xl bg-[#141926] border border-white/10">
                            <div class="text-[10px] text-slate-400">${tr('生日', 'Birthday', '誕生日')}</div>
                            <div class="font-bold text-white mt-0.5">${esc(bday)}</div>
                        </div>
                        <div class="p-2.5 rounded-xl bg-[#141926] border border-white/10">
                            <div class="text-[10px] text-slate-400">${tr('屬性', 'Element', '属性')}</div>
                            <div class="font-bold text-sky-300 mt-0.5 flex items-center gap-1">${elSvg}<span class="truncate">${esc(elName)}</span></div>
                        </div>
                        <div class="p-2.5 rounded-xl bg-[#141926] border border-white/10">
                            <div class="text-[10px] text-slate-400">${tr('重構率', 'Reconstruction', '再構成率')}</div>
                            <div class="font-bold text-amber-300 mt-0.5">R${stats.reconTier} (${stats.reconPct}%)</div>
                        </div>
                    </div>
                    <div class="space-y-1.5 pt-1">
                        <button type="button" data-profile-topic="class" class="w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between cursor-pointer transition ${selectedProfileTopic === 'class' ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#141926] border-white/10 text-slate-200 hover:bg-white/10'}">
                            <span>${tr('職業法則說明', 'Class Doctrine', '職業法則')}</span><span class="text-[10px] text-slate-400">${tr('展開', 'Read', '詳細')}</span>
                        </button>
                        <button type="button" data-profile-topic="dossier" class="w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between cursor-pointer transition ${selectedProfileTopic === 'dossier' ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#141926] border-white/10 text-slate-200 hover:bg-white/10'}">
                            <span>${tr('角色背景檔案', 'Character Dossier', 'キャラクター資料')}</span><span class="text-[10px] text-slate-400">${tr('展開', 'Read', '詳細')}</span>
                        </button>
                        <button type="button" id="lzhGcharOpenBooksBtn" class="w-full px-3.5 py-2.5 rounded-xl bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 border border-[#0A84FF]/45 text-left text-xs font-bold text-sky-200 flex items-center justify-between cursor-pointer transition">
                            <span class="inline-flex items-center gap-1.5">${UI_SVG.book}<span>${tr('閱讀世界觀寓言書籍圖鑑', 'Open Worldview Book Codex', '世界観寓話・書籍図鑑')}</span></span>
                            <span class="text-[10px]">→</span>
                        </button>
                    </div>
                </div>
            `;
        }

        return `
            <div class="w-full h-full flex flex-col text-white overflow-hidden select-none relative" style="background:${theme.bg};">
                <header class="shrink-0 h-13 px-4 flex items-center justify-between gap-3 bg-[#0B0E17]/70 border-b border-white/10 z-20">
                    <div class="flex items-center gap-2 min-w-0 shrink-0">
                        ${elSvg}
                        <span class="text-xs font-bold text-slate-300">${esc(elName)}</span>
                        <span class="text-white/25">/</span>
                        <span class="text-sm font-extrabold text-white truncate">${esc(charDisplayName)}</span>
                    </div>
                    <div class="flex items-center gap-2 overflow-x-auto py-1 px-2">${avatarStripHtml}</div>
                    <div class="flex items-center gap-2.5 shrink-0">
                        <div class="px-2.5 py-1 rounded-full bg-[#141926] border border-white/10 inline-flex items-center gap-1 text-xs font-mono font-bold text-amber-300">
                            ${UI_SVG.coin}<span>${Number(coins) || 0}</span>
                        </div>
                        <button type="button" id="lzhGcharCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${UI_SVG.close}</button>
                    </div>
                </header>

                <div class="flex-1 min-h-0 relative flex overflow-hidden">
                    <nav class="shrink-0 w-[112px] sm:w-[136px] flex flex-col justify-center gap-1.5 pl-3 pr-2 z-20">
                        ${tabs.map((t) => {
                            const active = t.id === activeTab;
                            return `
                                <button type="button" data-gchar-tab="${t.id}"
                                    class="w-full px-2.5 py-2.5 rounded-r-full text-left text-xs font-bold flex items-center gap-2 transition cursor-pointer ${active ? 'bg-gradient-to-r from-[#0A84FF]/35 to-transparent text-white border-l-2 border-[#0A84FF]' : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'}">
                                    <span style="color:${active ? '#38BDF8' : 'rgba(255,255,255,0.28)'};">${UI_SVG.diamond}</span>
                                    <span class="truncate">${esc(t.label)}</span>
                                </button>
                            `;
                        }).join('')}
                    </nav>
                    ${leftDrawerHtml ? `<div class="shrink-0 h-full z-20">${leftDrawerHtml}</div>` : ''}
                    <div class="flex-1 min-w-0 min-h-0 relative flex items-center justify-center">${centerStageHtml}</div>
                    <aside class="shrink-0 w-[236px] sm:w-[292px] h-full overflow-y-auto px-3 py-3 flex flex-col justify-center z-10">${rightContentHtml}</aside>
                </div>
            </div>
        `;
    }

    /**
     * 全螢幕實機 3D 四人列陣「隊伍配置 (Party Setup)」介面（單一共享 WebGL 舞台＋深曜黑玻璃）
     */
    function renderPartySetupHtml(ctx) {
        const { save, charPool, selectedSlotIdx = 0, showQuickRoster = false } = ctx;
        const wd = MODS.WorldData;
        const ws = MODS.WorldSystems;
        const meta = ws ? ws.getPlayerCardMeta(save) : { numericUid: '800000001' };
        const ownedIds = (Array.isArray(save.ownedChars) ? save.ownedChars : []).filter((id) => charPool.some((c) => c.id === id));
        const rawParty = Array.isArray(save.partyIds) && save.partyIds.length > 0 ? save.partyIds : [save.equippedCharId || ownedIds[0]];
        const partyIds = rawParty.filter((id) => ownedIds.includes(id)).slice(0, 4);
        if (partyIds.length === 0 && ownedIds[0]) partyIds.push(ownedIds[0]);

        const selCharId = partyIds[selectedSlotIdx] || partyIds[0] || '';
        const isSelActive = selCharId && selCharId === save.equippedCharId;

        return `
            <div class="w-full h-full flex flex-col text-white overflow-hidden select-none relative"
                style="background:radial-gradient(ellipse at 50% 34%, #10203E 0%, #0B0E17 62%, #06080F 100%);">
                <!-- 頂部極簡導覽列 -->
                <header class="shrink-0 h-13 px-5 flex items-center justify-between border-b border-white/10 bg-[#0B0E17]/75 z-20">
                    <div class="flex items-center gap-2.5 text-sm font-extrabold text-white">
                        <span class="text-[#38BDF8]">${UI_SVG.party}</span>
                        <span>${tr('隊伍配置', 'Party Setup', 'チーム編成')}</span>
                        <span class="px-2 py-0.5 rounded-full bg-white/10 text-[10.5px] font-mono text-slate-300">${partyIds.length} / 4</span>
                    </div>
                    <button type="button" id="lzhW3dPartyCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${UI_SVG.close}</button>
                </header>

                <!-- 中央全螢幕 3D 四人實機站立舞台 -->
                <div class="flex-1 min-h-0 relative overflow-hidden">
                    <div id="lzhW3dParty3dStage" class="w-full h-full"></div>

                    <!-- 四個站位頂部名稱／等級標籤與透明點擊熱區 -->
                    <div class="absolute inset-x-0 top-4 bottom-20 grid grid-cols-4 gap-2 px-4 sm:px-10 z-10 pointer-events-none">
                        ${[0, 1, 2, 3].map((slotIdx) => {
                            const cid = partyIds[slotIdx] || '';
                            const c = cid ? charPool.find((x) => x.id === cid) : null;
                            const cp = (c && wd) ? wd.getCharacterProfile(c.id) : null;
                            const cName = c ? ((cp && wd) ? wd.pickLang(cp.name, c.name) : c.name) : '';
                            const elId = cp?.elementId || c?.elementId || 'none';
                            const elSvg = (c && wd) ? wd.renderElementSvg(elId, 16) : '';
                            const lv = c ? Math.max(1, Number(save.charLevels?.[c.id]) || 1) : 0;
                            const isSel = slotIdx === selectedSlotIdx;
                            const isOut = c && c.id === save.equippedCharId;
                            return `
                                <button type="button" data-party-slot="${slotIdx}"
                                    class="pointer-events-auto flex flex-col items-center justify-start pt-1 cursor-pointer group focus:outline-none">
                                    ${c ? `
                                        <div class="px-3 py-1.5 rounded-2xl border transition ${isSel ? 'bg-[#0A84FF]/25 border-[#0A84FF] shadow-lg' : 'bg-[#0B0E17]/65 border-white/10 group-hover:border-white/30'}">
                                            <div class="flex items-center justify-center gap-1.5 text-xs font-extrabold text-white">
                                                ${elSvg}<span class="truncate max-w-[92px]">${esc(cName)}</span>
                                            </div>
                                            <div class="text-[10px] font-mono text-center mt-0.5 ${isOut ? 'text-emerald-300 font-bold' : 'text-slate-300'}">
                                                Lv.${lv}${isOut ? ` · ${tr('出戰中', 'Active', '出撃中')}` : ''}
                                            </div>
                                        </div>
                                    ` : `
                                        <div class="mt-2 px-3 py-1.5 rounded-2xl border border-dashed ${isSel ? 'border-[#0A84FF] text-[#38BDF8]' : 'border-white/20 text-slate-500'} bg-[#0B0E17]/40 text-[10.5px] font-bold">
                                            + ${tr(`第 ${slotIdx + 1} 位`, `Slot ${slotIdx + 1}`, `${slotIdx + 1}番枠`)}
                                        </div>
                                    `}
                                </button>
                            `;
                        }).join('')}
                    </div>

                    <!-- 快速編隊抽屜（點擊「快速編隊」後滑出，平時隱藏讓 3D 模型完整展露） -->
                    ${showQuickRoster ? `
                        <div class="absolute inset-x-4 bottom-20 max-w-2xl mx-auto p-4 rounded-3xl bg-[#0B0E17]/95 backdrop-blur-2xl border border-white/15 shadow-2xl z-20 space-y-3">
                            <div class="flex items-center justify-between text-xs font-bold">
                                <span class="text-white">${tr('快速編隊（點擊角色加入或移出隊伍）', 'Quick Setup (Tap to add/remove)', 'クイック編成（タップで追加・解除）')}</span>
                                <button type="button" id="lzhPartyQuickCloseBtn" class="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer">${UI_SVG.close}</button>
                            </div>
                            <div class="flex flex-wrap gap-2">
                                ${ownedIds.map((cid) => {
                                    const c = charPool.find((x) => x.id === cid);
                                    if (!c) return '';
                                    const cp = wd ? wd.getCharacterProfile(cid) : null;
                                    const cName = (cp && wd) ? wd.pickLang(cp.name, c.name) : c.name;
                                    const inParty = partyIds.includes(cid);
                                    return `
                                        <button type="button" data-party-toggle="${esc(cid)}"
                                            class="px-3 py-2 rounded-xl border flex items-center gap-2 text-xs font-bold cursor-pointer transition ${inParty ? 'bg-[#0A84FF]/20 border-[#0A84FF] text-white' : 'bg-[#141926] border-white/10 text-slate-300 hover:bg-white/10'}">
                                            ${cp?.portrait ? `<img src="${esc(cp.portrait)}" class="w-6 h-6 rounded-full object-cover object-top bg-slate-900">` : ''}
                                            <span>${esc(cName)}</span>
                                            <span class="text-[10px] ${inParty ? 'text-sky-300' : 'text-slate-500'}">${inParty ? tr('已在隊伍', 'In Party', '編成中') : tr('+ 加入', '+ Add', '+ 追加')}</span>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    ` : ''}
                </div>

                <!-- 底部操作列（完美對齊參考圖 1 的俐落雙主鈕：快速編隊 ＋ 出戰） -->
                <footer class="shrink-0 h-16 px-5 flex items-center justify-between gap-3 border-t border-white/10 bg-[#0B0E17]/85 z-20">
                    <div class="text-[11px] text-slate-400">
                        <span class="font-mono text-slate-300">UID ${meta.numericUid}</span>
                        <span class="hidden sm:inline"> · ${tr('點選任一 3D 站位或使用快速編隊', 'Select a 3D slot or tap Quick Setup', 'スロット選択またはクイック編成')}</span>
                    </div>
                    <div class="flex items-center gap-2.5">
                        ${selCharId && partyIds.length > 1 ? `
                            <button type="button" data-party-remove="${esc(selCharId)}" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-rose-500/30 text-slate-200 text-xs font-bold cursor-pointer transition">
                                ${tr('移出隊伍', 'Remove', '外す')}
                            </button>
                        ` : ''}
                        <button type="button" id="lzhPartyQuickSetupBtn"
                            class="px-5 py-2.5 rounded-full bg-[#141926] hover:bg-[#1E263B] border border-white/15 text-white text-xs font-extrabold cursor-pointer transition">
                            ${tr('快速編隊', 'Quick Setup', 'クイック編成')}
                        </button>
                        <button type="button" id="lzhPartyDeploySelectedBtn" data-party-deploy="${esc(selCharId)}" ${!selCharId ? 'disabled' : ''}
                            class="px-6 py-2.5 rounded-full text-xs font-extrabold cursor-pointer transition ${isSelActive ? 'bg-emerald-500/25 border border-emerald-400/45 text-emerald-200' : 'bg-[#0A84FF] hover:bg-[#0070E0] text-white shadow-lg'}">
                            ${isSelActive ? tr('出戰中', 'Deployed', '出撃中') : tr('出戰', 'Deploy', '出撃')}
                        </button>
                    </div>
                </footer>
            </div>
        `;
    }

    /**
     * 原創深曜黑全螢幕大世界系統設定頁（控制｜按鍵｜圖像｜音效｜世界與序章）
     */
    function renderSystemSettingsHtml(ctx) {
        const { save, settingsTab, volHtml } = ctx;
        const tab = settingsTab || 'control';
        const cfg = save.worldSettings || {};
        const sensX = Number(cfg.camSensX ?? save.camSensitivity ?? 1.0);
        const sensY = Number(cfg.camSensY ?? save.camSensitivity ?? 1.0);
        const autoRecenter = cfg.autoRecenter !== false;
        const smartCombatCam = cfg.smartCombatCam !== false;
        const defaultCamDist = Number(cfg.defaultCamDist ?? 6.4);
        const quality = save.quality || 'high';

        const navTabs = [
            { id: 'control', label: tr('控制與鏡頭', 'Controls & Camera', '操作・カメラ') },
            { id: 'keys', label: tr('按鍵對照', 'Keybinds', 'キー設定') },
            { id: 'graphics', label: tr('圖像品質', 'Graphics', 'グラフィック') },
            { id: 'audio', label: tr('單字發音音量', 'Pronunciation Audio', '音声設定') },
            { id: 'world', label: tr('世界與序章', 'World & Prologue', '世界・プロローグ') }
        ];

        const pillRow = (label, ctrlHtml) => `
            <div class="px-4 py-3 rounded-2xl bg-[#141926] border border-white/10 text-slate-100 flex items-center justify-between gap-3 text-xs font-bold">
                <span class="truncate">${esc(label)}</span>
                <div class="flex items-center gap-2.5 shrink-0">${ctrlHtml}</div>
            </div>
        `;

        let rightHtml = '';
        if (tab === 'control') {
            rightHtml = `
                <div class="space-y-2.5">
                    <div class="text-xs font-bold text-slate-400 px-1">${tr('鏡頭控制參數', 'Camera Controls', 'カメラ設定')}</div>
                    ${pillRow(tr('鏡頭水平靈敏度', 'Horizontal Sensitivity', 'カメラ水平感度'), `<span id="lzhSetSensXVal" class="font-mono w-9 text-right text-sky-300">${sensX.toFixed(1)}</span><input id="lzhSetSensX" type="range" min="0.4" max="2.4" step="0.1" value="${sensX}" class="w-32 sm:w-44 accent-[#0A84FF] cursor-pointer">`)}
                    ${pillRow(tr('鏡頭垂直靈敏度', 'Vertical Sensitivity', 'カメラ垂直感度'), `<span id="lzhSetSensYVal" class="font-mono w-9 text-right text-sky-300">${sensY.toFixed(1)}</span><input id="lzhSetSensY" type="range" min="0.4" max="2.4" step="0.1" value="${sensY}" class="w-32 sm:w-44 accent-[#0A84FF] cursor-pointer">`)}
                    ${pillRow(tr('鏡頭高度自動回正', 'Auto Camera Recenter', 'カメラ高さ自動補正'), `<button type="button" id="lzhSetAutoRecenter" class="px-3.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${autoRecenter ? 'bg-[#0A84FF] text-white' : 'bg-white/10 text-slate-300'}">${autoRecenter ? tr('打開', 'On', 'オン') : tr('關閉', 'Off', 'オフ')}</button>`)}
                    ${pillRow(tr('戰鬥智能鏡頭', 'Smart Combat Camera', '戦闘スマートカメラ'), `<button type="button" id="lzhSetSmartCam" class="px-3.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${smartCombatCam ? 'bg-[#0A84FF] text-white' : 'bg-white/10 text-slate-300'}">${smartCombatCam ? tr('打開', 'On', 'オン') : tr('關閉', 'Off', 'オフ')}</button>`)}
                    ${pillRow(tr('鏡頭預設距離 (m)', 'Default Camera Distance', 'カメラ標準距離'), `<span id="lzhSetCamDistVal" class="font-mono w-9 text-right text-sky-300">${defaultCamDist.toFixed(1)}</span><input id="lzhSetCamDist" type="range" min="3.0" max="10.5" step="0.5" value="${defaultCamDist}" class="w-32 sm:w-44 accent-[#0A84FF] cursor-pointer">`)}
                </div>
            `;
        } else if (tab === 'keys') {
            const binds = [
                [tr('移動', 'Move', '移動'), 'W / A / S / D'],
                [tr('跳躍', 'Jump', 'ジャンプ'), 'Space'],
                [tr('無敵幀衝刺閃避', 'Dodge / Sprint', '回避・ダッシュ'), 'Shift'],
                [tr('普通攻擊（近戰三連／法器彈幕）', 'Normal Attack', '通常攻撃'), 'J / Click'],
                [tr('元素戰技（消耗魔石）', 'Combat Skill', '戦闘スキル'), 'E'],
                [tr('吸熱修補魔石／換石', 'Heat-Drain Stone Repair', '吸熱魔石修復'), 'R'],
                [tr('開啟世界地圖', 'Open World Map', '世界地図'), 'M'],
                [tr('快速切換隊伍成員', 'Quick Party Switch', 'チーム切替'), '1 / 2 / 3 / 4'],
                [tr('互動（館員／烹飪／考官）', 'Interact', '調べる・会話'), 'F']
            ];
            rightHtml = `
                <div class="space-y-2">
                    <div class="text-xs font-bold text-slate-400 px-1">${tr('鍵盤與觸控操作對照', 'Controls Reference', '操作ガイド')}</div>
                    ${binds.map(([k, v]) => pillRow(k, `<code class="px-2.5 py-0.5 rounded-lg bg-[#0B0E17] border border-white/15 text-sky-300 font-mono text-[11px]">${esc(v)}</code>`)).join('')}
                </div>
            `;
        } else if (tab === 'graphics') {
            rightHtml = `
                <div class="space-y-2.5">
                    <div class="text-xs font-bold text-slate-400 px-1">${tr('畫面品質與幀率平衡', 'Graphics Quality', '画質設定')}</div>
                    ${['ultra', 'high', 'medium', 'low'].map((q) => {
                        const label = q === 'ultra' ? tr('極致 4K（4096 軟陰影＋SMAA＋分塊地貌）', 'Ultra 4K (4096 Shadows + SMAA + Detail)', 'ウルトラ 4K（4096影・SMAA・高精細）')
                            : (q === 'high' ? tr('高畫質（2048 軟陰影＋流暢 60fps）', 'High (2048 Shadows + Smooth 60fps)', '高画質（2048影・60fps）')
                                : (q === 'medium' ? tr('中畫質（均衡省電）', 'Medium (Balanced)', '中画質（バランス）') : tr('低畫質（極致省電）', 'Low (Battery Saver)', '低画質（省電力）')));
                        const active = quality === q;
                        return pillRow(label, `<button type="button" data-w3d-set-quality="${q}" class="px-3.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${active ? 'bg-[#0A84FF] text-white' : 'bg-white/10 text-slate-300'}">${active ? tr('使用中', 'Active', '適用中') : tr('切換', 'Select', '選択')}</button>`);
                    }).join('')}
                </div>
            `;
        } else if (tab === 'audio') {
            rightHtml = `
                <div class="space-y-3">
                    <div class="text-xs font-bold text-slate-400 px-1">${tr('單字發音與環境音量', 'Pronunciation & Audio Volume', '音声設定')}</div>
                    ${volHtml ? `<div class="p-4 rounded-2xl bg-[#141926] border border-white/10">${volHtml}</div>` : ''}
                </div>
            `;
        } else {
            rightHtml = `
                <div class="space-y-2.5">
                    <div class="text-xs font-bold text-slate-400 px-1">${tr('劇情演出重播與防卡死工具', 'Prologue Replay & Stuck Recovery', '演出リプレイ・脱出ツール')}</div>
                    ${pillRow(tr('重播首次轉生序章（保留已鎖定主角）', 'Replay Reincarnation Prologue', '転生プロローグを再鑑賞'), `<button type="button" id="lzhSetReplayPrologueBtn" class="px-3.5 py-1 rounded-full bg-[#0A84FF] text-white text-[11px] font-bold cursor-pointer">${tr('立即重播', 'Replay', '再生')}</button>`)}
                    ${pillRow(tr('預覽天界降魂演出（周圍時間停止）', 'Preview Time-Stop Soul Descent', '時間停止・降魂演出を再生'), `<button type="button" id="lzhSetPreviewDescentBtn" class="px-3.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer">${tr('預覽降魂', 'Preview', '再生')}</button>`)}
                    ${pillRow(tr('地形卡死自動脫困（傳送回新手村廣場）', 'Unstuck — Teleport to Village Plaza', 'スタック脱出（広場へ戻る）'), `<button type="button" id="lzhSetUnstuckBtn" class="px-3.5 py-1 rounded-full bg-amber-600 text-white text-[11px] font-bold cursor-pointer">${tr('立即脫困', 'Unstuck', '脱出')}</button>`)}
                </div>
            `;
        }

        return `
            <div class="w-full h-full flex flex-col text-white overflow-hidden select-none bg-[#0B0E17]/95 backdrop-blur-2xl">
                <header class="shrink-0 h-14 px-5 flex items-center justify-between border-b border-white/10 bg-[#101524]/95">
                    <div class="flex items-center gap-2 text-sm font-extrabold text-white">
                        <span class="text-[#38BDF8]">${UI_SVG.settings}</span><span>${tr('大世界系統設定', 'World Settings', 'システム設定')}</span>
                    </div>
                    <button type="button" id="lzhW3dSysSetCloseBtn" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer">${UI_SVG.close}</button>
                </header>
                <div class="flex-1 min-h-0 grid grid-cols-[135px_1fr] sm:grid-cols-[185px_1fr] gap-4 p-4 overflow-hidden">
                    <nav class="flex flex-col gap-1.5 border-r border-white/10 pr-3">
                        ${navTabs.map((t) => {
                            const active = t.id === tab;
                            return `
                                <button type="button" data-w3d-set-tab="${t.id}"
                                    class="px-3 py-2.5 rounded-xl text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition ${active ? 'bg-[#0A84FF]/20 text-white border-l-2 border-[#0A84FF]' : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'}">
                                    <span>${UI_SVG.diamond}</span><span>${esc(t.label)}</span>
                                </button>
                            `;
                        }).join('')}
                    </nav>
                    <div class="min-h-0 overflow-y-auto pr-1 max-w-2xl">${rightHtml}</div>
                </div>
            </div>
        `;
    }

    MODS.GenshinUI = {
        renderCharacterDetailHtml,
        renderPartySetupHtml,
        mountCharacter3dTurntable,
        mountParty3dStage,
        pauseActiveStage,
        disposeActiveStage,
        renderSystemSettingsHtml
    };
})(typeof window !== 'undefined' ? window : globalThis);

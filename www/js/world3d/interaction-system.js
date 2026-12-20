/**
 * LZHCard v19.0.0 — 全遊戲統一原神式「靠近互動清單 ＋ 實體 3D 掉落物」引擎 (js/world3d/interaction-system.js)
 *
 * 徹底取代所有零散按鈕（包含刪除巨獸胃內的獨立拾取古劍按鈕！）：
 *  1. 任何可拾取道具（未消化之古劍、怪物掉落晶球／金幣／藥水、寶箱、食材）與可互動目標（NPC、傳送錨點、圖書館、烹飪鍋）
 *     一律註冊至同一套 UnifiedInteractionManager。
 *  2. 玩家靠近有效半徑內時，畫面中右側自然浮現原神式深曜黑毛玻璃互動條列（含單色向量 SVG 圖示、[F] 鍵帽徽章與手機一鍵點擊）。
 *  3. 實體 3D 掉落物具備重力彈跳、稀有度垂直光柱、旋轉光環與拾取時的弧線磁吸飛入角色特效！
 *  4. 支援 CSS 90° 強制橫屏且完全隔離鏡頭拖曳事件（data-w3d-no-cam="1"）。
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

    const ICON_SVG = {
        sword: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/></svg>',
        pickup: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        chest: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 12h18"/><path d="M10 12v3h4v-3"/></svg>',
        talk: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
        book: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
        flame: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c2.8 4 6 7 6 11a6 6 0 1 1-12 0c0-3 2-5.5 3.5-7.5.5 2 1.8 2.5 2.5-3.5z"/></svg>',
        crystal: '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 20 9 16 22 8 22 4 9 12 2"/></svg>'
    };

    const RARITY_COLOR = {
        3: { hex: 0x38BDF8, border: 'rgba(56,189,248,0.65)', text: '#BAE6FD', glow: 'rgba(56,189,248,0.35)' },
        4: { hex: 0xC084FC, border: 'rgba(192,132,252,0.72)', text: '#E9D5FF', glow: 'rgba(192,132,252,0.4)' },
        5: { hex: 0xFBBF24, border: 'rgba(251,191,36,0.82)', text: '#FEF08A', glow: 'rgba(251,191,36,0.45)' }
    };

    function playPickupChime(rarity = 3) {
        try {
            const Ctx = global.AudioContext || global.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const now = ctx.currentTime;
            const base = rarity >= 5 ? 880 : (rarity >= 4 ? 740 : 620);
            [base, base * 1.25].forEach((f, idx) => {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(f, now + idx * 0.055);
                g.gain.setValueAtTime(0.055, now + idx * 0.055);
                g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.055 + 0.16);
                osc.connect(g);
                g.connect(ctx.destination);
                osc.start(now + idx * 0.055);
                osc.stop(now + idx * 0.055 + 0.18);
            });
            setTimeout(() => { try { ctx.close(); } catch (_) {} }, 400);
        } catch (_) {}
    }

    function createInteractionManager(opts) {
        const { mountEl, engine, getTerrainHeight = () => 0, onLootToast = null } = opts;
        const { THREE, scene } = engine;
        const isTouch = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

        // 建立原神式右側懸浮互動列表槽位（獨立於操作搖桿與視角拖曳）
        let listEl = mountEl.querySelector('#lzhW3dGenshinInteractList');
        if (!listEl) {
            listEl = document.createElement('div');
            listEl.id = 'lzhW3dGenshinInteractList';
            listEl.setAttribute('data-w3d-no-cam', '1');
            listEl.className = 'hidden absolute z-[24] flex flex-col gap-2 pointer-events-auto select-none';
            listEl.style.cssText = 'right:21%;top:46%;transform:translateY(-50%);max-width:248px;min-width:168px;';
            mountEl.appendChild(listEl);
        }

        const interactables = new Map(); // id -> entry
        const lootDrops = []; // { id, group, mesh, pillar, pos, vel, landed, sucking, suckT, rarity, onCollect }
        let activeList = [];
        let selectedIdx = 0;
        let lastRenderKey = '';

        function register(entry) {
            if (!entry || !entry.id) return;
            interactables.set(entry.id, {
                id: entry.id,
                getPos: entry.getPos,
                radius: Number(entry.radius) || 2.8,
                priority: Number(entry.priority) || 0,
                icon: entry.icon || 'pickup',
                rarity: Number(entry.rarity) || 3,
                label: entry.label || '',
                getLabel: entry.getLabel || null,
                isEnabled: entry.isEnabled || (() => true),
                onInteract: entry.onInteract
            });
        }

        function unregister(id) {
            interactables.delete(id);
        }

        function clearAll() {
            interactables.clear();
            for (const d of lootDrops) {
                if (d.group && d.group.parent) d.group.parent.remove(d.group);
            }
            lootDrops.length = 0;
            activeList = [];
            lastRenderKey = '';
            if (listEl) {
                listEl.classList.add('hidden');
                listEl.innerHTML = '';
            }
        }

        function triggerByIndex(idx) {
            const target = activeList[idx] || activeList[0];
            if (!target || typeof target.onInteract !== 'function') return false;
            target.onInteract(target);
            return true;
        }

        function triggerPrimary() {
            return triggerByIndex(selectedIdx);
        }

        function cycleSelection(delta) {
            if (activeList.length <= 1) return;
            selectedIdx = (selectedIdx + delta + activeList.length) % activeList.length;
            lastRenderKey = '';
        }

        /**
         * 生成實體 3D 掉落物（從怪物死亡點以拋物線彈跳落地＋垂直光柱，並自動註冊進統一靠近拾取清單！）
         */
        function spawnLootDrop(spec) {
            const id = 'loot_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
            const rarity = Number(spec.rarity) || 3;
            const rStyle = RARITY_COLOR[rarity] || RARITY_COLOR[3];
            const group = new THREE.Group();

            // 垂直稀有度光柱（原神標誌性掉落物指引光柱）
            const pillarMat = new THREE.MeshBasicMaterial({
                color: rStyle.hex,
                transparent: true,
                opacity: 0.42,
                side: THREE.DoubleSide,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            });
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 2.35, 10, 1, true), pillarMat);
            pillar.position.y = 1.18;
            const groundRing = new THREE.Mesh(
                new THREE.RingGeometry(0.22, 0.36, 20),
                new THREE.MeshBasicMaterial({ color: rStyle.hex, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
            );
            groundRing.rotation.x = -Math.PI / 2;
            groundRing.position.y = 0.04;

            const visualHolder = new THREE.Group();
            visualHolder.position.y = 0.38;
            // 先放發光晶體佔位，若 GLB 載入成功立即替換為高精度 3D 道具模型
            const fallbackOrb = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.22, 0),
                new THREE.MeshStandardMaterial({ color: rStyle.hex, emissive: rStyle.hex, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.4 })
            );
            visualHolder.add(fallbackOrb);
            group.add(pillar, groundRing, visualHolder);

            const glbMap = {
                crystal: 'assets-3d/props/loot_crystal.glb',
                coin: 'assets-3d/props/loot_coin.glb',
                potion: 'assets-3d/props/loot_potion.glb',
                sword: 'assets-3d/props/ancient_sword.glb'
            };
            const glbUrl = spec.glb || glbMap[spec.kind || 'crystal'];
            if (glbUrl && engine && typeof engine.loadGlbCached === 'function') {
                engine.loadGlbCached(glbUrl).then((res) => {
                    if (!res || !res.scene || !group.parent) return;
                    const obj = res.scene;
                    obj.updateMatrixWorld(true);
                    const b = new THREE.Box3().setFromObject(obj);
                    const sz = new THREE.Vector3();
                    b.getSize(sz);
                    const maxD = Math.max(0.01, sz.x, sz.y, sz.z);
                    obj.scale.multiplyScalar((spec.targetSize || 0.56) / maxD);
                    obj.updateMatrixWorld(true);
                    const b2 = new THREE.Box3().setFromObject(obj);
                    const c2 = new THREE.Vector3();
                    b2.getCenter(c2);
                    obj.position.sub(c2);
                    visualHolder.remove(fallbackOrb);
                    visualHolder.add(obj);
                }).catch(() => {});
            }

            const startX = Number(spec.x) || 0;
            const startZ = Number(spec.z) || 0;
            const groundY = getTerrainHeight(startX, startZ);
            const startY = Math.max(groundY + 0.65, Number(spec.y) || (groundY + 0.85));
            group.position.set(startX, startY, startZ);
            (spec.parentGroup || scene).add(group);

            const ang = Math.random() * Math.PI * 2;
            const spd = spec.staticPlacement ? 0 : (1.8 + Math.random() * 1.9);
            const drop = {
                id,
                group,
                visualHolder,
                pillar,
                vel: new THREE.Vector3(Math.cos(ang) * spd, spec.staticPlacement ? 0 : (4.2 + Math.random() * 1.5), Math.sin(ang) * spd),
                landed: Boolean(spec.staticPlacement),
                sucking: false,
                suckT: 0,
                rarity,
                label: spec.label || tr('星界結晶', 'Astral Crystal', '星界結晶'),
                onCollect: spec.onCollect
            };
            lootDrops.push(drop);

            register({
                id,
                getPos: () => drop.group.position,
                radius: Number(spec.radius) || 2.8,
                priority: 10 + rarity,
                icon: spec.icon || 'pickup',
                rarity,
                label: drop.label,
                isEnabled: () => !drop.sucking && Boolean(drop.group.parent),
                onInteract: () => {
                    if (drop.sucking) return;
                    drop.sucking = true;
                    drop.suckT = 0;
                    drop.pillar.visible = false;
                    unregister(id);
                    playPickupChime(rarity);
                    if (typeof drop.onCollect === 'function') drop.onCollect();
                    if (typeof onLootToast === 'function') onLootToast(drop.label, rarity);
                }
            });

            return drop;
        }

        function update(dt, playerPos, sec) {
            // 1. 更新所有實體 3D 掉落物物理彈跳、自轉與拾取磁吸
            for (let i = lootDrops.length - 1; i >= 0; i--) {
                const d = lootDrops[i];
                if (!d.group.parent) {
                    lootDrops.splice(i, 1);
                    continue;
                }
                if (d.sucking) {
                    d.suckT += dt * 4.6;
                    if (playerPos) {
                        const target = new THREE.Vector3(playerPos.x, playerPos.y + 1.05, playerPos.z);
                        d.group.position.lerp(target, Math.min(1, dt * 14));
                        d.group.scale.setScalar(Math.max(0.05, 1 - d.suckT));
                    }
                    if (d.suckT >= 1) {
                        if (d.group.parent) d.group.parent.remove(d.group);
                        lootDrops.splice(i, 1);
                    }
                    continue;
                }
                if (!d.landed) {
                    d.vel.y -= 15.5 * dt;
                    d.group.position.addScaledVector(d.vel, dt);
                    const gy = getTerrainHeight(d.group.position.x, d.group.position.z);
                    if (d.group.position.y <= gy) {
                        d.group.position.y = gy;
                        if (Math.abs(d.vel.y) > 1.8) {
                            d.vel.y = -d.vel.y * 0.36;
                            d.vel.x *= 0.55;
                            d.vel.z *= 0.55;
                        } else {
                            d.landed = true;
                            d.vel.set(0, 0, 0);
                        }
                    }
                }
                d.visualHolder.rotation.y = sec * 2.2 + i;
                d.visualHolder.position.y = 0.38 + Math.sin(sec * 3.2 + i) * 0.07;
            }

            // 2. 掃描玩家身邊所有已註冊的可互動項目並排序
            if (!playerPos) return;
            const nearby = [];
            for (const entry of interactables.values()) {
                if (!entry.isEnabled()) continue;
                const pos = typeof entry.getPos === 'function' ? entry.getPos() : null;
                if (!pos) continue;
                const dist = Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z);
                const dy = Math.abs((playerPos.y || 0) - (pos.y || 0));
                if (dist <= entry.radius && dy <= 3.2) {
                    nearby.push({ entry, dist });
                }
            }
            nearby.sort((a, b) => (b.entry.priority - a.entry.priority) || (a.dist - b.dist));
            activeList = nearby.slice(0, 4).map((x) => x.entry);
            if (selectedIdx >= activeList.length) selectedIdx = 0;

            const renderKey = activeList.map((e, i) => `${e.id}:${i === selectedIdx ? 1 : 0}:${typeof e.getLabel === 'function' ? e.getLabel() : e.label}`).join('|');
            if (renderKey === lastRenderKey) return;
            lastRenderKey = renderKey;

            if (activeList.length === 0) {
                listEl.classList.add('hidden');
                listEl.innerHTML = '';
                return;
            }

            listEl.classList.remove('hidden');
            listEl.innerHTML = activeList.map((entry, idx) => {
                const isSel = idx === selectedIdx;
                const rStyle = RARITY_COLOR[entry.rarity] || RARITY_COLOR[3];
                const label = typeof entry.getLabel === 'function' ? entry.getLabel() : entry.label;
                const icon = ICON_SVG[entry.icon] || ICON_SVG.pickup;
                return `
                    <button type="button" data-w3d-interact-idx="${idx}" data-w3d-no-cam="1"
                        class="group flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-left transition-all duration-150 cursor-pointer active:scale-95 shadow-xl"
                        style="background:${isSel ? 'rgba(10,18,36,0.92)' : 'rgba(11,14,23,0.74)'};backdrop-filter:blur(14px);border:1px solid ${isSel ? rStyle.border : 'rgba(255,255,255,0.16)'};box-shadow:${isSel ? `0 0 18px ${rStyle.glow}, 0 6px 18px rgba(0,0,0,0.45)` : '0 4px 12px rgba(0,0,0,0.35)'};">
                        ${(!isTouch && isSel) ? '<span class="w-5 h-5 rounded-md bg-white text-slate-950 font-mono text-[11px] font-black flex items-center justify-center shrink-0 shadow">F</span>' : ''}
                        <span style="color:${rStyle.text};">${icon}</span>
                        <span class="text-xs font-bold text-white tracking-wide truncate">${label}</span>
                    </button>
                `;
            }).join('');

            listEl.querySelectorAll('[data-w3d-interact-idx]').forEach((btn) => {
                btn.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                });
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const idx = Number(btn.getAttribute('data-w3d-interact-idx')) || 0;
                    triggerByIndex(idx);
                });
            });
        }

        function dispose() {
            clearAll();
            if (listEl && listEl.parentElement) listEl.remove();
        }

        return {
            register,
            unregister,
            clearAll,
            spawnLootDrop,
            triggerPrimary,
            cycleSelection,
            update,
            getActiveCount: () => activeList.length,
            dispose
        };
    }

    MODS.InteractionSystem = {
        createInteractionManager
    };
})(typeof window !== 'undefined' ? window : globalThis);

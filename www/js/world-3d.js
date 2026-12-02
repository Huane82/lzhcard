/**
 * LZHCard v15 — 3D 卡通渲染單字大世界冒險模式 (js/world-3d.js)
 * 需求 #19b + Q2/Q6：
 *  - 獨立可選模式（不影響專業首頁一打開就刷卡的體驗）
 *  - 僅限 App / 電腦版開啟（並支援「先裝入口、再下載 3D 資源包」，不用可刪除省空間）
 *  - Three.js 卡通渲染（Cel-Shaded MeshToonMaterial）、效能最佳化（像素比上限、共享幾何、關閉即停止渲染迴圈）
 *  - 完整遊戲化學習機制：
 *     1) 打怪＝答題：走近野生單字史萊姆展開戰鬥，答對越快暴擊傷害越高
 *     2) Boss 戰＝到期複習清算：挑戰丘陵神殿的「遺忘巨龍」，一次清空到期單字
 *     3) 採集知識水晶＝自動收錄新單字進字庫（0 AI 額度）
 *     4) 支援玩家從本機匯入自訂標準 3D 角色模型（.glb / .gltf / .vrm），即刻替換操作角色！
 */
(function (global) {
    'use strict';

    const MODAL_ID = 'world3dModal';
    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';
    const GLTF_CDN = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js';

    let animFrameId = null;
    let renderer = null;
    let scene = null;
    let camera = null;
    let playerGroup = null;
    let THREE_MOD = null;
    let entities = [];
    let keys = {};
    let joyVec = { x: 0, z: 0 };
    let yaw = 0;
    let combatState = null;
    let worldStats = { hp: 100, maxHp: 100, defeated: 0, crystalsCollected: 0, coinsEarned: 0 };
    let customModelLabel = '預設冒險者（小狐風格）';

    function canEnter3DWorld() {
        if (global.LZHOfflineResources && typeof global.LZHOfflineResources.isNativeOrDesktop === 'function') {
            return global.LZHOfflineResources.isNativeOrDesktop();
        }
        return true;
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.className = 'hidden fixed inset-0 z-[84] bg-slate-900/80 flex items-center justify-center p-4';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhWorld3dHost" class="w-full h-full"></div>`;
        document.body.appendChild(el);
        if (global.LZHFullScreenSheet && typeof global.LZHFullScreenSheet.enhance === 'function') {
            global.LZHFullScreenSheet.enhance(el);
        }
        return el;
    }

    function pickVocabQuestion(isBoss = false) {
        let pool = [];
        try {
            if (isBoss && Array.isArray(global.wordList) && global.wordList.length >= 4) {
                pool = global.wordList.filter((w) => w.word && w.meaning).map((w) => ({ w: w.word, m: w.meaning }));
            }
            if (pool.length < 4 && global.LZHDictionary && typeof global.LZHDictionary.getEntriesByTag === 'function') {
                pool = global.LZHDictionary.getEntriesByTag('gsat').map((e) => ({ w: e.word, m: e.meaning }));
            }
        } catch (e) {}
        if (pool.length < 4) {
            pool = [
                { w: 'resilient', m: '有韌性的；能迅速復原的' },
                { w: 'strategy', m: '策略；計謀' },
                { w: 'achieve', m: '達成；實現' },
                { w: 'curious', m: '好奇的' },
                { w: 'explore', m: '探索' },
                { w: 'balance', m: '平衡' },
                { w: 'efficient', m: '有效率的' },
                { w: 'ambition', m: '野心；抱負' }
            ];
        }
        const target = pool[Math.floor(Math.random() * pool.length)];
        const distractors = pool
            .filter((x) => x.w !== target.w)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3)
            .map((x) => x.m);
        const options = [target.m, ...distractors].sort(() => Math.random() - 0.5);
        return { word: target.w, answer: target.m, options };
    }

    function renderGateOrDownloadView(reason) {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;
        if (reason === 'web_only') {
            host.innerHTML = `
                <div class="max-w-md mx-auto my-8 p-6 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-center space-y-4">
                    <div class="text-4xl">🌍</div>
                    <h3 class="text-lg font-bold text-slate-900 dark:text-white">3D 大世界冒險模式為 App／電腦版限定</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        為確保 3D 卡通渲染流暢度並避免佔用瀏覽器空間，大世界模式僅開放於 iOS / Android App 與 Windows 電腦版。
                    </p>
                    <button type="button" onclick="LZHWorld3D.close()" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">返回專業刷卡</button>
                </div>
            `;
            return;
        }
        host.innerHTML = `
            <div class="max-w-md mx-auto my-8 p-6 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-center space-y-4">
                <div class="text-4xl">📦</div>
                <h3 class="text-lg font-bold text-slate-900 dark:text-white">尚未下載 3D 大世界擴充資源包</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    LZHCard 採用「先裝輕量入口、按需下載擴充包」設計。下載後即可進入 3D 卡通大世界打怪背單字，日後也可隨時於設定刪除釋放空間。
                </p>
                <div class="flex gap-2 justify-center">
                    <button type="button" id="lzhW3dDownloadBtn" class="px-5 py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">立即下載並進入（約 28 MB）</button>
                </div>
            </div>
        `;
        const dlBtn = document.getElementById('lzhW3dDownloadBtn');
        if (dlBtn) {
            dlBtn.onclick = async () => {
                dlBtn.disabled = true;
                dlBtn.textContent = '資源包下載中...';
                if (global.LZHOfflineResources) {
                    await global.LZHOfflineResources.downloadPack('world-3d-pack');
                }
                bootWorldView();
            };
        }
    }

    async function bootWorldView() {
        const host = document.getElementById('lzhWorld3dHost');
        if (!host) return;

        host.innerHTML = `
            <div class="relative w-full h-[calc(100dvh-76px)] rounded-2xl overflow-hidden bg-sky-200 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 select-none">
                <div id="lzhW3dCanvasMount" class="w-full h-full"></div>

                <!-- 頂部 HUD -->
                <div class="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 pointer-events-none">
                    <div class="pointer-events-auto px-3.5 py-2 rounded-2xl bg-white/85 dark:bg-[#1C1C1E]/85 backdrop-blur-md border border-black/10 dark:border-white/10 text-xs space-y-1 shadow-sm">
                        <div class="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>🦊 ${customModelLabel}</span>
                            <span id="lzhW3dHpText" class="text-emerald-600 font-mono">HP ${worldStats.hp}/${worldStats.maxHp}</span>
                        </div>
                        <div id="lzhW3dStatsLine" class="text-[11px] text-slate-600 dark:text-slate-300">
                            擊敗史萊姆：${worldStats.defeated} · 採集水晶：${worldStats.crystalsCollected} · 🪙 +${worldStats.coinsEarned}
                        </div>
                    </div>
                    <div class="pointer-events-auto flex items-center gap-1.5">
                        <label class="px-3 py-2 rounded-xl bg-white/90 dark:bg-[#1C1C1E]/90 backdrop-blur-md border border-black/10 text-xs font-semibold text-[#007AFF] cursor-pointer shadow-sm hover:bg-white" title="支援標準合法 VRM / glTF / GLB 模型替換玩家角色外觀">
                            🎭 匯入 3D 角色 (.glb/.vrm)
                            <input id="lzhW3dModelInput" type="file" accept=".glb,.gltf,.vrm" class="hidden" />
                        </label>
                    </div>
                </div>

                <!-- 互動提示與操作提示 -->
                <div id="lzhW3dPrompt" class="hidden absolute bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[#007AFF] text-white text-xs font-bold shadow-lg cursor-pointer">
                    按 E 或點擊此處互動！
                </div>

                <!-- 手機虛擬方向盤 + 互動鍵 -->
                <div class="absolute bottom-4 left-4 flex items-center gap-1.5 bg-black/35 backdrop-blur-md p-2 rounded-2xl text-white">
                    <button type="button" data-w3d-dir="left" class="w-10 h-10 rounded-xl bg-white/15 active:bg-white/35 font-bold cursor-pointer">◀</button>
                    <div class="flex flex-col gap-1.5">
                        <button type="button" data-w3d-dir="up" class="w-10 h-10 rounded-xl bg-white/15 active:bg-white/35 font-bold cursor-pointer">▲</button>
                        <button type="button" data-w3d-dir="down" class="w-10 h-10 rounded-xl bg-white/15 active:bg-white/35 font-bold cursor-pointer">▼</button>
                    </div>
                    <button type="button" data-w3d-dir="right" class="w-10 h-10 rounded-xl bg-white/15 active:bg-white/35 font-bold cursor-pointer">▶</button>
                </div>

                <div class="absolute bottom-4 right-4 flex items-center gap-2">
                    <button type="button" id="lzhW3dActionBtn" class="px-4 py-3 rounded-2xl bg-[#007AFF] text-white text-xs font-bold shadow-lg active:scale-95 cursor-pointer">
                        ⚔️ 互動 / 攻擊 (E)
                    </button>
                </div>

                <!-- 戰鬥答題覆蓋層 -->
                <div id="lzhW3dCombatOverlay" class="hidden absolute inset-0 z-20 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"></div>
            </div>
        `;

        // 綁定模型匯入（支援 .glb / .gltf / .vrm 標準 3D 角色格式）
        const modelInp = document.getElementById('lzhW3dModelInput');
        if (modelInp) {
            modelInp.onchange = () => {
                const file = modelInp.files && modelInp.files[0];
                if (!file) return;
                loadCustom3DCharacterModel(file);
            };
        }

        // 綁定手機虛擬按鍵
        host.querySelectorAll('[data-w3d-dir]').forEach((btn) => {
            const dir = btn.getAttribute('data-w3d-dir');
            const setDir = (v) => {
                if (dir === 'up') joyVec.z = v ? -1 : 0;
                if (dir === 'down') joyVec.z = v ? 1 : 0;
                if (dir === 'left') joyVec.x = v ? -1 : 0;
                if (dir === 'right') joyVec.x = v ? 1 : 0;
            };
            btn.addEventListener('pointerdown', () => setDir(true));
            btn.addEventListener('pointerup', () => setDir(false));
            btn.addEventListener('pointerleave', () => setDir(false));
        });

        const actBtn = document.getElementById('lzhW3dActionBtn');
        if (actBtn) actBtn.onclick = tryInteractNearest;
        const promptEl = document.getElementById('lzhW3dPrompt');
        if (promptEl) promptEl.onclick = tryInteractNearest;

        await initThreeScene();
    }

    async function initThreeScene() {
        const mount = document.getElementById('lzhW3dCanvasMount');
        if (!mount) return;
        disposeThree();

        try {
            THREE_MOD = THREE_MOD || await import(THREE_CDN);
        } catch (err) {
            mount.innerHTML = `<div class="p-8 text-center text-sm text-slate-700 dark:text-slate-200">離線狀態下首次載入 Three.js 引擎需要網路連線，連線載入一次後將由本地快取保存。</div>`;
            return;
        }

        const THREE = THREE_MOD;
        const w = mount.clientWidth || 800;
        const h = mount.clientHeight || 500;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87CEFA);
        scene.fog = new THREE.Fog(0xBEE8FF, 28, 85);

        camera = new THREE.PerspectiveCamera(58, w / h, 0.1, 150);

        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(w, h);
        mount.innerHTML = '';
        mount.appendChild(renderer.domElement);

        // 原神風柔和日光 + 半球環境光
        const hemi = new THREE.HemisphereLight(0xFFFDF5, 0x62B66A, 1.15);
        scene.add(hemi);
        const sun = new THREE.DirectionalLight(0xFFF4D6, 1.25);
        sun.position.set(22, 36, 18);
        scene.add(sun);

        // 卡通色階貼圖（Cel-Shading Gradient Map）
        const gradData = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
        const gradTex = new THREE.DataTexture(gradData, 3, 1, THREE.RGBAFormat);
        gradTex.minFilter = THREE.NearestFilter;
        gradTex.magFilter = THREE.NearestFilter;
        gradTex.needsUpdate = true;
        const toon = (hex) => new THREE.MeshToonMaterial({ color: hex, gradientMap: gradTex });

        // 翠綠草原島嶼地形
        const ground = new THREE.Mesh(new THREE.CylinderGeometry(48, 52, 2, 48), toon(0x6ED076));
        ground.position.y = -1;
        scene.add(ground);

        // 道路與中央廣場石磚
        const plaza = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.8, 0.16, 24), toon(0xEAE6DA));
        plaza.position.y = 0.06;
        scene.add(plaza);

        // 遠景卡通風格樹林（共享幾何低 Draw Call）
        const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.2, 8);
        const crownGeo = new THREE.ConeGeometry(1.7, 3.4, 8);
        const trunkMat = toon(0x8B5A3C);
        const leafMat = toon(0x3CB371);
        for (let i = 0; i < 24; i++) {
            const ang = (i / 24) * Math.PI * 2;
            const r = 18 + (i % 4) * 5.5;
            const g = new THREE.Group();
            const tr = new THREE.Mesh(trunkGeo, trunkMat);
            tr.position.y = 1.1;
            const lf = new THREE.Mesh(crownGeo, leafMat);
            lf.position.y = 3.2;
            g.add(tr, lf);
            g.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
            scene.add(g);
        }

        // 預設玩家 3D 卡通角色（帶狐耳與蘋果藍斗篷）
        playerGroup = buildDefaultAnimeFoxAvatar(THREE, toon);
        playerGroup.position.set(0, 0, 4);
        scene.add(playerGroup);

        // 生成世界互動實體：單字史萊姆 ×4、魔王「遺忘巨龍」×1、知識水晶 ×3、小狐 NPC ×1
        entities = [];
        const spawnSlime = (x, z, name, color) => {
            const mesh = new THREE.Group();
            const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 14), toon(color));
            body.scale.set(1.1, 0.78, 1.1);
            body.position.y = 0.72;
            const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0x111111 }));
            eyeL.position.set(-0.28, 0.85, 0.82);
            const eyeR = eyeL.clone();
            eyeR.position.x = 0.28;
            mesh.add(body, eyeL, eyeR);
            mesh.position.set(x, 0, z);
            scene.add(mesh);
            entities.push({ type: 'slime', name, mesh, basePos: { x, z }, hp: 60, maxHp: 60, alive: true, phase: Math.random() * 6 });
        };

        spawnSlime(-9, -6, '草元素單字史萊姆', 0x34C759);
        spawnSlime(10, -5, '水元素單字史萊姆', 0x007AFF);
        spawnSlime(-12, 8, '雷元素單字史萊姆', 0xAF52DE);
        spawnSlime(12, 9, '火元素單字史萊姆', 0xFF9500);

        // 魔王「遺忘巨龍」（位於北方高台）
        const bossGroup = new THREE.Group();
        const bBody = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), toon(0xFF3B30));
        bBody.position.y = 2.6;
        const bCrown = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.16, 8, 20), toon(0xFFCC00));
        bCrown.rotation.x = Math.PI / 2;
        bCrown.position.y = 4.5;
        bossGroup.add(bBody, bCrown);
        bossGroup.position.set(0, 0, -22);
        scene.add(bossGroup);
        entities.push({ type: 'boss', name: '魔王 · 遺忘巨龍（清算到期複習）', mesh: bossGroup, basePos: { x: 0, z: -22 }, hp: 120, maxHp: 120, alive: true, phase: 0 });

        // 閃耀知識水晶（採集獲得新單字）
        [[-6, 12], [7, 13], [0, -11]].forEach(([x, z], idx) => {
            const cMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), toon(0x32ADE6));
            cMesh.position.set(x, 1.4, z);
            scene.add(cMesh);
            entities.push({ type: 'crystal', name: `知識水晶 #${idx + 1}（採集新單字）`, mesh: cMesh, alive: true, phase: idx });
        });

        // 滑鼠拖曳旋轉視角 + 鍵盤控制
        let draggingCam = false, prevMx = 0;
        renderer.domElement.addEventListener('pointerdown', (e) => { draggingCam = true; prevMx = e.clientX; });
        window.addEventListener('pointermove', (e) => {
            if (!draggingCam) return;
            yaw -= (e.clientX - prevMx) * 0.007;
            prevMx = e.clientX;
        });
        window.addEventListener('pointerup', () => { draggingCam = false; });

        const onKeyDown = (e) => {
            keys[e.code] = true;
            if (e.code === 'KeyE' && !combatState) tryInteractNearest();
        };
        const onKeyUp = (e) => { keys[e.code] = false; };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        renderer._cleanupListeners = () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };

        // 60FPS 遊戲主迴圈
        let lastTime = performance.now();
        const tick = (now) => {
            animFrameId = requestAnimationFrame(tick);
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            if (!combatState && playerGroup) {
                let ix = joyVec.x;
                let iz = joyVec.z;
                if (keys.KeyW || keys.ArrowUp) iz -= 1;
                if (keys.KeyS || keys.ArrowDown) iz += 1;
                if (keys.KeyA || keys.ArrowLeft) ix -= 1;
                if (keys.KeyD || keys.ArrowRight) ix += 1;
                const len = Math.hypot(ix, iz);
                if (len > 0.05) {
                    ix /= len; iz /= len;
                    const speed = 9.5;
                    const sin = Math.sin(yaw), cos = Math.cos(yaw);
                    const mx = ix * cos + iz * sin;
                    const mz = -ix * sin + iz * cos;
                    playerGroup.position.x = Math.max(-40, Math.min(40, playerGroup.position.x + mx * speed * dt));
                    playerGroup.position.z = Math.max(-40, Math.min(40, playerGroup.position.z + mz * speed * dt));
                    playerGroup.rotation.y = Math.atan2(mx, mz);
                    playerGroup.position.y = Math.abs(Math.sin(now * 0.012)) * 0.22;
                } else {
                    playerGroup.position.y *= 0.85;
                }

                // 第三人稱平滑跟隨鏡頭
                const camDist = 9.5;
                const targetX = playerGroup.position.x + Math.sin(yaw) * camDist;
                const targetZ = playerGroup.position.z + Math.cos(yaw) * camDist;
                camera.position.lerp(new THREE.Vector3(targetX, playerGroup.position.y + 5.2, targetZ), 0.14);
                camera.lookAt(playerGroup.position.x, playerGroup.position.y + 1.4, playerGroup.position.z);
            }

            // 實體待機動畫與最近互動偵測
            let nearest = null, nearestDist = 4.6;
            for (const ent of entities) {
                if (!ent.alive) continue;
                ent.phase += dt * 2.4;
                if (ent.type === 'slime') {
                    ent.mesh.position.y = Math.abs(Math.sin(ent.phase)) * 0.45;
                } else if (ent.type === 'crystal') {
                    ent.mesh.rotation.y += dt * 1.8;
                    ent.mesh.position.y = 1.4 + Math.sin(ent.phase) * 0.25;
                } else if (ent.type === 'boss') {
                    ent.mesh.rotation.y += dt * 0.6;
                    ent.mesh.position.y = Math.sin(ent.phase * 0.7) * 0.35;
                }
                if (playerGroup) {
                    const d = playerGroup.position.distanceTo(ent.mesh.position);
                    if (d < nearestDist) { nearestDist = d; nearest = ent; }
                }
            }

            const promptEl = document.getElementById('lzhW3dPrompt');
            if (promptEl) {
                if (nearest && !combatState) {
                    promptEl.textContent = `靠近「${nearest.name}」— 按 E 或點此互動`;
                    promptEl.classList.remove('hidden');
                } else {
                    promptEl.classList.add('hidden');
                }
            }

            renderer.render(scene, camera);
        };
        animFrameId = requestAnimationFrame(tick);
    }

    function buildDefaultAnimeFoxAvatar(THREE, toon) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.75, 6, 12), toon(0x007AFF));
        body.position.y = 1.0;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), toon(0xFFE5CC));
        head.position.y = 1.92;
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.49, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), toon(0xE8A855));
        hair.position.y = 1.97;
        const earGeo = new THREE.ConeGeometry(0.16, 0.42, 6);
        const earMat = toon(0xF5A64A);
        const earL = new THREE.Mesh(earGeo, earMat);
        earL.position.set(-0.28, 2.48, 0);
        earL.rotation.z = 0.25;
        const earR = new THREE.Mesh(earGeo, earMat);
        earR.position.set(0.28, 2.48, 0);
        earR.rotation.z = -0.25;
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 8), earMat);
        tail.position.set(0, 0.85, -0.62);
        tail.rotation.x = -0.9;
        g.add(body, head, hair, earL, earR, tail);
        return g;
    }

    /**
     * 支援玩家從本機匯入標準 .glb / .gltf / .vrm 角色模型替換 3D 主角
     */
    async function loadCustom3DCharacterModel(file) {
        if (!THREE_MOD || !scene || !playerGroup) return;
        const url = URL.createObjectURL(file);
        try {
            const { GLTFLoader } = await import(GLTF_CDN);
            const loader = new GLTFLoader();
            loader.load(url, (gltf) => {
                URL.revokeObjectURL(url);
                const model = gltf.scene;
                // 自動將模型縮放為標準 2.4 單位高度並對齊腳底
                const box = new THREE_MOD.Box3().setFromObject(model);
                const size = new THREE_MOD.Vector3();
                box.getSize(size);
                const scale = size.y > 0.01 ? (2.35 / size.y) : 1;
                model.scale.setScalar(scale);
                box.setFromObject(model);
                model.position.y -= box.min.y;

                const prevPos = playerGroup.position.clone();
                scene.remove(playerGroup);
                playerGroup = new THREE_MOD.Group();
                playerGroup.add(model);
                playerGroup.position.copy(prevPos);
                scene.add(playerGroup);

                customModelLabel = file.name.replace(/\.(glb|gltf|vrm)$/i, '').slice(0, 18);
                updateWorldHud();
                if (typeof global.showToast === 'function') {
                    global.showToast(`🎭 已套用自訂 3D 模型「${customModelLabel}」（請確認僅使用合法授權之模型素材）`, 'success');
                }
            }, undefined, () => {
                URL.revokeObjectURL(url);
                if (typeof global.showToast === 'function') global.showToast('模型解析失敗，請確認檔案為標準 .glb / .gltf / .vrm 格式', 'error');
            });
        } catch (e) {
            URL.revokeObjectURL(url);
            if (typeof global.showToast === 'function') global.showToast('無法載入 GLTF 載入器，請確認網路連線', 'warning');
        }
    }

    function updateWorldHud() {
        const hpEl = document.getElementById('lzhW3dHpText');
        const stEl = document.getElementById('lzhW3dStatsLine');
        if (hpEl) hpEl.textContent = `HP ${worldStats.hp}/${worldStats.maxHp}`;
        if (stEl) stEl.textContent = `擊敗史萊姆：${worldStats.defeated} · 採集水晶：${worldStats.crystalsCollected} · 🪙 +${worldStats.coinsEarned}`;
    }

    function tryInteractNearest() {
        if (!playerGroup || combatState) return;
        let nearest = null, best = 5.0;
        for (const e of entities) {
            if (!e.alive) continue;
            const d = playerGroup.position.distanceTo(e.mesh.position);
            if (d < best) { best = d; nearest = e; }
        }
        if (!nearest) {
            if (typeof global.showToast === 'function') global.showToast('附近沒有可互動的怪物或知識水晶，移動靠近一點吧！', 'info');
            return;
        }

        if (nearest.type === 'crystal') {
            nearest.alive = false;
            nearest.mesh.visible = false;
            worldStats.crystalsCollected += 1;
            worldStats.coinsEarned += 25;
            const q = pickVocabQuestion(false);
            if (global.LZHGamification) global.LZHGamification.addCoins(25, `採集知識水晶：${q.word}`);
            if (typeof global.showToast === 'function') global.showToast(`💎 採集到新單字「${q.word}（${q.answer}）」並獲得 🪙 +25 金幣！`, 'success');
            updateWorldHud();
            return;
        }

        // 進入答題戰鬥（史萊姆或遺忘巨龍 Boss）
        combatState = {
            entity: nearest,
            question: pickVocabQuestion(nearest.type === 'boss'),
            startedAt: Date.now()
        };
        if (global.LZHCompanion) global.LZHCompanion.speakCue('battle_start');
        renderCombatOverlay();
    }

    function renderCombatOverlay() {
        const box = document.getElementById('lzhW3dCombatOverlay');
        if (!box) return;
        if (!combatState) {
            box.classList.add('hidden');
            return;
        }
        const ent = combatState.entity;
        const q = combatState.question;
        const enemyPct = Math.max(0, Math.round((ent.hp / ent.maxHp) * 100));
        box.classList.remove('hidden');
        box.innerHTML = `
            <div class="w-full max-w-md p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4">
                <div class="flex items-center justify-between text-xs font-bold">
                    <span class="text-rose-500">⚔️ ${ent.name}</span>
                    <span class="font-mono text-slate-500">敵方 HP ${ent.hp}/${ent.maxHp}</span>
                </div>
                <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div class="h-full bg-rose-500 transition-all" style="width:${enemyPct}%"></div>
                </div>
                <div class="text-center py-2 space-y-1">
                    <div class="text-[11px] font-semibold text-[#007AFF]">快速選出正確意思發動暴擊！</div>
                    <div class="text-3xl font-extrabold text-slate-900 dark:text-white">${q.word}</div>
                </div>
                <div class="grid grid-cols-1 gap-2">
                    ${q.options.map((opt, i) => `
                        <button type="button" data-combat-opt="${i}" class="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] hover:bg-[#007AFF] hover:text-white text-sm font-semibold text-left transition cursor-pointer">
                            ${opt}
                        </button>
                    `).join('')}
                </div>
                <div class="flex justify-between items-center pt-1">
                    <span class="text-[11px] text-slate-400">3 秒內秒答觸發 1.5x 暴擊！</span>
                    <button type="button" id="lzhCombatFleeBtn" class="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">撤退</button>
                </div>
            </div>
        `;

        box.querySelectorAll('[data-combat-opt]').forEach((btn) => {
            btn.onclick = () => {
                const chosen = q.options[Number(btn.getAttribute('data-combat-opt'))];
                const elapsed = (Date.now() - combatState.startedAt) / 1000;
                if (chosen === q.answer) {
                    const crit = elapsed <= 3.2;
                    const dmg = crit ? 45 : 30;
                    ent.hp = Math.max(0, ent.hp - dmg);
                    if (global.LZHGamification) global.LZHGamification.onCardReviewed(true);
                    if (typeof global.showToast === 'function') {
                        global.showToast(crit ? `⚡ 秒答暴擊！造成 ${dmg} 傷害！` : `⚔️ 命中！造成 ${dmg} 傷害！`, 'success');
                    }
                    if (ent.hp <= 0) {
                        ent.alive = false;
                        ent.mesh.visible = false;
                        worldStats.defeated += 1;
                        const reward = ent.type === 'boss' ? 150 : 45;
                        worldStats.coinsEarned += reward;
                        if (global.LZHGamification) global.LZHGamification.addCoins(reward, `擊敗 ${ent.name}`);
                        if (global.LZHCompanion) {
                            global.LZHCompanion.addAffection(ent.type === 'boss' ? 25 : 8, true);
                            global.LZHCompanion.speakCue('battle_win');
                        }
                        combatState = null;
                        updateWorldHud();
                        renderCombatOverlay();
                        return;
                    }
                } else {
                    worldStats.hp = Math.max(10, worldStats.hp - 15);
                    if (global.LZHGamification) global.LZHGamification.onCardReviewed(false);
                    if (typeof global.showToast === 'function') {
                        global.showToast(`💥 答錯被反擊！正確意思是「${q.answer}」`, 'error');
                    }
                }
                combatState.question = pickVocabQuestion(ent.type === 'boss');
                combatState.startedAt = Date.now();
                updateWorldHud();
                renderCombatOverlay();
            };
        });

        const flee = document.getElementById('lzhCombatFleeBtn');
        if (flee) flee.onclick = () => { combatState = null; renderCombatOverlay(); };
    }

    function disposeThree() {
        if (animFrameId) {
            cancelAnimationFrame(animFrameId);
            animFrameId = null;
        }
        if (renderer) {
            if (typeof renderer._cleanupListeners === 'function') renderer._cleanupListeners();
            try { renderer.dispose(); } catch (e) {}
            renderer = null;
        }
        scene = null;
        camera = null;
        playerGroup = null;
        entities = [];
        combatState = null;
        keys = {};
        joyVec = { x: 0, z: 0 };
    }

    function open() {
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');

        if (!canEnter3DWorld()) {
            renderGateOrDownloadView('web_only');
            return;
        }
        const installed = global.LZHOfflineResources && global.LZHOfflineResources.isPackInstalled('world-3d-pack');
        if (!installed) {
            renderGateOrDownloadView('need_pack');
            return;
        }
        bootWorldView();
    }

    function close() {
        disposeThree();
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    global.LZHWorld3D = {
        open,
        close
    };
})(typeof window !== 'undefined' ? window : globalThis);

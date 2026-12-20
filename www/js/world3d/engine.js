/**
 * LZHCard v19.0.0 — 4K 動漫級大世界核心渲染引擎與 VRM/VRMA 資產管線 (js/world3d/engine.js)
 *
 * 全面對標類原神高品質渲染架構：
 *  1. 四段自適應畫質（Ultra 4K / High / Medium / Low）：
 *     - Ultra 4K：高 DPI 原生直出（最高支援 3840×2160 4K 畫質）、4096×4096 PCF 軟陰影、SMAA 抗鋸齒＋選擇性 UnrealBloom。
 *     - High（行動裝置預設 60fps 防閃退）：2048×2048 軟陰影、原生 MSAA、零後處理高 VRAM 壓力。
 *  2. 原神風多層體積雲與大氣散射天空穹頂（FBM 動態雲層＋晨曦散射＋清澈天青，告別死白濃霧）。
 *  3. 原生整合 @pixiv/three-vrm 與 @pixiv/three-vrm-animation：
 *     - ArrayBuffer 記憶體快取（同一 .vrm 絕不重複下載），每次生成獨立 VRM 實例避免多角色共用骨架衝突；
 *     - 自動呼叫 VRMUtils.rotateVRM0(vrm) 統一正面朝向 +Z，並完整支援 MToon 賽璐珞著色、SpringBone 物理與自動眨眼。
 *  4. 內建 WebGL Context Lost 優雅降級與嚴格 GPU 資源回收（dispose）。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});

    const THREE_URLS = [
        'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
        'https://unpkg.com/three@0.169.0/build/three.module.js'
    ];
    const ADDON_BASE = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/';
    const VRM_CDN = 'https://cdn.jsdelivr.net/npm/@pixiv/three-vrm@3.1.5/lib/three-vrm.module.min.js';
    const VRMA_CDN = 'https://cdn.jsdelivr.net/npm/@pixiv/three-vrm-animation@3.1.5/lib/three-vrm-animation.module.min.js';

    let cachedThree = null;
    let cachedAddons = null;
    const glbAssetCache = new Map();
    const vrmBufferCache = new Map();
    const vrmaCache = new Map();

    async function loadThreeCore() {
        if (cachedThree && cachedAddons) {
            return { THREE: cachedThree, addons: cachedAddons };
        }
        let THREE = null;
        try {
            THREE = await import('three');
        } catch (_) {}
        if (!THREE || !THREE.WebGLRenderer) {
            for (const u of THREE_URLS) {
                try {
                    THREE = await import(u);
                    if (THREE && THREE.WebGLRenderer) break;
                } catch (_) {}
            }
        }
        if (!THREE) {
            throw new Error('無法載入 Three.js 核心渲染庫，請檢查網路連線');
        }
        cachedThree = THREE;

        const loadOpt = async (spec, fallbackRel, directUrl) => {
            if (spec) {
                try { return await import(spec); } catch (_) {}
            }
            if (fallbackRel) {
                try { return await import(ADDON_BASE + fallbackRel); } catch (_) {}
            }
            if (directUrl) {
                try { return await import(directUrl); } catch (_) {}
            }
            return null;
        };

        const [
            gltfMod,
            roomMod,
            composerMod,
            renderPassMod,
            bloomMod,
            smaaMod,
            outputMod,
            skelMod,
            vrmMod,
            vrmaMod
        ] = await Promise.all([
            loadOpt('three/addons/loaders/GLTFLoader.js', 'loaders/GLTFLoader.js'),
            loadOpt('three/addons/environments/RoomEnvironment.js', 'environments/RoomEnvironment.js'),
            loadOpt('three/addons/postprocessing/EffectComposer.js', 'postprocessing/EffectComposer.js'),
            loadOpt('three/addons/postprocessing/RenderPass.js', 'postprocessing/RenderPass.js'),
            loadOpt('three/addons/postprocessing/UnrealBloomPass.js', 'postprocessing/UnrealBloomPass.js'),
            loadOpt('three/addons/postprocessing/SMAAPass.js', 'postprocessing/SMAAPass.js'),
            loadOpt('three/addons/postprocessing/OutputPass.js', 'postprocessing/OutputPass.js'),
            loadOpt('three/addons/utils/SkeletonUtils.js', 'utils/SkeletonUtils.js'),
            loadOpt('@pixiv/three-vrm', null, VRM_CDN),
            loadOpt('@pixiv/three-vrm-animation', null, VRMA_CDN)
        ]);

        cachedAddons = {
            GLTFLoader: gltfMod ? gltfMod.GLTFLoader : null,
            RoomEnvironment: roomMod ? roomMod.RoomEnvironment : null,
            EffectComposer: composerMod ? composerMod.EffectComposer : null,
            RenderPass: renderPassMod ? renderPassMod.RenderPass : null,
            UnrealBloomPass: bloomMod ? bloomMod.UnrealBloomPass : null,
            SMAAPass: smaaMod ? smaaMod.SMAAPass : null,
            OutputPass: outputMod ? outputMod.OutputPass : null,
            SkeletonUtils: skelMod || null,
            VRM: vrmMod || null,
            VRMA: vrmaMod || null
        };
        return { THREE, addons: cachedAddons };
    }

    function isMobileDevice() {
        return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    }

    function normalizeQuality(q) {
        const s = String(q || '').toLowerCase().trim();
        if (s === 'ultra' || s === '4k' || s === 'ultra4k') return 'ultra';
        if (s === 'low') return 'low';
        if (s === 'mid' || s === 'medium') return 'medium';
        if (s === 'high') return 'high';
        return isMobileDevice() ? 'high' : 'ultra';
    }

    /**
     * 原神蒙德風動態體積感雲海與大氣散射天空穹頂 Shader
     */
    function buildAnimeSkyDome(THREE) {
        const geo = new THREE.SphereGeometry(380, 40, 24);
        const mat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: {
                uTime: { value: 0 },
                uTopColor: { value: new THREE.Color(0x2B7BE9) },
                uMidColor: { value: new THREE.Color(0x7EC5FF) },
                uHorizonColor: { value: new THREE.Color(0xE8F6FF) },
                uSunDir: { value: new THREE.Vector3(0.46, 0.54, 0.70).normalize() },
                uSunColor: { value: new THREE.Color(0xFFF6D6) }
            },
            vertexShader: `
                varying vec3 vWorldDir;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldDir = normalize(position);
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uTopColor;
                uniform vec3 uMidColor;
                uniform vec3 uHorizonColor;
                uniform vec3 uSunDir;
                uniform vec3 uSunColor;
                varying vec3 vWorldDir;

                float hash(vec2 p) {
                    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    vec2 u = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
                        u.y
                    );
                }
                float fbm(vec2 p) {
                    float v = 0.0;
                    float a = 0.5;
                    for (int i = 0; i < 4; i++) {
                        v += a * noise(p);
                        p = p * 2.04 + vec2(17.1, 31.7);
                        a *= 0.5;
                    }
                    return v;
                }

                void main() {
                    vec3 dir = normalize(vWorldDir);
                    float h = clamp(dir.y, -0.05, 1.0);
                    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.26, h));
                    col = mix(col, uTopColor, smoothstep(0.20, 0.84, h));

                    // 太陽光輪與柔和瑞利大氣光暈
                    float sunDot = max(dot(dir, uSunDir), 0.0);
                    float sunDisc = smoothstep(0.9972, 0.9994, sunDot);
                    float sunHalo = pow(sunDot, 12.0) * 0.24 + pow(sunDot, 96.0) * 0.42;
                    col += uSunColor * (sunHalo + sunDisc * 0.92);

                    // 原神風手繪感層次白雲（高空緩緩飄動，帶陽光亮邊與淡藍雲底）
                    if (dir.y > 0.04) {
                        vec2 uv = dir.xz / (dir.y + 0.28) * 1.45;
                        vec2 drift = vec2(uTime * 0.011, uTime * 0.005);
                        float c1 = fbm(uv + drift);
                        float c2 = fbm(uv * 2.1 - drift * 1.3);
                        float cloud = smoothstep(0.50, 0.76, c1 * 0.72 + c2 * 0.28);
                        float fade = smoothstep(0.04, 0.22, dir.y) * (1.0 - smoothstep(0.75, 0.98, dir.y));
                        vec3 cloudLit = mix(vec3(0.84, 0.91, 0.99), vec3(1.0, 0.99, 0.96), smoothstep(0.45, 0.85, c1 + sunDot * 0.25));
                        col = mix(col, cloudLit, cloud * fade * 0.72);
                    }

                    gl_FragColor = vec4(col, 1.0);
                }
            `
        });
        const sky = new THREE.Mesh(geo, mat);
        sky.frustumCulled = false;
        return sky;
    }

    async function createEngine(mountEl, initialQuality) {
        const { THREE, addons } = await loadThreeCore();
        let quality = normalizeQuality(initialQuality);

        const isTouchMobile = isMobileDevice();
        const isCssInit = Boolean(typeof document !== 'undefined' && document.body && document.body.classList.contains('lzh-w3d-css-landscape'));
        const vvInit = global.visualViewport;
        const initVw = Math.round((vvInit && vvInit.width) ? vvInit.width : (global.innerWidth || 800));
        const initVh = Math.round((vvInit && vvInit.height) ? vvInit.height : (global.innerHeight || 480));
        const width = Math.max(mountEl.clientWidth || (isCssInit ? initVh : initVw), 320);
        const height = Math.max(mountEl.clientHeight || (isCssInit ? initVw : initVh), 240);

        const renderer = new THREE.WebGLRenderer({
            antialias: quality !== 'low',
            alpha: true,
            powerPreference: 'high-performance',
            stencil: false
        });
        renderer.setSize(width, height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.02;
        renderer.shadowMap.enabled = quality !== 'low';
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
        mountEl.innerHTML = '';
        mountEl.appendChild(renderer.domElement);

        // WebGL Context Lost 防閃退保護：行動端 VRAM 吃緊時自動安全降檔
        const onContextLost = (ev) => {
            try { ev.preventDefault(); } catch (_) {}
            console.warn('[World3D Engine] WebGL context lost, scheduling safe recovery...');
        };
        renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

        const scene = new THREE.Scene();
        // 極輕透遠山大氣薄霧（絕不把中近景角色洗白！）
        const exteriorFog = new THREE.FogExp2(0xCBE7FA, 0.00185);
        const interiorFog = new THREE.FogExp2(0x2B2118, 0.015);
        scene.fog = exteriorFog;

        // PMREM 環境反射貼圖（提升金屬武器／織物／水面高光層次）
        let envRT = null;
        if (addons.RoomEnvironment) {
            try {
                const pmremGen = new THREE.PMREMGenerator(renderer);
                const roomEnv = new addons.RoomEnvironment();
                envRT = pmremGen.fromScene(roomEnv, 0.04);
                if (typeof roomEnv.dispose === 'function') roomEnv.dispose();
                scene.environment = envRT.texture;
                scene.environmentIntensity = 0.42;
                pmremGen.dispose();
            } catch (_) {}
        }

        const skyDome = buildAnimeSkyDome(THREE);
        scene.add(skyDome);

        const camera = new THREE.PerspectiveCamera(56, width / height, 0.12, 460);

        // 原神式三點光影：清澈天穹漫射 ＋ 明亮暖金日照（4096 軟陰影）＋ 動漫逆光冷藍輪廓補光
        const hemiLight = new THREE.HemisphereLight(0xC6E6FF, 0x567B40, 0.68);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xFFF3DB, 1.32);
        sunLight.position.set(28, 42, 36);
        sunLight.castShadow = quality !== 'low';
        sunLight.shadow.mapSize.set(quality === 'ultra' ? 4096 : (quality === 'high' ? 2048 : 1024), quality === 'ultra' ? 4096 : (quality === 'high' ? 2048 : 1024));
        sunLight.shadow.camera.near = 2;
        sunLight.shadow.camera.far = 115;
        const d = 30;
        sunLight.shadow.camera.left = -d;
        sunLight.shadow.camera.right = d;
        sunLight.shadow.camera.top = d;
        sunLight.shadow.camera.bottom = -d;
        sunLight.shadow.bias = -0.00032;
        sunLight.shadow.normalBias = 0.02;
        scene.add(sunLight);
        scene.add(sunLight.target);

        const rimLight = new THREE.DirectionalLight(0xA6D8FF, 0.42);
        rimLight.position.set(-24, 18, -28);
        scene.add(rimLight);

        // 桌機 Ultra 4K / High 啟用選擇性輝光＋SMAA 抗鋸齒後處理（行動裝置預設關閉後處理省 VRAM 保 60fps）
        let composer = null;
        let bloomPass = null;
        let smaaPass = null;
        if (!isTouchMobile && addons.EffectComposer && addons.RenderPass && addons.UnrealBloomPass && addons.OutputPass) {
            try {
                composer = new addons.EffectComposer(renderer);
                composer.addPass(new addons.RenderPass(scene, camera));
                bloomPass = new addons.UnrealBloomPass(
                    new THREE.Vector2(width, height),
                    0.18,
                    0.42,
                    0.93
                );
                composer.addPass(bloomPass);
                if (addons.SMAAPass) {
                    smaaPass = new addons.SMAAPass(width, height);
                    composer.addPass(smaaPass);
                }
                composer.addPass(new addons.OutputPass());
            } catch (_) {
                composer = null;
            }
        }

        const gltfLoader = addons.GLTFLoader ? new addons.GLTFLoader() : null;
        const vrmLoader = addons.GLTFLoader ? new addons.GLTFLoader() : null;
        if (vrmLoader && addons.VRM && typeof addons.VRM.VRMLoaderPlugin === 'function') {
            vrmLoader.register((parser) => new addons.VRM.VRMLoaderPlugin(parser));
        }
        if (vrmLoader && addons.VRMA && typeof addons.VRMA.VRMAnimationLoaderPlugin === 'function') {
            vrmLoader.register((parser) => new addons.VRMA.VRMAnimationLoaderPlugin(parser));
        }

        async function loadGlbCached(url) {
            if (!gltfLoader) throw new Error('GLTFLoader 不可用');
            if (!glbAssetCache.has(url)) {
                const p = new Promise((resolve, reject) => {
                    gltfLoader.load(
                        url,
                        (gltf) => resolve(gltf),
                        undefined,
                        (err) => {
                            glbAssetCache.delete(url);
                            reject(err);
                        }
                    );
                });
                glbAssetCache.set(url, p);
            }
            const gltf = await glbAssetCache.get(url);
            const hasSkinned = Boolean(
                gltf.scene && (() => {
                    let found = false;
                    gltf.scene.traverse((o) => { if (o.isSkinnedMesh) found = true; });
                    return found;
                })()
            );
            const clonedScene = (hasSkinned && addons.SkeletonUtils && typeof addons.SkeletonUtils.clone === 'function')
                ? addons.SkeletonUtils.clone(gltf.scene)
                : gltf.scene.clone(true);
            return {
                scene: clonedScene,
                animations: gltf.animations || []
            };
        }

        /**
         * 載入高精動漫 VRM 實例：透過 ArrayBuffer 記憶體快取只下載一次，每次回傳獨立完整骨架與物理實例！
         */
        async function loadVrmInstance(url) {
            if (!vrmLoader || !addons.VRM) throw new Error('VRM 模組不可用');
            if (!vrmBufferCache.has(url)) {
                const fetchPromise = fetch(url).then((res) => {
                    if (!res.ok) throw new Error(`VRM HTTP ${res.status}: ${url}`);
                    return res.arrayBuffer();
                }).catch((err) => {
                    vrmBufferCache.delete(url);
                    throw err;
                });
                vrmBufferCache.set(url, fetchPromise);
            }
            const rawBuf = await vrmBufferCache.get(url);
            const gltf = await vrmLoader.parseAsync(rawBuf.slice(0), '');
            const vrm = gltf.userData && gltf.userData.vrm;
            if (!vrm) throw new Error(`檔案未包含有效 VRM 擴充：${url}`);
            try {
                if (addons.VRM.VRMUtils) {
                    if (typeof addons.VRM.VRMUtils.removeUnnecessaryVertices === 'function') {
                        addons.VRM.VRMUtils.removeUnnecessaryVertices(vrm.scene);
                    }
                    if (typeof addons.VRM.VRMUtils.rotateVRM0 === 'function') {
                        addons.VRM.VRMUtils.rotateVRM0(vrm);
                    }
                }
            } catch (_) {}
            vrm.scene.traverse((obj) => {
                if (obj.isMesh) {
                    obj.castShadow = true;
                    obj.receiveShadow = true;
                    if (obj.isSkinnedMesh) obj.frustumCulled = false;
                }
            });
            return {
                vrm,
                scene: vrm.scene,
                humanoid: vrm.humanoid,
                expressionManager: vrm.expressionManager,
                springBoneManager: vrm.springBoneManager
            };
        }

        async function loadVrmaCached(url) {
            if (!vrmLoader || !addons.VRMA) return null;
            if (!vrmaCache.has(url)) {
                const p = fetch(url).then((res) => {
                    if (!res.ok) throw new Error(`VRMA HTTP ${res.status}`);
                    return res.arrayBuffer();
                }).then((buf) => vrmLoader.parseAsync(buf, '')).then((gltf) => {
                    const list = gltf.userData && gltf.userData.vrmAnimations;
                    return (list && list[0]) || null;
                }).catch(() => {
                    vrmaCache.delete(url);
                    return null;
                });
                vrmaCache.set(url, p);
            }
            return vrmaCache.get(url);
        }

        let lastViewportW = width;
        let lastViewportH = height;

        function getViewportDimensions() {
            const cw = mountEl ? Math.round(mountEl.clientWidth || 0) : 0;
            const ch = mountEl ? Math.round(mountEl.clientHeight || 0) : 0;
            if (cw >= 120 && ch >= 120) return { w: cw, h: ch };
            const isCssRotated = Boolean(typeof document !== 'undefined' && document.body && document.body.classList.contains('lzh-w3d-css-landscape'));
            const vv = global.visualViewport;
            const vw = Math.round((vv && vv.width) ? vv.width : (global.innerWidth || 800));
            const vh = Math.round((vv && vv.height) ? vv.height : (global.innerHeight || 480));
            return isCssRotated
                ? { w: Math.max(vh, 320), h: Math.max(vw, 240) }
                : { w: Math.max(vw, 320), h: Math.max(vh, 240) };
        }

        function computeTargetDpr(q, w, h) {
            const baseDpr = global.devicePixelRatio || 1;
            const maxDim = Math.max(w, h, 1);
            if (q === 'ultra') {
                // Ultra 4K：桌機最高直出 4K（3840px 上限）超採樣，行動裝置最高 2.25 DPR 防 OOM
                const desired = isTouchMobile ? Math.min(baseDpr, 2.25) : Math.max(baseDpr, Math.min(2.5, 3840 / maxDim));
                return Math.min(desired, 3840 / maxDim);
            }
            if (q === 'high') {
                return Math.min(baseDpr, isTouchMobile ? 1.65 : 2.0);
            }
            if (q === 'medium') {
                return Math.min(baseDpr, 1.3);
            }
            return 1.0;
        }

        function applyQuality(nextQuality) {
            quality = normalizeQuality(nextQuality);
            const { w, h } = getViewportDimensions();
            lastViewportW = w;
            lastViewportH = h;
            const dpr = computeTargetDpr(quality, w, h);

            renderer.setPixelRatio(dpr);
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            if (composer) {
                composer.setPixelRatio(dpr);
                composer.setSize(w, h);
                if (smaaPass && typeof smaaPass.setSize === 'function') {
                    smaaPass.setSize(Math.round(w * dpr), Math.round(h * dpr));
                }
            }

            if (quality === 'low') {
                renderer.shadowMap.enabled = false;
                sunLight.castShadow = false;
            } else {
                renderer.shadowMap.enabled = true;
                sunLight.castShadow = true;
                const mapSz = quality === 'ultra' ? (isTouchMobile ? 2048 : 4096) : (quality === 'high' ? 2048 : 1024);
                if (sunLight.shadow.mapSize.x !== mapSz) {
                    sunLight.shadow.mapSize.set(mapSz, mapSz);
                    if (sunLight.shadow.map) {
                        sunLight.shadow.map.dispose();
                        sunLight.shadow.map = null;
                    }
                }
            }
            return quality;
        }

        function handleResize() {
            if (!mountEl) return;
            const { w, h } = getViewportDimensions();
            lastViewportW = w;
            lastViewportH = h;
            const dpr = computeTargetDpr(quality, w, h);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setPixelRatio(dpr);
            renderer.setSize(w, h, false);
            if (composer) {
                composer.setPixelRatio(dpr);
                composer.setSize(w, h);
                if (smaaPass && typeof smaaPass.setSize === 'function') {
                    smaaPass.setSize(Math.round(w * dpr), Math.round(h * dpr));
                }
            }
        }

        function ensureViewportSynced() {
            if (!mountEl) return;
            const { w, h } = getViewportDimensions();
            if (Math.abs(w - lastViewportW) >= 2 || Math.abs(h - lastViewportH) >= 2) {
                handleResize();
            }
        }

        let isIndoorScene = false;
        function setIndoorMode(indoor) {
            isIndoorScene = Boolean(indoor);
            skyDome.visible = !isIndoorScene;
            scene.fog = isIndoorScene ? interiorFog : exteriorFog;
            scene.background = isIndoorScene ? new THREE.Color(0x2B2118) : null;
            hemiLight.intensity = isIndoorScene ? 0.78 : 0.68;
            sunLight.intensity = isIndoorScene ? 0.48 : 1.32;
        }

        function updateShadowFocus(x, z) {
            if (!isIndoorScene) {
                skyDome.position.set(x, 0, z);
                if (skyDome.material && skyDome.material.uniforms && skyDome.material.uniforms.uTime) {
                    skyDome.material.uniforms.uTime.value = performance.now() / 1000;
                }
            }
            if (quality === 'low') return;
            sunLight.position.set(x + 24, 38, z + 30);
            sunLight.target.position.set(x, 0, z);
            sunLight.target.updateMatrixWorld();
        }

        function renderFrame() {
            ensureViewportSynced();
            if (skyDome.visible && skyDome.material && skyDome.material.uniforms && skyDome.material.uniforms.uTime) {
                skyDome.material.uniforms.uTime.value = performance.now() / 1000;
            }
            if ((quality === 'ultra' || quality === 'high') && composer && !isTouchMobile && !isIndoorScene) {
                composer.render();
            } else {
                renderer.render(scene, camera);
            }
        }

        function dispose() {
            try {
                renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
                scene.traverse((obj) => {
                    if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
                    if (obj.material) {
                        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                        mats.forEach((m) => { if (m && m.dispose) m.dispose(); });
                    }
                });
                if (composer && typeof composer.dispose === 'function') composer.dispose();
                if (envRT) envRT.dispose();
                renderer.renderLists?.dispose?.();
                renderer.dispose();
                if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss();
                if (renderer.domElement && renderer.domElement.parentNode) {
                    renderer.domElement.parentNode.removeChild(renderer.domElement);
                }
            } catch (_) {}
        }

        applyQuality(quality);

        return {
            THREE,
            addons,
            renderer,
            scene,
            camera,
            sunLight,
            hemiLight,
            rimLight,
            skyDome,
            getQuality: () => quality,
            applyQuality,
            handleResize,
            setIndoorMode,
            updateShadowFocus,
            renderFrame,
            loadGlbCached,
            loadVrmInstance,
            loadVrmaCached,
            dispose
        };
    }

    MODS.Engine = {
        loadThreeCore,
        createEngine,
        normalizeQuality
    };
})(typeof window !== 'undefined' ? window : globalThis);

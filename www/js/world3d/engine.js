/**
 * LZHCard v16.0.0 — 3D 大世界核心渲染引擎與高中低畫質系統 (js/world3d/engine.js)
 * 負責 Three.js 載入、ACES Filmic 色調映射、PMREM 環境光照、原神風天空穹頂、動態軟陰影與 Bloom 後處理。
 */
(function (global) {
    'use strict';

    const MODS = (global.LZHWorld3DModules = global.LZHWorld3DModules || {});

    const THREE_URLS = [
        'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
        'https://unpkg.com/three@0.169.0/build/three.module.js'
    ];
    const ADDON_BASE = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/';

    let cachedThree = null;
    let cachedAddons = null;
    const glbAssetCache = new Map();

    async function loadThreeCore() {
        if (cachedThree && cachedAddons) {
            return { THREE: cachedThree, addons: cachedAddons };
        }
        let THREE = null;
        for (const u of THREE_URLS) {
            try {
                THREE = await import(u);
                if (THREE && THREE.WebGLRenderer) break;
            } catch (_) {}
        }
        if (!THREE) {
            throw new Error('無法載入 Three.js 核心渲染庫，請檢查網路連線');
        }
        cachedThree = THREE;

        // 載入 GLTFLoader 與可選的 RoomEnvironment / EffectComposer / Bloom
        const loadOpt = async (spec, fallbackRel) => {
            try { return await import(spec); } catch (_) {}
            try { return await import(ADDON_BASE + fallbackRel); } catch (_) { return null; }
        };

        const [gltfMod, roomMod, composerMod, renderPassMod, bloomMod, outputMod, skelMod] = await Promise.all([
            loadOpt('three/addons/loaders/GLTFLoader.js', 'loaders/GLTFLoader.js'),
            loadOpt('three/addons/environments/RoomEnvironment.js', 'environments/RoomEnvironment.js'),
            loadOpt('three/addons/postprocessing/EffectComposer.js', 'postprocessing/EffectComposer.js'),
            loadOpt('three/addons/postprocessing/RenderPass.js', 'postprocessing/RenderPass.js'),
            loadOpt('three/addons/postprocessing/UnrealBloomPass.js', 'postprocessing/UnrealBloomPass.js'),
            loadOpt('three/addons/postprocessing/OutputPass.js', 'postprocessing/OutputPass.js'),
            loadOpt('three/addons/utils/SkeletonUtils.js', 'utils/SkeletonUtils.js')
        ]);

        cachedAddons = {
            GLTFLoader: gltfMod ? gltfMod.GLTFLoader : null,
            RoomEnvironment: roomMod ? roomMod.RoomEnvironment : null,
            EffectComposer: composerMod ? composerMod.EffectComposer : null,
            RenderPass: renderPassMod ? renderPassMod.RenderPass : null,
            UnrealBloomPass: bloomMod ? bloomMod.UnrealBloomPass : null,
            OutputPass: outputMod ? outputMod.OutputPass : null,
            SkeletonUtils: skelMod || null
        };
        return { THREE, addons: cachedAddons };
    }

    function normalizeQuality(q) {
        const s = String(q || 'high').toLowerCase();
        if (s === 'low') return 'low';
        if (s === 'mid' || s === 'medium') return 'medium';
        return 'high';
    }

    function buildAnimeSkyDome(THREE) {
        const geo = new THREE.SphereGeometry(220, 32, 20);
        const mat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: {
                uTopColor: { value: new THREE.Color(0x4C9BF5) },
                uMidColor: { value: new THREE.Color(0x9FD8FF) },
                uHorizonColor: { value: new THREE.Color(0xEAF7FF) },
                uSunDir: { value: new THREE.Vector3(0.48, 0.56, 0.67).normalize() },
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
                uniform vec3 uTopColor;
                uniform vec3 uMidColor;
                uniform vec3 uHorizonColor;
                uniform vec3 uSunDir;
                uniform vec3 uSunColor;
                varying vec3 vWorldDir;
                void main() {
                    float h = clamp(vWorldDir.y, -0.1, 1.0);
                    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
                    col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
                    float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
                    float sunDisc = smoothstep(0.9965, 0.9992, sunDot);
                    float sunHalo = pow(sunDot, 16.0) * 0.28 + pow(sunDot, 120.0) * 0.42;
                    col += uSunColor * (sunHalo + sunDisc * 0.85);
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

        const width = Math.max(mountEl.clientWidth || global.innerWidth || 800, 320);
        const height = Math.max(mountEl.clientHeight || global.innerHeight || 480, 240);

        const isTouchMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

        const renderer = new THREE.WebGLRenderer({
            antialias: quality === 'high' && !isTouchMobile,
            alpha: true,
            powerPreference: 'high-performance'
        });
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.94;
        renderer.shadowMap.enabled = quality !== 'low';
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        mountEl.innerHTML = '';
        mountEl.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const exteriorFog = new THREE.FogExp2(0xCCE8FA, 0.0052);
        const interiorFog = new THREE.FogExp2(0x2B2118, 0.016);
        scene.fog = exteriorFog;

        // PMREM 環境反射貼圖（提升 PBR 金屬／織物／皮膚層次感；妥善釋放 RoomEnvironment 防 VRAM 洩漏）
        let pmremGen = null;
        let envRT = null;
        if (addons.RoomEnvironment) {
            try {
                pmremGen = new THREE.PMREMGenerator(renderer);
                const roomEnv = new addons.RoomEnvironment();
                envRT = pmremGen.fromScene(roomEnv, 0.04);
                if (typeof roomEnv.dispose === 'function') roomEnv.dispose();
                scene.environment = envRT.texture;
                scene.environmentIntensity = 0.34;
                pmremGen.dispose();
                pmremGen = null;
            } catch (_) {}
        }

        const skyDome = buildAnimeSkyDome(THREE);
        scene.add(skyDome);

        const camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 280);

        // 三點光源：明亮通透的原神式晝間陽光 + 柔和天光 + 暖色補光
        const hemiLight = new THREE.HemisphereLight(0xB8E1FF, 0x4E6E3A, 0.58);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xFFF0D4, 1.18);
        sunLight.position.set(28, 38, 36);
        sunLight.castShadow = quality !== 'low';
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.camera.near = 2;
        sunLight.shadow.camera.far = 96;
        const d = 26;
        sunLight.shadow.camera.left = -d;
        sunLight.shadow.camera.right = d;
        sunLight.shadow.camera.top = d;
        sunLight.shadow.camera.bottom = -d;
        sunLight.shadow.bias = -0.00045;
        sunLight.shadow.normalBias = 0.025;
        scene.add(sunLight);
        scene.add(sunLight.target);

        const fillLight = new THREE.DirectionalLight(0xBFE0FF, 0.25);
        fillLight.position.set(-22, 16, -24);
        scene.add(fillLight);

        // 僅於桌機高畫質啟用 Bloom（行動裝置關閉後處理管線以維持原神級流暢 60fps）
        let composer = null;
        let bloomPass = null;
        if (!isTouchMobile && addons.EffectComposer && addons.RenderPass && addons.UnrealBloomPass && addons.OutputPass) {
            try {
                composer = new addons.EffectComposer(renderer);
                composer.addPass(new addons.RenderPass(scene, camera));
                bloomPass = new addons.UnrealBloomPass(
                    new THREE.Vector2(width, height),
                    0.16,
                    0.45,
                    0.96
                );
                composer.addPass(bloomPass);
                composer.addPass(new addons.OutputPass());
            } catch (_) {
                composer = null;
            }
        }

        const gltfLoader = addons.GLTFLoader ? new addons.GLTFLoader() : null;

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

        function getViewportDimensions() {
            const isCssRotated = Boolean(typeof document !== 'undefined' && document.body && document.body.classList.contains('lzh-w3d-css-landscape'));
            const vv = global.visualViewport;
            const vw = Math.round((vv && vv.width) ? vv.width : (global.innerWidth || 800));
            const vh = Math.round((vv && vv.height) ? vv.height : (global.innerHeight || 480));
            if (isCssRotated) {
                return {
                    w: Math.max(vh, 320),
                    h: Math.max(vw, 240)
                };
            }
            return {
                w: Math.max(mountEl.clientWidth || vw, 320),
                h: Math.max(mountEl.clientHeight || vh, 240)
            };
        }

        function applyQuality(nextQuality) {
            quality = normalizeQuality(nextQuality);
            const baseDpr = global.devicePixelRatio || 1;
            const dpr = quality === 'high'
                ? Math.min(baseDpr, isTouchMobile ? 1.5 : 1.85)
                : quality === 'medium'
                    ? Math.min(baseDpr, 1.25)
                    : 1.0;
            const { w, h } = getViewportDimensions();

            renderer.setPixelRatio(dpr);
            renderer.setSize(w, h);
            if (composer) composer.setSize(w, h);

            if (quality === 'low') {
                renderer.shadowMap.enabled = false;
                sunLight.castShadow = false;
            } else {
                renderer.shadowMap.enabled = true;
                sunLight.castShadow = true;
                const mapSz = quality === 'high' ? 1024 : 512;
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
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
            if (composer) composer.setSize(w, h);
        }

        let isIndoorScene = false;
        function setIndoorMode(indoor) {
            isIndoorScene = Boolean(indoor);
            skyDome.visible = !isIndoorScene;
            scene.fog = isIndoorScene ? interiorFog : exteriorFog;
            scene.background = isIndoorScene ? new THREE.Color(0x2B2118) : null;
            hemiLight.intensity = isIndoorScene ? 0.72 : 0.58;
            sunLight.intensity = isIndoorScene ? 0.45 : 1.18;
        }

        function updateShadowFocus(x, z) {
            if (!isIndoorScene) skyDome.position.set(x, 0, z);
            if (quality === 'low') return;
            sunLight.position.set(x + 22, 34, z + 28);
            sunLight.target.position.set(x, 0, z);
            sunLight.target.updateMatrixWorld();
        }

        function renderFrame() {
            if (quality === 'high' && composer && !isTouchMobile && !isIndoorScene) {
                composer.render();
            } else {
                renderer.render(scene, camera);
            }
        }

        function dispose() {
            try {
                scene.traverse((obj) => {
                    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
                        obj.geometry.dispose();
                    }
                    if (obj.material) {
                        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                        mats.forEach((m) => {
                            if (!m) return;
                            if (m.dispose) m.dispose();
                        });
                    }
                });
                if (composer && typeof composer.dispose === 'function') composer.dispose();
                if (envRT) envRT.dispose();
                if (pmremGen) pmremGen.dispose();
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
            getQuality: () => quality,
            applyQuality,
            handleResize,
            setIndoorMode,
            updateShadowFocus,
            renderFrame,
            loadGlbCached,
            dispose
        };
    }

    MODS.Engine = {
        loadThreeCore,
        createEngine,
        normalizeQuality
    };
})(typeof window !== 'undefined' ? window : globalThis);

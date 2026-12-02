/**
 * LZHCard v15 — 常駐狐耳嚮導「小狐」與伴侶／寵物／自訂／Live2D 角色系統 (js/companion-system.js)
 * 需求 #15, #16, #17 + Q4, Q5, Q6, Q13, Q14：
 *  - 常駐統一嚮導「小狐（Kohaku）」（類派蒙、人類成分居多狐耳獸娘、中／日／英三套不同聲線、幽默活潑）
 *  - 寵物模式（Q 版狐狸吉祥物）⇄ 伴侶模式（小狐 / 美少女櫻奈 / 美少男蒼真 / 自訂角色）
 *  - 自訂形象：支援上傳多表情圖片（開心 / 生氣）存進 IndexedDB，或匯入 Live2D (.model3.json)
 *  - 雙貨幣造型衣櫥：金幣解鎖日常造型、儲值限定星光晶石解鎖限定造型
 *  - 輕量呼吸浮動＋點擊互動動畫＋未達標生氣模式＋iOS 動態島／捷徑橋接
 */
(function (global) {
    'use strict';

    const STATE_KEY = 'lzh_companion_v15_state';
    const MODAL_ID = 'companionModal';
    const IDB_NAME = 'LzhCompanionMediaDB';
    const IDB_STORE = 'media';

    const CHARACTERS = {
        kohaku: {
            id: 'kohaku',
            name: '小狐（Kohaku）',
            shortName: '小狐',
            role: '常駐狐耳嚮導',
            gender: 'female',
            personality: 'energetic',
            personalityLabel: '元氣活潑 · 幽默吐槽',
            desc: '人類成分居多的狐耳獸娘，像貼身小嚮導一樣陪你背單字、打怪與吐槽偷懶行為。支援中／日／英三語聲線！',
            avatars: {
                happy: 'images/companions/kohaku_happy.png',
                angry: 'images/companions/kohaku_angry.png'
            },
            lines: {
                greet: [
                    '嗨！我是小狐～別再裝忙滑手機了，大腦記憶體空著也是空著，先塞十個單字進去吧！',
                    '偵測到本世紀最潛力股上線！今天不背完目標，我就要把你的零食藏進異空間囉～',
                    '早知道你要來，我早就幫你把最愛考的陷阱單字排好隊了，快來點名！'
                ],
                angry: [
                    '喂喂喂！昨天說好背單字結果跑去哪裡偷渡摸魚了？尾巴都氣到炸成雞毛撢子啦！',
                    '哼！好感度扣光光警告！現在給我刷完一半進度，我才勉強把耳朵放下來！'
                ],
                poke: [
                    '呀！不要一直戳我耳朵啦，會癢耶～你這麼愛點怎麼不去點單字卡！',
                    '警告！警告！再戳下去本狐就要當場出 50 題 GRE 隨堂考囉！',
                    '喂，今天單字背了嗎？居然還有心情調戲你的嚮導～'
                ]
            }
        },
        sakura: {
            id: 'sakura',
            name: '櫻奈（Sakura）',
            shortName: '櫻奈',
            role: '伴侶 · 美少女',
            gender: 'female',
            personality: 'gentle',
            personalityLabel: '溫柔可愛 · 暖心陪伴',
            desc: '現代日系動漫風美少女，語氣溫柔甜美，總會在你累的時候輕聲打氣，未達標時也會鼓著臉頰關心你。',
            avatars: {
                happy: 'images/companions/sakura_happy.png',
                angry: 'images/companions/sakura_angry.png'
            },
            lines: {
                greet: [
                    '歡迎回來～不用勉強自己，我們照你的步調慢慢複習就好喔。',
                    '今天也辛苦了，一起把目標完成吧！',
                    '只要每天進步一點點，就已經非常厲害了呢。'
                ],
                angry: [
                    '真是的…昨天怎麼沒來找我複習呢？人家等你好久了喔。',
                    '鼓臉中…今天一定要把缺的進度補回來，答應我好嗎？'
                ],
                poke: [
                    '咦？一直看我會害羞的啦…快來背單字嘛。',
                    '只要你達標，明天我也會準備滿滿的鼓勵給你喔！'
                ]
            }
        },
        soma: {
            id: 'soma',
            name: '蒼真（Soma）',
            shortName: '蒼真',
            role: '伴侶 · 美少男',
            gender: 'male',
            personality: 'gentle',
            personalityLabel: '溫柔開朗 · 清爽可靠',
            desc: '現代日系美型少年，專為喜歡男伴侶的玩家打造。清爽可靠的語氣陪你攻克每場考試。',
            avatars: {
                happy: 'images/companions/soma_happy.png',
                angry: 'images/companions/soma_angry.png'
            },
            lines: {
                greet: [
                    '嗨，你來啦！今天的單字我都幫你排好了，十分鐘搞定它！',
                    '有我在旁邊盯著，別擔心會忘記複習。',
                    '保持這股節奏，下次考試一定輕輕鬆鬆。'
                ],
                angry: [
                    '喂，昨天怎麼偷偷翹課了？快坐好，我陪你把進度補完。',
                    '目標是我們一起訂的吧，可不准半途而廢喔。'
                ],
                poke: [
                    '幹嘛一直戳我？偷懶的話我可是會加倍出題的喔。',
                    '放心吧，背完今天這輪就可以好好休息了。'
                ]
            }
        },
        fox_pet: {
            id: 'fox_pet',
            name: '小藍圍巾狐狸',
            shortName: '小狐狸',
            role: '寵物模式 · 吉祥物',
            gender: 'pet',
            personality: 'energetic',
            personalityLabel: '萌寵互動 · 桌寵同步',
            desc: '圓滾滾的 Q 版小狐狸，繫著標誌性蘋果藍圍巾，與電腦版桌面寵物形象同步！',
            avatars: {
                happy: 'images/companions/fox_pet_happy.png',
                angry: 'images/companions/fox_pet_angry.png'
            },
            lines: {
                greet: [
                    '嗷嗚～（搖尾巴）今天也要一起刷單字嗎？',
                    '小狐狸舉起字卡等你翻面！'
                ],
                angry: [
                    '嗚哼！（舉起空白字卡生氣盯著你）昨天忘記背單字了！'
                ],
                poke: [
                    '嗷嗚♪（開心地蹭了蹭你）',
                    '呼嚕嚕～摸頭完記得去聽音拼字挑戰喔！'
                ]
            }
        }
    };

    const OUTFITS = [
        { id: 'kohaku_default', charId: 'kohaku', name: '學院藍緞帶（預設）', badge: '預設', currency: 'coins', price: 0, filterCss: '' },
        { id: 'kohaku_festival', charId: 'kohaku', name: '狐火夏祭配色', badge: '金幣造型', currency: 'coins', price: 600, filterCss: 'saturate(1.18) hue-rotate(-10deg)' },
        { id: 'kohaku_starlight', charId: 'kohaku', name: '星穹巡禮禮裝（限定）', badge: '晶石限定', currency: 'crystals', price: 180, filterCss: 'saturate(1.12) brightness(1.05) contrast(1.04)' },
        { id: 'sakura_default', charId: 'sakura', name: '奶油針織學院（預設）', badge: '預設', currency: 'coins', price: 0, filterCss: '' },
        { id: 'sakura_cafe', charId: 'sakura', name: '午後咖啡廳洋裝', badge: '金幣造型', currency: 'coins', price: 650, filterCss: 'sepia(0.14) saturate(1.12)' },
        { id: 'sakura_moonlight', charId: 'sakura', name: '月影櫻華晚禮服（限定）', badge: '晶石限定', currency: 'crystals', price: 220, filterCss: 'hue-rotate(14deg) saturate(1.15)' },
        { id: 'soma_default', charId: 'soma', name: '簡約深藍西裝（預設）', badge: '預設', currency: 'coins', price: 0, filterCss: '' },
        { id: 'soma_street', charId: 'soma', name: '東京街頭連帽風', badge: '金幣造型', currency: 'coins', price: 650, filterCss: 'contrast(1.06) saturate(1.15)' },
        { id: 'soma_prince', charId: 'soma', name: '星海騎士禮服（限定）', badge: '晶石限定', currency: 'crystals', price: 220, filterCss: 'brightness(1.04) saturate(1.18) hue-rotate(-8deg)' }
    ];

    function defaultState() {
        return {
            mode: 'partner', // 'partner' | 'pet'
            activeCharacterId: 'kohaku', // 'kohaku' | 'sakura' | 'soma' | 'custom'
            guideVoiceLang: 'zh', // 'zh' | 'ja' | 'en'
            affectionPoints: 120,
            isAngry: false,
            angryReason: '',
            ownedOutfits: ['kohaku_default', 'sakura_default', 'soma_default'],
            equippedOutfits: {
                kohaku: 'kohaku_default',
                sakura: 'sakura_default',
                soma: 'soma_default'
            },
            custom: {
                enabled: false,
                name: '我的專屬伴侶',
                callUser: '你',
                personality: 'gentle', // 'gentle' | 'energetic'
                happyImageKey: '',
                angryImageKey: '',
                live2dModelUrl: ''
            }
        };
    }

    let state = loadState();
    let activeTab = 'select'; // 'select' | 'wardrobe' | 'custom' | 'ios'
    const mediaCache = new Map();

    function loadState() {
        try {
            const raw = localStorage.getItem(STATE_KEY);
            if (!raw) return defaultState();
            const parsed = JSON.parse(raw);
            const def = defaultState();
            return {
                ...def,
                ...parsed,
                equippedOutfits: { ...def.equippedOutfits, ...(parsed.equippedOutfits || {}) },
                custom: { ...def.custom, ...(parsed.custom || {}) }
            };
        } catch (e) {
            return defaultState();
        }
    }

    function saveState() {
        try {
            localStorage.setItem(STATE_KEY, JSON.stringify(state));
        } catch (e) {}
        syncToIosEcosystem();
        if (global.LZHGamification && typeof global.LZHGamification.updateHomePortalSnippet === 'function') {
            global.LZHGamification.updateHomePortalSnippet();
        }
        if (global.LzhApi && typeof global.LzhApi.request === 'function') {
            global.LzhApi.request('/v1/v15/companion', {
                method: 'PATCH',
                body: {
                    mode: state.mode,
                    activeCharacterId: state.activeCharacterId,
                    guideVoiceLang: state.guideVoiceLang,
                    isAngry: state.isAngry,
                    angryReason: state.angryReason,
                    equippedOutfits: state.equippedOutfits,
                    customProfile: {
                        name: state.custom.name,
                        personality: state.custom.personality,
                        live2dModelUrl: state.custom.live2dModelUrl
                    }
                }
            }).catch(() => {});
        }
    }

    /* IndexedDB 儲存自訂立繪（支援大圖與 GIF/WebP，不受 version.js 清除） */
    function openMediaDb() {
        return new Promise((resolve, reject) => {
            if (!('indexedDB' in global)) return reject(new Error('no idb'));
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    async function saveMediaBlob(key, dataUrl) {
        mediaCache.set(key, dataUrl);
        try {
            const db = await openMediaDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, 'readwrite');
                tx.objectStore(IDB_STORE).put(dataUrl, key);
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
            });
        } catch (e) {}
    }

    async function loadMediaBlob(key) {
        if (!key) return '';
        if (mediaCache.has(key)) return mediaCache.get(key);
        try {
            const db = await openMediaDb();
            const val = await new Promise((resolve) => {
                const tx = db.transaction(IDB_STORE, 'readonly');
                const req = tx.objectStore(IDB_STORE).get(key);
                req.onsuccess = () => resolve(req.result || '');
                req.onerror = () => resolve('');
            });
            if (val) mediaCache.set(key, val);
            return val;
        } catch (e) {
            return '';
        }
    }

    async function warmCustomMedia() {
        if (state.custom.happyImageKey) await loadMediaBlob(state.custom.happyImageKey);
        if (state.custom.angryImageKey) await loadMediaBlob(state.custom.angryImageKey);
        if (global.LZHGamification && typeof global.LZHGamification.updateHomePortalSnippet === 'function') {
            global.LZHGamification.updateHomePortalSnippet();
        }
    }

    function getEffectiveChar() {
        if (state.mode === 'pet') return CHARACTERS.fox_pet;
        if (state.activeCharacterId === 'custom') {
            return {
                id: 'custom',
                name: state.custom.name || '我的專屬伴侶',
                shortName: (state.custom.name || '伴侶').slice(0, 6),
                role: '自訂專屬角色',
                personality: state.custom.personality || 'gentle',
                avatars: {
                    happy: mediaCache.get(state.custom.happyImageKey) || 'images/companions/sakura_happy.png',
                    angry: mediaCache.get(state.custom.angryImageKey) || mediaCache.get(state.custom.happyImageKey) || 'images/companions/sakura_angry.png'
                },
                lines: state.custom.personality === 'energetic' ? CHARACTERS.kohaku.lines : CHARACTERS.sakura.lines
            };
        }
        return CHARACTERS[state.activeCharacterId] || CHARACTERS.kohaku;
    }

    function getActiveAvatarUrl() {
        const ch = getEffectiveChar();
        return state.isAngry ? ch.avatars.angry : ch.avatars.happy;
    }

    function getGuideAvatarUrl() {
        return state.isAngry ? CHARACTERS.kohaku.avatars.angry : CHARACTERS.kohaku.avatars.happy;
    }

    function getActiveCharacterName() {
        return getEffectiveChar().shortName;
    }

    function getActiveOutfitFilterCss() {
        const id = state.activeCharacterId;
        const eq = state.equippedOutfits[id];
        const o = OUTFITS.find((x) => x.id === eq);
        return (o && o.filterCss) || '';
    }

    function getHomeGreeting(reviews, target, dueCount) {
        const ch = getEffectiveChar();
        if (state.isAngry) {
            return ch.lines.angry[0];
        }
        if (reviews >= target) {
            return `${ch.shortName}：今天目標達成啦！你超棒的～`;
        }
        if (dueCount > 0) {
            return `${ch.shortName}：還有 ${dueCount} 張到期單字等著我們消滅喔！`;
        }
        return ch.lines.greet[0];
    }

    function triggerAngryPenalty(reason) {
        state.isAngry = true;
        state.angryReason = reason || '昨天沒有完成每日學習目標！';
        state.affectionPoints = Math.max(0, (Number(state.affectionPoints) || 0) - 15);
        saveState();
        speakCue('angry_miss_01');
    }

    function calmDownIfAngry() {
        if (!state.isAngry) return;
        state.isAngry = false;
        state.angryReason = '';
        saveState();
        if (typeof global.showToast === 'function') {
            global.showToast(`💕 ${getActiveCharacterName()} 看到你認真複習，氣已經消了喔！`, 'success');
        }
    }

    function addAffection(delta, silent = false) {
        state.affectionPoints = Math.max(0, Math.min(9999, (Number(state.affectionPoints) || 0) + (Number(delta) || 0)));
        saveState();
        if (!silent && delta > 0 && typeof global.showToast === 'function') {
            global.showToast(`❤️ ${getActiveCharacterName()} 好感度 +${delta}`, 'success');
        }
    }

    function getAffectionLevel() {
        const pts = Number(state.affectionPoints) || 0;
        const lv = Math.floor(pts / 100) + 1;
        const nextReq = lv * 100;
        const pct = Math.min(100, Math.round(((pts % 100) / 100) * 100));
        return { level: lv, points: pts, nextReq, pct };
    }

    function speakCue(cueId) {
        if (!global.LZHAudioEngine) return;
        // 自訂角色統一使用美式女聲；小狐嚮導依使用者選擇的中／日／英聲線播放
        const lang = state.activeCharacterId === 'custom' ? 'en' : (state.guideVoiceLang || 'zh');
        const fallbackMap = {
            welcome_01: '嗨！我是你的專屬嚮導小狐！準備好一起背單字了嗎？',
            goal_done: '恭喜完成今日目標！獎勵我都幫你準備好囉！',
            angry_miss_01: '喂喂喂！昨天跑去哪裡摸魚了？快點回來補進度！',
            combo_10: '十連擊！這速度太離譜啦！',
            poke: getEffectiveChar().lines.poke[0]
        };
        const text = fallbackMap[cueId] || getEffectiveChar().lines.greet[0];
        global.LZHAudioEngine.speakGuideCue(cueId, text, lang);
    }

    /**
     * 橋接 iOS 動態島 (Live Activity) 與捷徑 (App Intents)
     */
    function syncToIosEcosystem() {
        try {
            const plugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.IosScreenTranslate;
            const gami = global.LZHGamification && global.LZHGamification.getState ? global.LZHGamification.getState() : null;
            if (plugin && typeof plugin.syncCompanionProgress === 'function') {
                plugin.syncCompanionProgress({
                    companionName: getActiveCharacterName(),
                    mode: state.mode,
                    isAngry: state.isAngry,
                    todayReviews: gami ? gami.today.reviews : 0,
                    targetReviews: gami ? gami.goals.targetReviews : 20,
                    streakDays: gami ? gami.streakDays : 0,
                    greeting: getHomeGreeting(gami ? gami.today.reviews : 0, gami ? gami.goals.targetReviews : 20, 0)
                }).catch(() => {});
            }
        } catch (e) {}
    }

    function buyOrEquipOutfit(outfitId) {
        const o = OUTFITS.find((x) => x.id === outfitId);
        if (!o) return;
        if (state.ownedOutfits.includes(outfitId)) {
            state.equippedOutfits[o.charId] = outfitId;
            saveState();
            if (typeof global.showToast === 'function') global.showToast(`已替角色換上「${o.name}」`, 'success');
            renderModal();
            return;
        }
        const gami = global.LZHGamification;
        if (!gami || !gami.spendCurrency(o.currency, o.price)) {
            const msg = o.currency === 'crystals'
                ? `💎 星光晶石不足（需要 ${o.price} 晶石，此為儲值限定造型）`
                : `🪙 金幣不足（需要 ${o.price} 金幣，刷單字或解每日任務即可獲得）`;
            if (typeof global.showToast === 'function') global.showToast(msg, 'warning');
            return;
        }
        state.ownedOutfits.push(outfitId);
        state.equippedOutfits[o.charId] = outfitId;
        saveState();
        if (typeof global.showToast === 'function') global.showToast(`🎉 已解鎖並穿戴「${o.name}」！`, 'success');
        renderModal();
    }

    function ensureModal() {
        let el = document.getElementById(MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = MODAL_ID;
        el.className = 'hidden fixed inset-0 z-[82] bg-slate-900/60 flex items-center justify-center p-4';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.innerHTML = `<div id="lzhCompanionHost" class="w-full max-w-2xl mx-auto"></div>`;
        document.body.appendChild(el);
        if (global.LZHFullScreenSheet && typeof global.LZHFullScreenSheet.enhance === 'function') {
            global.LZHFullScreenSheet.enhance(el);
        }
        return el;
    }

    function isIosPlatform() {
        try {
            const cap = global.Capacitor;
            if (cap && typeof cap.getPlatform === 'function') {
                return String(cap.getPlatform()).toLowerCase() === 'ios';
            }
            return /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
        } catch (e) {
            return false;
        }
    }

    function renderModal() {
        const host = document.getElementById('lzhCompanionHost');
        if (!host) return;
        const onIos = isIosPlatform();
        if (!onIos && activeTab === 'ios') activeTab = 'select';
        const ch = getEffectiveChar();
        const aff = getAffectionLevel();
        const filterCss = getActiveOutfitFilterCss();
        const wallet = global.LZHGamification ? global.LZHGamification.getWallet() : { coins: 0, crystals: 0 };

        let tabBody = '';
        if (activeTab === 'select') {
            const cards = ['kohaku', 'sakura', 'soma', 'custom'].map((cid) => {
                const isCustom = cid === 'custom';
                const item = isCustom ? {
                    id: 'custom',
                    name: state.custom.name || '自訂專屬角色',
                    role: '自訂上傳 / Live2D',
                    personalityLabel: state.custom.personality === 'energetic' ? '元氣活潑 · 美式女聲' : '溫柔可愛 · 美式女聲',
                    avatar: mediaCache.get(state.custom.happyImageKey) || 'images/companions/sakura_happy.png'
                } : {
                    ...CHARACTERS[cid],
                    avatar: CHARACTERS[cid].avatars.happy
                };
                const selected = state.mode === 'partner' && state.activeCharacterId === cid;
                return `
                    <button type="button" data-pick-char="${cid}" class="p-3.5 rounded-2xl border text-left transition flex items-center gap-3 cursor-pointer ${selected ? 'border-[#007AFF] bg-[#007AFF]/8' : 'border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#1C1C1E]'}">
                        <img src="${item.avatar}" onerror="this.src='images/logo-fox.svg'" class="w-14 h-14 rounded-2xl object-cover bg-slate-100 shrink-0">
                        <div class="min-w-0">
                            <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${item.name}</div>
                            <div class="text-[11px] font-semibold text-[#007AFF]">${item.role}</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">${item.personalityLabel}</div>
                        </div>
                    </button>
                `;
            }).join('');

            tabBody = `
                <div class="space-y-4">
                    <div class="flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex-wrap">
                        <div class="text-xs font-bold text-slate-700 dark:text-slate-200">顯示模式</div>
                        <div class="apple-segmented">
                            <button type="button" data-set-mode="partner" class="${state.mode === 'partner' ? 'active' : ''} cursor-pointer">💕 伴侶模式</button>
                            <button type="button" data-set-mode="pet" class="${state.mode === 'pet' ? 'active' : ''} cursor-pointer">🦊 寵物模式</button>
                        </div>
                    </div>

                    <div class="flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex-wrap">
                        <div>
                            <div class="text-xs font-bold text-slate-800 dark:text-white">小狐嚮導聲線語言</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400">中／日／英各自獨立聲線（自訂角色固定美式女聲）</div>
                        </div>
                        <div class="apple-segmented">
                            <button type="button" data-voice-lang="zh" class="${state.guideVoiceLang === 'zh' ? 'active' : ''} cursor-pointer">中文</button>
                            <button type="button" data-voice-lang="ja" class="${state.guideVoiceLang === 'ja' ? 'active' : ''} cursor-pointer">日本語</button>
                            <button type="button" data-voice-lang="en" class="${state.guideVoiceLang === 'en' ? 'active' : ''} cursor-pointer">English</button>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${cards}</div>
                </div>
            `;
        } else if (activeTab === 'wardrobe') {
            const targetChar = ['kohaku', 'sakura', 'soma'].includes(state.activeCharacterId) ? state.activeCharacterId : 'kohaku';
            const list = OUTFITS.filter((o) => o.charId === targetChar);
            tabBody = `
                <div class="space-y-3">
                    <div class="flex items-center justify-between text-xs px-1">
                        <span class="font-bold text-slate-600 dark:text-slate-300">${CHARACTERS[targetChar].name} 專屬造型衣櫥</span>
                        <span class="font-mono">🪙 ${wallet.coins.toLocaleString()} · 💎 ${wallet.crystals.toLocaleString()}</span>
                    </div>
                    ${list.map((o) => {
                        const owned = state.ownedOutfits.includes(o.id);
                        const equipped = state.equippedOutfits[targetChar] === o.id;
                        const isCrystal = o.currency === 'crystals';
                        return `
                            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border ${equipped ? 'border-[#007AFF]' : 'border-slate-200/80 dark:border-slate-700/80'} flex items-center justify-between gap-3">
                                <div class="flex items-center gap-3 min-w-0">
                                    <img src="${CHARACTERS[targetChar].avatars.happy}" style="filter:${o.filterCss}" class="w-12 h-12 rounded-xl object-cover shrink-0">
                                    <div class="min-w-0">
                                        <div class="flex items-center gap-1.5 flex-wrap">
                                            <span class="text-sm font-bold text-slate-900 dark:text-white">${o.name}</span>
                                            <span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold ${isCrystal ? 'bg-[#007AFF]/12 text-[#007AFF]' : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'}">${o.badge}</span>
                                        </div>
                                        <div class="text-xs text-slate-500 mt-0.5">${isCrystal ? '僅限儲值取得之星光晶石購買' : '可用刷卡與每日任務獲得之金幣解鎖'}</div>
                                    </div>
                                </div>
                                <button type="button" data-outfit-btn="${o.id}" class="px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${equipped ? 'bg-emerald-500/15 text-emerald-600' : owned ? 'bg-slate-100 dark:bg-[#2C2C2E]' : 'apple-btn-primary'}">
                                    ${equipped ? '穿戴中' : owned ? '換上' : (isCrystal ? `💎 ${o.price}` : `🪙 ${o.price}`)}
                                </button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        } else if (activeTab === 'custom') {
            tabBody = `
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                    <div>
                        <h4 class="text-sm font-bold text-slate-900 dark:text-white">自訂專屬伴侶 / 桌寵（養自己的角色）</h4>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">上傳喜歡的圖片（PNG / GIF / WebP）或匯入 Live2D 模型，同時同步到電腦版桌寵！語音統一採用美式女聲。</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="space-y-1 text-xs font-semibold">
                            <span>角色名稱</span>
                            <input id="lzhCustomName" type="text" value="${state.custom.name || ''}" maxlength="20" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                        </label>
                        <label class="space-y-1 text-xs font-semibold">
                            <span>性格台詞風格</span>
                            <select id="lzhCustomPers" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                                <option value="gentle" ${state.custom.personality === 'gentle' ? 'selected' : ''}>溫柔可愛</option>
                                <option value="energetic" ${state.custom.personality === 'energetic' ? 'selected' : ''}>元氣活潑</option>
                            </select>
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-[#007AFF] transition space-y-1">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">😊 上傳開心／一般立繪</div>
                            <div class="text-[11px] text-slate-400">PNG / GIF / WebP（支援透明去背圖）</div>
                            <input id="lzhUploadHappy" type="file" accept="image/*" class="hidden">
                        </label>
                        <label class="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-rose-400 transition space-y-1">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">😠 上傳生氣表情立繪</div>
                            <div class="text-[11px] text-slate-400">未達每日目標時切換顯示</div>
                            <input id="lzhUploadAngry" type="file" accept="image/*" class="hidden">
                        </label>
                    </div>
                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] space-y-2">
                        <div class="text-xs font-bold text-slate-800 dark:text-white">✨ Live2D 模型支援（選用）</div>
                        <input id="lzhLive2dUrl" type="text" value="${state.custom.live2dModelUrl || ''}" placeholder="貼上 Live2D .model3.json 模型網址或本機路徑" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-xs font-mono">
                        <div class="text-[11px] text-slate-500 dark:text-slate-400">支援標準 Cubism 4 <code>.model3.json</code> 模型檔（載入後自動跟隨滑鼠與點擊互動）。</div>
                    </div>
                    <button type="button" id="lzhSaveCustomCharBtn" class="w-full py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">套用為目前伴侶與桌寵形象</button>
                </div>
            `;
        } else {
            tabBody = `
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3.5">
                    <div class="flex items-center gap-2.5">
                        <div class="w-10 h-10 rounded-xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center text-lg">
                            <i class="fa-brands fa-apple"></i>
                        </div>
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">iOS 生態深度連動</div>
                            <div class="text-xs text-slate-500 dark:text-slate-400">動態島（Dynamic Island）、鎖定畫面小工具與 Siri 捷徑</div>
                        </div>
                    </div>
                    <div class="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>🏝️ 動態島實時進度</strong>：顯示今日複習進度條、連續天數與 ${ch.shortName} 的情緒圖示。
                        </div>
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>⚡ Siri / 捷徑指令（App Intents）</strong>：支援「嘿 Siri，今天還有幾張單字」「用 LZHCard 開始複習」「把單字加入 LZHCard」。
                        </div>
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>🔔 伴侶鎖屏提醒</strong>：依你設定的目標時間在鎖屏彈出 ${ch.shortName} 的提醒。
                        </div>
                    </div>
                    <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold text-center">
                        ✓ 已啟用全自動背景同步（免手動按同步，刷卡與切換角色即時更新動態島）
                    </div>
                </div>
            `;
        }

        host.innerHTML = `
            <div class="space-y-4">
                <!-- 角色互動舞台（輕量呼吸動畫 + 點擊語音吐槽） -->
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row items-center gap-5">
                    <div class="relative shrink-0">
                        <img id="lzhCompanionStageImg" src="${getActiveAvatarUrl()}" onerror="this.src='images/logo-fox.svg'"
                            style="filter:${filterCss}; animation: lzhBreathe 3.2s ease-in-out infinite;"
                            class="w-36 h-36 rounded-3xl object-cover bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700 shadow-sm cursor-pointer hover:scale-105 transition-transform"
                            title="點擊互動！">
                        <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-xs whitespace-nowrap ${state.isAngry ? 'bg-rose-500 text-white' : 'bg-[#007AFF] text-white'}">
                            ${state.isAngry ? '💢 生氣中' : `❤️ 好感 Lv.${aff.level}`}
                        </span>
                    </div>
                    <div class="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                        <div>
                            <div class="text-base font-bold text-slate-900 dark:text-white">${ch.name}</div>
                            <div class="text-xs text-[#007AFF] font-semibold">${ch.role}</div>
                        </div>
                        <div id="lzhCompanionSpeechBubble" class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                            「${state.isAngry ? (state.angryReason || ch.lines.angry[0]) : ch.lines.greet[0]}」
                        </div>
                        <div class="space-y-1">
                            <div class="flex justify-between text-[11px] text-slate-500">
                                <span>好感度經驗</span>
                                <span class="font-mono">${aff.points} / ${aff.nextReq}</span>
                            </div>
                            <div class="h-1.5 rounded-full bg-slate-100 dark:bg-[#2C2C2E] overflow-hidden">
                                <div class="h-full bg-rose-500 rounded-full" style="width:${aff.pct}%"></div>
                            </div>
                        </div>
                        <div class="flex items-center justify-center sm:justify-start gap-2 pt-1">
                            <button type="button" id="lzhCompanionSpeakBtn" class="px-3 py-1.5 rounded-lg bg-[#007AFF]/10 text-[#007AFF] text-xs font-semibold cursor-pointer">🔊 聽她/他說話</button>
                            <button type="button" onclick="if(window.LZHDialogueMode){ LZHCompanion.close(); LZHDialogueMode.open(); }" class="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-xs font-semibold cursor-pointer">💬 開始情境對話</button>
                        </div>
                    </div>
                </div>

                <div class="apple-segmented w-full grid ${onIos ? 'grid-cols-4' : 'grid-cols-3'}">
                    <button type="button" data-comp-tab="select" class="${activeTab === 'select' ? 'active' : ''} cursor-pointer">選擇角色</button>
                    <button type="button" data-comp-tab="wardrobe" class="${activeTab === 'wardrobe' ? 'active' : ''} cursor-pointer">造型衣櫥</button>
                    <button type="button" data-comp-tab="custom" class="${activeTab === 'custom' ? 'active' : ''} cursor-pointer">自訂上傳</button>
                    ${onIos ? `<button type="button" data-comp-tab="ios" class="${activeTab === 'ios' ? 'active' : ''} cursor-pointer">iOS 連動</button>` : ''}
                </div>

                ${tabBody}
            </div>
            <style>
                @keyframes lzhBreathe { 0%, 100% { transform: translateY(0px) scale(1); } 50% { transform: translateY(-4px) scale(1.015); } }
            </style>
        `;

        // Bind events
        host.querySelectorAll('[data-comp-tab]').forEach((b) => {
            b.onclick = () => { activeTab = b.getAttribute('data-comp-tab'); renderModal(); };
        });
        host.querySelectorAll('[data-set-mode]').forEach((b) => {
            b.onclick = () => { state.mode = b.getAttribute('data-set-mode'); saveState(); renderModal(); };
        });
        host.querySelectorAll('[data-voice-lang]').forEach((b) => {
            b.onclick = () => {
                state.guideVoiceLang = b.getAttribute('data-voice-lang');
                saveState();
                speakCue('welcome_01');
                renderModal();
            };
        });
        host.querySelectorAll('[data-pick-char]').forEach((b) => {
            b.onclick = () => {
                state.mode = 'partner';
                state.activeCharacterId = b.getAttribute('data-pick-char');
                saveState();
                renderModal();
            };
        });
        host.querySelectorAll('[data-outfit-btn]').forEach((b) => {
            b.onclick = () => buyOrEquipOutfit(b.getAttribute('data-outfit-btn'));
        });

        const stageImg = document.getElementById('lzhCompanionStageImg');
        if (stageImg) {
            stageImg.onclick = () => {
                const lines = state.isAngry ? ch.lines.angry : ch.lines.poke;
                const line = lines[Math.floor(Math.random() * lines.length)];
                const bubble = document.getElementById('lzhCompanionSpeechBubble');
                if (bubble) bubble.textContent = `「${line}」`;
                addAffection(1, true);
                speakCue('poke');
            };
        }
        const speakBtn = document.getElementById('lzhCompanionSpeakBtn');
        if (speakBtn) speakBtn.onclick = () => speakCue(state.isAngry ? 'angry_miss_01' : 'welcome_01');

        const bindUpload = (inputId, fieldKey) => {
            const inp = document.getElementById(inputId);
            if (!inp) return;
            inp.onchange = () => {
                const file = inp.files && inp.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = async () => {
                    const key = `custom_${fieldKey}_${Date.now()}`;
                    await saveMediaBlob(key, String(reader.result || ''));
                    state.custom[fieldKey] = key;
                    state.custom.enabled = true;
                    saveState();
                    if (typeof global.showToast === 'function') global.showToast('自訂立繪已儲存於本機（更新不會清除）', 'success');
                    renderModal();
                };
                reader.readAsDataURL(file);
            };
        };
        bindUpload('lzhUploadHappy', 'happyImageKey');
        bindUpload('lzhUploadAngry', 'angryImageKey');

        const saveCustomBtn = document.getElementById('lzhSaveCustomCharBtn');
        if (saveCustomBtn) {
            saveCustomBtn.onclick = () => {
                state.custom.name = String(document.getElementById('lzhCustomName')?.value || '').trim() || '我的專屬伴侶';
                state.custom.personality = document.getElementById('lzhCustomPers')?.value || 'gentle';
                state.custom.live2dModelUrl = String(document.getElementById('lzhLive2dUrl')?.value || '').trim();
                state.custom.enabled = true;
                state.mode = 'partner';
                state.activeCharacterId = 'custom';
                saveState();
                if (typeof global.showToast === 'function') global.showToast(`已啟用自訂伴侶「${state.custom.name}」！`, 'success');
                renderModal();
            };
        }

        const syncIosBtn = document.getElementById('lzhSyncIosBtn');
        if (syncIosBtn) {
            syncIosBtn.onclick = () => {
                syncToIosEcosystem();
                if (typeof global.showToast === 'function') global.showToast('已同步伴侶進度至 iOS 動態島與捷徑資料層', 'success');
            };
        }
    }

    function open(tab = 'select') {
        activeTab = tab || 'select';
        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        renderModal();
    }

    function close() {
        const el = document.getElementById(MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    warmCustomMedia();

    global.LZHCompanion = {
        open,
        close,
        getState: () => state,
        getActiveAvatarUrl,
        getGuideAvatarUrl,
        getActiveCharacterName,
        getEffectiveChar,
        getHomeGreeting,
        isAngry: () => Boolean(state.isAngry),
        triggerAngryPenalty,
        calmDownIfAngry,
        addAffection,
        speakCue,
        syncToIosEcosystem
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard v17.0.0 — 3D 大世界外部世界觀資料表載入器、七大屬性向量徽章、量子鎧校驗與數值計算引擎
 * (js/world3d/world-data.js)
 *
 * 設計重點：
 * 1. 所有角色、七大屬性、八大職業與量子鎧皆從 www/data/world3d/*.json 載入（內建離線快取備援），
 *    未來不靠 AI 也能直接修改 JSON 數值與文案立即生效。
 * 2. 提供與設計圖一致的七大屬性高解析發光向量 SVG 圖標，用於七星旋轉載入動畫與原神風角色介面。
 * 3. 嚴格實作「量子鎧」5 格裝備規則：頭／身／腿固定 3 格＋2 自由位；除手環、戒指、耳飾允許成對裝備 2 件外，
 *    同部位與同類型嚴禁重複穿戴。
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

    function pickLang(val, fallback = '') {
        if (!val) return fallback;
        if (typeof val === 'string') return val;
        const lang = getUiLang();
        return val[lang] || val['zh-TW'] || val.en || val.ja || fallback;
    }

    // 七大屬性官方發光幾何向量徽章（與 icons_seven_elements 設計圖 1:1 對應）
    const ELEMENT_SVGS = {
        flame: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M32 8C37 16 44 21 44 33C44 43 38.5 50 32 54C25.5 50 20 43 20 33C20 25 25 20 27 15C28.5 19 30.5 19.5 32 8Z" fill="#FF6A2B" stroke="#FFD08A" stroke-width="2" stroke-linejoin="round"/>
            <path d="M32 24C35 29 37 33 37 38C37 43 34.5 46.5 32 48.5C29.5 46.5 27 43 27 38C27 33 29.5 29 32 24Z" fill="#FFE082"/>
            <ellipse cx="32" cy="35" rx="22" ry="9" transform="rotate(-28 32 35)" stroke="#FF8A4C" stroke-width="2.2"/>
            <ellipse cx="32" cy="35" rx="22" ry="9" transform="rotate(28 32 35)" stroke="#FF8A4C" stroke-width="2.2"/>
            <circle cx="14" cy="27" r="2.8" fill="#FFE082"/>
            <circle cx="50" cy="43" r="2.8" fill="#FFE082"/>
        </svg>`,
        acid: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M28 10L42 32C46 39 43 52 28 54C15 53 11 41 16 31L28 10Z" fill="#0EA5E9" fill-opacity="0.88" stroke="#BAE6FD" stroke-width="2.2" stroke-linejoin="round"/>
            <path d="M27 22L35 35C37 39 35 46 27 47C20 46 18 40 21 34L27 22Z" fill="#7DD3FC" fill-opacity="0.5"/>
            <g stroke="#E0F2FE" stroke-width="2.4" stroke-linecap="round">
                <line x1="42" y1="20" x2="42" y2="44"/>
                <line x1="31.5" y1="26" x2="52.5" y2="38"/>
                <line x1="52.5" y1="26" x2="31.5" y2="38"/>
            </g>
            <circle cx="42" cy="32" r="3.2" fill="#FFFFFF"/>
        </svg>`,
        diamond: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="32,8 44,24 39,50 32,56 25,50 20,24" fill="#16A34A" stroke="#86EFAC" stroke-width="2" stroke-linejoin="round"/>
            <polygon points="32,12 39,24 35,45 32,50 29,45 25,24" fill="#4ADE80" fill-opacity="0.72"/>
            <polygon points="16,26 22,36 18,52 10,40" fill="#22C55E" stroke="#86EFAC" stroke-width="1.8" stroke-linejoin="round"/>
            <polygon points="48,26 54,40 46,52 42,36" fill="#22C55E" stroke="#86EFAC" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>`,
        geo: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M32 8L51 17V34C51 45 43 52 32 56C21 52 13 45 13 34V17L32 8Z" fill="#D97706" fill-opacity="0.9" stroke="#FDE68A" stroke-width="2.2" stroke-linejoin="round"/>
            <polygon points="32,15 44,22 44,35 32,48 20,35 20,22" fill="#F59E0B" stroke="#FEF3C7" stroke-width="1.8" stroke-linejoin="round"/>
            <polygon points="32,20 38,25 38,34 32,41 26,34 26,25" fill="#FDE68A" fill-opacity="0.82"/>
        </svg>`,
        electro: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="38,8 19,34 31,34 26,56 46,29 34,29" fill="#9333EA" stroke="#E9D5FF" stroke-width="2.2" stroke-linejoin="round"/>
            <ellipse cx="32" cy="34" rx="23" ry="10" transform="rotate(-24 32 34)" stroke="#C084FC" stroke-width="2.3"/>
            <circle cx="14" cy="42" r="3" fill="#F3E8FF"/>
            <circle cx="51" cy="25" r="2.8" fill="#F3E8FF"/>
        </svg>`,
        light: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M32 6L37 24L54 14L42 29L58 32L42 35L54 50L37 40L32 58L27 40L10 50L22 35L6 32L22 29L10 14L27 24L32 6Z" fill="#FACC15" stroke="#FEF9C3" stroke-width="1.8" stroke-linejoin="round"/>
            <path d="M32 16L36 28L48 32L36 36L32 48L28 36L16 32L28 28L32 16Z" fill="#FFFFFF"/>
        </svg>`,
        gravity: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="32" cy="32" r="13" fill="#0F0A1E" stroke="#C084FC" stroke-width="3"/>
            <ellipse cx="32" cy="32" rx="26" ry="9" transform="rotate(-22 32 32)" stroke="#A78BFA" stroke-width="2.6"/>
            <ellipse cx="32" cy="32" rx="20" ry="6" transform="rotate(-22 32 32)" stroke="#E9D5FF" stroke-width="1.8"/>
            <circle cx="32" cy="32" r="9" fill="#05040A"/>
        </svg>`,
        none: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="24" cy="32" r="12" stroke="#94A3B8" stroke-width="2.8"/>
            <circle cx="40" cy="32" r="12" stroke="#CBD5E1" stroke-width="2.8"/>
            <circle cx="32" cy="32" r="3.2" fill="#38BDF8"/>
        </svg>`,
        unknown: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="32,8 54,32 32,56 10,32" fill="#881337" fill-opacity="0.6" stroke="#FB7185" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M26 25C26 21 28.8 18.5 32.2 18.5C35.8 18.5 38.5 21 38.5 24.4C38.5 27.5 36.2 29 34 30.8C32.6 32 32 33 32 35.5" stroke="#FFF1F2" stroke-width="3" stroke-linecap="round"/>
            <circle cx="32" cy="43" r="2.4" fill="#FFF1F2"/>
        </svg>`
    };

    const FALLBACK_DATA = {
        elements: {
            sevenElements: [
                { id: 'flame', order: 1, name: { 'zh-TW': '烈炎', en: 'Flame', ja: '烈炎' }, atom: { 'zh-TW': '氧原子', en: 'Oxygen', ja: '酸素原子' }, color: '#FF6A2B', glow: 'rgba(255,106,43,0.55)', consumeRate: 1.15, repairRate: 1.1, hasHeatDrainRepair: true },
                { id: 'acid', order: 2, name: { 'zh-TW': '酸蝕', en: 'Acid', ja: '酸蝕' }, atom: { 'zh-TW': '氫原子', en: 'Hydrogen', ja: '水素原子' }, color: '#38BDF8', glow: 'rgba(56,189,248,0.55)', consumeRate: 0.95, repairRate: 1.45, hasHeatDrainRepair: true },
                { id: 'diamond', order: 3, name: { 'zh-TW': '鑽石', en: 'Diamond', ja: '金剛' }, atom: { 'zh-TW': '碳原子', en: 'Carbon', ja: '炭素原子' }, color: '#22C55E', glow: 'rgba(34,197,94,0.55)', consumeRate: 1.2, repairRate: 0.85, hasHeatDrainRepair: true },
                { id: 'geo', order: 4, name: { 'zh-TW': '磐岩', en: 'Geo', ja: '磐岩' }, atom: { 'zh-TW': '金屬與矽', en: 'Metal & Si', ja: '金属・ケイ素' }, color: '#F59E0B', glow: 'rgba(245,158,11,0.55)', consumeRate: 1.55, repairRate: 0.25, hasHeatDrainRepair: false },
                { id: 'electro', order: 5, name: { 'zh-TW': '雷電', en: 'Electro', ja: '雷電' }, atom: { 'zh-TW': '自由電子', en: 'Free Electron', ja: '自由電子' }, color: '#A855F7', glow: 'rgba(168,85,247,0.55)', consumeRate: 1.25, repairRate: 1.0, hasHeatDrainRepair: true },
                { id: 'light', order: 6, name: { 'zh-TW': '光輻', en: 'Radiance', ja: '光輻' }, atom: { 'zh-TW': '光子', en: 'Photon', ja: '光子' }, color: '#FDE047', glow: 'rgba(253,224,71,0.58)', consumeRate: 1.05, repairRate: 1.35, hasHeatDrainRepair: true },
                { id: 'gravity', order: 7, name: { 'zh-TW': '重力', en: 'Gravity', ja: '重力' }, atom: { 'zh-TW': '暗物質', en: 'Dark Matter', ja: '暗黒物質' }, color: '#818CF8', glow: 'rgba(129,140,248,0.58)', consumeRate: 1.85, repairRate: 0.0, hasHeatDrainRepair: false }
            ],
            specialElements: {
                none: { id: 'none', name: { 'zh-TW': '無屬性', en: 'Elementless', ja: '無属性' }, atom: { 'zh-TW': '尚未覺醒', en: 'Unawakened', ja: '未覚醒' }, color: '#94A3B8' },
                unknown: { id: 'unknown', name: { 'zh-TW': '未知', en: 'Unknown', ja: '不明' }, atom: { 'zh-TW': '動量特化・記憶封印中', en: 'Momentum (Sealed)', ja: '運動量特化・封印中' }, color: '#FB7185' }
            }
        },
        classes: { classes: [], worldviewCodex: [] },
        quantumArmor: {
            slots: [
                { id: 'head', kind: 'fixed', name: { 'zh-TW': '頭部', en: 'Head', ja: '頭部' } },
                { id: 'body', kind: 'fixed', name: { 'zh-TW': '身軀', en: 'Body', ja: '胴体' } },
                { id: 'legs', kind: 'fixed', name: { 'zh-TW': '腿部', en: 'Legs', ja: '脚部' } },
                { id: 'free_1', kind: 'free', name: { 'zh-TW': '自由位 I', en: 'Free I', ja: '自由枠 I' } },
                { id: 'free_2', kind: 'free', name: { 'zh-TW': '自由位 II', en: 'Free II', ja: '自由枠 II' } }
            ],
            typeRules: {
                head: { maxEquipCount: 1, allowedSlots: ['head'], label: { 'zh-TW': '頭部', en: 'Head', ja: '頭部' } },
                body: { maxEquipCount: 1, allowedSlots: ['body'], label: { 'zh-TW': '身軀', en: 'Body', ja: '胴体' } },
                legs: { maxEquipCount: 1, allowedSlots: ['legs'], label: { 'zh-TW': '腿部', en: 'Legs', ja: '脚部' } },
                bracelet: { maxEquipCount: 2, allowedSlots: ['free_1', 'free_2'], label: { 'zh-TW': '手環（可戴 2 個）', en: 'Bracelet (Max 2)', ja: '腕輪（最大2）' } },
                ring: { maxEquipCount: 2, allowedSlots: ['free_1', 'free_2'], label: { 'zh-TW': '戒指（可戴 2 個）', en: 'Ring (Max 2)', ja: '指輪（最大2）' } },
                earring: { maxEquipCount: 2, allowedSlots: ['free_1', 'free_2'], label: { 'zh-TW': '耳飾（可戴 2 個）', en: 'Earring (Max 2)', ja: '耳飾（最大2）' } },
                necklace: { maxEquipCount: 1, allowedSlots: ['free_1', 'free_2'], label: { 'zh-TW': '項鍊（限 1 個）', en: 'Necklace (Max 1)', ja: '首飾（最大1）' } },
                cloak: { maxEquipCount: 1, allowedSlots: ['free_1', 'free_2'], label: { 'zh-TW': '背飾（限 1 個）', en: 'Cloak (Max 1)', ja: 'マント（最大1）' } },
                core_emblem: { maxEquipCount: 1, allowedSlots: ['free_1', 'free_2'], label: { 'zh-TW': '核心徽記（限 1 個）', en: 'Core (Max 1)', ja: 'コア（最大1）' } }
            },
            items: []
        },
        characters: { characters: [] },
        books: { books: [] }
    };

    const store = {
        loaded: false,
        loadingPromise: null,
        elements: FALLBACK_DATA.elements,
        classes: FALLBACK_DATA.classes,
        quantumArmor: FALLBACK_DATA.quantumArmor,
        characters: FALLBACK_DATA.characters,
        books: FALLBACK_DATA.books
    };

    async function fetchJsonSafe(relPath, fallback) {
        try {
            const res = await fetch(relPath, { cache: 'no-cache' });
            if (!res.ok) return fallback;
            const json = await res.json();
            return json && typeof json === 'object' ? json : fallback;
        } catch (_) {
            return fallback;
        }
    }

    async function loadAllData() {
        if (store.loaded) return store;
        if (store.loadingPromise) return store.loadingPromise;
        const v = '18.0.0';
        store.loadingPromise = Promise.all([
            fetchJsonSafe(`data/world3d/elements.json?v=${v}`, FALLBACK_DATA.elements),
            fetchJsonSafe(`data/world3d/classes.json?v=${v}`, FALLBACK_DATA.classes),
            fetchJsonSafe(`data/world3d/quantum_armor.json?v=${v}`, FALLBACK_DATA.quantumArmor),
            fetchJsonSafe(`data/world3d/characters.json?v=${v}`, FALLBACK_DATA.characters),
            fetchJsonSafe(`data/world3d/books.json?v=${v}`, FALLBACK_DATA.books)
        ]).then(([el, cl, qa, ch, bk]) => {
            store.elements = el;
            store.classes = cl;
            store.quantumArmor = qa;
            store.characters = ch;
            store.books = bk;
            store.loaded = true;
            return store;
        }).catch(() => {
            store.loaded = true;
            return store;
        });
        return store.loadingPromise;
    }

    function getSevenElements() {
        return Array.isArray(store.elements?.sevenElements) ? store.elements.sevenElements : FALLBACK_DATA.elements.sevenElements;
    }

    function getElementMeta(elementId) {
        const id = String(elementId || 'none').toLowerCase();
        const hit = getSevenElements().find((e) => e.id === id);
        if (hit) return hit;
        if (store.elements?.specialElements?.[id]) return store.elements.specialElements[id];
        return store.elements?.specialElements?.none || FALLBACK_DATA.elements.specialElements.none;
    }

    function renderElementSvg(elementId, sizePx = 24, extraClass = '') {
        const id = String(elementId || 'none').toLowerCase();
        const raw = ELEMENT_SVGS[id] || ELEMENT_SVGS.none;
        const meta = getElementMeta(id);
        const glow = meta?.glow ? `filter:drop-shadow(0 0 6px ${meta.glow});` : '';
        return `<span class="inline-flex items-center justify-center shrink-0 ${extraClass}" style="width:${sizePx}px;height:${sizePx}px;${glow}">${raw}</span>`;
    }

    function getClassMeta(classId) {
        const list = Array.isArray(store.classes?.classes) ? store.classes.classes : [];
        if (classId === 'none') {
            return list.find((c) => c.id === 'none') || {
                id: 'none',
                name: { 'zh-TW': '無', en: 'None', ja: 'なし' },
                summary: { 'zh-TW': '尚未歸屬任何異界職業體系。', en: 'No fixed class.', ja: '無職（自由適応）。' }
            };
        }
        return list.find((c) => c.id === classId) || {
            id: classId || 'none',
            name: { 'zh-TW': '無', en: 'None', ja: 'なし' },
            summary: { 'zh-TW': '尚未歸屬任何異界職業體系。', en: 'Unawakened outworld traveler.', ja: '無職の異界の旅人。' }
        };
    }

    function getBooks() {
        return Array.isArray(store.books?.books) ? store.books.books : [];
    }

    function getBookById(bookId) {
        return getBooks().find((b) => b.id === bookId) || null;
    }

    function getCharacterProfile(charId) {
        const list = Array.isArray(store.characters?.characters) ? store.characters.characters : [];
        return list.find((c) => c.id === charId) || null;
    }

    function getQuantumArmorSlots() {
        return Array.isArray(store.quantumArmor?.slots) ? store.quantumArmor.slots : FALLBACK_DATA.quantumArmor.slots;
    }

    function getQuantumArmorTypeRules() {
        return store.quantumArmor?.typeRules || FALLBACK_DATA.quantumArmor.typeRules;
    }

    function getQuantumArmorItems() {
        return Array.isArray(store.quantumArmor?.items) ? store.quantumArmor.items : [];
    }

    function getQuantumArmorItem(itemId) {
        return getQuantumArmorItems().find((i) => i.id === itemId) || null;
    }

    function getStarterRecognizedQuantumArmorIds() {
        return getQuantumArmorItems().filter((i) => i.starterRecognized).map((i) => i.id);
    }

    /**
     * 嚴格校驗「量子鎧」5 格裝備規則：
     * - 僅能裝備於對應部位（頭／身／腿／自由位 1／自由位 2）
     * - 同一件器具不可重複穿戴於兩格
     * - 同類型器具受 typeRules[type].maxEquipCount 限制（預設 1；手環/戒指/耳飾特例允許 2）
     */
    function validateQuantumArmorEquip(equippedMap, targetSlotId, itemId, recognizedIds = []) {
        const item = getQuantumArmorItem(itemId);
        if (!item) {
            return { ok: false, code: 'ITEM_NOT_FOUND', message: pickLang({ 'zh-TW': '找不到指定量子鎧器具', en: 'Quantum Armor not found', ja: '量子鎧が見つかりません' }) };
        }
        if (Array.isArray(recognizedIds) && recognizedIds.length > 0 && !recognizedIds.includes(itemId)) {
            return { ok: false, code: 'NOT_RECOGNIZED', message: pickLang({ 'zh-TW': '尚未透過副本獲得此器具的認可', en: 'Not yet recognized from dungeons', ja: 'ダンジョンで未認可の器具です' }) };
        }
        const rules = getQuantumArmorTypeRules();
        const rule = rules[item.type] || { maxEquipCount: 1, allowedSlots: [] };
        if (!Array.isArray(rule.allowedSlots) || !rule.allowedSlots.includes(targetSlotId)) {
            return {
                ok: false,
                code: 'SLOT_MISMATCH',
                message: pickLang({
                    'zh-TW': `「${pickLang(item.name)}」不可裝備於此部位，請選擇對應欄位`,
                    en: `"${pickLang(item.name)}" cannot be equipped in this slot`,
                    ja: `「${pickLang(item.name)}」はこの枠に装備できません`
                })
            };
        }

        const curMap = equippedMap && typeof equippedMap === 'object' ? equippedMap : {};
        let sameTypeInOtherSlots = 0;
        for (const [sId, eqItemId] of Object.entries(curMap)) {
            if (!eqItemId || sId === targetSlotId) continue;
            if (eqItemId === itemId) {
                return {
                    ok: false,
                    code: 'DUPLICATE_ITEM',
                    message: pickLang({
                        'zh-TW': '同一件量子鎧已穿戴於其他欄位，不可重複穿戴',
                        en: 'This exact Quantum Armor piece is already equipped in another slot',
                        ja: '同じ量子鎧は別枠に装備済みのため重複装着できません'
                    })
                };
            }
            const otherItem = getQuantumArmorItem(eqItemId);
            if (otherItem && otherItem.type === item.type) {
                sameTypeInOtherSlots += 1;
            }
        }

        const maxAllowed = Number(rule.maxEquipCount) || 1;
        if (sameTypeInOtherSlots >= maxAllowed) {
            return {
                ok: false,
                code: 'TYPE_LIMIT_EXCEEDED',
                message: pickLang({
                    'zh-TW': `同類型器具「${pickLang(rule.label)}」上限為 ${maxAllowed} 件，不可重複穿戴（僅手環、戒指、耳飾允許成對穿戴 2 件）`,
                    en: `Type limit (${maxAllowed}) reached for ${pickLang(rule.label)}. Only Bracelets, Rings, and Earrings allow 2.`,
                    ja: `同タイプ（${pickLang(rule.label)}）の上限は ${maxAllowed} 個です（腕輪・指輪・耳飾のみ 2 個可）。`
                })
            };
        }
        return { ok: true, item, rule };
    }

    function computeCharacterEffectiveStats(charId, save, charBaseObj, weaponObj) {
        const prof = getCharacterProfile(charId);
        const lv = Math.max(1, Number(save?.charLevels?.[charId]) || 1);
        const reconTier = Math.max(0, Math.min(6, Number(save?.charConstellations?.[charId]) || 0));
        const reconPct = reconTier >= 6 ? 100 : Math.round((reconTier / 6) * 100);
        const base = prof?.baseStats || {
            hp: Math.round(1080 * (charBaseObj?.atkBonus || 1)),
            atk: Math.round(115 * (charBaseObj?.atkBonus || 1)),
            def: 65,
            critRate: 0.12,
            stoneEfficiency: 1.0
        };

        let hp = Math.round(base.hp + (lv - 1) * 42);
        let atk = Math.round(base.atk + (lv - 1) * 8 + (Number(weaponObj?.atkAdd) || 0));
        let def = Math.round(base.def + (lv - 1) * 4);
        let critRate = Number(base.critRate) || 0.12;
        let stoneEfficiency = Number(base.stoneEfficiency) || 1.0;

        // 重構率加成（0~6 階）
        if (reconTier >= 1) atk = Math.round(atk * (1 + reconTier * 0.045));
        if (reconTier >= 3) critRate += 0.08;
        if (reconTier >= 4) stoneEfficiency += 0.18;
        if (reconTier >= 6) atk = Math.round(atk * 1.18);

        // 5 格量子鎧無形 BUFF 匯總
        const eqMap = (save?.equippedQuantumArmor && save.equippedQuantumArmor[charId]) || {};
        const equippedPieces = [];
        for (const slot of getQuantumArmorSlots()) {
            const itemId = eqMap[slot.id];
            if (!itemId) continue;
            const it = getQuantumArmorItem(itemId);
            if (!it || !it.stats) continue;
            equippedPieces.push({ slotId: slot.id, item: it });
            hp += Number(it.stats.hp) || 0;
            atk += Number(it.stats.atk) || 0;
            def += Number(it.stats.def) || 0;
            critRate += Number(it.stats.critRate) || 0;
            stoneEfficiency += Number(it.stats.stoneEfficiency) || 0;
        }

        return {
            level: lv,
            reconTier,
            reconPct,
            hp,
            atk,
            def,
            critRate: Math.min(0.95, critRate),
            stoneEfficiency: Number(stoneEfficiency.toFixed(2)),
            equippedPieces
        };
    }

    function rollDungeonQuantumArmorDrop(save) {
        const all = getQuantumArmorItems();
        if (!all.length) return null;
        const owned = new Set(Array.isArray(save?.recognizedQuantumArmor) ? save.recognizedQuantumArmor : []);
        const unowned = all.filter((i) => !owned.has(i.id));
        if (unowned.length === 0) return null;
        const pick = unowned[Math.floor(Math.random() * unowned.length)];
        return pick || null;
    }

    MODS.WorldData = {
        loadAllData,
        pickLang,
        getSevenElements,
        getElementMeta,
        renderElementSvg,
        getClassMeta,
        getCharacterProfile,
        getBooks,
        getBookById,
        getWorldviewCodex: () => (Array.isArray(store.classes?.worldviewCodex) ? store.classes.worldviewCodex : []),
        getAllClasses: () => (Array.isArray(store.classes?.classes) ? store.classes.classes : []),
        getQuantumArmorSlots,
        getQuantumArmorTypeRules,
        getQuantumArmorItems,
        getQuantumArmorItem,
        getStarterRecognizedQuantumArmorIds,
        validateQuantumArmorEquip,
        computeCharacterEffectiveStats,
        rollDungeonQuantumArmorDrop
    };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * LZHCard - 商業化分級方案、Google Play / App Store 內購驗證、2:8 金幣儲值、管理員特權與班級教師共享系統
 * 檔案：www/js/membership.js
 */
(function (global) {
    'use strict';

    const MEMBERSHIP_CYCLE_DAYS = 30;
    const MEMBERSHIP_CYCLE_MS = MEMBERSHIP_CYCLE_DAYS * 24 * 60 * 60 * 1000;
    const SHARED_WORKER_BASE = (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE)
        ? global.LZH_API_BASE.replace(/\/+$/, '')
        : 'https://lzhcard-server.tailee5605.ts.net';
    const ANDROID_PACKAGE_NAME = 'com.lzhcard.app';

    const MANDATORY_DISCLOSURE_TEXT = 'LZHCard 核心單字卡、FSRS 記憶排程、內建題庫測驗、本地離線拍照取詞與即時字幕直譯皆永久免費；雲端 AI 解析、AI 文章／考題出題、拍照 OCR 與語境字幕精修由會員方案或班級教師方案提供雲端運算配額。';

    const AI_QUOTA_MATRIX = {
        free: {
            priority: 1,
            priorityLabelKey: 'memPriorityStd',
            priorityLabelFallback: '標準模式（核心與離線永久免費）',
            daily: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
            monthly: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 }
        },
        supporter_30: {
            priority: 2,
            priorityLabelKey: 'memPriorityFast',
            priorityLabelFallback: '優先通道',
            daily: { def_fill: 40, article_gen: 5, vision_ocr: 5, fast_refine: 60 },
            monthly: { def_fill: 600, article_gen: 80, vision_ocr: 80, fast_refine: 800 }
        },
        supporter_90: {
            priority: 3,
            priorityLabelKey: 'memPriorityHigh',
            priorityLabelFallback: '高速優先',
            daily: { def_fill: 120, article_gen: 12, vision_ocr: 20, fast_refine: 250 },
            monthly: { def_fill: 1800, article_gen: 180, vision_ocr: 300, fast_refine: 3000 }
        },
        supporter_180: {
            priority: 4,
            priorityLabelKey: 'memPriorityVip',
            priorityLabelFallback: 'VIP 極速通道',
            daily: { def_fill: 300, article_gen: 25, vision_ocr: 50, fast_refine: 600 },
            monthly: { def_fill: 4500, article_gen: 400, vision_ocr: 750, fast_refine: 8000 }
        },
        teacher_class: {
            priority: 5,
            priorityLabelKey: 'memPriorityTeacher',
            priorityLabelFallback: '班級共享極速通道',
            daily: { def_fill: 600, article_gen: 60, vision_ocr: 80, fast_refine: 1000 },
            monthly: { def_fill: 12000, article_gen: 1200, vision_ocr: 1500, fast_refine: 15000 }
        }
    };

    // 亞普石真實儲值方案（僅限真實儲值取得，NT$ 1 = 4 亞普石；可 1:1 兌換次亞石或購買限定服裝）
    const COIN_TOPUP_PACKAGES = [
        { sku: 'lzhcard_coins_120', priceNtd: 30, coins: 120, appuStones: 120, badge: 'S', labelKey: 'topupPack120', labelFallback: '120 亞普石入門包' },
        { sku: 'lzhcard_coins_360', priceNtd: 90, coins: 360, appuStones: 360, badge: 'M', labelKey: 'topupPack360', labelFallback: '360 亞普石超值包', popular: true },
        { sku: 'lzhcard_coins_720', priceNtd: 180, coins: 720, appuStones: 720, badge: 'L', labelKey: 'topupPack720', labelFallback: '720 亞普石豪華包' },
        { sku: 'lzhcard_coins_1200', priceNtd: 300, coins: 1200, appuStones: 1200, badge: 'XL', labelKey: 'topupPack1200', labelFallback: '1,200 亞普石尊榮包' }
    ];

    const PLAY_MEMBERSHIP_SKUS = {
        supporter_30: { monthly: 'lzhcard_mem_starter_30d' },
        supporter_90: { monthly: 'lzhcard_mem_plus_30d' },
        supporter_180: { monthly: 'lzhcard_mem_pro_30d' },
        teacher_class: { monthly: 'lzhcard_mem_teacher_30d' }
    };

    // Apple App Store 內購 +10%（Exact 10% rounded to integer NT$，僅原生 iOS App 生效）
    const IOS_SKU_PRICE_MAP = {
        lzhcard_coins_120: 33,
        lzhcard_coins_360: 99,
        lzhcard_coins_720: 198,
        lzhcard_coins_1200: 330,
        lzhcard_mem_starter_30d: 43,
        lzhcard_mem_plus_30d: 109,
        lzhcard_mem_pro_30d: 219,
        lzhcard_mem_teacher_30d: 539
    };

    function getPlatformPriceNtd(basePriceNtd, skuId = '', platform = getPaymentPlatform()) {
        const base = Math.max(0, Math.round(Number(basePriceNtd) || 0));
        if (base <= 0) return 0;
        if (platform !== 'ios') return base;
        if (skuId && Object.prototype.hasOwnProperty.call(IOS_SKU_PRICE_MAP, skuId)) {
            return IOS_SKU_PRICE_MAP[skuId];
        }
        return Math.round(base * 1.1);
    }

    const COIN_REDEEM_PACKS = [
        {
            id: 'redeem_starter_30d',
            icon: '☕',
            costCoins: 160,
            titleKey: 'coinPackStarter30dTitle',
            titleFallback: '30 天 Starter 入門會員',
            descKey: 'coinPackStarter30dDesc',
            descFallback: '以 160 金幣開通 30 天入門會員（雲端拍照 OCR、字幕精修與專屬外觀）',
            credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
            trialDays: 0,
            fullMembershipDays: 30,
            fullMembershipTier: 'supporter_30'
        },
        {
            id: 'redeem_plus_30d',
            icon: '💎',
            costCoins: 400,
            titleKey: 'coinPackPlus30dTitle',
            titleFallback: '30 天 Plus 進階會員',
            descKey: 'coinPackPlus30dDesc',
            descFallback: '以 400 金幣開通 30 天進階會員（高配額、高速優先與鑽石外觀）',
            credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
            trialDays: 0,
            fullMembershipDays: 30,
            fullMembershipTier: 'supporter_90'
        },
        {
            id: 'redeem_pro_30d',
            icon: '👑',
            costCoins: 800,
            titleKey: 'coinPackPro30dTitle',
            titleFallback: '30 天 Pro 專業會員',
            descKey: 'coinPackPro30dDesc',
            descFallback: '以 800 金幣開通 30 天專業會員（最高配額、VIP 極速與皇冠外觀）',
            credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
            trialDays: 0,
            fullMembershipDays: 30,
            fullMembershipTier: 'supporter_180'
        },
        {
            id: 'redeem_teacher_30d',
            icon: '🎓',
            costCoins: 1960,
            titleKey: 'coinPackTeacher30dTitle',
            titleFallback: '30 天 班級教師方案 (Teacher Class)',
            descKey: 'coinPackTeacher30dDesc',
            descFallback: '以 1,960 金幣開通 30 天班級教師方案（全班上限 50 名學生共享雲端 AI 與班級挑戰出題特權）',
            credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
            trialDays: 0,
            fullMembershipDays: 30,
            fullMembershipTier: 'teacher_class'
        },
        {
            id: 'pack_trial_starter_7d',
            icon: '🎟️',
            costCoins: 80,
            titleKey: 'coinPackTrialTitle',
            titleFallback: '7 天 Starter 入門會員體驗卡',
            descKey: 'coinPackTrialDesc',
            descFallback: '立即體驗 7 天雲端 AI、拍照 OCR、語境字幕精修與暖陽金專屬外觀',
            credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
            trialDays: 7,
            fullMembershipDays: 0
        }
    ];

    const MEMBERSHIP_TIERS = {
        free: {
            id: 'free',
            priceNtd: 0,
            icon: '🌱',
            nameKey: 'memTierFreeName',
            name: '免費方案 (Free)',
            shortBadge: '',
            descKey: 'memTierFreeDesc',
            desc: '核心記憶卡、FSRS 排程、內建題庫、對戰、離線 OCR 與極速直譯永久免費；雲端 AI 需會員或加入教師班級共享。',
            badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700',
            cardAccentClass: 'border-slate-200 dark:border-slate-700',
            frameId: 'default',
            bannerId: 'default',
            titleId: 'newcomer',
            perks: [
                'FSRS 記憶排程、單字本、聊天、對戰與商城永久免費',
                '內建字典／離線 OCR 拍照取詞／Tier-1 即時字幕直譯永久免費',
                '加入具備「班級教師方案」的班級群組即可免費使用 AI 學習功能',
                '雲端 AI 解析、AI 考題、雲端拍照 OCR 需付費會員方案解鎖'
            ]
        },
        supporter_30: {
            id: 'supporter_30',
            priceNtd: 39,
            icon: '☕',
            nameKey: 'memTierStarterName',
            name: '入門方案 (Starter)',
            shortBadge: 'Starter 入門',
            descKey: 'memTierStarterDesc',
            desc: '高 CP 值日常學習首選！解鎖雲端 AI 填補、拍照 OCR 與語境字幕精修＋☕ 暖心贊助外觀。',
            badgeClass: 'bg-gradient-to-r from-amber-100 to-orange-100 text-amber-800 dark:from-amber-950/80 dark:to-orange-950/70 dark:text-amber-200 border-amber-300 dark:border-amber-700',
            cardAccentClass: 'border-amber-300 dark:border-amber-700',
            frameId: 'supporter_warm_amber',
            bannerId: 'supporter_warm_horizon',
            titleId: 'supporter_coffee',
            perks: [
                'AI 填補釋義例句：40 次/日（月上限 600 次）',
                'AI 產生測驗與考試題目：5 篇/日（月上限 80 篇）',
                'AI 雲端拍照識別：5 張/日（月上限 80 張）',
                'AI 字幕語境精修：60 句/日（月上限 800 句）',
                '解鎖 ☕ 暖陽金環頭像框、琥珀晨光橫幅與徽章'
            ]
        },
        supporter_90: {
            id: 'supporter_90',
            priceNtd: 99,
            icon: '💎',
            nameKey: 'memTierPlusName',
            name: '進階方案 (Plus)',
            shortBadge: 'Plus 進階',
            isPopular: true,
            descKey: 'memTierPlusDesc',
            desc: '最多學習者選擇！充足拍照熱區辨識與雙語字幕額度＋高速優先通道＋💎 鑽石外觀。',
            badgeClass: 'bg-gradient-to-r from-sky-100 to-indigo-100 text-indigo-800 dark:from-sky-950/80 dark:to-indigo-950/80 dark:text-sky-200 border-sky-300 dark:border-indigo-600',
            cardAccentClass: 'border-sky-400 dark:border-sky-600',
            frameId: 'supporter_sapphire_aura',
            bannerId: 'supporter_aurora_palace',
            titleId: 'supporter_diamond',
            perks: [
                'AI 填補釋義例句：120 次/日（月上限 1,800 次）',
                'AI 產生測驗與考試題目：12 篇/日（月上限 180 篇）',
                'AI 雲端拍照識別：20 張/日（月上限 300 張）',
                'AI 字幕語境精修：250 句/日（月上限 3,000 句）',
                '高速優先排隊＋解鎖 💎 蒼穹鑽石光環與極光殿堂橫幅'
            ]
        },
        supporter_180: {
            id: 'supporter_180',
            priceNtd: 199,
            icon: '👑',
            nameKey: 'memTierProName',
            name: '專業方案 (Pro)',
            shortBadge: 'Pro 專業',
            descKey: 'memTierProDesc',
            desc: '重度考生與影音精聽專武！最高個人配額、VIP 極速通道與全階皇冠外觀 100% 解除封印。',
            badgeClass: 'bg-gradient-to-r from-amber-200 via-rose-100 to-purple-100 text-purple-900 dark:from-amber-900/70 dark:via-rose-950/70 dark:to-purple-950/80 dark:text-amber-200 border-amber-400 dark:border-amber-500',
            cardAccentClass: 'border-purple-400 dark:border-purple-500',
            frameId: 'supporter_celestial_crown',
            bannerId: 'supporter_imperial_aurora',
            titleId: 'supporter_crown',
            perks: [
                'AI 填補釋義例句：300 次/日（月上限 4,500 次）',
                'AI 產生測驗與考試題目：25 篇/日（月上限 400 篇）',
                'AI 雲端拍照識別：50 張/日（月上限 750 張）',
                'AI 字幕語境精修：600 句/日（月上限 8,000 句）',
                'VIP 極速通道＋解鎖 👑 星曜皇冠與皇家極光宮殿橫幅'
            ]
        },
        teacher_class: {
            id: 'teacher_class',
            priceNtd: 490,
            icon: '🎓',
            nameKey: 'memTierTeacherName',
            name: '班級教師方案 (Teacher Class)',
            shortBadge: 'Teacher 班級教師',
            isTeacherBadge: true,
            descKey: 'memTierTeacherDesc',
            desc: '專為學校與補習班教師設計！老師一人訂閱 NT$ 490／月，班級群組內最多 50 位學生全班免個人會員直接共享雲端 AI。',
            badgeClass: 'bg-gradient-to-r from-emerald-100 via-teal-100 to-sky-100 text-emerald-900 dark:from-emerald-950/90 dark:via-teal-950/80 dark:to-sky-950/80 dark:text-emerald-200 border-emerald-400 dark:border-emerald-500',
            cardAccentClass: 'border-emerald-400 dark:border-emerald-500',
            frameId: 'supporter_celestial_crown',
            bannerId: 'supporter_imperial_aurora',
            titleId: 'supporter_crown',
            perks: [
                '教師購買一人方案，班級群組上限 50 名學生全班免付費共享雲端 AI',
                '支援群組挑戰使用「考試模式 AI 閱讀／克漏字／翻譯出題」',
                'AI 填補釋義例句：600 次/日（月上限 12,000 次）',
                'AI 產生文章／考題：60 篇/日（月上限 1,200 篇）',
                'AI 拍照識別 80 張/日 ＋ 字幕精修 1,000 句/日 ＋ 全階教師專屬外觀'
            ]
        }
    };

    const TIER_ORDER = ['free', 'supporter_30', 'supporter_90', 'supporter_180', 'teacher_class'];
    const VALID_FEATURES = ['def_fill', 'article_gen', 'vision_ocr', 'fast_refine'];

    let expiryMonitorTimer = null;
    let isPurchasing = false;

    function getMemLang() {
        try {
            const raw = (typeof global.getCurrentLanguage === 'function' ? global.getCurrentLanguage() : '')
                || localStorage.getItem('lzhcard_native_lang')
                || localStorage.getItem('user_native_lang')
                || localStorage.getItem('lzhcard_ui_lang')
                || 'zh-TW';
            const low = String(raw || '').toLowerCase();
            if (low.startsWith('ja')) return 'ja';
            if (low.startsWith('en')) return 'en';
        } catch (e) {}
        return 'zh-TW';
    }

    function trMem(zh, en, ja) {
        const lang = getMemLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    const TIER_SHORT_BADGE_KEYS = {
        supporter_30: 'memShortStarter',
        supporter_90: 'memShortPlus',
        supporter_180: 'memShortPro',
        teacher_class: 'memShortTeacher'
    };

    const TIER_PERKS_I18N = {
        free: {
            en: [
                'FSRS scheduling, decks, chat, duels & Store are free forever',
                'Built-in dictionary / offline OCR capture / instant subtitles free forever',
                'Join a Teacher Class group to enjoy shared Cloud AI for free',
                'Cloud AI definitions, AI exams & Cloud OCR require a paid plan'
            ],
            ja: [
                'FSRS学習・単語帳・チャット・対戦・ストアは永久無料',
                '内蔵辞典／オフラインOCR／即時字幕翻訳も永久無料',
                '教師クラスグループ参加でクラウドAIを無料共有可能',
                'クラウドAI解析・AI試験生成・クラウドOCRは有料プラン対象'
            ]
        },
        supporter_30: {
            en: [
                'AI Definitions & Sentences: 40/day (600/mo)',
                'AI Quizzes & Exam Generator: 5/day (80/mo)',
                'Cloud Photo OCR: 5 photos/day (80/mo)',
                'AI Subtitle Refinement: 60 lines/day (800/mo)',
                'Unlocks ☕ Warm Sun Halo frame, Amber Horizon banner & badge'
            ],
            ja: [
                'AI 意味・例文補完：40回/日（月600回）',
                'AI 試験・問題生成：5回/日（月80回）',
                'AI クラウド写真OCR：5枚/日（月80枚）',
                'AI 字幕文脈補正：60文/日（月800文）',
                '☕ 陽だまりゴールド枠・琥珀の朝光バナー＆バッジ解放'
            ]
        },
        supporter_90: {
            en: [
                'AI Definitions & Sentences: 120/day (1,800/mo)',
                'AI Quizzes & Exam Generator: 12/day (180/mo)',
                'Cloud Photo OCR: 20 photos/day (300/mo)',
                'AI Subtitle Refinement: 250 lines/day (3,000/mo)',
                'Priority queue + 💎 Azure Diamond Aura & Aurora Palace banner'
            ],
            ja: [
                'AI 意味・例文補完：120回/日（月1,800回）',
                'AI 試験・問題生成：12回/日（月180回）',
                'AI クラウド写真OCR：20枚/日（月300枚）',
                'AI 字幕文脈補正：250文/日（月3,000文）',
                '高速優先レーン＋💎 蒼穹ダイヤオーラ＆オーロラ宮殿解放'
            ]
        },
        supporter_180: {
            en: [
                'AI Definitions & Sentences: 300/day (4,500/mo)',
                'AI Quizzes & Exam Generator: 25/day (400/mo)',
                'Cloud Photo OCR: 50 photos/day (750/mo)',
                'AI Subtitle Refinement: 600 lines/day (8,000/mo)',
                'VIP Express queue + 👑 Celestial Crown & Imperial Aurora banner'
            ],
            ja: [
                'AI 意味・例文補完：300回/日（月4,500回）',
                'AI 試験・問題生成：25回/日（月400回）',
                'AI クラウド写真OCR：50枚/日（月750枚）',
                'AI 字幕文脈補正：600文/日（月8,000文）',
                'VIP 最速レーン＋👑 星曜クラウン＆ロイヤルオーロラ解放'
            ]
        },
        teacher_class: {
            en: [
                '1 Teacher plan shares Cloud AI with up to 50 students in class',
                'Supports AI Reading / Cloze / Translation Exam challenges for classes',
                'AI Definitions & Sentences: 600/day (12,000/mo)',
                'AI Articles & Exams: 60/day (1,200/mo)',
                'Cloud Photo OCR 80/day + Subtitle Refinement 1,000/day + All cosmetics'
            ],
            ja: [
                '先生1人の契約でクラス最大50名の生徒全員がクラウドAIを共有可能',
                'クラス課題でのAI長文読解・空所補充・翻訳問題作成に対応',
                'AI 意味・例文補完：600回/日（月12,000回）',
                'AI 長文・試験生成：60回/日（月1,200回）',
                'AI写真OCR 80枚/日＋字幕補正 1,000文/日＋全限定外観解放'
            ]
        }
    };

    function getLocalizedTierShortBadge(tierMeta) {
        if (!tierMeta) return '';
        const k = TIER_SHORT_BADGE_KEYS[tierMeta.id];
        if (k) return memTr(k, tierMeta.shortBadge || tierMeta.name);
        return tierMeta.shortBadge || memTr(tierMeta.nameKey, tierMeta.name);
    }

    function getLocalizedTierPerks(tierMeta) {
        const lang = getMemLang();
        if (lang !== 'zh-TW' && TIER_PERKS_I18N[tierMeta.id] && TIER_PERKS_I18N[tierMeta.id][lang]) {
            return TIER_PERKS_I18N[tierMeta.id][lang];
        }
        return tierMeta.perks || [];
    }

    function memTr(key, fallback, params = null) {
        let text = fallback;
        if (typeof global.t === 'function') {
            const res = global.t(key, params || {});
            if (res && res !== key) text = res;
        }
        if (params && typeof text === 'string') {
            Object.keys(params).forEach((k) => {
                text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), params[k]);
            });
        }
        return text;
    }

    function escapeMemHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function isAdminAccount(userObj = global.userData) {
        if (!userObj || typeof userObj !== 'object') return false;
        return userObj.role === 'admin' || userObj.isAdmin === true;
    }

    function getTaiwanDateKeys(nowMs = Date.now()) {
        const utc8 = new Date(nowMs + 8 * 60 * 60 * 1000);
        const y = utc8.getUTCFullYear();
        const m = String(utc8.getUTCMonth() + 1).padStart(2, '0');
        const d = String(utc8.getUTCDate()).padStart(2, '0');
        return {
            dailyDate: `${y}-${m}-${d}`,
            monthlyKey: `${y}-${m}`
        };
    }

    function formatYmdDate(ts) {
        if (!ts || !Number.isFinite(Number(ts))) return '';
        const utc8 = new Date(Number(ts) + 8 * 60 * 60 * 1000);
        const y = utc8.getUTCFullYear();
        const m = String(utc8.getUTCMonth() + 1).padStart(2, '0');
        const d = String(utc8.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function formatExpiryDate(ts) {
        if (!ts || !Number.isFinite(Number(ts))) return '';
        const d = new Date(Number(ts));
        return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }

    function getTierMeta(tierId) {
        return MEMBERSHIP_TIERS[tierId] || MEMBERSHIP_TIERS.free;
    }

    function getTierQuotaConfig(tierId) {
        return AI_QUOTA_MATRIX[tierId] || AI_QUOTA_MATRIX.free;
    }

    function getActiveClassroomSponsor() {
        try {
            if (global.ClassroomEngine && typeof global.ClassroomEngine.getActiveSponsor === 'function') {
                return global.ClassroomEngine.getActiveSponsor() || null;
            }
        } catch (e) {}
        return null;
    }

    /**
     * 解析目前會員、金幣體驗卡與管理員特權後的有效等級
     */
    function resolveActiveMembership(input = null, now = Date.now()) {
        if (input && typeof input === 'object' && isAdminAccount(input)) {
            return {
                tier: 'teacher_class',
                priceNtd: MEMBERSHIP_TIERS.teacher_class.priceNtd,
                isActive: true,
                isSupporter: true,
                isAdmin: true,
                expired: false,
                startedAt: 0,
                expiresAt: now + 3650 * 86400000,
                remainingDays: 999,
                isCoinTrial: false,
                meta: MEMBERSHIP_TIERS.teacher_class
            };
        }

        if (!input) {
            return {
                tier: 'free',
                priceNtd: 0,
                isActive: false,
                isSupporter: false,
                isAdmin: false,
                expired: false,
                startedAt: 0,
                expiresAt: 0,
                remainingDays: 0,
                isCoinTrial: false,
                meta: MEMBERSHIP_TIERS.free
            };
        }

        const isOuterUserObj = typeof input === 'object' && input.membership && typeof input.membership === 'object';
        const raw = isOuterUserObj
            ? input.membership
            : (typeof input === 'string' ? { tier: input, expiresAt: 0 } : input);

        const rawTier = String(raw.tier || raw.membershipTier || 'free').trim();
        let resolvedTier = MEMBERSHIP_TIERS[rawTier] ? rawTier : 'free';
        const expiresAt = Number(raw.expiresAt ?? raw.membershipExpiresAt) || 0;
        const startedAt = Number(raw.startedAt) || 0;
        let expired = false;

        if (resolvedTier !== 'free') {
            if (expiresAt > 0 && expiresAt <= now) {
                expired = true;
                resolvedTier = 'free';
            } else if (expiresAt <= 0 && startedAt > 0 && (startedAt + MEMBERSHIP_CYCLE_MS) <= now) {
                expired = true;
                resolvedTier = 'free';
            }
        }

        let isCoinTrial = false;
        let effectiveExpiresAt = expiresAt > 0 ? expiresAt : (startedAt > 0 ? startedAt + MEMBERSHIP_CYCLE_MS : 0);
        const boost = isOuterUserObj && input.coinBoost && typeof input.coinBoost === 'object' ? input.coinBoost : null;
        if (boost && boost.trialTier && MEMBERSHIP_TIERS[boost.trialTier] && Number(boost.trialExpiresAt) > now) {
            const baseIdx = TIER_ORDER.indexOf(resolvedTier);
            const trialIdx = TIER_ORDER.indexOf(boost.trialTier);
            if (trialIdx > baseIdx) {
                resolvedTier = boost.trialTier;
                isCoinTrial = true;
                effectiveExpiresAt = Number(boost.trialExpiresAt);
            }
        }

        if (resolvedTier === 'free') {
            return {
                tier: 'free',
                previousTier: expired ? rawTier : undefined,
                priceNtd: 0,
                isActive: false,
                isSupporter: false,
                isAdmin: false,
                expired,
                startedAt,
                expiresAt: expired ? (expiresAt || (startedAt + MEMBERSHIP_CYCLE_MS)) : 0,
                remainingDays: 0,
                isCoinTrial: false,
                meta: MEMBERSHIP_TIERS.free
            };
        }

        const tierMeta = MEMBERSHIP_TIERS[resolvedTier];
        const remainingMs = effectiveExpiresAt > 0 ? Math.max(0, effectiveExpiresAt - now) : MEMBERSHIP_CYCLE_MS;
        const remainingDays = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));

        return {
            tier: tierMeta.id,
            priceNtd: tierMeta.priceNtd,
            isActive: true,
            isSupporter: true,
            isAdmin: false,
            expired: false,
            startedAt,
            expiresAt: effectiveExpiresAt,
            remainingDays,
            isCoinTrial,
            meta: tierMeta
        };
    }

    function ensureMembershipDefaults(userDataObj = global.userData) {
        if (!userDataObj || typeof userDataObj !== 'object') return null;
        if (!userDataObj.membership || typeof userDataObj.membership !== 'object') {
            userDataObj.membership = {
                tier: 'free',
                tierPriceNtd: 0,
                startedAt: 0,
                expiresAt: 0,
                billingCycle: 'monthly',
                totalDonatedNtd: 0,
                autoDowngradedAt: 0
            };
        }
        const m = userDataObj.membership;
        if (!MEMBERSHIP_TIERS[m.tier]) m.tier = 'free';
        if (!Number.isFinite(Number(m.tierPriceNtd))) m.tierPriceNtd = MEMBERSHIP_TIERS[m.tier].priceNtd;
        if (!Number.isFinite(Number(m.startedAt))) m.startedAt = 0;
        if (!Number.isFinite(Number(m.expiresAt))) m.expiresAt = 0;
        if (!Number.isFinite(Number(m.totalDonatedNtd))) m.totalDonatedNtd = 0;
        if (!Number.isFinite(Number(m.autoDowngradedAt))) m.autoDowngradedAt = 0;
        if (!Array.isArray(userDataObj.membershipHistory)) {
            userDataObj.membershipHistory = [];
        }
        if (!Array.isArray(userDataObj.purchasedCosmetics)) {
            userDataObj.purchasedCosmetics = [];
        }

        const { dailyDate, monthlyKey } = getTaiwanDateKeys();
        if (!userDataObj.aiUsage || typeof userDataObj.aiUsage !== 'object') {
            userDataObj.aiUsage = {
                dailyDate,
                monthlyKey,
                daily: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 },
                monthly: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 }
            };
        }
        const usage = userDataObj.aiUsage;
        if (usage.dailyDate !== dailyDate) {
            usage.dailyDate = dailyDate;
            usage.daily = { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };
        } else if (!usage.daily || typeof usage.daily !== 'object') {
            usage.daily = { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };
        }
        if (usage.monthlyKey !== monthlyKey) {
            usage.monthlyKey = monthlyKey;
            usage.monthly = { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };
        } else if (!usage.monthly || typeof usage.monthly !== 'object') {
            usage.monthly = { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };
        }

        if (!userDataObj.coinBoost || typeof userDataObj.coinBoost !== 'object') {
            userDataObj.coinBoost = {
                trialTier: 'free',
                trialExpiresAt: 0,
                credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 }
            };
        }
        if (!userDataObj.coinBoost.credits || typeof userDataObj.coinBoost.credits !== 'object') {
            userDataObj.coinBoost.credits = { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };
        }
        VALID_FEATURES.forEach((f) => {
            usage.daily[f] = Math.max(0, Number(usage.daily[f]) || 0);
            usage.monthly[f] = Math.max(0, Number(usage.monthly[f]) || 0);
            userDataObj.coinBoost.credits[f] = Math.max(0, Number(userDataObj.coinBoost.credits[f]) || 0);
        });
        return m;
    }

    function getQuotaSnapshot() {
        const u = global.userData || (global.userData = {});
        ensureMembershipDefaults(u);
        const now = Date.now();
        const admin = isAdminAccount(u);
        const status = resolveActiveMembership(u, now);
        const cfg = getTierQuotaConfig(status.tier);
        const usage = u.aiUsage;
        const credits = (u.coinBoost && u.coinBoost.credits) || { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 };
        const sponsor = getActiveClassroomSponsor();
        const classSponsored = Boolean(sponsor && sponsor.chatId);

        const remainingDaily = {};
        const remainingMonthly = {};
        VALID_FEATURES.forEach((f) => {
            const extra = Math.max(0, Number(credits[f]) || 0);
            if (admin) {
                remainingDaily[f] = 999999;
                remainingMonthly[f] = 999999;
            } else if (classSponsored && status.tier === 'free') {
                remainingDaily[f] = 999;
                remainingMonthly[f] = 999;
            } else {
                remainingDaily[f] = Math.max(0, (cfg.daily[f] || 0) - (usage.daily[f] || 0)) + extra;
                remainingMonthly[f] = Math.max(0, (cfg.monthly[f] || 0) - (usage.monthly[f] || 0)) + extra;
            }
        });

        return {
            tier: status.tier,
            isSupporter: status.isSupporter,
            isAdmin: admin,
            classSponsored,
            classSponsor: sponsor,
            priority: admin ? 5 : cfg.priority,
            dailyDate: usage.dailyDate,
            monthlyKey: usage.monthlyKey,
            daily: { ...usage.daily },
            monthly: { ...usage.monthly },
            limits: { daily: { ...cfg.daily }, monthly: { ...cfg.monthly } },
            credits: { ...credits },
            trialTier: (u.coinBoost && Number(u.coinBoost.trialExpiresAt) > now) ? u.coinBoost.trialTier : 'free',
            trialExpiresAt: (u.coinBoost && Number(u.coinBoost.trialExpiresAt) > now) ? Number(u.coinBoost.trialExpiresAt) : 0,
            remainingDaily,
            remainingMonthly
        };
    }

    function canConsumeAiQuota(feature = 'def_fill', options = {}) {
        if (isAdminAccount(global.userData)) {
            return { allowed: true, isAdmin: true, tier: 'teacher_class', remaining: 999999 };
        }
        const snap = getQuotaSnapshot();
        const f = VALID_FEATURES.includes(feature) ? feature : 'def_fill';
        const remD = snap.remainingDaily[f] || 0;
        const remM = snap.remainingMonthly[f] || 0;
        if (snap.tier !== 'free' && remD > 0 && remM > 0) {
            return {
                allowed: true,
                isAdmin: false,
                tier: snap.tier,
                remaining: Math.min(remD, remM),
                dailyLimit: snap.limits.daily[f] || 0,
                monthlyLimit: snap.limits.monthly[f] || 0
            };
        }
        const explicitGroupId = options && options.classGroupId ? String(options.classGroupId).trim() : '';
        const sponsorGroupId = explicitGroupId || (snap.classSponsor && snap.classSponsor.chatId) || '';
        if (sponsorGroupId) {
            return {
                allowed: true,
                isAdmin: false,
                classSponsored: true,
                classGroupId: sponsorGroupId,
                tier: 'teacher_class',
                remaining: 999,
                dailyLimit: AI_QUOTA_MATRIX.teacher_class.daily[f] || 0,
                monthlyLimit: AI_QUOTA_MATRIX.teacher_class.monthly[f] || 0
            };
        }
        const allowed = remD > 0 && remM > 0;
        return {
            allowed,
            isAdmin: false,
            tier: snap.tier,
            remaining: Math.min(remD, remM),
            dailyLimit: snap.limits.daily[f] || 0,
            monthlyLimit: snap.limits.monthly[f] || 0
        };
    }

    function consumeLocalQuota(feature = 'def_fill') {
        if (isAdminAccount(global.userData)) return;
        const u = global.userData || (global.userData = {});
        ensureMembershipDefaults(u);
        const f = VALID_FEATURES.includes(feature) ? feature : 'def_fill';
        const snap = getQuotaSnapshot();
        const dLim = snap.limits.daily[f] || 0;
        const mLim = snap.limits.monthly[f] || 0;
        if ((u.aiUsage.daily[f] || 0) < dLim && (u.aiUsage.monthly[f] || 0) < mLim) {
            u.aiUsage.daily[f] = (u.aiUsage.daily[f] || 0) + 1;
            u.aiUsage.monthly[f] = (u.aiUsage.monthly[f] || 0) + 1;
        } else if ((u.coinBoost.credits[f] || 0) > 0) {
            u.coinBoost.credits[f] = Math.max(0, (u.coinBoost.credits[f] || 0) - 1);
        }
    }

    function syncQuotaFromServer(serverQuota) {
        if (!serverQuota || typeof serverQuota !== 'object') return;
        const u = global.userData || (global.userData = {});
        ensureMembershipDefaults(u);
        if (serverQuota.isAdmin === true) u.isAdmin = true;
        if (serverQuota.dailyDate) u.aiUsage.dailyDate = serverQuota.dailyDate;
        if (serverQuota.monthlyKey) u.aiUsage.monthlyKey = serverQuota.monthlyKey;
        if (serverQuota.daily && typeof serverQuota.daily === 'object') {
            VALID_FEATURES.forEach((f) => {
                if (serverQuota.daily[f] !== undefined) u.aiUsage.daily[f] = Math.max(0, Number(serverQuota.daily[f]) || 0);
            });
        }
        if (serverQuota.monthly && typeof serverQuota.monthly === 'object') {
            VALID_FEATURES.forEach((f) => {
                if (serverQuota.monthly[f] !== undefined) u.aiUsage.monthly[f] = Math.max(0, Number(serverQuota.monthly[f]) || 0);
            });
        }
        if (serverQuota.credits && typeof serverQuota.credits === 'object') {
            VALID_FEATURES.forEach((f) => {
                if (serverQuota.credits[f] !== undefined) u.coinBoost.credits[f] = Math.max(0, Number(serverQuota.credits[f]) || 0);
            });
        }
        if (serverQuota.trialTier && serverQuota.trialExpiresAt !== undefined) {
            u.coinBoost.trialTier = serverQuota.trialTier;
            u.coinBoost.trialExpiresAt = Number(serverQuota.trialExpiresAt) || 0;
        }
        const body = document.getElementById('membershipModalBody');
        const modal = document.getElementById('membershipModal');
        if (body && modal && !modal.classList.contains('hidden')) {
            renderMembershipModalBody();
        }
        if (global.LZHEntitlements && typeof global.LZHEntitlements.notifyStateChange === 'function') {
            global.LZHEntitlements.notifyStateChange('quota_synced');
        }
    }

    async function refreshQuotaStatusFromServer() {
        try {
            const authUser = (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) ? firebase.auth().currentUser : null;
            if (!authUser || authUser.isAnonymous || typeof authUser.getIdToken !== 'function') return null;
            const token = await authUser.getIdToken(false);
            const res = await fetch(`${SHARED_WORKER_BASE}/ai/quota-status`, {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) return null;
            const data = await res.json();
            if (data && data.quota) {
                syncQuotaFromServer(data.quota);
                return data.quota;
            }
        } catch (e) {}
        return null;
    }

    function showQuotaUpgradePrompt(feature = 'def_fill') {
        const featureNames = {
            def_fill: memTr('quotaFeatDefFill', 'AI 填補釋義例句'),
            article_gen: memTr('quotaFeatArticle', 'AI 產生文章出題'),
            vision_ocr: memTr('quotaFeatVision', 'AI 雲端拍照識別'),
            fast_refine: memTr('quotaFeatSubtitle', 'AI 即時字幕精修')
        };
        const label = featureNames[feature] || 'AI 功能';
        const msg = memTr('toastQuotaExceededHint', '{feat} 需要有效會員或由班級教師方案提供（已自動維持離線／免費功能）。請於會員頁升級方案或使用商店金幣兌換！', { feat: label });
        if (typeof global.showToast === 'function') {
            global.showToast(msg, 'warning');
        }
    }

    function stripExpiredSupporterCosmetics(userDataObj = global.userData, activePriceNtd = 0) {
        if (!userDataObj || !userDataObj.cosmetics) return false;
        if (isAdminAccount(userDataObj)) return false;
        const catalog = global.PROFILE_COSMETIC_CATALOG || {};
        let changed = false;

        const checkField = (listKey, equipKey, defaultVal) => {
            const equippedId = userDataObj.cosmetics[equipKey];
            const item = Array.isArray(catalog[listKey]) ? catalog[listKey].find(x => x.id === equippedId) : null;
            if (item && item.supporterOnly && (Number(item.minTierNtd) || 0) > activePriceNtd) {
                userDataObj.cosmetics[equipKey] = defaultVal;
                changed = true;
            }
        };

        checkField('frames', 'frame', 'default');
        checkField('banners', 'banner', 'default');
        checkField('titles', 'title', 'newcomer');
        return changed;
    }

    async function checkMembershipExpiration(options = {}) {
        const { silent = false, sync = true } = options || {};
        const u = global.userData;
        if (!global.__authInitialLoadDone || !u || !u.uid || !u.membership || isAdminAccount(u)) return false;

        const resolved = resolveActiveMembership(u, Date.now());
        if (resolved.expired && u.membership.tier !== 'free') {
            u.membership.tier = 'free';
            u.membership.tierPriceNtd = 0;
            u.membership.autoDowngradedAt = Date.now();
            stripExpiredSupporterCosmetics(u, resolved.priceNtd);

            if (typeof global.applyNavAvatarFrame === 'function') global.applyNavAvatarFrame();
            if (typeof global.renderProfileSection === 'function' && global.currentTab === 'profile') {
                global.renderProfileSection();
            }

            if (sync) {
                if (typeof global.saveUserData === 'function') await global.saveUserData();
                if (typeof global.syncMyPublicProfile === 'function') await global.syncMyPublicProfile(true);
                if (typeof global.writeCurrentUserOnlineStatus === 'function') global.writeCurrentUserOnlineStatus();
            }

            if (!silent && typeof global.showToast === 'function') {
                global.showToast(
                    memTr('toastMembershipExpired', '訂閱期已滿並自動恢復為免費方案，核心記憶功能與離線翻譯仍永久免費！'),
                    'info'
                );
            }
            if (global.LZHEntitlements && typeof global.LZHEntitlements.notifyStateChange === 'function') {
                global.LZHEntitlements.notifyStateChange('membership_expired');
            }
            return true;
        }

        if (stripExpiredSupporterCosmetics(u, resolved.priceNtd)) {
            if (typeof global.applyNavAvatarFrame === 'function') global.applyNavAvatarFrame();
            if (sync && typeof global.saveUserData === 'function') {
                global.saveUserData();
            }
            if (global.LZHEntitlements && typeof global.LZHEntitlements.notifyStateChange === 'function') {
                global.LZHEntitlements.notifyStateChange('cosmetics_stripped');
            }
        }
        return false;
    }

    function getMyMembershipStatus() {
        const u = global.userData || {};
        ensureMembershipDefaults(u);
        return resolveActiveMembership(u, Date.now());
    }

    function getEffectiveTier() {
        const u = global.userData || {};
        if (isAdminAccount(u)) return 'teacher_class';
        return getMyMembershipStatus().tier || 'free';
    }

    function getMyOnlineMembershipPayload() {
        const status = getMyMembershipStatus();
        return {
            membershipTier: status.tier,
            membershipExpiresAt: status.expiresAt || 0
        };
    }

    function renderBadgeHtml(input, options = {}) {
        const { size = 'xs', showFree = false, extraClass = '', monochrome = false } = options || {};
        const status = resolveActiveMembership(input, Date.now());
        if (!status.isSupporter && !showFree) return '';

        const meta = status.meta || MEMBERSHIP_TIERS.free;
        const label = status.isAdmin
            ? memTr('memAdminVipBadge', '管理員 VIP')
            : (status.isSupporter ? getLocalizedTierShortBadge(meta) : memTr('memFreeShort', '免費方案'));
        const sizeClass = size === 'sm'
            ? 'px-2.5 py-0.5 text-[11px] gap-1'
            : (size === '2xs' ? 'px-1.5 py-0.2 text-[9px] gap-0.5' : 'px-2 py-0.5 text-[10px] gap-1');

        if (monochrome) {
            return `<span class="inline-flex items-center rounded-full font-semibold border border-black/[0.1] dark:border-white/[0.16] bg-black/[0.05] dark:bg-white/[0.1] text-slate-900 dark:text-white shrink-0 ${sizeClass} ${extraClass}" title="${escapeMemHtml(meta.name)}"><span>${escapeMemHtml(label)}</span></span>`;
        }
        return `<span class="inline-flex items-center rounded-full font-extrabold border shrink-0 shadow-2xs ${meta.badgeClass} ${sizeClass} ${extraClass}" title="${escapeMemHtml(meta.name)}"><span>${meta.icon}</span><span>${escapeMemHtml(label)}</span></span>`;
    }

    function isGuestSession() {
        if (typeof global.isGuestUser === 'function') return global.isGuestUser();
        const isFirebaseUser = typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser;
        return !isFirebaseUser || localStorage.getItem('lzhcard_guest_mode') === 'true';
    }

    function getPaymentPlatform() {
        try {
            if (global.LZHDesktopWidget && global.LZHDesktopWidget.isElectron) {
                return 'web';
            }
            if (typeof document !== 'undefined' && document.documentElement) {
                if (
                    document.documentElement.getAttribute('data-widget-mode') === 'desktop' ||
                    document.documentElement.dataset?.widgetMode === 'desktop'
                ) {
                    return 'web';
                }
            }
            if (typeof window !== 'undefined' && window.location && window.location.search) {
                const params = new URLSearchParams(window.location.search);
                if (params.get('widget') === 'desktop') return 'web';
            }
            const cap = global.Capacitor;
            if (cap) {
                const isNative = typeof cap.isNativePlatform === 'function'
                    ? Boolean(cap.isNativePlatform())
                    : Boolean(cap.isNative);
                if (!isNative) return 'web';
                const capPlatform = typeof cap.getPlatform === 'function'
                    ? String(cap.getPlatform() || '').toLowerCase()
                    : '';
                if (capPlatform === 'android') return 'android';
                if (capPlatform === 'ios') return 'ios';
            }
        } catch (e) {}
        return 'web';
    }

    function getPlayBillingPlugin() {
        const plugins = global.Capacitor && global.Capacitor.Plugins;
        return (plugins && plugins.PlayBilling) ? plugins.PlayBilling : null;
    }

    function getIosStoreKitPlugin() {
        const plugins = global.Capacitor && global.Capacitor.Plugins;
        if (plugins) {
            if (plugins.StoreKit) return { type: 'capacitor', plugin: plugins.StoreKit };
            if (plugins.AppleIAP) return { type: 'capacitor', plugin: plugins.AppleIAP };
            if (plugins.AppleBilling) return { type: 'capacitor', plugin: plugins.AppleBilling };
            if (plugins.InAppPurchase) return { type: 'capacitor', plugin: plugins.InAppPurchase };
            if (plugins.InAppPurchase2) return { type: 'capacitor', plugin: plugins.InAppPurchase2 };
        }
        if (global.CdvPurchase && global.CdvPurchase.store) {
            return { type: 'cdvpurchase', store: global.CdvPurchase.store };
        }
        return null;
    }

    function syncClientPostPurchaseState(data) {
        const u = global.userData || (global.userData = {});
        ensureMembershipDefaults(u);
        const prevCoins = Number(u.coins) || 0;
        if (typeof data.coins === 'number') u.coins = data.coins;
        if (typeof data.newCoins === 'number') u.coins = data.newCoins;
        const deltaCoins = Math.max(0, (Number(u.coins) || 0) - prevCoins);
        const appuAdded = Number(data.appuStonesAdded || data.appuAdded || (data.topupSku ? deltaCoins : 0)) || 0;
        if (typeof data.appuStones === 'number') {
            u.appuStones = data.appuStones;
        } else if (appuAdded > 0) {
            u.appuStones = (Number(u.appuStones) || 0) + appuAdded;
            // 若是真實儲值包入帳，改歸類進亞普石而非直接發金幣
            u.coins = prevCoins;
        }
        if (appuAdded > 0 && global.LZHGamification && typeof global.LZHGamification.addCurrency === 'function') {
            global.LZHGamification.addCurrency('appuStones', appuAdded, trMem('實名儲值入帳', 'Top-Up Credited', 'チャージ完了'));
        }
        if (data.membership && typeof data.membership === 'object') {
            u.membership = { ...u.membership, ...data.membership };
        }
        if (Array.isArray(data.membershipHistory)) {
            u.membershipHistory = data.membershipHistory;
        }
        if (data.cosmetics && typeof data.cosmetics === 'object') {
            u.cosmetics = { ...u.cosmetics, ...data.cosmetics };
        }
        if (Array.isArray(data.purchasedCosmetics)) {
            u.purchasedCosmetics = data.purchasedCosmetics;
        }
        if (data.coinBoost && typeof data.coinBoost === 'object') {
            u.coinBoost = data.coinBoost;
        }
        if (data.quota) {
            syncQuotaFromServer(data.quota);
        }

        if (typeof global.updateUserCoinsUI === 'function') global.updateUserCoinsUI();
        if (typeof global.applyNavAvatarFrame === 'function') global.applyNavAvatarFrame();
        if (typeof global.syncMyPublicProfile === 'function') global.syncMyPublicProfile(true);
        if (typeof global.writeCurrentUserOnlineStatus === 'function') global.writeCurrentUserOnlineStatus();
        if (typeof global.renderProfileSection === 'function') global.renderProfileSection();
        if (typeof global.syncConfigToNativeOverlay === 'function') global.syncConfigToNativeOverlay();
        if (global.LZHEntitlements && typeof global.LZHEntitlements.notifyStateChange === 'function') {
            global.LZHEntitlements.notifyStateChange('post_purchase_sync');
        }
        if (global.LZHReferral && typeof global.LZHReferral.refreshMyReferral === 'function') {
            global.LZHReferral.refreshMyReferral({ autoClaimPending: false }).catch(() => {});
        }
        renderMembershipModalBody();
    }

    async function verifyAndFulfillPlayPurchase(purchase) {
        if (!purchase || !purchase.purchaseToken || !purchase.productId) {
            throw new Error('Google Play 回傳的購買憑證無效');
        }
        const authUser = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
        if (!authUser || authUser.isAnonymous) {
            throw new Error(memTr('toastMemLoginRequired', '請先使用 Google 帳號登入後即可進行付款驗證！'));
        }
        const idToken = await authUser.getIdToken(false);

        const res = await fetch(`${SHARED_WORKER_BASE}/api/verify-purchase/android`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${idToken}`
            },
            body: JSON.stringify({
                productId: purchase.productId,
                purchaseToken: purchase.purchaseToken,
                orderId: purchase.orderId || '',
                packageName: ANDROID_PACKAGE_NAME
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
            throw new Error(data.error || `購買驗證失敗 (HTTP ${res.status})`);
        }

        syncClientPostPurchaseState(data);

        // 僅於後端確定入帳成功後再呼叫核銷，防止未驗證即消失
        const plugin = getPlayBillingPlugin();
        if (plugin) {
            try {
                if (typeof plugin.consumePurchase === 'function') {
                    await plugin.consumePurchase({ purchaseToken: purchase.purchaseToken });
                } else if (typeof plugin.acknowledgePurchase === 'function') {
                    await plugin.acknowledgePurchase({ purchaseToken: purchase.purchaseToken });
                }
            } catch (e) {}
        }

        return data;
    }

    async function recoverPendingPlayPurchases(options = {}) {
        const { silent = true } = options || {};
        if (isGuestSession()) return 0;
        const plugin = getPlayBillingPlugin();
        if (!plugin || typeof plugin.queryPendingPurchases !== 'function') return 0;
        try {
            const res = await plugin.queryPendingPurchases();
            const list = Array.isArray(res && res.purchases) ? res.purchases : [];
            let recovered = 0;
            for (const p of list) {
                if (!p || p.purchaseState !== 1) continue;
                try {
                    const verified = await verifyAndFulfillPlayPurchase(p);
                    if (verified && verified.ok) recovered += 1;
                } catch (err) {
                    if (!silent && typeof global.showToast === 'function') {
                        global.showToast(err.message || '補單驗證失敗', 'warning');
                    }
                }
            }
            if (recovered > 0 && typeof global.showToast === 'function') {
                global.showToast(memTr('toastBillingRecovered', '已自動恢復並入帳 {count} 筆 Google Play 未完成訂單！', { count: recovered }), 'success');
            }
            return recovered;
        } catch (e) {
            return 0;
        }
    }

    async function launchGooglePlayPurchase(skuId) {
        if (isPurchasing) return false;

        if (isGuestSession()) {
            if (typeof global.showToast === 'function') {
                global.showToast(memTr('toastMemLoginRequired', '請先使用 Google 帳號登入後即可進行付款購買！'), 'warning');
            }
            return false;
        }

        const plugin = getPlayBillingPlugin();
        if (!plugin || typeof plugin.purchaseProduct !== 'function') {
            if (typeof global.showToast === 'function') {
                global.showToast(
                    memTr('toastPlayBillingAndroidOnly', 'Google Play 實名金流僅於 Android App 內開放付款；網頁端可使用商店金幣兌換會員方案！'),
                    'info'
                );
            }
            return false;
        }

        isPurchasing = true;
        renderMembershipModalBody();
        try {
            if (typeof plugin.isAvailable === 'function') {
                const avail = await plugin.isAvailable().catch(() => ({ available: false }));
                if (!avail || !avail.available) {
                    throw new Error(memTr('toastPlayServiceUnavailable', '此裝置暫時無法連線至 Google Play 商店，請確認 Play 商店與網路狀態。'));
                }
            }

            let purchaseRes = null;
            try {
                purchaseRes = await plugin.purchaseProduct({ productId: skuId, productType: 'inapp' });
            } catch (primaryErr) {
                const primaryMsg = String(primaryErr?.message || primaryErr || '');
                if (skuId.endsWith('_promo90') && !/cancel/i.test(primaryMsg)) {
                    const fallbackSku = skuId.replace(/_promo90$/, '');
                    purchaseRes = await plugin.purchaseProduct({ productId: fallbackSku, productType: 'inapp' });
                } else {
                    throw primaryErr;
                }
            }
            if (!purchaseRes) throw new Error('Google Play 購買未完成');
            if (purchaseRes.cancelled) {
                if (typeof global.showToast === 'function') {
                    global.showToast(memTr('toastBillingCancelled', '已取消付款流程'), 'info');
                }
                return false;
            }
            if (purchaseRes.pending) {
                if (typeof global.showToast === 'function') {
                    global.showToast(memTr('toastBillingPending', '交易處理中，完成扣款後系統將自動驗證並發放！'), 'info');
                }
                return false;
            }

            const verified = await verifyAndFulfillPlayPurchase(purchaseRes);
            if (typeof global.showToast === 'function') {
                global.showToast(verified.message || memTr('toastBillingVerifiedSuccess', '🎉 Google Play 購買驗證成功！'), 'success');
            }
            refreshQuotaStatusFromServer();
            return true;
        } catch (err) {
            const msg = String(err?.message || err || '');
            if (!/cancel/i.test(msg)) {
                if (typeof global.showToast === 'function') {
                    global.showToast(msg || memTr('toastBillingFailed', 'Google Play 購買或驗證失敗，請稍後再試'), 'error');
                }
            }
            return false;
        } finally {
            isPurchasing = false;
            renderMembershipModalBody();
        }
    }

    async function verifyAndFulfillIosPurchase(payload) {
        const productId = String((payload && payload.productId) || '').trim();
        const transactionId = String((payload && (payload.transactionId || payload.transactionIdentifier || payload.originalTransactionId)) || '').trim();
        const receipt = String((payload && (payload.receipt || payload.appStoreReceipt || payload.jwsRepresentation)) || '').trim();
        if (!productId || (!transactionId && !receipt)) {
            throw new Error('App Store 回傳的購買憑證無效');
        }
        const authUser = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
        if (!authUser || authUser.isAnonymous) {
            throw new Error('請先登入帳號後即可進行 App Store 付款驗證！');
        }
        const idToken = await authUser.getIdToken(false);

        const res = await fetch(`${SHARED_WORKER_BASE}/api/verify-purchase/ios`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${idToken}`
            },
            body: JSON.stringify({
                productId,
                transactionId,
                originalTransactionId: payload.originalTransactionId || '',
                receipt,
                restore: Boolean(payload.restore)
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
            throw new Error(data.error || `App Store 購買驗證失敗 (HTTP ${res.status})`);
        }
        syncClientPostPurchaseState(data);
        return data;
    }

    async function launchAppleIapPurchase(skuId) {
        if (isPurchasing) return false;
        if (isGuestSession()) {
            if (typeof global.showToast === 'function') {
                global.showToast('請先使用 Apple 或 Google 帳號登入後即可進行 App Store 內購！', 'warning');
            }
            return false;
        }

        const bridge = getIosStoreKitPlugin();
        if (!bridge) {
            if (typeof global.showToast === 'function') {
                global.showToast('正在初始化 Apple App Store 內購服務，請確認已透過 TestFlight / App Store 安裝正式版本。', 'info');
            }
            return false;
        }

        isPurchasing = true;
        renderMembershipModalBody();
        try {
            const executeIosSku = async (targetSku) => {
                let res = null;
                if (bridge.type === 'capacitor' && bridge.plugin) {
                    if (typeof bridge.plugin.purchaseProduct === 'function') {
                        res = await bridge.plugin.purchaseProduct({ productId: targetSku });
                    } else if (typeof bridge.plugin.purchase === 'function') {
                        res = await bridge.plugin.purchase({ productId: targetSku });
                    }
                } else if (bridge.type === 'cdvpurchase' && bridge.store) {
                    const product = bridge.store.get(targetSku);
                    if (!product) {
                        throw new Error(`找不到 App Store 商品項目 (${targetSku})`);
                    }
                    const offer = product.getOffer ? product.getOffer() : null;
                    if (!offer) {
                        throw new Error(`無法取得 App Store 商品報價 (${targetSku})`);
                    }
                    const orderErr = await offer.order();
                    if (orderErr && orderErr.isError) {
                        throw new Error(orderErr.message || 'App Store 付款失敗');
                    }
                    res = {
                        productId: targetSku,
                        transactionId: offer.transactionId || '',
                        receipt: offer.receipt || ''
                    };
                }
                return res;
            };

            let usedSku = skuId;
            let purchaseRes = null;
            try {
                purchaseRes = await executeIosSku(skuId);
            } catch (primaryErr) {
                const primaryMsg = String(primaryErr?.message || primaryErr || '');
                if (skuId.endsWith('_promo90') && !/cancel/i.test(primaryMsg)) {
                    usedSku = skuId.replace(/_promo90$/, '');
                    purchaseRes = await executeIosSku(usedSku);
                } else {
                    throw primaryErr;
                }
            }

            if (!purchaseRes) {
                throw new Error('Apple App Store 內購未完成');
            }
            if (purchaseRes.cancelled) {
                if (typeof global.showToast === 'function') {
                    global.showToast('已取消 App Store 付款流程', 'info');
                }
                return false;
            }

            const verified = await verifyAndFulfillIosPurchase({
                productId: purchaseRes.productId || usedSku,
                transactionId: purchaseRes.transactionId || purchaseRes.transactionIdentifier || '',
                originalTransactionId: purchaseRes.originalTransactionId || '',
                receipt: purchaseRes.receipt || purchaseRes.appStoreReceipt || purchaseRes.jwsRepresentation || ''
            });

            if (bridge.type === 'capacitor' && bridge.plugin && typeof bridge.plugin.finishTransaction === 'function') {
                await bridge.plugin.finishTransaction({
                    transactionId: purchaseRes.transactionId || ''
                }).catch(() => {});
            }

            if (typeof global.showToast === 'function') {
                global.showToast(verified.message || '🎉 App Store 購買驗證成功！', 'success');
            }
            refreshQuotaStatusFromServer();
            return true;
        } catch (err) {
            const msg = String(err?.message || err || '');
            if (!/cancel/i.test(msg)) {
                if (typeof global.showToast === 'function') {
                    global.showToast(msg || 'App Store 購買或驗證失敗，請稍後再試', 'error');
                }
            }
            return false;
        } finally {
            isPurchasing = false;
            renderMembershipModalBody();
        }
    }

    async function restoreIosPurchases() {
        if (isPurchasing) return false;
        if (isGuestSession()) {
            if (typeof global.showToast === 'function') {
                global.showToast('請先登入原本購買的 Apple / Google 帳號後再點擊恢復購買！', 'warning');
            }
            return false;
        }

        const bridge = getIosStoreKitPlugin();
        if (!bridge) {
            if (typeof global.showToast === 'function') {
                global.showToast('目前尚未連接 App Store StoreKit 環境，請於 iOS 實機或 TestFlight 環境中執行恢復購買。', 'info');
            }
            return false;
        }

        isPurchasing = true;
        renderMembershipModalBody();
        try {
            let restored = null;
            if (bridge.type === 'capacitor' && bridge.plugin && typeof bridge.plugin.restorePurchases === 'function') {
                restored = await bridge.plugin.restorePurchases();
            } else if (bridge.type === 'cdvpurchase' && bridge.store && typeof bridge.store.restorePurchases === 'function') {
                await bridge.store.restorePurchases();
                const txList = Array.isArray(bridge.store.verifiedPurchases) ? bridge.store.verifiedPurchases : [];
                restored = { transactions: txList, receipt: '' };
            }

            const txList = Array.isArray(restored && restored.transactions)
                ? restored.transactions
                : (Array.isArray(restored && restored.purchases) ? restored.purchases : []);
            const globalReceipt = String((restored && (restored.receipt || restored.appStoreReceipt)) || '').trim();

            if (txList.length === 0 && !globalReceipt) {
                if (typeof global.showToast === 'function') {
                    global.showToast('目前查無可恢復的 App Store 有效購買紀錄', 'info');
                }
                return false;
            }

            let restoredCount = 0;
            if (txList.length > 0) {
                for (const tx of txList) {
                    if (!tx || !tx.productId) continue;
                    try {
                        const verified = await verifyAndFulfillIosPurchase({
                            productId: tx.productId,
                            transactionId: tx.transactionId || tx.originalTransactionId || '',
                            originalTransactionId: tx.originalTransactionId || '',
                            receipt: tx.receipt || tx.jwsRepresentation || globalReceipt,
                            restore: true
                        });
                        if (verified && verified.ok && !verified.alreadyProcessed) {
                            restoredCount += 1;
                        }
                    } catch (err) {}
                }
            } else if (globalReceipt) {
                const authUser = firebase.auth().currentUser;
                const idToken = await authUser.getIdToken(false);
                const res = await fetch(`${SHARED_WORKER_BASE}/api/verify-purchase/ios`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${idToken}`
                    },
                    body: JSON.stringify({
                        restore: true,
                        receipt: globalReceipt
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok && data.ok) {
                    syncClientPostPurchaseState(data);
                    restoredCount = data.restoredCount || 1;
                }
            }

            refreshQuotaStatusFromServer();
            if (typeof global.showToast === 'function') {
                global.showToast(
                    restoredCount > 0
                        ? `✅ 已成功恢復 ${restoredCount} 筆 App Store 購買紀錄！`
                        : '✅ 已同步完成您的 App Store 購買紀錄！',
                    'success'
                );
            }
            return true;
        } catch (err) {
            if (typeof global.showToast === 'function') {
                global.showToast(err?.message || '恢復購買失敗，請稍後再試', 'error');
            }
            return false;
        } finally {
            isPurchasing = false;
            renderMembershipModalBody();
        }
    }

    async function launchWebCheckoutPurchase(skuId) {
        if (isPurchasing) return false;
        if (isGuestSession()) {
            if (typeof global.showToast === 'function') {
                global.showToast('請先登入帳號後即可前往網頁版金流結帳！', 'warning');
            }
            return false;
        }

        isPurchasing = true;
        renderMembershipModalBody();
        try {
            const authUser = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
            if (!authUser || authUser.isAnonymous) {
                throw new Error('請先登入帳號後再進行購買');
            }
            const idToken = await authUser.getIdToken(false);
            const res = await fetch(`${SHARED_WORKER_BASE}/api/payment/web-checkout`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`
                },
                body: JSON.stringify({
                    productId: skuId,
                    platform: 'web',
                    returnUrl: (typeof window !== 'undefined' && window.location) ? window.location.href : ''
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) {
                throw new Error(
                    data.error ||
                    '網頁版線上金流維護中，請使用 Android 或 iOS App 內購儲值，或使用商店金幣兌換會員'
                );
            }

            if (data.checkoutUrl) {
                if (typeof global.showToast === 'function') {
                    global.showToast('正在前往線上金流結帳頁面...', 'info');
                }
                if (typeof window !== 'undefined' && window.location) {
                    window.location.assign(data.checkoutUrl);
                }
                return true;
            }

            if (typeof global.showToast === 'function') {
                global.showToast(
                    data.message || '網頁版線上金流維護中，請使用 Android 或 iOS App 內購儲值，或使用商店金幣兌換會員',
                    'info'
                );
            }
            return false;
        } catch (err) {
            if (typeof global.showToast === 'function') {
                global.showToast(
                    err?.message || '網頁版線上金流維護中，請使用 Android 或 iOS App 內購儲值，或使用商店金幣兌換會員',
                    'info'
                );
            }
            return false;
        } finally {
            isPurchasing = false;
            renderMembershipModalBody();
        }
    }

    async function launchPurchaseByPlatform(skuId, kind = 'membership') {
        const platform = getPaymentPlatform();
        const resolvedSku = (platform === 'android' || platform === 'ios')
            && global.LZHReferral && typeof global.LZHReferral.getPreferredSku === 'function'
            ? global.LZHReferral.getPreferredSku(skuId, kind)
            : skuId;
        if (platform === 'android') {
            return await launchGooglePlayPurchase(resolvedSku);
        }
        if (platform === 'ios') {
            return await launchAppleIapPurchase(resolvedSku);
        }
        return await launchWebCheckoutPurchase(skuId);
    }

    async function buyCoinTopupPackage(skuId) {
        const pack = COIN_TOPUP_PACKAGES.find(p => p.sku === skuId);
        if (!pack) return false;
        return await launchPurchaseByPlatform(pack.sku, 'coins');
    }

    async function subscribeMembershipTier(tierId, options = {}) {
        const targetMeta = MEMBERSHIP_TIERS[tierId];
        if (!targetMeta) return false;

        if (isPurchasing) return false;

        if (isGuestSession()) {
            if (typeof global.showToast === 'function') {
                global.showToast(memTr('toastMemLoginRequired', '請先使用 Google 帳號登入後即可管理或啟用會員方案！'), 'warning');
            }
            return false;
        }

        const u = global.userData || (global.userData = {});
        ensureMembershipDefaults(u);
        const now = Date.now();
        const admin = isAdminAccount(u);

        if (tierId === 'free') {
            if (typeof global.showToast === 'function') {
                global.showToast(memTr('toastMemFreeNote', '免費方案核心功能永久開放；若目前已訂閱付費方案，將於期滿自動恢復免費身分。'), 'info');
            }
            return true;
        }

        if (admin) {
            if (typeof global.showToast === 'function') {
                global.showToast(memTr('toastAdminAlreadyVip', '👑 管理員帳號已永久享有全功能無限制特權與專屬外觀，無需付款！'), 'success');
            }
            return true;
        }

        // 防止重複購買同級或更低等級有效會員
        const current = resolveActiveMembership(u, now);
        if (current.isSupporter && !current.isCoinTrial && current.expiresAt > now) {
            const curIdx = TIER_ORDER.indexOf(current.tier);
            const targetIdx = TIER_ORDER.indexOf(tierId);
            if (curIdx >= targetIdx) {
                const ymd = formatYmdDate(current.expiresAt);
                if (typeof global.showToast === 'function') {
                    global.showToast(
                        memTr('memActiveExpiryLock', '目前已是有效會員（到期日：{date}）', { date: ymd }),
                        'info'
                    );
                }
                return false;
            }
        }

        const skuMap = PLAY_MEMBERSHIP_SKUS[tierId];
        if (!skuMap || !skuMap.monthly) return false;
        return await launchPurchaseByPlatform(skuMap.monthly, 'membership');
    }

    async function redeemCoinsForPack(packId) {
        const pack = COIN_REDEEM_PACKS.find(p => p.id === packId);
        if (!pack || isPurchasing) return false;

        if (isGuestSession()) {
            if (typeof global.showToast === 'function') {
                global.showToast(memTr('toastMemLoginRequired', '請先使用 Google 帳號登入後即可使用商店金幣兌換！'), 'warning');
            }
            return false;
        }

        const u = global.userData || (global.userData = {});
        const admin = isAdminAccount(u);

        if (pack.fullMembershipDays > 0 && pack.fullMembershipTier && !admin) {
            const current = resolveActiveMembership(u, Date.now());
            if (current.isSupporter && !current.isCoinTrial && current.expiresAt > Date.now()) {
                const curIdx = TIER_ORDER.indexOf(current.tier);
                const targetIdx = TIER_ORDER.indexOf(pack.fullMembershipTier);
                if (curIdx >= targetIdx) {
                    const ymd = formatYmdDate(current.expiresAt);
                    if (typeof global.showToast === 'function') {
                        global.showToast(memTr('memActiveExpiryLock', '目前已是有效會員（到期日：{date}）', { date: ymd }), 'info');
                    }
                    return false;
                }
            }
        }

        const coins = Math.max(0, Math.floor(Number(u.coins) || 0));
        if (!admin && coins < pack.costCoins) {
            if (typeof global.showToast === 'function') {
                global.showToast(memTr('toastCoinsInsufficient', '金幣不足！此方案需要 {need} 金幣（目前 {have} 金幣）', { need: pack.costCoins, have: coins }), 'warning');
            }
            return false;
        }

        const packTitle = memTr(pack.titleKey, pack.titleFallback);
        const confirmText = admin
            ? `管理員特權：確認免費開通「${packTitle}」嗎？`
            : memTr('confirmCoinRedeem', '確認花費 {cost} 商店金幣兌換「{name}」嗎？', { cost: pack.costCoins, name: packTitle });
        const confirmed = typeof global.lzhConfirm === 'function'
            ? await global.lzhConfirm(confirmText)
            : false;
        if (!confirmed) {
            return false;
        }

        isPurchasing = true;
        renderMembershipModalBody();
        try {
            const authUser = firebase.auth().currentUser;
            const idToken = await authUser.getIdToken(false);
            const res = await fetch(`${SHARED_WORKER_BASE}/membership/redeem-coins`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`
                },
                body: JSON.stringify({ packId: pack.id })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) {
                throw new Error(data.error || '金幣兌換失敗');
            }

            syncClientPostPurchaseState(data);

            if (typeof global.showToast === 'function') {
                global.showToast(data.message || `🎉 已成功兌換「${packTitle}」！`, 'success');
            }
            return true;
        } catch (err) {
            if (typeof global.showToast === 'function') {
                global.showToast(err.message || '兌換失敗，請稍後再試', 'error');
            }
            return false;
        } finally {
            isPurchasing = false;
            renderMembershipModalBody();
        }
    }

    function renderQuotaBarItem(label, used, limit, extraCredit = 0, unlimitedMode = false, unlimitedTag = '∞ ADMIN') {
        if (unlimitedMode) {
            return `
                <div class="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-emerald-200 dark:border-emerald-800/70">
                    <div class="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        <span>${escapeMemHtml(label)}</span>
                        <span class="text-emerald-600 dark:text-emerald-400">${escapeMemHtml(unlimitedTag)}</span>
                    </div>
                    <div class="mt-1.5 h-1.5 w-full rounded-full bg-emerald-100 dark:bg-emerald-950/60 overflow-hidden">
                        <div class="h-full w-full bg-emerald-500 rounded-full"></div>
                    </div>
                </div>
            `;
        }
        const safeLimit = Math.max(0, Number(limit) || 0);
        const safeUsed = Math.max(0, Number(used) || 0);
        const pct = safeLimit > 0 ? Math.min(100, Math.round((safeUsed / safeLimit) * 100)) : 0;
        const barColor = safeLimit === 0
            ? 'bg-slate-300 dark:bg-slate-600'
            : (pct >= 90 ? 'bg-rose-500' : (pct >= 70 ? 'bg-amber-500' : 'bg-brand-500'));
        const rightText = safeLimit === 0
            ? (extraCredit > 0 ? `補充包 ${extraCredit}` : memTr('memQuotaPaidOnly', '需會員/班級共享'))
            : `${safeUsed}/${safeLimit}${extraCredit > 0 ? ` (+${extraCredit})` : ''}`;

        return `
            <div class="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                <div class="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    <span class="truncate">${escapeMemHtml(label)}</span>
                    <span class="font-mono text-[10px] shrink-0 ${safeLimit === 0 && extraCredit === 0 ? 'text-slate-400 dark:text-slate-500' : 'text-slate-600 dark:text-slate-300'}">${escapeMemHtml(rightText)}</span>
                </div>
                <div class="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                    <div class="h-full ${barColor} rounded-full transition-all" style="width:${safeLimit === 0 ? 0 : pct}%"></div>
                </div>
            </div>
        `;
    }

    function renderMembershipModalBody() {
        const body = document.getElementById('membershipModalBody');
        if (!body) return;

        const u = global.userData || {};
        ensureMembershipDefaults(u);
        const now = Date.now();
        const admin = isAdminAccount(u);
        const status = resolveActiveMembership(u, now);
        const snap = getQuotaSnapshot();
        const isGuest = isGuestSession();
        const userCoins = Math.max(0, Math.floor(Number(u.coins) || 0));
        const history = Array.isArray(u.membershipHistory) ? u.membershipHistory : [];
        const platform = getPaymentPlatform();
        const isIos = platform === 'ios';
        const isAndroid = platform === 'android';
        const hasPlayBilling = Boolean(getPlayBillingPlugin());
        const hasIosStoreKit = Boolean(getIosStoreKitPlugin());
        const sponsor = snap.classSponsor;

        const currentPaidIdx = (status.isSupporter && !status.isCoinTrial && !admin)
            ? TIER_ORDER.indexOf(status.tier)
            : 0;

        const tierCardsHtml = TIER_ORDER.map((tid, idx) => {
            const tier = MEMBERSHIP_TIERS[tid];
            const isCurrent = status.tier === tier.id;
            const isHigherUnlocked = (status.priceNtd > tier.priceNtd && tier.priceNtd > 0) || admin;
            const skuMap = PLAY_MEMBERSHIP_SKUS[tid] || {};
            const activeSku = skuMap.monthly || '';
            const rawDisplayPrice = getPlatformPriceNtd(tier.priceNtd, activeSku, platform);
            const discountInfo = (!admin && tier.priceNtd > 0 && global.LZHReferral && typeof global.LZHReferral.computeDiscountedPrice === 'function')
                ? global.LZHReferral.computeDiscountedPrice(rawDisplayPrice, 'membership')
                : { listPrice: rawDisplayPrice, finalPrice: rawDisplayPrice, hasDiscount: false, badgeText: '' };
            const displayPrice = discountInfo.hasDiscount ? discountInfo.finalPrice : rawDisplayPrice;

            const isLockedDuplicate = !admin && tier.id !== 'free' && currentPaidIdx >= idx && currentPaidIdx > 0;
            const isUpgradeable = !admin && tier.id !== 'free' && currentPaidIdx > 0 && idx > currentPaidIdx;
            const isDisabled = isPurchasing || (tier.id === 'free' && isCurrent) || isLockedDuplicate || (admin && tier.id !== 'free');

            let btnLabel = '';
            if (tier.priceNtd === 0) {
                btnLabel = isCurrent
                    ? memTr('btnMemCurrentPlan', '✓ 目前方案')
                    : memTr('memFreeAutoRevertHint', '期滿自動恢復免費');
            } else if (isIos) {
                btnLabel = memTr('btnMemIosPlan', 'App Store 購買 {price} / 月', { price: `NT$ ${displayPrice}` });
            } else if (isAndroid) {
                btnLabel = memTr('btnMemSponsorPlan', 'Google Play 購買 {price} / 月', { price: `NT$ ${displayPrice}` });
            } else {
                btnLabel = memTr('btnMemWebPlan', '月繳方案 {price} / 月', { price: `NT$ ${displayPrice}` });
            }

            if (admin && tier.id !== 'free') {
                btnLabel = memTr('btnAdminUnlockedVip', '👑 管理員已解鎖全功能');
            } else if (isLockedDuplicate) {
                btnLabel = memTr('memActiveExpiryLock', '目前已是有效會員（到期日：{date}）', { date: formatYmdDate(status.expiresAt) });
            } else if (isUpgradeable) {
                btnLabel = isIos
                    ? `透過 App Store 升級 NT$ ${displayPrice} / 月`
                    : memTr('btnMemUpgradePlan', '升級為此方案 NT$ {price} / 月', { price: displayPrice });
            }

            const btnColorClass = isDisabled
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                : (tier.priceNtd === 0
                    ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    : (tier.id === 'teacher_class'
                        ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-600 hover:opacity-95 text-white shadow-sm'
                        : (tier.id === 'supporter_180'
                            ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600 hover:opacity-95 text-white shadow-sm'
                            : (tier.id === 'supporter_90'
                                ? 'bg-gradient-to-r from-sky-500 to-indigo-600 hover:opacity-95 text-white shadow-sm'
                                : 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm'))));

            return `
                <div class="rounded-2xl border-2 p-4 flex flex-col justify-between gap-3 transition relative ${tier.id === 'teacher_class' ? 'sm:col-span-2 ' : ''}${isCurrent
                    ? `${tier.cardAccentClass} bg-brand-50/40 dark:bg-slate-900 shadow-sm ring-2 ring-brand-500/25`
                    : `${tier.cardAccentClass} bg-white dark:bg-slate-900/70 hover:shadow-md`}">
                    <div class="space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                            <div>
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="text-lg">${tier.icon}</span>
                                    <h4 class="font-extrabold text-sm text-slate-900 dark:text-white">${escapeMemHtml(memTr(tier.nameKey, tier.name))}</h4>
                                </div>
                                <div class="mt-1 flex items-baseline gap-1.5 flex-wrap">
                                    ${discountInfo.hasDiscount ? `
                                        <span class="text-xs font-bold text-slate-400 line-through">NT$ ${discountInfo.listPrice}</span>
                                        <span class="text-xl font-black text-emerald-600 dark:text-emerald-400">NT$ ${displayPrice}</span>
                                        <span class="px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">${escapeMemHtml(discountInfo.badgeText)}</span>
                                    ` : `
                                        <span class="text-xl font-black text-slate-900 dark:text-white">${tier.priceNtd === 0 ? 'NT$ 0' : `NT$ ${displayPrice}`}</span>
                                    `}
                                    <span class="text-[11px] font-semibold text-slate-400">
                                        ${tier.priceNtd === 0
                                            ? memTr('memFreeForeverSuffix', '/ 核心功能永久免費')
                                            : memTr('memMonthlySuffix', '/ 月（30 天，不買斷・到期自動恢復免費）')}
                                    </span>
                                </div>
                            </div>
                            <div class="flex flex-col items-end gap-1 shrink-0">
                                ${isCurrent ? `<span class="px-2 py-0.5 rounded-full bg-brand-600 text-white text-[10px] font-extrabold">${escapeMemHtml(memTr('memBadgeCurrent', '目前方案'))}</span>` : ''}
                                ${!isCurrent && tier.id === 'teacher_class' ? `<span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">${escapeMemHtml(trMem('🎓 全班50人共享', '🎓 Up to 50 Students', '🎓 最大50名共有'))}</span>` : ''}
                                ${!isCurrent && tier.isPopular ? `<span class="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-extrabold">${escapeMemHtml(memTr('memBadgePopular', '80/20 熱門推薦'))}</span>` : ''}
                                ${!isCurrent && isHigherUnlocked ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">${escapeMemHtml(memTr('memBadgeIncluded', '已涵蓋外觀'))}</span>` : ''}
                            </div>
                        </div>

                        <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">${escapeMemHtml(memTr(tier.descKey, tier.desc))}</p>

                        ${tier.priceNtd > 0 ? `
                            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700/80 flex items-center justify-between gap-2">
                                <span class="text-[10px] font-bold text-slate-400">${escapeMemHtml(memTr('memBadgePreviewLbl', '專屬徽章預覽'))}</span>
                                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${tier.badgeClass}">
                                    <span>${tier.icon}</span>
                                    <span>${escapeMemHtml(getLocalizedTierShortBadge(tier))}</span>
                                </span>
                            </div>
                        ` : ''}

                        <ul class="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            ${getLocalizedTierPerks(tier).map(p => `
                                <li class="flex items-start gap-1.5">
                                    <i class="fa-solid fa-check text-emerald-500 mt-0.5 shrink-0 text-[10px]"></i>
                                    <span>${escapeMemHtml(p)}</span>
                                </li>
                            `).join('')}
                        </ul>
                    </div>

                    <button type="button"
                        onclick="MembershipEngine.subscribeMembershipTier('${tier.id}')"
                        ${isDisabled ? 'disabled' : ''}
                        class="w-full min-h-[44px] py-2 px-3 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 ${btnColorClass}">
                        <span>${isPurchasing ? memTr('btnBillingProcessing', '交易驗證處理中...') : escapeMemHtml(btnLabel)}</span>
                    </button>
                </div>
            `;
        }).join('');

        const topupCardsHtml = COIN_TOPUP_PACKAGES.map((pack) => {
            const rawPriceNtd = getPlatformPriceNtd(pack.priceNtd, pack.sku, platform);
            const topupDiscount = (!admin && global.LZHReferral && typeof global.LZHReferral.computeDiscountedPrice === 'function')
                ? global.LZHReferral.computeDiscountedPrice(rawPriceNtd, 'coins')
                : { listPrice: rawPriceNtd, finalPrice: rawPriceNtd, hasDiscount: false, shortBadgeText: '' };
            const effectivePriceNtd = topupDiscount.hasDiscount ? topupDiscount.finalPrice : rawPriceNtd;
            return `
                <button type="button"
                    onclick="MembershipEngine.buyCoinTopupPackage('${pack.sku}')"
                    ${isPurchasing ? 'disabled' : ''}
                    class="p-3 rounded-xl bg-white dark:bg-slate-800 border-2 ${topupDiscount.hasDiscount ? 'border-emerald-400 dark:border-emerald-500 shadow-xs' : (pack.popular ? 'border-amber-400 dark:border-amber-500 shadow-xs' : 'border-slate-200 dark:border-slate-700')} hover:border-amber-500 text-left transition flex flex-col justify-between gap-2 min-h-[96px] cursor-pointer disabled:opacity-60">
                    <div class="flex items-center justify-between gap-1">
                        <span class="px-1.5 py-0.5 rounded-md bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[10px] font-black">${pack.badge || 'AP'}</span>
                        ${topupDiscount.hasDiscount
                            ? `<span class="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black">${escapeMemHtml(topupDiscount.shortBadgeText || '9 折')}</span>`
                            : (pack.popular ? `<span class="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[9px] font-black">${escapeMemHtml(memTr('memTopupPopular', '最推薦'))}</span>` : '')}
                    </div>
                    <div>
                        <div class="text-xs font-black text-slate-900 dark:text-white">${(pack.appuStones || pack.coins).toLocaleString()} ${escapeMemHtml(trMem('亞普石', 'Appu Stones', 'アップ石'))}</div>
                        ${topupDiscount.hasDiscount ? `
                            <div class="flex items-baseline gap-1 flex-wrap">
                                <span class="text-[10px] font-bold text-slate-400 line-through">NT$ ${topupDiscount.listPrice}</span>
                                <span class="text-[11px] font-black text-emerald-600 dark:text-emerald-400">NT$ ${effectivePriceNtd}</span>
                            </div>
                        ` : `
                            <div class="text-[11px] font-extrabold text-amber-600 dark:text-amber-400">NT$ ${effectivePriceNtd}</div>
                        `}
                    </div>
                </button>
            `;
        }).join('');

        const coinPacksHtml = COIN_REDEEM_PACKS.map((pack) => {
            const affordable = admin || userCoins >= pack.costCoins;
            const lockedPack = !admin && pack.fullMembershipDays > 0 && currentPaidIdx >= TIER_ORDER.indexOf(pack.fullMembershipTier) && currentPaidIdx > 0;
            return `
                <div class="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-amber-200/80 dark:border-amber-800/60 flex flex-col justify-between gap-2.5">
                    <div>
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <span>${pack.icon}</span>
                                <span>${escapeMemHtml(memTr(pack.titleKey, pack.titleFallback))}</span>
                            </span>
                            <span class="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-black shrink-0">🪙 ${admin ? 0 : pack.costCoins}</span>
                        </div>
                        <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">${escapeMemHtml(memTr(pack.descKey, pack.descFallback))}</p>
                    </div>
                    <button type="button"
                        onclick="MembershipEngine.redeemCoinsForPack('${pack.id}')"
                        ${(isPurchasing || lockedPack) ? 'disabled' : ''}
                        class="w-full min-h-[40px] py-1.5 px-3 rounded-lg text-[11px] font-extrabold transition ${lockedPack
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                            : (affordable
                                ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-2xs cursor-pointer'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 cursor-pointer')}">
                        ${lockedPack
                            ? escapeMemHtml(memTr('memActiveExpiryLock', '目前已是有效會員（到期日：{date}）', { date: formatYmdDate(status.expiresAt) }))
                            : escapeMemHtml(admin ? trMem('👑 管理員免費開通', '👑 Admin Free Unlock', '👑 管理者無料開放') : memTr('btnRedeemCoinsNow', '立即用 {cost} 金幣兌換', { cost: pack.costCoins }))}
                    </button>
                </div>
            `;
        }).join('');

        const unlimitedTag = admin ? '∞ ADMIN' : trMem('🎓 班級AI共享', '🎓 Class AI', '🎓 クラスAI共有');
        const unlimitedActive = admin || (snap.classSponsored && status.tier === 'free');

        body.innerHTML = `
            <div class="space-y-4">
                <!-- 🎓 平台透明說明與班級教師方案亮點 -->
                <div class="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50/70 to-sky-50/70 dark:from-emerald-950/40 dark:via-slate-900 dark:to-sky-950/30 border border-emerald-200 dark:border-emerald-800/70 shadow-2xs space-y-1.5">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="flex items-center gap-2 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                            <i class="fa-solid fa-graduation-cap text-emerald-500"></i>
                            <span>${escapeMemHtml(memTr('memDisclosureHeading', '雲端 AI 會員方案與班級教師共享（月繳不買斷）'))}</span>
                        </div>
                        ${sponsor ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">${escapeMemHtml(trMem(`🎓 已受惠於「${sponsor.chatName || '班級'}」AI 共享`, `🎓 Powered by "${sponsor.chatName || 'Class'}" AI`, `🎓 「${sponsor.chatName || 'クラス'}」のAI共有を利用中`))}</span>` : ''}
                    </div>
                    <p class="text-[11px] font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                        ${escapeMemHtml(memTr('memDisclosureText', MANDATORY_DISCLOSURE_TEXT))}
                    </p>
                </div>

                <!-- 🪪 目前方案與今日 AI 配額儀表板 -->
                <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2.5">
                        <div class="flex items-center gap-2.5">
                            <div class="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xl shadow-2xs">
                                ${admin ? '👑' : (sponsor && !status.isSupporter ? '🎓' : status.meta.icon)}
                            </div>
                            <div>
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="text-xs font-extrabold text-slate-900 dark:text-white">${escapeMemHtml(memTr('memCurrentStatus', '目前身分：'))}${escapeMemHtml(admin ? memTr('memAdminVipName', '系統管理員 (全功能永久解鎖)') : memTr(status.meta.nameKey, status.meta.name))}</span>
                                    ${status.isSupporter ? renderBadgeHtml(status, { size: 'xs' }) : ''}
                                    ${status.isCoinTrial ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-bold">${escapeMemHtml(trMem('🎟️ 金幣體驗卡', '🎟️ Coin Trial', '🎟️ コイン体験パス'))}</span>` : ''}
                                    ${sponsor ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">${escapeMemHtml(trMem('🎓 班級教師 AI 共享中', '🎓 Class AI Active', '🎓 クラスAI共有中'))}</span>` : ''}
                                </div>
                                <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    ${admin
                                        ? escapeMemHtml(memTr('memAdminStatusHint', '已自動解鎖所有付費功能、商城字庫、付費外觀與無限雲端 AI 配額'))
                                        : (status.isSupporter
                                            ? escapeMemHtml(memTr('memExpiresAt', '效期至 {date}（剩餘 {days} 天，期滿自動恢復免費身分）', { date: formatYmdDate(status.expiresAt), days: status.remainingDays }))
                                            : (sponsor
                                                ? escapeMemHtml(trMem(`已加入班級「${sponsor.chatName || '老師群組'}」，可直接使用老師購買的雲端 AI 配額`, `Enrolled in "${sponsor.chatName || 'Class Group'}" — shared teacher cloud AI quota active.`, `「${sponsor.chatName || 'クラスグループ'}」に参加中。先生のクラウドAI枠を利用できます。`))
                                                : escapeMemHtml(memTr('memFreeStatusHint', '目前為免費方案 · 核心記憶／對戰／離線翻譯永久免費；雲端 AI 需會員或加入教師班級'))))}
                                </div>
                            </div>
                        </div>
                        ${isGuest ? `
                            <div class="flex items-center gap-2 flex-wrap">
                                ${isIos ? `
                                    <button type="button" onclick="if(typeof closeMembershipModal==='function') closeMembershipModal(); if(typeof loginWithApple==='function') loginWithApple();" class="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer flex items-center gap-1.5">
                                        <i class="fa-brands fa-apple"></i>
                                        <span>${escapeMemHtml(trMem('使用 Apple 登入', 'Sign in with Apple', 'Apple でサインイン'))}</span>
                                    </button>
                                ` : ''}
                                <button type="button" onclick="if(typeof closeMembershipModal==='function') closeMembershipModal(); if(typeof loginWithGoogle==='function') loginWithGoogle();" class="min-h-[44px] px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer">
                                    ${escapeMemHtml(memTr('btnLoginGoogle', '使用 Google 帳號登入'))}
                                </button>
                            </div>
                        ` : `
                            <span class="px-2.5 py-1 rounded-xl bg-amber-100/80 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold border border-amber-200 dark:border-amber-800/70">
                                🪙 ${userCoins.toLocaleString()} ${escapeMemHtml(trMem('金幣', 'Coins', 'コイン'))}
                            </span>
                        `}
                    </div>

                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        ${renderQuotaBarItem(memTr('quotaFeatDefFill', 'AI 填補釋義'), snap.daily.def_fill, snap.limits.daily.def_fill, snap.credits.def_fill, unlimitedActive, unlimitedTag)}
                        ${renderQuotaBarItem(memTr('quotaFeatArticle', 'AI 產生文章'), snap.daily.article_gen, snap.limits.daily.article_gen, snap.credits.article_gen, unlimitedActive, unlimitedTag)}
                        ${renderQuotaBarItem(memTr('quotaFeatVision', 'AI 拍照識別'), snap.daily.vision_ocr, snap.limits.daily.vision_ocr, snap.credits.vision_ocr, unlimitedActive, unlimitedTag)}
                        ${renderQuotaBarItem(memTr('quotaFeatSubtitle', 'AI 字幕精修'), snap.daily.fast_refine, snap.limits.daily.fast_refine, snap.credits.fast_refine, unlimitedActive, unlimitedTag)}
                    </div>
                </div>

                <!-- 🎁 網紅專屬優惠連結與首購 9 折狀態區塊 -->
                ${!admin && global.LZHReferral && typeof global.LZHReferral.renderMembershipPromoBoxHtml === 'function'
                    ? global.LZHReferral.renderMembershipPromoBoxHtml(platform)
                    : ''}

                <!-- 亞普石真實儲值商店（依裝置平台切換 Android Play / Apple StoreKit / Web 金流） -->
                <div class="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50/80 to-slate-50 dark:from-indigo-950/30 dark:to-slate-900 border border-indigo-200 dark:border-indigo-800/60 space-y-2.5">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                            <div class="text-xs font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                                <span>${escapeMemHtml(trMem('亞普石真實儲值（僅限儲值取得；不直接販賣金幣或次亞石）', 'Appu Stones Top-Up (Top-Up Exclusive; 1:1 to Ciya Stones)', 'アップ石チャージ（課金専用・シア石へ1:1変換／限定衣装購入）'))}</span>
                            </div>
                            <p class="text-[10px] text-indigo-700/80 dark:text-indigo-300/80 mt-0.5">
                                ${escapeMemHtml(isIos
                                    ? (hasIosStoreKit
                                        ? trMem('經由 Apple App Store 安全內購並入帳亞普石；可 1:1 換算次亞石或購買夥伴限定服裝', 'Verified via Apple App Store; Appu Stones convert 1:1 to Ciya Stones or unlock limited outfits.', 'Apple App Store で安全に購入。シア石への1:1変換や限定衣装購入に使えます。')
                                        : trMem('透過 Apple App Store 內購安全付款並由雲端驗證入帳亞普石', 'Secure payment via Apple App Store for Appu Stones.', 'Apple App Store 内課金による安全なクラウド認証チャージ。'))
                                    : (isAndroid
                                        ? trMem('經由 Google Play 安全付款並入帳亞普石；可於商店道具內 1:1 轉換次亞石或買限定外觀', 'Verified via Google Play; exchange 1:1 to Ciya Stones or buy limited outfits in Shop.', 'Google Play で安全に決済・付与。ショップでシア石へ1:1交換可能。')
                                        : trMem('支援網頁端線上結帳取得亞普石（維護期間請改用 Android / iOS App 內購）', 'Web checkout for Appu Stones (or use Android / iOS IAP).', 'Web決済でアップ石を購入可能（Android / iOS アプリ内課金にも対応）。')))}
                            </p>
                        </div>
                        ${isIos ? `
                            <button type="button" id="btnMembershipRestoreIos"
                                onclick="MembershipEngine.restoreIosPurchases()"
                                ${isPurchasing ? 'disabled' : ''}
                                class="min-h-[34px] px-3 py-1 rounded-xl bg-slate-900 hover:bg-black dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-[11px] font-extrabold transition flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60">
                                <i class="fa-solid fa-rotate-left"></i>
                                <span>${escapeMemHtml(trMem('恢復購買 (Restore Purchases)', 'Restore Purchases', '購入を復元'))}</span>
                            </button>
                        ` : ''}
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        ${topupCardsHtml}
                    </div>
                </div>

                <!-- 🗓️ 月繳方案標題（每月 30 天制，無買斷制） -->
                <div class="flex items-center justify-between gap-2 flex-wrap px-1">
                    <span class="text-xs font-extrabold text-slate-700 dark:text-slate-200">${escapeMemHtml(
                        isIos
                            ? trMem('App Store 月繳會員方案（30 天制）', 'App Store Monthly Plans (30 Days)', 'App Store 月額プラン（30日間）')
                            : (isAndroid ? memTr('memSelectPlanTitle', 'Google Play 月繳會員方案（30 天制）') : trMem('月繳會員方案（30 天制・不綁約不買斷）', 'Monthly Membership Plans (30-Day Pass · No Auto-Lock)', '月額会員プラン（30日間・買い切りなし）'))
                    )}</span>
                    <span class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-extrabold text-slate-600 dark:text-slate-300">${escapeMemHtml(trMem('🗓️ 全部皆為 30 天月繳制', '🗓️ 30-Day Passes', '🗓️ すべて30日間プラン'))}</span>
                </div>

                <!-- 💳 會員與班級教師方案卡片 -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    ${tierCardsHtml}
                </div>

                <!-- 🪙 金幣兌換會員天數與 AI 補充包 -->
                <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <div class="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <span>🎟️</span>
                            <span>${escapeMemHtml(memTr('memCoinRedeemTitle', '使用儲值／分潤「商店金幣」兌換會員與體驗卡'))}</span>
                        </div>
                        <span class="text-[11px] font-extrabold text-amber-600 dark:text-amber-400 shrink-0">${userCoins.toLocaleString()} 🪙</span>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        ${coinPacksHtml}
                    </div>
                </div>

                ${history.length > 0 ? `
                    <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2">
                        <div class="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                            <i class="fa-solid fa-clock-rotate-left text-brand-500"></i>
                            <span>${escapeMemHtml(memTr('memHistoryTitle', '最近方案與購買驗證紀錄'))}</span>
                        </div>
                        <div class="space-y-1.5 max-h-32 overflow-y-auto pr-1 text-[11px]">
                            ${history.slice(0, 6).map(rec => {
                                const m = getTierMeta(rec.tier);
                                return `
                                    <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                                        <span class="font-bold text-slate-700 dark:text-slate-200">${m.icon} ${escapeMemHtml(memTr(m.nameKey, m.name))} ${rec.priceNtd ? `(NT$ ${Number(rec.priceNtd)})` : (rec.coinsSpent ? `(${rec.coinsSpent} 🪙)` : '')}</span>
                                        <span class="text-slate-400 font-mono">${escapeMemHtml(formatYmdDate(rec.startedAt))} → ${escapeMemHtml(formatYmdDate(rec.expiresAt))}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
        if (global.LZHReferral && typeof global.LZHReferral.bindMembershipPromoBoxEvents === 'function') {
            global.LZHReferral.bindMembershipPromoBoxEvents();
        }
    }

    function openMembershipModal() {
        checkMembershipExpiration({ silent: true, sync: true });
        renderMembershipModalBody();
        refreshQuotaStatusFromServer();
        if (global.LZHReferral && typeof global.LZHReferral.refreshMyReferral === 'function') {
            global.LZHReferral.refreshMyReferral({ autoClaimPending: true }).catch(() => {});
        }
        recoverPendingPlayPurchases({ silent: true });
        if (typeof global.openModal === 'function') {
            global.openModal('membershipModal');
        } else {
            const modal = document.getElementById('membershipModal');
            if (modal) modal.classList.remove('hidden');
        }
    }

    function closeMembershipModal() {
        if (typeof global.closeModal === 'function') {
            global.closeModal('membershipModal');
        } else {
            const modal = document.getElementById('membershipModal');
            if (modal) modal.classList.add('hidden');
        }
    }

    function startExpiryMonitor() {
        if (expiryMonitorTimer) clearInterval(expiryMonitorTimer);
        expiryMonitorTimer = setInterval(() => {
            checkMembershipExpiration({ silent: false, sync: true });
        }, 60000);

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    checkMembershipExpiration({ silent: false, sync: true });
                }
            });
        }
    }

    startExpiryMonitor();

    if (typeof global.addEventListener === 'function') {
        global.addEventListener('lzh:language-changed', () => {
            try {
                const modal = typeof document !== 'undefined' ? document.getElementById('membershipModal') : null;
                if (modal && !modal.classList.contains('hidden')) {
                    renderMembershipModalBody();
                }
            } catch (_) {}
        });
    }

    const MembershipEngine = {
        MEMBERSHIP_CYCLE_DAYS,
        MEMBERSHIP_CYCLE_MS,
        MANDATORY_DISCLOSURE_TEXT,
        AI_QUOTA_MATRIX,
        COIN_TOPUP_PACKAGES,
        PLAY_MEMBERSHIP_SKUS,
        COIN_REDEEM_PACKS,
        MEMBERSHIP_TIERS,
        isAdminAccount,
        getTierMeta,
        getTierQuotaConfig,
        getActiveClassroomSponsor,
        resolveActiveMembership,
        ensureMembershipDefaults,
        checkMembershipExpiration,
        getMyMembershipStatus,
        getEffectiveTier,
        getMyOnlineMembershipPayload,
        getQuotaSnapshot,
        canConsumeAiQuota,
        consumeLocalQuota,
        syncQuotaFromServer,
        refreshQuotaStatusFromServer,
        showQuotaUpgradePrompt,
        getPaymentPlatform,
        getPlatformPriceNtd,
        IOS_SKU_PRICE_MAP,
        buyCoinTopupPackage,
        redeemCoinsForPack,
        recoverPendingPlayPurchases,
        launchAppleIapPurchase,
        restoreIosPurchases,
        launchWebCheckoutPurchase,
        renderBadgeHtml,
        subscribeMembershipTier,
        openMembershipModal,
        closeMembershipModal,
        renderMembershipModalBody
    };

    global.MembershipEngine = MembershipEngine;
    global.getPaymentPlatform = getPaymentPlatform;
    global.restoreIosPurchases = restoreIosPurchases;
    global.openMembershipModal = openMembershipModal;
    global.closeMembershipModal = closeMembershipModal;
    global.checkMembershipExpiration = checkMembershipExpiration;

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = MembershipEngine;
    }
})(typeof window !== 'undefined' ? window : globalThis);

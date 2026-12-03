/**
 * LZHCard v15.3 — 常駐狐耳嚮導「小狐」與伴侶／寵物／自訂／Live2D／iOS 完整生態／管理員私人角色槽 (js/companion-system.js)
 *
 * 核心能力：
 *  1. 常駐統一嚮導「小狐（Kohaku）」、美少女「櫻奈（Sakura）」、美少男「蒼真（Soma）」、寵物模式「小藍圍巾狐狸」、自訂角色與 Live2D
 *  2. 多角色情感神經網路語音（依角色個性與性別自動配音），並支援自架開源 GPT-SoVITS / Fish Speech 引擎無縫串接
 *  3. 完整 iOS 生態連動：即時同步角色頭像與進度至主畫面互動伴侶小工具、鎖屏小工具、伴侶動態島（Live Activity）、原生鎖屏通知排程與小工具摸頭回傳
 *  4. 管理員專屬隱藏「私人角色槽」（僅 userData.isAdmin === true 可見）：無上限本機私人自訂角色、雙表情立繪、自訂台詞與專屬語音參數
 *  5. 完整繁體中文（zh-TW）、英文（en）、日文（ja）三語介面支援
 */
(function (global) {
    'use strict';

    const STATE_KEY = 'lzh_companion_v15_state';
    const ADMIN_PRIVATE_CHARS_KEY = 'lzh_admin_private_chars_v1';
    const IOS_LA_PREF_KEY = 'lzh_ios_companion_la_enabled';
    const MODAL_ID = 'companionModal';
    const IDB_NAME = 'LzhCompanionMediaDB';
    const IDB_STORE = 'media';

    const CHARACTERS = {
        kohaku: {
            id: 'kohaku',
            name: '小狐（Kohaku）',
            nameI18n: { 'zh-TW': '小狐（Kohaku）', en: 'Kohaku (Fox Guide)', ja: 'こはく（Kohaku）' },
            shortName: '小狐',
            shortNameI18n: { 'zh-TW': '小狐', en: 'Kohaku', ja: 'こはく' },
            role: '常駐狐耳嚮導',
            roleI18n: { 'zh-TW': '常駐狐耳嚮導', en: 'Resident Fox-Eared Guide', ja: '常駐キツネ耳ガイド' },
            gender: 'female',
            voiceProfile: 'kohaku',
            personality: 'energetic',
            personalityLabel: '元氣活潑 · 幽默吐槽',
            personalityLabelI18n: { 'zh-TW': '元氣活潑 · 幽默吐槽', en: 'Energetic · Playful Tease', ja: '元気いっぱい・ツッコミ系' },
            desc: '人類成分居多的狐耳獸娘，像貼身小嚮導一樣陪你背單字、打怪與吐槽偷懶行為。',
            descI18n: {
                'zh-TW': '人類成分居多的狐耳獸娘，像貼身小嚮導一樣陪你背單字、整理弱點與吐槽偷懶行為。',
                en: 'A lively fox-eared anime guide who helps you review vocabulary, tracks your weak spots, and playfully teases you if you slack off.',
                ja: '元気いっぱいのキツネ耳ガイド。単語の復習や苦手分析をサポートし、サボると楽しくツッコんでくれます！'
            },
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
            },
            linesI18n: {
                en: {
                    greet: [
                        'Hi! I’m Kohaku~ Put down the doomscrolling and feed your brain ten fresh words!',
                        'Spotted a future vocab legend! Finish today’s goal or I’m hiding your snacks in another dimension~',
                        'I knew you’d drop by! I already lined up your trickiest words for roll call!'
                    ],
                    angry: [
                        'Hey! Where did you sneak off to yesterday?! My tail is puffed up like a feather duster!',
                        'Hmph! Affection warning! Knock out half your goal right now and I might lower my ears!'
                    ],
                    poke: [
                        'Eek! Stop poking my ears, it tickles~ Go tap your flashcards instead!',
                        'Warning! Keep poking and I’ll drop a 50-question pop quiz on you right now!',
                        'Hey, did you review your words today? Still got time to tease your guide~'
                    ]
                },
                ja: {
                    greet: [
                        'やっほー！こはくだよ〜スマホ眺めてるヒマがあったら、まず10語覚えちゃおう！',
                        '逸材ログイン検知！今日の目標をクリアしないと、おやつを異空間に隠しちゃうよ〜',
                        '来ると思ってたよ！テストに出やすい引っ掛け単語を並べて待ってたんだから！'
                    ],
                    angry: [
                        'ちょっと！昨日サボってどこ行ってたの！？しっぽがモフモフに逆立っちゃったよ！',
                        'ぷんぷん！好感度ダウン警報！今すぐ目標の半分終わらせたら許してあげるかも！'
                    ],
                    poke: [
                        'きゃっ！耳つつかないでよ、くすぐったい〜そんな暇があるなら単語カードめくって！',
                        '警告！これ以上つつくと抜き打ち50問テスト出しちゃうからね！',
                        'ねぇ、今日の単語もう覚えた？ガイドをからかう余裕があるなんて〜'
                    ]
                }
            }
        },
        sakura: {
            id: 'sakura',
            name: '櫻奈（Sakura）',
            nameI18n: { 'zh-TW': '櫻奈（Sakura）', en: 'Sakura', ja: '桜奈（Sakura）' },
            shortName: '櫻奈',
            shortNameI18n: { 'zh-TW': '櫻奈', en: 'Sakura', ja: '桜奈' },
            role: '伴侶 · 美少女',
            roleI18n: { 'zh-TW': '伴侶 · 美少女', en: 'Partner · Anime Girl', ja: 'パートナー・美少女' },
            gender: 'female',
            voiceProfile: 'sakura',
            personality: 'gentle',
            personalityLabel: '溫柔可愛 · 暖心陪伴',
            personalityLabelI18n: { 'zh-TW': '溫柔可愛 · 暖心陪伴', en: 'Gentle · Warm Support', ja: 'やさしい・癒やし系' },
            desc: '現代日系動漫風美少女，語氣溫柔甜美，總會在你累的時候輕聲打氣，未達標時也會鼓著臉頰關心你。',
            descI18n: {
                'zh-TW': '現代日系動漫風美少女，語氣溫柔甜美，總會在你累的時候輕聲打氣，未達標時也會鼓著臉頰關心你。',
                en: 'A warm, gentle anime companion who cheers you on at your own pace and pouts softly if you forget your daily study goal.',
                ja: 'やさしい口調で寄り添う現代アニメ風パートナー。疲れた時も励まし、目標を忘れると可愛く拗ねて心配してくれます。'
            },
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
            },
            linesI18n: {
                en: {
                    greet: [
                        'Welcome back~ No rush, let’s review steadily at your own pace.',
                        'Great work today! Let’s finish our daily goal together.',
                        'Even a tiny step forward each day is truly wonderful.'
                    ],
                    angry: [
                        'Hey… why didn’t you come review with me yesterday? I waited so long.',
                        'Pouting… promise me we’ll catch up on today’s cards, okay?'
                    ],
                    poke: [
                        'Wh-what? Staring at me makes me shy… let’s study together!',
                        'Hit today’s goal and I’ll have even more encouragement ready tomorrow!'
                    ]
                },
                ja: {
                    greet: [
                        'おかえりなさい〜無理せず、あなたのペースでゆっくり復習しようね。',
                        '今日もお疲れさま！一緒に目標を達成しようね。',
                        '毎日少しずつ前に進めるだけでも、すごく立派だよ。'
                    ],
                    angry: [
                        'もう…昨日はどうして復習に来てくれなかったの？ずっと待ってたんだよ。',
                        'むーっ…今日はちゃんと挽回するって約束してくれる？'
                    ],
                    poke: [
                        'えっ？そんなに見つめられると照れちゃうよ…さ、単語を覚えよう？',
                        '今日の目標を達成したら、明日もいっぱい応援するからね！'
                    ]
                }
            }
        },
        soma: {
            id: 'soma',
            name: '蒼真（Soma）',
            nameI18n: { 'zh-TW': '蒼真（Soma）', en: 'Soma', ja: '蒼真（Soma）' },
            shortName: '蒼真',
            shortNameI18n: { 'zh-TW': '蒼真', en: 'Soma', ja: '蒼真' },
            role: '伴侶 · 美少男',
            roleI18n: { 'zh-TW': '伴侶 · 美少男', en: 'Partner · Anime Guy', ja: 'パートナー・美少年' },
            gender: 'male',
            voiceProfile: 'soma',
            personality: 'gentle',
            personalityLabel: '溫柔開朗 · 清爽可靠',
            personalityLabelI18n: { 'zh-TW': '溫柔開朗 · 清爽可靠', en: 'Cool · Reliable Partner', ja: '爽やか・頼れる相棒' },
            desc: '現代日系美型少年，專為喜歡男伴侶的玩家打造。清爽可靠的語氣陪你攻克每場考試。',
            descI18n: {
                'zh-TW': '現代日系美型少年，專為喜歡男伴侶的玩家打造。清爽可靠的語氣陪你攻克每場考試。',
                en: 'A cool, supportive anime male partner designed to keep your study rhythm sharp and help you ace every exam.',
                ja: '爽やかで頼もしい現代アニメ風男性パートナー。安定したペースで試験合格までしっかり伴走してくれます。'
            },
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
            },
            linesI18n: {
                en: {
                    greet: [
                        'Hey, you made it! Today’s deck is all queued up — let’s crush it in ten minutes.',
                        'With me keeping an eye on your streak, you won’t miss a review.',
                        'Keep this rhythm up and your next exam will be a breeze.'
                    ],
                    angry: [
                        'Hey, skipped class yesterday? Take a seat — I’ll stay with you till we catch up.',
                        'We set this goal together, so no giving up halfway!'
                    ],
                    poke: [
                        'Why keep poking me? Slack off and I’m doubling today’s quiz!',
                        'Don’t worry — finish this round and you’ve earned a proper break.'
                    ]
                },
                ja: {
                    greet: [
                        'よっ、来たな！今日の単語はもう並べてあるぞ、10分で片付けよう。',
                        '俺が横で見てるから、復習を忘れる心配はないさ。',
                        'このペースを保てば、次のテストも楽勝だな。'
                    ],
                    angry: [
                        'おい、昨日はこっそりサボったな？ほら座れ、追いつくまで付き合うぞ。',
                        '一緒に決めた目標だろ、途中で投げ出すなよ。'
                    ],
                    poke: [
                        'なんだよ、つつくなって。サボったら問題2倍にするぞ？',
                        '安心しろ、今日の一周が終わったらゆっくり休めばいい。'
                    ]
                }
            }
        },
        fox_pet: {
            id: 'fox_pet',
            name: '小藍圍巾狐狸',
            nameI18n: { 'zh-TW': '小藍圍巾狐狸', en: 'Blue-Scarf Fox', ja: '青いマフラーの子ギツネ' },
            shortName: '小狐狸',
            shortNameI18n: { 'zh-TW': '小狐狸', en: 'Little Fox', ja: '子ギツネ' },
            role: '寵物模式 · 吉祥物',
            roleI18n: { 'zh-TW': '寵物模式 · 吉祥物', en: 'Pet Mode · Mascot', ja: 'ペットモード・マスコット' },
            gender: 'female',
            voiceProfile: 'kohaku',
            personality: 'energetic',
            personalityLabel: '萌寵互動 · 桌寵同步',
            personalityLabelI18n: { 'zh-TW': '萌寵互動 · 桌寵同步', en: 'Cute Pet · Desktop Sync', ja: '可愛いペット・デスクトップ同期' },
            desc: '圓滾滾的 Q 版小狐狸，繫著標誌性蘋果藍圍巾，與電腦版桌面寵物形象同步！',
            descI18n: {
                'zh-TW': '圓滾滾的 Q 版小狐狸，繫著標誌性蘋果藍圍巾，與電腦版桌面寵物形象同步！',
                en: 'A chubby chibi fox wearing our signature Apple-blue scarf, synced with the Windows desktop pet!',
                ja: 'トレードマークの青いマフラーを巻いたもふもふ子ギツネ。PCデスクトップペットとも同期！'
            },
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
            },
            linesI18n: {
                en: {
                    greet: [
                        'Yip~ (wags tail) Ready to review some flashcards together?',
                        'Little Fox holds up a flashcard waiting for you to flip it!'
                    ],
                    angry: [
                        'Hmph! (stares at you holding a blank card) You forgot to study yesterday!'
                    ],
                    poke: [
                        'Yip♪ (happily nuzzles your hand)',
                        'Purr~ After head pats, try the listening spelling challenge!'
                    ]
                },
                ja: {
                    greet: [
                        'こんっ〜（しっぽフリフリ）今日も一緒に単語カードめくろう？',
                        '子ギツネがカードを持って待ってるよ！'
                    ],
                    angry: [
                        'くぅん！（白いカードを掲げてジト目）昨日単語を忘れたでしょ！'
                    ],
                    poke: [
                        'こん♪（嬉しそうにすりすり）',
                        'なでなでのあとはリスニング挑戦もやってみてね！'
                    ]
                }
            }
        }
    };

    const OUTFITS = [
        { id: 'kohaku_default', charId: 'kohaku', name: '學院藍緞帶（預設）', nameI18n: { en: 'Academy Blue Ribbon (Default)', ja: '学院ブルーリボン（標準）' }, badge: '預設', badgeI18n: { en: 'Default', ja: '標準' }, currency: 'coins', price: 0, filterCss: '' },
        { id: 'kohaku_festival', charId: 'kohaku', name: '狐火夏祭配色', nameI18n: { en: 'Foxfire Summer Festival', ja: '狐火の夏祭りカラー' }, badge: '金幣造型', badgeI18n: { en: 'Coin Outfit', ja: 'コイン衣装' }, currency: 'coins', price: 600, filterCss: 'saturate(1.18) hue-rotate(-10deg)' },
        { id: 'kohaku_starlight', charId: 'kohaku', name: '星穹巡禮禮裝（限定）', nameI18n: { en: 'Starlight Gala (Limited)', ja: '星穹の礼装（限定）' }, badge: '晶石限定', badgeI18n: { en: 'Crystal Limited', ja: 'クリスタル限定' }, currency: 'crystals', price: 180, filterCss: 'saturate(1.12) brightness(1.05) contrast(1.04)' },
        { id: 'sakura_default', charId: 'sakura', name: '奶油針織學院（預設）', nameI18n: { en: 'Cream Knit Academy (Default)', ja: 'クリームニット（標準）' }, badge: '預設', badgeI18n: { en: 'Default', ja: '標準' }, currency: 'coins', price: 0, filterCss: '' },
        { id: 'sakura_cafe', charId: 'sakura', name: '午後咖啡廳洋裝', nameI18n: { en: 'Afternoon Café Dress', ja: '午後のカフェドレス' }, badge: '金幣造型', badgeI18n: { en: 'Coin Outfit', ja: 'コイン衣装' }, currency: 'coins', price: 650, filterCss: 'sepia(0.14) saturate(1.12)' },
        { id: 'sakura_moonlight', charId: 'sakura', name: '月影櫻華晚禮服（限定）', nameI18n: { en: 'Moonlit Sakura Gown (Limited)', ja: '月影桜華ドレス（限定）' }, badge: '晶石限定', badgeI18n: { en: 'Crystal Limited', ja: 'クリスタル限定' }, currency: 'crystals', price: 220, filterCss: 'hue-rotate(14deg) saturate(1.15)' },
        { id: 'soma_default', charId: 'soma', name: '簡約深藍西裝（預設）', nameI18n: { en: 'Minimal Navy Suit (Default)', ja: 'ネイビースーツ（標準）' }, badge: '預設', badgeI18n: { en: 'Default', ja: '標準' }, currency: 'coins', price: 0, filterCss: '' },
        { id: 'soma_street', charId: 'soma', name: '東京街頭連帽風', nameI18n: { en: 'Tokyo Street Hoodie', ja: '東京ストリートパーカー' }, badge: '金幣造型', badgeI18n: { en: 'Coin Outfit', ja: 'コイン衣装' }, currency: 'coins', price: 650, filterCss: 'contrast(1.06) saturate(1.15)' },
        { id: 'soma_prince', charId: 'soma', name: '星海騎士禮服（限定）', nameI18n: { en: 'Starlight Knight Formal (Limited)', ja: '星海騎士の礼服（限定）' }, badge: '晶石限定', badgeI18n: { en: 'Crystal Limited', ja: 'クリスタル限定' }, currency: 'crystals', price: 220, filterCss: 'brightness(1.04) saturate(1.18) hue-rotate(-8deg)' }
    ];

    function defaultState() {
        return {
            mode: 'partner',
            activeCharacterId: 'kohaku',
            guideVoiceLang: 'zh',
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
                personality: 'gentle',
                happyImageKey: '',
                angryImageKey: '',
                live2dModelUrl: ''
            }
        };
    }

    let state = loadState();
    let adminPrivateChars = loadAdminPrivateChars();
    let activeTab = 'select'; // 'select' | 'wardrobe' | 'custom' | 'ios' | 'admin_private'
    let editingPrivateCharId = null;
    const mediaCache = new Map();       // key -> display URL (lightweight blob: ObjectURL or legacy data:)
    const mediaThumbCache = new Map();  // key -> 160x160 static JPEG dataURL (for list thumbnails & iOS widgets)
    const mediaObjectUrls = new Map();  // key -> blob: URL (for clean revokeObjectURL on replace/delete)
    const avatarBase64Cache = new Map();
    const MAX_ANIMATED_GIF_BYTES = 6 * 1024 * 1024; // 6 MB safe animated GIF budget for iOS WKWebView
    let warmMediaInFlight = null;
    let iosSyncDebounceTimer = null;
    let iosSyncInFlight = false;
    let iosSyncQueuedExtra = null;
    let lastIosSyncedAvatarSig = '';
    let desktopSyncDebounceTimer = null;

    function getUiLang() {
        const raw = String(localStorage.getItem('lzhcard_native_lang') || localStorage.getItem('lzhcard_ui_lang') || 'zh-TW').toLowerCase();
        if (raw.startsWith('en')) return 'en';
        if (raw.startsWith('ja')) return 'ja';
        return 'zh-TW';
    }

    function tr(zh, en, ja) {
        const lang = getUiLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function isAdminUser() {
        try {
            return Boolean(global.userData && global.userData.isAdmin);
        } catch (e) {
            return false;
        }
    }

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

    function loadAdminPrivateChars() {
        try {
            const raw = localStorage.getItem(ADMIN_PRIVATE_CHARS_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed.filter((x) => x && x.id) : [];
        } catch (e) {
            return [];
        }
    }

    function saveAdminPrivateChars() {
        try {
            localStorage.setItem(ADMIN_PRIVATE_CHARS_KEY, JSON.stringify(adminPrivateChars));
        } catch (e) {}
    }

    function saveState() {
        try {
            localStorage.setItem(STATE_KEY, JSON.stringify(state));
        } catch (e) {}
        scheduleIosEcosystemSync();
        scheduleDesktopPetSync();
        try {
            global.dispatchEvent(new CustomEvent('lzh:companion-updated', {
                detail: { characterId: state.activeCharacterId, mode: state.mode, isAngry: state.isAngry }
            }));
        } catch (e) {}
        if (global.LZHGamification && typeof global.LZHGamification.updateHomePortalSnippet === 'function') {
            global.LZHGamification.updateHomePortalSnippet();
        }
        if (global.LZHGamification && typeof global.LZHGamification.scheduleReviewNotifications === 'function') {
            global.LZHGamification.scheduleReviewNotifications().catch(() => {});
        }
        if (global.LzhApi && typeof global.LzhApi.request === 'function') {
            const isPrivateSlot = String(state.activeCharacterId || '').startsWith('priv_');
            global.LzhApi.request('/v1/v15/companion', {
                method: 'PATCH',
                body: {
                    mode: state.mode,
                    activeCharacterId: isPrivateSlot ? 'custom' : state.activeCharacterId,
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

    /* IndexedDB 儲存自訂與管理員私人立繪（v15.8.1：Blob + ObjectURL + 靜態縮圖 + 舊圖 GC，徹底防爆記憶體與卡死） */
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

    function dataUrlToBlobSafe(dataUrl) {
        try {
            const str = String(dataUrl || '');
            const comma = str.indexOf(',');
            if (comma < 0) return null;
            const header = str.slice(0, comma);
            const mimeMatch = header.match(/data:([^;]+)/i);
            const mime = mimeMatch ? mimeMatch[1] : 'image/png';
            const bin = atob(str.slice(comma + 1));
            const len = bin.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
            return new Blob([bytes], { type: mime });
        } catch (_) {
            return null;
        }
    }

    function registerBlobObjectUrl(key, blob, fallbackUrl = '') {
        const prevObjUrl = mediaObjectUrls.get(key);
        if (prevObjUrl) {
            try { URL.revokeObjectURL(prevObjUrl); } catch (_) {}
            mediaObjectUrls.delete(key);
        }
        if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            const objUrl = URL.createObjectURL(blob);
            mediaObjectUrls.set(key, objUrl);
            mediaCache.set(key, objUrl);
            return objUrl;
        }
        if (fallbackUrl) {
            mediaCache.set(key, fallbackUrl);
            return fallbackUrl;
        }
        return '';
    }

    function renderStaticCanvasFromSrc(srcUrl, maxDim, quality = 0.84, cropSquare = false) {
        return new Promise((resolve) => {
            let settled = false;
            const done = (val) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(val);
            };
            const timer = setTimeout(() => done(null), 4000);
            try {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    try {
                        const nw = img.naturalWidth || img.width || maxDim;
                        const nh = img.naturalHeight || img.height || maxDim;
                        let cw, ch, sx = 0, sy = 0, sw = nw, sh = nh;
                        if (cropSquare) {
                            const minSide = Math.min(nw, nh);
                            sx = Math.max(0, (nw - minSide) / 2);
                            sy = Math.max(0, (nh - minSide) / 4);
                            sw = minSide;
                            sh = minSide;
                            cw = maxDim;
                            ch = maxDim;
                        } else {
                            const scale = Math.min(1, maxDim / Math.max(nw, nh, 1));
                            cw = Math.max(64, Math.round(nw * scale));
                            ch = Math.max(64, Math.round(nh * scale));
                        }
                        canvas.width = cw;
                        canvas.height = ch;
                        const ctx = canvas.getContext('2d');
                        if (!ctx) return done(null);
                        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
                        const dataUrl = canvas.toDataURL('image/jpeg', quality);
                        canvas.width = 0;
                        canvas.height = 0;
                        done(dataUrl);
                    } catch (_) {
                        canvas.width = 0;
                        canvas.height = 0;
                        done(null);
                    }
                };
                img.onerror = () => done(null);
                img.src = srcUrl;
            } catch (_) {
                done(null);
            }
        });
    }

    function renderStaticBlobFromSrc(srcUrl, maxDim = 720, preferPng = false) {
        return new Promise((resolve) => {
            let settled = false;
            const done = (val) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(val);
            };
            const timer = setTimeout(() => done(null), 5000);
            try {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    try {
                        const nw = img.naturalWidth || img.width || maxDim;
                        const nh = img.naturalHeight || img.height || maxDim;
                        const scale = Math.min(1, maxDim / Math.max(nw, nh, 1));
                        const cw = Math.max(64, Math.round(nw * scale));
                        const ch = Math.max(64, Math.round(nh * scale));
                        canvas.width = cw;
                        canvas.height = ch;
                        const ctx = canvas.getContext('2d');
                        if (!ctx) return done(null);
                        ctx.drawImage(img, 0, 0, cw, ch);
                        const mime = preferPng ? 'image/png' : 'image/jpeg';
                        const quality = preferPng ? undefined : 0.84;
                        if (typeof canvas.toBlob === 'function') {
                            canvas.toBlob((blob) => {
                                canvas.width = 0;
                                canvas.height = 0;
                                done(blob || null);
                            }, mime, quality);
                        } else {
                            const du = canvas.toDataURL(mime, quality);
                            canvas.width = 0;
                            canvas.height = 0;
                            done(dataUrlToBlobSafe(du));
                        }
                    } catch (_) {
                        canvas.width = 0;
                        canvas.height = 0;
                        done(null);
                    }
                };
                img.onerror = () => done(null);
                img.src = srcUrl;
            } catch (_) {
                done(null);
            }
        });
    }

    async function processUploadedPortraitFile(file) {
        if (!file) return null;
        const nameLower = String(file.name || '').toLowerCase();
        const isGif = file.type === 'image/gif' || nameLower.endsWith('.gif');
        const isPngOrWebp = file.type === 'image/png' || file.type === 'image/webp' || nameLower.endsWith('.png') || nameLower.endsWith('.webp');
        const tempUrl = URL.createObjectURL(file);
        try {
            if (isGif) {
                if (file.size > MAX_ANIMATED_GIF_BYTES) {
                    const mb = (file.size / 1048576).toFixed(1);
                    const promptMsg = tr(
                        `這張 GIF 動圖大小為 ${mb} MB（超過建議上限 6 MB），在 iOS 上直接播放超大動圖容易導致記憶體不足卡死。\n\n要自動擷取高畫質靜態首幀套用嗎？（按「取消」可先自行壓縮至 6 MB 以下再上傳保留動畫）`,
                        `This animated GIF is ${mb} MB (over the 6 MB safety limit for iOS memory).\n\nExtract a crisp static frame instead? (Press Cancel to compress it under 6 MB first if you want animation.)`,
                        `このGIFは ${mb} MB（iOS安全上限 6 MB 超過）のため、そのまま再生するとフリーズする恐れがあります。\n\n高画質な静止フレームに変換して適用しますか？（キャンセルすると6 MB以下に圧縮してから再アップロードできます）`
                    );
                    const convertStatic = typeof global.lzhConfirm === 'function'
                        ? await global.lzhConfirm(promptMsg)
                        : (typeof global.confirm === 'function' ? global.confirm(promptMsg) : true);
                    if (!convertStatic) {
                        return { cancelled: true };
                    }
                    const [staticBlob, thumb] = await Promise.all([
                        renderStaticBlobFromSrc(tempUrl, 720, false),
                        renderStaticCanvasFromSrc(tempUrl, 160, 0.78, true)
                    ]);
                    if (!staticBlob) throw new Error(tr('GIF 首幀轉換失敗，請換一張圖片重試', 'Failed to convert GIF frame', 'GIFの変換に失敗しました'));
                    return { blob: staticBlob, thumb: thumb || '', convertedStatic: true, isAnimatedGif: false };
                }
                // <= 6 MB GIF：保留完整動圖 Blob，同時抽出單張 160x160 靜態縮圖供列表與 iOS 小工具使用
                const thumb = await renderStaticCanvasFromSrc(tempUrl, 160, 0.78, true);
                return { blob: file, thumb: thumb || '', convertedStatic: false, isAnimatedGif: true };
            }

            // 靜態圖片（PNG / JPG / WebP / HEIC）：自動縮放至 720px，避免 12MP 原圖撐爆記憶體
            const [resizedBlob, thumb] = await Promise.all([
                renderStaticBlobFromSrc(tempUrl, 720, isPngOrWebp),
                renderStaticCanvasFromSrc(tempUrl, 160, 0.78, true)
            ]);
            return {
                blob: resizedBlob || file,
                thumb: thumb || '',
                convertedStatic: false,
                isAnimatedGif: false
            };
        } finally {
            try { URL.revokeObjectURL(tempUrl); } catch (_) {}
        }
    }

    async function saveMediaBlob(key, blobOrDataUrl, thumbDataUrl = '') {
        let blobToStore = null;
        if (blobOrDataUrl instanceof Blob) {
            blobToStore = blobOrDataUrl;
        } else if (typeof blobOrDataUrl === 'string' && blobOrDataUrl.startsWith('data:')) {
            blobToStore = dataUrlToBlobSafe(blobOrDataUrl);
        }
        const displayUrl = blobToStore
            ? registerBlobObjectUrl(key, blobToStore)
            : (typeof blobOrDataUrl === 'string' ? (mediaCache.set(key, blobOrDataUrl), blobOrDataUrl) : '');
        if (thumbDataUrl) {
            mediaThumbCache.set(key, thumbDataUrl);
        } else if (displayUrl) {
            mediaThumbCache.delete(key);
        }
        avatarBase64Cache.clear();
        lastIosSyncedAvatarSig = '';
        try {
            const db = await openMediaDb();
            const record = blobToStore
                ? { __v: 2, blob: blobToStore, thumb: thumbDataUrl || '', mime: blobToStore.type || '', updatedAt: Date.now() }
                : blobOrDataUrl;
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, 'readwrite');
                tx.objectStore(IDB_STORE).put(record, key);
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
            });
        } catch (e) {}
        return displayUrl;
    }

    async function deleteMediaBlob(key) {
        if (!key) return;
        const prevObjUrl = mediaObjectUrls.get(key);
        if (prevObjUrl) {
            try { URL.revokeObjectURL(prevObjUrl); } catch (_) {}
            mediaObjectUrls.delete(key);
        }
        mediaCache.delete(key);
        mediaThumbCache.delete(key);
        try {
            const db = await openMediaDb();
            await new Promise((resolve) => {
                const tx = db.transaction(IDB_STORE, 'readwrite');
                tx.objectStore(IDB_STORE).delete(key);
                tx.oncomplete = resolve;
                tx.onerror = resolve;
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
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
            if (!val) return '';
            // v15.8.1 新格式：{ __v: 2, blob, thumb }
            if (typeof val === 'object' && val.blob instanceof Blob) {
                const objUrl = registerBlobObjectUrl(key, val.blob);
                if (val.thumb) mediaThumbCache.set(key, val.thumb);
                return objUrl;
            }
            // 向下相容 v15.3–v15.8.0 舊版 raw data: 字串（自動轉輕量 ObjectURL，避免巨型 Base64 塞進 innerHTML）
            if (typeof val === 'string') {
                const blob = val.startsWith('data:') ? dataUrlToBlobSafe(val) : null;
                if (blob) {
                    const objUrl = registerBlobObjectUrl(key, blob, val);
                    return objUrl;
                }
                mediaCache.set(key, val);
                return val;
            }
            return '';
        } catch (e) {
            return '';
        }
    }

    function getPortraitThumbUrl(key, fallbackUrl = 'images/companions/sakura_happy.png') {
        if (!key) return fallbackUrl;
        return mediaThumbCache.get(key) || mediaCache.get(key) || fallbackUrl;
    }

    async function warmCustomMedia() {
        if (warmMediaInFlight) return warmMediaInFlight;
        warmMediaInFlight = (async () => {
            const keys = [];
            if (state.custom.happyImageKey) keys.push(state.custom.happyImageKey);
            if (state.custom.angryImageKey) keys.push(state.custom.angryImageKey);
            for (const p of adminPrivateChars) {
                if (p.happyImageKey) keys.push(p.happyImageKey);
                if (p.angryImageKey) keys.push(p.angryImageKey);
            }
            for (const k of keys) {
                if (!mediaCache.has(k)) {
                    await loadMediaBlob(k);
                }
            }
            if (global.LZHGamification && typeof global.LZHGamification.updateHomePortalSnippet === 'function') {
                global.LZHGamification.updateHomePortalSnippet();
            }
            // 注意（v15.8.1 關鍵修復）：絕不在 warmCustomMedia() 內回呼 syncToIosEcosystem()，徹底消除無限遞迴卡死！
        })();
        try {
            await warmMediaInFlight;
        } finally {
            warmMediaInFlight = null;
        }
    }

    function findPrivateCharById(cid) {
        if (!cid || !String(cid).startsWith('priv_')) return null;
        return adminPrivateChars.find((x) => x.id === cid) || null;
    }

    function localizeChar(raw) {
        if (!raw) return raw;
        const lang = getUiLang();
        const i18nLines = raw.linesI18n && raw.linesI18n[lang];
        return {
            ...raw,
            name: (raw.nameI18n && raw.nameI18n[lang]) || raw.name,
            shortName: (raw.shortNameI18n && raw.shortNameI18n[lang]) || raw.shortName,
            role: (raw.roleI18n && raw.roleI18n[lang]) || raw.role,
            personalityLabel: (raw.personalityLabelI18n && raw.personalityLabelI18n[lang]) || raw.personalityLabel,
            desc: (raw.descI18n && raw.descI18n[lang]) || raw.desc,
            lines: i18nLines || raw.lines
        };
    }

    function localizeOutfit(o) {
        if (!o) return o;
        const lang = getUiLang();
        return {
            ...o,
            name: (o.nameI18n && o.nameI18n[lang]) || o.name,
            badge: (o.badgeI18n && o.badgeI18n[lang]) || o.badge
        };
    }

    function getEffectiveChar() {
        if (state.mode === 'pet') return localizeChar(CHARACTERS.fox_pet);

        // 管理員本機私人角色槽（僅管理員且存在於本機）
        if (String(state.activeCharacterId || '').startsWith('priv_') && isAdminUser()) {
            const slot = findPrivateCharById(state.activeCharacterId);
            if (slot) {
                const locSakura = localizeChar(CHARACTERS.sakura);
                const locKohaku = localizeChar(CHARACTERS.kohaku);
                const greetLines = Array.isArray(slot.greetLines) && slot.greetLines.length ? slot.greetLines : locSakura.lines.greet;
                const angryLines = Array.isArray(slot.angryLines) && slot.angryLines.length ? slot.angryLines : locSakura.lines.angry;
                const pokeLines = Array.isArray(slot.pokeLines) && slot.pokeLines.length ? slot.pokeLines : locKohaku.lines.poke;
                const voicePreset = slot.voiceProfile || 'sakura';
                return {
                    id: slot.id,
                    name: slot.name || tr('私人自訂角色', 'Private Custom', 'プライベートキャラ'),
                    shortName: (slot.name || tr('伴侶', 'Partner', '相棒')).slice(0, 10),
                    role: slot.role || tr('🔐 私人角色槽', '🔐 Private Slot', '🔐 プライベート枠'),
                    gender: voicePreset === 'soma' ? 'male' : 'female',
                    voiceProfile: voicePreset,
                    voiceId: slot.voiceId || '',
                    refAudio: slot.refAudio || '',
                    promptText: slot.promptText || '',
                    promptLang: slot.promptLang || 'zh',
                    personality: voicePreset === 'kohaku' ? 'energetic' : 'gentle',
                    avatars: {
                        happy: mediaCache.get(slot.happyImageKey) || 'images/companions/sakura_happy.png',
                        angry: mediaCache.get(slot.angryImageKey) || mediaCache.get(slot.happyImageKey) || 'images/companions/sakura_angry.png'
                    },
                    lines: { greet: greetLines, angry: angryLines, poke: pokeLines }
                };
            }
        }

        if (state.activeCharacterId === 'custom') {
            const baseLines = state.custom.personality === 'energetic'
                ? localizeChar(CHARACTERS.kohaku).lines
                : localizeChar(CHARACTERS.sakura).lines;
            const customDisplayName = state.custom.name && state.custom.name !== '我的專屬伴侶'
                ? state.custom.name
                : tr('我的專屬伴侶', 'My Custom Companion', 'マイパートナー');
            return {
                id: 'custom',
                name: customDisplayName,
                shortName: customDisplayName.slice(0, 10),
                role: tr('自訂專屬角色', 'Custom Companion', 'カスタム相棒'),
                gender: 'female',
                voiceProfile: state.custom.personality === 'energetic' ? 'kohaku' : 'sakura',
                personality: state.custom.personality || 'gentle',
                avatars: {
                    happy: mediaCache.get(state.custom.happyImageKey) || 'images/companions/sakura_happy.png',
                    angry: mediaCache.get(state.custom.angryImageKey) || mediaCache.get(state.custom.happyImageKey) || 'images/companions/sakura_angry.png'
                },
                lines: baseLines
            };
        }
        return localizeChar(CHARACTERS[state.activeCharacterId] || CHARACTERS.kohaku);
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
            return tr(
                `${ch.shortName}：今天目標達成啦！你超棒的～`,
                `${ch.shortName}: Daily goal complete! Amazing job~`,
                `${ch.shortName}：今日の目標達成だよ！すごいね〜`
            );
        }
        if (dueCount > 0) {
            return tr(
                `${ch.shortName}：還有 ${dueCount} 張到期單字等著我們消滅喔！`,
                `${ch.shortName}: ${dueCount} due cards waiting for us!`,
                `${ch.shortName}：あと ${dueCount} 枚の復習カードが待ってるよ！`
            );
        }
        return ch.lines.greet[0];
    }

    function triggerAngryPenalty(reason) {
        state.isAngry = true;
        state.angryReason = reason || tr('昨天沒有完成每日學習目標！', 'Missed yesterday’s daily study goal!', '昨日の学習目標が未達成でした！');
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
            global.showToast(
                tr(
                    `💕 ${getActiveCharacterName()} 看到你認真複習，氣已經消了喔！`,
                    `💕 ${getActiveCharacterName()} cheered up seeing you study hard!`,
                    `💕 ${getActiveCharacterName()}はあなたが頑張る姿を見て機嫌が直ったよ！`
                ),
                'success'
            );
        }
    }

    function addAffection(delta, silent = false) {
        state.affectionPoints = Math.max(0, Math.min(9999, (Number(state.affectionPoints) || 0) + (Number(delta) || 0)));
        saveState();
        if (!silent && delta > 0 && typeof global.showToast === 'function') {
            global.showToast(`❤️ ${getActiveCharacterName()} ${tr('好感度', 'Affection', '好感度')} +${delta}`, 'success');
        }
    }

    function getAffectionLevel() {
        const pts = Number(state.affectionPoints) || 0;
        const lv = Math.floor(pts / 100) + 1;
        const nextReq = lv * 100;
        const pct = Math.min(100, Math.round(((pts % 100) / 100) * 100));
        return { level: lv, points: pts, nextReq, pct };
    }

    function speakCue(cueId, overrideText = '') {
        const ch = getEffectiveChar();
        const fallbackMap = {
            welcome_01: ch.lines.greet[0],
            goal_done: tr('恭喜完成今日目標！獎勵我都幫你準備好囉！', 'Daily goal complete! Your rewards are ready!', '今日の目標達成おめでとう！ご褒美を用意したよ！'),
            angry_miss_01: ch.lines.angry[0],
            combo_10: tr('十連擊！這速度太離譜啦！', '10 combo! You are unstoppable!', '10コンボ！すごいスピードだね！'),
            poke: ch.lines.poke[0]
        };
        const text = String(overrideText || fallbackMap[cueId] || ch.lines.greet[0]);
        // v15.4.3：伴侶與嚮導全面採用純文字氣泡互動（暫停人機語音；單字卡英文／日文發音維持開啟）
        const bubble = document.getElementById('lzhCompanionSpeechBubble');
        if (bubble) bubble.textContent = `「${text}」`;
        if (!global.LZHAudioEngine || (typeof global.LZHAudioEngine.isCompanionVoiceEnabled === 'function' && !global.LZHAudioEngine.isCompanionVoiceEnabled())) {
            return;
        }
        const lang = state.guideVoiceLang || 'zh';
        const style = cueId === 'angry_miss_01' ? 'angry' : (cueId === 'poke' ? 'tease' : 'guide');
        global.LZHAudioEngine.speakGuideCue(cueId, text, lang, style, {
            voiceProfile: ch.voiceProfile || ch.id,
            gender: ch.gender || 'female',
            voiceId: ch.voiceId || '',
            refAudio: ch.refAudio || '',
            promptText: ch.promptText || '',
            promptLang: ch.promptLang || lang
        });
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

    function getIosPlugin() {
        try {
            return (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.IosScreenTranslate) || null;
        } catch (e) {
            return null;
        }
    }

    function drawImageToAvatarJpeg(img) {
        const size = 160;
        const canvas = document.createElement('canvas');
        try {
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) return '';
            const nw = img.naturalWidth || img.width || size;
            const nh = img.naturalHeight || img.height || size;
            const minSide = Math.min(nw, nh);
            const sx = Math.max(0, (nw - minSide) / 2);
            const sy = Math.max(0, (nh - minSide) / 4);
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            return canvas.toDataURL('image/jpeg', 0.78);
        } finally {
            canvas.width = 0;
            canvas.height = 0;
        }
    }

    function getActiveCustomMediaKey() {
        if (state.mode === 'pet') return '';
        if (String(state.activeCharacterId || '').startsWith('priv_') && isAdminUser()) {
            const slot = findPrivateCharById(state.activeCharacterId);
            if (!slot) return '';
            return state.isAngry ? (slot.angryImageKey || slot.happyImageKey || '') : (slot.happyImageKey || '');
        }
        if (state.activeCharacterId === 'custom') {
            return state.isAngry ? (state.custom.angryImageKey || state.custom.happyImageKey || '') : (state.custom.happyImageKey || '');
        }
        return '';
    }

    async function avatarToBase64Cached(url, mediaKey = '') {
        if (mediaKey && mediaThumbCache.has(mediaKey)) {
            return mediaThumbCache.get(mediaKey);
        }
        const cleanUrl = String(url || '').trim();
        if (!cleanUrl) return '';
        if (avatarBase64Cache.has(cleanUrl)) {
            return avatarBase64Cache.get(cleanUrl);
        }

        const encodeFromSrc = (srcUrl, useCors) => new Promise((resolve) => {
            let settled = false;
            const done = (v) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(v);
            };
            const timer = setTimeout(() => done(''), 3000);
            try {
                const img = new Image();
                if (useCors) img.crossOrigin = 'anonymous';
                img.onload = () => {
                    try {
                        done(drawImageToAvatarJpeg(img));
                    } catch (err) {
                        done('');
                    }
                };
                img.onerror = () => done('');
                img.src = srcUrl;
            } catch (e) {
                done('');
            }
        });

        try {
            // 1. data: 或 blob: URL 直接無 CORS 壓縮編碼為 160x160 靜態 JPEG
            if (cleanUrl.startsWith('data:') || cleanUrl.startsWith('blob:')) {
                const encoded = await encodeFromSrc(cleanUrl, false);
                if (encoded) {
                    avatarBase64Cache.set(cleanUrl, encoded);
                    if (mediaKey) mediaThumbCache.set(mediaKey, encoded);
                }
                return encoded;
            }

            // 2. 本機同源資源（capacitor://localhost 或相對路徑）先用 fetch→Blob 避免 iOS WKWebView crossOrigin 失敗
            let encoded = '';
            try {
                const res = await fetch(cleanUrl);
                if (res && res.ok) {
                    const blob = await res.blob();
                    const objUrl = URL.createObjectURL(blob);
                    try {
                        encoded = await encodeFromSrc(objUrl, false);
                    } finally {
                        URL.revokeObjectURL(objUrl);
                    }
                }
            } catch (e) {}

            // 3. 退回直接載入（不帶 crossOrigin 防止本機方案擋圖）
            if (!encoded) {
                encoded = await encodeFromSrc(cleanUrl, false);
            }
            if (encoded) {
                avatarBase64Cache.set(cleanUrl, encoded);
            }
            return encoded;
        } catch (e) {
            return '';
        }
    }

    function getNotificationIconInfo() {
        const resolvedCharId = state.mode === 'pet' ? 'fox_pet' : String(state.activeCharacterId || 'kohaku');
        const androidMap = {
            kohaku: 'companion_kohaku',
            sakura: 'companion_sakura',
            soma: 'companion_soma',
            fox_pet: 'companion_fox_pet'
        };
        return {
            characterId: resolvedCharId,
            characterName: getActiveCharacterName(),
            iconUrl: getActiveAvatarUrl(),
            androidLargeIcon: androidMap[resolvedCharId] || 'companion_kohaku',
            androidSmallIcon: 'ic_stat_lzhcard'
        };
    }

    function scheduleDesktopPetSync(immediate = false) {
        if (desktopSyncDebounceTimer) {
            clearTimeout(desktopSyncDebounceTimer);
            desktopSyncDebounceTimer = null;
        }
        if (immediate) {
            syncToDesktopPet();
            return;
        }
        desktopSyncDebounceTimer = setTimeout(() => {
            desktopSyncDebounceTimer = null;
            syncToDesktopPet();
        }, 250);
    }

    async function syncToDesktopPet() {
        try {
            if (!global.LZHDesktopWidget || typeof global.LZHDesktopWidget.syncCompanion !== 'function') return;
            const resolvedCharId = state.mode === 'pet' ? 'fox_pet' : String(state.activeCharacterId || 'kohaku');
            const isCustomSlot = resolvedCharId === 'custom' || resolvedCharId.startsWith('priv_');
            if (isCustomSlot) {
                await warmCustomMedia().catch(() => {});
            }
            const avatarUrl = getActiveAvatarUrl();
            const activeMediaKey = getActiveCustomMediaKey();
            const avatarBase64 = isCustomSlot ? await avatarToBase64Cached(avatarUrl, activeMediaKey) : '';
            global.LZHDesktopWidget.syncCompanion({
                characterId: resolvedCharId,
                companionName: getActiveCharacterName(),
                mode: state.mode,
                isAngry: Boolean(state.isAngry),
                avatarBase64,
                updatedAt: Date.now()
            });
        } catch (_) {}
    }

    function scheduleIosEcosystemSync(extraStudyInfo = null, immediate = false) {
        if (!isIosPlatform()) return;
        if (extraStudyInfo) iosSyncQueuedExtra = extraStudyInfo;
        if (iosSyncDebounceTimer) {
            clearTimeout(iosSyncDebounceTimer);
            iosSyncDebounceTimer = null;
        }
        if (immediate) {
            syncToIosEcosystem(iosSyncQueuedExtra);
            iosSyncQueuedExtra = null;
            return;
        }
        iosSyncDebounceTimer = setTimeout(() => {
            iosSyncDebounceTimer = null;
            const queued = iosSyncQueuedExtra;
            iosSyncQueuedExtra = null;
            syncToIosEcosystem(queued);
        }, 350);
    }

    /**
     * 完整橋接 iOS 主畫面互動伴侶小工具、鎖屏小工具、伴侶動態島與原生排程通知 (v15.8.1 防遞迴＋單飛節流版)
     */
    async function syncToIosEcosystem(extraStudyInfo = null) {
        if (!isIosPlatform()) return;
        if (iosSyncInFlight) {
            iosSyncQueuedExtra = extraStudyInfo || iosSyncQueuedExtra || { _retry: true };
            return;
        }
        iosSyncInFlight = true;
        try {
            const plugin = getIosPlugin();
            if (!plugin || typeof plugin.syncCompanionProgress !== 'function') return;

            const gami = global.LZHGamification && global.LZHGamification.getState ? global.LZHGamification.getState() : null;
            const aff = getAffectionLevel();
            const list = Array.isArray(global.wordList) ? global.wordList : [];
            const now = Date.now();
            const dueCards = list.filter((w) => w && (!w.state || w.state === 'new' || (Number(w.nextReview) || 0) <= now));
            const dueCount = extraStudyInfo && Number.isFinite(extraStudyInfo.dueCount) ? extraStudyInfo.dueCount : dueCards.length;
            const totalWords = extraStudyInfo && Number.isFinite(extraStudyInfo.totalWords) ? extraStudyInfo.totalWords : list.length;
            const todayReviews = gami ? gami.today.reviews : 0;
            const targetReviews = gami ? Math.max(1, gami.goals.targetReviews || 20) : 20;
            const streakDays = extraStudyInfo && Number.isFinite(extraStudyInfo.streakDays)
                ? extraStudyInfo.streakDays
                : Math.max(Number(gami?.streakDays) || 0, Number(global.userData?.progression?.streakDays) || 0);
            const featured = dueCards[0] || list[0] || null;
            const featuredWord = extraStudyInfo && extraStudyInfo.featuredWord !== undefined
                ? extraStudyInfo.featuredWord
                : (featured ? String(featured.word || '').trim() : '');
            const featuredMeaning = extraStudyInfo && extraStudyInfo.featuredMeaning !== undefined
                ? extraStudyInfo.featuredMeaning
                : (featured ? String(featured.meaning || '').trim() : '');

            const resolvedCharId = state.mode === 'pet' ? 'fox_pet' : state.activeCharacterId;
            const isCustomSlot = resolvedCharId === 'custom' || String(resolvedCharId || '').startsWith('priv_');
            if (isCustomSlot) {
                await warmCustomMedia().catch(() => {});
            }
            const avatarUrl = getActiveAvatarUrl();
            const activeMediaKey = getActiveCustomMediaKey();
            const avatarSig = `${resolvedCharId}|${state.isAngry ? '1' : '0'}|${activeMediaKey || avatarUrl}`;
            let avatarBase64 = '';
            if (avatarSig !== lastIosSyncedAvatarSig) {
                avatarBase64 = await avatarToBase64Cached(avatarUrl, activeMediaKey);
                if (avatarBase64 || !isCustomSlot) {
                    lastIosSyncedAvatarSig = avatarSig;
                }
            }

            const payload = {
                characterId: resolvedCharId,
                companionName: getActiveCharacterName(),
                mode: state.mode,
                affectionPoints: aff.points,
                affectionLevel: aff.level,
                isAngry: Boolean(state.isAngry),
                todayReviews,
                targetReviews,
                streakDays,
                dueCount,
                totalWords,
                featuredWord,
                featuredMeaning,
                greeting: getHomeGreeting(todayReviews, targetReviews, dueCount),
                lang: getUiLang(),
                avatarBase64,
                clearCustomAvatar: !isCustomSlot
            };

            await plugin.syncCompanionProgress(payload).catch(() => {});

            if (localStorage.getItem(IOS_LA_PREF_KEY) === 'true' && typeof plugin.startCompanionLiveActivity === 'function') {
                plugin.startCompanionLiveActivity(payload).catch(() => {});
            }

            if (gami && typeof plugin.scheduleCompanionNotifications === 'function') {
                const name = getActiveCharacterName();
                plugin.scheduleCompanionNotifications({
                    enabled: gami.goals.reminderEnabled !== false,
                    hour: Number(gami.goals.reminderHour) || 20,
                    minute: 0,
                    companionName: name,
                    goalDone: todayReviews >= targetReviews,
                    title: tr(`${name}提醒你背單字囉！`, `${name} reminds you to study!`, `${name}からの単語リマインダー！`),
                    body: tr(
                        `今天已完成 ${todayReviews}/${targetReviews} 張，回來維持連勝吧！`,
                        `Progress ${todayReviews}/${targetReviews} today. Keep your streak alive!`,
                        `今日は ${todayReviews}/${targetReviews} 枚達成。連続記録を守ろう！`
                    ),
                    lateTitle: tr(`${name}快生氣囉 💢`, `${name} is about to pout 💢`, `${name}がぷんぷんしてるよ 💢`),
                    lateBody: tr(
                        '快過午夜了！趕快補完今日單字目標保護連勝吧～',
                        'Almost midnight! Finish today’s goal to save your streak!',
                        'もうすぐ日付が変わるよ！今のうちに目標を達成しよう！'
                    )
                }).catch(() => {});
            }
        } catch (e) {
        } finally {
            iosSyncInFlight = false;
            if (iosSyncQueuedExtra) {
                const nextExtra = iosSyncQueuedExtra._retry ? null : iosSyncQueuedExtra;
                iosSyncQueuedExtra = null;
                scheduleIosEcosystemSync(nextExtra, false);
            }
        }
    }

    async function toggleIosLiveActivity(forceEnable) {
        const plugin = getIosPlugin();
        const cur = localStorage.getItem(IOS_LA_PREF_KEY) === 'true';
        const next = forceEnable !== undefined ? Boolean(forceEnable) : !cur;
        try {
            localStorage.setItem(IOS_LA_PREF_KEY, next ? 'true' : 'false');
        } catch (e) {}

        if (plugin) {
            if (next && typeof plugin.startCompanionLiveActivity === 'function') {
                await syncToIosEcosystem();
                if (typeof global.showToast === 'function') {
                    global.showToast(tr('🏝️ 已啟動伴侶動態島常駐進度條！', '🏝️ Companion Dynamic Island enabled!', '🏝️ パートナーのDynamic Islandを開始しました！'), 'success');
                }
            } else if (!next && typeof plugin.stopCompanionLiveActivity === 'function') {
                await plugin.stopCompanionLiveActivity().catch(() => {});
                if (typeof global.showToast === 'function') {
                    global.showToast(tr('已關閉伴侶動態島常駐顯示', 'Companion Dynamic Island stopped', 'パートナーのDynamic Islandを停止しました'), 'info');
                }
            }
        }
        renderModal();
        return next;
    }

    function applyExternalWidgetPokes(pokes) {
        const count = Math.max(1, Number(pokes) || 1);
        const gain = count * 2;
        addAffection(gain, true);
        if (typeof global.showToast === 'function') {
            global.showToast(
                tr(
                    `💕 收到你在 iOS 桌面小工具摸了 ${getActiveCharacterName()} ${count} 次！好感度 +${gain}`,
                    `💕 Synced ${count} home-screen widget pat(s) for ${getActiveCharacterName()}! Affection +${gain}`,
                    `💕 iOSウィジェットで${getActiveCharacterName()}を${count}回なでました！好感度 +${gain}`
                ),
                'success'
            );
        }
    }

    async function drainIosWidgetPokes() {
        if (!isIosPlatform()) return 0;
        try {
            const plugin = getIosPlugin();
            if (!plugin || typeof plugin.drainPendingCompanionPokes !== 'function') return 0;
            const res = await plugin.drainPendingCompanionPokes();
            const pokes = Number(res && res.pokes) || 0;
            if (pokes > 0) {
                applyExternalWidgetPokes(pokes);
            }
            return pokes;
        } catch (e) {
            return 0;
        }
    }

    function buyOrEquipOutfit(outfitId) {
        const rawO = OUTFITS.find((x) => x.id === outfitId);
        if (!rawO) return;
        const o = localizeOutfit(rawO);
        if (state.ownedOutfits.includes(outfitId)) {
            state.equippedOutfits[o.charId] = outfitId;
            saveState();
            if (typeof global.showToast === 'function') {
                global.showToast(tr(`已替角色換上「${o.name}」`, `Equipped "${o.name}"`, `「${o.name}」に着替えました`), 'success');
            }
            renderModal();
            return;
        }
        const gami = global.LZHGamification;
        if (!gami || !gami.spendCurrency(o.currency, o.price)) {
            const msg = o.currency === 'crystals'
                ? tr(`💎 星光晶石不足（需要 ${o.price} 晶石，此為儲值限定造型）`, `💎 Not enough Crystals (need ${o.price})`, `💎 クリスタル不足（必要：${o.price}）`)
                : tr(`🪙 金幣不足（需要 ${o.price} 金幣，刷單字或解每日任務即可獲得）`, `🪙 Not enough Coins (need ${o.price}; earn from reviews & missions)`, `🪙 コイン不足（必要：${o.price}・復習やミッションで獲得）`);
            if (typeof global.showToast === 'function') global.showToast(msg, 'warning');
            return;
        }
        state.ownedOutfits.push(outfitId);
        state.equippedOutfits[o.charId] = outfitId;
        saveState();
        if (typeof global.showToast === 'function') {
            global.showToast(tr(`🎉 已解鎖並穿戴「${o.name}」！`, `🎉 Unlocked & equipped "${o.name}"!`, `🎉 「${o.name}」を解放して着替えました！`), 'success');
        }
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

    function renderAdminPrivateTab() {
        const ttsCfg = global.LZHAudioEngine && typeof global.LZHAudioEngine.getCustomTtsConfig === 'function'
            ? global.LZHAudioEngine.getCustomTtsConfig()
            : { enabled: false, engine: 'gptsovits', baseUrl: '', apiKey: '', defaultVoiceId: '', defaultRefAudio: '', defaultPromptText: '', defaultPromptLang: 'zh' };

        const editing = editingPrivateCharId
            ? adminPrivateChars.find((x) => x.id === editingPrivateCharId)
            : null;

        const slotCards = adminPrivateChars.length
            ? adminPrivateChars.map((slot) => {
                const isEquipped = state.mode === 'partner' && state.activeCharacterId === slot.id;
                const thumb = getPortraitThumbUrl(slot.happyImageKey, 'images/companions/sakura_happy.png');
                return `
                    <div class="p-3.5 rounded-2xl border ${isEquipped ? 'border-[#007AFF] bg-[#007AFF]/5' : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#2C2C2E]'} flex items-center gap-3">
                        <img src="${thumb}" onerror="this.src='images/logo-fox.svg'" class="w-14 h-14 rounded-2xl object-cover shrink-0 bg-white dark:bg-[#1C1C1E]">
                        <div class="flex-1 min-w-0">
                            <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${escapeHtml(slot.name)}</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${escapeHtml(slot.role || '私人角色槽')} · 聲線: ${escapeHtml(slot.voiceProfile || 'sakura')}</div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" data-priv-equip="${escapeHtml(slot.id)}" class="px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${isEquipped ? 'bg-[#007AFF] text-white' : 'bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200'}">
                                ${isEquipped ? '使用中' : '套用'}
                            </button>
                            <button type="button" data-priv-edit="${escapeHtml(slot.id)}" class="px-2 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-700 text-xs font-semibold cursor-pointer">編輯</button>
                            <button type="button" data-priv-del="${escapeHtml(slot.id)}" class="px-2 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-semibold cursor-pointer">刪</button>
                        </div>
                    </div>
                `;
            }).join('')
            : `<div class="p-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                   尚未建立私人自訂角色槽。點擊下方表單即可建立無上限本機私人角色（僅儲存於管理員此裝置本機，同步顯示於首頁與 iOS 伴侶小工具）。
               </div>`;

        return `
            <div class="space-y-4">
                <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">🔐 管理員專屬私人角色槽（無上限）</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400">僅管理員帳號可見；角色立繪、名稱、台詞與自訂語音參數皆儲存於本機裝置，不公開至商店或伺服器。</div>
                        </div>
                        <button type="button" id="lzhPrivNewSlotBtn" class="px-3 py-1.5 rounded-xl bg-[#007AFF]/10 text-[#007AFF] text-xs font-bold shrink-0 cursor-pointer">＋ 新槽位</button>
                    </div>
                    <div class="space-y-2">${slotCards}</div>
                </div>

                <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                    <div class="text-sm font-bold text-slate-900 dark:text-white">
                        ${editing ? `✏️ 編輯角色槽：${escapeHtml(editing.name)}` : '✨ 建立新私人角色槽'}
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="space-y-1 text-xs font-semibold">
                            <span>角色名稱</span>
                            <input id="lzhPrivName" type="text" maxlength="24" value="${escapeHtml(editing ? editing.name : '')}" placeholder="輸入自訂角色名稱" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                        </label>
                        <label class="space-y-1 text-xs font-semibold">
                            <span>稱號／角色定位</span>
                            <input id="lzhPrivRole" type="text" maxlength="24" value="${escapeHtml(editing ? editing.role : '')}" placeholder="例：專屬學習秘書" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="space-y-1 text-xs font-semibold">
                            <span>預設情感神經聲線</span>
                            <select id="lzhPrivVoiceProfile" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                                <option value="kohaku" ${(!editing || editing.voiceProfile === 'kohaku') ? 'selected' : ''}>活潑元氣女聲（HsiaoChen / Nanami）</option>
                                <option value="sakura" ${(editing && editing.voiceProfile === 'sakura') ? 'selected' : ''}>溫柔甜美女聲（HsiaoYu / Nanami）</option>
                                <option value="soma" ${(editing && editing.voiceProfile === 'soma') ? 'selected' : ''}>清爽溫潤男聲（YunJhe / Keita）</option>
                            </select>
                        </label>
                        <label class="space-y-1 text-xs font-semibold">
                            <span>選配：GPT-SoVITS / Fish Speech 聲線 ID</span>
                            <input id="lzhPrivVoiceId" type="text" value="${escapeHtml(editing ? (editing.voiceId || editing.refAudio || '') : '')}" placeholder="reference_id 或 ref_audio 路徑" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-xs font-mono">
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-[#007AFF] transition space-y-0.5">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">😊 上傳開心／平常立繪</div>
                            <div id="lzhPrivHappyHint" class="text-[11px] text-slate-400">${editing && editing.happyImageKey ? '已上傳（可重新覆蓋）' : '支援 PNG / JPG / WebP / GIF'}</div>
                            <input id="lzhPrivHappyFile" type="file" accept="image/*" class="hidden">
                        </label>
                        <label class="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-rose-400 transition space-y-0.5">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">😠 上傳生氣表情立繪</div>
                            <div id="lzhPrivAngryHint" class="text-[11px] text-slate-400">${editing && editing.angryImageKey ? '已上傳（可重新覆蓋）' : '未達目標時切換顯示'}</div>
                            <input id="lzhPrivAngryFile" type="file" accept="image/*" class="hidden">
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="space-y-1 text-xs font-semibold">
                            <span>日常招呼台詞（一行一句）</span>
                            <textarea id="lzhPrivGreetLines" rows="2" placeholder="嗨，準備好一起背單字了嗎？" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-xs">${escapeHtml(editing && editing.greetLines ? editing.greetLines.join('\n') : '')}</textarea>
                        </label>
                        <label class="space-y-1 text-xs font-semibold">
                            <span>點擊互動／生氣台詞（一行一句）</span>
                            <textarea id="lzhPrivPokeLines" rows="2" placeholder="喂，今天的單字背完了嗎？" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-xs">${escapeHtml(editing && editing.pokeLines ? editing.pokeLines.join('\n') : '')}</textarea>
                        </label>
                    </div>
                    <button type="button" id="lzhPrivSaveBtn" class="w-full py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">
                        ${editing ? '儲存變更並套用' : '建立並立即套用為目前伴侶'}
                    </button>
                </div>

                <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">🎙️ 開源高擬真語音引擎（GPT-SoVITS / Fish Speech）</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400">若有 GPU 電腦自架 API，填寫網址即可啟用近乎真人之情感語音；斷線時自動回退免費神經聲線。</div>
                        </div>
                        <label class="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0">
                            <input id="lzhCustomTtsEnabled" type="checkbox" ${ttsCfg.enabled ? 'checked' : ''} class="w-4 h-4 accent-[#007AFF]">
                            <span>啟用</span>
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <select id="lzhCustomTtsEngine" class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                            <option value="gptsovits" ${ttsCfg.engine === 'gptsovits' ? 'selected' : ''}>GPT-SoVITS API v2</option>
                            <option value="fishspeech" ${ttsCfg.engine === 'fishspeech' ? 'selected' : ''}>Fish Speech (OpenAudio)</option>
                        </select>
                        <input id="lzhCustomTtsUrl" type="url" value="${escapeHtml(ttsCfg.baseUrl)}" placeholder="https://your-gpu-pc.ts.net 或 http://192.168.0.x:9880" class="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-xs font-mono">
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input id="lzhCustomTtsRef" type="text" value="${escapeHtml(ttsCfg.engine === 'fishspeech' ? ttsCfg.defaultVoiceId : ttsCfg.defaultRefAudio)}" placeholder="預設 ref_audio_path 或 reference_id" class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-xs font-mono">
                        <input id="lzhCustomTtsPrompt" type="text" value="${escapeHtml(ttsCfg.defaultPromptText)}" placeholder="GPT-SoVITS 參考音檔對應台詞（選填）" class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-xs">
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" id="lzhSaveCustomTtsBtn" class="flex-1 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer">儲存語音端點設定</button>
                        <button type="button" id="lzhTestCustomTtsBtn" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold cursor-pointer">🔊 測試發聲</button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderModal() {
        const host = document.getElementById('lzhCompanionHost');
        if (!host) return;
        const onIos = isIosPlatform();
        const admin = isAdminUser();
        if (!onIos && activeTab === 'ios') activeTab = 'select';
        if (!admin && activeTab === 'admin_private') activeTab = 'select';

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
                    name: (state.custom.name && state.custom.name !== '我的專屬伴侶') ? state.custom.name : tr('自訂專屬角色', 'Custom Companion', 'カスタムキャラ'),
                    role: tr('自訂立繪 / Live2D', 'Custom Art / Live2D', 'カスタム画像 / Live2D'),
                    desc: tr('上傳圖片或 Live2D 打造專屬桌寵與伴侶。', 'Upload images or Live2D for your own companion.', '画像やLive2Dで自分だけの相棒を作成。'),
                    avatars: { happy: getPortraitThumbUrl(state.custom.happyImageKey, 'images/companions/sakura_happy.png') }
                } : localizeChar(CHARACTERS[cid]);
                const isActive = state.mode === 'partner' && state.activeCharacterId === cid;
                return `
                    <button type="button" data-pick-char="${cid}" class="text-left p-3.5 rounded-2xl border transition flex items-center gap-3 cursor-pointer ${isActive ? 'border-[#007AFF] bg-[#007AFF]/6 shadow-xs' : 'border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#1C1C1E] hover:border-[#007AFF]/50'}">
                        <img src="${item.avatars.happy}" onerror="this.src='images/logo-fox.svg'" class="w-14 h-14 rounded-2xl object-cover shrink-0 bg-slate-100 dark:bg-[#2C2C2E]">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5">
                                <span class="text-sm font-bold text-slate-900 dark:text-white truncate">${escapeHtml(item.name)}</span>
                                ${isActive ? `<span class="px-1.5 py-0.5 rounded-md bg-[#007AFF] text-white text-[10px] font-bold">${tr('使用中', 'Active', '使用中')}</span>` : ''}
                            </div>
                            <div class="text-[11px] text-[#007AFF] font-semibold mt-0.5">${escapeHtml(item.role)}</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">${escapeHtml(item.desc)}</div>
                        </div>
                    </button>
                `;
            }).join('');

            tabBody = `
                <div class="space-y-4">
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('陪伴顯示模式', 'Display Mode', '表示モード')}</div>
                            <div class="text-xs text-slate-500 dark:text-slate-400">${tr('可隨時在伴侶模式與可愛狐狸寵物模式之間切換（同步至 iOS 小工具與桌面寵物）', 'Switch between Companion and Fox Pet anytime (auto-syncs to iOS Widgets)', 'パートナーモードとキツネペットをいつでも切替可能')}</div>
                        </div>
                        <div class="apple-segmented">
                            <button type="button" data-set-mode="partner" class="${state.mode === 'partner' ? 'active' : ''} cursor-pointer">✨ ${tr('伴侶模式', 'Partner', 'パートナー')}</button>
                            <button type="button" data-set-mode="pet" class="${state.mode === 'pet' ? 'active' : ''} cursor-pointer">🦊 ${tr('寵物模式', 'Pet', 'ペット')}</button>
                        </div>
                    </div>

                    <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                        <span class="w-7 h-7 rounded-xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center shrink-0"><i class="fa-solid fa-comment-dots"></i></span>
                        <span>${tr('伴侶與嚮導目前採「純文字互動」模式，閱讀更清爽專注；單字卡與例句的英文／日文發音維持開啟。', 'Companions currently use clean text-only interaction; English & Japanese flashcard pronunciation stays active.', 'パートナーは現在テキスト表示モードです。単語カード・例文の英語／日本語発音はそのまま利用できます。')}</span>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${cards}</div>
                </div>
            `;
        } else if (activeTab === 'wardrobe') {
            const targetChar = CHARACTERS[state.activeCharacterId] ? state.activeCharacterId : 'kohaku';
            const list = OUTFITS.filter((o) => o.charId === targetChar);
            tabBody = `
                <div class="space-y-3">
                    <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                        <span>${tr('金幣可購買日常造型；星光晶石用於限定禮裝', 'Coins unlock daily outfits; Crystals unlock limited outfits', 'コインで通常衣装、クリスタルで限定衣装を解放')}</span>
                        <span class="font-bold text-slate-800 dark:text-slate-100">🪙 ${wallet.coins} · 💎 ${wallet.crystals}</span>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        ${list.map((rawO) => {
                            const o = localizeOutfit(rawO);
                            const owned = state.ownedOutfits.includes(o.id);
                            const equipped = state.equippedOutfits[targetChar] === o.id;
                            return `
                                <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border ${equipped ? 'border-[#007AFF]' : 'border-slate-200/80 dark:border-slate-700/80'} flex flex-col items-center text-center gap-2">
                                    <img src="${CHARACTERS[targetChar].avatars.happy}" style="filter:${o.filterCss}" class="w-20 h-20 rounded-2xl object-cover bg-slate-100 dark:bg-[#2C2C2E]">
                                    <div class="text-xs font-bold text-slate-900 dark:text-white">${escapeHtml(o.name)}</div>
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${o.currency === 'crystals' ? 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300' : 'bg-amber-500/12 text-amber-600 dark:text-amber-300'}">${escapeHtml(o.badge)}</span>
                                    <button type="button" data-outfit-btn="${o.id}" class="w-full py-1.5 rounded-xl text-xs font-bold cursor-pointer ${equipped ? 'bg-[#007AFF] text-white' : (owned ? 'bg-slate-100 dark:bg-[#2C2C2E] text-slate-800 dark:text-white' : 'apple-btn-primary')}">
                                        ${equipped ? tr('穿戴中', 'Equipped', '装備中') : (owned ? tr('換上', 'Equip', '着替える') : (o.currency === 'crystals' ? `💎 ${o.price}` : `🪙 ${o.price}`))}
                                    </button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else if (activeTab === 'custom') {
            tabBody = `
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                    <div>
                        <h4 class="text-sm font-bold text-slate-900 dark:text-white">${tr('自訂專屬伴侶 / 桌寵（養自己的角色）', 'Custom Companion / Desktop Pet', 'オリジナル相棒・ペット作成')}</h4>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${tr('上傳喜歡的圖片（PNG / GIF / WebP）或匯入 Live2D 模型，同步到 iOS 主畫面小工具與電腦版桌寵！', 'Upload images (PNG/GIF/WebP) or Live2D models. Automatically syncs to iOS Widgets & Desktop Pet!', 'お気に入りの画像やLive2Dをアップロード。iOSウィジェットとも自動同期！')}</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="space-y-1 text-xs font-semibold">
                            <span>${tr('角色名稱', 'Name', '名前')}</span>
                            <input id="lzhCustomName" type="text" value="${escapeHtml(state.custom.name || '')}" maxlength="20" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                        </label>
                        <label class="space-y-1 text-xs font-semibold">
                            <span>${tr('性格台詞風格', 'Personality', '性格スタイル')}</span>
                            <select id="lzhCustomPers" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                                <option value="gentle" ${state.custom.personality === 'gentle' ? 'selected' : ''}>${tr('溫柔可愛', 'Gentle & Warm', 'やさしい')}</option>
                                <option value="energetic" ${state.custom.personality === 'energetic' ? 'selected' : ''}>${tr('元氣活潑', 'Energetic & Playful', '元気いっぱい')}</option>
                            </select>
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-[#007AFF] transition space-y-1">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">😊 ${tr('上傳開心／一般立繪', 'Upload Happy Portrait', '通常・笑顔イラスト')}</div>
                            <div class="text-[11px] text-slate-400">PNG / GIF / WebP</div>
                            <input id="lzhUploadHappy" type="file" accept="image/*" class="hidden">
                        </label>
                        <label class="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-rose-400 transition space-y-1">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">😠 ${tr('上傳生氣表情立繪', 'Upload Pouting Portrait', '怒り・拗ねイラスト')}</div>
                            <div class="text-[11px] text-slate-400">${tr('未達每日目標時切換顯示', 'Shown when daily goal is missed', '目標未達成時に切替表示')}</div>
                            <input id="lzhUploadAngry" type="file" accept="image/*" class="hidden">
                        </label>
                    </div>
                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] space-y-2">
                        <div class="text-xs font-bold text-slate-800 dark:text-white">✨ Live2D 模型支援（選用）</div>
                        <input id="lzhLive2dUrl" type="text" value="${escapeHtml(state.custom.live2dModelUrl || '')}" placeholder="https://.../model.model3.json" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-xs font-mono">
                    </div>
                    <button type="button" id="lzhSaveCustomCharBtn" class="w-full py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">${tr('套用為目前伴侶與桌寵形象', 'Apply as Active Companion', '現在の相棒に設定する')}</button>
                </div>
            `;
        } else if (activeTab === 'admin_private' && admin) {
            tabBody = renderAdminPrivateTab();
        } else {
            const laEnabled = localStorage.getItem(IOS_LA_PREF_KEY) === 'true';
            tabBody = `
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-3.5">
                    <div class="flex items-center gap-2.5">
                        <div class="w-10 h-10 rounded-xl bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center text-lg">
                            <i class="fa-brands fa-apple"></i>
                        </div>
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('iOS 完整伴侶生態連動', 'Full iOS Companion Ecosystem', 'iOS フルエコシステム連携')}</div>
                            <div class="text-xs text-slate-500 dark:text-slate-400">${tr('桌面互動養伴侶小工具 · 伴侶動態島 · iOS 18 控制中心 · 捷徑與原生通知', 'Interactive Home Widget · Dynamic Island · Control Center · Siri & Notifications', 'インタラクティブウィジェット・Dynamic Island・コントロールセンター・Siri連携')}</div>
                        </div>
                    </div>

                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] flex items-center justify-between gap-3">
                        <div>
                            <div class="text-xs font-bold text-slate-900 dark:text-white">🏝️ ${tr('常駐伴侶動態島（Live Activity）', 'Persistent Companion Dynamic Island', 'パートナー Dynamic Island 常駐')}</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400">${tr('鎖屏與動態島即時顯示今日目標進度、好感度與一鍵摸頭互動', 'Live goal bar, affection level & interactive pat right in Dynamic Island', 'ロック画面やDynamic Islandに進捗・好感度・なでるボタンを常時表示')}</div>
                        </div>
                        <button type="button" id="lzhToggleIosLaBtn" class="px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${laEnabled ? 'bg-emerald-500 text-white' : 'bg-[#007AFF] text-white'}">
                            ${laEnabled ? tr('運作中（關閉）', 'Active (Stop)', '実行中（停止）') : tr('立即開啟', 'Enable Now', '今すぐ開始')}
                        </button>
                    </div>

                    <div class="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>📱 ${tr('主畫面＆鎖屏互動伴侶小工具（LzhCompanionWidget）', 'Home & Lock Screen Interactive Companion Widget', 'ホーム＆ロック画面インタラクティブウィジェット')}</strong>：${tr(`長按 iPhone 桌面新增「LZHCard 專屬伴侶小工具」（小／中／大），直接把 ${ch.shortName} 養在桌面上，免開 App 直接點「摸頭」加好感！`, `Add "LZHCard Companion Widget" (Small/Medium/Large) to raise ${ch.shortName} on your Home Screen and pat them directly!`, `ホーム画面に「LZHCardパートナーウィジェット」を追加して${ch.shortName}を育て、直接なでて好感度UP！`)}
                        </div>
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>🎛️ ${tr('iOS 18 控制中心＆動作按鈕快捷鍵', 'iOS 18 Control Center & Action Button', 'iOS 18 コントロールセンター＆アクションボタン')}</strong>：${tr('下拉控制中心加入「LZHCard 開始複習」或「伴侶對話」，一鍵直達。', 'Add LZHCard Review or Companion Chat to Control Center or Action Button.', 'コントロールセンターからワンタップで復習やパートナー会話へ。')}
                        </div>
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>⚡ ${tr('Siri 語音＆捷徑自動化', 'Siri & Shortcuts', 'Siri＆ショートカット')}</strong>：${tr('支援「嘿 Siri，問問 LZHCard 伴侶今天目標」「打開 LZHCard 伴侶」「用 LZHCard 情境對話」。', 'Supports "Ask LZHCard companion progress", "Open LZHCard companion", and "Start dialogue".', 'Siriで目標確認・伴侶呼び出し・会話開始に対応。')}
                        </div>
                    </div>

                    <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold text-center">
                        ✓ ${tr('已啟用全自動背景同步：刷單字、換角或返回主畫面時立即更新全部小工具與通知排程', 'Auto-sync active: widgets, avatars & notifications refresh instantly on every change', '自動同期有効：学習やキャラ変更時に全ウィジェットを即時更新')}
                    </div>
                </div>
            `;
        }

        const tabs = [
            { id: 'select', label: tr('選擇角色', 'Characters', 'キャラ選択') },
            { id: 'wardrobe', label: tr('造型衣櫥', 'Wardrobe', '衣装') },
            { id: 'custom', label: tr('自訂上傳', 'Custom', 'カスタム') }
        ];
        if (onIos) tabs.push({ id: 'ios', label: tr('iOS 連動', 'iOS Sync', 'iOS連携') });
        if (admin) tabs.push({ id: 'admin_private', label: '🔐 私人槽' });

        host.innerHTML = `
            <div class="space-y-4">
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row items-center gap-5">
                    <div class="relative shrink-0">
                        <img id="lzhCompanionStageImg" src="${getActiveAvatarUrl()}" onerror="this.src='images/logo-fox.svg'"
                            style="filter:${filterCss}; animation: lzhBreathe 3.2s ease-in-out infinite;"
                            class="w-36 h-36 rounded-3xl object-cover bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700 shadow-sm cursor-pointer hover:scale-105 transition-transform"
                            title="${tr('點擊互動！', 'Tap to interact!', 'タップしてふれあう！')}">
                        <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-xs whitespace-nowrap ${state.isAngry ? 'bg-rose-500 text-white' : 'bg-[#007AFF] text-white'}">
                            ${state.isAngry ? tr('💢 生氣中', '💢 Pouting', '💢 ぷんぷん') : `❤️ ${tr('好感', 'Bond', '好感')} Lv.${aff.level}`}
                        </span>
                    </div>
                    <div class="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                        <div>
                            <div class="text-base font-bold text-slate-900 dark:text-white">${escapeHtml(ch.name)}</div>
                            <div class="text-xs text-[#007AFF] font-semibold">${escapeHtml(ch.role)}</div>
                        </div>
                        <div id="lzhCompanionSpeechBubble" class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                            「${escapeHtml(state.isAngry ? (state.angryReason || ch.lines.angry[0]) : ch.lines.greet[0])}」
                        </div>
                        <div class="space-y-1">
                            <div class="flex justify-between text-[11px] text-slate-500">
                                <span>${tr('好感度經驗', 'Affection EXP', '好感度EXP')}</span>
                                <span class="font-mono">${aff.points} / ${aff.nextReq}</span>
                            </div>
                            <div class="h-1.5 rounded-full bg-slate-100 dark:bg-[#2C2C2E] overflow-hidden">
                                <div class="h-full bg-rose-500 rounded-full" style="width:${aff.pct}%"></div>
                            </div>
                        </div>
                        <div class="flex items-center justify-center sm:justify-start gap-2 pt-1">
                            <button type="button" id="lzhCompanionSpeakBtn" class="px-3 py-1.5 rounded-lg bg-[#007AFF]/10 text-[#007AFF] text-xs font-semibold cursor-pointer">💬 ${tr('換一句台詞', 'Next Line', '別のセリフ')}</button>
                            <button type="button" onclick="if(window.LZHDialogueMode){ LZHCompanion.close(); LZHDialogueMode.open(); }" class="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-xs font-semibold cursor-pointer">✨ ${tr('開始情境對話', 'Dialogue', '会話モード')}</button>
                        </div>
                    </div>
                </div>

                <div class="apple-segmented w-full flex overflow-x-auto">
                    ${tabs.map((tb) => `<button type="button" data-comp-tab="${tb.id}" class="flex-1 whitespace-nowrap ${activeTab === tb.id ? 'active' : ''} cursor-pointer">${tb.label}</button>`).join('')}
                </div>

                ${tabBody}
            </div>
            <style>
                @keyframes lzhBreathe { 0%, 100% { transform: translateY(0px) scale(1); } 50% { transform: translateY(-4px) scale(1.015); } }
            </style>
        `;

        bindModalEvents(host, ch);
    }

    function bindModalEvents(host, ch) {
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
                speakCue('poke', line);
            };
        }
        const speakBtn = document.getElementById('lzhCompanionSpeakBtn');
        if (speakBtn) {
            speakBtn.onclick = () => {
                const pool = state.isAngry ? ch.lines.angry : [...(ch.lines.greet || []), ...(ch.lines.poke || [])];
                const nextLine = pool[Math.floor(Math.random() * pool.length)] || ch.lines.greet[0];
                speakCue(state.isAngry ? 'angry_miss_01' : 'welcome_01', nextLine);
            };
        }

        const toggleLaBtn = document.getElementById('lzhToggleIosLaBtn');
        if (toggleLaBtn) toggleLaBtn.onclick = () => toggleIosLiveActivity();

        // 一般使用者自訂上傳（v15.8.1：Blob+ObjectURL＋靜態縮圖＋GIF 6MB 防護＋舊圖自動清理）
        const bindUpload = (inputId, fieldKey) => {
            const inp = document.getElementById(inputId);
            if (!inp) return;
            inp.onchange = async () => {
                const file = inp.files && inp.files[0];
                inp.value = '';
                if (!file) return;
                try {
                    const processed = await processUploadedPortraitFile(file);
                    if (!processed || processed.cancelled) return;
                    const oldKey = state.custom[fieldKey] || '';
                    const key = `custom_${fieldKey}_${Date.now()}`;
                    await saveMediaBlob(key, processed.blob, processed.thumb);
                    state.custom[fieldKey] = key;
                    state.custom.enabled = true;
                    if (oldKey && oldKey !== key) {
                        deleteMediaBlob(oldKey).catch(() => {});
                    }
                    saveState();
                    if (typeof global.showToast === 'function') {
                        const okMsg = processed.convertedStatic
                            ? tr('已自動擷取高畫質靜態首幀並儲存（保護 iOS 流暢不卡頓）', 'Saved crisp static frame for smooth iOS performance', '高画質な静止フレームに変換して保存しました')
                            : tr('自訂立繪已優化並儲存於本機（更新不會清除）', 'Custom portrait optimized & saved locally', 'カスタム画像を最適化して保存しました');
                        global.showToast(okMsg, 'success');
                    }
                    renderModal();
                } catch (err) {
                    if (typeof global.showToast === 'function') {
                        global.showToast((err && err.message) || tr('圖片處理失敗，請換一張圖片重試', 'Failed to process image', '画像の処理に失敗しました'), 'error');
                    }
                }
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

        // 管理員專屬私人角色槽事件
        if (isAdminUser() && activeTab === 'admin_private') {
            let pendingHappyKey = '';
            let pendingAngryKey = '';
            const curEdit = editingPrivateCharId ? findPrivateCharById(editingPrivateCharId) : null;
            if (curEdit) {
                pendingHappyKey = curEdit.happyImageKey || '';
                pendingAngryKey = curEdit.angryImageKey || '';
            }

            const bindPrivUpload = (inpId, hintId, isAngry) => {
                const inp = document.getElementById(inpId);
                if (!inp) return;
                inp.onchange = async () => {
                    const file = inp.files && inp.files[0];
                    inp.value = '';
                    if (!file) return;
                    const hint = document.getElementById(hintId);
                    if (hint) hint.textContent = tr('⏳ 優化處理中...', '⏳ Optimizing...', '⏳ 処理中...');
                    try {
                        const processed = await processUploadedPortraitFile(file);
                        if (!processed || processed.cancelled) {
                            if (hint) hint.textContent = tr('已取消上傳', 'Cancelled', 'キャンセルしました');
                            return;
                        }
                        const prevKey = isAngry ? pendingAngryKey : pendingHappyKey;
                        const key = `priv_${isAngry ? 'angry' : 'happy'}_${Date.now()}`;
                        await saveMediaBlob(key, processed.blob, processed.thumb);
                        if (prevKey && prevKey !== key && (!curEdit || (prevKey !== curEdit.happyImageKey && prevKey !== curEdit.angryImageKey))) {
                            deleteMediaBlob(prevKey).catch(() => {});
                        }
                        if (isAngry) pendingAngryKey = key;
                        else pendingHappyKey = key;
                        if (hint) {
                            hint.textContent = processed.convertedStatic
                                ? `✓ 已轉靜態首幀：${file.name}`
                                : `✓ 已選擇並優化：${file.name}`;
                        }
                    } catch (err) {
                        if (hint) hint.textContent = tr('⚠️ 處理失敗，請重試', '⚠️ Failed, try another image', '⚠️ 処理に失敗しました');
                    }
                };
            };
            bindPrivUpload('lzhPrivHappyFile', 'lzhPrivHappyHint', false);
            bindPrivUpload('lzhPrivAngryFile', 'lzhPrivAngryHint', true);

            const newBtn = document.getElementById('lzhPrivNewSlotBtn');
            if (newBtn) {
                newBtn.onclick = () => {
                    editingPrivateCharId = null;
                    renderModal();
                };
            }

            host.querySelectorAll('[data-priv-equip]').forEach((b) => {
                b.onclick = () => {
                    const id = b.getAttribute('data-priv-equip');
                    state.mode = 'partner';
                    state.activeCharacterId = id;
                    saveState();
                    if (typeof global.showToast === 'function') global.showToast('🔐 已套用私人自訂角色並同步至 iOS 小工具！', 'success');
                    renderModal();
                };
            });

            host.querySelectorAll('[data-priv-edit]').forEach((b) => {
                b.onclick = () => {
                    editingPrivateCharId = b.getAttribute('data-priv-edit');
                    renderModal();
                };
            });

            host.querySelectorAll('[data-priv-del]').forEach((b) => {
                b.onclick = () => {
                    const id = b.getAttribute('data-priv-del');
                    const doomed = adminPrivateChars.find((x) => x.id === id);
                    if (doomed) {
                        if (doomed.happyImageKey) deleteMediaBlob(doomed.happyImageKey).catch(() => {});
                        if (doomed.angryImageKey) deleteMediaBlob(doomed.angryImageKey).catch(() => {});
                    }
                    adminPrivateChars = adminPrivateChars.filter((x) => x.id !== id);
                    saveAdminPrivateChars();
                    if (state.activeCharacterId === id) {
                        state.activeCharacterId = 'kohaku';
                        saveState();
                    }
                    if (editingPrivateCharId === id) editingPrivateCharId = null;
                    renderModal();
                };
            });

            const savePrivBtn = document.getElementById('lzhPrivSaveBtn');
            if (savePrivBtn) {
                savePrivBtn.onclick = () => {
                    const name = String(document.getElementById('lzhPrivName')?.value || '').trim();
                    if (!name) {
                        if (typeof global.showToast === 'function') global.showToast('請輸入角色名稱', 'warning');
                        return;
                    }
                    const role = String(document.getElementById('lzhPrivRole')?.value || '').trim() || '🔐 私人角色槽';
                    const voiceProfile = document.getElementById('lzhPrivVoiceProfile')?.value || 'sakura';
                    const rawVoiceParam = String(document.getElementById('lzhPrivVoiceId')?.value || '').trim();
                    const greetLines = String(document.getElementById('lzhPrivGreetLines')?.value || '')
                        .split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
                    const pokeLines = String(document.getElementById('lzhPrivPokeLines')?.value || '')
                        .split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

                    const id = curEdit ? curEdit.id : `priv_${Date.now()}`;
                    const entry = {
                        id,
                        name,
                        role,
                        voiceProfile,
                        voiceId: rawVoiceParam,
                        refAudio: rawVoiceParam,
                        happyImageKey: pendingHappyKey,
                        angryImageKey: pendingAngryKey,
                        greetLines: greetLines.length ? greetLines : [`嗨，我是${name}，今天一起把單字背完吧！`],
                        angryLines: [`${name}有點生氣囉，昨天怎麼忘記複習了？`],
                        pokeLines: pokeLines.length ? pokeLines : [`喂，今天的單字背完了嗎？`]
                    };

                    const idx = adminPrivateChars.findIndex((x) => x.id === id);
                    if (idx >= 0) adminPrivateChars[idx] = entry;
                    else adminPrivateChars.push(entry);
                    saveAdminPrivateChars();

                    editingPrivateCharId = null;
                    state.mode = 'partner';
                    state.activeCharacterId = id;
                    saveState();
                    if (typeof global.showToast === 'function') global.showToast(`🔐 已儲存並套用私人角色「${name}」！`, 'success');
                    renderModal();
                };
            }

            const saveTtsBtn = document.getElementById('lzhSaveCustomTtsBtn');
            if (saveTtsBtn && global.LZHAudioEngine && typeof global.LZHAudioEngine.setCustomTtsConfig === 'function') {
                saveTtsBtn.onclick = () => {
                    const enabled = Boolean(document.getElementById('lzhCustomTtsEnabled')?.checked);
                    const engine = document.getElementById('lzhCustomTtsEngine')?.value || 'gptsovits';
                    const baseUrl = String(document.getElementById('lzhCustomTtsUrl')?.value || '').trim();
                    const refVal = String(document.getElementById('lzhCustomTtsRef')?.value || '').trim();
                    const promptText = String(document.getElementById('lzhCustomTtsPrompt')?.value || '').trim();
                    global.LZHAudioEngine.setCustomTtsConfig({
                        enabled,
                        engine,
                        baseUrl,
                        defaultVoiceId: engine === 'fishspeech' ? refVal : '',
                        defaultRefAudio: engine === 'gptsovits' ? refVal : '',
                        defaultPromptText: promptText
                    });
                    if (typeof global.showToast === 'function') {
                        global.showToast(enabled ? '🎙️ 已啟用自架高擬真語音端點設定！' : '已切換回免費多角色神經網路語音', 'success');
                    }
                };
            }

            const testTtsBtn = document.getElementById('lzhTestCustomTtsBtn');
            if (testTtsBtn) {
                testTtsBtn.onclick = () => {
                    speakCue('welcome_01', `你好，我是${getActiveCharacterName()}，這樣的聲音聽起來自然嗎？`);
                };
            }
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

    warmCustomMedia().then(() => {
        if (isIosPlatform()) scheduleIosEcosystemSync();
        scheduleDesktopPetSync();
    }).catch(() => {});
    setTimeout(() => {
        drainIosWidgetPokes();
        if (isIosPlatform()) {
            scheduleIosEcosystemSync();
        }
        scheduleDesktopPetSync();
    }, 1500);

    global.addEventListener('lzh:language-changed', () => {
        const el = document.getElementById(MODAL_ID);
        if (el && !el.classList.contains('hidden')) {
            renderModal();
        }
        if (global.LZHGamification && typeof global.LZHGamification.updateHomePortalSnippet === 'function') {
            global.LZHGamification.updateHomePortalSnippet();
        }
        if (isIosPlatform()) {
            scheduleIosEcosystemSync();
        }
        scheduleDesktopPetSync();
    });

    global.LZHCompanion = {
        open,
        close,
        getState: () => state,
        getActiveAvatarUrl,
        getGuideAvatarUrl,
        getActiveCharacterName,
        getNotificationIconInfo,
        getEffectiveChar,
        getHomeGreeting,
        isAngry: () => Boolean(state.isAngry),
        triggerAngryPenalty,
        calmDownIfAngry,
        addAffection,
        speakCue,
        syncToIosEcosystem: (extra) => scheduleIosEcosystemSync(extra, false),
        syncToIosEcosystemNow: syncToIosEcosystem,
        syncToDesktopPet: () => scheduleDesktopPetSync(false),
        toggleIosLiveActivity,
        drainIosWidgetPokes,
        applyExternalWidgetPokes
    };
})(typeof window !== 'undefined' ? window : globalThis);

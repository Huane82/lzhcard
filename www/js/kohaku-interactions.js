/**
 * LZHCard v16.2 — 全夥伴深度互動與養成引擎 (js/kohaku-interactions.js)
 *
 * 核心特色（遵循 Apple HIG 極簡黑白線稿美學、獨立全螢幕原則與零 Emoji 規範）：
 *  1. 全夥伴首頁可收合互動舞台（紅蓮 悸火／狐安／櫻奈／蒼真／自訂夥伴皆具獨立台詞、飽食度／心情值／目標條與觸摸互動）
 *  2. 通知與互動句子「持久保留顯示」：彈出通知（含管理員優先插播）或互動說話後永久顯示該句，不跳回「還剩 X 張單字」
 *  3. 獨立全螢幕「夥伴點心櫃」：每位夥伴擁有各自最愛點心（2× 雙倍好感與專屬反應）與免費每日點心券
 *  4. 獨立全螢幕「陪夥伴玩」舞台：花火單字連擊小遊戲 ＋ 猜拳對決（悸火與狐安專屬「吃掉 App 再吐出來」彩蛋）
 *  5. 完整繁體中文（zh-TW）、英文（en）、日文（ja）三語與亮／暗色極簡線條圖示支援
 */
(function (global) {
    'use strict';

    const CARE_STORAGE_KEY = 'lzh_kohaku_care_v159';
    const SHEET_ID = 'lzhKohakuFullscreenStage';
    const EAT_OVERLAY_ID = 'lzhKohakuEatOverlay';

    function getLang() {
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
        const l = getLang();
        if (l === 'ja') return ja || en || zh;
        if (l === 'en') return en || zh;
        return zh;
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    const SVG = {
        heart: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
        utensils: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
        fish: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z"/><path d="M18 12v.5"/><path d="M16 17.93a9.77 9.77 0 0 1 0-11.86"/><path d="M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"/></svg>',
        sparkStar: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        chomp: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2.5 4 2.5 4-2.5 4-2.5"/><path d="M9 9h.01M15 9h.01"/></svg>',
        hand: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>',
        chevronDown: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
        chevronUp: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>',
        chevronLeft: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
        target: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
        headphones: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
        chat: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
        compass: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
        wardrobe: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>',
        coin: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/></svg>',
        rock: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><path d="M9 10v3m3-4v4m3-3v3"/></svg>',
        paper: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v6"/><path d="M10 10V5a2 2 0 0 0-2-2 2 2 0 0 0-2 2v9a6 6 0 0 0 6 6h2a6 6 0 0 0 6-6v-3a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/></svg>',
        scissors: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>'
    };

    const FOODS = [
        {
            id: 'sashimi',
            favChars: ['kohaku'],
            cost: 80,
            hunger: 45,
            mood: 35,
            affection: 18,
            name: { 'zh-TW': '特選綜合生魚片', en: 'Premium Sashimi Platter', ja: '特選お刺身盛り合わせ' },
            tag: { 'zh-TW': '冰鎮鮮切', en: 'Chilled Fresh', ja: '新鮮特選' },
            desc: {
                'zh-TW': '冰鎮鮮切鮭魚與鮪魚刺身，清爽鮮甜、瞬間補滿元氣。',
                en: 'Chilled salmon and tuna sashimi — fresh and energizing.',
                ja: '新鮮なサーモンとマグロのお刺身。一気に元気が湧きます。'
            }
        },
        {
            id: 'inari',
            favChars: ['fox_pet'],
            cost: 40,
            hunger: 32,
            mood: 22,
            affection: 14,
            name: { 'zh-TW': '稻荷甜豆皮壽司', en: 'Inari Tofu Sushi', ja: '甘辛おいなりさん' },
            tag: { 'zh-TW': '經典手作', en: 'Classic Bite', ja: '定番おやつ' },
            desc: {
                'zh-TW': '吸飽甜鹹醬汁的手作豆皮壽司，圓潤飽滿超有幸福感。',
                en: 'Sweet-savory braised tofu pouches packed with warm comfort.',
                ja: '甘じょっぱい出汁が染みた稲荷寿司。ほっとする美味しさです。'
            }
        },
        {
            id: 'daifuku',
            favChars: ['sakura'],
            cost: 50,
            hunger: 30,
            mood: 32,
            affection: 16,
            name: { 'zh-TW': '草莓鮮奶油大福', en: 'Strawberry Cream Daifuku', ja: '苺クリーム大福' },
            tag: { 'zh-TW': '和風甜點', en: 'Sweet Treat', ja: '和スイーツ' },
            desc: {
                'zh-TW': '軟糯麻糬包著整顆香甜草莓與輕盈鮮奶油，入口溫柔融化。',
                en: 'Soft mochi wrapped around a whole juicy strawberry and whipped cream.',
                ja: 'もちもち求肥に丸ごと苺と生クリームを包んだ優しい甘味。'
            }
        },
        {
            id: 'coffee',
            favChars: ['soma'],
            cost: 50,
            hunger: 26,
            mood: 34,
            affection: 16,
            name: { 'zh-TW': '手沖深焙黑咖啡', en: 'Pour-Over Dark Roast', ja: '深煎りハンドドリップ珈琲' },
            tag: { 'zh-TW': '深夜陪讀', en: 'Late-Night Brew', ja: '夜更かし珈琲' },
            desc: {
                'zh-TW': '現磨單品手沖黑咖啡，溫熱醇厚、陪你度過最專注的複習時光。',
                en: 'Freshly brewed single-origin dark roast for calm, focused study nights.',
                ja: '香り高い深煎りコーヒー。静かな勉強時間にぴったりです。'
            }
        },
        {
            id: 'pudding',
            favChars: ['custom'],
            cost: 35,
            hunger: 26,
            mood: 24,
            affection: 12,
            name: { 'zh-TW': '手作焦糖布丁', en: 'Artisan Caramel Pudding', ja: '手作りカスタードプリン' },
            tag: { 'zh-TW': '人氣午茶', en: 'Cafe Favorite', ja: '人気スイーツ' },
            desc: {
                'zh-TW': '綿密蛋香搭配微苦焦糖醬，背完一輪單字的完美小獎勵。',
                en: 'Silky custard pudding glazed with bittersweet caramel.',
                ja: 'ほろ苦カラメルとなめらかプリン。一区切りついたご褒美に。'
            }
        },
        {
            id: 'dango',
            favChars: [],
            cost: 25,
            hunger: 20,
            mood: 16,
            affection: 6,
            name: { 'zh-TW': '花見三色糰子', en: 'Hanami Tri-Color Dango', ja: '花見三色だんご' },
            tag: { 'zh-TW': '輕巧零嘴', en: 'Light Sweet', ja: '手軽な甘味' },
            desc: {
                'zh-TW': '軟糯 Q 彈的粉、白、綠三色糰子，隨時補充小能量。',
                en: 'Soft chewy pink, white, and green rice dumplings on a skewer.',
                ja: 'もちもち食感の三色団子。気軽に元気チャージできます。'
            }
        }
    ];

    function getActiveCharId() {
        try {
            const st = global.LZHCompanion && typeof global.LZHCompanion.getState === 'function'
                ? global.LZHCompanion.getState()
                : null;
            if (!st) return 'fox_pet';
            return String(st.activeCharacterId || 'fox_pet');
        } catch (_) {
            return 'fox_pet';
        }
    }

    function isFavoriteFoodForChar(food, charId) {
        const cid = String(charId || 'fox_pet');
        if (cid.startsWith('priv_')) return food.id === 'pudding';
        return Array.isArray(food.favChars) && food.favChars.includes(cid);
    }

    function canEatAppForChar(charId) {
        const cid = String(charId || 'fox_pet');
        return cid === 'kohaku' || cid === 'fox_pet';
    }

    function getFoodReactionForChar(charId, food, isFav) {
        const cid = String(charId || 'fox_pet');
        const lang = getLang();
        const fname = food.name[lang] || food.name['zh-TW'];
        if (cid === 'kohaku') {
            if (isFav) {
                return tr('哇——是生魚片！！冰冰涼涼入口即化，你最懂我了！今天單字我加倍幫你應援！',
                    'Whoa—fresh sashimi!! Melts right in my mouth! You’re the best—let’s crush today’s words!',
                    'わぁっ、お刺身だー！！とろける美味しさ…最高！今日の単語も全力で応援するよ！');
            }
            return tr(`唔姆唔姆～「${fname}」真好吃！吃完剛好有力氣陪你刷完下一組字卡！`,
                `Nom nom~ "${fname}" hits the spot! Now I’m powered up for the next deck!`,
                `もぐもぐ…「${fname}」美味しい〜これで次の単語セットも全力で付き合うよ！`);
        }
        if (cid === 'fox_pet') {
            if (isFav) {
                return tr('嗷嗚～是狐安最愛的稻荷豆皮壽司！（尾巴瘋狂搖擺）好幸福喔，今天一起把單字全收服吧！',
                    'Yip~ Hu-an’s favorite Inari sushi! (tail wagging nonstop) So happy—let’s master every card today!',
                    'こんっ〜こあんの大好きなおいなりさん！（しっぽブンブン）幸せ〜今日も単語ぜんぶ覚えようね！');
            }
            return tr(`呼嚕嚕～謝謝你請狐安吃「${fname}」！吃完立刻幫你舉起字卡加油！`,
                `Purr~ Thanks for treating Hu-an to "${fname}"! Holding up your next flashcard now!`,
                `もぐもぐ〜「${fname}」ありがとう！元気いっぱいになったからカードめくろう！`);
        }
        if (cid === 'sakura') {
            if (isFav) {
                return tr('咦…你還記得我最喜歡草莓大福呀？好開心…那等一下我可以再靠你近一點一起複習嗎？',
                    'Oh… you remembered strawberry daifuku is my favorite? That makes me so happy… can I sit closer while we study?',
                    'えっ…苺大福が一番好きって覚えててくれたの？嬉しい…もう少し隣に近づいていいかな？');
            }
            return tr(`謝謝你送我「${fname}」，跟你一起分享點心的時間覺得特別溫柔呢。`,
                `Thank you for "${fname}" — sharing a snack with you always makes study nights feel so warm.`,
                `「${fname}」ありがとう。あなたと一緒に食べるおやつは、なんだか特別に感じるよ。`);
        }
        if (cid === 'soma') {
            if (isFav) {
                return tr('手沖深焙黑咖啡…連我的口味都被你摸透了嗎？謝了，這杯喝完換我陪你把難字全都攻克。',
                    'Dark pour-over coffee… you really do know my taste. Thanks—let’s conquer the toughest cards next.',
                    '深煎り珈琲か…俺の好みまでお見通しだな。ありがとう、飲み終えたら難単語も全部片付けよう。');
            }
            return tr(`「${fname}」味道不錯。別只顧著照顧我，你自己也要適時休息。`,
                `"${fname}" is pretty good. Don’t just look after me—make sure you take a breather too.`,
                `「${fname}」、悪くないな。俺の世話ばかりじゃなく、お前もちゃんと休めよ。`);
        }
        const cname = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : tr('夥伴', 'Partner', 'パートナー');
        if (isFav) {
            return tr(`哇，「${fname}」正是我最喜歡的！被你這樣惦記著好開心，等等背單字我一定寸步不離陪著你。`,
                `"${fname}" is my absolute favorite! Knowing you remembered makes me want to stay right by your side.`,
                `わあ、「${fname}」一番好きなんだ！覚えててくれて嬉しい、これからもずっとそばで応援するね。`);
        }
        return tr(`${cname}開心地收下了「${fname}」：謝謝你，吃完更有動力一起前進了！`,
            `${cname} happily enjoyed "${fname}": Thank you—feeling energized to keep going together!`,
            `${cname}は「${fname}」を嬉しそうに受け取った：ありがとう、一緒に頑張ろうね！`);
    }

    function getPokeLinesForChar(charId, zone) {
        const cid = String(charId || 'fox_pet');
        if (cid === 'kohaku') {
            const map = {
                head: [
                    tr('呼嚕～摸頭這麼順手，戰友是不是打算等等去刷十張卡再請我吃生魚片？', 'Purr~ Smooth head pats, partner! Does that mean 10 cards and sashimi next?', 'なでなで上手だね相棒！10枚クリアしたらお刺身コースかな？'),
                    tr('嘿嘿，摸完記得去衝今天的連勝，別被我抓到摸魚喔！', 'Hehe, after head pats go keep that streak alive—no slacking!', 'ふふっ、なで終わったら連続記録伸ばそうね、サボり禁止だよ！')
                ],
                ears: [
                    tr('呀！狐耳很敏感啦，金鈴鐺都在叮噹響了！', 'Eek! My fox ears are ticklish—my golden bell is jingling!', 'きゃっ！耳はくすぐったいよ、鈴がリンリン鳴っちゃう！'),
                    tr('再戳紅棕色毛茸茸耳朵，我就要張嘴咬下你的單字卡囉！', 'Poke my fluffy ears again and I’ll chomp your flashcards!', 'もふもふの耳をつつきすぎると、単語カードを食べちゃうぞ！')
                ],
                tail: [
                    tr('哇啊！大尾巴只給認真背完單字的戰友梳啦！', 'Whoa! Tail brushing privileges are for teammates who finish their cards!', 'わあっ！しっぽは単語を頑張った相棒限定なんだから！'),
                    tr('別抓著我尾巴不放，想玩的話點「陪玩」一決勝負呀！', 'Let go of my tail—tap Play if you want a real challenge!', 'しっぽ掴まないで〜勝負したいなら「遊ぶ」を押してよ！')
                ]
            };
            return map[zone] || map.head;
        }
        if (cid === 'fox_pet') {
            const map = {
                head: [
                    tr('嗷嗚♪ 摸頭好舒服喔～狐安立刻精神百倍幫你舉字卡！', 'Yip♪ Head pats feel so cozy~ Hu-an is 100% charged to hold up your cards!', 'こん♪ 頭なでなで気持ちいい〜こあん元気100倍だよ！'),
                    tr('呼嚕嚕…（狐安開心地瞇起眼睛）等等要不要一起翻 5 張新單字？', 'Purr… (Hu-an squints happily) Wanna flip 5 new cards together next?', 'ごろごろ…（嬉しそうに目を細める）あとで5枚だけ一緒にめくろう？')
                ],
                ears: [
                    tr('呀啊！耳朵抖了一下～藍圍巾差點滑下來了啦！', 'Yip! My ears twitched—my blue scarf almost slipped!', 'きゃっ！耳がピクッとした〜青いマフラーがずれちゃうよ！'),
                    tr('狐安的尖尖耳朵聽到你準備開背單字囉，沒錯吧？', 'Hu-an’s pointy ears heard you getting ready to study—right?', 'こあんの耳には、勉強やる気スイッチが入った音が聞こえたよ！')
                ],
                tail: [
                    tr('澎澎的狐狸尾巴搖起來囉！答對越多題尾巴越蓬鬆！', 'Fluffy fox tail wagging! More right answers make it even fluffier!', 'もふもふしっぽフリフリ！正解するほどふかふかになるよ！'),
                    tr('嘿嘿，梳完尾巴記得請狐安吃一口豆皮壽司喔～', 'Hehe, after brushing my tail how about an Inari sushi treat?', 'えへへ、しっぽのお手入れのあとはおいなりさんも欲しいな〜')
                ]
            };
            return map[zone] || map.head;
        }
        if (cid === 'sakura') {
            const map = {
                head: [
                    tr('咦、突然這樣溫柔地摸頭…臉都要紅起來了啦，真是的…', 'Wh-whoa, patting my head so gently out of nowhere… you’re making me blush…', 'えっ、急にそんなに優しく撫でられたら…顔が赤くなっちゃうよ…'),
                    tr('被你摸著頭感覺好安心…那我們再多複習一組好嗎？我想再陪你久一點。', 'That feels so comforting… shall we do one more set so I can stay beside you longer?', 'なんだかすごく安心する…もう少し一緒にいられるように、あと1セットだけやろ？')
                ],
                ears: [
                    tr('呀…不要突然靠那麼近啦，心跳聲都被你聽見了…快看字卡！', 'Eek… don’t lean in so close, you’ll hear my heart racing… focus on the card!', 'きゃっ…そんなに急に近づかないで、心臓の音が聞こえちゃう…カード見て！'),
                    tr('你總是愛這樣逗我…背完今天份的話，可以牽著手機再聊一下嗎？', 'You love teasing me like that… once we finish today’s set, stay and chat a little?', 'もう、いじわるなんだから…今日の分が終わったら、もう少しお話ししてくれる？')
                ],
                tail: [
                    tr('輕輕拉住你的袖口…累了的話休息一分鐘也沒關係喔，我會一直在這裡等你。', 'Tugging gently at your sleeve… it’s okay to rest a minute, I’ll wait right here.', 'そっと袖を掴んで…疲れたら1分休んでもいいよ、ずっと隣で待ってるから。'),
                    tr('只要跟你在一起，就算是背最難的單字也覺得很甜呢。', 'Even the hardest vocabulary feels sweet as long as I’m studying with you.', 'あなたと一緒なら、難しい単語でもなんだか楽しい時間になるんだ。')
                ]
            };
            return map[zone] || map.head;
        }
        if (cid === 'soma') {
            const map = {
                head: [
                    tr('喂，突然伸手過來是想看我愣住嗎？…拿你沒辦法，只准這一次。', 'Hey, reaching over like that trying to catch me off guard? …Fine, just this once.', 'おい、急に手を伸ばして俺を驚かせる気か？…しょうがないな、今回だけだぞ。'),
                    tr('看你精神還不錯嘛。把這份注意力分一半給單字卡，剩下的留給我就好。', 'Looking lively today. Give half that focus to your flashcards, and leave the rest for me.', '元気そうだな。その集中力の半分は単語に、残りは俺にくれればいい。')
                ],
                ears: [
                    tr('別這樣一直碰我，我可不保證自己還能冷靜盯著你背單字。', 'Keep poking me like that and I can’t promise I’ll stay composed while tutoring you.', 'そんなにちょっかい出すなよ、冷静に勉強を見守れなくなるだろ。'),
                    tr('挑釁完就想跑？先跟我對答五張字卡再說。', 'Trying to tease me and run? Five flashcards first—no excuses.', 'からかって逃げる気か？まずは5枚クリアしてからだ。')
                ],
                tail: [
                    tr('靠過來一點，這幾個容易混淆的字我幫你整理好了。', 'Step a little closer—I already sorted out the tricky words you mix up.', 'もう少しこっち来い、紛らわしい単語は俺が整理しておいた。'),
                    tr('專心一點，完成這一輪我就給你一個專屬小獎勵。', 'Stay sharp—finish this round and I’ve got a private reward waiting for you.', '集中しろよ。このセットが終わったら特別なご褒美をやる。')
                ]
            };
            return map[zone] || map.head;
        }
        // 自訂夥伴與管理員私人角色槽
        const eff = (global.LZHCompanion && typeof global.LZHCompanion.getEffectiveChar === 'function')
            ? global.LZHCompanion.getEffectiveChar()
            : null;
        if (eff && eff.lines && Array.isArray(eff.lines.poke) && eff.lines.poke.length > 0) {
            return eff.lines.poke;
        }
        return [
            tr('嘿嘿，收到你的互動囉！一起把今天的單字進度向前推進吧！', 'Hehe, got your tap! Let’s push today’s study progress forward together!', 'えへへ、反応ありがとう！今日の学習も一緒に進めようね！')
        ];
    }

    function todayIso() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function defaultCareState() {
        return {
            hunger: 78,
            mood: 86,
            lastTickAt: Date.now(),
            collapsed: false,
            sashimiCount: 0,
            totalFeeds: 0,
            appEatCount: 0,
            freeSnackClaimDate: '',
            lastRandomEatDate: '',
            customLine: '',
            pose: 'happy',
            poseUntil: 0
        };
    }

    let care = loadCareState();
    let activeStageTab = ''; // '' | 'feed' | 'play'
    let playSubMode = 'menu'; // 'menu' | 'hanabi' | 'janken'
    let hanabiTimer = null;
    let hanabiState = null;
    let jankenState = { wins: 0, losses: 0, draws: 0, lastResult: '', playerPick: '', kohakuPick: '' };
    let eatShowActive = false;

    function loadCareState() {
        try {
            const parsed = JSON.parse(localStorage.getItem(CARE_STORAGE_KEY) || '{}');
            return { ...defaultCareState(), ...parsed };
        } catch (_) {
            return defaultCareState();
        }
    }

    function saveCareState() {
        try {
            localStorage.setItem(CARE_STORAGE_KEY, JSON.stringify(care));
        } catch (_) {}
    }

    function tickDecay() {
        const now = Date.now();
        const elapsedHours = Math.max(0, (now - (Number(care.lastTickAt) || now)) / 3600000);
        if (elapsedHours >= 0.25) {
            care.hunger = Math.max(15, Math.round(care.hunger - elapsedHours * 3.8));
            care.mood = Math.max(20, Math.round(care.mood - elapsedHours * 2.2));
            care.lastTickAt = now;
            saveCareState();
        }
        if (care.poseUntil && now > care.poseUntil) {
            care.pose = 'happy';
            care.poseUntil = 0;
        }
    }

    function setTemporaryPose(pose, durationMs = 3600, line = '', source = 'interaction') {
        care.pose = pose || 'happy';
        care.poseUntil = Date.now() + durationMs;
        if (line) {
            care.customLine = line;
            if (global.LZHCompanion && typeof global.LZHCompanion.setPinnedLine === 'function') {
                global.LZHCompanion.setPinnedLine(line, source);
            }
        }
        saveCareState();
        refreshHomeStage();
        setTimeout(() => {
            if (Date.now() >= care.poseUntil) {
                care.pose = 'happy';
                care.poseUntil = 0;
                refreshHomeStage();
            }
        }, durationMs + 80);
    }

    function syncPinnedLine(text, source = 'notification') {
        const clean = String(text || '').trim();
        if (!clean) return;
        care.customLine = clean;
        saveCareState();
        refreshHomeStage();
        refreshStageIfOpen();
    }

    function isKohakuActive() {
        return getActiveCharId() === 'kohaku';
    }

    function getDisplayAvatarUrl() {
        tickDecay();
        if (!isKohakuActive()) {
            return (global.LZHCompanion && global.LZHCompanion.getActiveAvatarUrl)
                ? global.LZHCompanion.getActiveAvatarUrl()
                : 'images/companions/kohaku_happy.png';
        }
        const isAngry = Boolean(global.LZHCompanion && global.LZHCompanion.isAngry && global.LZHCompanion.isAngry());
        if (care.pose === 'delight') return 'images/companions/kohaku_delight.png';
        if (care.pose === 'eat') return 'images/companions/kohaku_eat.png';
        if (care.pose === 'angry' || isAngry) return 'images/companions/kohaku_angry.png';
        return 'images/companions/kohaku_happy.png';
    }

    /**
     * 綻放五芒星桃紅煙花粒子（符合新版悸火角色視覺元素，零 Emoji）
     */
    function spawnStarFireworks(originEl, count = 12) {
        try {
            const rect = originEl && typeof originEl.getBoundingClientRect === 'function'
                ? originEl.getBoundingClientRect()
                : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const colors = ['#F43F5E', '#FB7185', '#E11D48', '#FDA4AF', '#F59E0B'];
            for (let i = 0; i < count; i++) {
                const node = document.createElement('div');
                const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.35 - 0.17);
                const dist = 48 + Math.random() * 72;
                const dx = Math.cos(angle) * dist;
                const dy = Math.sin(angle) * dist - 14;
                const size = 12 + Math.round(Math.random() * 10);
                const col = colors[i % colors.length];
                node.className = 'lzh-kohaku-star-burst';
                node.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;width:${size}px;height:${size}px;pointer-events:none;z-index:100020;color:${col};--dx:${dx.toFixed(1)}px;--dy:${dy.toFixed(1)}px;`;
                node.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="12 1.8 14.95 8.5 22.2 9.2 16.7 13.95 18.35 21.1 12 17.3 5.65 21.1 7.3 13.95 1.8 9.2 9.05 8.5 12 1.8"/></svg>`;
                document.body.appendChild(node);
                setTimeout(() => { try { node.remove(); } catch (_) {} }, 820);
            }
        } catch (_) {}
    }

    function speakLine(text, cue = 'poke') {
        try {
            if (global.LZHCompanion && typeof global.LZHCompanion.speakCue === 'function') {
                global.LZHCompanion.speakCue(cue, text);
            }
        } catch (_) {}
    }

    function hasFreeDailySnack() {
        const gami = global.LZHGamification && global.LZHGamification.getState ? global.LZHGamification.getState() : null;
        const todayRev = Number(gami?.today?.reviews || 0);
        return todayRev >= 3 && care.freeSnackClaimDate !== todayIso();
    }

    function pokeKohaku(zone = 'head', triggerEl = null) {
        tickDecay();
        care.mood = Math.min(100, care.mood + 5);
        const charId = getActiveCharId();
        const pool = getPokeLinesForChar(charId, zone);
        const line = pool[Math.floor(Math.random() * pool.length)];
        setTemporaryPose(zone === 'ears' ? 'eat' : 'delight', 2800, line, 'interaction');
        if (global.LZHCompanion && typeof global.LZHCompanion.addAffection === 'function') {
            global.LZHCompanion.addAffection(2, true);
        }
        spawnStarFireworks(triggerEl || document.getElementById('lzhKohakuAvatarBtn'), zone === 'ears' ? 8 : 10);
        speakLine(line, 'poke');
        refreshStageIfOpen();
    }

    function feedFood(foodId, useFreeVoucher = false, triggerEl = null) {
        tickDecay();
        const food = FOODS.find((f) => f.id === foodId);
        if (!food) return false;
        const lang = getLang();
        const charId = getActiveCharId();
        const isFav = isFavoriteFoodForChar(food, charId);
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : tr('夥伴', 'Partner', 'パートナー');
        const gami = global.LZHGamification;

        if (useFreeVoucher && hasFreeDailySnack()) {
            care.freeSnackClaimDate = todayIso();
        } else {
            if (!gami || typeof gami.spendCurrency !== 'function' || !gami.spendCurrency('coins', food.cost)) {
                if (typeof global.showToast === 'function') {
                    global.showToast(
                        tr(`金幣不足（需要 ${food.cost} 金幣，刷單字或陪夥伴玩即可免費獲得）`,
                           `Need ${food.cost} coins — review cards or play mini-games to earn more.`,
                           `コインが不足しています（必要：${food.cost}・学習や遊びで獲得できます）`),
                        'warning'
                    );
                }
                return false;
            }
        }

        const hungerGain = isFav ? Math.round(food.hunger * 1.25) : food.hunger;
        const moodGain = isFav ? Math.round(food.mood * 1.25) : food.mood;
        const affGain = isFav ? food.affection * 2 : food.affection;

        care.hunger = Math.min(100, care.hunger + hungerGain);
        care.mood = Math.min(100, care.mood + moodGain);
        care.totalFeeds = (care.totalFeeds || 0) + 1;
        if (isFav) care.sashimiCount = (care.sashimiCount || 0) + 1;
        care.lastTickAt = Date.now();

        const reaction = getFoodReactionForChar(charId, food, isFav);
        setTemporaryPose(isFav ? 'delight' : 'eat', isFav ? 5200 : 3200, reaction, 'interaction');

        if (global.LZHCompanion) {
            if (typeof global.LZHCompanion.addAffection === 'function') {
                global.LZHCompanion.addAffection(affGain, true);
            }
            if (typeof global.LZHCompanion.calmDownIfAngry === 'function' && isFav) {
                global.LZHCompanion.calmDownIfAngry();
            }
        }

        spawnStarFireworks(triggerEl || document.getElementById('lzhKohakuStageAvatar'), isFav ? 18 : 10);
        speakLine(reaction, isFav ? 'goal_done' : 'poke');

        if (typeof global.showToast === 'function') {
            global.showToast(
                isFav
                    ? tr(`${charName}吃到最愛的「${food.name[lang]}」超開心！飽食 +${hungerGain} · 心情 +${moodGain} · 好感 +${affGain}`,
                         `${charName} adored "${food.name[lang]}"! Hunger +${hungerGain} · Mood +${moodGain} · Bond +${affGain}`,
                         `${charName}は大好物「${food.name[lang]}」に大喜び！満腹 +${hungerGain}・気分 +${moodGain}・好感 +${affGain}`)
                    : tr(`已餵食「${food.name[lang]}」：飽食 +${hungerGain} · 心情 +${moodGain} · 好感 +${affGain}`,
                         `Fed ${food.name[lang]}: Hunger +${hungerGain} · Mood +${moodGain} · Bond +${affGain}`,
                         `「${food.name[lang]}」をあげました：満腹 +${hungerGain}・気分 +${moodGain}・好感 +${affGain}`),
                'success'
            );
        }
        refreshHomeStage();
        refreshStageIfOpen();
        return true;
    }

    function pickVocabPairs(count = 6) {
        const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
        const valid = list.filter((w) => w && w.word && w.meaning);
        const fallback = [
            { word: 'sparkle', meaning: tr('閃耀；花火光芒', 'to shine brightly', 'きらめく') },
            { word: 'festival', meaning: tr('祭典；慶典', 'celebration event', 'お祭り') },
            { word: 'delight', meaning: tr('歡愉；喜悅', 'great pleasure', '歓喜・喜び') },
            { word: 'sashimi', meaning: tr('生魚片', 'fresh sliced raw fish', 'お刺身') },
            { word: 'curious', meaning: tr('好奇的', 'eager to learn', '好奇心旺盛な') },
            { word: 'resilient', meaning: tr('有韌性的', 'able to recover fast', '回復力のある') },
            { word: 'vivid', meaning: tr('生動鮮明的', 'bright and clear', '鮮やかな') },
            { word: 'harvest', meaning: tr('收穫', 'gather crops or rewards', '収穫') }
        ];
        const pool = valid.length >= 4 ? valid : fallback;
        const shuffled = [...pool].sort(() => Math.random() - 0.5);
        return shuffled.slice(0, Math.min(count, shuffled.length)).map((x) => ({
            word: String(x.word),
            meaning: String(x.meaning)
        }));
    }

    function buildSingleQuizQuestion() {
        const pairs = pickVocabPairs(4);
        const target = pairs[0];
        const options = pairs.map((p) => p.meaning).sort(() => Math.random() - 0.5);
        return { word: target.word, answer: target.meaning, options };
    }

    /* =========================================================================
       一、首頁極簡夥伴互動舞台（可收合、全夥伴獨立台詞與互動、暗色白線／日間黑線、零色塊）
       ========================================================================= */
    function renderHomeStageInto(container) {
        if (!container) return;
        tickDecay();

        const gamiState = (global.LZHGamification && global.LZHGamification.getState) ? global.LZHGamification.getState() : null;
        const todayRev = Number(gamiState?.today?.reviews || 0);
        const targetRev = Math.max(1, Number(gamiState?.goals?.targetReviews || 20));
        const pct = Math.min(100, Math.round((todayRev / targetRev) * 100));
        const isAngry = Boolean(global.LZHCompanion && global.LZHCompanion.isAngry && global.LZHCompanion.isAngry());
        const avatarUrl = getDisplayAvatarUrl();
        const charId = getActiveCharId();
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : tr('狐安', 'Hu-an', 'こあん');
        const effChar = (global.LZHCompanion && typeof global.LZHCompanion.getEffectiveChar === 'function')
            ? global.LZHCompanion.getEffectiveChar()
            : null;
        const pinnedLine = (global.LZHCompanion && typeof global.LZHCompanion.getPinnedLine === 'function')
            ? global.LZHCompanion.getPinnedLine()
            : '';

        // v16.2：優先永久顯示通知／優先插播／最近互動的句子，不再自動跳回「還剩 X 張單字」
        let line = pinnedLine || '';
        if (!line) {
            if (isAngry) {
                line = (effChar && effChar.lines && effChar.lines.angry && effChar.lines.angry[0])
                    || tr('昨天沒有完成單字目標喔，快來跟我補進度！', 'You missed yesterday’s goal—let’s catch up together!', '昨日はお休みしちゃったね、今から取り戻そう！');
            } else {
                line = (effChar && effChar.lines && effChar.lines.greet && effChar.lines.greet[0])
                    || tr('準備好一起背今天的單字了嗎？', 'Ready to study today’s words together?', '今日も一緒に単語を覚えよう！');
            }
        }

        const showWorld3dBtn = Boolean(global.LZHWorld3D && typeof global.LZHWorld3D.isEnabled === 'function' && global.LZHWorld3D.isEnabled());
        const canEat = canEatAppForChar(charId);
        const freeSnack = hasFreeDailySnack();
        const poseAnimClass = care.pose === 'delight' ? 'lzh-kohaku-bounce' : (care.pose === 'eat' ? 'lzh-kohaku-chomp' : 'lzh-kohaku-breathe');
        const petTitle = tr(`點擊摸摸${charName}`, `Tap to pet ${charName}`, `${charName}をなでる`);

        if (care.collapsed) {
            container.innerHTML = `
                <div class="apple-card px-4 py-3 bg-white dark:bg-[#1C1C1E] rounded-2xl border border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-3">
                    <button type="button" id="lzhKohakuExpandBtn" class="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer">
                        <img src="${esc(avatarUrl)}" onerror="this.src='images/companions/fox_pet_happy.png'" alt="${esc(charName)}" class="w-11 h-11 rounded-2xl object-cover bg-slate-100 dark:bg-[#2C2C2E] border border-black/[0.08] dark:border-white/[0.1] shrink-0">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-2">
                                <span class="text-xs font-extrabold text-slate-900 dark:text-white">${esc(charName)}</span>
                                <span class="text-[11px] font-semibold text-[#007AFF]">${tr('目標', 'Goal', '目標')} ${todayRev}/${targetRev}</span>
                                ${freeSnack ? `<span class="px-1.5 py-0.5 rounded-full border border-black/[0.14] dark:border-white/[0.18] text-slate-900 dark:text-white text-[10px] font-bold">${tr('免費點心', 'Free Snack', '無料おやつ')}</span>` : ''}
                            </div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">${esc(line)}</div>
                        </div>
                    </button>
                    <button type="button" id="lzhKohakuExpandChevron" aria-label="${tr('展開互動區', 'Expand Stage', '展開')}" class="w-8 h-8 rounded-xl border border-black/[0.08] dark:border-white/[0.1] text-slate-900 dark:text-white flex items-center justify-center shrink-0 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06]">
                        ${SVG.chevronDown}
                    </button>
                </div>
            `;
            const expand = () => { care.collapsed = false; saveCareState(); refreshHomeStage(); };
            const eb = document.getElementById('lzhKohakuExpandBtn');
            const ec = document.getElementById('lzhKohakuExpandChevron');
            if (eb) eb.onclick = expand;
            if (ec) ec.onclick = expand;
            return;
        }

        const primaryActionsRow = `
                <div class="grid grid-cols-3 gap-2 pt-0.5">
                    <button type="button" id="lzhKohakuPetBtn" class="py-2 px-1.5 rounded-xl bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-slate-900 dark:text-white border border-black/[0.09] dark:border-white/[0.12] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer">
                        ${SVG.hand}<span>${tr('摸頭', 'Pet', 'なでる')}</span>
                    </button>
                    <button type="button" id="lzhKohakuFeedBtn" class="relative py-2 px-1.5 rounded-xl bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-slate-900 dark:text-white border border-black/[0.09] dark:border-white/[0.12] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer">
                        ${SVG.utensils}<span>${tr('餵食', 'Feed', 'ごはん')}</span>
                        ${freeSnack ? '<span class="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#007AFF]"></span>' : ''}
                    </button>
                    <button type="button" id="lzhKohakuPlayBtn" class="py-2 px-1.5 rounded-xl bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-slate-900 dark:text-white border border-black/[0.09] dark:border-white/[0.12] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer">
                        ${SVG.sparkStar}<span>${tr('陪玩', 'Play', '遊ぶ')}</span>
                    </button>
                </div>`;

        container.innerHTML = `
            <div class="apple-card p-4 bg-white dark:bg-[#1C1C1E] rounded-2xl border border-black/[0.08] dark:border-white/[0.1] space-y-3.5 transition-colors">
                <div class="flex items-start gap-3.5">
                    <button type="button" id="lzhKohakuAvatarBtn" class="relative shrink-0 cursor-pointer group focus:outline-none" title="${esc(petTitle)}">
                        <div class="w-[74px] h-[74px] sm:w-[82px] sm:h-[82px] rounded-2xl overflow-hidden bg-slate-100 dark:bg-[#2C2C2E] border border-black/[0.08] dark:border-white/[0.1]">
                            <img src="${esc(avatarUrl)}" onerror="this.src='images/companions/fox_pet_happy.png'" alt="${esc(charName)}" class="w-full h-full object-cover ${poseAnimClass} group-hover:scale-105 transition-transform">
                        </div>
                        <span class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-slate-900 text-white dark:bg-white dark:text-slate-950">${isAngry ? tr('氣噗噗', 'Pouting', 'ぷんぷん') : esc(charName)}</span>
                    </button>

                    <div class="min-w-0 flex-1 space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                            <p id="lzhHomePartnerLine" class="text-xs font-semibold text-slate-900 dark:text-white leading-relaxed">${esc(line)}</p>
                            <button type="button" id="lzhKohakuCollapseBtn" title="${tr('收合互動區', 'Collapse', '折りたたむ')}" aria-label="${tr('收合互動區', 'Collapse', '折りたたむ')}" class="w-7 h-7 rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-slate-900 dark:text-white flex items-center justify-center shrink-0 cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06]">
                                ${SVG.chevronUp}
                            </button>
                        </div>

                        <div class="grid grid-cols-3 gap-2.5">
                            <div class="space-y-1">
                                <div class="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                    <span>${tr('飽食', 'Fullness', '満腹')}</span>
                                    <span class="font-mono">${care.hunger}%</span>
                                </div>
                                <div class="h-1 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                                    <div class="h-full rounded-full transition-all bg-slate-900 dark:bg-white" style="width:${care.hunger}%"></div>
                                </div>
                            </div>
                            <div class="space-y-1">
                                <div class="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                    <span>${tr('心情', 'Mood', '気分')}</span>
                                    <span class="font-mono">${care.mood}%</span>
                                </div>
                                <div class="h-1 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                                    <div class="h-full rounded-full transition-all bg-slate-900 dark:bg-white" style="width:${care.mood}%"></div>
                                </div>
                            </div>
                            <button type="button" onclick="if(window.LZHGamification) LZHGamification.open('missions');" class="space-y-1 text-left cursor-pointer group">
                                <div class="flex items-center justify-between text-[10px] font-semibold text-[#007AFF]">
                                    <span>${tr('目標', 'Goal', '目標')}</span>
                                    <span class="font-mono">${todayRev}/${targetRev}</span>
                                </div>
                                <div class="h-1 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                                    <div class="h-full rounded-full bg-[#007AFF] transition-all" style="width:${pct}%"></div>
                                </div>
                            </button>
                        </div>
                    </div>
                </div>

                ${primaryActionsRow}

                <div class="flex items-center gap-1.5 flex-wrap pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <button type="button" onclick="if(window.LZHGamification) LZHGamification.open('missions');" class="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer">${SVG.target}<span>${tr('每日委託', 'Commissions', 'デイリー依頼')}</span></button>
                    <button type="button" onclick="if(window.LZHGamification) LZHGamification.open('challenge');" class="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer">${SVG.headphones}<span>${tr('聽音挑戰', 'Listening', 'リスニング')}</span></button>
                    <button type="button" onclick="if(window.LZHDialogueMode) LZHDialogueMode.open();" class="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer">${SVG.chat}<span>${tr('情境對話', 'Dialogue', '会話練習')}</span></button>
                    ${showWorld3dBtn ? `<button type="button" onclick="if(window.LZHWorld3D) LZHWorld3D.open();" class="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer">${SVG.compass}<span>${tr('3D 大世界', '3D World', '3D大世界')}</span></button>` : ''}
                    <button type="button" onclick="if(window.LZHCompanion) LZHCompanion.open();" class="px-2.5 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer">${SVG.wardrobe}<span>${tr('切換夥伴', 'Switch Partner', 'パートナー切替')}</span></button>
                </div>
            </div>
        `;

        const avBtn = document.getElementById('lzhKohakuAvatarBtn');
        const colBtn = document.getElementById('lzhKohakuCollapseBtn');
        const petBtn = document.getElementById('lzhKohakuPetBtn');
        const feedBtn = document.getElementById('lzhKohakuFeedBtn');
        const playBtn = document.getElementById('lzhKohakuPlayBtn');

        if (avBtn) avBtn.onclick = () => pokeKohaku('head', avBtn);
        if (colBtn) colBtn.onclick = () => { care.collapsed = true; saveCareState(); refreshHomeStage(); };
        if (petBtn) petBtn.onclick = () => pokeKohaku(Math.random() < 0.5 ? 'head' : 'ears', petBtn);
        if (feedBtn) feedBtn.onclick = () => openFullscreenStage('feed');
        if (playBtn) playBtn.onclick = () => openFullscreenStage('play');
    }

    function refreshHomeStage() {
        const host = document.getElementById('lzhV15HomeStrip');
        if (host) renderHomeStageInto(host);
    }

    /* =========================================================================
       二、獨立全螢幕介面：日式點心櫃（餵食）＆ 陪悸火玩（全身立繪舞台）
       ========================================================================= */
    function ensureStageEl() {
        let el = document.getElementById(SHEET_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = SHEET_ID;
        el.dataset.lzhFsIgnore = '1';
        el.className = 'hidden fixed inset-0 z-[85] bg-[#F2F2F7] dark:bg-black flex-col overflow-hidden';
        el.style.height = '100dvh';
        el.style.maxHeight = '100dvh';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        document.body.appendChild(el);
        return el;
    }

    function openFullscreenStage(tab = 'feed') {
        tickDecay();
        activeStageTab = tab === 'play' ? 'play' : 'feed';
        playSubMode = 'menu';
        stopHanabiGame();
        const el = ensureStageEl();
        el.classList.remove('hidden');
        el.classList.add('flex');
        renderFullscreenStage();
    }

    function closeFullscreenStage() {
        stopHanabiGame();
        activeStageTab = '';
        playSubMode = 'menu';
        const el = document.getElementById(SHEET_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
        refreshHomeStage();
    }

    function refreshStageIfOpen() {
        const el = document.getElementById(SHEET_ID);
        if (el && !el.classList.contains('hidden') && playSubMode !== 'hanabi') {
            renderFullscreenStage();
        }
    }

    function stopHanabiGame() {
        if (hanabiTimer) {
            clearInterval(hanabiTimer);
            hanabiTimer = null;
        }
        hanabiState = null;
    }

    function renderFullscreenStage(resetScroll = false) {
        const el = document.getElementById(SHEET_ID);
        if (!el) return;
        const prevMain = el.querySelector('main');
        const savedScrollTop = (!resetScroll && prevMain) ? prevMain.scrollTop : 0;
        const lang = getLang();
        const charId = getActiveCharId();
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : tr('夥伴', 'Partner', 'パートナー');
        const canEat = canEatAppForChar(charId);
        const wallet = (global.LZHGamification && global.LZHGamification.getWallet)
            ? global.LZHGamification.getWallet()
            : { coins: 0, crystals: 0 };
        const freeSnack = hasFreeDailySnack();
        const title = activeStageTab === 'feed'
            ? tr(`${charName}的點心櫃`, `${charName}’s Snack Bar`, `${charName}のおやつ棚`)
            : tr(`陪${charName}玩`, `Play with ${charName}`, `${charName}と遊ぶ`);

        let contentHtml = '';
        if (activeStageTab === 'feed') {
            const avatar = getDisplayAvatarUrl();
            const cardsHtml = FOODS.map((f) => {
                const isFav = isFavoriteFoodForChar(f, charId);
                const canFree = freeSnack && f.cost <= 80;
                const tagText = isFav
                    ? tr(`${charName}最愛 · 雙倍加成`, `${charName}’s Favorite · 2x Bonus`, `${charName}の大好物・2倍`)
                    : (f.tag[lang] || f.tag['zh-TW']);
                const hGain = isFav ? Math.round(f.hunger * 1.25) : f.hunger;
                const mGain = isFav ? Math.round(f.mood * 1.25) : f.mood;
                const aGain = isFav ? f.affection * 2 : f.affection;
                return `
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border ${isFav ? 'border-[#007AFF]/70 ring-1 ring-[#007AFF]/15' : 'border-black/[0.08] dark:border-white/[0.1]'} flex items-center justify-between gap-3">
                        <div class="min-w-0 flex-1 space-y-1">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="w-8 h-8 rounded-xl border border-black/[0.08] dark:border-white/[0.12] text-slate-900 dark:text-white inline-flex items-center justify-center shrink-0">
                                    ${f.id === 'sashimi' ? SVG.fish : SVG.utensils}
                                </span>
                                <span class="text-sm font-bold text-slate-900 dark:text-white">${esc(f.name[lang] || f.name['zh-TW'])}</span>
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isFav ? 'bg-[#007AFF] text-white' : 'bg-black/[0.05] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'}">${esc(tagText)}</span>
                            </div>
                            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pl-10">${esc(f.desc[lang] || f.desc['zh-TW'])}</p>
                            <div class="flex items-center gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400 pl-10">
                                <span>${tr('飽食', 'Full', '満腹')} +${hGain}</span>
                                <span>${tr('心情', 'Mood', '気分')} +${mGain}</span>
                                <span class="${isFav ? 'text-[#007AFF] font-bold' : ''}">${tr('好感', 'Bond', '好感')} +${aGain}</span>
                            </div>
                        </div>
                        <div class="flex flex-col items-end gap-1.5 shrink-0">
                            ${canFree ? `<button type="button" data-feed-free="${f.id}" class="px-3 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold cursor-pointer">${tr('免費請吃', 'Free Treat', '無料で渡す')}</button>` : ''}
                            <button type="button" data-feed-buy="${f.id}" class="px-3.5 py-2 rounded-xl border border-black/[0.1] dark:border-white/[0.14] hover:bg-[#007AFF] hover:text-white hover:border-[#007AFF] text-slate-900 dark:text-white text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer">
                                ${SVG.coin}<span>${f.cost}</span>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            const favFoodObj = FOODS.find((f) => isFavoriteFoodForChar(f, charId)) || FOODS[0];
            const favFoodName = favFoodObj.name[lang] || favFoodObj.name['zh-TW'];
            const stagePrompt = (global.LZHCompanion && global.LZHCompanion.getPinnedLine && global.LZHCompanion.getPinnedLine())
                || tr(`今天要請我吃什麼點心？偷偷告訴你，我最喜歡「${favFoodName}」喔！`,
                      `What treat is on the menu today? Hint: "${favFoodName}" is my favorite!`,
                      `今日はどんなおやつ？内緒だけど「${favFoodName}」が一番大好きなんだ！`);

            contentHtml = `
                <div class="max-w-2xl mx-auto w-full space-y-4">
                    <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] flex items-center gap-4">
                        <img id="lzhKohakuStageAvatar" src="${esc(avatar)}" onerror="this.src='images/companions/fox_pet_happy.png'" alt="${esc(charName)}" class="w-20 h-20 rounded-2xl object-cover bg-slate-100 dark:bg-[#2C2C2E] border border-black/[0.08] dark:border-white/[0.1] shrink-0 ${care.pose === 'delight' ? 'lzh-kohaku-bounce' : 'lzh-kohaku-breathe'}">
                        <div class="min-w-0 flex-1 space-y-2">
                            <div class="text-sm font-bold text-slate-900 dark:text-white leading-snug">${esc(stagePrompt)}</div>
                            <div class="grid grid-cols-2 gap-3">
                                <div>
                                    <div class="flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"><span>${tr('飽食度', 'Fullness', '満腹度')}</span><span class="font-mono">${care.hunger}%</span></div>
                                    <div class="h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden"><div class="h-full bg-slate-900 dark:bg-white rounded-full transition-all" style="width:${care.hunger}%"></div></div>
                                </div>
                                <div>
                                    <div class="flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"><span>${tr('心情值', 'Mood', 'ご機嫌')}</span><span class="font-mono">${care.mood}%</span></div>
                                    <div class="h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden"><div class="h-full bg-[#007AFF] rounded-full transition-all" style="width:${care.mood}%"></div></div>
                                </div>
                            </div>
                        </div>
                    </div>
                    ${freeSnack ? `<div class="px-4 py-2.5 rounded-xl bg-white dark:bg-[#1C1C1E] border border-[#007AFF]/40 text-xs font-semibold text-slate-900 dark:text-white">${tr(`今日已達成 3 張單字複習，獲得 1 張免費點心券（可直接免費請${charName}享用）`, `Completed 3 reviews today! You earned 1 free snack voucher for ${charName}.`, `本日の復習3枚達成で無料おやつ券を1枚獲得！`)}</div>` : ''}
                    <div class="space-y-2.5">${cardsHtml}</div>
                </div>
            `;
        } else if (playSubMode === 'hanabi') {
            contentHtml = renderHanabiGameHtml();
        } else if (playSubMode === 'janken') {
            contentHtml = renderJankenHtml();
        } else {
            const fullbodySrc = charId === 'kohaku'
                ? 'images/companions/kohaku_fullbody_cutout.png'
                : (charId === 'fox_pet' ? 'images/companions/fox_pet_happy_cutout.png' : getDisplayAvatarUrl());
            const playLine = (global.LZHCompanion && global.LZHCompanion.getPinnedLine && global.LZHCompanion.getPinnedLine())
                || tr(`點擊與${charName}互動，或挑一個小遊戲一邊背單字一邊賺金幣吧！`,
                      `Tap to interact with ${charName}, or pick a mini-game to earn coins!`,
                      `${charName}とふれあうか、ミニゲームでコインを稼ごう！`);
            contentHtml = `
                <div class="max-w-2xl mx-auto w-full space-y-4">
                    <div class="relative rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.1] p-5 overflow-hidden text-center space-y-3">
                        <div class="relative mx-auto w-56 sm:w-64 h-64 sm:h-72 flex items-center justify-center">
                            <img id="lzhKohakuFullbodyImg" src="${esc(fullbodySrc)}" onerror="this.src='${esc(getDisplayAvatarUrl())}'" alt="${esc(charName)}" class="max-h-full w-auto object-contain rounded-2xl lzh-kohaku-breathe drop-shadow-md select-none">
                            <button type="button" data-touch-zone="ears" aria-label="${tr('輕觸互動', 'Touch', 'ふれる')}" class="absolute top-2 left-1/2 -translate-x-1/2 w-28 h-16 rounded-full cursor-pointer bg-transparent"></button>
                            <button type="button" data-touch-zone="head" aria-label="${tr('摸摸頭', 'Pat head', '頭をなでる')}" class="absolute top-16 left-1/2 -translate-x-1/2 w-24 h-16 rounded-full cursor-pointer bg-transparent"></button>
                            <button type="button" data-touch-zone="tail" aria-label="${tr('互動', 'Interact', 'ふれあう')}" class="absolute right-1 top-28 w-20 h-32 rounded-full cursor-pointer bg-transparent"></button>
                        </div>
                        <p id="lzhKohakuPlayBubble" class="text-xs font-semibold text-slate-800 dark:text-slate-100 min-h-[1.5rem]">${esc(playLine)}</p>
                        <div class="flex items-center justify-center gap-2 flex-wrap">
                            <button type="button" data-touch-zone="head" class="px-3 py-1.5 rounded-full border border-black/[0.1] dark:border-white/[0.14] text-xs font-semibold text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">${tr('摸摸頭', 'Head Pat', '頭なで')}</button>
                            <button type="button" data-touch-zone="ears" class="px-3 py-1.5 rounded-full border border-black/[0.1] dark:border-white/[0.14] text-xs font-semibold text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">${canEat ? tr('戳狐耳', 'Tickle Ears', '耳つつき') : tr('輕聲呼喚', 'Call Out', '声をかける')}</button>
                            <button type="button" data-touch-zone="tail" class="px-3 py-1.5 rounded-full border border-black/[0.1] dark:border-white/[0.14] text-xs font-semibold text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">${canEat ? tr('梳大尾巴', 'Brush Tail', 'しっぽ手入れ') : tr('貼近打氣', 'Cheer Up', '励まし合う')}</button>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button type="button" id="lzhStartHanabiBtn" class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] hover:border-[#007AFF] border border-black/[0.08] dark:border-white/[0.1] text-left space-y-1.5 transition cursor-pointer">
                            <div class="w-9 h-9 rounded-xl border border-black/[0.08] dark:border-white/[0.12] text-slate-900 dark:text-white flex items-center justify-center">${SVG.sparkStar}</div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('花火單字連擊', 'Starlight Word Pop', '花火単語コンボ')}</div>
                            <div class="text-xs text-slate-500 dark:text-slate-400">${tr('20 秒限時點選正確釋義賺金幣', 'Match word meanings in 20s for coins', '20秒以内に正しい意味をタップ')}</div>
                        </button>
                        <button type="button" id="lzhStartJankenBtn" class="p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] hover:border-[#007AFF] border border-black/[0.08] dark:border-white/[0.1] text-left space-y-1.5 transition cursor-pointer">
                            <div class="w-9 h-9 rounded-xl border border-black/[0.08] dark:border-white/[0.12] text-slate-900 dark:text-white flex items-center justify-center">${SVG.scissors}</div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('猜拳對決', 'Rock Paper Scissors', 'じゃんけん対決')}</div>
                            <div class="text-xs text-slate-500 dark:text-slate-400">${tr(`跟${charName}猜拳拿金幣與好感度`, `Play rock-paper-scissors with ${charName}`, `${charName}とじゃんけん対決でコイン獲得`)}</div>
                        </button>
                    </div>
                </div>
            `;
        }

        el.innerHTML = `
            <header class="px-4 h-14 bg-white/90 dark:bg-[#1C1C1E]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0" style="padding-top:env(safe-area-inset-top,0px);">
                <button type="button" id="lzhKohakuStageBackBtn" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-sm font-semibold text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer">
                    ${SVG.chevronLeft}<span>${playSubMode !== 'menu' ? tr('返回陪玩', 'Back', '戻る') : tr('返回', 'Back', '戻る')}</span>
                </button>
                <div class="text-sm font-bold text-slate-900 dark:text-white truncate">${esc(title)}</div>
                <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0">
                    ${SVG.coin}<span class="font-mono">${Number(wallet.coins || 0).toLocaleString()}</span>
                </div>
            </header>
            <div class="px-4 py-2.5 bg-white/70 dark:bg-[#1C1C1E]/70 border-b border-slate-200/60 dark:border-slate-800/80 flex justify-center shrink-0">
                <div class="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-[#2C2C2E] gap-1">
                    <button type="button" id="lzhStageTabFeed" class="px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${activeStageTab === 'feed' ? 'bg-white dark:bg-[#3A3A3C] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500 dark:text-slate-400'}">${tr('點心櫃', 'Snack Bar', 'おやつ棚')}</button>
                    <button type="button" id="lzhStageTabPlay" class="px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${activeStageTab === 'play' ? 'bg-white dark:bg-[#3A3A3C] text-slate-900 dark:text-white shadow-2xs' : 'text-slate-500 dark:text-slate-400'}">${tr(`陪${charName}玩`, `Play`, `遊ぶ`)}</button>
                </div>
            </div>
            <main class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 pb-12">${contentHtml}</main>
        `;

        const nextMain = el.querySelector('main');
        if (nextMain) nextMain.scrollTop = savedScrollTop;

        bindFullscreenStageEvents();
    }

    function renderHanabiGameHtml() {
        if (!hanabiState) return '';
        const q = hanabiState.currentQ;
        const done = hanabiState.timeLeft <= 0;
        if (done) {
            return `
                <div class="max-w-lg mx-auto p-6 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-800 text-center space-y-4">
                    <img src="${esc(getDisplayAvatarUrl())}" alt="Partner" class="w-24 h-24 mx-auto rounded-2xl object-cover">
                    <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${tr('五芒花火挑戰完成', 'Starlight Hanabi Complete', '五芒花火チャレンジ完了')}</h3>
                    <div class="grid grid-cols-3 gap-2 text-center">
                        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E]"><div class="text-[11px] text-slate-500">${tr('答對', 'Hits', '正解')}</div><div class="text-xl font-black text-rose-500 font-mono">${hanabiState.score}</div></div>
                        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E]"><div class="text-[11px] text-slate-500">${tr('最高連擊', 'Best Combo', '最大コンボ')}</div><div class="text-xl font-black text-[#007AFF] font-mono">${hanabiState.maxCombo}</div></div>
                        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E]"><div class="text-[11px] text-slate-500">${tr('獎勵金幣', 'Coins', '獲得コイン')}</div><div class="text-xl font-black text-emerald-500 font-mono">+${hanabiState.rewardCoins}</div></div>
                    </div>
                    <div class="flex justify-center gap-2">
                        <button type="button" id="lzhHanabiAgainBtn" class="px-5 py-2.5 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer">${tr('再玩一局', 'Play Again', 'もう一回')}</button>
                        <button type="button" id="lzhHanabiExitBtn" class="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">${tr('返回舞台', 'Back to Stage', '戻る')}</button>
                    </div>
                </div>
            `;
        }
        return `
            <div class="max-w-xl mx-auto space-y-4">
                <div class="p-4 rounded-3xl bg-slate-950 text-white border border-rose-500/30 space-y-4 relative overflow-hidden">
                    <div class="flex items-center justify-between text-xs font-bold">
                        <span class="px-2.5 py-1 rounded-full bg-white/10 font-mono">${tr('倒數', 'Time', '残り')} <span id="lzhHanabiSec">${hanabiState.timeLeft}</span>s</span>
                        <span class="text-rose-300 font-mono">${tr('連擊', 'Combo', 'コンボ')} ×${hanabiState.combo}</span>
                        <span class="text-emerald-300 font-mono">${tr('得分', 'Score', 'スコア')} ${hanabiState.score}</span>
                    </div>
                    <div class="flex items-center justify-center gap-4 py-2">
                        <img src="${esc(getDisplayAvatarUrl())}" alt="Partner" class="w-16 h-16 rounded-2xl object-cover lzh-kohaku-breathe">
                        <div class="text-left">
                            <div class="text-[11px] text-rose-300 font-semibold">${tr('點選對應釋義的五芒星煙花', 'Pop the matching star firework', '正しい意味の五芒星花火をタップ')}</div>
                            <div class="text-2xl sm:text-3xl font-black tracking-tight">${esc(q.word)}</div>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-2.5">
                        ${q.options.map((opt, idx) => `
                            <button type="button" data-hanabi-opt="${idx}" class="p-3.5 rounded-2xl bg-rose-500/15 hover:bg-rose-500/35 border border-rose-400/40 text-left flex items-center gap-2.5 transition active:scale-95 cursor-pointer">
                                <span class="w-7 h-7 rounded-full bg-rose-500/25 text-rose-300 flex items-center justify-center shrink-0">${SVG.sparkStar}</span>
                                <span class="text-xs font-bold text-white leading-snug line-clamp-2">${esc(opt)}</span>
                            </button>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    function startHanabiGame() {
        stopHanabiGame();
        playSubMode = 'hanabi';
        hanabiState = {
            timeLeft: 20,
            score: 0,
            combo: 0,
            maxCombo: 0,
            rewardCoins: 0,
            currentQ: buildSingleQuizQuestion()
        };
        renderFullscreenStage();
        hanabiTimer = setInterval(() => {
            if (!hanabiState) return;
            hanabiState.timeLeft -= 1;
            const secEl = document.getElementById('lzhHanabiSec');
            if (secEl) secEl.textContent = String(Math.max(0, hanabiState.timeLeft));
            if (hanabiState.timeLeft <= 0) {
                clearInterval(hanabiTimer);
                hanabiTimer = null;
                const reward = Math.min(80, Math.max(10, hanabiState.score * 8 + hanabiState.maxCombo * 3));
                hanabiState.rewardCoins = reward;
                care.mood = Math.min(100, care.mood + 22);
                saveCareState();
                if (global.LZHGamification) global.LZHGamification.addCoins(reward, tr('五芒花火連擊獎勵', 'Starlight Hanabi Reward', '五芒花火報酬'));
                if (global.LZHCompanion) global.LZHCompanion.addAffection(8, true);
                renderFullscreenStage();
            }
        }, 1000);
    }

    function renderJankenHtml() {
        const moveLabel = (m) => m === 'rock' ? tr('石頭', 'Rock', 'グー') : (m === 'paper' ? tr('布', 'Paper', 'パー') : (m === 'scissors' ? tr('剪刀', 'Scissors', 'チョキ') : '—'));
        const charName = (global.LZHCompanion && global.LZHCompanion.getActiveCharacterName)
            ? global.LZHCompanion.getActiveCharacterName()
            : tr('夥伴', 'Partner', 'パートナー');
        return `
            <div class="max-w-lg mx-auto p-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-800 text-center space-y-5">
                <img id="lzhJankenAvatar" src="${esc(getDisplayAvatarUrl())}" alt="${esc(charName)}" class="w-28 h-28 mx-auto rounded-2xl object-cover border border-slate-200/80 dark:border-slate-700 lzh-kohaku-breathe">
                <div class="space-y-1">
                    <div class="text-sm font-bold text-slate-900 dark:text-white">${esc(jankenState.lastResult || tr(`剪刀、石頭、布！贏了${charName}就送你金幣喔～`, `Rock, Paper, Scissors! Beat ${charName} for bonus coins!`, `じゃんけんぽん！${charName}に勝ったらコインあげるよ！`))}</div>
                    ${jankenState.playerPick ? `<div class="text-xs text-slate-500 dark:text-slate-400">${tr('你出', 'You', 'あなた')}：${moveLabel(jankenState.playerPick)} · ${esc(charName)}：${moveLabel(jankenState.kohakuPick)}</div>` : ''}
                    <div class="text-[11px] font-mono text-slate-400">${tr('戰績', 'Record', '戦績')} ${jankenState.wins}W / ${jankenState.draws}D / ${jankenState.losses}L</div>
                </div>
                <div class="grid grid-cols-3 gap-2.5">
                    <button type="button" data-janken="scissors" class="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] border border-slate-200/80 dark:border-slate-700 flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer">${SVG.scissors}<span>${tr('剪刀', 'Scissors', 'チョキ')}</span></button>
                    <button type="button" data-janken="rock" class="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] border border-slate-200/80 dark:border-slate-700 flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer">${SVG.rock}<span>${tr('石頭', 'Rock', 'グー')}</span></button>
                    <button type="button" data-janken="paper" class="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] hover:bg-[#007AFF]/10 hover:text-[#007AFF] border border-slate-200/80 dark:border-slate-700 flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer">${SVG.paper}<span>${tr('布', 'Paper', 'パー')}</span></button>
                </div>
            </div>
        `;
    }

    function playJanken(pick, btnEl) {
        const moves = ['rock', 'paper', 'scissors'];
        const kPick = moves[Math.floor(Math.random() * 3)];
        jankenState.playerPick = pick;
        jankenState.kohakuPick = kPick;
        if (pick === kPick) {
            jankenState.draws += 1;
            jankenState.lastResult = tr('平手！我們超有默契耶，再來一局！', 'Draw! Great minds think alike—again!', 'あいこ！息ぴったりだね、もう一回！');
            setTemporaryPose('happy', 2200);
        } else if ((pick === 'rock' && kPick === 'scissors') || (pick === 'scissors' && kPick === 'paper') || (pick === 'paper' && kPick === 'rock')) {
            jankenState.wins += 1;
            care.mood = Math.min(100, care.mood + 8);
            saveCareState();
            jankenState.lastResult = tr('可惡竟然輸了！願賭服輸，送你 12 金幣～', 'Drat, you won! Fair is fair—take 12 coins!', 'くぅっ、負けちゃった！約束どおり12コインあげる！');
            setTemporaryPose('delight', 2600);
            if (global.LZHGamification) global.LZHGamification.addCoins(12, tr('狐狸猜拳勝利', 'Kitsune Janken Win', 'じゃんけん勝利'));
            if (global.LZHCompanion) global.LZHCompanion.addAffection(3, true);
            spawnStarFireworks(btnEl, 10);
        } else {
            jankenState.losses += 1;
            care.mood = Math.min(100, care.mood + 5);
            saveCareState();
            jankenState.lastResult = tr('哈哈本狐贏啦！懲罰就是等一下乖乖背 3 個單字！', 'Haha, I win! Penalty: review 3 flashcards right after!', 'ははっ、悸火の勝ち！罰としてあとで3語復習ね！');
            setTemporaryPose('eat', 2400);
        }
        renderFullscreenStage();
    }

    function bindFullscreenStageEvents() {
        const el = document.getElementById(SHEET_ID);
        if (!el) return;
        const backBtn = document.getElementById('lzhKohakuStageBackBtn');
        if (backBtn) {
            backBtn.onclick = () => {
                if (activeStageTab === 'play' && playSubMode !== 'menu') {
                    stopHanabiGame();
                    playSubMode = 'menu';
                    renderFullscreenStage();
                } else {
                    closeFullscreenStage();
                }
            };
        }
        const tabFeed = document.getElementById('lzhStageTabFeed');
        const tabPlay = document.getElementById('lzhStageTabPlay');
        if (tabFeed) tabFeed.onclick = () => { stopHanabiGame(); activeStageTab = 'feed'; playSubMode = 'menu'; renderFullscreenStage(true); };
        if (tabPlay) tabPlay.onclick = () => { stopHanabiGame(); activeStageTab = 'play'; playSubMode = 'menu'; renderFullscreenStage(true); };

        el.querySelectorAll('[data-feed-buy]').forEach((b) => {
            b.onclick = () => feedFood(b.getAttribute('data-feed-buy'), false, b);
        });
        el.querySelectorAll('[data-feed-free]').forEach((b) => {
            b.onclick = () => feedFood(b.getAttribute('data-feed-free'), true, b);
        });
        el.querySelectorAll('[data-touch-zone]').forEach((b) => {
            b.onclick = () => {
                pokeKohaku(b.getAttribute('data-touch-zone'), b);
                const img = document.getElementById('lzhKohakuFullbodyImg');
                if (img) {
                    img.classList.remove('lzh-kohaku-bounce');
                    void img.offsetWidth;
                    img.classList.add('lzh-kohaku-bounce');
                }
            };
        });

        const hBtn = document.getElementById('lzhStartHanabiBtn');
        if (hBtn) hBtn.onclick = startHanabiGame;
        const jBtn = document.getElementById('lzhStartJankenBtn');
        if (jBtn) jBtn.onclick = () => { playSubMode = 'janken'; renderFullscreenStage(); };

        el.querySelectorAll('[data-hanabi-opt]').forEach((b) => {
            b.onclick = () => {
                if (!hanabiState || hanabiState.timeLeft <= 0) return;
                const idx = Number(b.getAttribute('data-hanabi-opt'));
                const picked = hanabiState.currentQ.options[idx];
                if (picked === hanabiState.currentQ.answer) {
                    hanabiState.score += 1;
                    hanabiState.combo += 1;
                    hanabiState.maxCombo = Math.max(hanabiState.maxCombo, hanabiState.combo);
                    spawnStarFireworks(b, 8);
                    if (global.LZHGamification) global.LZHGamification.onCardReviewed(true);
                } else {
                    hanabiState.combo = 0;
                }
                hanabiState.currentQ = buildSingleQuizQuestion();
                renderFullscreenStage();
            };
        });
        const hAgain = document.getElementById('lzhHanabiAgainBtn');
        const hExit = document.getElementById('lzhHanabiExitBtn');
        if (hAgain) hAgain.onclick = startHanabiGame;
        if (hExit) hExit.onclick = () => { stopHanabiGame(); playSubMode = 'menu'; renderFullscreenStage(); };

        el.querySelectorAll('[data-janken]').forEach((b) => {
            b.onclick = () => playJanken(b.getAttribute('data-janken'), b);
        });
    }

    // v16.5.0：「吃掉 App / 走出來互動」彩蛋為 Windows 電腦桌寵專屬隨機演出，行動端／網頁版絕不主動觸發或顯示按鈕
    function triggerEatAppShow() {
        return false;
    }

    global.addEventListener('lzh:gamification-updated', () => refreshHomeStage());
    global.addEventListener('lzh:language-changed', () => {
        refreshHomeStage();
        refreshStageIfOpen();
    });
    if (typeof document !== 'undefined') {
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const stEl = document.getElementById(SHEET_ID);
                if (stEl && !stEl.classList.contains('hidden')) {
                    e.preventDefault();
                    closeFullscreenStage();
                }
            }
        });
    }

    global.LZHKohakuStage = {
        renderHomeStageInto,
        refreshHomeStage,
        syncPinnedLine,
        openFeed: () => openFullscreenStage('feed'),
        openPlay: () => openFullscreenStage('play'),
        closeStage: closeFullscreenStage,
        poke: pokeKohaku,
        feedFood,
        triggerEatAppShow,
        spawnStarFireworks,
        getCareState: () => ({ ...care }),
        getFoods: () => FOODS
    };
})(typeof window !== 'undefined' ? window : globalThis);

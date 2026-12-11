/**
 * LZHCard v16.2 — 常駐夥伴系統／自訂夥伴／Live2D／iOS 完整生態／管理員私人角色槽 (js/companion-system.js)
 *
 * 核心能力：
 *  1. 統一夥伴清單：狐安（Hu-an）、紅蓮 悸火（Guren Kika）、櫻奈（Sakura）、蒼真（Soma）、自訂角色與 Live2D（不再切分寵物模式）
 *  2. 每位夥伴皆具獨立日常／互動／生氣台詞，每日通知與桌面小工具跟隨目前選中夥伴
 *  3. 完整 iOS / Android / Windows 生態連動：彈出通知與互動台詞持久保留顯示，不自動跳回剩餘單字數
 *  4. 管理員專屬隱藏「私人角色槽」（僅 userData.isAdmin === true 可見）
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
            name: '紅蓮 悸火（Guren Kika）',
            nameI18n: { 'zh-TW': '紅蓮 悸火（Guren Kika）', en: 'Guren Kika', ja: '紅蓮 悸火（Guren Kika）' },
            shortName: '悸火',
            shortNameI18n: { 'zh-TW': '悸火', en: 'Guren Kika', ja: '悸火' },
            role: '花火狐耳夥伴 · 戰友',
            roleI18n: { 'zh-TW': '花火狐耳夥伴 · 戰友', en: 'Hanabi Kitsune Partner', ja: '花火狐耳パートナー' },
            gender: 'female',
            voiceProfile: 'kohaku',
            personality: 'energetic',
            personalityLabel: '熱血爽朗 · 好友搭檔',
            personalityLabelI18n: { 'zh-TW': '熱血爽朗 · 好友搭檔', en: 'Cheerful · Best Buddy', ja: '爽やか・親友コンビ' },
            desc: '穿著紅黑五芒星煙花和風服的紅棕耳狐娘，把你當成最強的單字搭檔。最愛吃冰鎮生魚片，偶爾還會調皮把你的 App 一口吃掉！',
            descI18n: {
                'zh-TW': '穿著紅黑五芒星煙花和風服的紅棕耳狐娘，把你當成最強的單字搭檔。最愛吃冰鎮生魚片，偶爾還會調皮把你的 App 一口吃掉！',
                en: 'A spirited festival kitsune buddy in a crimson hanabi outfit. Loves sashimi, roots for you like a true best friend, and sometimes playfully chomps the app.',
                ja: '五芒星花火の和装を纏う狐娘。あなたを一番の親友＆学習相棒と思っており、刺身が大好きでたまにアプリをパクッと食べちゃうお茶目な仲間です。'
            },
            avatars: {
                happy: 'images/companions/kohaku_happy.png',
                angry: 'images/companions/kohaku_angry.png',
                eat: 'images/companions/kohaku_eat.png',
                delight: 'images/companions/kohaku_delight.png',
                fullbody: 'images/companions/kohaku_fullbody_cutout.png'
            },
            lines: {
                greet: [
                    '哈囉戰友！今天單字進度衝起來，結束再去吃頓好料的生魚片慶功吧！',
                    '早安呀搭檔！今天狀態如何？別被偷懶拖後腿囉，小心我一口把 App 吞掉！',
                    '祭典花火熱身完畢！先一起刷個十張暖身卡，我們上吧！'
                ],
                angry: [
                    '喂——夥伴！昨天說好一起打怪背單字怎麼落跑了？尾巴氣炸了啦，快補進度！',
                    '哼！說好互相罩的結果你跑去摸魚！今天刷完一半目標才算扯平喔！'
                ],
                poke: [
                    '幹嘛一直戳我耳朵啦，鈴鐺很吵耶！精力這麼旺怎麼不去搶答單字！',
                    '再戳我真的要張嘴咬下你的介面囉～看招！',
                    '喂喂，今天幾張單字了？帶你飛之前自己也要認真才行！'
                ]
            },
            linesI18n: {
                en: {
                    greet: [
                        'Yo partner! Let’s smash today’s vocabulary quota and celebrate with fresh sashimi after!',
                        'Hey buddy! How’s your focus today? Don’t slack or I’m playfully chomping the app!',
                        'Hanabi warm-up ready! Knock out ten flashcards together — let’s roll!'
                    ],
                    angry: [
                        'Hey teammate! Where did you disappear to yesterday?! My tail’s all puffed up — catch up now!',
                        'Hmph! Thought we were study buddies! Finish half your goal today so we’re even!'
                    ],
                    poke: [
                        'Hey, quit poking my ears — my bell’s ringing! Put that energy into flashcards!',
                        'Keep teasing me and I’m gonna chomp the whole screen right now — nom!',
                        'Yo, how many cards down today? Gotta pull your weight, partner!'
                    ]
                },
                ja: {
                    greet: [
                        'よっ相棒！今日の単語ノルマをクリアして、後でお刺身で打ち上げしようぜ！',
                        'おっす！今日の調子はどう？サボったらアプリごとパクッといくからね〜',
                        '花火ウォームアップ完了！まずは10枚サクッと片付けよう！'
                    ],
                    angry: [
                        'おい相棒！昨日どこ行ってたんだよ！？しっぽ逆立ってんだから今すぐ挽回だ！',
                        'むーっ！仲間を見捨ててサボるなんてナシだぞ！目標の半分こなしたら許す！'
                    ],
                    poke: [
                        'ちょっと耳つつくなよ、鈴がうるさいって！その元気をカードにぶつけろ！',
                        'これ以上からかうと画面ごと噛みついちゃうからね〜がおっ！',
                        'ねえねえ、今日もう何枚やった？相棒としてサボりは見過ごせないぞ！'
                    ]
                }
            },
            adminLines: {
                greet: [
                    '歡迎回來，只屬於我的專屬管理員～今天背完單字，我可以特別撒嬌討一盤生魚片嗎？',
                    '嘿嘿，我可是整天都在等你上線呢！要是敢忽略我，我就連你跟 App 一起吃掉喔～',
                    '五芒星花火只在你來的時候綻放喔，先靠過來一起背十個單字吧！'
                ],
                angry: [
                    '嗚…管理員昨天跑去哪裡了？我等你等得尾巴都垂下來了，快點來哄我跟補進度！',
                    '哼！都不來找我背單字，不貼著我刷完一半目標的話人家是不會消氣的喔！'
                ],
                poke: [
                    '呀…別一直揉我的耳朵啦，心跳和金鈴鐺都要亂響了…真拿你沒辦法～',
                    '一直逗我是想讓我更黏著你嗎？那背完這輪就不准走囉！',
                    '只有你可以對我這樣任性喔，好啦～讓我看看今天的單字成績吧？'
                ]
            },
            adminLinesI18n: {
                en: {
                    greet: [
                        'Welcome back, my favorite admin~ Finish today’s cards and let me spoil you over sashimi, okay?',
                        'Hehe, I’ve been waiting for you all day! Ignore me and I’ll gobble up both the app and your attention~',
                        'My hanabi sparks shine brightest when you’re close — come study ten words with me!'
                    ],
                    angry: [
                        'Hey… where did you wander off yesterday? I waited till my tail drooped—make it up to me now!',
                        'Hmph! No slacking on me! Stay right by my side until half your goal is done!'
                    ],
                    poke: [
                        'Eek… stop rubbing my ears, my heart and bell are racing… only you get away with that~',
                        'Teasing me again? Careful, I’ll cling to you all evening once we finish this deck!',
                        'Only you get this special side of me — now show me how many cards we conquered!'
                    ]
                },
                ja: {
                    greet: [
                        'おかえりなさい、私だけの特別な管理者さん〜今日の単語が終わったら、お刺身と一緒に甘えてもいい？',
                        'ふふ、ずっとログイン待ってたんだよ！放っておいたらアプリごと独り占めしちゃうからね〜',
                        '五芒星の花火はあなたの隣で一番輝くの。まずは近づいて10語だけ一緒に覚えよう？'
                    ],
                    angry: [
                        'もぉ…昨日はどこ行ってたの？しっぽがしゅんってなるほど待ってたんだから、すぐ仲直りして！',
                        'ぷん！私を置いてサボるなんてダメ！目標の半分終わるまで離さないんだからね！'
                    ],
                    poke: [
                        'きゃっ…耳を撫ですぎだよ、鈴も心臓も鳴っちゃう…もう、あなただけなんだから〜',
                        'そんなにかまってほしいの？じゃあ復習が終わってもずっと隣にいてもらうからね！',
                        'こんなに甘やかしていいのはあなただけだよ？ほら、今日の単語見せてみて？'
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
            role: '夥伴 · 溫柔美少女',
            roleI18n: { 'zh-TW': '夥伴 · 溫柔美少女', en: 'Partner · Gentle Maiden', ja: 'パートナー・癒やし少女' },
            gender: 'female',
            voiceProfile: 'sakura',
            personality: 'gentle',
            personalityLabel: '微曖昧心跳 · 暖心守候',
            personalityLabelI18n: { 'zh-TW': '微曖昧心跳 · 暖心守候', en: 'Sweet · Soft Heartbeat', ja: '甘酸っぱい・癒やし系' },
            desc: '現代日系動漫風美少女，會在安靜夜裡靠在你身邊輕聲陪讀，眼神總是藏著一點害羞的期待。',
            descI18n: {
                'zh-TW': '現代日系動漫風美少女，會在安靜夜裡靠在你身邊輕聲陪讀，眼神總是藏著一點害羞的期待。',
                en: 'A gentle anime girl who stays close beside you during late-night study sessions with a warm, shy smile.',
                ja: '静かな夜もそっと隣で寄り添ってくれる美少女。少し照れたような優しい視線であなたの頑張りを見守ります。'
            },
            avatars: {
                happy: 'images/companions/sakura_happy.png',
                angry: 'images/companions/sakura_angry.png'
            },
            lines: {
                greet: [
                    '你終於來了…剛才一直在想你今天什麼時候會上線呢，靠過來一起複習好嗎？',
                    '只要能像這樣陪在你身邊背單字，再累的時間都覺得很幸福喔。',
                    '今天也只專心看著我和這疊字卡就好…好不好嘛？'
                ],
                angry: [
                    '真是的…昨天怎麼一整天都沒來見我？人家偷偷等了你一整個晚上耶…',
                    '鼓起臉不理你三秒鐘…除非你現在陪我把進度補上，我才靠回你身邊喔。'
                ],
                poke: [
                    '咦、不要突然靠這麼近啦…臉都要紅了，快點看字卡不然我就要心跳加速了！',
                    '等一下背完今天目標的話…可以多牽著手機陪我說兩句話嗎？'
                ]
            },
            linesI18n: {
                en: {
                    greet: [
                        'You’re finally here… I was just wondering when I’d get to see you. Sit close and review with me?',
                        'Even long study nights feel warm and sweet as long as you stay right beside me.',
                        'Just focus on me and these flashcards for a little while tonight… okay?'
                    ],
                    angry: [
                        'Hey… how could you leave me waiting all day yesterday? I missed you, you know…',
                        'I’m going to pout unless you stay close and catch up with me right now.'
                    ],
                    poke: [
                        'Wh-whoa, don’t lean in so close… you’re making me blush! Look at the card before my heart gives away!',
                        'When we finish today’s goal… can you stay a bit longer just talking with me?'
                    ]
                },
                ja: {
                    greet: [
                        'やっと来てくれた…さっきまでずっとあなたのこと待ってたんだよ。隣で一緒に復習しよ？',
                        'こうしてあなたのそばで単語を覚えられると、疲れた日でもすごく幸せなんだ。',
                        '今日は私とこの単語カードのことだけ見てて…なんて、だめかな？'
                    ],
                    angry: [
                        'もう…昨日はどうして会いに来てくれなかったの？一晩中ずっと待ってたんだよ…',
                        'ぷんっ…今すぐ隣で挽回してくれなきゃ、簡単には許してあげないんだから。'
                    ],
                    poke: [
                        'えっ、そんなに急に近づかないでよ…顔が赤くなっちゃう。ほら、カードに集中して！',
                        '今日の目標が終わったら…もう少しだけ、私とおしゃべりしてくれる？'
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
            role: '夥伴 · 心動系美少男',
            roleI18n: { 'zh-TW': '夥伴 · 心動系美少男', en: 'Partner · Charming Guy', ja: 'パートナー・クール美少年' },
            gender: 'male',
            voiceProfile: 'soma',
            personality: 'gentle',
            personalityLabel: '溫柔寵溺 · 微微撩人',
            personalityLabelI18n: { 'zh-TW': '溫柔寵溺 · 微微撩人', en: 'Smooth · Secretly Devoted', ja: '優しい・少し甘め' },
            desc: '現代日系美型少年，表面冷靜沉穩，其實總把注意力全放在你身上，偶爾不經意流露寵溺溫柔。',
            descI18n: {
                'zh-TW': '現代日系美型少年，表面冷靜沉穩，其實總把注意力全放在你身上，偶爾不經意流露寵溺溫柔。',
                en: 'A composed anime boy who acts cool on the surface, yet quietly watches over you with subtle affection.',
                ja: 'クールに見えて実はあなたのことが気になって仕方ない美少年。ふとした瞬間に甘い優しさを見せてくれます。'
            },
            avatars: {
                happy: 'images/companions/soma_happy.png',
                angry: 'images/companions/soma_angry.png'
            },
            lines: {
                greet: [
                    '等你很久了。靠過來坐吧，今天的單字有我在你耳邊唸給你聽。',
                    '看你眼神就知道有點累了吧？別硬撐，完成這一組我就陪你好好放鬆。',
                    '我只是順路來看看你…才怪，其實我是專程等你上線才來的。'
                ],
                angry: [
                    '昨天為什麼不回我訊息也沒來背單字？害我擔心一整晚，這筆帳要怎麼賠我？',
                    '真拿你沒辦法…現在乖乖讓我盯著你把進度補完，不准跑。'
                ],
                poke: [
                    '喂，這樣一直碰我，是故意想測試我對你的耐性嗎？…笨蛋，快背單字。',
                    '背完這十題就給你一個專屬獎勵——至於是什麼，做完再偷偷告訴你。'
                ]
            },
            linesI18n: {
                en: {
                    greet: [
                        'Took you long enough. Come sit closer — I’ll stay right here and read today’s deck with you.',
                        'I can tell in your eyes you’re tired. Finish this set with me and let me take care of the rest.',
                        'Just passing by to check on you? …Truth is, I waited all evening just for you to log in.'
                    ],
                    angry: [
                        'Disappearing all day without a word? You had me worried sick — how are you making this up to me?',
                        'You’re hopeless… stay right where I can see you until we catch up, got it?'
                    ],
                    poke: [
                        'Keep touching me like that and you’re testing my restraint, you know… focus on your card, silly.',
                        'Ten more right answers and you earn a private reward — finish first and I’ll whisper what it is.'
                    ]
                },
                ja: {
                    greet: [
                        '遅かったな、ずっと待ってた。ほらもっと近くに来いよ、今日の単語は俺が隣で見ててやる。',
                        '少し疲れてるだろ？無理するな、このセットが終わったら俺がちゃんと癒やしてやるから。',
                        'たまたま覗いただけ？…嘘だよ、お前が来るのをずっと待ってたんだ。'
                    ],
                    angry: [
                        '昨日なんで連絡もせずサボったんだよ。心配で眠れなかっただろ…どうやって埋め合わせしてくれる？',
                        'まったく手がかかるな…ほら、俺のそばから離れずに遅れを取り戻すぞ。'
                    ],
                    poke: [
                        'おい、そんなにベタベタ触って俺を試してるのか？…バカ、早く単語に集中しろよ。',
                        'あと10問正解したら特別なご褒美をやる。何かは…終わってから耳元で教えてやるよ。'
                    ]
                }
            }
        },
        fox_pet: {
            id: 'fox_pet',
            name: '狐安（Hu-an）',
            nameI18n: { 'zh-TW': '狐安（Hu-an）', en: 'Hu-an', ja: 'こあん（狐安）' },
            shortName: '狐安',
            shortNameI18n: { 'zh-TW': '狐安', en: 'Hu-an', ja: 'こあん' },
            role: '藍圍巾小狐夥伴 · 大世界嚮導',
            roleI18n: { 'zh-TW': '藍圍巾小狐夥伴 · 大世界嚮導', en: 'Blue-Scarf Fox Partner · World Guide', ja: '青いマフラーの子ギツネ相棒・ガイド' },
            gender: 'female',
            voiceProfile: 'kohaku',
            personality: 'energetic',
            personalityLabel: '元氣小狐 · 貼心嚮導',
            personalityLabelI18n: { 'zh-TW': '元氣小狐 · 貼心嚮導', en: 'Cheerful Fox · World Guide', ja: '元気な子ギツネ・ガイド' },
            desc: '圓滾滾的藍圍巾小狐狸「狐安」，同時擔任 3D 大世界派蒙式嚮導，每天準時舉起字卡陪你守住連勝。',
            descI18n: {
                'zh-TW': '圓滾滾的藍圍巾小狐狸「狐安」，同時擔任 3D 大世界派蒙式嚮導，每天準時舉起字卡陪你守住連勝。',
                en: 'Hu-an, the cheerful blue-scarf chibi fox who guides you in the 3D World and cheers on your daily vocabulary streak.',
                ja: '青いマフラーがトレードマークのもふもふ子ギツネ「こあん」。3D大世界のガイドも務め、毎日の復習を元気に応援してくれます。'
            },
            avatars: {
                happy: 'images/companions/fox_pet_happy.png',
                angry: 'images/companions/fox_pet_angry.png'
            },
            lines: {
                greet: [
                    '嗷嗚～我是狐安！（搖尾巴）今天也要一起刷單字嗎？',
                    '狐安舉起字卡等你翻面囉，把今天的連勝穩穩守住吧！',
                    '藍圍巾綁緊完畢！先翻 5 張字卡暖身，我幫你加油！'
                ],
                angry: [
                    '嗚哼！（狐安舉起空白字卡盯著你）昨天忘記背單字了，快來補回來！',
                    '耳朵垂下來了啦…今天背完五張字卡我就原諒你喔！'
                ],
                poke: [
                    '嗷嗚♪（狐安開心地蹭了蹭你的掌心）',
                    '呼嚕嚕～摸頭充能完畢！要一起去聽音拼字或點心櫃看看嗎？',
                    '藍圍巾差點被你揉鬆了啦～嘿嘿，再陪我背幾個單字好不好？'
                ]
            },
            linesI18n: {
                en: {
                    greet: [
                        'Yip~ I’m Hu-an! (wags tail) Ready to review some flashcards together?',
                        'Hu-an holds up a flashcard waiting for you to flip it!',
                        'Blue scarf tied tight! Let’s warm up with 5 cards together!'
                    ],
                    angry: [
                        'Hmph! (Hu-an stares at you holding a blank card) You forgot to study yesterday!',
                        'My fox ears drooped waiting for you… finish 5 cards and I’ll forgive you!'
                    ],
                    poke: [
                        'Yip♪ (Hu-an happily nuzzles your hand)',
                        'Purr~ Head-pat recharge complete! Ready for a listening sprint or snack time?',
                        'Hey, you almost ruffled my blue scarf~ Let’s flip a few cards together!'
                    ]
                },
                ja: {
                    greet: [
                        'こんっ〜こあんだよ！（しっぽフリフリ）今日も一緒に単語カードめくろう？',
                        'こあんがカードを持って待ってるよ！連続記録を守ろうね！',
                        '青いマフラー準備OK！まずは5枚だけウォームアップしよう！'
                    ],
                    angry: [
                        'くぅん！（白いカードを掲げてジト目）昨日単語を忘れたでしょ！',
                        '耳がしゅんってなっちゃった…今日5枚復習したら許してあげる！'
                    ],
                    poke: [
                        'こん♪（嬉しそうにすりすり）',
                        'なでなで充電完了！リスニング挑戦かおやつタイムにしよう？',
                        'マフラーがほどけちゃうよ〜えへへ、一緒に単語カードやろ？'
                    ]
                }
            }
        }
    };

    const OUTFITS = [
        { id: 'kohaku_default', charId: 'kohaku', name: '緋紅五芒煙花旗袍（預設）', nameI18n: { en: 'Crimson Starlight Cheongsam (Default)', ja: '緋紅五芒花火チャイナ和装（標準）' }, badge: '預設', badgeI18n: { en: 'Default', ja: '標準' }, currency: 'coins', price: 0, filterCss: '' },
        { id: 'kohaku_festival', charId: 'kohaku', name: '夜櫻紫焰祭典配色', nameI18n: { en: 'Night Sakura Festival Tint', ja: '夜桜パープル祭典カラー' }, badge: '金幣造型', badgeI18n: { en: 'Coin Outfit', ja: 'コイン衣装' }, currency: 'coins', price: 600, filterCss: 'saturate(1.14) hue-rotate(-24deg)' },
        { id: 'kohaku_starlight', charId: 'kohaku', name: '金輝花火特別禮裝（限定）', nameI18n: { en: 'Golden Hanabi Gala (Limited)', ja: '金輝花火の特別礼装（限定）' }, badge: '亞普石限定', badgeI18n: { en: 'Appu Exclusive', ja: 'アップ石限定' }, currency: 'appuStones', price: 180, filterCss: 'saturate(1.16) brightness(1.06) contrast(1.04)' },
        { id: 'sakura_default', charId: 'sakura', name: '奶油針織學院（預設）', nameI18n: { en: 'Cream Knit Academy (Default)', ja: 'クリームニット（標準）' }, badge: '預設', badgeI18n: { en: 'Default', ja: '標準' }, currency: 'coins', price: 0, filterCss: '' },
        { id: 'sakura_cafe', charId: 'sakura', name: '午後咖啡廳洋裝', nameI18n: { en: 'Afternoon Café Dress', ja: '午後のカフェドレス' }, badge: '金幣造型', badgeI18n: { en: 'Coin Outfit', ja: 'コイン衣装' }, currency: 'coins', price: 650, filterCss: 'sepia(0.14) saturate(1.12)' },
        { id: 'sakura_moonlight', charId: 'sakura', name: '月影櫻華晚禮服（限定）', nameI18n: { en: 'Moonlit Sakura Gown (Limited)', ja: '月影桜華ドレス（限定）' }, badge: '亞普石限定', badgeI18n: { en: 'Appu Exclusive', ja: 'アップ石限定' }, currency: 'appuStones', price: 220, filterCss: 'hue-rotate(14deg) saturate(1.15)' },
        { id: 'soma_default', charId: 'soma', name: '簡約深藍西裝（預設）', nameI18n: { en: 'Minimal Navy Suit (Default)', ja: 'ネイビースーツ（標準）' }, badge: '預設', badgeI18n: { en: 'Default', ja: '標準' }, currency: 'coins', price: 0, filterCss: '' },
        { id: 'soma_street', charId: 'soma', name: '東京街頭連帽風', nameI18n: { en: 'Tokyo Street Hoodie', ja: '東京ストリートパーカー' }, badge: '金幣造型', badgeI18n: { en: 'Coin Outfit', ja: 'コイン衣装' }, currency: 'coins', price: 650, filterCss: 'contrast(1.06) saturate(1.15)' },
        { id: 'soma_prince', charId: 'soma', name: '星海騎士禮服（限定）', nameI18n: { en: 'Starlight Knight Formal (Limited)', ja: '星海騎士の礼服（限定）' }, badge: '亞普石限定', badgeI18n: { en: 'Appu Exclusive', ja: 'アップ石限定' }, currency: 'appuStones', price: 220, filterCss: 'brightness(1.04) saturate(1.18) hue-rotate(-8deg)' }
    ];

    function defaultState() {
        return {
            mode: 'partner',
            activeCharacterId: 'fox_pet',
            guideVoiceLang: 'zh',
            affectionPoints: 120,
            isAngry: false,
            angryReason: '',
            pinnedLine: '',
            pinnedSource: '',
            pinnedNotifId: '',
            pinnedCharId: '',
            pinnedAt: 0,
            ownedOutfits: ['kohaku_default', 'sakura_default', 'soma_default'],
            equippedOutfits: {
                kohaku: 'kohaku_default',
                sakura: 'sakura_default',
                soma: 'soma_default'
            },
            custom: {
                enabled: false,
                name: '我的專屬夥伴',
                gender: 'female',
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
            if (!global.userData) return false;
            if (global.userData.isAdmin) return true;
            return String(global.userData.email || '').trim().toLowerCase() === 'tomlin980415@gmail.com';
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
            const merged = {
                ...def,
                ...parsed,
                equippedOutfits: { ...def.equippedOutfits, ...(parsed.equippedOutfits || {}) },
                custom: { ...def.custom, ...(parsed.custom || {}) }
            };
            // v16.2：統一取消寵物模式分類，舊資料 mode='pet' 無縫轉為選擇狐安夥伴
            if (merged.mode === 'pet') {
                merged.mode = 'partner';
                merged.activeCharacterId = 'fox_pet';
            }
            if (!merged.activeCharacterId) merged.activeCharacterId = 'fox_pet';
            // 遷移舊版自訂名稱「我的專屬伴侶」為「我的專屬夥伴」
            const oldCustomName = String(merged.custom && merged.custom.name || '').trim();
            if (!oldCustomName || oldCustomName === '我的專屬伴侶' || oldCustomName === '我的专属伴侣' || oldCustomName === '我的專屬AI伴侶') {
                merged.custom.name = '我的專屬夥伴';
            }
            return merged;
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
        const admin = raw.id === 'kohaku' && isAdminUser();
        const i18nLines = admin
            ? ((lang !== 'zh-TW' && raw.adminLinesI18n && raw.adminLinesI18n[lang]) || raw.adminLines)
            : (raw.linesI18n && raw.linesI18n[lang]);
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

    function getCustomGenderLines(gender, personality) {
        const lang = getUiLang();
        const isMale = gender === 'male';
        const isNeutral = gender === 'neutral';
        if (lang === 'en') {
            return isMale
                ? {
                    greet: [
                        'Hey, came just for you. Sit closer and let’s go through today’s words together.',
                        'Whenever you’re tired, lean on me — just promise you’ll stay right beside me tonight.'
                    ],
                    angry: ['Why did you leave me waiting yesterday? Catch up right now before I tease you double!'],
                    poke: ['Careful poking me like that — you might make me forget the flashcards and focus only on you.']
                }
                : {
                    greet: [
                        isNeutral ? 'Glad you’re here… I was secretly hoping we’d spend this quiet study time together.' : 'You’re finally here… stay right beside me while we review today’s deck, okay?',
                        'Just seeing you log in already makes my heart feel warmer.'
                    ],
                    angry: ['I waited all night for you yesterday… make it up to me by staying close right now!'],
                    poke: ['Hey… leaning in that close is unfair, my heart beats faster every time you tap me!']
                };
        }
        if (lang === 'ja') {
            return isMale
                ? {
                    greet: [
                        'やっと来たな、ずっとお前のこと待ってた。もっと近くで一緒に単語やろうぜ？',
                        '疲れたらいつでも俺に頼れよ…ほら、もう少しこっちに来いよ。'
                    ],
                    angry: ['昨日どうして会いに来なかったんだよ…寂しかったんだから、今すぐ埋め合わせしろよな。'],
                    poke: ['そんなに触られたら、単語どころじゃなくなるだろ…責任とれよな？']
                }
                : {
                    greet: [
                        'おかえり…ずっとあなたが来るの待ってたんだ。もう少し近くに座ってもいい？',
                        'こうして隣で一緒に頑張れる時間が、いちばん好きだよ。'
                    ],
                    angry: ['昨日は一晩中待ってたんだよ…今すぐ隣で仲直りしてよね。'],
                    poke: ['んっ…急にそんなに近づかれたら、照れて勉強に集中できないよ…！']
                };
        }
        return isMale
            ? {
                greet: [
                    '終於來了？我在這等你好久了…靠過來一點，今天的單字讓我陪你一起唸。',
                    personality === 'energetic' ? '別躲那麼遠嘛，靠近我一點背單字才不會打瞌睡喔！' : '看著你認真起來的樣子其實蠻犯規的…好了，把心收回來一起刷完這輪吧。'
                ],
                angry: ['昨天不告而別讓我乾等一整晚…今天乖乖黏在我身邊把進度補完才放過你。'],
                poke: ['這樣一直碰我，是想讓我專心看你還是專心看單字卡？…真拿你沒辦法。']
            }
            : {
                greet: [
                    isNeutral ? '你終於上線啦…剛才一直悄悄在等你，靠近一點一起複習好嗎？' : '你終於來啦…剛才還一直在偷偷想你，再靠過來一點點陪我背單字吧？',
                    personality === 'energetic' ? '嘿嘿，今天也只准你看著我跟字卡喔，別被其他事情拐走啦！' : '不管再忙，只要能像這樣只跟你兩個人一起複習就覺得心跳好快…'
                ],
                angry: ['真是的…昨天怎麼一整晚都沒來見我？現在如果不靠近一點哄我就不理你了喔！'],
                poke: ['咦、不要突然靠那麼近逗我啦…人家臉要紅起來了，快看字卡啦！']
            };
    }

    function getEffectiveChar() {
        if (state.activeCharacterId === 'fox_pet') return localizeChar(CHARACTERS.fox_pet);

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
                    shortName: (slot.name || tr('夥伴', 'Partner', '相棒')).slice(0, 10),
                    role: slot.role || tr('私人角色槽', 'Private Slot', 'プライベート枠'),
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
            const cGender = state.custom.gender || 'female';
            const cPers = state.custom.personality || 'gentle';
            const baseLines = getCustomGenderLines(cGender, cPers);
            const fallbackHappy = cGender === 'male' ? 'images/companions/soma_happy.png' : 'images/companions/sakura_happy.png';
            const fallbackAngry = cGender === 'male' ? 'images/companions/soma_angry.png' : 'images/companions/sakura_angry.png';
            const rawCustomName = state.custom.name || '';
            const customDisplayName = (rawCustomName && rawCustomName !== '我的專屬夥伴' && rawCustomName !== '我的專屬伴侶' && rawCustomName !== '我的专属伴侣')
                ? rawCustomName
                : tr('我的專屬夥伴', 'My Custom Companion', 'マイパートナー');
            return {
                id: 'custom',
                name: customDisplayName,
                shortName: customDisplayName.slice(0, 10),
                role: tr('自訂專屬夥伴', 'Custom Partner', 'カスタム相棒'),
                gender: cGender,
                voiceProfile: cGender === 'male' ? 'soma' : (cPers === 'energetic' ? 'kohaku' : 'sakura'),
                personality: cPers,
                avatars: {
                    happy: mediaCache.get(state.custom.happyImageKey) || fallbackHappy,
                    angry: mediaCache.get(state.custom.angryImageKey) || mediaCache.get(state.custom.happyImageKey) || fallbackAngry
                },
                lines: baseLines
            };
        }
        return localizeChar(CHARACTERS[state.activeCharacterId] || CHARACTERS.fox_pet);
    }

    function getActiveAvatarUrl() {
        const ch = getEffectiveChar();
        return state.isAngry ? ch.avatars.angry : ch.avatars.happy;
    }

    function getGuideAvatarUrl() {
        return state.isAngry ? CHARACTERS.fox_pet.avatars.angry : CHARACTERS.fox_pet.avatars.happy;
    }

    function getNotificationCharacterName() {
        return getEffectiveChar().shortName;
    }

    function getActiveCharacterName() {
        return getEffectiveChar().shortName;
    }

    function setPinnedLine(text, source = 'interaction', meta = {}) {
        const clean = String(text || '').trim();
        if (!clean) return;
        const curCharId = String(state.activeCharacterId || 'fox_pet');
        state.pinnedLine = clean;
        state.pinnedSource = String(source || 'interaction');
        state.pinnedCharId = meta.global ? '' : (meta.charId || curCharId);
        if (meta.notifId) state.pinnedNotifId = String(meta.notifId);
        state.pinnedAt = Date.now();
        try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (_) {}
        scheduleIosEcosystemSync();
        scheduleDesktopPetSync();
        if (global.LZHKohakuStage && typeof global.LZHKohakuStage.syncPinnedLine === 'function') {
            global.LZHKohakuStage.syncPinnedLine(clean, state.pinnedSource);
        }
    }

    function getPinnedLine() {
        const clean = String(state.pinnedLine || '').trim();
        if (!clean) return '';
        // 通知／優先插播跨角色持續保留顯示；角色互動台詞僅在同角色時保留
        if (state.pinnedSource === 'notification' || state.pinnedSource === 'priority_broadcast') {
            return clean;
        }
        const curCharId = String(state.activeCharacterId || 'fox_pet');
        if (!state.pinnedCharId || state.pinnedCharId === curCharId) {
            return clean;
        }
        return '';
    }

    function getActiveOutfitFilterCss() {
        const id = state.activeCharacterId;
        const eq = state.equippedOutfits[id];
        const o = OUTFITS.find((x) => x.id === eq);
        return (o && o.filterCss) || '';
    }

    function getHomeGreeting(reviews, target, dueCount) {
        // v16.2：只要有彈出通知、優先插播或最近互動句子，就持續顯示該句話，不跳回「還剩多少單字」
        const pinned = getPinnedLine();
        if (pinned) return pinned;
        const ch = getEffectiveChar();
        if (state.isAngry) {
            return ch.lines.angry[0];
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
        // v15.4.3：夥伴與嚮導全面採用純文字氣泡互動（暫停人機語音；單字卡英文／日文發音維持開啟）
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
        const ch = getEffectiveChar();
        const cid = String(ch.id || state.activeCharacterId || 'fox_pet');
        const androidLargeMap = {
            fox_pet: 'companion_fox_pet',
            kohaku: 'companion_kohaku',
            sakura: 'companion_sakura',
            soma: 'companion_soma'
        };
        return {
            characterId: cid,
            characterName: ch.shortName,
            iconUrl: getActiveAvatarUrl(),
            androidLargeIcon: androidLargeMap[cid] || 'companion_fox_pet',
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
            const resolvedCharId = String(state.activeCharacterId || 'fox_pet');
            const isCustomSlot = resolvedCharId === 'custom' || resolvedCharId.startsWith('priv_');
            if (isCustomSlot) {
                await warmCustomMedia().catch(() => {});
            }
            const avatarUrl = getActiveAvatarUrl();
            const activeMediaKey = getActiveCustomMediaKey();
            const avatarBase64 = isCustomSlot ? await avatarToBase64Cached(avatarUrl, activeMediaKey) : '';
            let todayNotif = null;
            try {
                if (global.LZHKohakuNotifications && typeof global.LZHKohakuNotifications.getTodayPhrase === 'function') {
                    todayNotif = await global.LZHKohakuNotifications.getTodayPhrase();
                }
            } catch (_) {}
            const pinned = getPinnedLine();
            const notifLine = todayNotif && todayNotif.body
                ? (todayNotif.title ? `${todayNotif.title}：${todayNotif.body}` : todayNotif.body)
                : '';
            global.LZHDesktopWidget.syncCompanion({
                characterId: resolvedCharId,
                companionName: getActiveCharacterName(),
                mode: 'partner',
                isAngry: Boolean(state.isAngry),
                avatarBase64,
                todayNotification: pinned || notifLine,
                isPriority: Boolean(todayNotif && todayNotif.isPriority),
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
     * 完整橋接 iOS 主畫面互動夥伴小工具、鎖屏小工具、夥伴動態島與原生排程通知 (v15.8.1 防遞迴＋單飛節流版)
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

            const resolvedCharId = String(state.activeCharacterId || 'fox_pet');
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

            const pinnedLine = getPinnedLine();
            const payload = {
                characterId: resolvedCharId,
                companionName: getActiveCharacterName(),
                mode: 'partner',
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
                greeting: pinnedLine || getHomeGreeting(todayReviews, targetReviews, dueCount),
                hasPinnedGreeting: Boolean(pinnedLine),
                pinnedAt: Number(state.pinnedAt || 0),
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
                let dailyItemsPayload = [];
                try {
                    if (global.LZHKohakuNotifications && typeof global.LZHKohakuNotifications.getDailySchedule === 'function') {
                        const sched = await global.LZHKohakuNotifications.getDailySchedule(14);
                        dailyItemsPayload = sched.map((it) => {
                            const [yy, mm, dd] = String(it.date || '').split('-').map((n) => Number(n));
                            return {
                                year: yy || new Date().getFullYear(),
                                month: mm || (new Date().getMonth() + 1),
                                day: dd || new Date().getDate(),
                                title: it.title || tr(`${name}提醒你背單字囉！`, `${name} reminds you to study!`, `${name}からの単語リマインダー！`),
                                body: it.body || ''
                            };
                        });
                    }
                } catch (_) {}
                const firstDaily = dailyItemsPayload[0] || null;
                plugin.scheduleCompanionNotifications({
                    enabled: gami.goals.reminderEnabled !== false,
                    hour: Number(gami.goals.reminderHour) || 20,
                    minute: 0,
                    companionName: name,
                    goalDone: todayReviews >= targetReviews,
                    title: (firstDaily && firstDaily.title) || tr(`${name}提醒你背單字囉！`, `${name} reminds you to study!`, `${name}からの単語リマインダー！`),
                    body: (firstDaily && firstDaily.body) || tr(
                        `今天已完成 ${todayReviews}/${targetReviews} 張，回來維持連勝吧！`,
                        `Progress ${todayReviews}/${targetReviews} today. Keep your streak alive!`,
                        `今日は ${todayReviews}/${targetReviews} 枚達成。連続記録を守ろう！`
                    ),
                    lateTitle: tr(`${name}快生氣囉`, `${name} is about to pout`, `${name}がぷんぷんしてるよ`),
                    lateBody: tr(
                        '快過午夜了！趕快補完今日單字目標保護連勝吧～',
                        'Almost midnight! Finish today’s goal to save your streak!',
                        'もうすぐ日付が変わるよ！今のうちに目標を達成しよう！'
                    ),
                    dailyItems: dailyItemsPayload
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
                    global.showToast(tr('🏝️ 已啟動夥伴動態島常駐進度條！', '🏝️ Companion Dynamic Island enabled!', '🏝️ パートナーのDynamic Islandを開始しました！'), 'success');
                }
            } else if (!next && typeof plugin.stopCompanionLiveActivity === 'function') {
                await plugin.stopCompanionLiveActivity().catch(() => {});
                if (typeof global.showToast === 'function') {
                    global.showToast(tr('已關閉夥伴動態島常駐顯示', 'Companion Dynamic Island stopped', 'パートナーのDynamic Islandを停止しました'), 'info');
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
            const msg = o.currency === 'appuStones'
                ? tr(`亞普石不足（需要 ${o.price} 亞普石，此為實名儲值限定造型）`, `Not enough Appu Stones (need ${o.price})`, `アップ石不足（必要：${o.price}）`)
                : tr(`金幣不足（需要 ${o.price} 金幣，刷單字或解每日委託即可獲得）`, `Not enough Coins (need ${o.price}; earn from reviews & commissions)`, `コイン不足（必要：${o.price}・復習や依頼で獲得）`);
            if (typeof global.showToast === 'function') global.showToast(msg, 'warning');
            return;
        }
        state.ownedOutfits.push(outfitId);
        state.equippedOutfits[o.charId] = outfitId;
        saveState();
        if (typeof global.showToast === 'function') {
            global.showToast(tr(`已解鎖並穿戴「${o.name}」`, `Unlocked & equipped "${o.name}"`, `「${o.name}」を解放して着替えました`), 'success');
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
                   尚未建立私人自訂角色槽。點擊下方表單即可建立無上限本機私人角色（僅儲存於管理員此裝置本機，同步顯示於首頁與 iOS 夥伴小工具）。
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
                        ${editing ? '儲存變更並套用' : '建立並立即套用為目前夥伴'}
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
            const cards = ['fox_pet', 'kohaku', 'sakura', 'soma', 'custom'].map((cid) => {
                const isCustom = cid === 'custom';
                const cGender = state.custom.gender || 'female';
                const fallbackCustomImg = cGender === 'male' ? 'images/companions/soma_happy.png' : 'images/companions/sakura_happy.png';
                const rawCName = state.custom.name || '';
                const cDisplayName = (rawCName && rawCName !== '我的專屬夥伴' && rawCName !== '我的專屬伴侶' && rawCName !== '我的专属伴侣') ? rawCName : tr('自訂專屬夥伴', 'Custom Companion', 'カスタムパートナー');
                const item = isCustom ? {
                    id: 'custom',
                    name: cDisplayName,
                    role: tr('自訂立繪 / Live2D', 'Custom Art / Live2D', 'カスタム画像 / Live2D'),
                    desc: tr('上傳圖片或 Live2D，設定性別與台詞打造專屬夥伴。', 'Upload art or Live2D with custom gender & lines.', '画像やLive2D、性別を設定して自分だけの相棒を作成。'),
                    avatars: { happy: getPortraitThumbUrl(state.custom.happyImageKey, fallbackCustomImg) }
                } : localizeChar(CHARACTERS[cid]);
                const isActive = state.activeCharacterId === cid;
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
                    <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                        <span class="w-7 h-7 rounded-xl bg-black/[0.06] dark:bg-white/[0.1] text-slate-900 dark:text-white flex items-center justify-center shrink-0">
                            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                        </span>
                        <span>${tr('選擇任一夥伴後，首頁互動、每日推播通知、iOS 小工具與電腦桌寵將全面同步該夥伴的專屬台詞與頭像。', 'Selecting any partner syncs their unique dialogue, avatar, daily reminders, widgets, and desktop companion.', 'パートナーを選ぶとホーム・通知・ウィジェット・PC相棒の台詞とアイコンがすべて同期されます。')}</span>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${cards}</div>
                </div>
            `;
        } else if (activeTab === 'wardrobe') {
            const targetChar = CHARACTERS[state.activeCharacterId] && state.activeCharacterId !== 'fox_pet' ? state.activeCharacterId : 'kohaku';
            const list = OUTFITS.filter((o) => o.charId === targetChar);
            tabBody = `
                <div class="space-y-3">
                    <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                        <span>${tr('金幣可購買日常造型；亞普石用於儲值限定禮裝', 'Coins unlock daily outfits; Appu Stones unlock exclusive outfits', 'コインで通常衣装、アップ石で限定衣装を解放')}</span>
                        <span class="font-bold text-slate-800 dark:text-slate-100">${tr('金幣', 'Coins', 'コイン')} ${wallet.coins} · ${tr('亞普石', 'Appu', 'アップ石')} ${wallet.appuStones || 0}</span>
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
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${o.currency === 'appuStones' ? 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300' : 'bg-amber-500/12 text-amber-600 dark:text-amber-300'}">${escapeHtml(o.badge)}</span>
                                    <button type="button" data-outfit-btn="${o.id}" class="w-full py-1.5 rounded-xl text-xs font-bold cursor-pointer ${equipped ? 'bg-[#007AFF] text-white' : (owned ? 'bg-slate-100 dark:bg-[#2C2C2E] text-slate-800 dark:text-white' : 'apple-btn-primary')}">
                                        ${equipped ? tr('穿戴中', 'Equipped', '装備中') : (owned ? tr('換上', 'Equip', '着替える') : (o.currency === 'appuStones' ? `${o.price} ${tr('亞普石', 'Appu', 'アップ石')}` : `${o.price} ${tr('金幣', 'Coins', 'コイン')}`))}
                                    </button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        } else if (activeTab === 'custom') {
            const curGender = state.custom.gender || 'female';
            tabBody = `
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 space-y-4">
                    <div>
                        <h4 class="text-sm font-bold text-slate-900 dark:text-white">${tr('自訂專屬夥伴 / 桌寵（養自己的角色）', 'Custom Partner / Desktop Pet', 'オリジナル相棒・ペット作成')}</h4>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${tr('上傳喜歡的圖片（PNG / GIF / WebP）或匯入 Live2D 模型，設定性別後會同步切換預設聲線與曖昧互動台詞！', 'Upload images or Live2D and choose gender to tailor default voice profile and partner dialogue!', 'お気に入りの画像やLive2Dをアップロードし、性別に合わせて声質と台詞を設定！')}</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label class="space-y-1 text-xs font-semibold">
                            <span>${tr('角色名稱', 'Name', '名前')}</span>
                            <input id="lzhCustomName" type="text" value="${escapeHtml(state.custom.name || '')}" maxlength="20" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                        </label>
                        <label class="space-y-1 text-xs font-semibold">
                            <span>${tr('夥伴性別', 'Gender', '性別')}</span>
                            <select id="lzhCustomGender" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                                <option value="female" ${curGender === 'female' ? 'selected' : ''}>${tr('女性', 'Female', '女性')}</option>
                                <option value="male" ${curGender === 'male' ? 'selected' : ''}>${tr('男性', 'Male', '男性')}</option>
                                <option value="neutral" ${curGender === 'neutral' ? 'selected' : ''}>${tr('中性', 'Neutral', '中性')}</option>
                            </select>
                        </label>
                        <label class="space-y-1 text-xs font-semibold">
                            <span>${tr('性格台詞風格', 'Personality', '性格スタイル')}</span>
                            <select id="lzhCustomPers" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-slate-700 text-sm">
                                <option value="gentle" ${state.custom.personality === 'gentle' ? 'selected' : ''}>${tr('溫柔心動', 'Sweet & Affectionate', 'やさしい・甘め')}</option>
                                <option value="energetic" ${state.custom.personality === 'energetic' ? 'selected' : ''}>${tr('元氣親暱', 'Lively & Playful', '元気・親密')}</option>
                            </select>
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-[#007AFF] transition space-y-1">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">${tr('上傳開心／一般立繪', 'Upload Happy Portrait', '通常・笑顔イラスト')}</div>
                            <div class="text-[11px] text-slate-400">PNG / GIF / WebP</div>
                            <input id="lzhUploadHappy" type="file" accept="image/*" class="hidden">
                        </label>
                        <label class="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-center cursor-pointer hover:border-rose-400 transition space-y-1">
                            <div class="text-xs font-bold text-slate-800 dark:text-white">${tr('上傳生氣表情立繪', 'Upload Pouting Portrait', '怒り・拗ねイラスト')}</div>
                            <div class="text-[11px] text-slate-400">${tr('未達每日目標時切換顯示', 'Shown when daily goal is missed', '目標未達成時に切替表示')}</div>
                            <input id="lzhUploadAngry" type="file" accept="image/*" class="hidden">
                        </label>
                    </div>
                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] space-y-2">
                        <div class="text-xs font-bold text-slate-800 dark:text-white">${tr('Live2D 模型支援（選用）', 'Live2D Model URL (Optional)', 'Live2DモデルURL（任意）')}</div>
                        <input id="lzhLive2dUrl" type="text" value="${escapeHtml(state.custom.live2dModelUrl || '')}" placeholder="https://.../model.model3.json" class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-slate-700 text-xs font-mono">
                    </div>
                    <button type="button" id="lzhSaveCustomCharBtn" class="w-full py-2.5 rounded-xl apple-btn-primary text-sm cursor-pointer">${tr('套用為目前夥伴與桌寵形象', 'Apply as Active Partner', '現在のパートナーに設定')}</button>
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
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('iOS 完整夥伴生態連動', 'Full iOS Partner Ecosystem', 'iOS フルエコシステム連携')}</div>
                            <div class="text-xs text-slate-500 dark:text-slate-400">${tr('桌面互動養夥伴小工具 · 夥伴動態島 · iOS 18 控制中心 · 捷徑與原生通知', 'Interactive Home Widget · Dynamic Island · Control Center · Siri & Notifications', 'インタラクティブウィジェット・Dynamic Island・コントロールセンター・Siri連携')}</div>
                        </div>
                    </div>

                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-[#2C2C2E] flex items-center justify-between gap-3">
                        <div>
                            <div class="text-xs font-bold text-slate-900 dark:text-white">${tr('常駐夥伴動態島（Live Activity）', 'Persistent Partner Dynamic Island', 'パートナー Dynamic Island 常駐')}</div>
                            <div class="text-[11px] text-slate-500 dark:text-slate-400">${tr('鎖屏與動態島即時顯示今日目標進度、好感度與一鍵摸頭互動', 'Live goal bar, affection level & interactive pat right in Dynamic Island', 'ロック画面やDynamic Islandに進捗・好感度・なでるボタンを常時表示')}</div>
                        </div>
                        <button type="button" id="lzhToggleIosLaBtn" class="px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${laEnabled ? 'bg-emerald-500 text-white' : 'bg-[#007AFF] text-white'}">
                            ${laEnabled ? tr('運作中（關閉）', 'Active (Stop)', '実行中（停止）') : tr('立即開啟', 'Enable Now', '今すぐ開始')}
                        </button>
                    </div>

                    <div class="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>${tr('主畫面＆鎖屏互動夥伴小工具（LzhCompanionWidget）', 'Home & Lock Screen Interactive Partner Widget', 'ホーム＆ロック画面ウィジェット')}</strong>：${tr(`長按 iPhone 桌面新增「LZHCard 專屬夥伴小工具」（小／中／大），直接把 ${ch.shortName} 養在桌面上，免開 App 直接點「摸頭」加好感！`, `Add "LZHCard Partner Widget" (Small/Medium/Large) to raise ${ch.shortName} on your Home Screen and pat them directly!`, `ホーム画面にウィジェットを追加して${ch.shortName}を育て、直接なでて好感度UP！`)}
                        </div>
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>${tr('iOS 18 控制中心＆動作按鈕快捷鍵', 'iOS 18 Control Center & Action Button', 'コントロールセンター＆アクションボタン')}</strong>：${tr('下拉控制中心加入「LZHCard 開始複習」或「夥伴對話」，一鍵直達。', 'Add LZHCard Review or Partner Chat to Control Center or Action Button.', 'コントロールセンターからワンタップで復習やパートナー会話へ。')}
                        </div>
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-[#2C2C2E]">
                            <strong>${tr('Siri 語音＆捷徑自動化', 'Siri & Shortcuts', 'Siri＆ショートカット')}</strong>：${tr('支援「嘿 Siri，問問 LZHCard 夥伴今天目標」「打開 LZHCard 夥伴」「用 LZHCard 情境對話」。', 'Supports "Ask LZHCard partner progress", "Open LZHCard partner", and "Start dialogue".', 'Siriで目標確認・パートナー呼び出し・会話開始に対応。')}
                        </div>
                    </div>

                    <div class="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold text-center">
                        ${tr('已啟用全自動背景同步：刷單字、換角或返回主畫面時立即更新全部小工具與通知排程', 'Auto-sync active: widgets, avatars & notifications refresh instantly on every change', '自動同期有効：学習やキャラ変更時に全ウィジェットを即時更新')}
                    </div>
                </div>
            `;
        }

        const tabs = [
            { id: 'select', label: tr('切換夥伴', 'Partners', 'キャラ切替') },
            { id: 'wardrobe', label: tr('造型衣櫥', 'Wardrobe', '衣装') },
            { id: 'custom', label: tr('自訂上傳', 'Custom', 'カスタム') }
        ];
        if (onIos) tabs.push({ id: 'ios', label: tr('iOS 連動', 'iOS Sync', 'iOS連携') });
        if (admin) tabs.push({ id: 'admin_private', label: tr('私人槽', 'Private Slot', '個人枠') });

        host.innerHTML = `
            <div class="space-y-4">
                <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row items-center gap-5">
                    <div class="relative shrink-0">
                        <img id="lzhCompanionStageImg" src="${getActiveAvatarUrl()}" onerror="this.src='images/logo-fox.svg'"
                            style="filter:${filterCss}; animation: lzhBreathe 3.2s ease-in-out infinite;"
                            class="w-36 h-36 rounded-3xl object-cover bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200/80 dark:border-slate-700 shadow-sm cursor-pointer hover:scale-105 transition-transform"
                            title="${tr('點擊互動', 'Tap to interact', 'タップしてふれあう')}">
                        <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-xs whitespace-nowrap ${state.isAngry ? 'bg-rose-500 text-white' : 'bg-[#007AFF] text-white'}">
                            ${state.isAngry ? tr('生氣中', 'Pouting', 'ぷんぷん') : `${tr('好感', 'Bond', '好感')} Lv.${aff.level}`}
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
                            <button type="button" id="lzhCompanionSpeakBtn" class="px-3 py-1.5 rounded-lg bg-[#007AFF]/10 text-[#007AFF] text-xs font-semibold cursor-pointer">${tr('換一句台詞', 'Next Line', '別のセリフ')}</button>
                            <button type="button" onclick="if(window.LZHDialogueMode){ LZHCompanion.close(); LZHDialogueMode.open(); }" class="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-xs font-semibold cursor-pointer">${tr('開始情境對話', 'Dialogue', '会話モード')}</button>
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
            b.onclick = () => {
                const nextMode = b.getAttribute('data-set-mode');
                state.mode = nextMode;
                if (nextMode === 'pet') {
                    state.activeCharacterId = 'fox_pet';
                } else if (!state.activeCharacterId || state.activeCharacterId === 'fox_pet') {
                    state.activeCharacterId = 'kohaku';
                }
                saveState();
                renderModal();
                speakCue('welcome_01');
            };
        });
        const petPokeBtn = document.getElementById('lzhPetPokeBtn');
        if (petPokeBtn) {
            petPokeBtn.onclick = () => {
                const huan = localizeChar(CHARACTERS.fox_pet);
                const lines = state.isAngry ? huan.lines.angry : huan.lines.poke;
                const line = lines[Math.floor(Math.random() * lines.length)] || huan.lines.greet[0];
                const el = document.getElementById('lzhPetPopupLine');
                if (el) el.textContent = `「${line}」`;
                addAffection(1, true);
                speakCue('poke', line);
            };
        }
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
                const nextId = b.getAttribute('data-pick-char');
                state.mode = 'partner';
                state.activeCharacterId = nextId;
                // 切換夥伴時保留優先插播／推播通知句子；若是舊角色的互動句則改用新角色招呼語
                if (state.pinnedSource !== 'notification' && state.pinnedSource !== 'priority_broadcast') {
                    state.pinnedLine = '';
                    state.pinnedCharId = '';
                }
                saveState();
                renderModal();
                speakCue('welcome_01');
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
                setPinnedLine(line, 'interaction');
                speakCue('poke', line);
            };
        }
        const speakBtn = document.getElementById('lzhCompanionSpeakBtn');
        if (speakBtn) {
            speakBtn.onclick = () => {
                const pool = state.isAngry ? ch.lines.angry : [...(ch.lines.greet || []), ...(ch.lines.poke || [])];
                const nextLine = pool[Math.floor(Math.random() * pool.length)] || ch.lines.greet[0];
                setPinnedLine(nextLine, 'interaction');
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
                state.custom.name = String(document.getElementById('lzhCustomName')?.value || '').trim() || tr('我的專屬夥伴', 'My Custom Partner', 'マイパートナー');
                state.custom.gender = document.getElementById('lzhCustomGender')?.value || 'female';
                state.custom.personality = document.getElementById('lzhCustomPers')?.value || 'gentle';
                state.custom.live2dModelUrl = String(document.getElementById('lzhLive2dUrl')?.value || '').trim();
                state.custom.enabled = true;
                state.mode = 'partner';
                state.activeCharacterId = 'custom';
                saveState();
                if (typeof global.showToast === 'function') global.showToast(tr(`已啟用自訂夥伴「${state.custom.name}」`, `Activated custom partner "${state.custom.name}"`, `「${state.custom.name}」を有効にしました`), 'success');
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
        getNotificationCharacterName,
        getNotificationIconInfo,
        getEffectiveChar,
        getHomeGreeting,
        setPinnedLine,
        getPinnedLine,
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

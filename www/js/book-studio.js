/**
 * LZHCard v16.3.0 — 類 Canva 獨立全螢幕書籍創作工作室 (js/book-studio.js)
 *
 * 完整創作工具：
 * - 多頁畫布工作區（最多 120 頁，含封面／內頁／封底增刪、複製與頁序調整）
 * - 8 款一鍵套用專業版型範本（封面、圖文、雙欄筆記、單字重點、全版插畫等）
 * - 自由圖層排版引擎：拖曳移動、四角縮放、旋轉手把、置中與邊界磁吸參考線、圖層上下移、鎖定、複製、30 步 Undo/Redo
 * - 插圖自動壓縮轉 WebP（≤ 1.2 MB）並支援雲端媒體資產上傳與離線降級
 * - 內建 HTML5 Canvas 手繪插畫畫筆（鋼筆／麥克筆／螢光筆／橡皮擦、粗細與色票、筆畫復原、完整支援滑鼠與觸控／手寫筆）
 * - 6 種紙張材質、4 種字體風格、LZHCard 專屬單字卡高亮區塊
 * - 自動草稿存檔（本機＋雲端）與「已上架書籍重新編輯更新」（不重複收版費）
 * - 繁中／英／日三語、Apple HIG 極簡風格、零 Emoji
 */
(function (global) {
    'use strict';

    const STUDIO_MODAL_ID = 'lzhBookStudioFullscreenModal';
    const LOCAL_DRAFTS_KEY = 'lzh_library_studio_drafts_v2';
    const MAX_PAGES = 120;
    const MAX_IMAGE_BYTES = Math.round(1.2 * 1024 * 1024); // 1.2 MB
    const PUBLISH_FEE_COINS = 100;
    const MIN_PRICE_COINS = 10;
    const MAX_PRICE_COINS = 5000;
    const MAX_HISTORY = 30;

    const SVG = {
        back: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
        undo: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
        redo: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>',
        eye: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
        layout: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>',
        type: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
        image: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
        brush: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m14.622 17.897-10.68-2.913"/><path d="M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z"/><path d="M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15"/></svg>',
        shapes: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1.5"/><circle cx="17" cy="7" r="4"/><path d="M13 21h8l-4-8z"/><rect x="3" y="14" width="8" height="7" rx="1.5"/></svg>',
        paper: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
        plus: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
        copy: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        trash: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
        lock: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
        unlock: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
        close: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        folder: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
        check: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        chevL: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>',
        chevR: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="9 18 15 12 9 6"/></svg>',
        up: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="18 15 12 9 6 15"/></svg>',
        down: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>',
        rotate: '<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><polyline points="21 3 21 8 16 8"/></svg>'
    };

    const DRAW_COLORS = ['#1C1917', '#007AFF', '#DC2626', '#059669', '#D97706', '#7C3AED', '#EC4899', '#FFFFFF'];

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

    function uid(prefix = 'el') {
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }

    function toast(msg, type = 'info') {
        if (typeof global.showToast === 'function') global.showToast(msg, type);
    }

    function getApiBase() {
        return (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE)
            ? global.LZH_API_BASE.replace(/\/+$/, '')
            : 'https://lzhcard-server.tailee5605.ts.net';
    }

    async function apiFetch(path, options = {}) {
        let token = '';
        try {
            if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
                token = await firebase.auth().currentUser.getIdToken(false);
            }
        } catch (_) {}
        if (!token && global.LzhApi && typeof global.LzhApi.getAccessToken === 'function') {
            token = global.LzhApi.getAccessToken() || '';
        }
        const headers = { ...(options.headers || {}) };
        if (token) headers.Authorization = `Bearer ${token}`;
        if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), Number(options.timeoutMs) || 12000) : null;
        try {
            const resp = await fetch(`${getApiBase()}${path}`, {
                method: options.method || 'GET',
                headers,
                body: options.body ? JSON.stringify(options.body) : undefined,
                signal: controller ? controller.signal : undefined
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok || data.ok === false) throw new Error(data.error || `HTTP ${resp.status}`);
            return data;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    // ===== 前端圖片自動壓縮為 WebP ≤ 1.2MB =====
    async function compressImageFileToWebP(file) {
        const imgUrl = URL.createObjectURL(file);
        try {
            const img = await new Promise((resolve, reject) => {
                const i = new Image();
                i.onload = () => resolve(i);
                i.onerror = () => reject(new Error(tr('圖片讀取失敗', 'Failed to decode image', '画像の読み込みに失敗しました')));
                i.src = imgUrl;
            });
            const maxDim = 1600;
            let w = img.naturalWidth || img.width || 800;
            let h = img.naturalHeight || img.height || 800;
            if (w > maxDim || h > maxDim) {
                const ratio = Math.min(maxDim / w, maxDim / h);
                w = Math.max(1, Math.round(w * ratio));
                h = Math.max(1, Math.round(h * ratio));
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);

            let dataUrl = '';
            const qualities = [0.88, 0.78, 0.68, 0.56, 0.45];
            for (const q of qualities) {
                dataUrl = canvas.toDataURL('image/webp', q);
                if (!dataUrl.startsWith('data:image/webp')) {
                    dataUrl = canvas.toDataURL('image/jpeg', q);
                }
                const estBytes = Math.ceil((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
                if (estBytes <= MAX_IMAGE_BYTES) break;
            }
            return { dataUrl, width: w, height: h };
        } finally {
            URL.revokeObjectURL(imgUrl);
        }
    }

    async function uploadCompressedMediaOrFallback(dataUrl, filename = 'illust.webp') {
        try {
            const res = await apiFetch('/v1/library/media', {
                method: 'POST',
                body: { dataUrl, filename },
                timeoutMs: 12000
            });
            if (res && res.url) return res.url;
        } catch (_) {
            // 離線或未啟動後端時安全保留本地壓縮 DataURL
        }
        return dataUrl;
    }

    // ===== 8 款 Canva 專業書籍範本 =====
    function getPageTemplates() {
        return [
            {
                id: 'cover_editorial',
                label: tr('極簡典藏封面', 'Editorial Cover', 'ミニマル表紙'),
                desc: tr('留白書封＋細線框＋書名副標', 'Clean editorial cover', '洗練された表紙'),
                build: (meta) => ({
                    paperStyle: 'pure_white',
                    bgColor: '#1E3A5F',
                    elements: [
                        { id: uid('el'), type: 'shape', shapeKind: 'frame', x: 7, y: 6, w: 86, h: 88, color: 'rgba(255,255,255,0.28)', zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 13, y: 14, w: 74, h: 7, text: meta?.subtitle || tr('冒險者圖書館精選', 'Grand Library Edition', '冒険者図書館セレクション'), fontFamily: 'sans', fontSize: 11, fontWeight: '700', color: '#93C5FD', zIndex: 2 },
                        { id: uid('el'), type: 'text', x: 13, y: 26, w: 74, h: 30, text: meta?.title || tr('我的新書標題', 'Your Book Title', '本のタイトル'), fontFamily: 'serif', fontSize: 28, fontWeight: '800', lineHeight: 1.3, color: '#FFFFFF', zIndex: 3 },
                        { id: uid('el'), type: 'divider', x: 13, y: 64, w: 30, h: 1, color: '#93C5FD', zIndex: 2 },
                        { id: uid('el'), type: 'text', x: 13, y: 78, w: 74, h: 8, text: `${tr('作者', 'Author', '著者')} · ${global.userData?.nickname || tr('旅者', 'Traveler', '旅人')}`, fontFamily: 'sans', fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.88)', zIndex: 3 }
                    ]
                })
            },
            {
                id: 'cover_illustrated',
                label: tr('插畫主題封面', 'Illustrated Cover', 'イラスト表紙'),
                desc: tr('上半部滿版插圖＋下半標題區', 'Top artwork + bottom title', '上部イラスト＋下部タイトル'),
                build: (meta) => ({
                    paperStyle: 'ivory',
                    bgColor: '#FAF7F0',
                    elements: [
                        { id: uid('el'), type: 'image', x: 8, y: 8, w: 84, h: 50, src: '', fit: 'cover', borderRadius: 14, zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 10, y: 63, w: 80, h: 16, text: meta?.title || tr('插畫故事集', 'Illustrated Story', 'イラスト物語'), fontFamily: 'serif', fontSize: 24, fontWeight: '800', textAlign: 'center', color: '#1C1917', zIndex: 2 },
                        { id: uid('el'), type: 'text', x: 14, y: 80, w: 72, h: 9, text: meta?.subtitle || tr('點選上方插圖框換成你的作品', 'Tap image frame above to insert art', '上の枠にイラストを挿入'), fontFamily: 'sans', fontSize: 12, textAlign: 'center', color: '#78716C', zIndex: 2 }
                    ]
                })
            },
            {
                id: 'top_image_story',
                label: tr('上圖下文故事頁', 'Top Art + Story', '上イラスト・下本文'),
                desc: tr('繪本與小說常用配圖版型', 'Picture book layout', '絵本・物語向け'),
                build: () => ({
                    paperStyle: 'ivory',
                    bgColor: '',
                    elements: [
                        { id: uid('el'), type: 'image', x: 8, y: 7, w: 84, h: 40, src: '', fit: 'cover', borderRadius: 12, zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 8, y: 51, w: 84, h: 8, text: tr('章節小標題', 'Chapter Heading', '見出しタイトル'), fontFamily: 'serif', fontSize: 18, fontWeight: '800', color: '#1C1917', zIndex: 2 },
                        { id: uid('el'), type: 'text', x: 8, y: 61, w: 84, h: 31, text: tr('在此撰寫精彩的故事正文，支援中英日混排。讀者在閱讀時點擊英文單字即可即時查詞並收錄進字庫。', 'Write your story paragraph here. Readers can tap any English word to look it up and save to their vocabulary deck.', 'ここに物語の本文を入力します。本文中の英単語は読者がタップして辞書検索できます。'), fontFamily: 'serif', fontSize: 13.5, lineHeight: 1.75, color: '#1C1917', zIndex: 2 }
                    ]
                })
            },
            {
                id: 'split_side',
                label: tr('左圖右文排版', 'Side-by-Side', '左画像・右テキスト'),
                desc: tr('雜誌風對稱圖文介紹', 'Magazine split layout', '雑誌風レイアウト'),
                build: () => ({
                    paperStyle: 'pure_white',
                    bgColor: '',
                    elements: [
                        { id: uid('el'), type: 'text', x: 8, y: 7, w: 84, h: 8, text: tr('主題解析', 'Featured Topic', 'テーマ解説'), fontFamily: 'sans', fontSize: 19, fontWeight: '800', color: '#0F172A', zIndex: 2 },
                        { id: uid('el'), type: 'divider', x: 8, y: 16, w: 22, h: 1, color: '#007AFF', zIndex: 1 },
                        { id: uid('el'), type: 'image', x: 8, y: 20, w: 40, h: 68, src: '', fit: 'cover', borderRadius: 12, zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 52, y: 20, w: 40, h: 46, text: tr('右側自由輸入說明文字、文化背景或文法要點，搭配左側插圖讓學習更直覺生動。', 'Place explanation, grammar notes, or context here alongside your illustration.', '右側に解説やメモを自由に配置できます。'), fontFamily: 'sans', fontSize: 13, lineHeight: 1.7, color: '#334155', zIndex: 2 },
                        { id: uid('el'), type: 'quote', x: 52, y: 69, w: 40, h: 19, text: tr('重點提示：善用語境記憶單字效率加倍。', 'Key takeaway: Context accelerates recall.', 'ポイント：文脈で覚えると定着率が向上します。'), fontSize: 11.5, borderColor: '#007AFF', color: '#1E293B', zIndex: 2 }
                    ]
                })
            },
            {
                id: 'two_col_notes',
                label: tr('雙欄學習筆記', 'Two-Column Notes', '2カラム学習ノート'),
                desc: tr('格線筆記本＋重點框', 'Grid study notebook', '方眼ノート＋要点枠'),
                build: () => ({
                    paperStyle: 'grid',
                    bgColor: '',
                    elements: [
                        { id: uid('el'), type: 'text', x: 8, y: 7, w: 84, h: 8, text: tr('核心重點筆記', 'Core Study Notes', '重要ポイントノート'), fontFamily: 'sans', fontSize: 18, fontWeight: '800', color: '#0F172A', zIndex: 2 },
                        { id: uid('el'), type: 'shape', shapeKind: 'rounded', x: 8, y: 18, w: 40, h: 44, bgColor: 'rgba(255,255,255,0.9)', borderColor: 'rgba(15,23,42,0.1)', borderRadius: 12, zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 11, y: 21, w: 34, h: 38, text: tr('左欄：文法結構與句型拆解\n\n1. 主詞 + 動詞\n2. 關鍵連接詞用法', 'Column A: Grammar & Patterns\n\n1. Subject + Verb\n2. Key connectors', '左欄：文法構造とポイント'), fontFamily: 'sans', fontSize: 12.5, lineHeight: 1.65, color: '#1E293B', zIndex: 2 },
                        { id: uid('el'), type: 'shape', shapeKind: 'rounded', x: 52, y: 18, w: 40, h: 44, bgColor: 'rgba(255,255,255,0.9)', borderColor: 'rgba(15,23,42,0.1)', borderRadius: 12, zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 55, y: 21, w: 34, h: 38, text: tr('右欄：常見陷阱與實戰例句\n\n注意時態一致性與介系詞搭配。', 'Column B: Pitfalls & Examples\n\nWatch out for tense agreement.', '右欄：注意点と例文'), fontFamily: 'sans', fontSize: 12.5, lineHeight: 1.65, color: '#1E293B', zIndex: 2 },
                        { id: uid('el'), type: 'quote', x: 8, y: 67, w: 84, h: 21, text: tr('總結速記：可用上方「手繪」工具直接在筆記旁畫箭頭或重點標記！', 'Tip: Switch to the Draw tool to sketch arrows or diagrams directly onto this page!', 'ヒント：手描きツールで矢印や図解を直接書き込めます！'), fontSize: 12, zIndex: 2 }
                    ]
                })
            },
            {
                id: 'vocab_spotlight',
                label: tr('單字重點卡頁', 'Vocab Spotlight', '単語ピックアップ'),
                desc: tr('3 組互動單字卡＋手寫留白區', '3 interactive vocab cards', '単語カード3枚＋余白'),
                build: () => ({
                    paperStyle: 'dot',
                    bgColor: '',
                    elements: [
                        { id: uid('el'), type: 'text', x: 8, y: 6, w: 84, h: 7, text: tr('本頁必背單字', 'Essential Vocabulary', 'このページの重要単語'), fontFamily: 'sans', fontSize: 17, fontWeight: '800', color: '#007AFF', zIndex: 2 },
                        { id: uid('el'), type: 'vocab', x: 8, y: 15, w: 84, h: 19, word: 'resilient', phonetic: '/rɪˈzɪljənt/', meaning: tr('有韌性的、能迅速復原的', 'able to recover quickly', '回復力のある、しなやかな'), sentence: 'A resilient learner turns mistakes into milestones.', bgColor: '#FFFFFF', borderColor: 'rgba(0,122,255,0.22)', borderRadius: 12, zIndex: 2 },
                        { id: uid('el'), type: 'vocab', x: 8, y: 37, w: 84, h: 19, word: 'luminous', phonetic: '/ˈluːmɪnəs/', meaning: tr('發光的、明亮動人的', 'radiating bright light', '光り輝く、明るい'), sentence: 'Lanterns cast a luminous glow across the village.', bgColor: '#FFFFFF', borderColor: 'rgba(15,23,42,0.1)', borderRadius: 12, zIndex: 2 },
                        { id: uid('el'), type: 'quote', x: 8, y: 61, w: 84, h: 26, text: tr('空白區可自由手繪聯想記憶圖，或放上自己的記憶口訣！', 'Use this space for memory sketches or mnemonics.', '下のスペースに連想イラストや覚え方を書き込めます。'), fontSize: 12.5, zIndex: 2 }
                    ]
                })
            },
            {
                id: 'full_artwork',
                label: tr('全版畫冊插畫頁', 'Full-Bleed Artwork', '全面イラストページ'),
                desc: tr('滿版圖片／手繪作品＋下方圖說', 'Full illustration + caption', '全面アート＋キャプション'),
                build: () => ({
                    paperStyle: 'pure_white',
                    bgColor: '',
                    elements: [
                        { id: uid('el'), type: 'image', x: 5, y: 5, w: 90, h: 76, src: '', fit: 'cover', borderRadius: 14, zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 8, y: 84, w: 84, h: 9, text: tr('插畫標題與簡短圖說', 'Artwork Title & Caption', 'イラストタイトルと説明'), fontFamily: 'serif', fontSize: 13, fontWeight: '600', textAlign: 'center', color: '#475569', zIndex: 2 }
                    ]
                })
            },
            {
                id: 'classic_prose',
                label: tr('純文散文頁', 'Classic Prose', '小説・エッセイ'),
                desc: tr('優雅留白與高可讀明體排布', 'Clean literary prose', '読みやすい本文レイアウト'),
                build: () => ({
                    paperStyle: 'parchment',
                    bgColor: '',
                    elements: [
                        { id: uid('el'), type: 'text', x: 10, y: 9, w: 80, h: 9, text: tr('章節標題', 'Chapter Title', '章タイトル'), fontFamily: 'serif', fontSize: 20, fontWeight: '800', color: '#292017', zIndex: 2 },
                        { id: uid('el'), type: 'divider', x: 10, y: 19, w: 24, h: 1, color: '#78350F', opacity: 0.45, zIndex: 1 },
                        { id: uid('el'), type: 'text', x: 10, y: 23, w: 80, h: 68, text: tr('開始書寫屬於您的文字世界...\n\n點擊工具列「插圖」或「手繪」即可隨時替這頁加入視覺魅力。', 'Begin writing your chapter here...\n\nTap Images or Draw anytime to add illustrations.', 'ここに本文を書き始めましょう...\n\n画像や手描きツールで挿絵を自由に追加できます。'), fontFamily: 'serif', fontSize: 14.5, lineHeight: 1.82, color: '#292017', zIndex: 2 }
                    ]
                })
            }
        ];
    }

    // ===== 工作室狀態 =====
    let isOpenFlag = false;
    let studioCallbacks = {};
    let editingBookId = null; // 若非空代表正在更新已上架書籍（不重收版費）
    let activeDraftId = null;
    let bookMeta = null;
    let pages = [];
    let currentPageIdx = 0;
    let selectedElId = null;
    let activeToolTab = 'templates'; // 'templates' | 'text' | 'image' | 'draw' | 'elements' | 'paper'
    let drawMode = false;
    let drawTool = 'pen'; // 'pen' | 'marker' | 'highlighter' | 'eraser'
    let drawColor = '#1C1917';
    let drawWidth = 5;
    let drawUndoStack = [];
    let historyStack = [];
    let historyPtr = -1;
    let saveStatusText = '';
    let autoSaveTimer = null;
    let publishSheetOpen = false;
    let draftsSheetOpen = false;
    let cloudDrafts = [];
    let isPublishing = false;
    let vocabPickerOpen = false;
    let vocabSearchQ = '';

    // 畫布互動拖曳狀態
    let dragState = null;

    function cloneState() {
        return JSON.stringify({ bookMeta, pages, currentPageIdx });
    }

    function pushHistory() {
        const snap = cloneState();
        if (historyPtr >= 0 && historyStack[historyPtr] === snap) return;
        historyStack = historyStack.slice(0, historyPtr + 1);
        historyStack.push(snap);
        if (historyStack.length > MAX_HISTORY) historyStack.shift();
        historyPtr = historyStack.length - 1;
        scheduleAutoSave();
    }

    function undo() {
        if (historyPtr <= 0) return;
        historyPtr -= 1;
        const parsed = JSON.parse(historyStack[historyPtr]);
        bookMeta = parsed.bookMeta;
        pages = parsed.pages;
        currentPageIdx = Math.min(pages.length - 1, Math.max(0, parsed.currentPageIdx));
        selectedElId = null;
        render();
    }

    function redo() {
        if (historyPtr >= historyStack.length - 1) return;
        historyPtr += 1;
        const parsed = JSON.parse(historyStack[historyPtr]);
        bookMeta = parsed.bookMeta;
        pages = parsed.pages;
        currentPageIdx = Math.min(pages.length - 1, Math.max(0, parsed.currentPageIdx));
        selectedElId = null;
        render();
    }

    function getCurrentPage() {
        return pages[currentPageIdx] || pages[0];
    }

    function getSelectedElement() {
        const p = getCurrentPage();
        if (!p || !selectedElId || !Array.isArray(p.elements)) return null;
        return p.elements.find((e) => e.id === selectedElId) || null;
    }

    function loadLocalDrafts() {
        try {
            const raw = localStorage.getItem(LOCAL_DRAFTS_KEY);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function saveLocalDrafts(arr) {
        try {
            localStorage.setItem(LOCAL_DRAFTS_KEY, JSON.stringify((arr || []).slice(0, 12)));
        } catch (_) {}
    }

    function scheduleAutoSave() {
        saveStatusText = tr('儲存草稿中...', 'Saving draft...', '下書き保存中...');
        if (autoSaveTimer) clearTimeout(autoSaveTimer);
        autoSaveTimer = setTimeout(() => { void persistDraftNow(false); }, 1800);
    }

    async function persistDraftNow(showFeedback = false) {
        if (!bookMeta) return;
        const draftPayload = {
            id: activeDraftId || uid('draft'),
            bookId: editingBookId || null,
            title: bookMeta.title || tr('未命名草稿', 'Untitled Draft', '無題の下書き'),
            bookType: bookMeta.bookType || 'story',
            updatedAt: Date.now(),
            bookMeta,
            pages
        };
        activeDraftId = draftPayload.id;

        const list = loadLocalDrafts().filter((d) => d.id !== draftPayload.id);
        list.unshift(draftPayload);
        saveLocalDrafts(list);

        try {
            const res = await apiFetch('/v1/library/drafts', {
                method: 'POST',
                body: {
                    draftId: /^[0-9a-f-]{36}$/i.test(activeDraftId) ? activeDraftId : undefined,
                    bookId: editingBookId || undefined,
                    title: draftPayload.title,
                    bookType: draftPayload.bookType,
                    draftData: { bookMeta, pages }
                },
                timeoutMs: 8000
            });
            if (res && res.draftId) {
                const oldId = activeDraftId;
                activeDraftId = res.draftId;
                const updatedLocal = loadLocalDrafts().map((d) => (d.id === oldId ? { ...d, id: res.draftId } : d));
                saveLocalDrafts(updatedLocal);
            }
            saveStatusText = tr('已同步雲端草稿', 'Draft synced', 'クラウド保存済');
        } catch (_) {
            saveStatusText = tr('已自動存於本機', 'Saved locally', 'ローカル保存済');
        }
        const badge = document.getElementById('lzhStudioSaveBadge');
        if (badge) badge.textContent = saveStatusText;
        if (showFeedback) toast(saveStatusText, 'success');
    }

    function getLocalDeckMap() {
        const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
        const map = new Map();
        for (const w of list) {
            if (!w || !w.word) continue;
            const cat = String(w.category || tr('預設字庫', 'Default Deck', 'デフォルト単語帳')).trim();
            if (!map.has(cat)) map.set(cat, []);
            map.get(cat).push({
                word: String(w.word || ''),
                meaning: String(w.meaning || ''),
                phonetic: String(w.phonetic || ''),
                pos: String(w.pos || ''),
                sentence: String(w.sentence || ''),
                translation: String(w.translation || '')
            });
        }
        return map;
    }

    function createBlankBookState() {
        const tpls = getPageTemplates();
        const defaultMeta = {
            title: '',
            subtitle: '',
            summary: '',
            bookType: 'story',
            publishMode: 'donate',
            priceCoins: 50,
            previewPages: 2,
            coverStyle: 'classic_navy',
            languageTag: getLang(),
            selectedDeckCategory: Array.from(getLocalDeckMap().keys())[0] || ''
        };
        const covTpl = tpls[0].build(defaultMeta);
        const page1Tpl = tpls[2].build(defaultMeta);
        return {
            meta: defaultMeta,
            pages: [
                { id: uid('pg'), role: 'cover', title: tr('封面', 'Cover', '表紙'), ...covTpl, drawingDataUrl: '' },
                { id: uid('pg'), role: 'page', title: tr('第 1 頁', 'Page 1', '1ページ'), ...page1Tpl, drawingDataUrl: '' }
            ]
        };
    }

    function addElementToCurrentPage(elPartial) {
        const p = getCurrentPage();
        if (!p) return;
        if (!Array.isArray(p.elements)) p.elements = [];
        const maxZ = p.elements.reduce((m, e) => Math.max(m, Number(e.zIndex) || 1), 1);
        const el = {
            id: uid('el'),
            x: 12,
            y: 22,
            w: 76,
            h: 18,
            rotation: 0,
            zIndex: maxZ + 1,
            opacity: 1,
            locked: false,
            ...elPartial
        };
        p.elements.push(el);
        selectedElId = el.id;
        pushHistory();
        render();
    }

    function addNewPage(duplicateCurrent = false) {
        if (pages.length >= MAX_PAGES) {
            toast(tr(`每本書籍上限為 ${MAX_PAGES} 頁`, `Maximum ${MAX_PAGES} pages per book`, `最大 ${MAX_PAGES} ページまでです`), 'warning');
            return;
        }
        const cur = getCurrentPage();
        let nextPage;
        if (duplicateCurrent && cur) {
            nextPage = JSON.parse(JSON.stringify(cur));
            nextPage.id = uid('pg');
            if (nextPage.role === 'cover') nextPage.role = 'page';
            nextPage.title = tr(`第 ${pages.length} 頁`, `Page ${pages.length}`, `${pages.length}ページ`);
            nextPage.elements = (nextPage.elements || []).map((e) => ({ ...e, id: uid('el') }));
        } else {
            nextPage = {
                id: uid('pg'),
                role: 'page',
                title: tr(`第 ${pages.length} 頁`, `Page ${pages.length}`, `${pages.length}ページ`),
                paperStyle: cur && cur.role !== 'cover' ? (cur.paperStyle || 'ivory') : 'ivory',
                bgColor: '',
                elements: [
                    {
                        id: uid('el'),
                        type: 'text',
                        x: 10, y: 12, w: 80, h: 72,
                        text: tr('點擊編輯此頁文字，或從左側工具欄加入插圖、形狀、單字卡與手繪插畫。', 'Tap to edit text, or add images, shapes, vocab cards, or drawings.', 'タップして編集、または画像・図形・手描きを追加。'),
                        fontFamily: 'serif',
                        fontSize: 14,
                        lineHeight: 1.75,
                        color: cur?.paperStyle === 'night' ? '#F4F4F5' : '#1C1917',
                        zIndex: 2
                    }
                ],
                drawingDataUrl: ''
            };
        }
        const insertAt = Math.min(pages.length, currentPageIdx + 1);
        pages.splice(insertAt, 0, nextPage);
        currentPageIdx = insertAt;
        selectedElId = null;
        pushHistory();
        render();
    }

    function moveCurrentPage(dir) {
        if (currentPageIdx === 0) return; // 封面固定於第 0 頁
        const target = currentPageIdx + dir;
        if (target < 1 || target >= pages.length) return;
        const [moved] = pages.splice(currentPageIdx, 1);
        pages.splice(target, 0, moved);
        currentPageIdx = target;
        pushHistory();
        render();
    }

    function deleteCurrentPage() {
        if (currentPageIdx === 0 || pages.length <= 2) {
            toast(tr('封面與至少 1 個內頁不可刪除', 'Cover and at least one content page are required', '表紙と本文1ページ以上が必要です'), 'warning');
            return;
        }
        pages.splice(currentPageIdx, 1);
        currentPageIdx = Math.min(pages.length - 1, Math.max(0, currentPageIdx - 1));
        selectedElId = null;
        pushHistory();
        render();
    }

    function reorderElementLayer(el, mode) {
        const p = getCurrentPage();
        if (!p || !el || !Array.isArray(p.elements)) return;
        const zs = p.elements.map((e) => Number(e.zIndex) || 1);
        const maxZ = Math.max(...zs, 1);
        const minZ = Math.min(...zs, 1);
        if (mode === 'top') el.zIndex = maxZ + 1;
        else if (mode === 'up') el.zIndex = (Number(el.zIndex) || 1) + 2;
        else if (mode === 'down') el.zIndex = Math.max(1, (Number(el.zIndex) || 1) - 2);
        else if (mode === 'bottom') el.zIndex = Math.max(0, minZ - 1);
        // 正規化 zIndex
        const sorted = p.elements.slice().sort((a, b) => (Number(a.zIndex) || 1) - (Number(b.zIndex) || 1));
        sorted.forEach((item, idx) => { item.zIndex = idx + 1; });
        pushHistory();
        render();
    }

    function buildPreviewBookObject() {
        const deckMap = getLocalDeckMap();
        const vocabCards = bookMeta.bookType === 'vocab_book'
            ? (deckMap.get(bookMeta.selectedDeckCategory) || [])
            : [];
        return {
            id: editingBookId || 'studio_preview',
            title: bookMeta.title || tr('預覽書稿', 'Draft Preview', 'プレビュー'),
            subtitle: bookMeta.subtitle || '',
            summary: bookMeta.summary || '',
            authorName: global.userData?.nickname || tr('作者本人', 'Author', '著者'),
            bookType: bookMeta.bookType || 'story',
            publishMode: bookMeta.publishMode || 'donate',
            priceCoins: Number(bookMeta.priceCoins) || 0,
            previewPages: Number(bookMeta.previewPages) || 2,
            coverStyle: bookMeta.coverStyle || 'classic_navy',
            editorVersion: 2,
            isOwned: true,
            isAuthor: true,
            isFree: bookMeta.publishMode !== 'sell',
            pages: JSON.parse(JSON.stringify(pages)),
            vocabCards
        };
    }

    async function submitPublishOrUpdate() {
        if (isPublishing) return;
        const title = String(bookMeta.title || '').trim();
        if (!title) {
            toast(tr('請先輸入書名', 'Please enter a book title', '書名を入力してください'), 'warning');
            return;
        }
        const deckMap = getLocalDeckMap();
        let vocabCards = [];
        if (bookMeta.bookType === 'vocab_book') {
            vocabCards = deckMap.get(bookMeta.selectedDeckCategory) || [];
            if (vocabCards.length === 0) {
                toast(tr('單字書請選擇至少含 1 個單字的字庫', 'Please pick a non-empty deck for a Vocab Book', '単語が入った単語帳を選択してください'), 'warning');
                return;
            }
        }

        const isEdit = Boolean(editingBookId);
        const isSell = bookMeta.publishMode === 'sell';
        const priceCoins = isSell ? Math.max(MIN_PRICE_COINS, Math.min(MAX_PRICE_COINS, Math.trunc(Number(bookMeta.priceCoins) || 50))) : 0;
        const previewPages = Math.max(1, Math.min(5, Math.trunc(Number(bookMeta.previewPages) || 2)));

        isPublishing = true;
        render();
        try {
            // 若頁面含純文字，同時整理成 chapters 作為搜尋摘要相容層
            const fallbackChapters = pages
                .filter((p) => p.role !== 'cover')
                .map((p, i) => {
                    const txt = (p.elements || [])
                        .filter((e) => (e.type === 'text' || e.type === 'quote') && e.text)
                        .map((e) => e.text.trim())
                        .join('\n\n');
                    return { title: p.title || tr(`第 ${i + 1} 頁`, `Page ${i + 1}`, `${i + 1}ページ`), body: txt };
                })
                .filter((c) => c.body.length > 0)
                .slice(0, 30);

            const payload = {
                title,
                subtitle: String(bookMeta.subtitle || '').trim(),
                summary: String(bookMeta.summary || '').trim(),
                bookType: bookMeta.bookType || 'story',
                publishMode: bookMeta.publishMode || 'donate',
                priceCoins,
                previewPages,
                coverStyle: bookMeta.coverStyle || 'classic_navy',
                languageTag: bookMeta.languageTag || getLang(),
                editorVersion: 2,
                pages,
                chapters: fallbackChapters,
                vocabCards
            };

            const res = isEdit
                ? await apiFetch(`/v1/library/books/${encodeURIComponent(editingBookId)}`, { method: 'PUT', body: payload, timeoutMs: 20000 })
                : await apiFetch('/v1/library/books', { method: 'POST', body: payload, timeoutMs: 20000 });

            if (res && res.ok) {
                toast(
                    isEdit
                        ? tr(`已更新上架書籍「${title}」（不重複收取版費）`, `Updated "${title}" successfully!`, `「${title}」を更新しました！`)
                        : (isSell
                            ? tr(`已支付 ${PUBLISH_FEE_COINS} 金幣版費並上架販售「${title}」（80% 分潤）`, `Published "${title}" for sale!`, `「${title}」を販売出版しました！`)
                            : tr(`已免費捐贈「${title}」至冒險者圖書館！`, `Donated "${title}" to the Grand Library!`, `「${title}」を図書館へ無料寄贈しました！`)),
                    'success'
                );
                publishSheetOpen = false;
                if (typeof studioCallbacks.onPublished === 'function') {
                    await studioCallbacks.onPublished(res);
                }
                close();
            }
        } catch (err) {
            const isGuest = typeof global.isGuestUser === 'function' ? global.isGuestUser() : false;
            if (isGuest) {
                toast(tr('訪客模式僅可於本機編輯與試翻預覽，請先登入帳號即可公開上架至雲端圖書館', 'Sign in to publish to the cloud library (your draft is saved locally)', 'クラウド出版にはログインが必要です（下書きは保存済み）'), 'warning');
            } else {
                // 同時保存至本機書櫃作為離線檢視 fallback
                toast((err && err.message) || tr('雲端上架失敗，已保留您的草稿', 'Publish failed — draft preserved', '出版に失敗しました（下書きは保存済み）'), 'error');
            }
        } finally {
            isPublishing = false;
            if (isOpenFlag) render();
        }
    }

    // ===== 工具欄內容渲染 =====
    function renderToolPanelHtml() {
        const reader = global.LZHBookReader;
        const p = getCurrentPage();
        const paperStyles = reader ? Object.values(reader.PAPER_STYLES) : [];

        if (activeToolTab === 'templates') {
            const tpls = getPageTemplates();
            return `
                <div class="space-y-2.5">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('一鍵套用版型範本', 'One-Click Templates', 'テンプレート')}</div>
                    <div class="grid grid-cols-2 lg:grid-cols-1 gap-2">
                        ${tpls.map((t) => `
                            <button type="button" data-studio-tpl="${t.id}" class="p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/12 text-left transition cursor-pointer border border-transparent hover:border-[#007AFF]/40">
                                <div class="text-xs font-bold text-slate-900 dark:text-white">${esc(t.label)}</div>
                                <div class="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">${esc(t.desc)}</div>
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        if (activeToolTab === 'text') {
            return `
                <div class="space-y-2.5">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('新增文字圖層', 'Add Text', 'テキスト追加')}</div>
                    <button type="button" data-studio-add-text="h1" class="w-full p-3.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/12 text-left cursor-pointer">
                        <div class="text-base font-extrabold text-slate-900 dark:text-white">${tr('新增主標題', 'Add Heading', '大見出しを追加')}</div>
                    </button>
                    <button type="button" data-studio-add-text="h2" class="w-full p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/12 text-left cursor-pointer">
                        <div class="text-sm font-bold text-slate-900 dark:text-white">${tr('新增副標題', 'Add Subheading', '小見出しを追加')}</div>
                    </button>
                    <button type="button" data-studio-add-text="body" class="w-full p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/12 text-left cursor-pointer">
                        <div class="text-xs font-medium text-slate-700 dark:text-slate-200">${tr('新增正文段落（支援點字查詞）', 'Add Body Paragraph', '本文テキストを追加')}</div>
                    </button>
                    <button type="button" data-studio-add-text="quote" class="w-full p-3 rounded-xl bg-[#007AFF]/8 border-l-3 border-[#007AFF] text-left cursor-pointer">
                        <div class="text-xs italic font-semibold text-slate-800 dark:text-slate-100">${tr('新增重點引言框', 'Add Callout Quote', '引用ボックスを追加')}</div>
                    </button>
                </div>
            `;
        }

        if (activeToolTab === 'image') {
            return `
                <div class="space-y-3">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('插入圖片與插圖', 'Insert Illustrations', '画像・イラスト')}</div>
                    <label class="block p-5 rounded-2xl border-2 border-dashed border-[#007AFF]/45 bg-[#007AFF]/5 hover:bg-[#007AFF]/10 text-center cursor-pointer transition">
                        <input id="lzhStudioImgUpload" type="file" accept="image/*" class="hidden">
                        <div class="text-xs font-bold text-[#007AFF]">${tr('從裝置選擇圖片或插圖', 'Upload Image / Illustration', '端末から画像を選択')}</div>
                        <div class="text-[10.5px] text-slate-500 mt-1">${tr('自動壓縮為高品質 WebP（單張上限 1.2 MB）', 'Auto-compressed WebP (max 1.2 MB)', '高品質 WebP へ自動圧縮（最大 1.2 MB）')}</div>
                    </label>
                    <button type="button" id="lzhStudioAddEmptyImgFrame" class="w-full py-2.5 px-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                        ${tr('先放一個空插圖佔位框', 'Insert Image Placeholder Frame', '画像フレームを先に配置')}
                    </button>
                </div>
            `;
        }

        if (activeToolTab === 'draw') {
            const tools = [
                { id: 'pen', label: tr('鋼筆', 'Pen', 'ペン') },
                { id: 'marker', label: tr('麥克筆', 'Marker', 'マーカー') },
                { id: 'highlighter', label: tr('螢光筆', 'Highlighter', '蛍光ペン') },
                { id: 'eraser', label: tr('橡皮擦', 'Eraser', '消しゴム') }
            ];
            return `
                <div class="space-y-3">
                    <div class="flex items-center justify-between">
                        <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('手繪插畫畫筆', 'Freehand Drawing', '手描きツール')}</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${drawMode ? 'bg-[#007AFF] text-white' : 'bg-black/[0.06] dark:bg-white/[0.1] text-slate-500'}">${drawMode ? tr('繪圖中', 'Active', '描画中') : tr('待機', 'Off', '待機')}</span>
                    </div>
                    <button type="button" id="lzhStudioToggleDrawBtn" class="w-full py-2.5 rounded-xl font-bold text-xs cursor-pointer ${drawMode ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-[#007AFF] text-white'}">
                        ${drawMode ? tr('完成本頁手繪（切回排版）', 'Done Drawing (Back to Layout)', '描画を完了して配置へ戻る') : tr('開始在此書頁上手繪插畫', 'Start Drawing on This Page', 'このページに描き始める')}
                    </button>
                    <div class="grid grid-cols-2 gap-1.5">
                        ${tools.map((t) => `
                            <button type="button" data-studio-draw-tool="${t.id}" class="py-2 rounded-xl text-xs font-bold cursor-pointer ${drawTool === t.id ? 'bg-[#007AFF] text-white' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200'}">${esc(t.label)}</button>
                        `).join('')}
                    </div>
                    <div class="space-y-1.5">
                        <div class="flex justify-between text-[11px] font-semibold text-slate-500"><span>${tr('筆觸粗細', 'Brush Size', '太さ')}</span><span class="font-mono">${drawWidth}px</span></div>
                        <input id="lzhStudioDrawWidth" type="range" min="2" max="28" value="${drawWidth}" class="w-full accent-[#007AFF]">
                    </div>
                    <div class="space-y-1.5">
                        <div class="text-[11px] font-semibold text-slate-500">${tr('畫筆顏色', 'Color', '色')}</div>
                        <div class="flex items-center gap-1.5 flex-wrap">
                            ${DRAW_COLORS.map((c) => `
                                <button type="button" data-studio-draw-color="${c}" class="w-7 h-7 rounded-full border-2 cursor-pointer ${drawColor.toLowerCase() === c.toLowerCase() ? 'border-[#007AFF] scale-110' : 'border-black/15'}" style="background:${c};"></button>
                            `).join('')}
                            <input id="lzhStudioDrawColorPicker" type="color" value="${drawColor}" class="w-7 h-7 rounded-full overflow-hidden border border-black/15 cursor-pointer bg-transparent">
                        </div>
                    </div>
                    <div class="flex gap-2 pt-1">
                        <button type="button" id="lzhStudioDrawUndoBtn" class="flex-1 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">${tr('復原一筆', 'Undo Stroke', '1画戻す')}</button>
                        <button type="button" id="lzhStudioDrawClearBtn" class="flex-1 py-2 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer">${tr('清除手繪', 'Clear Drawing', '描画クリア')}</button>
                    </div>
                </div>
            `;
        }

        if (activeToolTab === 'elements') {
            return `
                <div class="space-y-3">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('幾何裝飾與學習元件', 'Shapes & Study Blocks', '図形・単語カード')}</div>
                    <button type="button" id="lzhStudioOpenVocabPickerBtn" class="w-full p-3 rounded-xl bg-[#007AFF]/10 border border-[#007AFF]/35 text-left cursor-pointer">
                        <div class="text-xs font-bold text-[#007AFF]">${tr('插入 LZHCard 互動單字卡', 'Insert Interactive Vocab Card', '単語カードを挿入')}</div>
                        <div class="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">${tr('從個人字庫挑選或手動建立，讀者可點字收錄', 'Pick from your decks or type manually', '単語帳から選択または手動作成')}</div>
                    </button>
                    <div class="grid grid-cols-2 gap-2">
                        <button type="button" data-studio-add-shape="rounded" class="p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">${tr('圓角卡片', 'Rounded Box', '角丸カード')}</button>
                        <button type="button" data-studio-add-shape="rect" class="p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">${tr('矩形色塊', 'Rectangle', '四角形')}</button>
                        <button type="button" data-studio-add-shape="circle" class="p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">${tr('圓形裝飾', 'Circle', '円形')}</button>
                        <button type="button" data-studio-add-shape="frame" class="p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">${tr('細線邊框', 'Border Frame', '枠線')}</button>
                        <button type="button" data-studio-add-shape="pill" class="p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">${tr('膠囊標籤', 'Pill Badge', 'ピル枠')}</button>
                        <button type="button" data-studio-add-shape="divider" class="p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">${tr('分隔橫線', 'Divider Line', '区切り線')}</button>
                    </div>
                </div>
            `;
        }

        // paper tab
        return `
            <div class="space-y-3">
                <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('紙張材質與底色', 'Paper Texture & Color', '紙質・背景色')}</div>
                <div class="grid grid-cols-2 gap-2">
                    ${paperStyles.map((ps) => {
                        const active = (p?.paperStyle || 'ivory') === ps.id && !p?.bgColor;
                        return `
                            <button type="button" data-studio-paper="${ps.id}" class="p-2.5 rounded-xl border text-left cursor-pointer ${active ? 'border-[#007AFF] ring-2 ring-[#007AFF]/20' : 'border-black/[0.08] dark:border-white/[0.12]'}" style="background:${ps.bg};color:${ps.text};">
                                <div class="text-[11px] font-bold">${esc(tr(ps.labelZh, ps.labelEn, ps.labelJa))}</div>
                            </button>
                        `;
                    }).join('')}
                </div>
                <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E]">
                    <span class="text-xs font-semibold text-slate-700 dark:text-slate-200">${tr('自訂頁面底色', 'Custom Page Fill', '背景色カスタム')}</span>
                    <input id="lzhStudioPageBgPicker" type="color" value="${esc(p?.bgColor || '#FAF7F0')}" class="w-8 h-8 rounded-lg border border-black/15 cursor-pointer bg-transparent">
                </div>
                <button type="button" id="lzhStudioApplyPaperAllBtn" class="w-full py-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                    ${tr('套用此紙質至全部內頁', 'Apply Paper to All Content Pages', '全本文ページに適用')}
                </button>
            </div>
        `;
    }

    // ===== 右側／浮動元素屬性編輯器 =====
    function renderInspectorHtml() {
        const el = getSelectedElement();
        if (!el) {
            const p = getCurrentPage();
            return `
                <div class="space-y-3 text-xs">
                    <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('頁面屬性', 'Page Info', 'ページ設定')}</div>
                    <label class="block space-y-1">
                        <span class="text-[11px] font-semibold text-slate-500">${tr('本頁目錄名稱', 'Page / Chapter Title', 'ページ見出し')}</span>
                        <input id="lzhStudioPageTitleInp" type="text" maxlength="80" value="${esc(p?.title || '')}" class="w-full px-3 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white outline-none">
                    </label>
                    <p class="text-[11px] text-slate-400 leading-relaxed">${tr('點擊畫布上任一元素即可自由拖曳位置、拉動四角縮放、旋轉與編輯樣式。', 'Click any element on the canvas to drag, resize, rotate, or edit its styling.', 'キャンバス上の要素を選択して移動・拡大縮小・回転・編集ができます。')}</p>
                </div>
            `;
        }

        const fonts = global.LZHBookReader ? Object.values(global.LZHBookReader.FONT_FAMILIES) : [];
        return `
            <div class="space-y-3 text-xs">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${tr('圖層屬性', 'Layer Style', 'レイヤー設定')}</span>
                    <div class="flex items-center gap-1">
                        <button type="button" id="lzhElLayerUp" title="${tr('上移一層', 'Bring Forward', '前面へ')}" class="p-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] cursor-pointer">${SVG.up}</button>
                        <button type="button" id="lzhElLayerDown" title="${tr('下移一層', 'Send Backward', '背面へ')}" class="p-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] cursor-pointer">${SVG.down}</button>
                        <button type="button" id="lzhElDupBtn" title="${tr('複製圖層', 'Duplicate', '複製')}" class="p-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] cursor-pointer">${SVG.copy}</button>
                        <button type="button" id="lzhElLockBtn" title="${el.locked ? tr('解鎖', 'Unlock', '解除') : tr('鎖定', 'Lock', 'ロック')}" class="p-1.5 rounded-lg ${el.locked ? 'bg-[#007AFF] text-white' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'} cursor-pointer">${el.locked ? SVG.lock : SVG.unlock}</button>
                        <button type="button" id="lzhElDelBtn" title="${tr('刪除', 'Delete', '削除')}" class="p-1.5 rounded-lg bg-rose-500/12 text-rose-600 cursor-pointer">${SVG.trash}</button>
                    </div>
                </div>

                ${(el.type === 'text' || el.type === 'quote') ? `
                    <textarea id="lzhElTextInp" rows="4" class="w-full p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white outline-none leading-relaxed">${esc(el.text || '')}</textarea>
                    <div class="grid grid-cols-2 gap-2">
                        <select id="lzhElFontSel" class="px-2.5 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white">
                            ${fonts.map((f) => `<option value="${f.id}" ${(el.fontFamily || 'sans') === f.id ? 'selected' : ''}>${esc(tr(f.labelZh, f.labelEn, f.labelJa))}</option>`).join('')}
                        </select>
                        <div class="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E]">
                            <span class="text-[10px] text-slate-400">Size</span>
                            <input id="lzhElFontSize" type="number" min="9" max="72" value="${Math.round(Number(el.fontSize) || 15)}" class="w-full bg-transparent text-right font-mono font-bold outline-none">
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <button type="button" id="lzhElBoldBtn" class="px-2.5 py-1.5 rounded-lg font-extrabold cursor-pointer ${Number(el.fontWeight) >= 700 || el.fontWeight === 'bold' ? 'bg-[#007AFF] text-white' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'}">B</button>
                        <button type="button" id="lzhElItalicBtn" class="px-2.5 py-1.5 rounded-lg italic font-serif cursor-pointer ${el.fontStyle === 'italic' ? 'bg-[#007AFF] text-white' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'}">I</button>
                        <button type="button" data-el-align="left" class="flex-1 py-1.5 rounded-lg font-semibold cursor-pointer ${(el.textAlign || 'left') === 'left' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'}">${tr('左', 'L', '左')}</button>
                        <button type="button" data-el-align="center" class="flex-1 py-1.5 rounded-lg font-semibold cursor-pointer ${el.textAlign === 'center' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'}">${tr('中', 'C', '中')}</button>
                        <button type="button" data-el-align="right" class="flex-1 py-1.5 rounded-lg font-semibold cursor-pointer ${el.textAlign === 'right' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'}">${tr('右', 'R', '右')}</button>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <label class="flex items-center gap-1.5"><span class="text-[11px] text-slate-500">${tr('字色', 'Color', '文字色')}</span><input id="lzhElColorInp" type="color" value="${esc(el.color && el.color.startsWith('#') ? el.color : '#1C1917')}" class="w-7 h-7 rounded-lg border border-black/15 cursor-pointer bg-transparent"></label>
                        <label class="flex items-center gap-1.5"><span class="text-[11px] text-slate-500">${tr('底色', 'Fill', '背景')}</span><input id="lzhElBgInp" type="color" value="${esc(el.bgColor && el.bgColor.startsWith('#') ? el.bgColor : '#FFFFFF')}" class="w-7 h-7 rounded-lg border border-black/15 cursor-pointer bg-transparent"></label>
                        <button type="button" id="lzhElClearBgBtn" class="px-2 py-1 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[10.5px] cursor-pointer">${tr('透明底', 'Clear', '透明')}</button>
                    </div>
                ` : ''}

                ${el.type === 'image' ? `
                    <label class="block w-full py-2.5 rounded-xl bg-[#007AFF] text-white text-center font-bold cursor-pointer">
                        <input id="lzhElReplaceImgInp" type="file" accept="image/*" class="hidden">
                        ${el.src ? tr('更換此圖片', 'Replace Image', '画像を変更') : tr('上傳插圖到此框', 'Upload Image Here', '画像を挿入')}
                    </label>
                    <div class="grid grid-cols-2 gap-1.5">
                        <button type="button" data-el-fit="cover" class="py-1.5 rounded-lg font-bold cursor-pointer ${(el.fit || 'cover') === 'cover' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'}">${tr('填滿裁切', 'Fill / Cover', 'トリミング')}</button>
                        <button type="button" data-el-fit="contain" class="py-1.5 rounded-lg font-bold cursor-pointer ${el.fit === 'contain' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'}">${tr('完整顯示', 'Fit / Contain', '全体表示')}</button>
                    </div>
                    <label class="block space-y-1"><div class="flex justify-between text-[11px] text-slate-500"><span>${tr('圓角', 'Radius', '角丸')}</span><span class="font-mono">${Math.round(Number(el.borderRadius) || 0)}px</span></div><input id="lzhElRadiusInp" type="range" min="0" max="48" value="${Math.round(Number(el.borderRadius) || 8)}" class="w-full accent-[#007AFF]"></label>
                ` : ''}

                ${(el.type === 'shape' || el.type === 'divider') ? `
                    <div class="flex items-center justify-between gap-2">
                        <label class="flex items-center gap-1.5"><span class="text-[11px] text-slate-500">${tr('顏色', 'Color', '色')}</span><input id="lzhElShapeColorInp" type="color" value="${esc((el.bgColor && el.bgColor.startsWith('#') ? el.bgColor : (el.color && el.color.startsWith('#') ? el.color : '#007AFF')))}" class="w-7 h-7 rounded-lg border border-black/15 cursor-pointer bg-transparent"></label>
                        ${el.type === 'shape' ? `<label class="flex items-center gap-1.5"><span class="text-[11px] text-slate-500">${tr('邊框', 'Border', '枠線')}</span><input id="lzhElBorderColorInp" type="color" value="${esc(el.borderColor && el.borderColor.startsWith('#') ? el.borderColor : '#007AFF')}" class="w-7 h-7 rounded-lg border border-black/15 cursor-pointer bg-transparent"></label>` : ''}
                    </div>
                ` : ''}

                ${el.type === 'vocab' ? `
                    <div class="space-y-1.5">
                        <input id="lzhElVocabWord" type="text" value="${esc(el.word || '')}" placeholder="Word" class="w-full px-3 py-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] font-bold">
                        <input id="lzhElVocabPhonetic" type="text" value="${esc(el.phonetic || '')}" placeholder="/phonetic/" class="w-full px-3 py-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E] font-mono text-[11px]">
                        <input id="lzhElVocabMeaning" type="text" value="${esc(el.meaning || '')}" placeholder="${tr('中文釋義', 'Meaning', '意味')}" class="w-full px-3 py-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E]">
                        <input id="lzhElVocabSentence" type="text" value="${esc(el.sentence || '')}" placeholder="${tr('例句（選填）', 'Example sentence', '例文')}" class="w-full px-3 py-1.5 rounded-lg bg-[#F2F2F7] dark:bg-[#2C2C2E]">
                    </div>
                ` : ''}

                <label class="block space-y-1 pt-1 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <div class="flex justify-between text-[11px] text-slate-500"><span>${tr('不透明度', 'Opacity', '不透明度')}</span><span class="font-mono">${Math.round((el.opacity ?? 1) * 100)}%</span></div>
                    <input id="lzhElOpacityInp" type="range" min="15" max="100" value="${Math.round((el.opacity ?? 1) * 100)}" class="w-full accent-[#007AFF]">
                </label>
            </div>
        `;
    }

    function renderCanvasStageHtml() {
        const p = getCurrentPage();
        const reader = global.LZHBookReader;
        if (!p || !reader) return '';
        const paper = reader.PAPER_STYLES[p.paperStyle] || reader.PAPER_STYLES.ivory;
        const bg = p.bgColor || paper.bg;
        const patCss = paper.pattern && paper.pattern !== 'none' ? `background-image:${paper.pattern};background-size:${paper.patternSize};` : '';
        const elements = Array.isArray(p.elements) ? p.elements.slice().sort((a, b) => (Number(a.zIndex) || 1) - (Number(b.zIndex) || 1)) : [];

        return `
            <div id="lzhStudioPageCanvas" class="relative shrink-0 w-[min(82vw,340px)] md:w-[min(42vw,420px)] lg:w-[min(44vw,450px)] aspect-[3/4] rounded-xl shadow-2xl border border-black/15 overflow-hidden select-none"
                style="background-color:${esc(bg)};color:${paper.text};${patCss}">
                <!-- 磁吸對齊參考線 -->
                <div id="lzhStudioSnapV" class="hidden pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-[#007AFF] z-[390]"></div>
                <div id="lzhStudioSnapH" class="hidden pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-[#007AFF] z-[390]"></div>

                <!-- 可自由拖曳／縮放／旋轉的圖層元件 -->
                ${elements.map((el) => {
                    const isSel = !drawMode && el.id === selectedElId;
                    const x = Number(el.x) || 0;
                    const y = Number(el.y) || 0;
                    const w = Math.max(2, Number(el.w) || 20);
                    const h = Math.max(1, Number(el.h) || 10);
                    const rot = Number(el.rotation) || 0;
                    const z = Number(el.zIndex) || 1;
                    // 利用共用渲染器繪製元素內部視覺（位置由外框容器承擔）
                    const innerEl = { ...el, x: 0, y: 0, w: 100, h: 100, rotation: 0, zIndex: 1 };
                    const innerHtml = reader.renderPageCanvasHtml({ paperStyle: 'pure_white', bgColor: 'transparent', elements: [innerEl] }, { interactive: false, scale: 0.96, showFooter: false });
                    return `
                        <div data-studio-el="${esc(el.id)}"
                            style="position:absolute;left:${x}%;top:${y}%;width:${w}%;height:${h}%;transform:rotate(${rot}deg);z-index:${z};"
                            class="group ${drawMode ? 'pointer-events-none' : 'cursor-move'} ${isSel ? 'ring-2 ring-[#007AFF]' : 'hover:ring-1 hover:ring-[#007AFF]/50'}">
                            <div class="w-full h-full pointer-events-none">${innerHtml}</div>
                            ${isSel && !el.locked ? `
                                <div data-resize="nw" class="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#007AFF] cursor-nwse-resize z-50"></div>
                                <div data-resize="ne" class="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#007AFF] cursor-nesw-resize z-50"></div>
                                <div data-resize="sw" class="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#007AFF] cursor-nesw-resize z-50"></div>
                                <div data-resize="se" class="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#007AFF] cursor-nwse-resize z-50"></div>
                                <div data-rotate="1" title="${tr('旋轉', 'Rotate', '回転')}" class="absolute -top-7 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#007AFF] text-white flex items-center justify-center shadow cursor-grab z-50">${SVG.rotate}</div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}

                <!-- 已存手繪插畫層 -->
                ${p.drawingDataUrl && !drawMode ? `<img src="${esc(reader.resolveMediaSrc(p.drawingDataUrl))}" alt="" draggable="false" class="pointer-events-none absolute inset-0 w-full h-full object-contain" style="z-index:260;">` : ''}

                <!-- 互動手繪畫布（僅於繪圖模式啟用） -->
                ${drawMode ? `<canvas id="lzhStudioDrawCanvas" width="900" height="1200" class="absolute inset-0 w-full h-full cursor-crosshair" style="z-index:350;touch-action:none;"></canvas>` : ''}
            </div>
        `;
    }

    function renderPublishSheetHtml() {
        const isEdit = Boolean(editingBookId);
        const isSell = bookMeta.publishMode === 'sell';
        const deckMap = getLocalDeckMap();
        const deckNames = Array.from(deckMap.keys());
        const estShare = Math.max(1, Math.floor((Number(bookMeta.priceCoins) || 50) * 0.8));

        return `
            <div id="lzhStudioPubBackdrop" class="fixed inset-0 z-[99] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
                <div class="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1C1E] p-5 space-y-4 shadow-2xl border border-black/[0.08] dark:border-white/[0.1] max-h-[88vh] overflow-y-auto text-xs"
                    style="padding-bottom:calc(env(safe-area-inset-bottom,0px) + 20px);">
                    <div class="flex items-center justify-between">
                        <h3 class="text-base font-bold text-slate-900 dark:text-white">${isEdit ? tr('更新已上架書籍', 'Update Published Book', '出版済み書籍を更新') : tr('發行書籍設定', 'Publish Book Settings', '出版設定')}</h3>
                        <button type="button" id="lzhStudioPubCloseBtn" class="p-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 cursor-pointer">${SVG.close}</button>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label class="space-y-1 font-semibold">
                            <span class="text-slate-500">${tr('書名', 'Title', '書名')}</span>
                            <input id="lzhPubTitle" type="text" maxlength="80" value="${esc(bookMeta.title)}" placeholder="${tr('輸入書名...', 'Book title...', '書名を入力...')}" class="w-full px-3 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white outline-none">
                        </label>
                        <label class="space-y-1 font-semibold">
                            <span class="text-slate-500">${tr('書籍類別', 'Category', 'カテゴリ')}</span>
                            <select id="lzhPubType" class="w-full px-3 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white outline-none">
                                <option value="story" ${bookMeta.bookType === 'story' ? 'selected' : ''}>${tr('故事／小說／繪本', 'Story / Picture Book', '物語・絵本')}</option>
                                <option value="notes" ${bookMeta.bookType === 'notes' ? 'selected' : ''}>${tr('學習筆記', 'Study Notes', '学習ノート')}</option>
                                <option value="guide" ${bookMeta.bookType === 'guide' ? 'selected' : ''}>${tr('語言攻略', 'Language Guide', '攻略本')}</option>
                                <option value="grammar" ${bookMeta.bookType === 'grammar' ? 'selected' : ''}>${tr('文法手冊', 'Grammar Handbook', '文法ハンドブック')}</option>
                                <option value="essay" ${bookMeta.bookType === 'essay' ? 'selected' : ''}>${tr('隨筆散文', 'Essay', 'エッセイ')}</option>
                                <option value="vocab_book" ${bookMeta.bookType === 'vocab_book' ? 'selected' : ''}>${tr('單字書（含自訂封面與圖文頁）', 'Vocab Book (+ Custom Pages)', '単語書（表紙・図解付）')}</option>
                            </select>
                        </label>
                    </div>

                    <label class="block space-y-1 font-semibold">
                        <span class="text-slate-500">${tr('副標（選填）', 'Subtitle', 'サブタイトル')}</span>
                        <input id="lzhPubSubtitle" type="text" maxlength="120" value="${esc(bookMeta.subtitle)}" class="w-full px-3 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white outline-none">
                    </label>

                    <label class="block space-y-1 font-semibold">
                        <span class="text-slate-500">${tr('書籍簡介', 'Summary', '紹介文')}</span>
                        <textarea id="lzhPubSummary" rows="2" maxlength="600" class="w-full p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white outline-none">${esc(bookMeta.summary)}</textarea>
                    </label>

                    ${bookMeta.bookType === 'vocab_book' ? `
                        <label class="block space-y-1 font-semibold">
                            <span class="text-slate-500">${tr('封裝單字庫', 'Vocabulary Deck', '収録する単語帳')}</span>
                            <select id="lzhPubDeckSel" class="w-full px-3 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-900 dark:text-white">
                                ${deckNames.map((n) => `<option value="${esc(n)}" ${bookMeta.selectedDeckCategory === n ? 'selected' : ''}>${esc(n)} (${(deckMap.get(n) || []).length})</option>`).join('') || `<option value="">${tr('尚無字庫', 'No decks', '単語帳なし')}</option>`}
                            </select>
                        </label>
                    ` : ''}

                    ${!isEdit ? `
                        <div class="grid grid-cols-2 gap-2">
                            <button type="button" data-pub-mode="donate" class="p-3 rounded-xl border text-left cursor-pointer ${!isSell ? 'border-[#007AFF] bg-[#007AFF]/8' : 'border-black/[0.08] dark:border-white/[0.12]'}">
                                <div class="font-bold text-slate-900 dark:text-white">${tr('免費捐贈（0 版費）', 'Donate Free (0 Fee)', '無料寄贈')}</div>
                                <div class="text-[10.5px] text-slate-500 mt-0.5">${tr('全館免費翻閱收藏', 'Free for everyone', '全員無料閲覧')}</div>
                            </button>
                            <button type="button" data-pub-mode="sell" class="p-3 rounded-xl border text-left cursor-pointer ${isSell ? 'border-[#007AFF] bg-[#007AFF]/8' : 'border-black/[0.08] dark:border-white/[0.12]'}">
                                <div class="font-bold text-slate-900 dark:text-white">${tr(`販售（${PUBLISH_FEE_COINS} 金幣版費）`, `Sell (${PUBLISH_FEE_COINS} Fee)`, `販売（${PUBLISH_FEE_COINS}版権料）`)}</div>
                                <div class="text-[10.5px] text-slate-500 mt-0.5">${tr('每售出一本享 80% 分潤', '80% author royalty', '売上の80%還元')}</div>
                            </button>
                        </div>
                    ` : ''}

                    ${isSell ? `
                        <div class="p-3.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] space-y-3">
                            <div class="flex items-center justify-between gap-3">
                                <span class="font-bold text-slate-900 dark:text-white">${tr('售價（10~5000 金幣）', 'Price (10–5000)', '価格')}</span>
                                <input id="lzhPubPrice" type="number" min="${MIN_PRICE_COINS}" max="${MAX_PRICE_COINS}" value="${bookMeta.priceCoins}" class="w-24 px-3 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] font-mono font-bold text-right">
                            </div>
                            <div class="space-y-1.5">
                                <div class="flex items-center justify-between">
                                    <span class="font-bold text-slate-900 dark:text-white">${tr('開放免費試閱頁數（封面之外）', 'Free Preview Pages (1–5)', '無料試し読みページ数')}</span>
                                    <span class="font-mono font-bold text-[#007AFF]">${bookMeta.previewPages || 2} ${tr('頁', 'p', 'P')}</span>
                                </div>
                                <div class="grid grid-cols-5 gap-1.5">
                                    ${[1, 2, 3, 4, 5].map((n) => `
                                        <button type="button" data-pub-prevpages="${n}" class="py-1.5 rounded-lg font-bold cursor-pointer ${(bookMeta.previewPages || 2) === n ? 'bg-[#007AFF] text-white' : 'bg-white dark:bg-[#1C1C1E] text-slate-700 dark:text-slate-200'}">${n}</button>
                                    `).join('')}
                                </div>
                            </div>
                            <div class="text-[11px] text-slate-500">${tr(`每售出實得 +${estShare} 金幣 · 目前全書共 ${pages.length} 頁`, `Author earns +${estShare} coins/sale · ${pages.length} pages total`, `1冊あたり +${estShare} コイン還元・全 ${pages.length} ページ`)}</div>
                        </div>
                    ` : ''}

                    <button type="button" id="lzhStudioConfirmPublishBtn" ${isPublishing ? 'disabled' : ''} class="w-full py-3 rounded-2xl bg-[#007AFF] hover:bg-[#0A84FF] disabled:opacity-50 text-white text-sm font-bold cursor-pointer">
                        ${isPublishing ? tr('正在儲存並上架...', 'Publishing...', '処理中...') : (isEdit ? tr('儲存變更並更新上架版本', 'Save & Update Book', '変更を保存して更新') : (isSell ? tr(`支付 ${PUBLISH_FEE_COINS} 金幣版費並正式上架`, `Pay ${PUBLISH_FEE_COINS} Coins & Publish`, '版権料を払って出版') : tr('免費捐贈上架至冒險者圖書館', 'Donate & Publish to Library', '図書館へ無料寄贈する')))}
                    </button>
                </div>
            </div>
        `;
    }

    function renderDraftsSheetHtml() {
        const localList = loadLocalDrafts();
        const combined = [...localList];
        for (const cd of cloudDrafts) {
            if (!combined.some((x) => x.id === cd.id)) {
                combined.push({ id: cd.id, bookId: cd.bookId, title: cd.title, bookType: cd.bookType, updatedAt: cd.updatedAt, ...(cd.draftData || {}), isCloud: true });
            }
        }
        return `
            <div id="lzhStudioDraftsBackdrop" class="fixed inset-0 z-[99] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
                <div class="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1C1E] p-5 space-y-3 shadow-2xl border border-black/[0.08] dark:border-white/[0.1] max-h-[80vh] overflow-y-auto text-xs">
                    <div class="flex items-center justify-between">
                        <h3 class="text-base font-bold text-slate-900 dark:text-white">${tr('書籍草稿箱', 'Book Drafts', '下書き一覧')}</h3>
                        <button type="button" id="lzhStudioDraftsCloseBtn" class="p-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 cursor-pointer">${SVG.close}</button>
                    </div>
                    <button type="button" id="lzhStudioNewBlankBookBtn" class="w-full py-2.5 rounded-xl bg-[#007AFF] text-white font-bold cursor-pointer">${tr('建立全新空白書籍', 'Create New Blank Book', '新しい本を作成')}</button>
                    <div class="space-y-2">
                        ${combined.map((d) => `
                            <div class="p-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] flex items-center justify-between gap-2">
                                <button type="button" data-load-draft="${esc(d.id)}" class="flex-1 min-w-0 text-left cursor-pointer">
                                    <div class="font-bold text-slate-900 dark:text-white truncate">${esc(d.title || tr('未命名草稿', 'Untitled', '無題'))}</div>
                                    <div class="text-[10.5px] text-slate-500">${(d.pages || []).length} ${tr('頁', 'p', 'P')} · ${d.updatedAt ? new Date(d.updatedAt).toLocaleString() : ''}</div>
                                </button>
                                <button type="button" data-del-draft="${esc(d.id)}" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer">${SVG.trash}</button>
                            </div>
                        `).join('') || `<div class="py-8 text-center text-slate-400">${tr('尚無草稿紀錄', 'No drafts yet', '下書きはまだありません')}</div>`}
                    </div>
                </div>
            </div>
        `;
    }

    function renderVocabPickerSheetHtml() {
        const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
        const q = vocabSearchQ.trim().toLowerCase();
        const filtered = list.filter((w) => w && w.word && (!q || String(w.word).toLowerCase().includes(q) || String(w.meaning || '').toLowerCase().includes(q))).slice(0, 30);
        return `
            <div id="lzhStudioVocabBackdrop" class="fixed inset-0 z-[99] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
                <div class="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1C1C1E] p-5 space-y-3 shadow-2xl max-h-[80vh] overflow-y-auto text-xs">
                    <div class="flex items-center justify-between">
                        <h3 class="text-base font-bold text-slate-900 dark:text-white">${tr('插入單字卡區塊', 'Insert Vocab Card', '単語カードを挿入')}</h3>
                        <button type="button" id="lzhStudioVocabCloseBtn" class="p-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 cursor-pointer">${SVG.close}</button>
                    </div>
                    <button type="button" id="lzhStudioInsertManualVocabBtn" class="w-full py-2.5 rounded-xl bg-[#007AFF] text-white font-bold cursor-pointer">${tr('插入空白可編輯單字卡', 'Insert Blank Editable Vocab Card', '空の単語カードを挿入')}</button>
                    <input id="lzhStudioVocabSearch" type="search" value="${esc(vocabSearchQ)}" placeholder="${tr('從我的字庫搜尋單字...', 'Search my decks...', '自分の単語帳から検索...')}" class="w-full px-3 py-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] outline-none">
                    <div class="space-y-1.5 max-h-60 overflow-y-auto">
                        ${filtered.map((w, idx) => `
                            <button type="button" data-pick-vocab-idx="${idx}" class="w-full p-2.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#007AFF]/12 text-left cursor-pointer">
                                <div class="font-bold text-slate-900 dark:text-white">${esc(w.word)} <span class="font-mono text-[10.5px] text-slate-400">${esc(w.phonetic || '')}</span></div>
                                <div class="text-[11px] text-slate-500 truncate">${esc(w.meaning || '')}</div>
                            </button>
                        `).join('') || `<div class="py-6 text-center text-slate-400">${tr('找不到相符的字庫單字', 'No matching words', '単語が見つかりません')}</div>`}
                    </div>
                </div>
            </div>
        `;
    }

    function ensureModal() {
        let el = document.getElementById(STUDIO_MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = STUDIO_MODAL_ID;
        el.dataset.lzhFsIgnore = '1';
        el.className = 'hidden fixed inset-0 z-[94] bg-[#F2F2F7] dark:bg-black flex-col overflow-hidden';
        el.style.height = '100dvh';
        el.style.maxHeight = '100dvh';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        document.body.appendChild(el);
        return el;
    }

    function render() {
        const el = document.getElementById(STUDIO_MODAL_ID);
        if (!el || !isOpenFlag) return;
        const reader = global.LZHBookReader;
        const navTabs = [
            { id: 'templates', label: tr('範本', 'Templates', 'テンプレ'), icon: SVG.layout },
            { id: 'text', label: tr('文字', 'Text', '文字'), icon: SVG.type },
            { id: 'image', label: tr('插圖', 'Images', '画像'), icon: SVG.image },
            { id: 'draw', label: tr('手繪', 'Draw', '手描き'), icon: SVG.brush },
            { id: 'elements', label: tr('元件', 'Elements', '要素'), icon: SVG.shapes },
            { id: 'paper', label: tr('紙質', 'Paper', '紙質'), icon: SVG.paper }
        ];

        el.innerHTML = `
            <!-- 頂部 Canva 風極簡工具列 -->
            <header class="shrink-0 h-14 px-3 sm:px-4 bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-2"
                style="padding-top:env(safe-area-inset-top,0px);">
                <div class="flex items-center gap-2 min-w-0">
                    <button type="button" id="lzhStudioCloseBtn" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-sm font-semibold text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer shrink-0">
                        ${SVG.back}<span class="hidden sm:inline">${tr('返回', 'Back', '戻る')}</span>
                    </button>
                    <input id="lzhStudioTopTitle" type="text" maxlength="80" value="${esc(bookMeta.title)}" placeholder="${tr('未命名書籍（點此命名）', 'Untitled Book', '無題の本')}"
                        class="min-w-0 w-36 sm:w-56 px-2.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-xs sm:text-sm font-bold text-slate-900 dark:text-white outline-none truncate">
                    <span id="lzhStudioSaveBadge" class="hidden md:inline text-[10.5px] text-slate-400 shrink-0">${esc(saveStatusText)}</span>
                </div>

                <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    <button type="button" id="lzhStudioUndoBtn" ${historyPtr <= 0 ? 'disabled' : ''} title="Undo" class="p-2 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30 text-slate-700 dark:text-slate-200 cursor-pointer">${SVG.undo}</button>
                    <button type="button" id="lzhStudioRedoBtn" ${historyPtr >= historyStack.length - 1 ? 'disabled' : ''} title="Redo" class="p-2 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30 text-slate-700 dark:text-slate-200 cursor-pointer">${SVG.redo}</button>
                    <button type="button" id="lzhStudioDraftsBtn" title="${tr('草稿箱', 'Drafts', '下書き')}" class="p-2 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200 cursor-pointer">${SVG.folder}</button>
                    <button type="button" id="lzhStudioPreviewBtn" class="px-3 py-1.5 rounded-xl bg-black/[0.06] dark:bg-white/[0.1] text-slate-900 dark:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                        ${SVG.eye}<span class="hidden sm:inline">${tr('試翻預覽', 'Preview', 'プレビュー')}</span>
                    </button>
                    <button type="button" id="lzhStudioPublishOpenBtn" class="px-3.5 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold cursor-pointer">
                        ${editingBookId ? tr('更新上架', 'Update', '更新') : tr('發行', 'Publish', '出版')}
                    </button>
                </div>
            </header>

            <!-- 主工作區：左側工具欄 + 中央畫布 + 右側屬性欄（768px 以上三欄 Canva 佈局，手機維持充足畫布空間） -->
            <div class="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
                <!-- 左側分類工具 -->
                <aside class="shrink-0 md:w-64 lg:w-72 bg-white dark:bg-[#1C1C1E] border-b md:border-b-0 md:border-r border-black/[0.08] dark:border-white/[0.1] flex flex-col md:flex-row min-h-0">
                    <div class="flex md:flex-col items-center justify-around md:justify-start gap-1 p-1.5 border-b md:border-b-0 md:border-r border-black/[0.06] dark:border-white/[0.08] md:w-15 shrink-0">
                        ${navTabs.map((t) => `
                            <button type="button" data-studio-tab="${t.id}" class="flex-1 md:flex-none md:w-full py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${activeToolTab === t.id ? 'bg-[#007AFF]/12 text-[#007AFF]' : 'text-slate-500 dark:text-slate-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'}">
                                ${t.icon}<span>${esc(t.label)}</span>
                            </button>
                        `).join('')}
                    </div>
                    <div class="flex-1 min-h-0 max-h-32 md:max-h-none overflow-y-auto p-3">
                        ${renderToolPanelHtml()}
                    </div>
                </aside>

                <!-- 中央互動畫布區 -->
                <main id="lzhStudioStageBg" class="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-6 bg-[#E5E5EA] dark:bg-[#0B0B0D]">
                    ${renderCanvasStageHtml()}
                </main>

                <!-- 右側圖層與屬性編輯器 -->
                <aside class="shrink-0 md:w-60 lg:w-68 bg-white dark:bg-[#1C1C1E] border-t md:border-t-0 md:border-l border-black/[0.08] dark:border-white/[0.1] max-h-36 md:max-h-none overflow-y-auto p-3.5">
                    ${renderInspectorHtml()}
                </aside>
            </div>

            <!-- 底部多頁縮圖軌道（最多 120 頁） -->
            <footer class="shrink-0 bg-white/95 dark:bg-[#1C1C1E]/95 border-t border-black/[0.08] dark:border-white/[0.1] px-3 py-2"
                style="padding-bottom:calc(env(safe-area-inset-bottom,0px) + 8px);">
                <div class="flex items-center gap-2 overflow-x-auto">
                    <div class="flex items-center gap-1 pr-2 border-r border-black/[0.08] dark:border-white/[0.1] shrink-0">
                        <button type="button" id="lzhStudioAddPageBtn" title="${tr('新增頁面', 'Add Page', 'ページ追加')}" class="px-2.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">${SVG.plus}<span class="hidden sm:inline">${tr('加頁', 'Page', '追加')}</span></button>
                        <button type="button" id="lzhStudioDupPageBtn" title="${tr('複製目前頁', 'Duplicate Page', 'ページ複製')}" class="p-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-slate-700 dark:text-slate-200 cursor-pointer">${SVG.copy}</button>
                        <button type="button" id="lzhStudioMovePageL" ${currentPageIdx <= 1 ? 'disabled' : ''} title="${tr('頁序前移', 'Move Left', '前へ移動')}" class="p-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] disabled:opacity-30 cursor-pointer">${SVG.chevL}</button>
                        <button type="button" id="lzhStudioMovePageR" ${currentPageIdx === 0 || currentPageIdx >= pages.length - 1 ? 'disabled' : ''} title="${tr('頁序後移', 'Move Right', '後ろへ移動')}" class="p-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] disabled:opacity-30 cursor-pointer">${SVG.chevR}</button>
                        <button type="button" id="lzhStudioDelPageBtn" ${currentPageIdx === 0 || pages.length <= 2 ? 'disabled' : ''} title="${tr('刪除此頁', 'Delete Page', 'ページ削除')}" class="p-2 rounded-xl bg-rose-500/12 text-rose-600 disabled:opacity-30 cursor-pointer">${SVG.trash}</button>
                        <span class="text-[10.5px] font-mono font-bold text-slate-400 px-1.5">${pages.length}/${MAX_PAGES}</span>
                    </div>

                    <div class="flex items-center gap-2 py-0.5">
                        ${pages.map((p, idx) => {
                            const active = idx === currentPageIdx;
                            return `
                                <button type="button" data-studio-page="${idx}" class="shrink-0 flex flex-col items-center gap-1 cursor-pointer group">
                                    <div class="w-11 h-14 rounded-md overflow-hidden border-2 transition ${active ? 'border-[#007AFF] shadow-sm scale-105' : 'border-black/10 dark:border-white/15 opacity-80 group-hover:opacity-100'}">
                                        ${reader && typeof reader.renderScaledThumbnailHtml === 'function' ? reader.renderScaledThumbnailHtml(p, 44, 56) : ''}
                                    </div>
                                    <span class="text-[9.5px] font-mono font-bold ${active ? 'text-[#007AFF]' : 'text-slate-400'}">${idx === 0 ? tr('封面', 'Cov', '表紙') : `P.${idx}`}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            </footer>

            ${publishSheetOpen ? renderPublishSheetHtml() : ''}
            ${draftsSheetOpen ? renderDraftsSheetHtml() : ''}
            ${vocabPickerOpen ? renderVocabPickerSheetHtml() : ''}
        `;

        bindEvents(el);
        if (drawMode) initDrawCanvas();
    }

    // ===== 手繪插畫 Canvas 控制器 =====
    function initDrawCanvas() {
        const canvas = document.getElementById('lzhStudioDrawCanvas');
        const p = getCurrentPage();
        if (!canvas || !p) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const existingSrc = global.LZHBookReader ? global.LZHBookReader.resolveMediaSrc(p.drawingDataUrl) : p.drawingDataUrl;
        if (existingSrc) {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            };
            img.src = existingSrc;
        }

        let isDrawing = false;
        let lastPt = null;

        const getPt = (e) => {
            const rect = canvas.getBoundingClientRect();
            return {
                x: ((e.clientX - rect.left) / rect.width) * canvas.width,
                y: ((e.clientY - rect.top) / rect.height) * canvas.height
            };
        };

        const commitDrawingToPage = () => {
            try {
                let url = canvas.toDataURL('image/webp', 0.85);
                if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/png');
                p.drawingDataUrl = url;
                scheduleAutoSave();
            } catch (_) {}
        };

        canvas.onpointerdown = (e) => {
            e.preventDefault();
            canvas.setPointerCapture(e.pointerId);
            drawUndoStack.push(canvas.toDataURL('image/png'));
            if (drawUndoStack.length > 20) drawUndoStack.shift();
            isDrawing = true;
            lastPt = getPt(e);
            ctx.beginPath();
            ctx.moveTo(lastPt.x, lastPt.y);
        };

        canvas.onpointermove = (e) => {
            if (!isDrawing || !lastPt) return;
            e.preventDefault();
            const pt = getPt(e);
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (drawTool === 'eraser') {
                ctx.globalCompositeOperation = 'destination-out';
                ctx.lineWidth = drawWidth * 3.2;
                ctx.strokeStyle = 'rgba(0,0,0,1)';
            } else if (drawTool === 'highlighter') {
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = 0.28;
                ctx.lineWidth = drawWidth * 3.6;
                ctx.strokeStyle = drawColor;
            } else if (drawTool === 'marker') {
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = 0.88;
                ctx.lineWidth = drawWidth * 2.1;
                ctx.strokeStyle = drawColor;
            } else {
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = 1;
                ctx.lineWidth = drawWidth * 1.4;
                ctx.strokeStyle = drawColor;
            }
            ctx.beginPath();
            ctx.moveTo(lastPt.x, lastPt.y);
            ctx.lineTo(pt.x, pt.y);
            ctx.stroke();
            ctx.restore();
            lastPt = pt;
        };

        const finishStroke = () => {
            if (!isDrawing) return;
            isDrawing = false;
            lastPt = null;
            commitDrawingToPage();
        };
        canvas.onpointerup = finishStroke;
        canvas.onpointercancel = finishStroke;
    }

    // ===== 自由圖層拖曳／縮放／旋轉手勢 =====
    function attachCanvasPointerHandlers(el) {
        const stage = el.querySelector('#lzhStudioPageCanvas');
        if (!stage || drawMode) return;
        const p = getCurrentPage();
        if (!p) return;

        stage.onpointerdown = (e) => {
            const target = e.target;
            const rotateHandle = target.closest('[data-rotate]');
            const resizeHandle = target.closest('[data-resize]');
            const elNode = target.closest('[data-studio-el]');

            if (!elNode) {
                if (selectedElId) { selectedElId = null; render(); }
                return;
            }
            const id = elNode.getAttribute('data-studio-el');
            const item = (p.elements || []).find((x) => x.id === id);
            if (!item) return;

            const changedSel = selectedElId !== id;
            selectedElId = id;
            if (changedSel) {
                render();
                return;
            }
            if (item.locked) return;

            e.preventDefault();
            const rect = stage.getBoundingClientRect();
            const mode = rotateHandle ? 'rotate' : (resizeHandle ? `resize_${resizeHandle.getAttribute('data-resize')}` : 'move');
            dragState = {
                id,
                mode,
                rect,
                startX: e.clientX,
                startY: e.clientY,
                origX: Number(item.x) || 0,
                origY: Number(item.y) || 0,
                origW: Number(item.w) || 20,
                origH: Number(item.h) || 12,
                origRot: Number(item.rotation) || 0,
                moved: false
            };

            const onMove = (ev) => {
                if (!dragState) return;
                const dxPct = ((ev.clientX - dragState.startX) / dragState.rect.width) * 100;
                const dyPct = ((ev.clientY - dragState.startY) / dragState.rect.height) * 100;
                if (Math.abs(dxPct) > 0.3 || Math.abs(dyPct) > 0.3) dragState.moved = true;

                const snapV = document.getElementById('lzhStudioSnapV');
                const snapH = document.getElementById('lzhStudioSnapH');
                if (snapV) snapV.classList.add('hidden');
                if (snapH) snapH.classList.add('hidden');

                if (dragState.mode === 'move') {
                    let nx = dragState.origX + dxPct;
                    let ny = dragState.origY + dyPct;
                    // 置中磁吸參考線（±1.6% 吸附）
                    const cx = nx + item.w / 2;
                    const cy = ny + item.h / 2;
                    if (Math.abs(cx - 50) < 1.6) { nx = 50 - item.w / 2; if (snapV) snapV.classList.remove('hidden'); }
                    if (Math.abs(cy - 50) < 1.6) { ny = 50 - item.h / 2; if (snapH) snapH.classList.remove('hidden'); }
                    item.x = Number(Math.max(-10, Math.min(96, nx)).toFixed(2));
                    item.y = Number(Math.max(-10, Math.min(96, ny)).toFixed(2));
                } else if (dragState.mode === 'rotate') {
                    const cx = dragState.rect.left + ((item.x + item.w / 2) / 100) * dragState.rect.width;
                    const cy = dragState.rect.top + ((item.y + item.h / 2) / 100) * dragState.rect.height;
                    let deg = Math.round((Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90);
                    if (Math.abs(deg % 90) < 5) deg = Math.round(deg / 90) * 90;
                    item.rotation = deg;
                } else if (dragState.mode.startsWith('resize_')) {
                    const dir = dragState.mode.replace('resize_', '');
                    let nx = dragState.origX;
                    let ny = dragState.origY;
                    let nw = dragState.origW;
                    let nh = dragState.origH;
                    if (dir.includes('e')) nw = Math.max(6, dragState.origW + dxPct);
                    if (dir.includes('s')) nh = Math.max(3, dragState.origH + dyPct);
                    if (dir.includes('w')) {
                        const dw = Math.min(dragState.origW - 6, dxPct);
                        nx = dragState.origX + dw;
                        nw = dragState.origW - dw;
                    }
                    if (dir.includes('n')) {
                        const dh = Math.min(dragState.origH - 3, dyPct);
                        ny = dragState.origY + dh;
                        nh = dragState.origH - dh;
                    }
                    item.x = Number(nx.toFixed(2));
                    item.y = Number(ny.toFixed(2));
                    item.w = Number(Math.min(100, nw).toFixed(2));
                    item.h = Number(Math.min(100, nh).toFixed(2));
                }

                elNode.style.left = `${item.x}%`;
                elNode.style.top = `${item.y}%`;
                elNode.style.width = `${item.w}%`;
                elNode.style.height = `${item.h}%`;
                elNode.style.transform = `rotate(${item.rotation || 0}deg)`;
            };

            const onUp = () => {
                global.removeEventListener('pointermove', onMove);
                global.removeEventListener('pointerup', onUp);
                const snapV = document.getElementById('lzhStudioSnapV');
                const snapH = document.getElementById('lzhStudioSnapH');
                if (snapV) snapV.classList.add('hidden');
                if (snapH) snapH.classList.add('hidden');
                const didMove = dragState && dragState.moved;
                dragState = null;
                if (didMove) {
                    pushHistory();
                }
            };

            global.addEventListener('pointermove', onMove);
            global.addEventListener('pointerup', onUp);
        };
    }

    function bindEvents(el) {
        const closeBtn = el.querySelector('#lzhStudioCloseBtn');
        if (closeBtn) closeBtn.onclick = async () => { await persistDraftNow(false); close(); };

        const topTitle = el.querySelector('#lzhStudioTopTitle');
        if (topTitle) topTitle.oninput = () => { bookMeta.title = topTitle.value; scheduleAutoSave(); };

        const undoBtn = el.querySelector('#lzhStudioUndoBtn');
        const redoBtn = el.querySelector('#lzhStudioRedoBtn');
        if (undoBtn) undoBtn.onclick = undo;
        if (redoBtn) redoBtn.onclick = redo;

        const prevBtn = el.querySelector('#lzhStudioPreviewBtn');
        if (prevBtn) {
            prevBtn.onclick = () => {
                if (global.LZHBookReader) {
                    global.LZHBookReader.open(buildPreviewBookObject(), { isPreview: true });
                }
            };
        }

        const draftsBtn = el.querySelector('#lzhStudioDraftsBtn');
        if (draftsBtn) {
            draftsBtn.onclick = async () => {
                await persistDraftNow(false);
                draftsSheetOpen = true;
                render();
                try {
                    const res = await apiFetch('/v1/library/drafts', { timeoutMs: 4000 });
                    if (res && Array.isArray(res.drafts)) { cloudDrafts = res.drafts; if (draftsSheetOpen) render(); }
                } catch (_) {}
            };
        }

        const pubOpenBtn = el.querySelector('#lzhStudioPublishOpenBtn');
        if (pubOpenBtn) pubOpenBtn.onclick = () => { drawMode = false; publishSheetOpen = true; render(); };

        // 左側工具分頁
        el.querySelectorAll('[data-studio-tab]').forEach((b) => {
            b.onclick = () => {
                const next = b.getAttribute('data-studio-tab') || 'templates';
                activeToolTab = next;
                if (next !== 'draw') drawMode = false;
                render();
            };
        });

        // 套用範本
        el.querySelectorAll('[data-studio-tpl]').forEach((b) => {
            b.onclick = () => {
                const tpl = getPageTemplates().find((t) => t.id === b.getAttribute('data-studio-tpl'));
                const p = getCurrentPage();
                if (!tpl || !p) return;
                const built = tpl.build(bookMeta);
                p.paperStyle = built.paperStyle || 'ivory';
                p.bgColor = built.bgColor || '';
                p.elements = built.elements || [];
                selectedElId = null;
                drawMode = false;
                pushHistory();
                render();
            };
        });

        // 新增文字
        el.querySelectorAll('[data-studio-add-text]').forEach((b) => {
            b.onclick = () => {
                const kind = b.getAttribute('data-studio-add-text');
                const p = getCurrentPage();
                const isDark = p && (p.paperStyle === 'night' || (p.bgColor && /^#(0|1|2|3)/i.test(p.bgColor)));
                const col = isDark ? '#FFFFFF' : '#1C1917';
                if (kind === 'h1') addElementToCurrentPage({ type: 'text', x: 10, y: 14, w: 80, h: 12, text: tr('輸入主標題', 'Main Heading', '大見出し'), fontFamily: 'serif', fontSize: 26, fontWeight: '800', color: col });
                else if (kind === 'h2') addElementToCurrentPage({ type: 'text', x: 10, y: 26, w: 80, h: 9, text: tr('輸入副標題', 'Subheading', '小見出し'), fontFamily: 'sans', fontSize: 18, fontWeight: '700', color: col });
                else if (kind === 'quote') addElementToCurrentPage({ type: 'quote', x: 10, y: 40, w: 80, h: 18, text: tr('輸入重點摘錄或金句引言...', 'Add a highlighted quote...', '重要な引用文を入力...'), fontFamily: 'serif', fontSize: 13.5, borderColor: '#007AFF', color: col });
                else addElementToCurrentPage({ type: 'text', x: 10, y: 34, w: 80, h: 32, text: tr('點擊右側文字框開始書寫正文段落...', 'Start writing your paragraph here...', 'ここに本文を入力してください...'), fontFamily: 'serif', fontSize: 14, lineHeight: 1.75, color: col });
            };
        });

        // 圖片上傳壓縮
        const imgUp = el.querySelector('#lzhStudioImgUpload');
        if (imgUp) {
            imgUp.onchange = async () => {
                const file = imgUp.files && imgUp.files[0];
                if (!file) return;
                try {
                    toast(tr('正在壓縮並最佳化插圖（WebP ≤ 1.2 MB）...', 'Optimizing image...', '画像を最適化中...'), 'info');
                    const { dataUrl, width, height } = await compressImageFileToWebP(file);
                    const finalSrc = await uploadCompressedMediaOrFallback(dataUrl, file.name);
                    const aspect = width / Math.max(1, height);
                    const wPct = 70;
                    const hPct = Math.max(18, Math.min(72, Math.round((wPct / aspect) * 0.75)));
                    addElementToCurrentPage({ type: 'image', x: 15, y: 16, w: wPct, h: hPct, src: finalSrc, fit: 'cover', borderRadius: 12 });
                    toast(tr('插圖已加入書頁！可自由拖曳縮放與旋轉', 'Illustration added to page!', 'イラストを追加しました！'), 'success');
                } catch (err) {
                    toast(err.message || tr('圖片處理失敗', 'Image failed', '画像処理エラー'), 'error');
                }
            };
        }
        const emptyImgBtn = el.querySelector('#lzhStudioAddEmptyImgFrame');
        if (emptyImgBtn) emptyImgBtn.onclick = () => addElementToCurrentPage({ type: 'image', x: 12, y: 14, w: 76, h: 38, src: '', fit: 'cover', borderRadius: 12 });

        // 手繪工具事件
        const toggleDraw = el.querySelector('#lzhStudioToggleDrawBtn');
        if (toggleDraw) {
            toggleDraw.onclick = () => {
                drawMode = !drawMode;
                if (drawMode) selectedElId = null;
                else pushHistory();
                render();
            };
        }
        el.querySelectorAll('[data-studio-draw-tool]').forEach((b) => {
            b.onclick = () => { drawTool = b.getAttribute('data-studio-draw-tool') || 'pen'; drawMode = true; render(); };
        });
        const dWidth = el.querySelector('#lzhStudioDrawWidth');
        if (dWidth) dWidth.oninput = () => { drawWidth = Number(dWidth.value) || 5; };
        el.querySelectorAll('[data-studio-draw-color]').forEach((b) => {
            b.onclick = () => { drawColor = b.getAttribute('data-studio-draw-color') || '#1C1917'; if (drawTool === 'eraser') drawTool = 'pen'; drawMode = true; render(); };
        });
        const dColPick = el.querySelector('#lzhStudioDrawColorPicker');
        if (dColPick) dColPick.oninput = () => { drawColor = dColPick.value; if (drawTool === 'eraser') drawTool = 'pen'; };
        const dUndo = el.querySelector('#lzhStudioDrawUndoBtn');
        if (dUndo) {
            dUndo.onclick = () => {
                const p = getCurrentPage();
                if (!p || drawUndoStack.length === 0) return;
                p.drawingDataUrl = drawUndoStack.pop();
                render();
            };
        }
        const dClear = el.querySelector('#lzhStudioDrawClearBtn');
        if (dClear) {
            dClear.onclick = () => {
                const p = getCurrentPage();
                if (!p) return;
                p.drawingDataUrl = '';
                drawUndoStack = [];
                pushHistory();
                render();
            };
        }

        // 幾何形狀與單字卡
        const openVocabBtn = el.querySelector('#lzhStudioOpenVocabPickerBtn');
        if (openVocabBtn) openVocabBtn.onclick = () => { vocabPickerOpen = true; render(); };
        el.querySelectorAll('[data-studio-add-shape]').forEach((b) => {
            b.onclick = () => {
                const kind = b.getAttribute('data-studio-add-shape');
                if (kind === 'divider') addElementToCurrentPage({ type: 'divider', x: 12, y: 48, w: 76, h: 2, color: '#007AFF' });
                else if (kind === 'circle') addElementToCurrentPage({ type: 'shape', shapeKind: 'circle', x: 35, y: 35, w: 28, h: 21, bgColor: 'rgba(0,122,255,0.14)', borderColor: '#007AFF' });
                else if (kind === 'frame') addElementToCurrentPage({ type: 'shape', shapeKind: 'frame', x: 8, y: 8, w: 84, h: 84, color: '#007AFF', borderRadius: 12 });
                else addElementToCurrentPage({ type: 'shape', shapeKind: kind, x: 16, y: 36, w: 68, h: 22, bgColor: 'rgba(0,122,255,0.1)', borderColor: 'rgba(0,122,255,0.35)', borderRadius: 14 });
            };
        });

        // 紙質設定
        el.querySelectorAll('[data-studio-paper]').forEach((b) => {
            b.onclick = () => {
                const p = getCurrentPage();
                if (!p) return;
                p.paperStyle = b.getAttribute('data-studio-paper') || 'ivory';
                p.bgColor = '';
                pushHistory();
                render();
            };
        });
        const bgPick = el.querySelector('#lzhStudioPageBgPicker');
        if (bgPick) {
            bgPick.onchange = () => {
                const p = getCurrentPage();
                if (!p) return;
                p.bgColor = bgPick.value;
                pushHistory();
                render();
            };
        }
        const applyAllPaper = el.querySelector('#lzhStudioApplyPaperAllBtn');
        if (applyAllPaper) {
            applyAllPaper.onclick = () => {
                const cur = getCurrentPage();
                if (!cur) return;
                pages.forEach((pg, idx) => {
                    if (idx === 0 && pg.role === 'cover') return;
                    pg.paperStyle = cur.paperStyle;
                    pg.bgColor = cur.bgColor;
                });
                pushHistory();
                render();
                toast(tr('已套用至全書所有內頁', 'Applied paper style to all content pages', '全本文ページへ適用しました'), 'success');
            };
        }

        // 頁碼與縮圖操作
        el.querySelectorAll('[data-studio-page]').forEach((b) => {
            b.onclick = () => {
                currentPageIdx = Number(b.getAttribute('data-studio-page')) || 0;
                selectedElId = null;
                drawUndoStack = [];
                render();
            };
        });
        const addPg = el.querySelector('#lzhStudioAddPageBtn');
        const dupPg = el.querySelector('#lzhStudioDupPageBtn');
        const mvL = el.querySelector('#lzhStudioMovePageL');
        const mvR = el.querySelector('#lzhStudioMovePageR');
        const delPg = el.querySelector('#lzhStudioDelPageBtn');
        if (addPg) addPg.onclick = () => addNewPage(false);
        if (dupPg) dupPg.onclick = () => addNewPage(true);
        if (mvL) mvL.onclick = () => moveCurrentPage(-1);
        if (mvR) mvR.onclick = () => moveCurrentPage(1);
        if (delPg) delPg.onclick = deleteCurrentPage;

        // 右側屬性欄事件
        const pageTitleInp = el.querySelector('#lzhStudioPageTitleInp');
        if (pageTitleInp) {
            pageTitleInp.oninput = () => {
                const p = getCurrentPage();
                if (p) { p.title = pageTitleInp.value; scheduleAutoSave(); }
            };
        }
        const selEl = getSelectedElement();
        if (selEl) {
            const upB = el.querySelector('#lzhElLayerUp');
            const dnB = el.querySelector('#lzhElLayerDown');
            const dupB = el.querySelector('#lzhElDupBtn');
            const lkB = el.querySelector('#lzhElLockBtn');
            const dlB = el.querySelector('#lzhElDelBtn');
            if (upB) upB.onclick = () => reorderElementLayer(selEl, 'up');
            if (dnB) dnB.onclick = () => reorderElementLayer(selEl, 'down');
            if (dupB) {
                dupB.onclick = () => {
                    const copy = JSON.parse(JSON.stringify(selEl));
                    copy.id = uid('el');
                    copy.x = Math.min(84, (Number(copy.x) || 0) + 4);
                    copy.y = Math.min(84, (Number(copy.y) || 0) + 4);
                    addElementToCurrentPage(copy);
                };
            }
            if (lkB) lkB.onclick = () => { selEl.locked = !selEl.locked; pushHistory(); render(); };
            if (dlB) {
                dlB.onclick = () => {
                    const p = getCurrentPage();
                    if (!p) return;
                    p.elements = (p.elements || []).filter((x) => x.id !== selEl.id);
                    selectedElId = null;
                    pushHistory();
                    render();
                };
            }

            const tInp = el.querySelector('#lzhElTextInp');
            if (tInp) {
                let textRaf = 0;
                let textComp = false;
                const syncTextPreview = () => {
                    if (textRaf) return;
                    textRaf = requestAnimationFrame(() => {
                        textRaf = 0;
                        const node = el.querySelector(`[data-studio-el="${CSS.escape(selEl.id)}"]`);
                        if (node && global.LZHBookReader) {
                            const innerEl = { ...selEl, x: 0, y: 0, w: 100, h: 100, rotation: 0, zIndex: 1 };
                            const wrap = node.querySelector(':scope > div');
                            if (wrap) wrap.innerHTML = global.LZHBookReader.renderPageCanvasHtml({ paperStyle: 'pure_white', bgColor: 'transparent', elements: [innerEl] }, { interactive: false, scale: 0.96, showFooter: false });
                        }
                    });
                };
                tInp.oncompositionstart = () => { textComp = true; };
                tInp.oncompositionend = () => {
                    textComp = false;
                    selEl.text = tInp.value;
                    syncTextPreview();
                    scheduleAutoSave();
                };
                tInp.oninput = () => {
                    selEl.text = tInp.value;
                    if (!textComp) syncTextPreview();
                    scheduleAutoSave();
                };
                tInp.onblur = () => pushHistory();
            }
            const fSel = el.querySelector('#lzhElFontSel');
            if (fSel) fSel.onchange = () => { selEl.fontFamily = fSel.value; pushHistory(); render(); };
            const fSz = el.querySelector('#lzhElFontSize');
            if (fSz) fSz.onchange = () => { selEl.fontSize = Math.max(9, Math.min(72, Number(fSz.value) || 15)); pushHistory(); render(); };
            const bBtn = el.querySelector('#lzhElBoldBtn');
            if (bBtn) bBtn.onclick = () => { selEl.fontWeight = (Number(selEl.fontWeight) >= 700 || selEl.fontWeight === 'bold') ? '400' : '800'; pushHistory(); render(); };
            const iBtn = el.querySelector('#lzhElItalicBtn');
            if (iBtn) iBtn.onclick = () => { selEl.fontStyle = selEl.fontStyle === 'italic' ? 'normal' : 'italic'; pushHistory(); render(); };
            el.querySelectorAll('[data-el-align]').forEach((b) => {
                b.onclick = () => { selEl.textAlign = b.getAttribute('data-el-align') || 'left'; pushHistory(); render(); };
            });
            const colInp = el.querySelector('#lzhElColorInp');
            if (colInp) colInp.onchange = () => { selEl.color = colInp.value; pushHistory(); render(); };
            const bgInp = el.querySelector('#lzhElBgInp');
            if (bgInp) bgInp.onchange = () => { selEl.bgColor = bgInp.value; pushHistory(); render(); };
            const clrBg = el.querySelector('#lzhElClearBgBtn');
            if (clrBg) clrBg.onclick = () => { selEl.bgColor = 'transparent'; pushHistory(); render(); };

            const repImg = el.querySelector('#lzhElReplaceImgInp');
            if (repImg) {
                repImg.onchange = async () => {
                    const file = repImg.files && repImg.files[0];
                    if (!file) return;
                    try {
                        const { dataUrl } = await compressImageFileToWebP(file);
                        selEl.src = await uploadCompressedMediaOrFallback(dataUrl, file.name);
                        pushHistory();
                        render();
                    } catch (err) { toast(err.message || '圖片更新失敗', 'error'); }
                };
            }
            el.querySelectorAll('[data-el-fit]').forEach((b) => {
                b.onclick = () => { selEl.fit = b.getAttribute('data-el-fit') || 'cover'; pushHistory(); render(); };
            });
            const radInp = el.querySelector('#lzhElRadiusInp');
            if (radInp) radInp.onchange = () => { selEl.borderRadius = Number(radInp.value) || 0; pushHistory(); render(); };

            const shCol = el.querySelector('#lzhElShapeColorInp');
            if (shCol) {
                shCol.onchange = () => {
                    if (selEl.type === 'divider' || selEl.shapeKind === 'frame') selEl.color = shCol.value;
                    else selEl.bgColor = shCol.value;
                    pushHistory();
                    render();
                };
            }
            const bdCol = el.querySelector('#lzhElBorderColorInp');
            if (bdCol) bdCol.onchange = () => { selEl.borderColor = bdCol.value; pushHistory(); render(); };

            const vW = el.querySelector('#lzhElVocabWord');
            const vP = el.querySelector('#lzhElVocabPhonetic');
            const vM = el.querySelector('#lzhElVocabMeaning');
            const vS = el.querySelector('#lzhElVocabSentence');
            if (vW) vW.oninput = () => { selEl.word = vW.value; scheduleAutoSave(); };
            if (vP) vP.oninput = () => { selEl.phonetic = vP.value; scheduleAutoSave(); };
            if (vM) vM.oninput = () => { selEl.meaning = vM.value; scheduleAutoSave(); };
            if (vS) vS.oninput = () => { selEl.sentence = vS.value; scheduleAutoSave(); };
            [vW, vP, vM, vS].forEach((x) => { if (x) x.onblur = () => { pushHistory(); render(); }; });

            const opInp = el.querySelector('#lzhElOpacityInp');
            if (opInp) opInp.onchange = () => { selEl.opacity = Math.max(0.15, Math.min(1, Number(opInp.value) / 100)); pushHistory(); render(); };
        }

        // 發行彈窗事件
        if (publishSheetOpen) {
            const pBg = el.querySelector('#lzhStudioPubBackdrop');
            const pCls = el.querySelector('#lzhStudioPubCloseBtn');
            if (pBg) pBg.onclick = (e) => { if (e.target === pBg) { publishSheetOpen = false; render(); } };
            if (pCls) pCls.onclick = () => { publishSheetOpen = false; render(); };
            const pt = el.querySelector('#lzhPubTitle');
            const ptype = el.querySelector('#lzhPubType');
            const psub = el.querySelector('#lzhPubSubtitle');
            const psum = el.querySelector('#lzhPubSummary');
            const pdeck = el.querySelector('#lzhPubDeckSel');
            const pprice = el.querySelector('#lzhPubPrice');
            if (pt) pt.oninput = () => { bookMeta.title = pt.value; };
            if (ptype) ptype.onchange = () => { bookMeta.bookType = ptype.value; render(); };
            if (psub) psub.oninput = () => { bookMeta.subtitle = psub.value; };
            if (psum) psum.oninput = () => { bookMeta.summary = psum.value; };
            if (pdeck) pdeck.onchange = () => { bookMeta.selectedDeckCategory = pdeck.value; };
            if (pprice) pprice.oninput = () => { bookMeta.priceCoins = Number(pprice.value) || 50; };
            el.querySelectorAll('[data-pub-mode]').forEach((b) => {
                b.onclick = () => { bookMeta.publishMode = b.getAttribute('data-pub-mode') || 'donate'; render(); };
            });
            el.querySelectorAll('[data-pub-prevpages]').forEach((b) => {
                b.onclick = () => { bookMeta.previewPages = Number(b.getAttribute('data-pub-prevpages')) || 2; render(); };
            });
            const subBtn = el.querySelector('#lzhStudioConfirmPublishBtn');
            if (subBtn) subBtn.onclick = submitPublishOrUpdate;
        }

        // 草稿箱事件
        if (draftsSheetOpen) {
            const dBg = el.querySelector('#lzhStudioDraftsBackdrop');
            const dCls = el.querySelector('#lzhStudioDraftsCloseBtn');
            if (dBg) dBg.onclick = (e) => { if (e.target === dBg) { draftsSheetOpen = false; render(); } };
            if (dCls) dCls.onclick = () => { draftsSheetOpen = false; render(); };
            const newBtn = el.querySelector('#lzhStudioNewBlankBookBtn');
            if (newBtn) {
                newBtn.onclick = () => {
                    const blank = createBlankBookState();
                    editingBookId = null;
                    activeDraftId = null;
                    bookMeta = blank.meta;
                    pages = blank.pages;
                    currentPageIdx = 0;
                    selectedElId = null;
                    draftsSheetOpen = false;
                    historyStack = [];
                    historyPtr = -1;
                    pushHistory();
                    render();
                };
            }
            el.querySelectorAll('[data-load-draft]').forEach((b) => {
                b.onclick = () => {
                    const did = b.getAttribute('data-load-draft');
                    const localHit = loadLocalDrafts().find((x) => x.id === did);
                    const cloudHit = cloudDrafts.find((x) => x.id === did);
                    const src = localHit || (cloudHit ? { ...cloudHit.draftData, id: cloudHit.id, bookId: cloudHit.bookId } : null);
                    if (!src || !Array.isArray(src.pages)) return;
                    activeDraftId = src.id;
                    editingBookId = src.bookId || null;
                    bookMeta = { ...createBlankBookState().meta, ...(src.bookMeta || {}) };
                    pages = src.pages;
                    currentPageIdx = 0;
                    selectedElId = null;
                    draftsSheetOpen = false;
                    historyStack = [];
                    historyPtr = -1;
                    pushHistory();
                    render();
                };
            });
            el.querySelectorAll('[data-del-draft]').forEach((b) => {
                b.onclick = async () => {
                    const did = b.getAttribute('data-del-draft');
                    saveLocalDrafts(loadLocalDrafts().filter((x) => x.id !== did));
                    cloudDrafts = cloudDrafts.filter((x) => x.id !== did);
                    if (/^[0-9a-f-]{36}$/i.test(did)) {
                        apiFetch(`/v1/library/drafts/${encodeURIComponent(did)}`, { method: 'DELETE' }).catch(() => {});
                    }
                    render();
                };
            });
        }

        // 單字卡挑選器事件
        if (vocabPickerOpen) {
            const vBg = el.querySelector('#lzhStudioVocabBackdrop');
            const vCls = el.querySelector('#lzhStudioVocabCloseBtn');
            if (vBg) vBg.onclick = (e) => { if (e.target === vBg) { vocabPickerOpen = false; render(); } };
            if (vCls) vCls.onclick = () => { vocabPickerOpen = false; render(); };
            const vMan = el.querySelector('#lzhStudioInsertManualVocabBtn');
            if (vMan) {
                vMan.onclick = () => {
                    vocabPickerOpen = false;
                    addElementToCurrentPage({ type: 'vocab', x: 8, y: 24, w: 84, h: 18, word: 'vocabulary', phonetic: '/vəˈkæbjəleri/', meaning: tr('字彙、詞彙量', 'body of words', '語彙'), sentence: '', bgColor: '#FFFFFF', borderColor: 'rgba(0,122,255,0.28)', borderRadius: 12 });
                };
            }
            const vSrch = el.querySelector('#lzhStudioVocabSearch');
            if (vSrch) {
                vSrch.oninput = () => {
                    vocabSearchQ = vSrch.value || '';
                    render();
                    const rf = document.getElementById('lzhStudioVocabSearch');
                    if (rf) { rf.focus(); rf.setSelectionRange(vocabSearchQ.length, vocabSearchQ.length); }
                };
            }
            const list = Array.isArray(global.wordList) ? global.wordList : (Array.isArray(global.words) ? global.words : []);
            const q = vocabSearchQ.trim().toLowerCase();
            const filtered = list.filter((w) => w && w.word && (!q || String(w.word).toLowerCase().includes(q) || String(w.meaning || '').toLowerCase().includes(q))).slice(0, 30);
            el.querySelectorAll('[data-pick-vocab-idx]').forEach((b) => {
                b.onclick = () => {
                    const item = filtered[Number(b.getAttribute('data-pick-vocab-idx'))];
                    if (!item) return;
                    vocabPickerOpen = false;
                    addElementToCurrentPage({
                        type: 'vocab',
                        x: 8, y: 24, w: 84, h: 18,
                        word: String(item.word || ''),
                        phonetic: String(item.phonetic || ''),
                        meaning: String(item.meaning || ''),
                        sentence: String(item.sentence || ''),
                        bgColor: '#FFFFFF',
                        borderColor: 'rgba(0,122,255,0.25)',
                        borderRadius: 12
                    });
                };
            });
        }

        attachCanvasPointerHandlers(el);
    }

    function handleKeyDown(e) {
        if (!isOpenFlag) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            if (e.shiftKey) redo();
            else undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
            e.preventDefault();
            redo();
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElId && !drawMode) {
            const p = getCurrentPage();
            const el = getSelectedElement();
            if (p && el && !el.locked) {
                p.elements = (p.elements || []).filter((x) => x.id !== el.id);
                selectedElId = null;
                pushHistory();
                render();
            }
        }
    }

    function open(options = {}) {
        studioCallbacks = options || {};
        editingBookId = null;
        activeDraftId = null;
        selectedElId = null;
        drawMode = false;
        publishSheetOpen = false;
        draftsSheetOpen = false;
        vocabPickerOpen = false;
        activeToolTab = 'templates';
        drawUndoStack = [];

        if (options.editBook && typeof options.editBook === 'object') {
            const eb = options.editBook;
            editingBookId = eb.id || null;
            bookMeta = {
                title: eb.title || '',
                subtitle: eb.subtitle || '',
                summary: eb.summary || '',
                bookType: eb.bookType || 'story',
                publishMode: eb.publishMode || 'donate',
                priceCoins: Number(eb.priceCoins) || 50,
                previewPages: Math.max(1, Math.min(5, Number(eb.previewPages) || 2)),
                coverStyle: eb.coverStyle || 'classic_navy',
                languageTag: eb.languageTag || getLang(),
                selectedDeckCategory: Array.from(getLocalDeckMap().keys())[0] || ''
            };
            pages = global.LZHBookReader
                ? JSON.parse(JSON.stringify(global.LZHBookReader.normalizeBookToPages(eb)))
                : createBlankBookState().pages;
            saveStatusText = tr('編輯已上架著作', 'Editing published book', '出版済み作品を編集中');
        } else {
            const recentLocal = loadLocalDrafts()[0];
            if (!options.fresh && recentLocal && Array.isArray(recentLocal.pages) && recentLocal.pages.length >= 2 && !recentLocal.bookId) {
                activeDraftId = recentLocal.id;
                bookMeta = { ...createBlankBookState().meta, ...(recentLocal.bookMeta || {}) };
                pages = JSON.parse(JSON.stringify(recentLocal.pages));
                saveStatusText = tr('已還原上次草稿', 'Draft restored', '下書きを復元しました');
            } else {
                const blank = createBlankBookState();
                bookMeta = blank.meta;
                pages = blank.pages;
                saveStatusText = tr('新書工作室就緒', 'Studio ready', 'スタジオ準備完了');
            }
        }

        currentPageIdx = 0;
        historyStack = [];
        historyPtr = -1;
        pushHistory();

        isOpenFlag = true;
        const modal = ensureModal();
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        global.addEventListener('keydown', handleKeyDown);
        render();
    }

    function close() {
        isOpenFlag = false;
        drawMode = false;
        if (autoSaveTimer) { clearTimeout(autoSaveTimer); autoSaveTimer = null; }
        global.removeEventListener('keydown', handleKeyDown);
        const modal = document.getElementById(STUDIO_MODAL_ID);
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    global.LZHBookStudio = {
        open,
        close,
        isOpen: () => isOpenFlag,
        MAX_PAGES,
        MAX_IMAGE_BYTES
    };
})(typeof window !== 'undefined' ? window : globalThis);

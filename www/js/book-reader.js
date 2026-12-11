/**
 * LZHCard v16.3.0 — 擬真 3D 翻頁書本閱讀器與共用書頁渲染引擎 (js/book-reader.js)
 *
 * 特色：
 * - 支援立體封面翻開 3D 動畫、桌機／橫屏雙頁對開（含書脊立體陰影與紙緣疊層厚度）、手機直屏單頁手勢翻頁
 * - 支援一鍵切換「擬真翻頁模式 ↔ 純淨捲動閱讀模式」
 * - 完整支援 6 種紙張材質（米白／羊皮紙／純白／格線／點陣／夜間深色）與 4 種字體風格
 * - 100% 向下相容舊版章節書與單字書（自動分頁呈現），並完整保留書頁內「點字即查＋一鍵收錄進單字庫」
 * - 支援作者自訂付費試閱頁數（1~5 頁），翻過試閱界線呈現書籍內建解鎖頁
 * - 繁中／英文／日文三語支援、Apple HIG 極簡風格、零 Emoji 堆砌
 */
(function (global) {
    'use strict';

    const READER_MODAL_ID = 'lzhBookReaderFullscreenModal';
    const PROGRESS_LS_KEY = 'lzh_library_reader_progress_v1';
    const TAP_TRANSLATE_LS_KEY = 'lzh_book_reader_tap_trans_v1';
    const STYLE_ID = 'lzhBookReaderStyles';

    const PAPER_STYLES = {
        ivory: {
            id: 'ivory',
            labelZh: '米白閱讀紙',
            labelEn: 'Ivory Paper',
            labelJa: 'アイボリー紙',
            bg: '#FAF7F0',
            text: '#1C1917',
            muted: '#78716C',
            pattern: 'radial-gradient(rgba(120,100,70,0.03) 1px, transparent 0)',
            patternSize: '18px 18px'
        },
        parchment: {
            id: 'parchment',
            labelZh: '暖羊皮紙',
            labelEn: 'Warm Parchment',
            labelJa: '羊皮紙',
            bg: '#F2E7D3',
            text: '#292017',
            muted: '#6E5D4B',
            pattern: 'radial-gradient(ellipse at center, rgba(255,250,240,0.45) 0%, rgba(168,136,92,0.12) 100%)',
            patternSize: '100% 100%'
        },
        pure_white: {
            id: 'pure_white',
            labelZh: '極簡純白',
            labelEn: 'Pure White',
            labelJa: 'ピュアホワイト',
            bg: '#FFFFFF',
            text: '#0F172A',
            muted: '#64748B',
            pattern: 'none',
            patternSize: 'auto'
        },
        grid: {
            id: 'grid',
            labelZh: '筆記本格線',
            labelEn: 'Study Grid',
            labelJa: '方眼ノート',
            bg: '#FCFBF8',
            text: '#1E293B',
            muted: '#64748B',
            pattern: 'linear-gradient(to right, rgba(15,23,42,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.06) 1px, transparent 1px)',
            patternSize: '20px 20px'
        },
        dot: {
            id: 'dot',
            labelZh: '點陣手帳紙',
            labelEn: 'Dot Journal',
            labelJa: 'ドット方眼',
            bg: '#FDFCF9',
            text: '#1E293B',
            muted: '#64748B',
            pattern: 'radial-gradient(rgba(15,23,42,0.15) 1px, transparent 0)',
            patternSize: '18px 18px'
        },
        night: {
            id: 'night',
            labelZh: '夜間深色紙',
            labelEn: 'Night Paper',
            labelJa: 'ダーク紙面',
            bg: '#18181B',
            text: '#F4F4F5',
            muted: '#A1A1AA',
            pattern: 'none',
            patternSize: 'auto'
        }
    };

    const FONT_FAMILIES = {
        sans: {
            id: 'sans',
            labelZh: '現代無襯線',
            labelEn: 'Modern Sans',
            labelJa: 'ゴシック体',
            css: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Noto Sans TC', 'PingFang TC', sans-serif"
        },
        serif: {
            id: 'serif',
            labelZh: '書卷明體',
            labelEn: 'Book Serif',
            labelJa: '明朝体',
            css: "'Noto Serif TC', 'Songti TC', Georgia, 'Times New Roman', serif"
        },
        hand: {
            id: 'hand',
            labelZh: '手寫筆記',
            labelEn: 'Handwritten',
            labelJa: '手書き風',
            css: "'Klee One', 'BiauKai', 'DFKai-SB', 'KaiTi', cursive, serif"
        },
        mono: {
            id: 'mono',
            labelZh: '等寬程式碼',
            labelEn: 'Monospace',
            labelJa: '等幅フォント',
            css: "'SF Mono', ui-monospace, Menlo, Consolas, monospace"
        }
    };

    const COVER_PALETTES = {
        classic_navy: { bg: '#1E3A5F', accent: '#93C5FD', text: '#FFFFFF' },
        warm_parchment: { bg: '#D6C7AE', accent: '#78350F', text: '#1C1917' },
        forest_linen: { bg: '#274C3E', accent: '#A7F3D0', text: '#FFFFFF' },
        crimson_foil: { bg: '#7F1D2C', accent: '#FDE68A', text: '#FFFFFF' },
        slate_mono: { bg: '#1F2937', accent: '#E5E7EB', text: '#FFFFFF' },
        indigo_night: { bg: '#312E81', accent: '#C7D2FE', text: '#FFFFFF' }
    };

    const SVG = {
        back: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
        prev: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
        next: '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
        bookOpen: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
        scroll: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="13" y2="16"/></svg>',
        list: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
        lock: '<svg class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
        coin: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10"/></svg>',
        flag: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
        download: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        close: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        edit: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        translate: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>',
        volume: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
    };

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

    function getApiBase() {
        return (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE)
            ? global.LZH_API_BASE.replace(/\/+$/, '')
            : 'https://lzhcard-server.tailee5605.ts.net';
    }

    function resolveMediaSrc(src) {
        const s = String(src || '').trim();
        if (!s) return '';
        if (s.startsWith('data:') || s.startsWith('http://') || s.startsWith('https://') || s.startsWith('blob:')) return s;
        if (s.startsWith('/v1/')) return `${getApiBase()}${s}`;
        return s;
    }

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        const st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = `
            .lzh-book-stage { perspective: 2000px; }
            .lzh-book-cover-3d {
                transform-style: preserve-3d;
                transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.4s ease;
                box-shadow: -10px 14px 32px rgba(0,0,0,0.28), 6px 0 0 #E7E5E4, 9px 2px 0 #D6D3D1, 12px 4px 12px rgba(0,0,0,0.18);
            }
            .lzh-book-cover-3d:hover { transform: rotateY(-8deg) translateY(-2px); }
            .lzh-book-cover-3d.opening { transform: rotateY(-108deg) scale(1.03); opacity: 0.25; }
            .lzh-book-spread {
                transform-style: preserve-3d;
                box-shadow: 0 22px 54px -12px rgba(0,0,0,0.34), 0 0 0 1px rgba(0,0,0,0.08);
            }
            .lzh-book-page-left {
                box-shadow: inset -18px 0 26px -14px rgba(0,0,0,0.16), -4px 0 0 rgba(0,0,0,0.06), -7px 0 0 rgba(0,0,0,0.03);
            }
            .lzh-book-page-right {
                box-shadow: inset 18px 0 26px -14px rgba(0,0,0,0.16), 4px 0 0 rgba(0,0,0,0.06), 7px 0 0 rgba(0,0,0,0.03);
            }
            .lzh-book-page-single {
                box-shadow: inset 14px 0 22px -12px rgba(0,0,0,0.16), 5px 0 0 rgba(214,211,209,0.9), 8px 2px 0 rgba(168,162,158,0.6), 0 18px 40px -10px rgba(0,0,0,0.25);
            }
            @keyframes lzhPageFlipNext {
                0% { transform: rotateY(22deg) scale(0.985); opacity: 0.55; }
                100% { transform: rotateY(0deg) scale(1); opacity: 1; }
            }
            @keyframes lzhPageFlipPrev {
                0% { transform: rotateY(-22deg) scale(0.985); opacity: 0.55; }
                100% { transform: rotateY(0deg) scale(1); opacity: 1; }
            }
            .lzh-flip-anim-next { animation: lzhPageFlipNext 0.36s cubic-bezier(0.22, 1, 0.36, 1); transform-origin: left center; }
            .lzh-flip-anim-prev { animation: lzhPageFlipPrev 0.36s cubic-bezier(0.22, 1, 0.36, 1); transform-origin: right center; }
            .lzh-book-word-btn {
                display: inline;
                padding: 0;
                margin: 0;
                background: transparent;
                border: 0;
                border-bottom: 1px dotted currentColor;
                opacity: 0.96;
                cursor: pointer;
                font: inherit;
                color: inherit;
                transition: color 0.12s ease, border-color 0.12s ease;
            }
            .lzh-book-word-btn:hover { color: #007AFF; border-bottom-color: #007AFF; }
        `;
        document.head.appendChild(st);
    }

    function tokenizeInteractiveText(rawText, interactive = true) {
        const safe = esc(rawText || '').replace(/\r\n/g, '\n');
        if (!interactive) return safe.replace(/\n/g, '<br>');
        const linked = safe.replace(/([A-Za-z][A-Za-z'-]{1,})/g, '<button type="button" data-book-word="$1" class="lzh-book-word-btn">$1</button>');
        return linked.replace(/\n/g, '<br>');
    }

    function getPaperStyleCss(page) {
        const ps = PAPER_STYLES[page?.paperStyle] || PAPER_STYLES.ivory;
        const bg = page?.bgColor || ps.bg;
        const patternCss = ps.pattern && ps.pattern !== 'none'
            ? `background-image:${ps.pattern};background-size:${ps.patternSize};`
            : '';
        return {
            css: `background-color:${bg};color:${ps.text};${patternCss}`,
            textColor: ps.text,
            mutedColor: ps.muted,
            isDarkPaper: page?.paperStyle === 'night' || (typeof bg === 'string' && /^#(0|1|2|3)/i.test(bg))
        };
    }

    function buildDefaultCoverPage(book) {
        const pal = COVER_PALETTES[book?.coverStyle] || COVER_PALETTES.classic_navy;
        return {
            id: 'auto_cover',
            role: 'cover',
            title: book?.title || tr('未命名書籍', 'Untitled Book', '無題の本'),
            paperStyle: 'pure_white',
            bgColor: pal.bg,
            elements: [
                {
                    id: 'cov_line_top',
                    type: 'divider',
                    x: 12, y: 12, w: 76, h: 1,
                    color: pal.accent,
                    opacity: 0.55,
                    zIndex: 1
                },
                {
                    id: 'cov_tag',
                    type: 'text',
                    x: 12, y: 16, w: 76, h: 7,
                    text: String(book?.subtitle || tr('冒險者圖書館典藏', 'Grand Library Edition', '冒険者図書館蔵書')),
                    fontFamily: 'sans',
                    fontSize: 12,
                    fontWeight: '700',
                    textAlign: 'left',
                    color: pal.accent,
                    opacity: 0.9,
                    zIndex: 2
                },
                {
                    id: 'cov_title',
                    type: 'text',
                    x: 12, y: 28, w: 76, h: 30,
                    text: String(book?.title || tr('未命名書籍', 'Untitled Book', '無題の本')),
                    fontFamily: 'serif',
                    fontSize: 28,
                    fontWeight: '800',
                    textAlign: 'left',
                    lineHeight: 1.32,
                    color: pal.text,
                    zIndex: 3
                },
                {
                    id: 'cov_author',
                    type: 'text',
                    x: 12, y: 78, w: 76, h: 10,
                    text: `${tr('作者', 'By', '著者')} · ${String(book?.authorName || tr('旅者', 'Traveler', '旅人'))}`,
                    fontFamily: 'sans',
                    fontSize: 13,
                    fontWeight: '600',
                    textAlign: 'left',
                    color: pal.text,
                    opacity: 0.85,
                    zIndex: 4
                },
                {
                    id: 'cov_line_btm',
                    type: 'divider',
                    x: 12, y: 90, w: 76, h: 1,
                    color: pal.accent,
                    opacity: 0.45,
                    zIndex: 1
                }
            ]
        };
    }

    function paginateChaptersToPages(chapters) {
        const out = [];
        const CHARS_PER_PAGE = 540;
        (chapters || []).forEach((ch, chIdx) => {
            const title = String(ch?.title || tr(`第 ${chIdx + 1} 章`, `Chapter ${chIdx + 1}`, `第${chIdx + 1}章`)).trim();
            const body = String(ch?.body || '').trim();
            if (!body) return;
            const paras = body.split(/\n+/).map((p) => p.trim()).filter(Boolean);
            const chunks = [];
            let cur = '';
            for (const p of paras) {
                if (cur && (cur.length + p.length > CHARS_PER_PAGE)) {
                    chunks.push(cur);
                    cur = p;
                } else {
                    cur = cur ? `${cur}\n\n${p}` : p;
                }
            }
            if (cur) chunks.push(cur);
            chunks.forEach((chunkText, subIdx) => {
                const els = [];
                if (subIdx === 0) {
                    els.push({
                        id: `ch_${chIdx}_h`,
                        type: 'text',
                        x: 9, y: 8, w: 82, h: 10,
                        text: title,
                        fontFamily: 'serif',
                        fontSize: 18,
                        fontWeight: '800',
                        textAlign: 'left',
                        lineHeight: 1.35,
                        color: '#1C1917',
                        zIndex: 2
                    });
                    els.push({
                        id: `ch_${chIdx}_div`,
                        type: 'divider',
                        x: 9, y: 18.5, w: 28, h: 1,
                        color: '#007AFF',
                        opacity: 0.6,
                        zIndex: 1
                    });
                }
                els.push({
                    id: `ch_${chIdx}_b_${subIdx}`,
                    type: 'text',
                    x: 9, y: subIdx === 0 ? 22 : 10, w: 82, h: subIdx === 0 ? 70 : 82,
                    text: chunkText,
                    fontFamily: 'serif',
                    fontSize: 14,
                    fontWeight: '400',
                    textAlign: 'left',
                    lineHeight: 1.75,
                    color: '#1C1917',
                    zIndex: 2
                });
                out.push({
                    id: `auto_ch_${chIdx}_${subIdx}`,
                    role: 'page',
                    title: subIdx === 0 ? title : `${title} (${subIdx + 1})`,
                    paperStyle: 'ivory',
                    elements: els
                });
            });
        });
        return out;
    }

    function paginateVocabCardsToPages(vocabCards) {
        const out = [];
        const PER_PAGE = 5;
        const list = Array.isArray(vocabCards) ? vocabCards : [];
        for (let i = 0; i < list.length; i += PER_PAGE) {
            const slice = list.slice(i, i + PER_PAGE);
            const pageNum = Math.floor(i / PER_PAGE) + 1;
            const els = [
                {
                    id: `voc_hdr_${pageNum}`,
                    type: 'text',
                    x: 8, y: 6, w: 84, h: 7,
                    text: tr(`單字精選 · 第 ${pageNum} 頁`, `Vocabulary · Page ${pageNum}`, `単語リスト・${pageNum}ページ`),
                    fontFamily: 'sans',
                    fontSize: 13,
                    fontWeight: '700',
                    color: '#007AFF',
                    zIndex: 2
                }
            ];
            slice.forEach((c, idx) => {
                els.push({
                    id: `voc_card_${i + idx}`,
                    type: 'vocab',
                    x: 8,
                    y: 14 + idx * 15.8,
                    w: 84,
                    h: 14.2,
                    word: String(c.word || ''),
                    phonetic: String(c.phonetic || ''),
                    meaning: String(c.meaning || ''),
                    sentence: String(c.sentence || ''),
                    bgColor: '#FFFFFF',
                    borderColor: 'rgba(15,23,42,0.1)',
                    color: '#0F172A',
                    borderRadius: 12,
                    zIndex: 3
                });
            });
            out.push({
                id: `auto_vocab_${pageNum}`,
                role: 'page',
                title: tr(`單字清單 (${i + 1}-${i + slice.length})`, `Words ${i + 1}-${i + slice.length}`, `単語 ${i + 1}-${i + slice.length}`),
                paperStyle: 'dot',
                elements: els
            });
        }
        return out;
    }

    function normalizeBookToPages(book) {
        if (!book) return [];
        const existingPages = Array.isArray(book.pages) && book.pages.length > 0 ? book.pages : [];
        let result = [];

        if (existingPages.length > 0) {
            result = existingPages.slice();
            if (result[0]?.role !== 'cover') {
                result.unshift(buildDefaultCoverPage(book));
            }
            // 若為單字書且有詞表但尚未收錄單字頁，將單字頁自動接在作者自訂圖文頁後方
            if (book.bookType === 'vocab_book' && Array.isArray(book.vocabCards) && book.vocabCards.length > 0) {
                const hasVocabEl = result.some((p) => Array.isArray(p.elements) && p.elements.some((e) => e.type === 'vocab'));
                if (!hasVocabEl) {
                    result.push(...paginateVocabCardsToPages(book.vocabCards));
                }
            }
        } else {
            result.push(buildDefaultCoverPage(book));
            if (book.bookType === 'vocab_book') {
                result.push(...paginateVocabCardsToPages(book.vocabCards || []));
            } else {
                result.push(...paginateChaptersToPages(book.chapters || []));
            }
        }

        if (result.length === 1) {
            result.push({
                id: 'empty_page_1',
                role: 'page',
                title: tr('第 1 頁', 'Page 1', '1ページ'),
                paperStyle: 'ivory',
                elements: [{
                    id: 'empty_txt',
                    type: 'text',
                    x: 12, y: 40, w: 76, h: 20,
                    text: book.summary || tr('本書尚無正文內容。', 'No pages yet.', '本文がありません。'),
                    fontFamily: 'serif',
                    fontSize: 14,
                    textAlign: 'center',
                    color: '#64748B',
                    zIndex: 1
                }]
            });
        }
        return result;
    }

    function renderElementHtml(el, { interactive = true, scale = 1, fontScale = 1 } = {}) {
        const x = Number(el.x) || 0;
        const y = Number(el.y) || 0;
        const w = Math.max(2, Number(el.w) || 20);
        const h = Math.max(1, Number(el.h) || 10);
        const rot = Number(el.rotation) || 0;
        const z = Number(el.zIndex) || 1;
        const op = el.opacity !== undefined ? Math.max(0.05, Math.min(1, Number(el.opacity))) : 1;
        const fontDef = FONT_FAMILIES[el.fontFamily] || FONT_FAMILIES.sans;
        const baseStyle = `position:absolute;left:${x}%;top:${y}%;width:${w}%;height:${h}%;transform:rotate(${rot}deg);z-index:${z};opacity:${op};box-sizing:border-box;`;

        if (el.type === 'divider') {
            return `<div style="${baseStyle}display:flex;align-items:center;"><div style="width:100%;height:${Math.max(1, Math.round(2 * scale))}px;background:${esc(el.color || '#94A3B8')};border-radius:999px;"></div></div>`;
        }

        if (el.type === 'shape') {
            const kind = el.shapeKind || 'rounded';
            const radius = kind === 'circle' ? '50%' : (kind === 'pill' ? '9999px' : (kind === 'rect' ? '0px' : `${Math.round((Number(el.borderRadius) || 14) * scale)}px`));
            const bg = kind === 'frame' ? 'transparent' : esc(el.bgColor || 'rgba(0,122,255,0.12)');
            const border = el.borderColor ? `border:${Math.max(1, Math.round(1.5 * scale))}px solid ${esc(el.borderColor)};` : (kind === 'frame' ? `border:${Math.max(1.5, Math.round(2 * scale))}px solid ${esc(el.color || '#007AFF')};` : '');
            return `<div style="${baseStyle}background:${bg};border-radius:${radius};${border}"></div>`;
        }

        if (el.type === 'image') {
            const src = resolveMediaSrc(el.src);
            const r = Math.round((Number(el.borderRadius) || 8) * scale);
            const fit = el.fit === 'contain' ? 'contain' : 'cover';
            const border = el.borderColor ? `border:1.5px solid ${esc(el.borderColor)};` : '';
            if (!src) {
                return `<div style="${baseStyle}border-radius:${r}px;background:rgba(148,163,184,0.15);border:1px dashed rgba(148,163,184,0.5);display:flex;align-items:center;justify-content:center;font-size:${Math.max(9, Math.round(11 * scale))}px;color:#94A3B8;">${esc(tr('插圖位', 'Image', '画像'))}</div>`;
            }
            return `<div style="${baseStyle}border-radius:${r}px;overflow:hidden;${border}"><img src="${esc(src)}" alt="" draggable="false" style="width:100%;height:100%;object-fit:${fit};display:block;"></div>`;
        }

        if (el.type === 'vocab') {
            const r = Math.round((Number(el.borderRadius) || 12) * scale);
            const pad = Math.max(4, Math.round(9 * scale));
            const titleSz = Math.max(9, Math.round(14 * scale * fontScale));
            const subSz = Math.max(8, Math.round(11 * scale * fontScale));
            const bg = esc(el.bgColor || 'rgba(255,255,255,0.92)');
            const bd = esc(el.borderColor || 'rgba(15,23,42,0.12)');
            const col = esc(el.color || '#0F172A');
            const wordHtml = interactive && el.word
                ? `<button type="button" data-book-word="${esc(el.word)}" class="lzh-book-word-btn" style="font-weight:800;font-size:${titleSz}px;color:${col};">${esc(el.word)}</button>`
                : `<span style="font-weight:800;font-size:${titleSz}px;color:${col};">${esc(el.word || '')}</span>`;
            return `
                <div style="${baseStyle}background:${bg};border:1px solid ${bd};border-radius:${r}px;padding:${pad}px;overflow:hidden;display:flex;flex-direction:column;justify-content:center;gap:${Math.max(1, Math.round(2 * scale))}px;font-family:${FONT_FAMILIES.sans.css};">
                    <div style="display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;">
                        <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${wordHtml}</span>
                        ${el.phonetic ? `<span style="font-family:${FONT_FAMILIES.mono.css};font-size:${Math.max(7, subSz - 1)}px;color:#64748B;flex-shrink:0;">${esc(el.phonetic)}</span>` : ''}
                    </div>
                    <div style="font-size:${subSz}px;color:${col};opacity:0.84;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(el.meaning || '')}</div>
                    ${el.sentence ? `<div style="font-size:${Math.max(7, subSz - 1)}px;color:#64748B;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${tokenizeInteractiveText(el.sentence, interactive)}</div>` : ''}
                </div>
            `;
        }

        if (el.type === 'quote') {
            const fs = Math.max(8, Math.round((Number(el.fontSize) || 13) * scale * fontScale));
            const pad = Math.max(4, Math.round(10 * scale));
            return `
                <div style="${baseStyle}padding:${pad}px ${pad}px ${pad}px ${Math.round(pad * 1.4)}px;border-left:${Math.max(2, Math.round(3 * scale))}px solid ${esc(el.borderColor || '#007AFF')};background:${esc(el.bgColor || 'rgba(0,122,255,0.06)')};border-radius:0 ${Math.round(10 * scale)}px ${Math.round(10 * scale)}px 0;font-family:${fontDef.css};font-size:${fs}px;line-height:${Number(el.lineHeight) || 1.6};color:${esc(el.color || '#1E293B')};font-style:italic;overflow:hidden;word-break:break-word;">
                    ${tokenizeInteractiveText(el.text || '', interactive)}
                </div>
            `;
        }

        // Default: text
        const fs = Math.max(7, Math.round((Number(el.fontSize) || 15) * scale * fontScale));
        const lh = Number(el.lineHeight) || 1.65;
        const align = el.textAlign || 'left';
        const weight = el.fontWeight || '400';
        const styleF = el.fontStyle || 'normal';
        const bg = el.bgColor && el.bgColor !== 'transparent' ? `background:${esc(el.bgColor)};padding:${Math.max(2, Math.round(6 * scale))}px;border-radius:${Math.round((Number(el.borderRadius) || 8) * scale)}px;` : '';
        return `
            <div style="${baseStyle}${bg}font-family:${fontDef.css};font-size:${fs}px;font-weight:${esc(weight)};font-style:${esc(styleF)};text-align:${esc(align)};line-height:${lh};color:${esc(el.color || '#1C1917')};overflow:hidden;word-break:break-word;">
                ${tokenizeInteractiveText(el.text || '', interactive)}
            </div>
        `;
    }

    function renderPageCanvasHtml(page, { pageNumber = null, totalPages = null, interactive = true, scale = 1, fontScale = 1, showFooter = true } = {}) {
        const paper = getPaperStyleCss(page);
        const elements = Array.isArray(page?.elements) ? page.elements.slice().sort((a, b) => (Number(a.zIndex) || 1) - (Number(b.zIndex) || 1)) : [];
        const drawSrc = resolveMediaSrc(page?.drawingDataUrl);

        return `
            <div class="relative w-full h-full overflow-hidden select-text" style="${paper.css}">
                ${elements.map((el) => renderElementHtml(el, { interactive, scale, fontScale })).join('')}
                ${drawSrc ? `<img src="${esc(drawSrc)}" alt="" draggable="false" class="pointer-events-none absolute inset-0 w-full h-full object-contain" style="z-index:260;">` : ''}
                ${showFooter && page?.role !== 'cover' && pageNumber !== null ? `
                    <div class="pointer-events-none absolute bottom-2.5 left-0 right-0 flex items-center justify-between px-5 text-[10px] font-mono" style="color:${paper.mutedColor};z-index:270;">
                        <span class="truncate max-w-[65%]">${esc(page?.title || '')}</span>
                        <span>${pageNumber}${totalPages ? ` / ${totalPages}` : ''}</span>
                    </div>
                ` : ''}
            </div>
        `;
    }

    function renderScaledThumbnailHtml(page, boxW = 44, boxH = 58) {
        const baseW = 360;
        const baseH = 480;
        const sx = boxW / baseW;
        const sy = boxH / baseH;
        const inner = renderPageCanvasHtml(page, { interactive: false, scale: 0.92, showFooter: false });
        return `
            <div style="position:relative;width:${boxW}px;height:${boxH}px;overflow:hidden;">
                <div style="position:absolute;top:0;left:0;width:${baseW}px;height:${baseH}px;transform:scale(${sx.toFixed(4)},${sy.toFixed(4)});transform-origin:top left;pointer-events:none;">
                    ${inner}
                </div>
            </div>
        `;
    }

    // ===== 閱讀器互動狀態 =====
    let isOpenFlag = false;
    let activeBook = null;
    let readerOptions = {};
    let pages = [];
    let isCoverClosed = true;
    let currentPageIdx = 1; // 1-based into pages[] (0 is cover)
    let viewMode = 'flip'; // 'flip' | 'scroll'
    let fontScale = 1.0;
    let tocOpen = false;
    let tapTranslateEnabled = true;
    try {
        const savedTap = localStorage.getItem(TAP_TRANSLATE_LS_KEY);
        if (savedTap === '0' || savedTap === 'false') tapTranslateEnabled = false;
    } catch (_) {}
    let wordPopup = null;
    let lookupSeq = 0;
    let flipAnimClass = '';
    let coverOpeningAnim = false;
    let touchStartX = null;
    let touchStartY = null;
    let lastSwipeMoved = false;

    function loadSavedPageIndex(bookId) {
        if (!bookId) return 0;
        try {
            const raw = localStorage.getItem(PROGRESS_LS_KEY);
            const map = raw ? JSON.parse(raw) : {};
            return Number(map[bookId]) || 0;
        } catch (_) {
            return 0;
        }
    }

    function savePageIndex(bookId, idx) {
        if (!bookId || readerOptions.isPreview) return;
        try {
            const raw = localStorage.getItem(PROGRESS_LS_KEY);
            const map = raw ? JSON.parse(raw) : {};
            map[bookId] = idx;
            localStorage.setItem(PROGRESS_LS_KEY, JSON.stringify(map));
        } catch (_) {}
    }

    function isSpreadViewport() {
        return global.innerWidth >= 860;
    }

    function getMaxAccessiblePageIdx() {
        if (!activeBook) return pages.length - 1;
        const owned = Boolean(activeBook.isOwned || activeBook.isAuthor || activeBook.isFree || readerOptions.isPreview);
        if (owned || !activeBook.locked) return pages.length - 1;
        // 封面 (0) + 前 previewPages 頁，超過則導向解鎖頁 (idx === pages.length)
        return pages.length;
    }

    function hasPaywallPage() {
        if (!activeBook || readerOptions.isPreview) return false;
        const owned = Boolean(activeBook.isOwned || activeBook.isAuthor || activeBook.isFree);
        return Boolean(activeBook.locked && !owned);
    }

    function detectReaderWordLang(word) {
        const s = String(word || '');
        if (/[\u3040-\u30ff]/.test(s)) return 'ja';
        if (/[\u4e00-\u9faf]/.test(s)) return 'zh-TW';
        return 'en';
    }

    function speakReaderWord(word) {
        const clean = String(word || '').trim();
        if (!clean) return;
        const lang = detectReaderWordLang(clean);
        const speechLang = lang === 'ja' ? 'ja-JP' : (lang === 'zh-TW' ? 'zh-TW' : 'en-US');
        try {
            if (typeof global.speakWord === 'function') {
                global.speakWord(clean, speechLang);
                return;
            }
        } catch (_) {}
        try {
            if (typeof speechSynthesis !== 'undefined') {
                speechSynthesis.cancel();
                const u = new SpeechSynthesisUtterance(clean);
                u.lang = speechLang;
                u.rate = 0.96;
                speechSynthesis.speak(u);
            }
        } catch (_) {}
    }

    function extractReaderWordAtPoint(clientX, clientY) {
        try {
            if (global.FloatingTranslator && typeof global.FloatingTranslator.extractWordAtPoint === 'function') {
                const hit = global.FloatingTranslator.extractWordAtPoint(clientX, clientY);
                if (hit && hit.word) return hit;
            }
        } catch (_) {}
        let textNode = null;
        let offset = 0;
        try {
            if (typeof document.caretPositionFromPoint === 'function') {
                const pos = document.caretPositionFromPoint(clientX, clientY);
                if (pos && pos.offsetNode && pos.offsetNode.nodeType === 3) {
                    textNode = pos.offsetNode;
                    offset = pos.offset;
                }
            } else if (typeof document.caretRangeFromPoint === 'function') {
                const range = document.caretRangeFromPoint(clientX, clientY);
                if (range && range.startContainer && range.startContainer.nodeType === 3) {
                    textNode = range.startContainer;
                    offset = range.startOffset;
                }
            }
        } catch (_) {}
        if (!textNode || !textNode.nodeValue) return null;
        const text = String(textNode.nodeValue);
        const safeOff = Math.max(0, Math.min(text.length - 1, offset));
        const ch = text[safeOff] || '';
        if (!ch || /\s/.test(ch)) return null;

        // 英文單字展開
        if (/[a-zA-Z'-]/.test(ch)) {
            let s = safeOff;
            let e = safeOff + 1;
            while (s > 0 && /[a-zA-Z'-]/.test(text[s - 1])) s--;
            while (e < text.length && /[a-zA-Z'-]/.test(text[e])) e++;
            const w = text.slice(s, e).replace(/^['-]+|['-]+$/g, '');
            return w.length >= 2 ? { word: w, sentence: text.slice(Math.max(0, s - 32), Math.min(text.length, e + 32)).trim() } : null;
        }
        // 中日文分詞（優先使用原生 Intl.Segmenter）
        if (/[\u3040-\u30ff\u4e00-\u9faf]/.test(ch)) {
            const segLocale = /[\u3040-\u30ff]/.test(text) ? 'ja' : 'zh-Hant';
            try {
                if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
                    const seg = new Intl.Segmenter(segLocale, { granularity: 'word' });
                    for (const part of seg.segment(text)) {
                        if (safeOff >= part.index && safeOff < part.index + part.segment.length) {
                            const w = String(part.segment || '').trim();
                            if (w && /[\u3040-\u30ff\u4e00-\u9faf]/.test(w)) {
                                return { word: w, sentence: text.slice(Math.max(0, part.index - 20), Math.min(text.length, part.index + w.length + 20)).trim() };
                            }
                        }
                    }
                }
            } catch (_) {}
            const w = text.slice(safeOff, Math.min(text.length, safeOff + 2)).replace(/[^\u3040-\u30ff\u4e00-\u9faf]/g, '');
            return w ? { word: w, sentence: text.slice(Math.max(0, safeOff - 16), Math.min(text.length, safeOff + 18)).trim() } : null;
        }
        return null;
    }

    async function lookupWord(rawWord, contextSentence = '') {
        const clean = String(rawWord || '').replace(/[^a-zA-Z\u3040-\u30ff\u4e00-\u9faf'-]/g, '').trim();
        const isCjk = /[\u3040-\u30ff\u4e00-\u9faf]/.test(clean);
        if (!clean || (!isCjk && clean.length < 2)) return;

        const mySeq = ++lookupSeq;
        const wordLang = detectReaderWordLang(clean);
        let meaning = '';
        let phonetic = '';
        let pos = '';
        let sourceTag = '';

        // 1. 極速離線／本機字庫查詢
        try {
            if (global.LZHDictionary && typeof global.LZHDictionary.lookup === 'function') {
                const hit = global.LZHDictionary.lookup(clean.toLowerCase());
                if (hit) {
                    meaning = hit.meaning || hit.zh || '';
                    phonetic = hit.phonetic || '';
                    pos = hit.pos || '';
                    sourceTag = tr('離線詞典', 'Offline Dict', 'オフライン辞書');
                }
            }
        } catch (_) {}
        if (!meaning && Array.isArray(global.wordList)) {
            const localHit = global.wordList.find((w) => w && String(w.word || '').toLowerCase() === clean.toLowerCase());
            if (localHit) {
                meaning = localHit.meaning || '';
                phonetic = localHit.phonetic || '';
                pos = localHit.pos || '';
                sourceTag = tr('我的字庫', 'My Deck', '単語帳');
            }
        }

        wordPopup = {
            word: clean,
            meaning: meaning || tr('正在即時翻譯釋義...', 'Translating...', '翻訳中...'),
            phonetic,
            pos,
            lang: wordLang,
            loading: !meaning,
            sourceTag
        };
        render();

        // 2. 若本機未命中，或介面母語與本機中文不同，使用內建獨立三語翻譯管線（不依賴外部懸浮翻譯開關）
        if (!meaning || getLang() !== 'zh-TW') {
            try {
                let remoteHit = null;
                if (global.FloatingTranslator && typeof global.FloatingTranslator.lookupTrilingualWord === 'function') {
                    remoteHit = await global.FloatingTranslator.lookupTrilingualWord(clean, wordLang, contextSentence);
                }
                if (mySeq !== lookupSeq || !isOpenFlag) return;
                if (remoteHit && (remoteHit.meaning || remoteHit.translation)) {
                    wordPopup = {
                        word: clean,
                        meaning: String(remoteHit.meaning || remoteHit.translation || '').trim(),
                        phonetic: String(remoteHit.phonetic || remoteHit.reading || phonetic || '').trim(),
                        pos: String(remoteHit.pos || pos || '').trim(),
                        lang: wordLang,
                        loading: false,
                        sourceTag: tr('內建點詞翻譯', 'Tap Translate', 'タップ翻訳')
                    };
                    render();
                    return;
                }
            } catch (_) {}

            // 3. 免金鑰公開辭典／翻譯保底（確保任何單字皆可即時譯出）
            if (!meaning) {
                try {
                    const uiLang = getLang();
                    const sl = wordLang === 'ja' ? 'ja' : (wordLang === 'zh-TW' ? 'zh-TW' : 'en');
                    let tl = uiLang === 'ja' ? 'ja' : (uiLang === 'en' ? 'en' : 'zh-TW');
                    if (sl === tl) tl = sl === 'en' ? 'zh-TW' : 'en';
                    const resp = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${encodeURIComponent(`${sl}|${tl}`)}`);
                    if (resp.ok) {
                        const data = await resp.json();
                        const trans = String(data?.responseData?.translatedText || '').trim();
                        if (mySeq === lookupSeq && isOpenFlag && trans && trans.toLowerCase() !== clean.toLowerCase()) {
                            wordPopup = {
                                word: clean,
                                meaning: trans,
                                phonetic,
                                pos,
                                lang: wordLang,
                                loading: false,
                                sourceTag: tr('即時翻譯', 'Instant Translate', '即時翻訳')
                            };
                            render();
                            return;
                        }
                    }
                } catch (_) {}
            }

            if (mySeq === lookupSeq && isOpenFlag && wordPopup && wordPopup.loading) {
                wordPopup.loading = false;
                wordPopup.meaning = tr('暫無即時釋義，可直接收錄至單字庫', 'No translation found — save to deck to complete later', '訳が見つかりません（単語帳に追加可能）');
                render();
            }
        }
    }

    function saveLookedUpWord() {
        if (!wordPopup) return;
        const list = Array.isArray(global.wordList) ? global.wordList : [];
        const deckName = tr('閱讀收錄字庫', 'Reading Vocabulary', '読書単語帳');
        const exists = list.some((w) => w && w.category === deckName && String(w.word || '').toLowerCase() === wordPopup.word.toLowerCase());
        if (!exists) {
            list.push({
                id: `lib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                word: wordPopup.word,
                meaning: wordPopup.meaning,
                phonetic: wordPopup.phonetic || '',
                pos: '',
                sentence: '',
                translation: '',
                category: deckName,
                state: 'new',
                createdAt: Date.now()
            });
            if (typeof global.saveStorage === 'function') global.saveStorage();
            if (typeof global.renderCategoryDropdown === 'function') global.renderCategoryDropdown();
        }
        if (typeof global.showToast === 'function') {
            global.showToast(
                exists
                    ? tr(`「${wordPopup.word}」已在閱讀收錄字庫中`, `"${wordPopup.word}" is already saved`, `「${wordPopup.word}」はすでに登録済みです`)
                    : tr(`已將「${wordPopup.word}」收錄至閱讀單字庫`, `Saved "${wordPopup.word}" to your deck`, `「${wordPopup.word}」を単語帳に追加しました`),
                'success'
            );
        }
        wordPopup = null;
        render();
    }

    function turnPage(delta) {
        if (isCoverClosed) {
            if (delta > 0) openFromCover();
            return;
        }
        const spread = isSpreadViewport();
        const step = spread ? 2 : 1;
        const maxIdx = getMaxAccessiblePageIdx();
        let next = currentPageIdx + (delta > 0 ? step : -step);

        if (next < 1) {
            isCoverClosed = true;
            flipAnimClass = 'lzh-flip-anim-prev';
            wordPopup = null;
            render();
            return;
        }
        if (spread && next % 2 === 0 && next < maxIdx) {
            next = Math.max(1, next - 1);
        }
        if (next > maxIdx) next = maxIdx;
        if (next === currentPageIdx) return;

        currentPageIdx = next;
        flipAnimClass = delta > 0 ? 'lzh-flip-anim-next' : 'lzh-flip-anim-prev';
        wordPopup = null;
        savePageIndex(activeBook?.id, currentPageIdx);
        render();
    }

    function jumpToPage(idx) {
        const maxIdx = getMaxAccessiblePageIdx();
        if (idx <= 0) {
            isCoverClosed = true;
            tocOpen = false;
            render();
            return;
        }
        isCoverClosed = false;
        let target = Math.max(1, Math.min(maxIdx, idx));
        if (isSpreadViewport() && target % 2 === 0 && target < pages.length) {
            target = Math.max(1, target - 1);
        }
        currentPageIdx = target;
        tocOpen = false;
        wordPopup = null;
        savePageIndex(activeBook?.id, currentPageIdx);
        render();
    }

    function openFromCover() {
        coverOpeningAnim = true;
        render();
        setTimeout(() => {
            coverOpeningAnim = false;
            isCoverClosed = false;
            const saved = loadSavedPageIndex(activeBook?.id);
            currentPageIdx = saved >= 1 && saved < pages.length ? saved : 1;
            if (isSpreadViewport() && currentPageIdx % 2 === 0) currentPageIdx = Math.max(1, currentPageIdx - 1);
            flipAnimClass = 'lzh-flip-anim-next';
            render();
        }, 320);
    }

    function renderPaywallPageHtml() {
        const b = activeBook;
        const total = Number(b?.totalPages) || pages.length;
        return `
            <div class="w-full h-full flex flex-col items-center justify-center text-center p-8 bg-[#FAF7F0] dark:bg-[#1C1C1E] text-slate-900 dark:text-white space-y-4">
                <div class="w-14 h-14 rounded-2xl bg-black/[0.06] dark:bg-white/[0.08] flex items-center justify-center text-[#007AFF]">
                    ${SVG.lock}
                </div>
                <div class="space-y-1.5 max-w-xs">
                    <h4 class="text-base font-extrabold">${tr('試閱頁結束 · 買下全書永久解鎖', 'Preview Ended · Unlock Full Book', '試し読み終了・全文をアンロック')}</h4>
                    <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        ${tr(`作者開放前 ${b?.previewPages || 2} 頁免費試閱（全冊共 ${total} 頁）。購買後永久收藏於書櫃並防重複扣款，80% 金幣直接支持原作者。`, `Preview covers ${b?.previewPages || 2} pages (${total} total). Buy once for lifetime access — 80% goes to the author.`, `試し読みは最初の ${b?.previewPages || 2} ページ（全 ${total} ページ）。購入後は永久に閲覧できます。`)}
                    </p>
                </div>
                <button type="button" id="lzhReaderPaywallBuyBtn" class="px-6 py-3 rounded-2xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer">
                    ${SVG.coin}<span>${tr(`以 ${b?.priceCoins || 0} 金幣購買全書`, `Unlock for ${b?.priceCoins || 0} Coins`, `${b?.priceCoins || 0} コインで購入`)}</span>
                </button>
            </div>
        `;
    }

    function renderSinglePageSlot(pageIdx, sideClass) {
        const paywall = hasPaywallPage();
        if (pageIdx === pages.length && paywall) {
            return `<div class="relative w-full h-full rounded-r-2xl overflow-hidden ${sideClass}">${renderPaywallPageHtml()}</div>`;
        }
        const page = pages[pageIdx];
        if (!page) {
            return `<div class="relative w-full h-full bg-[#F5F2EB] dark:bg-[#161618] flex items-center justify-center text-xs text-slate-400 ${sideClass}">${tr('全書完', 'The End', '完')}</div>`;
        }
        const totalContentPages = Math.max(1, pages.length - 1);
        return `
            <div class="relative w-full h-full overflow-hidden ${sideClass}">
                ${renderPageCanvasHtml(page, {
                    pageNumber: pageIdx,
                    totalPages: activeBook?.totalPages ? Math.max(totalContentPages, activeBook.totalPages - 1) : totalContentPages,
                    interactive: true,
                    scale: isSpreadViewport() ? 1 : 0.92,
                    fontScale
                })}
            </div>
        `;
    }

    function renderFlipStageHtml() {
        const coverPage = pages[0] || buildDefaultCoverPage(activeBook);
        const totalContentPages = Math.max(1, pages.length - 1);

        if (isCoverClosed) {
            const owned = Boolean(activeBook?.isOwned || activeBook?.isAuthor || activeBook?.isFree || readerOptions.isPreview);
            return `
                <div class="lzh-book-stage flex-1 min-h-0 flex flex-col items-center justify-center p-5 gap-6 overflow-hidden">
                    <div id="lzhReaderCoverTap" class="lzh-book-cover-3d ${coverOpeningAnim ? 'opening' : ''} relative w-[min(78vw,340px)] aspect-[3/4] rounded-r-2xl rounded-l-[5px] overflow-hidden cursor-pointer select-none border border-black/15">
                        <!-- 書脊立體折痕 -->
                        <div class="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-black/30 via-white/15 to-transparent z-[280]"></div>
                        ${renderPageCanvasHtml(coverPage, { interactive: false, scale: 0.94, showFooter: false })}
                    </div>
                    <div class="flex flex-col items-center gap-2.5 text-center">
                        <div class="text-xs text-slate-500 dark:text-slate-400">
                            ${esc(activeBook?.authorName || tr('旅者', 'Traveler', '旅人'))} · ${tr(`共 ${activeBook?.totalPages || pages.length} 頁`, `${activeBook?.totalPages || pages.length} pages`, `全 ${activeBook?.totalPages || pages.length} ページ`)}
                            ${!owned ? ` · ${tr(`試閱前 ${activeBook?.previewPages || 2} 頁`, `Preview ${activeBook?.previewPages || 2}p`, `試し読み ${activeBook?.previewPages || 2}P`)}` : ''}
                        </div>
                        <div class="flex items-center gap-2">
                            <button type="button" id="lzhReaderOpenBookBtn" class="px-6 py-2.5 rounded-full bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer">
                                ${SVG.bookOpen}<span>${tr('翻開書籍', 'Open Book', '本を開く')}</span>
                            </button>
                            ${activeBook?.bookType === 'vocab_book' && owned && Array.isArray(activeBook?.vocabCards) && activeBook.vocabCards.length > 0 ? `
                                <button type="button" id="lzhReaderImportVocabCoverBtn" class="px-4 py-2.5 rounded-full bg-white dark:bg-[#1C1C1E] border border-black/[0.1] dark:border-white/[0.14] text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer">
                                    ${SVG.download}<span>${tr('匯入單字庫', 'Import Deck', '単語帳へ追加')}</span>
                                </button>
                            ` : ''}
                        </div>
                    </div>
                </div>
            `;
        }

        const spread = isSpreadViewport();
        const animCls = flipAnimClass;
        flipAnimClass = '';

        if (spread) {
            return `
                <div id="lzhReaderSwipeArea" class="lzh-book-stage flex-1 min-h-0 flex items-center justify-center px-6 py-4 overflow-hidden">
                    <div class="lzh-book-spread ${animCls} relative flex w-[min(92vw,920px)] max-h-full aspect-[3/2] rounded-2xl bg-[#E7E5E4] dark:bg-[#27272A] p-1.5">
                        <div class="w-1/2 h-full rounded-l-xl overflow-hidden border-r border-black/10">
                            ${renderSinglePageSlot(currentPageIdx, 'lzh-book-page-left')}
                        </div>
                        <div class="w-1/2 h-full rounded-r-xl overflow-hidden">
                            ${renderSinglePageSlot(currentPageIdx + 1, 'lzh-book-page-right')}
                        </div>
                        <!-- 中央書脊立體陰影線 -->
                        <div class="pointer-events-none absolute inset-y-1.5 left-1/2 -translate-x-1/2 w-6 bg-gradient-to-r from-transparent via-black/18 to-transparent z-[290]"></div>
                        <!-- 左右頁緣隱形快翻區 -->
                        <button type="button" id="lzhReaderEdgePrev" aria-label="Previous" class="absolute inset-y-0 left-0 w-10 bg-transparent hover:bg-black/[0.03] cursor-pointer z-[295]"></button>
                        <button type="button" id="lzhReaderEdgeNext" aria-label="Next" class="absolute inset-y-0 right-0 w-10 bg-transparent hover:bg-black/[0.03] cursor-pointer z-[295]"></button>
                    </div>
                </div>
            `;
        }

        return `
            <div id="lzhReaderSwipeArea" class="lzh-book-stage flex-1 min-h-0 flex items-center justify-center px-4 py-3 overflow-hidden">
                <div class="lzh-book-page-single ${animCls} relative w-[min(92vw,440px)] max-h-full aspect-[3/4] rounded-r-2xl rounded-l-[4px] overflow-hidden border border-black/10">
                    ${renderSinglePageSlot(currentPageIdx, '')}
                    <button type="button" id="lzhReaderEdgePrev" aria-label="Previous" class="absolute inset-y-0 left-0 w-8 bg-transparent cursor-pointer z-[295]"></button>
                    <button type="button" id="lzhReaderEdgeNext" aria-label="Next" class="absolute inset-y-0 right-0 w-8 bg-transparent cursor-pointer z-[295]"></button>
                </div>
            </div>
        `;
    }

    function renderScrollModeHtml() {
        const paywall = hasPaywallPage();
        return `
            <div id="lzhReaderScrollArea" class="flex-1 min-h-0 overflow-y-auto px-4 py-6">
                <div class="max-w-xl mx-auto space-y-5 pb-16">
                    ${pages.map((p, idx) => `
                        <div class="w-full aspect-[3/4] rounded-2xl overflow-hidden shadow-md border border-black/[0.08] dark:border-white/[0.1]">
                            ${renderPageCanvasHtml(p, {
                                pageNumber: idx === 0 ? null : idx,
                                totalPages: Math.max(1, pages.length - 1),
                                interactive: true,
                                scale: 0.96,
                                fontScale
                            })}
                        </div>
                    `).join('')}
                    ${paywall ? `<div class="w-full aspect-[3/4] rounded-2xl overflow-hidden shadow-md border border-black/[0.08] dark:border-white/[0.1]">${renderPaywallPageHtml()}</div>` : ''}
                </div>
            </div>
        `;
    }

    function ensureModal() {
        let el = document.getElementById(READER_MODAL_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = READER_MODAL_ID;
        el.dataset.lzhFsIgnore = '1';
        el.className = 'hidden fixed inset-0 z-[98] bg-[#EBE8E1] dark:bg-[#0D0D0F] flex-col overflow-hidden';
        el.style.height = '100dvh';
        el.style.maxHeight = '100dvh';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        document.body.appendChild(el);
        return el;
    }

    function render() {
        const el = document.getElementById(READER_MODAL_ID);
        if (!el || !isOpenFlag || !activeBook) return;
        const maxIdx = getMaxAccessiblePageIdx();
        const totalContentPages = Math.max(1, pages.length - 1);
        const owned = Boolean(activeBook.isOwned || activeBook.isAuthor || activeBook.isFree || readerOptions.isPreview);

        el.innerHTML = `
            <header class="shrink-0 h-14 px-3 sm:px-4 bg-white/90 dark:bg-[#1C1C1E]/95 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between gap-2"
                style="padding-top:env(safe-area-inset-top,0px);">
                <button type="button" id="lzhBookReaderCloseBtn" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-sm font-semibold text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer shrink-0">
                    ${SVG.back}<span>${readerOptions.isPreview ? tr('返回編輯', 'Back to Studio', '編集に戻る') : tr('返回', 'Back', '戻る')}</span>
                </button>
                <div class="min-w-0 text-center">
                    <div class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">${esc(activeBook.title || '')}</div>
                    ${readerOptions.isPreview ? `<div class="text-[10px] font-semibold text-[#007AFF]">${tr('即時預覽模式', 'Live Book Preview', 'ライブプレビュー')}</div>` : ''}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" id="lzhBookReaderTapTransBtn" title="${tr('閱讀器內建點詞即譯（開／關）', 'Built-in Tap-to-Translate (On/Off)', 'タップ翻訳（オン／オフ）')}"
                        class="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${tapTranslateEnabled ? 'bg-[#007AFF] text-white shadow-2xs' : 'bg-black/[0.05] dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'}">
                        ${SVG.translate}
                        <span class="hidden sm:inline">${tr('點詞翻譯', 'Tap Translate', 'タップ翻訳')}</span>
                    </button>
                    <button type="button" id="lzhBookReaderToggleModeBtn" title="${viewMode === 'flip' ? tr('切換純淨捲動閱讀', 'Switch to Scroll Mode', 'スクロール表示に切替') : tr('切換擬真翻頁模式', 'Switch to Flip Book Mode', 'ページめくり表示に切替')}"
                        class="px-2.5 py-1.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-slate-800 dark:text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                        ${viewMode === 'flip' ? SVG.scroll : SVG.bookOpen}
                        <span class="hidden sm:inline">${viewMode === 'flip' ? tr('捲動', 'Scroll', 'スクロール') : tr('翻頁', 'Flip', 'めくり')}</span>
                    </button>
                    <button type="button" id="lzhBookReaderTocBtn" title="${tr('目錄與跳頁', 'Table of Contents', '目次')}"
                        class="p-2 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-slate-800 dark:text-slate-100 cursor-pointer">
                        ${SVG.list}
                    </button>
                    ${activeBook.isAuthor && !readerOptions.isPreview && typeof readerOptions.onEdit === 'function' ? `
                        <button type="button" id="lzhBookReaderAuthorEditBtn" title="${tr('編輯此書', 'Edit Book', 'この本を編集')}"
                            class="p-2 rounded-xl bg-[#007AFF]/12 text-[#007AFF] cursor-pointer">
                            ${SVG.edit}
                        </button>
                    ` : ''}
                    ${!activeBook.isAuthor && !readerOptions.isPreview && activeBook.source !== 'curated' && typeof readerOptions.onReport === 'function' ? `
                        <button type="button" id="lzhBookReaderReportBtn" title="${tr('檢舉不當內容', 'Report', '通報')}"
                            class="p-2 rounded-xl text-slate-500 hover:text-rose-500 cursor-pointer">
                            ${SVG.flag}
                        </button>
                    ` : ''}
                </div>
            </header>

            ${viewMode === 'flip' ? renderFlipStageHtml() : renderScrollModeHtml()}

            ${wordPopup ? `
                <div id="lzhReaderWordPopup" class="fixed left-1/2 -translate-x-1/2 bottom-20 z-[104] w-[min(92vw,460px)] p-3.5 rounded-2xl bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-xl border border-[#007AFF]/45 shadow-2xl flex items-center justify-between gap-3">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-sm font-extrabold text-slate-900 dark:text-white">${esc(wordPopup.word)}</span>
                            ${wordPopup.phonetic ? `<span class="text-xs font-mono text-slate-400 font-normal">${esc(wordPopup.phonetic)}</span>` : ''}
                            ${wordPopup.pos ? `<span class="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-[10px] font-semibold text-slate-500 dark:text-slate-300">${esc(wordPopup.pos)}</span>` : ''}
                            ${wordPopup.sourceTag ? `<span class="text-[10px] text-[#007AFF] font-semibold">${esc(wordPopup.sourceTag)}</span>` : ''}
                        </div>
                        <div class="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-snug ${wordPopup.loading ? 'animate-pulse' : ''}">${esc(wordPopup.meaning)}</div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" id="lzhReaderPopupSpeakBtn" title="${tr('朗讀發音', 'Pronounce', '発音')}" class="p-2 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] hover:bg-[#007AFF]/15 text-slate-700 dark:text-slate-200 cursor-pointer">${SVG.volume}</button>
                        <button type="button" id="lzhReaderPopupSaveBtn" class="px-3 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] text-white text-xs font-bold cursor-pointer">${tr('收錄', 'Save', '追加')}</button>
                        <button type="button" id="lzhReaderPopupCloseBtn" class="p-1.5 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] text-slate-500 cursor-pointer">${SVG.close}</button>
                    </div>
                </div>
            ` : ''}

            ${viewMode === 'flip' ? `
                <footer class="shrink-0 px-4 py-2.5 bg-white/90 dark:bg-[#1C1C1E]/95 backdrop-blur-xl border-t border-black/[0.08] dark:border-white/[0.1]"
                    style="padding-bottom:calc(env(safe-area-inset-bottom,0px) + 10px);">
                    <div class="max-w-3xl mx-auto flex items-center justify-between gap-3">
                        <button type="button" id="lzhReaderPrevBtn" ${isCoverClosed ? 'disabled' : ''}
                            class="px-3 py-1.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] disabled:opacity-30 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
                            ${SVG.prev}<span class="hidden sm:inline">${tr('上一頁', 'Prev', '前へ')}</span>
                        </button>
                        <div class="flex-1 flex items-center gap-2.5 min-w-0">
                            <span class="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                                ${isCoverClosed ? tr('封面', 'Cover', '表紙') : (currentPageIdx === pages.length ? tr('解鎖頁', 'Unlock', '購入') : `${currentPageIdx} / ${totalContentPages}`)}
                            </span>
                            <input id="lzhReaderPageSlider" type="range" min="0" max="${maxIdx}" value="${isCoverClosed ? 0 : currentPageIdx}" class="flex-1 accent-[#007AFF] cursor-pointer">
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            ${activeBook.bookType === 'vocab_book' && owned && Array.isArray(activeBook.vocabCards) && activeBook.vocabCards.length > 0 && !isCoverClosed ? `
                                <button type="button" id="lzhReaderImportVocabFootBtn" class="px-2.5 py-1.5 rounded-xl bg-[#007AFF]/12 text-[#007AFF] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer">
                                    ${SVG.download}<span class="hidden sm:inline">${tr('匯入單字', 'Import', '追加')}</span>
                                </button>
                            ` : ''}
                            <button type="button" id="lzhReaderFontSm" class="px-2 py-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">A-</button>
                            <button type="button" id="lzhReaderFontLg" class="px-2 py-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">A+</button>
                            <button type="button" id="lzhReaderNextBtn" ${!isCoverClosed && currentPageIdx >= maxIdx ? 'disabled' : ''}
                                class="px-3 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0A84FF] disabled:opacity-30 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                                <span class="hidden sm:inline">${isCoverClosed ? tr('翻開', 'Open', '開く') : tr('下一頁', 'Next', '次へ')}</span>${SVG.next}
                            </button>
                        </div>
                    </div>
                </footer>
            ` : ''}

            ${tocOpen ? `
                <div id="lzhReaderTocBackdrop" class="fixed inset-0 z-[99] bg-black/45 backdrop-blur-[2px] flex justify-end">
                    <div class="w-[82vw] max-w-[320px] h-full bg-white dark:bg-[#1C1C1E] flex flex-col shadow-2xl border-l border-black/[0.08] dark:border-white/[0.1]"
                        style="padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);">
                        <div class="px-4 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
                            <span class="text-sm font-bold text-slate-900 dark:text-white">${tr('書籍目錄與頁碼', 'Pages & Contents', '目次・ページ一覧')}</span>
                            <button type="button" id="lzhReaderTocCloseBtn" class="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-slate-500 cursor-pointer">${SVG.close}</button>
                        </div>
                        <div class="flex-1 overflow-y-auto p-2.5 space-y-1">
                            ${pages.map((p, idx) => {
                                const isCur = (idx === 0 && isCoverClosed) || (!isCoverClosed && idx === currentPageIdx);
                                return `
                                    <button type="button" data-reader-jump="${idx}" class="w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${isCur ? 'bg-[#007AFF]/12 text-[#007AFF] font-bold' : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-100'}">
                                        <span class="truncate">${idx === 0 ? tr('封面', 'Cover', '表紙') : esc(p.title || tr(`第 ${idx} 頁`, `Page ${idx}`, `${idx}ページ`))}</span>
                                        <span class="font-mono text-[10.5px] opacity-60 shrink-0">${idx === 0 ? 'Cover' : `P.${idx}`}</span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                </div>
            ` : ''}
        `;

        bindEvents(el);
    }

    function bindEvents(el) {
        const closeBtn = el.querySelector('#lzhBookReaderCloseBtn');
        if (closeBtn) closeBtn.onclick = close;

        const tapTransBtn = el.querySelector('#lzhBookReaderTapTransBtn');
        if (tapTransBtn) {
            tapTransBtn.onclick = () => {
                tapTranslateEnabled = !tapTranslateEnabled;
                try { localStorage.setItem(TAP_TRANSLATE_LS_KEY, tapTranslateEnabled ? '1' : '0'); } catch (_) {}
                if (!tapTranslateEnabled) wordPopup = null;
                if (typeof global.showToast === 'function') {
                    global.showToast(
                        tapTranslateEnabled
                            ? tr('已開啟書內點詞翻譯（點擊任意單字即譯）', 'Reader Tap-to-Translate ON', '本内タップ翻訳をオンにしました')
                            : tr('已暫停書內點詞翻譯', 'Reader Tap-to-Translate OFF', '本内タップ翻訳をオフにしました'),
                        'info'
                    );
                }
                render();
            };
        }

        const modeBtn = el.querySelector('#lzhBookReaderToggleModeBtn');
        if (modeBtn) modeBtn.onclick = () => { viewMode = viewMode === 'flip' ? 'scroll' : 'flip'; render(); };

        const tocBtn = el.querySelector('#lzhBookReaderTocBtn');
        if (tocBtn) tocBtn.onclick = () => { tocOpen = true; render(); };

        const tocBg = el.querySelector('#lzhReaderTocBackdrop');
        const tocClose = el.querySelector('#lzhReaderTocCloseBtn');
        if (tocBg) tocBg.onclick = (e) => { if (e.target === tocBg) { tocOpen = false; render(); } };
        if (tocClose) tocClose.onclick = () => { tocOpen = false; render(); };
        el.querySelectorAll('[data-reader-jump]').forEach((b) => {
            b.onclick = () => jumpToPage(Number(b.getAttribute('data-reader-jump')) || 0);
        });

        const coverTap = el.querySelector('#lzhReaderCoverTap');
        const openBtn = el.querySelector('#lzhReaderOpenBookBtn');
        if (coverTap) coverTap.onclick = openFromCover;
        if (openBtn) openBtn.onclick = openFromCover;

        const prevBtn = el.querySelector('#lzhReaderPrevBtn');
        const nextBtn = el.querySelector('#lzhReaderNextBtn');
        const edgePrev = el.querySelector('#lzhReaderEdgePrev');
        const edgeNext = el.querySelector('#lzhReaderEdgeNext');
        if (prevBtn) prevBtn.onclick = () => turnPage(-1);
        if (nextBtn) nextBtn.onclick = () => turnPage(1);
        if (edgePrev) edgePrev.onclick = () => turnPage(-1);
        if (edgeNext) edgeNext.onclick = () => turnPage(1);

        const slider = el.querySelector('#lzhReaderPageSlider');
        if (slider) slider.onchange = () => jumpToPage(Number(slider.value) || 0);

        const fm = el.querySelector('#lzhReaderFontSm');
        const fp = el.querySelector('#lzhReaderFontLg');
        if (fm) fm.onclick = () => { fontScale = Math.max(0.8, Number((fontScale - 0.1).toFixed(2))); render(); };
        if (fp) fp.onclick = () => { fontScale = Math.min(1.4, Number((fontScale + 0.1).toFixed(2))); render(); };

        // 觸控左右滑動翻頁
        const swipeArea = el.querySelector('#lzhReaderSwipeArea');
        if (swipeArea) {
            swipeArea.ontouchstart = (e) => {
                if (!e.touches || !e.touches[0]) return;
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
                lastSwipeMoved = false;
            };
            swipeArea.ontouchend = (e) => {
                if (touchStartX === null || !e.changedTouches || !e.changedTouches[0]) return;
                const dx = e.changedTouches[0].clientX - touchStartX;
                const dy = e.changedTouches[0].clientY - touchStartY;
                touchStartX = null;
                touchStartY = null;
                if (Math.hypot(dx, dy) > 12) lastSwipeMoved = true;
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                    turnPage(dx < 0 ? 1 : -1);
                }
            };
        }

        // 點字即查（支援已分詞按鈕與頁內任意英／日／中文段落點擊，獨立運作不受外部開關影響）
        el.querySelectorAll('[data-book-word]').forEach((b) => {
            b.onclick = (e) => {
                if (!tapTranslateEnabled || lastSwipeMoved) return;
                e.stopPropagation();
                void lookupWord(b.getAttribute('data-book-word'), b.parentElement ? b.parentElement.textContent || '' : '');
            };
        });

        const readerTapTarget = el.querySelector('#lzhReaderSwipeArea') || el.querySelector('#lzhReaderScrollArea');
        if (readerTapTarget) {
            readerTapTarget.onclick = (e) => {
                if (!tapTranslateEnabled || lastSwipeMoved) {
                    lastSwipeMoved = false;
                    return;
                }
                if (e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, #lzhReaderWordPopup')) return;
                const hit = extractReaderWordAtPoint(e.clientX, e.clientY);
                if (hit && hit.word) {
                    void lookupWord(hit.word, hit.sentence || '');
                }
            };
        }

        const popSpeak = el.querySelector('#lzhReaderPopupSpeakBtn');
        const popSave = el.querySelector('#lzhReaderPopupSaveBtn');
        const popClose = el.querySelector('#lzhReaderPopupCloseBtn');
        if (popSpeak && wordPopup) popSpeak.onclick = () => speakReaderWord(wordPopup.word);
        if (popSave) popSave.onclick = saveLookedUpWord;
        if (popClose) popClose.onclick = () => { wordPopup = null; render(); };

        // 購買解鎖 / 單字匯入 / 檢舉 / 作者編輯
        const buyBtn = el.querySelector('#lzhReaderPaywallBuyBtn');
        if (buyBtn && typeof readerOptions.onAcquire === 'function') {
            buyBtn.onclick = async () => {
                const updated = await readerOptions.onAcquire(activeBook);
                if (updated && typeof updated === 'object') {
                    activeBook = updated;
                    pages = normalizeBookToPages(activeBook);
                    render();
                }
            };
        }
        const imp1 = el.querySelector('#lzhReaderImportVocabCoverBtn');
        const imp2 = el.querySelector('#lzhReaderImportVocabFootBtn');
        const handleImport = () => {
            if (typeof readerOptions.onImportVocab === 'function') {
                readerOptions.onImportVocab(activeBook.title, activeBook.vocabCards || []);
            }
        };
        if (imp1) imp1.onclick = handleImport;
        if (imp2) imp2.onclick = handleImport;

        const repBtn = el.querySelector('#lzhBookReaderReportBtn');
        if (repBtn && typeof readerOptions.onReport === 'function') {
            repBtn.onclick = () => readerOptions.onReport(activeBook.id);
        }
        const editBtn = el.querySelector('#lzhBookReaderAuthorEditBtn');
        if (editBtn && typeof readerOptions.onEdit === 'function') {
            editBtn.onclick = () => {
                const bookCopy = activeBook;
                close();
                readerOptions.onEdit(bookCopy);
            };
        }
    }

    function handleKeyDown(e) {
        if (!isOpenFlag) return;
        if (e.key === 'Escape') { close(); return; }
        if (viewMode === 'flip') {
            if (e.key === 'ArrowRight' || e.key === 'PageDown') turnPage(1);
            else if (e.key === 'ArrowLeft' || e.key === 'PageUp') turnPage(-1);
        }
    }

    function handleResize() {
        if (!isOpenFlag) return;
        render();
    }

    function open(book, options = {}) {
        if (!book) return;
        injectStyles();
        activeBook = book;
        readerOptions = options || {};
        pages = normalizeBookToPages(book);
        isCoverClosed = !options.startPage || Number(options.startPage) <= 0;
        currentPageIdx = Math.max(1, Math.min(pages.length - 1, Number(options.startPage) || 1));
        viewMode = options.viewMode === 'scroll' ? 'scroll' : 'flip';
        tocOpen = false;
        wordPopup = null;
        isOpenFlag = true;

        const el = ensureModal();
        el.classList.remove('hidden');
        el.classList.add('flex');
        global.addEventListener('keydown', handleKeyDown);
        global.addEventListener('resize', handleResize);
        render();
    }

    function close() {
        isOpenFlag = false;
        tocOpen = false;
        wordPopup = null;
        global.removeEventListener('keydown', handleKeyDown);
        global.removeEventListener('resize', handleResize);
        const el = document.getElementById(READER_MODAL_ID);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
        if (typeof readerOptions.onClose === 'function') {
            try { readerOptions.onClose(); } catch (_) {}
        }
    }

    global.LZHBookReader = {
        open,
        close,
        isOpen: () => isOpenFlag,
        PAPER_STYLES,
        FONT_FAMILIES,
        COVER_PALETTES,
        normalizeBookToPages,
        renderPageCanvasHtml,
        renderScaledThumbnailHtml,
        resolveMediaSrc
    };
})(typeof window !== 'undefined' ? window : globalThis);

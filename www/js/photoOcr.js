/**
 * LZHCard - 拍照點擊翻譯與多選快速入庫模組 (js/photoOcr.js)
 * 支援：
 * 1. Capacitor 原生 Camera 外掛偵測 + Web <input type="file" capture="environment"> / 相簿選圖降級
 * 2. Tesseract.js CDN 動態按需載入與即時辨識進度條
 * 3. 圖片響應式百分比熱區 (.ocr-word-box) 精準疊加
 * 4. 雙模式工具列：「👆 點擊查翻譯（預設）」與「☑️ 開啟選取入庫模式」
 * 5. 底部可編輯單字 Chip 暫存列、指定目標字庫 / 建立新字庫、繼承跨字庫 FSRS 進度與背景 runBatchAiAutoFill
 */

(function (global) {
    'use strict';

    const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    const DEFAULT_OCR_LANG = 'eng';

    let tesseractLoadPromise = null;
    const sessionLookupCache = new Map();

    const state = {
        imageSrc: '',
        naturalWidth: 0,
        naturalHeight: 0,
        ocrLang: DEFAULT_OCR_LANG,
        isRecognizing: false,
        mode: 'lookup', // 'lookup' | 'select' | 'merge'
        tokens: [],     // [{ id, rawText, cleanWord, normKey, bbox, isPhrase?, children?, lemmaPhrase? }]
        mergeSelectionIds: [], // 手動合併片語時暫存之 token id
        zoom: 1,
        panX: 0,
        panY: 0,
        isImageFullscreen: false,
        fullRawText: '',
        articleTranslation: '',
        isTranslatingArticle: false,
        articleViewMode: 'trans', // 'trans' | 'both'
        selectedItems: [], // [{ id, word, normKey, sourceTokenId }]
        activeTokenId: null,
        lookupSeq: 0,
        lastRecognizeToken: 0,
        suppressNextTap: false
    };

    function getOcrUiLang() {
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

    function trOcr(zh, en, ja) {
        const lang = getOcrUiLang();
        if (lang === 'en') return en;
        if (lang === 'ja') return ja;
        return zh;
    }

    function escapeOcrHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function normalizeOcrWordKey(raw) {
        const cleaned = cleanOcrWordToken(raw);
        if (!cleaned) return '';
        if (cleaned.includes(' ')) {
            return cleaned.toLowerCase().replace(/[^a-z0-9\s'\-\u3040-\u30ff\u4e00-\u9faf]/g, '').replace(/\s+/g, ' ').trim();
        }
        if (typeof global.normalizeWordKey === 'function') {
            return global.normalizeWordKey(cleaned);
        }
        return cleaned.toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]/g, '');
    }

    function cleanOcrWordToken(raw) {
        if (!raw) return '';
        let str = String(raw).trim();
        // 保留英文單字、片語空格、連字號與內部撇號（例如 look forward to / don't / well-known），去除前後標點與雜訊
        str = str.replace(/^[^a-zA-Z\u3040-\u30ff\u4e00-\u9faf]+|[^a-zA-Z\u3040-\u30ff\u4e00-\u9faf]+$/g, '');
        str = str.replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
        return str.trim();
    }

    function isValidOcrWord(raw, ocrLang = state.ocrLang, allowSingleArticle = false) {
        const cleaned = cleanOcrWordToken(raw);
        if (!cleaned) return false;
        // 過濾純數字或純符號
        if (/^[0-9\s.,:;!?'"()\[\]{}\-_/\\|@#$%^&*+=~`<>]+$/.test(cleaned)) return false;

        if (ocrLang === 'eng') {
            if (allowSingleArticle && /^(a|i)$/i.test(cleaned)) return true;
            // 英文單字／片語至少含 2 個英文字母
            return /[a-zA-Z]{2,}/.test(cleaned) && !/\d/.test(cleaned);
        }
        // 中英切換模式下也接受日/中文或英文詞彙
        return /[a-zA-Z]{2,}|[\u4e00-\u9fff\u3040-\u30ff]{1,}/.test(cleaned);
    }

    function loadTesseractScript() {
        if (global.Tesseract && typeof global.Tesseract.createWorker === 'function') {
            return Promise.resolve(global.Tesseract);
        }
        if (tesseractLoadPromise) return tesseractLoadPromise;

        tesseractLoadPromise = new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-lzhcard-tesseract="1"]');
            if (existing) {
                existing.addEventListener('load', () => resolve(global.Tesseract));
                existing.addEventListener('error', () => reject(new Error('Tesseract.js 載入失敗')));
                return;
            }
            const script = document.createElement('script');
            script.src = TESSERACT_CDN_URL;
            script.async = true;
            script.dataset.lzhcardTesseract = '1';
            script.onload = () => {
                if (global.Tesseract) {
                    resolve(global.Tesseract);
                } else {
                    tesseractLoadPromise = null;
                    reject(new Error('Tesseract.js 初始化失敗'));
                }
            };
            script.onerror = () => {
                tesseractLoadPromise = null;
                reject(new Error('無法連線載入 Tesseract.js OCR 引擎'));
            };
            document.head.appendChild(script);
        });

        return tesseractLoadPromise;
    }

    function updateProgressUI(visible, percent = 0, label = '') {
        const box = document.getElementById('photoOcrProgressBox');
        const bar = document.getElementById('photoOcrProgressBar');
        const text = document.getElementById('photoOcrProgressText');
        const pctEl = document.getElementById('photoOcrProgressPct');
        if (!box) return;
        if (!visible) {
            box.classList.add('hidden');
            return;
        }
        const safePct = Math.max(0, Math.min(100, Math.round(percent)));
        box.classList.remove('hidden');
        if (bar) bar.style.width = `${safePct}%`;
        if (pctEl) pctEl.textContent = `${safePct}%`;
        if (text && label) text.textContent = label;
    }

    function populateDeckSelector() {
        const select = document.getElementById('photoOcrTargetDeck');
        const newInput = document.getElementById('photoOcrNewDeckInput');
        if (!select) return;

        const defaultCat = (typeof t === 'function' && t('defaultCategoryName') && t('defaultCategoryName') !== 'defaultCategoryName')
            ? t('defaultCategoryName')
            : '預設字庫';

        let cats = [];
        if (typeof global.getAllCategories === 'function') {
            cats = global.getAllCategories();
        } else if (typeof global.wordList !== 'undefined' && Array.isArray(global.wordList)) {
            const set = new Set();
            global.wordList.forEach(w => {
                if (w && w.category) set.add(String(w.category).trim());
            });
            cats = Array.from(set);
        }

        if (cats.length === 0) cats = [defaultCat];

        const lastSaved = localStorage.getItem('lzhcard_last_ocr_deck') || '';
        const prevVal = select.value;

        select.innerHTML = '';
        cats.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            select.appendChild(opt);
        });

        const createOpt = document.createElement('option');
        createOpt.value = '__NEW__';
        createOpt.textContent = trOcr('＋ 建立新字庫', '＋ Create New Deck', '＋ 新しい単語帳を作成');
        select.appendChild(createOpt);

        if (prevVal && prevVal !== '__NEW__' && cats.includes(prevVal)) {
            select.value = prevVal;
        } else if (lastSaved && cats.includes(lastSaved)) {
            select.value = lastSaved;
        } else {
            select.value = cats[0];
        }

        if (newInput) {
            newInput.classList.toggle('hidden', select.value !== '__NEW__');
        }
    }

    function handleDeckSelectChange(val) {
        const newInput = document.getElementById('photoOcrNewDeckInput');
        if (!newInput) return;
        const isNew = val === '__NEW__';
        newInput.classList.toggle('hidden', !isNew);
        if (isNew) {
            setTimeout(() => newInput.focus(), 50);
        }
    }

    function updateModeToolbarUI() {
        const lookupBtn = document.getElementById('photoOcrModeLookupBtn');
        const selectBtn = document.getElementById('photoOcrModeSelectBtn');
        const mergeBtn = document.getElementById('photoOcrModeMergeBtn');
        const langSelect = document.getElementById('photoOcrLangSelect');
        const modeHint = document.getElementById('photoOcrModeHint');

        const activeBtnCls = (bg) => `min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${bg} text-white shadow-xs cursor-pointer flex items-center gap-1.5`;
        const idleBtnCls = 'min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 cursor-pointer flex items-center gap-1.5';

        if (lookupBtn) lookupBtn.className = state.mode === 'lookup' ? activeBtnCls('bg-[#007AFF]') : idleBtnCls;
        if (selectBtn) selectBtn.className = state.mode === 'select' ? activeBtnCls('bg-emerald-600') : idleBtnCls;
        if (mergeBtn) mergeBtn.className = state.mode === 'merge' ? activeBtnCls('bg-indigo-600') : idleBtnCls;

        // 同步全螢幕浮動頂欄內的模式切換鈕
        document.querySelectorAll('[data-ocr-fs-mode]').forEach((btn) => {
            const m = btn.getAttribute('data-ocr-fs-mode');
            const isCur = m === state.mode;
            btn.className = isCur
                ? 'px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-[#007AFF] text-white cursor-pointer'
                : 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer';
        });

        if (langSelect) {
            langSelect.value = state.ocrLang;
        }
        if (modeHint) {
            if (state.mode === 'select') {
                modeHint.textContent = trOcr(
                    '目前為「選取入庫模式」：點擊圖片上的單字或紫色片語塊可複選，確認後優先由免費辭典秒填（0 AI 額度）',
                    'Select Mode: Tap words or purple phrase blocks to multi-select, then save with free dictionary auto-fill (0 AI quota).',
                    '複数選択モード：画像内の単語や紫色のフレーズ塊をタップして選択し、無料辞書（AI枠消費0）で一括保存します。'
                );
            } else if (state.mode === 'merge') {
                modeHint.textContent = trOcr(
                    '目前為「合併片語模式」：依序點選 2 個以上相鄰單字，再按「合併成片語塊」即可自訂片語並查釋義／入庫',
                    'Merge Phrase Mode: Tap 2+ adjacent words in order, then click "Merge Phrase" to group them into one phrase block.',
                    'フレーズ結合モード：隣接する2語以上をタップして「フレーズ結合」を押すと、1つの塊として検索・保存できます。'
                );
            } else {
                modeHint.textContent = trOcr(
                    '目前為「點擊查翻譯模式」：常見片語已自動合成紫色片語塊；點擊單字／片語即查釋義，支援滾輪／雙指縮放與全螢幕展示',
                    'Tap Lookup Mode: Common phrases are grouped into purple blocks. Tap any word/phrase to look up; scroll or pinch to zoom, or open Fullscreen.',
                    'タップ翻訳モード：よく使うフレーズは紫色の塊に自動結合されます。タップで意味確認・ピンチ拡大・全画面表示に対応。'
                );
            }
        }
        renderMergeActionBar();
    }

    function setMode(mode) {
        if (mode === 'select' || mode === 'merge') {
            state.mode = mode;
        } else {
            state.mode = 'lookup';
        }
        if (state.mode !== 'merge') {
            state.mergeSelectionIds = [];
        }
        updateModeToolbarUI();
        renderHotspotsOverlay();
        if (state.mode !== 'lookup') {
            hideLookupCard();
        }
    }

    function renderMergeActionBar() {
        const bar = document.getElementById('photoOcrMergeActionBar');
        if (!bar) return;
        if (state.mode !== 'merge') {
            bar.classList.add('hidden');
            return;
        }
        const chosen = state.mergeSelectionIds
            .map((id) => state.tokens.find((t) => t.id === id))
            .filter(Boolean);
        bar.classList.remove('hidden');
        const preview = chosen.length
            ? chosen.map((t) => escapeOcrHtml(t.cleanWord)).join(' <span class="text-indigo-400">+</span> ')
            : `<span class="text-slate-400">${trOcr('請點選圖片上 2 個以上的相鄰單字…', 'Tap 2 or more adjacent words on the image…', '画像上の隣接する2語以上をタップしてください…')}</span>`;
        bar.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-700/70">
                <div class="text-xs font-bold text-indigo-900 dark:text-indigo-200 truncate">
                    🔗 ${trOcr(`待合併（${chosen.length}）：`, `Selected (${chosen.length}): `, `結合対象（${chosen.length}）：`)}${preview}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" onclick="PhotoOcrImporter.confirmManualPhraseMerge()" ${chosen.length < 2 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${chosen.length >= 2 ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer' : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'}">${trOcr('✓ 合併成片語塊', '✓ Merge Phrase', '✓ フレーズ結合')}</button>
                    <button type="button" onclick="PhotoOcrImporter.cancelManualPhraseMerge()" class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 cursor-pointer">${trOcr('取消', 'Cancel', 'キャンセル')}</button>
                </div>
            </div>
        `;
    }

    function computeUnionBbox(tokenList) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        tokenList.forEach((t) => {
            if (!t || !t.bbox) return;
            x0 = Math.min(x0, Number(t.bbox.x0) || 0);
            y0 = Math.min(y0, Number(t.bbox.y0) || 0);
            x1 = Math.max(x1, Number(t.bbox.x1) || 0);
            y1 = Math.max(y1, Number(t.bbox.y1) || 0);
        });
        if (!Number.isFinite(x0)) return { x0: 0, y0: 0, x1: 0, y1: 0 };
        return { x0, y0, x1, y1 };
    }

    function confirmManualPhraseMerge() {
        const chosen = state.mergeSelectionIds
            .map((id) => state.tokens.find((t) => t.id === id))
            .filter(Boolean);
        if (chosen.length < 2) {
            if (typeof global.showToast === 'function') global.showToast('請至少點選 2 個單字來合併成片語塊', 'warning');
            return null;
        }
        // 依閱讀順序排序（先上而下，同行左而右）
        chosen.sort((a, b) => {
            const cyA = (a.bbox.y0 + a.bbox.y1) / 2;
            const cyB = (b.bbox.y0 + b.bbox.y1) / 2;
            const hMin = Math.max(8, Math.min(a.bbox.y1 - a.bbox.y0, b.bbox.y1 - b.bbox.y0));
            if (Math.abs(cyA - cyB) <= hMin * 0.65) {
                return a.bbox.x0 - b.bbox.x0;
            }
            return cyA - cyB;
        });

        const phraseText = chosen.map((t) => t.cleanWord).join(' ').replace(/\s+/g, ' ').trim();
        const children = [];
        chosen.forEach((t) => {
            if (Array.isArray(t.children) && t.children.length > 0) {
                children.push(...t.children);
            } else {
                children.push({ ...t });
            }
        });
        const newTok = {
            id: `phr_m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            rawText: phraseText,
            cleanWord: phraseText,
            normKey: normalizeOcrWordKey(phraseText),
            isPhrase: true,
            autoPhrase: false,
            children,
            bbox: computeUnionBbox(chosen)
        };

        const chosenSet = new Set(chosen.map((t) => t.id));
        const firstIdx = state.tokens.findIndex((t) => chosenSet.has(t.id));
        const remaining = state.tokens.filter((t) => !chosenSet.has(t.id));
        remaining.splice(Math.max(0, firstIdx), 0, newTok);
        state.tokens = remaining;
        state.mergeSelectionIds = [];
        state.mode = 'lookup';
        updateModeToolbarUI();
        renderHotspotsOverlay();
        handleTokenLookupClick(newTok);

        if (typeof global.showToast === 'function') {
            global.showToast(`🔗 已合併成片語塊「${phraseText}」`, 'success');
        }
        return newTok;
    }

    function cancelManualPhraseMerge() {
        state.mergeSelectionIds = [];
        setMode('lookup');
    }

    function startManualPhraseMergeFromToken(tokenId) {
        const tok = state.tokens.find((t) => t.id === tokenId);
        state.mode = 'merge';
        state.mergeSelectionIds = tok ? [tok.id] : [];
        hideLookupCard();
        updateModeToolbarUI();
        renderHotspotsOverlay();
    }

    function splitPhraseToken(tokenId) {
        const idx = state.tokens.findIndex((t) => t.id === tokenId);
        if (idx < 0) return false;
        const tok = state.tokens[idx];
        if (!tok || !tok.isPhrase || !Array.isArray(tok.children) || tok.children.length < 2) return false;
        const restored = tok.children.map((ch, i) => ({
            ...ch,
            id: ch.id || `tok_split_${Date.now()}_${i}`,
            isPhrase: false
        }));
        state.tokens.splice(idx, 1, ...restored);
        hideLookupCard();
        renderHotspotsOverlay();
        if (typeof global.showToast === 'function') {
            global.showToast(`✂️ 已將片語「${tok.cleanWord}」拆回 ${restored.length} 個單字`, 'info');
        }
        return true;
    }

    function setOcrLang(lang) {
        const normalized = (lang === 'eng+chi_tra') ? 'eng+chi_tra' : 'eng';
        state.ocrLang = normalized;
        updateModeToolbarUI();
        if (state.imageSrc && state.naturalWidth > 0 && !state.isRecognizing) {
            runOcrOnLoadedImage();
        }
    }

    function isTokenSelected(cleanWord) {
        const norm = normalizeOcrWordKey(cleanWord);
        return state.selectedItems.some(item => item.normKey === norm);
    }

    function computeBoxPercentages(bbox, naturalWidth, naturalHeight) {
        if (!bbox || !naturalWidth || !naturalHeight) {
            return { leftPct: 0, topPct: 0, widthPct: 0, heightPct: 0 };
        }
        const x0 = Math.max(0, Number(bbox.x0) || 0);
        const y0 = Math.max(0, Number(bbox.y0) || 0);
        const x1 = Math.min(naturalWidth, Number(bbox.x1) || x0);
        const y1 = Math.min(naturalHeight, Number(bbox.y1) || y0);

        const leftPct = Math.max(0, Math.min(100, (x0 / naturalWidth) * 100));
        const topPct = Math.max(0, Math.min(100, (y0 / naturalHeight) * 100));
        const widthPct = Math.max(0.5, Math.min(100 - leftPct, ((x1 - x0) / naturalWidth) * 100));
        const heightPct = Math.max(0.5, Math.min(100 - topPct, ((y1 - y0) / naturalHeight) * 100));

        return { leftPct, topPct, widthPct, heightPct };
    }

    function renderHotspotsOverlay() {
        const overlay = document.getElementById('photoOcrOverlay');
        if (!overlay) return;

        if (!state.tokens.length || !state.naturalWidth || !state.naturalHeight) {
            overlay.innerHTML = '';
            return;
        }

        const natW = state.naturalWidth;
        const natH = state.naturalHeight;

        overlay.innerHTML = state.tokens.map(tok => {
            const pct = computeBoxPercentages(tok.bbox, natW, natH);
            const selected = isTokenSelected(tok.cleanWord);
            const activeLookup = state.mode === 'lookup' && state.activeTokenId === tok.id;
            const mergePicked = state.mode === 'merge' && state.mergeSelectionIds.includes(tok.id);
            const isPhrase = Boolean(tok.isPhrase);

            let boxClass = 'ocr-word-box absolute rounded transition-all cursor-pointer focus:outline-none ';
            if (isPhrase) boxClass += 'ocr-phrase-box ';
            if (selected) boxClass += 'ocr-selected ';
            if (mergePicked) {
                boxClass += 'ocr-merge-pending ';
            } else if (state.mode === 'select') {
                boxClass += selected
                    ? 'border-2 border-emerald-500 bg-emerald-500/25 shadow-sm'
                    : (isPhrase
                        ? 'hover:bg-emerald-400/25 hover:border-emerald-400'
                        : 'border border-sky-400/50 bg-sky-400/10 hover:bg-emerald-400/20 hover:border-emerald-400');
            } else {
                boxClass += activeLookup
                    ? 'border-2 border-[#007AFF] bg-[#007AFF]/25 ring-2 ring-[#007AFF]/50'
                    : (isPhrase
                        ? 'hover:bg-indigo-500/25'
                        : 'border border-blue-400/35 bg-blue-400/5 hover:bg-blue-500/20 hover:border-blue-500');
            }

            const phraseTag = trOcr('片語', 'Phrase', 'フレーズ');
            const checkHtml = (state.mode === 'select' && selected)
                ? '<span class="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] font-black flex items-center justify-center shadow pointer-events-none">✓</span>'
                : (mergePicked
                    ? `<span class="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-black flex items-center justify-center shadow pointer-events-none">${state.mergeSelectionIds.indexOf(tok.id) + 1}</span>`
                    : (isPhrase && (activeLookup || selected)
                        ? `<span class="absolute -top-3 left-0 px-1 py-0 rounded bg-indigo-600 text-white text-[8px] font-black leading-tight shadow pointer-events-none whitespace-nowrap">${phraseTag}</span>`
                        : ''));

            return `<button type="button"
                data-ocr-token-id="${escapeOcrHtml(tok.id)}"
                data-ocr-is-phrase="${isPhrase ? '1' : '0'}"
                title="${escapeOcrHtml(isPhrase ? `${phraseTag}: ${tok.cleanWord}` : tok.cleanWord)}"
                aria-label="${escapeOcrHtml(tok.cleanWord)}"
                class="${boxClass}"
                style="left:${pct.leftPct.toFixed(3)}%;top:${pct.topPct.toFixed(3)}%;width:${pct.widthPct.toFixed(3)}%;height:${pct.heightPct.toFixed(3)}%;">${checkHtml}</button>`;
        }).join('');
    }

    function renderSelectedChipsBar() {
        const chipsContainer = document.getElementById('photoOcrSelectedChips');
        const confirmBtn = document.getElementById('photoOcrConfirmImportBtn');
        const countBadge = document.getElementById('photoOcrSelectedCountBadge');

        const count = state.selectedItems.length;
        if (countBadge) countBadge.textContent = String(count);

        if (confirmBtn) {
            confirmBtn.disabled = count === 0;
            confirmBtn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles mr-1"></i>${trOcr(`確認加入並智慧補齊（${count} 字）`, `Save Selected (${count})`, `選択した単語を保存（${count}語）`)}`;
            confirmBtn.className = count > 0
                ? 'w-full sm:w-auto px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs shadow-sm transition cursor-pointer shrink-0 flex items-center justify-center'
                : 'w-full sm:w-auto px-4 py-2.5 bg-slate-200 dark:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs cursor-not-allowed shrink-0 flex items-center justify-center';
        }

        if (!chipsContainer) return;

        if (count === 0) {
            chipsContainer.innerHTML = `<span class="text-[11px] text-slate-400 dark:text-slate-500 py-1 whitespace-nowrap">${trOcr('尚未選取任何單字（切換至「選取入庫模式」點擊圖片單字，或從查字彈窗加入）', 'No words selected yet (switch to Select Mode or tap "+ Save" on a word lookup)', '単語が選択されていません（複数選択モードでタップ、または辞書カードから追加）')}</span>`;
            return;
        }

        chipsContainer.innerHTML = state.selectedItems.map(item => `
            <div class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-bold shrink-0">
                <button type="button" data-chip-edit="${escapeOcrHtml(item.id)}" class="hover:underline cursor-pointer text-left" title="點擊修改拼字">${escapeOcrHtml(item.word)}</button>
                <button type="button" data-chip-remove="${escapeOcrHtml(item.id)}" class="w-4 h-4 rounded-full hover:bg-emerald-200 dark:hover:bg-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[11px] font-black cursor-pointer" title="移除此字">×</button>
            </div>
        `).join('');
    }

    function addSelectedWord(word, sourceTokenId = '') {
        const cleaned = cleanOcrWordToken(word);
        const normKey = normalizeOcrWordKey(cleaned);
        if (!cleaned || !normKey) return false;
        if (state.selectedItems.some(item => item.normKey === normKey)) {
            return false;
        }
        state.selectedItems.push({
            id: `chip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            word: cleaned,
            normKey,
            sourceTokenId: sourceTokenId || ''
        });
        renderSelectedChipsBar();
        renderHotspotsOverlay();
        return true;
    }

    function removeSelectedWordByNormOrId(idOrNorm) {
        state.selectedItems = state.selectedItems.filter(item => item.id !== idOrNorm && item.normKey !== idOrNorm);
        renderSelectedChipsBar();
        renderHotspotsOverlay();
    }

    function openChipInlineEdit(chipId, chipContainer) {
        const item = state.selectedItems.find(x => x.id === chipId);
        if (!item || !chipContainer) return;

        const input = document.createElement('input');
        input.type = 'text';
        input.value = item.word;
        input.className = 'w-24 px-1.5 py-0.5 text-xs font-bold bg-white dark:bg-slate-900 border border-emerald-400 rounded outline-none text-slate-900 dark:text-white';

        const commit = () => {
            const edited = cleanOcrWordToken(input.value);
            const norm = normalizeOcrWordKey(edited);
            if (!edited || !norm) {
                removeSelectedWordByNormOrId(item.id);
                return;
            }
            const dup = state.selectedItems.find(other => other.id !== item.id && other.normKey === norm);
            if (dup) {
                removeSelectedWordByNormOrId(item.id);
            } else {
                item.word = edited;
                item.normKey = norm;
                renderSelectedChipsBar();
                renderHotspotsOverlay();
            }
        };

        input.addEventListener('blur', commit);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                input.blur();
            } else if (e.key === 'Escape') {
                renderSelectedChipsBar();
            }
        });

        chipContainer.replaceChildren(input);
        input.focus();
        input.select();
    }

    function selectAllRecognizedWords() {
        let added = 0;
        state.tokens.forEach(tok => {
            if (addSelectedWord(tok.cleanWord, tok.id)) added++;
        });
        if (state.mode !== 'select') {
            setMode('select');
        }
        if (typeof global.showToast === 'function') {
            global.showToast(added > 0 ? `已全選 ${added} 個辨識單字` : '所有辨識單字皆已在選取清單中', 'info');
        }
    }

    function clearSelectedWords() {
        state.selectedItems = [];
        renderSelectedChipsBar();
        renderHotspotsOverlay();
    }

    function hideLookupCard() {
        const card = document.getElementById('photoOcrLookupCard');
        if (card) card.classList.add('hidden');
        state.activeTokenId = null;
    }

    async function lookupOcrWord(word) {
        const cleanWord = cleanOcrWordToken(word);
        const norm = normalizeOcrWordKey(cleanWord);
        if (!cleanWord || !norm) return null;

        // 0. 優先查 v15.4.3 三層免費辭典與片語庫（24,000+ 單字＋1,600+ 片語＋免費開源 API，全程 0 AI 額度！）
        if (global.LZHDictionary && typeof global.LZHDictionary.lookup === 'function') {
            try {
                const freeHit = await global.LZHDictionary.lookup(cleanWord, 'en', { wantExample: true });
                if (freeHit && freeHit.meaning) {
                    const hitObj = {
                        word: freeHit.word || cleanWord,
                        lemma: freeHit.word || cleanWord,
                        pos: freeHit.pos || (cleanWord.includes(' ') ? 'phr.' : ''),
                        phonetic: freeHit.phonetic || '',
                        meaning: freeHit.meaning,
                        sentence: freeHit.sentence || '',
                        translation: freeHit.translation || '',
                        source: freeHit.source === 'free_api'
                            ? '免費開源辭典 · 0 AI 額度'
                            : (freeHit.source === 'community' ? '社群共享辭典 · 0 AI 額度' : '內建免費辭典 · 0 AI 額度')
                    };
                    sessionLookupCache.set(norm, hitObj);
                    return hitObj;
                }
            } catch (e) {}
        }

        // 1. 優先檢索 ReaderPopover 管道（本機 wordList ➔ IndexedDB + VOCAB_7000_DATA ➔ sessionCache）
        if (global.ReaderPopover) {
            if (typeof global.ReaderPopover.lookupInWordList === 'function') {
                const localHit = global.ReaderPopover.lookupInWordList(cleanWord);
                if (localHit) return localHit;
            }
            if (typeof global.ReaderPopover.lookupInIdb === 'function') {
                try {
                    const idbHit = await global.ReaderPopover.lookupInIdb(cleanWord);
                    if (idbHit) return idbHit;
                } catch (e) {}
            }
            if (typeof global.ReaderPopover.lookupInSession === 'function') {
                const sessHit = global.ReaderPopover.lookupInSession(cleanWord);
                if (sessHit) return sessHit;
            }
        }

        // 2. 本模組 sessionLookupCache
        if (sessionLookupCache.has(norm)) {
            return sessionLookupCache.get(norm);
        }

        // 3. 若 ReaderPopover 有完整 lookupReaderWord（會走 7000 單 / 輕量 AI + 快取），直接複用
        if (global.ReaderPopover && typeof global.ReaderPopover.lookupReaderWord === 'function') {
            try {
                const res = await global.ReaderPopover.lookupReaderWord(cleanWord);
                if (res && res.meaning) {
                    sessionLookupCache.set(norm, res);
                    return res;
                }
            } catch (e) {}
        }

        // 4. 直接檢查本機 wordList（即使 ReaderPopover 未載入）
        if (typeof global.wordList !== 'undefined' && Array.isArray(global.wordList)) {
            const directHit = global.wordList.find(w => w && normalizeOcrWordKey(w.word) === norm);
            if (directHit && directHit.meaning && !String(directHit.meaning).includes('解析中')) {
                const hit = {
                    word: directHit.word,
                    lemma: directHit.word,
                    pos: directHit.pos || '',
                    phonetic: directHit.phonetic || '',
                    meaning: directHit.meaning,
                    source: '本機字庫'
                };
                sessionLookupCache.set(norm, hit);
                return hit;
            }
        }

        // 5. 輕量 Gemini AI 後援翻譯並快取於 session
        if (typeof global.callGeminiApi === 'function') {
            if (typeof global.ensureAiPrivacyConsent === 'function' && (!global.hasAiPrivacyConsent || !global.hasAiPrivacyConsent())) {
                const consented = await global.ensureAiPrivacyConsent({ feature: 'def_fill' });
                if (!consented) return null;
            }
            const nativeName = (typeof global.getLanguageConfig === 'function')
                ? global.getLanguageConfig().nativeName
                : 'Traditional Chinese (繁體中文)';
            const prompt = `Translate this vocabulary word concisely for a learner.
Word: "${cleanWord}"
Native Language: ${nativeName}
Return ONLY raw JSON object:
{"word":"${cleanWord}","lemma":"base dictionary form","pos":"part of speech","phonetic":"IPA","meaning":"concise definition in ${nativeName}"}`;

            try {
                const raw = await global.callGeminiApi(prompt, { silent: true });
                const parsed = typeof global.safeParseJSON === 'function' ? global.safeParseJSON(raw) : JSON.parse(raw);
                if (parsed && parsed.meaning) {
                    const entry = {
                        word: parsed.word || cleanWord,
                        lemma: parsed.lemma || cleanWord,
                        pos: parsed.pos || '',
                        phonetic: parsed.phonetic || '',
                        meaning: parsed.meaning,
                        source: 'AI 即時查詢'
                    };
                    sessionLookupCache.set(norm, entry);
                    return entry;
                }
            } catch (err) {
                console.warn('[PhotoOcr] AI lookup failed:', err);
            }
        }

        return null;
    }

    async function handleTokenLookupClick(tok) {
        const card = document.getElementById('photoOcrLookupCard');
        const wordEl = document.getElementById('photoOcrLookupWord');
        const metaEl = document.getElementById('photoOcrLookupMeta');
        const meaningEl = document.getElementById('photoOcrLookupMeaning');
        const addBtn = document.getElementById('photoOcrLookupAddBtn');
        const speakBtn = document.getElementById('photoOcrLookupSpeakBtn');
        const phraseActionBtn = document.getElementById('photoOcrLookupPhraseActionBtn');

        state.activeTokenId = tok.id;
        renderHotspotsOverlay();

        const seq = ++state.lookupSeq;
        const phraseTag = trOcr('片語', 'Phrase', 'フレーズ');
        if (card) card.classList.remove('hidden');
        if (wordEl) {
            wordEl.innerHTML = tok.isPhrase
                ? `<span class="inline-flex items-center px-1.5 py-0.5 mr-1.5 rounded-md bg-indigo-600 text-white text-[10px] font-black align-middle">${phraseTag}</span>${escapeOcrHtml(tok.cleanWord)}`
                : escapeOcrHtml(tok.cleanWord);
        }
        if (metaEl) metaEl.textContent = trOcr('查詢釋義中...', 'Looking up...', '辞書検索中...');
        if (meaningEl) meaningEl.textContent = trOcr('⏳ 正在比對免費辭典與片語庫（0 AI 額度）...', '⏳ Checking built-in free dictionary & phrases (0 AI quota)...', '⏳ 無料辞書・フレーズ庫を検索中（AI枠消費0）...');

        if (phraseActionBtn) {
            if (tok.isPhrase && Array.isArray(tok.children) && tok.children.length >= 2) {
                phraseActionBtn.classList.remove('hidden');
                phraseActionBtn.textContent = trOcr('✂️ 拆回單字', '✂️ Split Words', '✂️ 単語に分解');
                phraseActionBtn.onclick = () => splitPhraseToken(tok.id);
            } else {
                phraseActionBtn.classList.remove('hidden');
                phraseActionBtn.textContent = trOcr('🔗 合併片語', '🔗 Merge Phrase', '🔗 フレーズ結合');
                phraseActionBtn.onclick = () => startManualPhraseMergeFromToken(tok.id);
            }
        }

        if (speakBtn) {
            speakBtn.onclick = () => {
                if (global.ReaderPopover && typeof global.ReaderPopover.speakReaderWord === 'function') {
                    global.ReaderPopover.speakReaderWord(tok.cleanWord);
                } else if (typeof global.speakWord === 'function') {
                    global.speakWord(tok.cleanWord);
                }
            };
        }

        if (addBtn) {
            addBtn.onclick = () => {
                const added = addSelectedWord(tok.cleanWord, tok.id);
                if (typeof global.showToast === 'function') {
                    global.showToast(added ? `已將「${tok.cleanWord}」加入下方入庫清單` : `「${tok.cleanWord}」已在下方清單中`, added ? 'success' : 'info');
                }
            };
        }

        const result = await lookupOcrWord(tok.cleanWord);
        if (seq !== state.lookupSeq) return;

        if (!result) {
            if (metaEl) metaEl.textContent = '未命中字典';
            if (meaningEl) meaningEl.textContent = '找不到此詞的現成釋義，可直接加入下方清單由 AI 批次補齊！';
            return;
        }

        const displayWord = result.lemma && result.lemma.toLowerCase() !== tok.cleanWord.toLowerCase()
            ? `${tok.cleanWord} → ${result.lemma}`
            : (result.word || tok.cleanWord);
        if (wordEl) {
            wordEl.innerHTML = tok.isPhrase
                ? `<span class="inline-flex items-center px-1.5 py-0.5 mr-1.5 rounded-md bg-indigo-600 text-white text-[10px] font-black align-middle">片語</span>${escapeOcrHtml(displayWord)}`
                : escapeOcrHtml(displayWord);
        }

        const metaParts = [result.pos, result.phonetic, result.source].filter(Boolean);
        if (metaEl) metaEl.textContent = metaParts.join(' · ') || '詞義解析';
        if (meaningEl) {
            const extraSent = result.sentence
                ? `<div class="mt-1 text-[11px] font-normal text-slate-500 dark:text-slate-400">${escapeOcrHtml(result.sentence)}${result.translation ? ` — ${escapeOcrHtml(result.translation)}` : ''}</div>`
                : '';
            meaningEl.innerHTML = `<div>${escapeOcrHtml(result.meaning || '尚無釋義')}</div>${extraSent}`;
        }

        if (addBtn) {
            addBtn.onclick = () => {
                const targetWord = (tok.isPhrase ? (result.lemma || tok.cleanWord) : (result.lemma || result.word || tok.cleanWord)).trim();
                const added = addSelectedWord(targetWord, tok.id);
                if (typeof global.showToast === 'function') {
                    global.showToast(added ? `已將「${targetWord}」加入下方入庫清單` : `「${targetWord}」已在下方清單中`, added ? 'success' : 'info');
                }
            };
        }
    }

    function handleOverlayTokenClick(tokenId) {
        if (state.suppressNextTap) {
            state.suppressNextTap = false;
            return;
        }
        const tok = state.tokens.find(t => t.id === tokenId);
        if (!tok) return;

        if (state.mode === 'merge') {
            const idx = state.mergeSelectionIds.indexOf(tok.id);
            if (idx >= 0) {
                state.mergeSelectionIds.splice(idx, 1);
            } else {
                state.mergeSelectionIds.push(tok.id);
            }
            renderMergeActionBar();
            renderHotspotsOverlay();
            return;
        }

        if (state.mode === 'select') {
            if (isTokenSelected(tok.cleanWord)) {
                removeSelectedWordByNormOrId(tok.normKey);
            } else {
                addSelectedWord(tok.cleanWord, tok.id);
            }
            return;
        }

        handleTokenLookupClick(tok);
    }

    function groupLineTokensIntoPhrases(lineTokens) {
        if (!Array.isArray(lineTokens) || lineTokens.length === 0) return [];
        const canMatchPhrase = Boolean(global.LZHDictionary && typeof global.LZHDictionary.matchPhraseAt === 'function');
        const sorted = [...lineTokens].sort((a, b) => a.bbox.x0 - b.bbox.x0);
        const heights = sorted.map((t) => Math.max(8, t.bbox.y1 - t.bbox.y0)).sort((a, b) => a - b);
        const medianH = heights[Math.floor(heights.length / 2)] || 18;
        const maxGap = Math.max(medianH * 2.5, 36);

        // 依水平間距切成連續詞段（避免跨欄誤合併）
        const runs = [];
        let curRun = [sorted[0]];
        for (let i = 1; i < sorted.length; i++) {
            const prev = curRun[curRun.length - 1];
            const next = sorted[i];
            const gap = next.bbox.x0 - prev.bbox.x1;
            if (gap > maxGap) {
                runs.push(curRun);
                curRun = [next];
            } else {
                curRun.push(next);
            }
        }
        runs.push(curRun);

        const out = [];
        const ts = Date.now();
        let phrSeq = 0;

        for (const run of runs) {
            const wordStrs = run.map((t) => t.cleanWord);
            let i = 0;
            while (i < run.length) {
                let matched = null;
                if (canMatchPhrase && run.length - i >= 2) {
                    matched = global.LZHDictionary.matchPhraseAt(wordStrs, i);
                }
                if (matched && matched.length >= 2) {
                    const sliceTokens = run.slice(i, i + matched.length);
                    const displayPhrase = sliceTokens.map((t) => t.cleanWord).join(' ').replace(/\s+/g, ' ').trim();
                    out.push({
                        id: `phr_a_${phrSeq++}_${ts}`,
                        rawText: displayPhrase,
                        cleanWord: displayPhrase,
                        lemmaPhrase: matched.entry && matched.entry.word ? matched.entry.word : displayPhrase,
                        normKey: normalizeOcrWordKey(displayPhrase),
                        isPhrase: true,
                        autoPhrase: true,
                        children: sliceTokens.map((t) => ({ ...t })),
                        bbox: computeUnionBbox(sliceTokens)
                    });
                    i += matched.length;
                } else {
                    const tok = run[i];
                    // 單字 a / I 僅供組成片語使用，未組成片語則維持過濾
                    if (isValidOcrWord(tok.rawText, state.ocrLang, false)) {
                        out.push(tok);
                    }
                    i += 1;
                }
            }
        }
        return out;
    }

    function extractOcrTokensFromData(data) {
        const rawWords = [];
        if (data && Array.isArray(data.words) && data.words.length > 0) {
            rawWords.push(...data.words);
        } else if (data && Array.isArray(data.lines)) {
            data.lines.forEach(line => {
                if (line && Array.isArray(line.words)) {
                    rawWords.push(...line.words);
                }
            });
        }

        const ts = Date.now();
        const baseTokens = [];
        rawWords.forEach((w, idx) => {
            if (!w || !w.bbox) return;
            const rawText = String(w.text || '').trim();
            // 允許單字母 a/I 進入行內片語比對（如 a lot of / take a break）
            if (!isValidOcrWord(rawText, state.ocrLang, true)) return;
            const cleanWord = cleanOcrWordToken(rawText);
            const normKey = normalizeOcrWordKey(cleanWord);
            if (!cleanWord || !normKey) return;

            baseTokens.push({
                id: `tok_${idx}_${ts}`,
                rawText,
                cleanWord,
                normKey,
                isPhrase: false,
                bbox: {
                    x0: Number(w.bbox.x0) || 0,
                    y0: Number(w.bbox.y0) || 0,
                    x1: Number(w.bbox.x1) || 0,
                    y1: Number(w.bbox.y1) || 0
                }
            });
        });

        // 依縱座標聚類成視覺行，逐行執行最長優先片語成塊
        baseTokens.sort((a, b) => ((a.bbox.y0 + a.bbox.y1) / 2) - ((b.bbox.y0 + b.bbox.y1) / 2));
        const lines = [];
        for (const tok of baseTokens) {
            const cy = (tok.bbox.y0 + tok.bbox.y1) / 2;
            const h = Math.max(8, tok.bbox.y1 - tok.bbox.y0);
            let placed = false;
            for (const ln of lines) {
                const tol = Math.max(8, Math.min(h, ln.avgH) * 0.65);
                if (Math.abs(cy - ln.avgCy) <= tol) {
                    ln.items.push(tok);
                    ln.avgCy = ((ln.avgCy * (ln.items.length - 1)) + cy) / ln.items.length;
                    ln.avgH = ((ln.avgH * (ln.items.length - 1)) + h) / ln.items.length;
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                lines.push({ avgCy: cy, avgH: h, items: [tok] });
            }
        }

        const mergedAll = [];
        for (const ln of lines) {
            mergedAll.push(...groupLineTokensIntoPhrases(ln.items));
        }
        return mergedAll;
    }

    function ensurePhotoOcrModalDom() {
        if (typeof document === 'undefined') return null;
        let modal = document.getElementById('photoOcrModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'photoOcrModal';
            modal.className = 'hidden fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs items-center justify-center p-3 sm:p-5 lzh-safe-modal';
            modal.innerHTML = `
                <div class="w-full max-w-3xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
                    <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                        <div id="photoOcrHeaderTitle" class="text-sm font-black text-slate-900 dark:text-white">${trOcr('📷 拍照 OCR 點詞與整篇翻譯', '📷 Photo OCR Word & Article Lookup', '📷 写真 OCR タップ翻訳・全文翻訳')}</div>
                        <button type="button" onclick="if(typeof PhotoOcrImporter!=='undefined') PhotoOcrImporter.close()" class="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer" aria-label="Close">✕</button>
                    </div>
                    <div class="p-4 overflow-y-auto space-y-3">
                        <input type="file" id="photoOcrCameraInput" accept="image/*" capture="environment" class="hidden">
                        <input type="file" id="photoOcrGalleryInput" accept="image/*" class="hidden">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-2">
                                <button type="button" id="photoOcrCaptureBtn" onclick="PhotoOcrImporter.triggerCapture(true)" class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-extrabold cursor-pointer">${trOcr('📷 拍照', '📷 Camera', '📷 撮影')}</button>
                                <button type="button" id="photoOcrGalleryBtn" onclick="PhotoOcrImporter.triggerCapture(false)" class="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">${trOcr('🖼️ 相簿選圖', '🖼️ Photos', '🖼️ 写真を選ぶ')}</button>
                                <button type="button" id="photoOcrModeLookupBtn" onclick="PhotoOcrImporter.setMode('lookup')" class="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-extrabold bg-[#007AFF] text-white cursor-pointer">${trOcr('👆 點擊查翻譯', '👆 Tap Lookup', '👆 タップ翻訳')}</button>
                                <button type="button" id="photoOcrModeSelectBtn" onclick="PhotoOcrImporter.setMode('select')" class="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 cursor-pointer">${trOcr('☑️ 選取入庫', '☑️ Multi-Select', '☑️ 複数選択')}</button>
                                <button type="button" id="photoOcrModeMergeBtn" onclick="PhotoOcrImporter.setMode('merge')" class="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 cursor-pointer">${trOcr('🔗 合併片語', '🔗 Merge Phrase', '🔗 フレーズ結合')}</button>
                            </div>
                            <select id="photoOcrLangSelect" onchange="PhotoOcrImporter.setOcrLang(this.value)" class="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none">
                                <option value="eng">${trOcr('英文 OCR', 'English OCR', '英語 OCR')}</option>
                                <option value="eng+chi_tra">${trOcr('中英混排 OCR', 'EN + ZH OCR', '英中混在 OCR')}</option>
                            </select>
                        </div>
                        <div id="photoOcrModeHint" class="text-[11px] text-slate-500 dark:text-slate-400"></div>
                        <div id="photoOcrMergeActionBar" class="hidden"></div>
                        <div id="photoOcrProgressBox" class="hidden p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
                            <div class="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                <span id="photoOcrProgressText">${trOcr('正在辨識...', 'Recognizing...', '認識中...')}</span>
                                <span id="photoOcrProgressPct">0%</span>
                            </div>
                            <div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div id="photoOcrProgressBar" class="h-full bg-[#007AFF] transition-all" style="width:0%"></div>
                            </div>
                        </div>
                        <!-- 可縮放、可拖曳、可一鍵全螢幕展開之 OCR 圖片舞台 -->
                        <div id="photoOcrStageShell" class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 overflow-hidden flex flex-col">
                            <div id="photoOcrZoomBar" class="px-3 py-2 bg-white/90 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                                <div class="flex items-center gap-1.5">
                                    <button type="button" id="photoOcrExitFsBtn" onclick="PhotoOcrImporter.toggleImageFullscreen(false)" class="hidden px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer items-center gap-1">
                                        <i class="fa-solid fa-chevron-left"></i><span id="photoOcrExitFsLabel">${trOcr('退出全螢幕', 'Exit Fullscreen', '全画面を終了')}</span>
                                    </button>
                                    <div id="photoOcrFsModeGroup" class="hidden items-center gap-1">
                                        <button type="button" data-ocr-fs-mode="lookup" onclick="PhotoOcrImporter.setMode('lookup')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-[#007AFF] text-white cursor-pointer">${trOcr('點查', 'Lookup', '検索')}</button>
                                        <button type="button" data-ocr-fs-mode="select" onclick="PhotoOcrImporter.setMode('select')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 text-slate-200 cursor-pointer">${trOcr('多選', 'Select', '選択')}</button>
                                        <button type="button" data-ocr-fs-mode="merge" onclick="PhotoOcrImporter.setMode('merge')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 text-slate-200 cursor-pointer">${trOcr('合片語', 'Merge', '結合')}</button>
                                    </div>
                                    <span id="photoOcrPhraseBadgeCount" class="hidden text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"></span>
                                </div>
                                <div class="flex items-center gap-1.5 ml-auto">
                                    <button type="button" id="photoOcrZoomOutBtn" onclick="PhotoOcrImporter.zoomOut()" class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-black flex items-center justify-center cursor-pointer" title="${trOcr('縮小圖片', 'Zoom Out', '縮小')}" aria-label="Zoom out">−</button>
                                    <button type="button" id="photoOcrZoomResetBtn" onclick="PhotoOcrImporter.resetZoom()" class="px-2.5 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-mono font-bold cursor-pointer" title="${trOcr('重設縮放 100%', 'Reset Zoom 100%', '100%にリセット')}">100%</button>
                                    <button type="button" id="photoOcrZoomInBtn" onclick="PhotoOcrImporter.zoomIn()" class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-black flex items-center justify-center cursor-pointer" title="${trOcr('放大圖片', 'Zoom In', '拡大')}" aria-label="Zoom in">＋</button>
                                    <button type="button" id="photoOcrFullscreenBtn" onclick="PhotoOcrImporter.toggleImageFullscreen()" class="px-2.5 h-8 rounded-lg bg-[#007AFF]/12 hover:bg-[#007AFF]/20 text-[#007AFF] dark:text-[#64D2FF] text-xs font-bold flex items-center gap-1 cursor-pointer" title="${trOcr('全螢幕展示圖片', 'Fullscreen Viewer', '全画面表示')}">
                                        <i class="fa-solid fa-expand text-[11px]"></i><span id="photoOcrFullscreenBtnLabel">${trOcr('全螢幕', 'Fullscreen', '全画面')}</span>
                                    </button>
                                </div>
                            </div>
                            <div id="photoOcrViewport" class="relative overflow-hidden flex items-center justify-center p-2 min-h-[200px] max-h-[62vh] select-none" style="touch-action:none;">
                                <div id="photoOcrEmptyPlaceholder" class="text-xs text-slate-500 py-10">${trOcr('請拍照或從相簿選擇照片開始辨識（辨識後自動將片語做成獨立塊，支援縮放與全螢幕看圖）', 'Take a photo or choose an image to scan (phrases are auto-grouped into blocks; zoom & fullscreen supported)', '撮影または写真を選択して認識開始（フレーズ自動結合・拡大縮小・全画面表示対応）')}</div>
                                <div id="photoOcrTransformLayer" class="will-change-transform origin-center transition-transform duration-75 ease-out">
                                    <div id="photoOcrImageWrapper" class="hidden relative">
                                        <img id="photoOcrImage" alt="OCR Preview" draggable="false">
                                        <div id="photoOcrOverlay" class="absolute inset-0"></div>
                                    </div>
                                </div>
                            </div>
                            <div id="photoOcrLookupCard" class="hidden m-2.5 p-3 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-[#007AFF]/30 shadow-lg space-y-1.5">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="min-w-0">
                                        <span id="photoOcrLookupWord" class="text-sm font-black text-slate-900 dark:text-white"></span>
                                        <span id="photoOcrLookupMeta" class="ml-2 text-[11px] text-slate-500 dark:text-slate-400"></span>
                                    </div>
                                    <div class="flex items-center gap-1.5 shrink-0">
                                        <button type="button" id="photoOcrLookupPhraseActionBtn" class="hidden px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold cursor-pointer"></button>
                                        <button type="button" id="photoOcrLookupSpeakBtn" class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-xs font-bold cursor-pointer">${trOcr('🔊 發音', '🔊 Audio', '🔊 発音')}</button>
                                        <button type="button" id="photoOcrLookupAddBtn" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer">${trOcr('＋ 入庫', '＋ Save', '＋ 保存')}</button>
                                        <button type="button" onclick="PhotoOcrImporter.hideLookupCard()" class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white text-xs font-bold cursor-pointer" aria-label="Close">✕</button>
                                    </div>
                                </div>
                                <div id="photoOcrLookupMeaning" class="text-xs font-semibold text-slate-700 dark:text-slate-200"></div>
                            </div>
                        </div>
                        <div id="photoOcrArticleTranslateBar"></div>
                        <div class="p-3 rounded-2xl bg-emerald-50/70 dark:bg-slate-800/80 border border-emerald-200 dark:border-emerald-800 space-y-2">
                            <div class="flex items-center justify-between text-xs font-bold">
                                <span id="photoOcrSelectedHeading">${trOcr('已選取單字', 'Selected Words', '選択済みの単語')} (<span id="photoOcrSelectedCountBadge">0</span>)</span>
                                <div class="flex gap-1.5">
                                    <button type="button" id="photoOcrSelectAllBtn" onclick="PhotoOcrImporter.selectAllRecognizedWords()" class="px-2 py-0.5 rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[11px] cursor-pointer">${trOcr('全選', 'Select All', 'すべて選択')}</button>
                                    <button type="button" id="photoOcrClearAllBtn" onclick="PhotoOcrImporter.clearSelectedWords()" class="px-2 py-0.5 rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[11px] cursor-pointer">${trOcr('清空', 'Clear', 'クリア')}</button>
                                </div>
                            </div>
                            <div id="photoOcrSelectedChips" class="flex flex-wrap gap-1.5"></div>
                            <div class="flex flex-wrap items-center gap-2">
                                <select id="photoOcrTargetDeck" onchange="PhotoOcrImporter.handleDeckSelectChange(this.value)" class="flex-1 min-w-[130px] px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"></select>
                                <input type="text" id="photoOcrNewDeckInput" placeholder="${trOcr('輸入新字庫名稱', 'Enter new deck name', '新しい単語帳名を入力')}" class="hidden flex-1 min-w-[120px] px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-400 text-xs font-bold">
                                <button type="button" id="photoOcrConfirmImportBtn" onclick="PhotoOcrImporter.confirmImportAndAiFill()" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer">${trOcr('確認加入並智慧補齊', 'Save Selected', '選択した単語を保存')}</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            bindModalEvents();
        }
        ensureArticleTranslationBarMounted(modal);
        return modal;
    }

    function ensureArticleTranslationBarMounted(scopeEl) {
        const root = scopeEl || (typeof document !== 'undefined' ? document.getElementById('photoOcrModal') : null);
        if (!root) return null;
        let bar = root.querySelector('#photoOcrArticleTranslateBar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'photoOcrArticleTranslateBar';
            const anchor = root.querySelector('#photoOcrLookupCard') || root.querySelector('#photoOcrImageWrapper')?.parentElement || root.firstElementChild;
            if (anchor && anchor.parentElement) {
                anchor.parentElement.insertBefore(bar, anchor.nextSibling);
            } else {
                root.appendChild(bar);
            }
        }
        return bar;
    }

    function getEffectiveRawArticleText() {
        if (state.fullRawText && state.fullRawText.trim()) return state.fullRawText.trim();
        if (Array.isArray(state.tokens) && state.tokens.length > 0) {
            return state.tokens.map(t => t.cleanWord).filter(Boolean).join(' ');
        }
        return '';
    }

    function renderArticleTranslationSection() {
        const bar = ensureArticleTranslationBarMounted();
        if (!bar) return;
        const hasSource = Boolean(state.imageSrc || getEffectiveRawArticleText());
        if (!hasSource) {
            bar.innerHTML = '';
            return;
        }

        const rawText = getEffectiveRawArticleText();
        const trans = String(state.articleTranslation || '').trim();
        const busy = Boolean(state.isTranslatingArticle);

        bar.className = 'p-3 rounded-2xl bg-amber-50/70 dark:bg-slate-800/80 border border-amber-200 dark:border-amber-700/70 space-y-2';
        bar.innerHTML = `
            <div class="flex flex-wrap items-center gap-2">
                <button type="button" id="photoOcrTranslateArticleBtn" ${busy ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer">
                    <span>✨</span><span>${busy ? trOcr('整篇翻譯中...', 'Translating...', '全文翻訳中...') : trOcr('整篇翻譯成中文', 'Translate Full Article', '記事全文を翻訳')}</span>
                </button>
                ${trans ? `
                    <button type="button" id="photoOcrCopyArticleBtn" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">${trOcr('複製整篇譯文', 'Copy Translation', '訳文をコピー')}</button>
                    <button type="button" id="photoOcrToggleViewArticleBtn" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer">${state.articleViewMode === 'both' ? trOcr('僅看譯文', 'Translation Only', '訳文のみ') : trOcr('原文對照', 'Side-by-Side', '原文と対照')}</button>
                ` : ''}
            </div>
            ${trans ? `
                <div id="photoOcrArticleResultCard" class="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 max-h-56 overflow-y-auto space-y-2 select-text">
                    ${state.articleViewMode === 'both' && rawText ? `
                        <div class="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-wrap leading-relaxed pb-2 border-b border-slate-100 dark:border-slate-800">${escapeOcrHtml(rawText)}</div>
                    ` : ''}
                    <div class="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">${escapeOcrHtml(trans)}</div>
                </div>
            ` : `<div class="text-[11px] text-amber-800/80 dark:text-amber-300/80">${trOcr('點擊上方按鈕即可保留段落格式將整篇文章翻譯成流暢繁體中文；仍可點擊圖片單字入庫。', 'Click above to translate the entire scanned article while keeping paragraphs intact.', '上のボタンで段落を保ったまま記事全文を翻訳できます。画像内の単語タップ保存も併用可能。')}</div>`}
        `;

        const transBtn = document.getElementById('photoOcrTranslateArticleBtn');
        if (transBtn) transBtn.onclick = () => translateFullArticleToChinese();
        const copyBtn = document.getElementById('photoOcrCopyArticleBtn');
        if (copyBtn) copyBtn.onclick = () => copyArticleTranslation();
        const toggleBtn = document.getElementById('photoOcrToggleViewArticleBtn');
        if (toggleBtn) {
            toggleBtn.onclick = () => {
                state.articleViewMode = state.articleViewMode === 'both' ? 'trans' : 'both';
                renderArticleTranslationSection();
            };
        }
    }

    async function copyArticleTranslation() {
        const text = String(state.articleTranslation || '').trim();
        if (!text) {
            if (typeof global.showToast === 'function') global.showToast('尚無整篇譯文可複製', 'info');
            return false;
        }
        let copied = false;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(text);
                copied = true;
            }
        } catch (e) {}
        if (!copied) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', 'true');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                copied = Boolean(document.execCommand('copy'));
                document.body.removeChild(ta);
            } catch (e) {}
        }
        if (typeof global.showToast === 'function') {
            global.showToast(copied ? '已複製整篇中文譯文' : '複製失敗，請手動選取複製', copied ? 'success' : 'warning');
        }
        return copied;
    }

    async function translateFullArticleToChinese() {
        if (state.isTranslatingArticle) return '';
        const sourceText = getEffectiveRawArticleText();
        if (!sourceText) {
            if (typeof global.showToast === 'function') {
                global.showToast('請先拍照／選圖並等待文字辨識完成', 'warning');
            }
            return '';
        }

        let aiConsentOk = true;
        if (typeof global.ensureAiPrivacyConsent === 'function') {
            aiConsentOk = await global.ensureAiPrivacyConsent({ feature: 'def_fill' });
        }
        if (!aiConsentOk) {
            return '';
        }

        state.isTranslatingArticle = true;
        renderArticleTranslationSection();

        try {
            let translated = '';
            if (typeof global.callGeminiApi === 'function') {
                try {
                    const prompt = `請將以下整篇文章／圖片 OCR 原文完整翻譯成自然流暢的「繁體中文」，嚴格保留原本的段落換行結構，僅直接輸出中文譯文（不要加額外說明或 Markdown 框）：\n\n${sourceText}`;
                    translated = await global.callGeminiApi(prompt, { silent: true, feature: 'def_fill' });
                } catch (e) {
                    console.warn('[PhotoOcr] Gemini full-article translation failed, trying fallback:', e);
                }
            }

            if (!translated) {
                try {
                    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-TW&dt=t&q=${encodeURIComponent(sourceText.slice(0, 3500))}`;
                    const resp = await fetch(url);
                    if (resp.ok) {
                        const data = await resp.json();
                        if (Array.isArray(data) && Array.isArray(data[0])) {
                            translated = data[0].map(seg => (Array.isArray(seg) ? seg[0] : '')).join('').trim();
                        }
                    }
                } catch (e) {}
            }

            translated = String(translated || '').trim();
            if (!translated) {
                if (typeof global.showToast === 'function') {
                    global.showToast('整篇翻譯失敗，請檢查網路連線或 API Key 設定', 'error');
                }
                return '';
            }

            state.articleTranslation = translated;
            if (typeof global.showToast === 'function') {
                global.showToast('整篇文章翻譯成中文完成！', 'success');
            }
            return translated;
        } finally {
            state.isTranslatingArticle = false;
            renderArticleTranslationSection();
        }
    }

    async function runOcrOnLoadedImage() {
        if (!state.imageSrc) return;
        const myRunToken = ++state.lastRecognizeToken;
        state.isRecognizing = true;
        state.tokens = [];
        state.fullRawText = '';
        state.articleTranslation = '';
        renderHotspotsOverlay();
        renderArticleTranslationSection();
        hideLookupCard();

        updateProgressUI(true, 5, '正在準備 OCR 辨識引擎...');

        let worker = null;
        try {
            const Tesseract = await loadTesseractScript();
            if (myRunToken !== state.lastRecognizeToken) return;

            updateProgressUI(true, 18, `正在載入 ${state.ocrLang === 'eng' ? '英文' : '中英'} 辨識模型...`);

            worker = await Tesseract.createWorker(state.ocrLang, 1, {
                logger: (m) => {
                    if (myRunToken !== state.lastRecognizeToken) return;
                    if (m && typeof m.progress === 'number') {
                        const base = m.status === 'recognizing text' ? 35 : 15;
                        const span = m.status === 'recognizing text' ? 63 : 20;
                        const pct = base + Math.round(m.progress * span);
                        const statusLabel = m.status === 'recognizing text'
                            ? '正在辨識圖片中的單字與座標...'
                            : '正在下載／初始化離線 OCR 模型...';
                        updateProgressUI(true, pct, statusLabel);
                    }
                }
            });

            if (myRunToken !== state.lastRecognizeToken) return;

            if (global.LZHDictionary && typeof global.LZHDictionary.loadCorePacks === 'function') {
                try { await global.LZHDictionary.loadCorePacks(false); } catch (e) {}
            }

            const result = await worker.recognize(state.imageSrc);
            if (myRunToken !== state.lastRecognizeToken) return;

            const data = result && result.data ? result.data : {};
            state.fullRawText = String(data.text || '').trim();
            state.tokens = extractOcrTokensFromData(data);
            const phraseCount = state.tokens.filter((t) => t.isPhrase).length;

            updatePhraseCountBadge();
            updateProgressUI(
                true,
                100,
                `辨識完成：共 ${state.tokens.length} 個熱區${phraseCount > 0 ? `（含 ${phraseCount} 個自動片語塊）` : ''}`
            );
            setTimeout(() => {
                if (myRunToken === state.lastRecognizeToken) updateProgressUI(false);
            }, 900);

            renderHotspotsOverlay();
            renderArticleTranslationSection();

            if (state.tokens.length === 0 && typeof global.showToast === 'function') {
                global.showToast('未偵測到清晰的英文單字，請換一張光線充足且字體清晰的照片', 'warning');
            }
        } catch (err) {
            console.error('[PhotoOcr] OCR recognition failed:', err);
            updateProgressUI(false);
            if (typeof global.showToast === 'function') {
                global.showToast(`OCR 辨識失敗：${err.message || '請確認網路連線或圖片格式'}`, 'error');
            }
        } finally {
            state.isRecognizing = false;
            if (worker && typeof worker.terminate === 'function') {
                try { await worker.terminate(); } catch (e) {}
            }
        }
    }

    async function normalizeAndCompressImageSource(fileOrDataUrl, maxDim = 1920, quality = 0.92) {
        let objectUrl = '';
        let srcUrl = '';

        if (fileOrDataUrl instanceof Blob) {
            objectUrl = URL.createObjectURL(fileOrDataUrl);
            srcUrl = objectUrl;
        } else {
            srcUrl = String(fileOrDataUrl || '');
        }

        try {
            const img = new Image();
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = () => reject(new Error('圖片載入失敗'));
                img.src = srcUrl;
            });

            // 依賴現代瀏覽器與 WebView 原生 EXIF 方向校正，禁止手動額外疊加旋轉矩陣
            const srcW = img.naturalWidth || img.width || 1;
            const srcH = img.naturalHeight || img.height || 1;
            const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
            const outW = Math.max(1, Math.round(srcW * scale));
            const outH = Math.max(1, Math.round(srcH * scale));

            const canvas = document.createElement('canvas');
            canvas.width = outW;
            canvas.height = outH;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, outW, outH);
            return canvas.toDataURL('image/jpeg', quality);
        } finally {
            if (objectUrl) {
                try { URL.revokeObjectURL(objectUrl); } catch (e) {}
            }
        }
    }

    function updatePhraseCountBadge() {
        const badge = document.getElementById('photoOcrPhraseBadgeCount');
        if (!badge) return;
        const phraseCount = state.tokens.filter((t) => t && t.isPhrase).length;
        if (phraseCount > 0) {
            badge.textContent = trOcr(`🧩 ${phraseCount} 組片語塊`, `🧩 ${phraseCount} Phrases`, `🧩 ${phraseCount} フレーズ塊`);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    function applyZoomTransform() {
        const layer = document.getElementById('photoOcrTransformLayer');
        const label = document.getElementById('photoOcrZoomResetBtn');
        const vp = document.getElementById('photoOcrViewport');
        if (state.zoom <= 1.01) {
            state.zoom = 1;
            state.panX = 0;
            state.panY = 0;
        } else if (vp) {
            const maxX = Math.max(80, (vp.clientWidth || 320) * (state.zoom - 1) * 0.65);
            const maxY = Math.max(80, (vp.clientHeight || 320) * (state.zoom - 1) * 0.65);
            state.panX = Math.max(-maxX, Math.min(maxX, state.panX));
            state.panY = Math.max(-maxY, Math.min(maxY, state.panY));
        }
        if (layer) {
            layer.style.transform = `translate3d(${state.panX.toFixed(1)}px, ${state.panY.toFixed(1)}px, 0) scale(${state.zoom.toFixed(3)})`;
        }
        if (label) {
            label.textContent = `${Math.round(state.zoom * 100)}%`;
        }
        if (vp) {
            vp.style.cursor = state.zoom > 1.01 ? 'grab' : 'default';
        }
    }

    function setZoom(nextZoom) {
        const clamped = Math.max(1, Math.min(4.5, Number(nextZoom) || 1));
        state.zoom = Math.round(clamped * 100) / 100;
        applyZoomTransform();
    }

    function zoomIn() {
        setZoom(state.zoom + 0.35);
    }

    function zoomOut() {
        setZoom(state.zoom - 0.35);
    }

    function resetZoom() {
        state.zoom = 1;
        state.panX = 0;
        state.panY = 0;
        applyZoomTransform();
    }

    let fsStageAnchor = null;

    function toggleImageFullscreen(forceState) {
        const shell = document.getElementById('photoOcrStageShell');
        if (!shell) return false;
        const next = forceState !== undefined ? Boolean(forceState) : !state.isImageFullscreen;
        state.isImageFullscreen = next;

        // Portal 至 document.body，確保在 iOS WKWebView / Safari 捲動容器中亦絕對不被裁切且 100% 滿版
        if (next) {
            if (shell.parentElement && shell.parentElement !== document.body) {
                if (!fsStageAnchor) {
                    fsStageAnchor = document.createComment('photoOcrStageAnchor');
                }
                shell.parentElement.insertBefore(fsStageAnchor, shell);
                document.body.appendChild(shell);
            }
        } else if (fsStageAnchor && fsStageAnchor.parentNode) {
            fsStageAnchor.parentNode.insertBefore(shell, fsStageAnchor);
            fsStageAnchor.parentNode.removeChild(fsStageAnchor);
            fsStageAnchor = null;
        }

        shell.classList.toggle('lzh-ocr-viewer-fullscreen', next);

        const exitBtn = document.getElementById('photoOcrExitFsBtn');
        const fsModeGroup = document.getElementById('photoOcrFsModeGroup');
        const fsBtnLabel = document.getElementById('photoOcrFullscreenBtnLabel');
        const fsBtn = document.getElementById('photoOcrFullscreenBtn');

        if (exitBtn) {
            exitBtn.classList.toggle('hidden', !next);
            exitBtn.classList.toggle('inline-flex', next);
        }
        if (fsModeGroup) {
            fsModeGroup.classList.toggle('hidden', !next);
            fsModeGroup.classList.toggle('inline-flex', next);
        }
        if (fsBtnLabel) fsBtnLabel.textContent = next ? trOcr('縮小視窗', 'Exit Full', '縮小') : trOcr('全螢幕', 'Fullscreen', '全画面');
        if (fsBtn) {
            const ic = fsBtn.querySelector('i');
            if (ic) ic.className = next ? 'fa-solid fa-compress text-[11px]' : 'fa-solid fa-expand text-[11px]';
        }

        syncStageBoxDimensions();
        applyZoomTransform();
        updateModeToolbarUI();
        return next;
    }

    function syncStageBoxDimensions() {
        const stage = document.getElementById('photoOcrImageWrapper');
        const img = document.getElementById('photoOcrImage');
        const overlay = document.getElementById('photoOcrOverlay');
        if (!stage || !img || !overlay) return;
        stage.style.display = 'inline-block';
        stage.style.position = 'relative';
        stage.style.width = 'auto';
        stage.style.height = 'auto';
        stage.style.maxWidth = '100%';
        stage.style.lineHeight = '0';
        img.style.display = 'block';
        img.style.maxWidth = state.isImageFullscreen ? '96vw' : '100%';
        img.style.maxHeight = state.isImageFullscreen ? '84dvh' : '58vh';
        img.style.width = 'auto';
        img.style.height = 'auto';
        img.style.objectFit = 'contain';
        overlay.style.position = 'absolute';
        overlay.style.inset = '0px';
    }

    function displayLoadedImage(dataUrl) {
        ensurePhotoOcrModalDom();
        const placeholder = document.getElementById('photoOcrEmptyPlaceholder');
        const stage = document.getElementById('photoOcrImageWrapper');
        const img = document.getElementById('photoOcrImage');

        if (!img || !stage) return;

        state.imageSrc = dataUrl;
        state.tokens = [];
        state.mergeSelectionIds = [];
        state.fullRawText = '';
        state.articleTranslation = '';
        state.activeTokenId = null;
        resetZoom();
        updatePhraseCountBadge();
        hideLookupCard();
        renderHotspotsOverlay();
        renderArticleTranslationSection();

        img.onload = () => {
            state.naturalWidth = img.naturalWidth || img.width || 1;
            state.naturalHeight = img.naturalHeight || img.height || 1;
            if (placeholder) placeholder.classList.add('hidden');
            stage.classList.remove('hidden');
            syncStageBoxDimensions();
            runOcrOnLoadedImage();
        };
        img.onerror = () => {
            if (typeof global.showToast === 'function') {
                global.showToast('圖片載入失敗，請改選其他照片檔案', 'error');
            }
        };
        img.src = dataUrl;
    }

    async function handleFileSelected(file) {
        if (!file) return;
        try {
            const normalizedUrl = await normalizeAndCompressImageSource(file, 1920, 0.92);
            if (normalizedUrl) displayLoadedImage(normalizedUrl);
        } catch (err) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const dataUrl = e.target && e.target.result ? String(e.target.result) : '';
                if (dataUrl) displayLoadedImage(dataUrl);
            };
            reader.onerror = () => {
                if (typeof global.showToast === 'function') {
                    global.showToast('讀取圖片檔案失敗', 'error');
                }
            };
            reader.readAsDataURL(file);
        }
    }

    async function triggerCapture(preferCamera = true) {
        // 1. 優先偵測 Capacitor 原生 Camera 外掛
        const capCamera = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.Camera;
        if (capCamera && typeof capCamera.getPhoto === 'function') {
            try {
                const photo = await capCamera.getPhoto({
                    quality: 92,
                    allowEditing: false,
                    resultType: 'dataUrl',
                    source: preferCamera ? 'CAMERA' : 'PHOTOS'
                });
                const src = photo && (photo.dataUrl || (photo.base64String ? `data:image/${photo.format || 'jpeg'};base64,${photo.base64String}` : '') || photo.webPath);
                if (src) {
                    displayLoadedImage(src);
                    return true;
                }
            } catch (err) {
                const msg = String(err && err.message || '');
                if (/cancel/i.test(msg)) return false;
                console.warn('[PhotoOcr] Capacitor Camera fallback to web file input:', err);
            }
        }

        // 2. 純 Web / 未安裝原生外掛自動降級使用 <input type="file">
        const inputId = preferCamera ? 'photoOcrCameraInput' : 'photoOcrGalleryInput';
        const input = document.getElementById(inputId);
        if (input) {
            input.value = '';
            input.click();
            return true;
        }
        return false;
    }

    async function confirmImportAndAiFill() {
        if (state.selectedItems.length === 0) {
            if (typeof global.showToast === 'function') {
                global.showToast('請先選取至少 1 個要加入字庫的單字！', 'warning');
            }
            return false;
        }

        const select = document.getElementById('photoOcrTargetDeck');
        const newInput = document.getElementById('photoOcrNewDeckInput');
        const defaultCat = (typeof t === 'function' && t('defaultCategoryName') && t('defaultCategoryName') !== 'defaultCategoryName')
            ? t('defaultCategoryName')
            : '預設字庫';

        let targetCategory = defaultCat;
        if (select) {
            if (select.value === '__NEW__') {
                const customName = newInput ? newInput.value.trim() : '';
                if (!customName) {
                    if (typeof global.showToast === 'function') {
                        global.showToast('請先輸入新字庫名稱！', 'warning');
                    }
                    if (newInput) newInput.focus();
                    return false;
                }
                targetCategory = customName;
            } else if (select.value) {
                targetCategory = select.value.trim();
            }
        }

        localStorage.setItem('lzhcard_last_ocr_deck', targetCategory);

        if (typeof global.autoDeduplicateWordList === 'function') {
            global.autoDeduplicateWordList({ silent: true });
        }

        const list = (typeof global.wordList !== 'undefined' && Array.isArray(global.wordList))
            ? global.wordList
            : [];

        const isValidFn = typeof global.isValidFieldValue === 'function'
            ? global.isValidFieldValue
            : (v) => Boolean(v && String(v).trim() && !String(v).includes('解析中'));

        const addedCards = [];
        let skippedDuplicateCount = 0;

        for (const item of state.selectedItems) {
            const cleanedObj = (typeof global.sanitizeWordAndPos === 'function')
                ? global.sanitizeWordAndPos(item.word, '', '')
                : { word: item.word, pos: '', meaning: '' };
            const cleanWord = String(cleanedObj.word || item.word).trim().replace(/\s+/g, ' ');
            const normWord = normalizeOcrWordKey(cleanWord);
            if (!cleanWord || !normWord) continue;

            const existsInTarget = list.some(w =>
                (w.category || defaultCat).trim().toLowerCase() === targetCategory.toLowerCase() &&
                normalizeOcrWordKey(w.word) === normWord
            );

            if (existsInTarget) {
                skippedDuplicateCount++;
                continue;
            }

            // 檢查其他字庫是否已有同名單字，完整繼承 FSRS 進度與已有欄位
            const matchingOthers = list.filter(w => normalizeOcrWordKey(w.word) === normWord);
            let bestMatch = matchingOthers[0] || null;
            if (matchingOthers.length > 1 && typeof global.compareCardProgress === 'function') {
                matchingOthers.forEach(c => {
                    if (global.compareCardProgress(c, bestMatch) > 0) bestMatch = c;
                });
            }

            const detCardId = (typeof global.generateDeterministicCardId === 'function')
                ? global.generateDeterministicCardId(targetCategory, cleanWord)
                : ('w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));
            const detDeckId = (typeof global.generateDeterministicDeckId === 'function')
                ? global.generateDeterministicDeckId(targetCategory)
                : undefined;

            // v15.4.3：若其他字庫無現成資料，優先查三層免費辭典＆片語庫（0 AI 額度秒填！）
            let freeDictHit = null;
            if ((!bestMatch || !isValidFn(bestMatch.meaning, 'meaning')) && global.LZHDictionary && typeof global.LZHDictionary.lookup === 'function') {
                try {
                    freeDictHit = await global.LZHDictionary.lookup(cleanWord, 'en', { wantExample: true });
                } catch (e) {}
            }

            const newCard = {
                id: detCardId,
                deckId: detDeckId,
                category: targetCategory,
                word: cleanWord,
                pos: bestMatch && isValidFn(bestMatch.pos, 'pos') ? bestMatch.pos : ((freeDictHit && freeDictHit.pos) || cleanedObj.pos || (cleanWord.includes(' ') ? 'phr.' : '')),
                phonetic: bestMatch && isValidFn(bestMatch.phonetic, 'phonetic') ? bestMatch.phonetic : ((freeDictHit && freeDictHit.phonetic) || ''),
                meaning: bestMatch && isValidFn(bestMatch.meaning, 'meaning') ? bestMatch.meaning : ((freeDictHit && freeDictHit.meaning) || 'AI 自動解析中...'),
                sentence: bestMatch && isValidFn(bestMatch.sentence, 'sentence') ? bestMatch.sentence : ((freeDictHit && freeDictHit.sentence) || ''),
                translation: bestMatch && isValidFn(bestMatch.translation, 'translation') ? bestMatch.translation : ((freeDictHit && freeDictHit.translation) || ''),
                level: bestMatch ? (bestMatch.level || 1) : 1,
                knowStreak: bestMatch ? (bestMatch.knowStreak || 0) : 0,
                state: bestMatch ? (bestMatch.state || 'new') : 'new',
                stability: bestMatch && typeof bestMatch.stability === 'number' ? bestMatch.stability : 0,
                difficulty: bestMatch && typeof bestMatch.difficulty === 'number' ? bestMatch.difficulty : 5.5,
                reps: bestMatch ? (bestMatch.reps || 0) : 0,
                lapses: bestMatch ? (bestMatch.lapses || 0) : 0,
                lastReview: bestMatch ? (bestMatch.lastReview || 0) : 0,
                nextReview: bestMatch ? (bestMatch.nextReview || 0) : 0,
                freeLevel: bestMatch ? (bestMatch.freeLevel || 1) : 1,
                freeStreak: bestMatch ? (bestMatch.freeStreak || 0) : 0,
                updatedAt: Date.now()
            };

            if (typeof global.migrateCardFSRS === 'function') {
                global.migrateCardFSRS(newCard);
            }

            list.unshift(newCard);
            addedCards.push(newCard);
        }

        if (addedCards.length === 0) {
            if (typeof global.showToast === 'function') {
                global.showToast(`選取的 ${skippedDuplicateCount} 個單字皆已存在於「${targetCategory}」，已自動略過重複項`, 'info');
            }
            return false;
        }

        if (typeof global.saveStorage === 'function') global.saveStorage();
        if (typeof global.updateCategorySelects === 'function') global.updateCategorySelects();
        if (typeof global.updateUI === 'function') global.updateUI();

        closeModalAndResetSelection();

        const cardsNeedingAi = addedCards.filter(c => !isValidFn(c.meaning, 'meaning'));
        if (typeof global.showToast === 'function') {
            const skipNote = skippedDuplicateCount > 0 ? `（略過 ${skippedDuplicateCount} 個重複項）` : '';
            const freeFilled = addedCards.length - cardsNeedingAi.length;
            if (cardsNeedingAi.length === 0) {
                global.showToast(`⚡ 已加入 ${addedCards.length} 個詞條${skipNote}，全部由免費辭典秒填（0 AI 額度）！`, 'success');
            } else {
                global.showToast(`已加入 ${addedCards.length} 個詞條${skipNote}（免費辭典秒填 ${freeFilled} 個，其餘 ${cardsNeedingAi.length} 個背景 AI 解析中）`, 'success');
            }
        }
        if (cardsNeedingAi.length > 0 && typeof global.runBatchAiAutoFill === 'function') {
            try {
                await global.runBatchAiAutoFill(cardsNeedingAi, () => {
                    const now = Date.now();
                    cardsNeedingAi.forEach(c => { c.updatedAt = now; });
                    if (typeof global.saveStorage === 'function') global.saveStorage();
                    if (typeof global.updateUI === 'function') global.updateUI();
                });

                const doneTs = Date.now();
                cardsNeedingAi.forEach(c => { c.updatedAt = doneTs; });
                if (typeof global.saveStorage === 'function') global.saveStorage();
                if (typeof global.updateUI === 'function') global.updateUI();

                if (typeof global.showToast === 'function') {
                    global.showToast(`✅ 拍照入庫 ${cardsNeedingAi.length} 個單字 AI 釋義與例句生成完成！`, 'success');
                }
            } catch (err) {
                console.warn('[PhotoOcr] 背景 AI 補齊失敗或中斷:', err);
            }
        }

        return addedCards.length;
    }

    function closeModalAndResetSelection() {
        if (state.isImageFullscreen) toggleImageFullscreen(false);
        state.selectedItems = [];
        state.mergeSelectionIds = [];
        renderSelectedChipsBar();
        if (typeof global.closeModal === 'function') {
            global.closeModal('photoOcrModal');
        } else {
            const modal = document.getElementById('photoOcrModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
        }
    }

    function open(options = {}) {
        ensurePhotoOcrModalDom();
        populateDeckSelector();
        updateModeToolbarUI();
        renderSelectedChipsBar();
        renderArticleTranslationSection();
        applyZoomTransform();

        if (typeof global.openModal === 'function') {
            global.openModal('photoOcrModal');
        } else {
            const modal = document.getElementById('photoOcrModal');
            if (modal) {
                modal.classList.remove('hidden');
                modal.classList.add('flex');
            }
        }

        if (options && options.imageDataUrl) {
            displayLoadedImage(options.imageDataUrl);
        }
    }

    function close() {
        if (state.isImageFullscreen) {
            toggleImageFullscreen(false);
            return;
        }
        if (typeof global.closeModal === 'function') {
            global.closeModal('photoOcrModal');
        } else {
            const modal = document.getElementById('photoOcrModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
        }
    }

    function bindViewportZoomGestures() {
        const vp = document.getElementById('photoOcrViewport');
        if (!vp || vp.dataset.zoomBound === '1') return;
        vp.dataset.zoomBound = '1';

        // 1. 滑鼠滾輪順暢縮放
        vp.addEventListener('wheel', (e) => {
            if (!state.imageSrc) return;
            e.preventDefault();
            const step = e.deltaY < 0 ? 0.22 : -0.22;
            setZoom(state.zoom + step);
        }, { passive: false });

        // 2. 雙擊快速放大 2.2x / 還原 100%
        vp.addEventListener('dblclick', (e) => {
            if (!state.imageSrc) return;
            if (e.target && typeof e.target.closest === 'function' && e.target.closest('button[data-ocr-token-id]')) return;
            if (state.zoom > 1.15) {
                resetZoom();
            } else {
                setZoom(2.2);
            }
        });

        // 3. 滑鼠拖曳平移（僅於放大狀態啟動，超過 6px 才抑制誤點熱區）
        let dragActive = false;
        let dragMoved = false;
        let dragStartX = 0;
        let dragStartY = 0;
        let panStartX = 0;
        let panStartY = 0;

        vp.addEventListener('mousedown', (e) => {
            if (!state.imageSrc || state.zoom <= 1.01 || e.button !== 0) return;
            dragActive = true;
            dragMoved = false;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            panStartX = state.panX;
            panStartY = state.panY;
            vp.style.cursor = 'grabbing';
        });

        global.addEventListener('mousemove', (e) => {
            if (!dragActive) return;
            const dx = e.clientX - dragStartX;
            const dy = e.clientY - dragStartY;
            if (Math.hypot(dx, dy) > 6) dragMoved = true;
            state.panX = panStartX + dx;
            state.panY = panStartY + dy;
            applyZoomTransform();
        });

        global.addEventListener('mouseup', () => {
            if (!dragActive) return;
            dragActive = false;
            vp.style.cursor = state.zoom > 1.01 ? 'grab' : 'default';
            if (dragMoved) {
                state.suppressNextTap = true;
                setTimeout(() => { state.suppressNextTap = false; }, 120);
            }
        });

        // 4. 行動端雙指捏合縮放（Pinch-to-Zoom）與放大狀態單指拖曳平移
        let pinchStartDist = 0;
        let pinchStartZoom = 1;
        let touchPanActive = false;
        let touchPanMoved = false;
        let touchStartX = 0;
        let touchStartY = 0;
        let touchPanStartX = 0;
        let touchPanStartY = 0;

        const touchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

        vp.addEventListener('touchstart', (e) => {
            if (!state.imageSrc) return;
            if (e.touches.length === 2) {
                touchPanActive = false;
                pinchStartDist = Math.max(10, touchDist(e.touches[0], e.touches[1]));
                pinchStartZoom = state.zoom;
                e.preventDefault();
            } else if (e.touches.length === 1 && state.zoom > 1.01) {
                touchPanActive = true;
                touchPanMoved = false;
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
                touchPanStartX = state.panX;
                touchPanStartY = state.panY;
            }
        }, { passive: false });

        vp.addEventListener('touchmove', (e) => {
            if (!state.imageSrc) return;
            if (e.touches.length === 2 && pinchStartDist > 0) {
                e.preventDefault();
                const dist = touchDist(e.touches[0], e.touches[1]);
                setZoom(pinchStartZoom * (dist / pinchStartDist));
            } else if (e.touches.length === 1 && touchPanActive) {
                const dx = e.touches[0].clientX - touchStartX;
                const dy = e.touches[0].clientY - touchStartY;
                if (Math.hypot(dx, dy) > 6) {
                    touchPanMoved = true;
                    e.preventDefault();
                    state.panX = touchPanStartX + dx;
                    state.panY = touchPanStartY + dy;
                    applyZoomTransform();
                }
            }
        }, { passive: false });

        vp.addEventListener('touchend', (e) => {
            if (e.touches.length < 2) pinchStartDist = 0;
            if (e.touches.length === 0) {
                if (touchPanMoved) {
                    state.suppressNextTap = true;
                    setTimeout(() => { state.suppressNextTap = false; }, 140);
                }
                touchPanActive = false;
                touchPanMoved = false;
            }
        });
    }

    function bindModalEvents() {
        bindViewportZoomGestures();
        const overlay = document.getElementById('photoOcrOverlay');
        if (overlay && overlay.dataset.bound !== '1') {
            overlay.dataset.bound = '1';
            overlay.addEventListener('click', (e) => {
                const btn = e.target && typeof e.target.closest === 'function'
                    ? e.target.closest('button[data-ocr-token-id]')
                    : null;
                if (!btn) return;
                handleOverlayTokenClick(btn.dataset.ocrTokenId);
            });
        }

        const chips = document.getElementById('photoOcrSelectedChips');
        if (chips && chips.dataset.bound !== '1') {
            chips.dataset.bound = '1';
            chips.addEventListener('click', (e) => {
                const removeBtn = e.target && typeof e.target.closest === 'function'
                    ? e.target.closest('button[data-chip-remove]')
                    : null;
                if (removeBtn) {
                    removeSelectedWordByNormOrId(removeBtn.dataset.chipRemove);
                    return;
                }
                const editBtn = e.target && typeof e.target.closest === 'function'
                    ? e.target.closest('button[data-chip-edit]')
                    : null;
                if (editBtn) {
                    openChipInlineEdit(editBtn.dataset.chipEdit, editBtn.parentElement);
                }
            });
        }

        const camInput = document.getElementById('photoOcrCameraInput');
        if (camInput && camInput.dataset.bound !== '1') {
            camInput.dataset.bound = '1';
            camInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (file) handleFileSelected(file);
            });
        }

        const galInput = document.getElementById('photoOcrGalleryInput');
        if (galInput && galInput.dataset.bound !== '1') {
            galInput.dataset.bound = '1';
            galInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (file) handleFileSelected(file);
            });
        }
    }

    function refreshOcrUiLabels() {
        const modal = document.getElementById('photoOcrModal');
        if (!modal) return;
        const setTxt = (id, zh, en, ja) => {
            const el = document.getElementById(id);
            if (el) el.textContent = trOcr(zh, en, ja);
        };
        setTxt('photoOcrHeaderTitle', '📷 拍照 OCR 點詞與整篇翻譯', '📷 Photo OCR Word & Article Lookup', '📷 写真 OCR タップ翻訳・全文翻訳');
        setTxt('photoOcrCaptureBtn', '📷 拍照', '📷 Camera', '📷 撮影');
        setTxt('photoOcrGalleryBtn', '🖼️ 相簿選圖', '🖼️ Photos', '🖼️ 写真を選ぶ');
        setTxt('photoOcrModeLookupBtn', '👆 點擊查翻譯', '👆 Tap Lookup', '👆 タップ翻訳');
        setTxt('photoOcrModeSelectBtn', '☑️ 選取入庫', '☑️ Multi-Select', '☑️ 複数選択');
        setTxt('photoOcrModeMergeBtn', '🔗 合併片語', '🔗 Merge Phrase', '🔗 フレーズ結合');
        setTxt('photoOcrExitFsLabel', '退出全螢幕', 'Exit Fullscreen', '全画面を終了');
        setTxt('photoOcrFullscreenBtnLabel', state.isImageFullscreen ? '縮小視窗' : '全螢幕', state.isImageFullscreen ? 'Exit Full' : 'Fullscreen', state.isImageFullscreen ? '縮小' : '全画面');
        setTxt('photoOcrEmptyPlaceholder', '請拍照或從相簿選擇照片開始辨識（辨識後自動將片語做成獨立塊，支援縮放與全螢幕看圖）', 'Take a photo or choose an image to scan (phrases are auto-grouped into blocks; zoom & fullscreen supported)', '撮影または写真を選択して認識開始（フレーズ自動結合・拡大縮小・全画面表示対応）');
        setTxt('photoOcrLookupSpeakBtn', '🔊 發音', '🔊 Audio', '🔊 発音');
        setTxt('photoOcrLookupAddBtn', '＋ 入庫', '＋ Save', '＋ 保存');
        setTxt('photoOcrSelectAllBtn', '全選', 'Select All', 'すべて選択');
        setTxt('photoOcrClearAllBtn', '清空', 'Clear', 'クリア');
        const newInp = document.getElementById('photoOcrNewDeckInput');
        if (newInp) newInp.placeholder = trOcr('輸入新字庫名稱', 'Enter new deck name', '新しい単語帳名を入力');
        const heading = document.getElementById('photoOcrSelectedHeading');
        if (heading) heading.innerHTML = `${trOcr('已選取單字', 'Selected Words', '選択済みの単語')} (<span id="photoOcrSelectedCountBadge">${state.selectedItems.length}</span>)`;
        populateDeckSelector();
        updateModeToolbarUI();
        updatePhraseCountBadge();
        renderSelectedChipsBar();
        renderArticleTranslationSection();
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', bindModalEvents);
    }
    if (typeof global.addEventListener === 'function') {
        global.addEventListener('lzh:language-changed', refreshOcrUiLabels);
    }

    global.PhotoOcrImporter = {
        open,
        close,
        setMode,
        setOcrLang,
        zoomIn,
        zoomOut,
        resetZoom,
        setZoom,
        toggleImageFullscreen,
        confirmManualPhraseMerge,
        cancelManualPhraseMerge,
        startManualPhraseMergeFromToken,
        splitPhraseToken,
        extractOcrTokensFromData,
        triggerCapture,
        handleFileSelected,
        displayLoadedImage,
        handleDeckSelectChange,
        selectAllRecognizedWords,
        clearSelectedWords,
        addSelectedWord,
        removeSelectedWord: removeSelectedWordByNormOrId,
        confirmImportAndAiFill,
        hideLookupCard,
        computeBoxPercentages,
        isValidOcrWord,
        cleanOcrWordToken,
        translateFullArticleToChinese,
        copyArticleTranslation,
        getState: () => state
    };
})(typeof window !== 'undefined' ? window : globalThis);

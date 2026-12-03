/**
 * LZHCard v15.5.0 - 網紅自訂優惠連結歸因、手動優惠碼與會員／儲值首次九折系統 (js/referral-system.js)
 * - 支援 ?ref=CODE / ?promo=CODE / #ref=CODE 自動擷取與點擊計數
 * - 新帳號與尚未付費帳號皆可綁定；會員與金幣儲值各享一次首購 9 折
 * - 完整支援繁體中文 (zh-TW) / English (en) / 日本語 (ja)
 */
(function (global) {
    'use strict';

    const LS_PENDING_CODE = 'lzhcard_pending_ref_code';
    const LS_PENDING_META = 'lzhcard_pending_ref_meta';
    const LS_BOUND_CACHE = 'lzhcard_bound_ref_cache';
    const CODE_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,39}$/;

    let boundReferralState = null;
    let isClaimingOrFetching = false;
    let hasBootedCapture = false;

    const COPY = {
        'zh-TW': {
            badgeDiscount: '首購 {pct} 折',
            badgeDiscountShort: '{off}% OFF',
            welcomeToast: '🎁 已偵測「{name}」專屬優惠！登入後會員與儲值皆享首購 {pct} 折',
            boundTitle: '🎁 已啟用「{name}」專屬首購 {pct} 折優惠',
            boundCodeTag: '優惠碼：{code}',
            boundAllUsed: '🤝 已透過「{name}（{code}）」加入・首購優惠已使用完畢',
            memAvail: '✓ 會員方案首購 {pct} 折可用',
            memUsed: '✓ 會員首購優惠已用',
            topupAvail: '✓ 金幣儲值首購 {pct} 折可用',
            topupUsed: '✓ 儲值首購優惠已用',
            guestPreviewTitle: '🎁 已套用「{name}」專屬連結（首購 {pct} 折）',
            guestPreviewDesc: '登入帳號後立即永久鎖定：首次購買會員方案與首次儲值金幣各享 {pct} 折優惠！',
            guestSignInBtn: '立即登入鎖定優惠',
            inputLabel: '有網紅／合作夥伴優惠碼？',
            inputSub: '新帳號與尚未付費帳號輸入後，會員方案與金幣儲值各享一次首購 9 折',
            inputPlaceholder: '輸入優惠碼（例：LZH2026）',
            applyBtn: '套用優惠',
            applyingBtn: '套用中...',
            nativeFallbackNote: '💡 App Store / Google Play 若尚未開通折扣檔位，購買原價方案將由系統自動加贈等值 +11% 金幣或 +3 天會員！',
            errInvalidFormat: '優惠碼格式不正確（僅限 2~40 字英數、底線或連字號）',
            errNotFound: '找不到此優惠碼或活動已結束',
            errApplyFailed: '套用優惠碼失敗，請稍後再試',
            toastGuestSaved: '🎁 已套用優惠碼「{code}」！登入帳號後即可鎖定首購 {pct} 折優惠',
            toastClaimSuccess: '🎉 已成功綁定「{name}」優惠！首筆會員與儲值皆享 {pct} 折'
        },
        en: {
            badgeDiscount: '{off}% Off 1st',
            badgeDiscountShort: '{off}% OFF',
            welcomeToast: '🎁 "{name}" promo detected! Sign in for {off}% off your first membership & coin top-up.',
            boundTitle: '🎁 "{name}" {off}% Off First-Purchase Active',
            boundCodeTag: 'Code: {code}',
            boundAllUsed: '🤝 Joined via "{name} ({code})" · First-purchase discounts redeemed',
            memAvail: '✓ {off}% Off 1st Membership',
            memUsed: '✓ Membership 1st Discount Used',
            topupAvail: '✓ {off}% Off 1st Coin Top-Up',
            topupUsed: '✓ Top-Up 1st Discount Used',
            guestPreviewTitle: '🎁 "{name}" Creator Promo ({off}% Off First Purchase)',
            guestPreviewDesc: 'Sign in now to lock in {off}% off your first membership AND your first coin top-up!',
            guestSignInBtn: 'Sign In to Lock Promo',
            inputLabel: 'Have a creator promo code?',
            inputSub: 'New or never-paid accounts get 10% off their first membership and first coin top-up',
            inputPlaceholder: 'Enter code (e.g. LZH2026)',
            applyBtn: 'Apply',
            applyingBtn: 'Applying...',
            nativeFallbackNote: '💡 If the store promo SKU is not active yet, buying the standard pack automatically grants +11% bonus coins or +3 bonus days!',
            errInvalidFormat: 'Invalid code format (2–40 letters, digits, - or _)',
            errNotFound: 'Promo code not found or inactive',
            errApplyFailed: 'Could not apply promo code. Please try again.',
            toastGuestSaved: '🎁 Promo "{code}" applied! Sign in to lock in {off}% off your first purchase.',
            toastClaimSuccess: '🎉 "{name}" promo applied! Enjoy {off}% off your first membership & top-up.'
        },
        ja: {
            badgeDiscount: '初回{off}%OFF',
            badgeDiscountShort: '{off}%OFF',
            welcomeToast: '🎁 「{name}」限定特典を適用！ログインで会員＆コイン初回{off}%OFF',
            boundTitle: '🎁 「{name}」初回{off}%OFF特典が有効です',
            boundCodeTag: 'コード：{code}',
            boundAllUsed: '🤝 「{name}（{code}）」経由で登録済み・初回特典利用済み',
            memAvail: '✓ 会員プラン初回{off}%OFF 利用可能',
            memUsed: '✓ 会員初回特典 利用済み',
            topupAvail: '✓ コイン購入初回{off}%OFF 利用可能',
            topupUsed: '✓ コイン初回特典 利用済み',
            guestPreviewTitle: '🎁 「{name}」限定リンク適用中（初回{off}%OFF）',
            guestPreviewDesc: 'ログインすると会員プラン初回＆コイン購入初回がそれぞれ{off}%OFFになります！',
            guestSignInBtn: 'ログインして特典を確定',
            inputLabel: 'クリエイター紹介コードをお持ちですか？',
            inputSub: '新規・未課金アカウントは会員プランとコイン購入がそれぞれ初回10%OFF',
            inputPlaceholder: 'コードを入力（例：LZH2026）',
            applyBtn: '適用',
            applyingBtn: '適用中...',
            nativeFallbackNote: '💡 ストア割引SKU未設定の場合でも、通常購入時に自動で+11%ボーナスコインまたは+3日延長が付与されます！',
            errInvalidFormat: 'コード形式が正しくありません（英数字・ハイフン・下線 2〜40文字）',
            errNotFound: '紹介コードが見つからないか、キャンペーン終了済みです',
            errApplyFailed: 'コードの適用に失敗しました。もう一度お試しください',
            toastGuestSaved: '🎁 コード「{code}」を適用しました！ログインして初回{off}%OFFを確定しましょう',
            toastClaimSuccess: '🎉 「{name}」特典を確定しました！会員・コイン購入が初回{off}%OFFになります'
        }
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

    function tr(key, params = {}) {
        const lang = getLang();
        const dict = COPY[lang] || COPY['zh-TW'];
        let text = dict[key] || COPY['zh-TW'][key] || key;
        Object.keys(params || {}).forEach((k) => {
            text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(params[k]));
        });
        return text;
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatZhFold(discountPercent) {
        const off = Math.max(1, Math.min(50, Math.round(Number(discountPercent) || 10)));
        const rem = 100 - off;
        return rem % 10 === 0 ? String(rem / 10) : String(rem);
    }

    function getApiBase() {
        if (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE) {
            return global.LZH_API_BASE.replace(/\/+$/, '');
        }
        if (typeof global.SHARED_BACKEND_URL === 'string' && global.SHARED_BACKEND_URL) {
            return global.SHARED_BACKEND_URL.replace(/\/+$/, '');
        }
        return 'https://lzhcard-server.tailee5605.ts.net';
    }

    function getPlatformTag() {
        if (typeof global.getPaymentPlatform === 'function') {
            const p = global.getPaymentPlatform();
            if (p === 'ios' || p === 'android') return p;
        }
        if (global.LZHDesktopWidget && global.LZHDesktopWidget.isElectron) return 'desktop';
        return 'web';
    }

    function isGuestNow() {
        if (typeof global.isGuestUser === 'function') return Boolean(global.isGuestUser());
        const user = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
        return !user || user.isAnonymous || localStorage.getItem('lzhcard_guest_mode') === 'true';
    }

    async function getAuthToken() {
        try {
            if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser && !firebase.auth().currentUser.isAnonymous) {
                return await firebase.auth().currentUser.getIdToken(false);
            }
        } catch (_) {}
        try {
            if (global.LzhApi && typeof global.LzhApi.getAccessToken === 'function') {
                return global.LzhApi.getAccessToken() || '';
            }
        } catch (_) {}
        return '';
    }

    function normalizeCode(raw) {
        const s = String(raw || '').trim();
        if (!s || !CODE_REGEX.test(s)) return '';
        return s;
    }

    function getPendingCode() {
        try {
            return normalizeCode(localStorage.getItem(LS_PENDING_CODE) || '');
        } catch (_) {
            return '';
        }
    }

    function getPendingMeta() {
        try {
            const raw = localStorage.getItem(LS_PENDING_META);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.code) return parsed;
        } catch (_) {}
        const code = getPendingCode();
        if (!code) return null;
        return { code, influencerName: code, discountPercent: 10, unverified: true };
    }

    function savePendingReferral(code, meta) {
        try {
            if (!code) {
                localStorage.removeItem(LS_PENDING_CODE);
                localStorage.removeItem(LS_PENDING_META);
                return;
            }
            localStorage.setItem(LS_PENDING_CODE, code);
            if (meta) {
                localStorage.setItem(LS_PENDING_META, JSON.stringify(meta));
            }
        } catch (_) {}
    }

    function clearPendingReferral() {
        savePendingReferral('', null);
    }

    function loadCachedBoundState() {
        try {
            const raw = localStorage.getItem(LS_BOUND_CACHE);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.code) return parsed;
        } catch (_) {}
        return null;
    }

    function saveCachedBoundState(state) {
        try {
            if (!state) localStorage.removeItem(LS_BOUND_CACHE);
            else localStorage.setItem(LS_BOUND_CACHE, JSON.stringify(state));
        } catch (_) {}
    }

    function extractCodeFromUrl(hrefStr) {
        try {
            const url = new URL(hrefStr || (global.location ? global.location.href : 'https://example.com'));
            const candidate = url.searchParams.get('ref')
                || url.searchParams.get('promo')
                || url.searchParams.get('kol')
                || url.searchParams.get('invite_ref');
            const norm = normalizeCode(candidate);
            if (norm) return norm;
            if (url.hash) {
                const m = url.hash.match(/(?:^|[#&?])(?:ref|promo)=([a-zA-Z0-9][a-zA-Z0-9_-]{1,39})/);
                if (m && m[1]) return normalizeCode(m[1]);
            }
        } catch (_) {}
        return '';
    }

    async function resolveCodeFromServer(code, options = {}) {
        const clean = normalizeCode(code);
        if (!clean) return { ok: false, found: false, invalidFormat: true };
        const trackClick = options.trackClick !== false;
        const clickSessionKey = `lzhcard_ref_clicked_${clean.toLowerCase()}`;
        let shouldClick = trackClick;
        try {
            if (shouldClick && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(clickSessionKey)) {
                shouldClick = false;
            }
        } catch (_) {}

        try {
            const url = `${getApiBase()}/v1/referrals/resolve/${encodeURIComponent(clean)}?click=${shouldClick ? '1' : '0'}`;
            const res = await fetch(url, { method: 'GET' });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.ok) {
                if (data.found === false) {
                    return { ok: true, found: false, error: data.error || tr('errNotFound') };
                }
                if (data.code) {
                    try {
                        if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(clickSessionKey, '1');
                    } catch (_) {}
                    return {
                        ok: true,
                        found: true,
                        code: data.code,
                        influencerName: data.influencerName || data.code,
                        discountPercent: Math.max(1, Math.min(50, Number(data.discountPercent) || 10))
                    };
                }
            }
            if (res.status === 404) {
                // 區分「後端已更新但查無此碼 (ok:false/found:false)」vs「舊版後端尚未部署此路由 (Route ... not found)」
                if (data && (data.found === false || (data.ok === false && !/Route\s+GET/i.test(String(data.message || ''))))) {
                    return { ok: true, found: false, error: data.error || tr('errNotFound') };
                }
                return { ok: false, offline: true };
            }
            return { ok: false, offline: true };
        } catch (_) {
            return { ok: false, offline: true };
        }
    }

    function notifyMembershipRerender() {
        try {
            const modal = document.getElementById('membershipModal');
            if (modal && !modal.classList.contains('hidden') && global.MembershipEngine && typeof global.MembershipEngine.renderMembershipModalBody === 'function') {
                global.MembershipEngine.renderMembershipModalBody();
            }
        } catch (_) {}
    }

    async function captureFromCurrentUrl() {
        if (hasBootedCapture) return;
        hasBootedCapture = true;
        const urlCode = extractCodeFromUrl();
        if (!urlCode) return;

        // 先保存 pending code，避免訪客或尚未連上後端時遺失
        savePendingReferral(urlCode, {
            code: urlCode,
            influencerName: urlCode,
            discountPercent: 10,
            capturedAt: Date.now(),
            unverified: true
        });

        const resolved = await resolveCodeFromServer(urlCode, { trackClick: true });
        if (resolved.ok && resolved.found) {
            savePendingReferral(resolved.code, {
                code: resolved.code,
                influencerName: resolved.influencerName,
                discountPercent: resolved.discountPercent,
                capturedAt: Date.now(),
                unverified: false
            });
            if (typeof global.showToast === 'function' && isGuestNow()) {
                global.showToast(
                    tr('welcomeToast', {
                        name: resolved.influencerName || resolved.code,
                        pct: formatZhFold(resolved.discountPercent),
                        off: resolved.discountPercent
                    }),
                    'success'
                );
            }
            notifyMembershipRerender();
        } else if (resolved.ok && resolved.found === false) {
            // 若後端明確告知無效或已停用，保留不誤導
            clearPendingReferral();
            notifyMembershipRerender();
        }

        if (!isGuestNow()) {
            await refreshMyReferral({ autoClaimPending: true });
        }
    }

    async function claimCode(rawCode, options = {}) {
        const clean = normalizeCode(rawCode);
        if (!clean) {
            return { ok: false, error: tr('errInvalidFormat') };
        }
        const silent = Boolean(options && options.silent);

        // 訪客模式：驗證後暫存於本地，並在會員彈窗預覽九折價，登入後自動永久綁定
        if (isGuestNow()) {
            const resolved = await resolveCodeFromServer(clean, { trackClick: true });
            if (resolved.ok && resolved.found === false) {
                return { ok: false, error: resolved.error || tr('errNotFound') };
            }
            const meta = (resolved.ok && resolved.found)
                ? {
                    code: resolved.code,
                    influencerName: resolved.influencerName,
                    discountPercent: resolved.discountPercent,
                    capturedAt: Date.now(),
                    unverified: false
                }
                : {
                    code: clean,
                    influencerName: clean,
                    discountPercent: 10,
                    capturedAt: Date.now(),
                    unverified: true
                };
            savePendingReferral(meta.code, meta);
            notifyMembershipRerender();
            if (!silent && typeof global.showToast === 'function') {
                global.showToast(
                    tr('toastGuestSaved', {
                        code: meta.code,
                        pct: formatZhFold(meta.discountPercent),
                        off: meta.discountPercent
                    }),
                    'success'
                );
            }
            return { ok: true, guestPreview: true, referral: getState() };
        }

        const token = await getAuthToken();
        if (!token) {
            savePendingReferral(clean, { code: clean, influencerName: clean, discountPercent: 10, capturedAt: Date.now(), unverified: true });
            return { ok: false, error: tr('errApplyFailed') };
        }

        try {
            const res = await fetch(`${getApiBase()}/v1/referrals/claim`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    code: clean,
                    platform: getPlatformTag()
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.ok) {
                boundReferralState = data.referral || null;
                saveCachedBoundState(boundReferralState);
                clearPendingReferral();
                notifyMembershipRerender();
                if (!silent && typeof global.showToast === 'function') {
                    const pct = formatZhFold(boundReferralState?.discountPercent || 10);
                    const off = boundReferralState?.discountPercent || 10;
                    global.showToast(
                        data.message || tr('toastClaimSuccess', {
                            name: boundReferralState?.influencerName || clean,
                            pct,
                            off
                        }),
                        'success'
                    );
                }
                return { ok: true, referral: boundReferralState };
            }
            if (res.status === 404 || res.status === 409) {
                if (data.referral) {
                    boundReferralState = data.referral;
                    saveCachedBoundState(boundReferralState);
                }
                if (options.isAutoClaim) {
                    clearPendingReferral();
                }
            }
            return { ok: false, code: data.code || '', error: data.error || tr('errApplyFailed') };
        } catch (_) {
            return { ok: false, error: tr('errApplyFailed') };
        }
    }

    async function refreshMyReferral(options = {}) {
        const autoClaimPending = options.autoClaimPending !== false;
        if (isGuestNow()) {
            boundReferralState = null;
            return getState();
        }
        if (isClaimingOrFetching) return getState();
        const token = await getAuthToken();
        if (!token) return getState();

        isClaimingOrFetching = true;
        try {
            const res = await fetch(`${getApiBase()}/v1/referrals/me`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json().catch(() => ({}));
                if (data && data.ok) {
                    boundReferralState = data.referral || null;
                    saveCachedBoundState(boundReferralState);
                }
            }
            const pending = getPendingCode();
            if (autoClaimPending && !boundReferralState && pending) {
                isClaimingOrFetching = false;
                await claimCode(pending, { isAutoClaim: true, silent: false });
                return getState();
            }
            notifyMembershipRerender();
            return getState();
        } catch (_) {
            if (!boundReferralState) {
                boundReferralState = loadCachedBoundState();
            }
            return getState();
        } finally {
            isClaimingOrFetching = false;
        }
    }

    function getState() {
        const isGuest = isGuestNow();
        if (!isGuest) {
            const active = boundReferralState || loadCachedBoundState();
            if (active && active.code) {
                return {
                    active: true,
                    isPreviewGuest: false,
                    code: active.code,
                    influencerName: active.influencerName || active.code,
                    discountPercent: Math.max(1, Math.min(50, Number(active.discountPercent) || 10)),
                    membershipFirstDiscountAvailable: Boolean(active.membershipFirstDiscountAvailable),
                    topupFirstDiscountAvailable: Boolean(active.topupFirstDiscountAvailable),
                    boundAt: Number(active.boundAt) || 0
                };
            }
        }
        const pendingMeta = getPendingMeta();
        if (pendingMeta && pendingMeta.code) {
            return {
                active: true,
                isPreviewGuest: isGuest,
                isPendingClaim: !isGuest,
                code: pendingMeta.code,
                influencerName: pendingMeta.influencerName || pendingMeta.code,
                discountPercent: Math.max(1, Math.min(50, Number(pendingMeta.discountPercent) || 10)),
                membershipFirstDiscountAvailable: true,
                topupFirstDiscountAvailable: true,
                unverified: Boolean(pendingMeta.unverified)
            };
        }
        return null;
    }

    function isFirstDiscountAvailable(kind = 'membership') {
        const st = getState();
        if (!st || !st.active) return false;
        return kind === 'coins'
            ? Boolean(st.topupFirstDiscountAvailable)
            : Boolean(st.membershipFirstDiscountAvailable);
    }

    function computeDiscountedPrice(basePriceNtd, kind = 'membership') {
        const listPrice = Math.max(0, Math.round(Number(basePriceNtd) || 0));
        const st = getState();
        const available = listPrice > 0 && isFirstDiscountAvailable(kind);
        if (!available || !st) {
            return {
                listPrice,
                finalPrice: listPrice,
                discountPercent: 0,
                savedNtd: 0,
                hasDiscount: false,
                badgeText: ''
            };
        }
        const pct = Math.max(1, Math.min(50, Number(st.discountPercent) || 10));
        const finalPrice = Math.max(1, Math.round((listPrice * (100 - pct)) / 100));
        return {
            listPrice,
            finalPrice,
            discountPercent: pct,
            savedNtd: Math.max(0, listPrice - finalPrice),
            hasDiscount: finalPrice < listPrice,
            badgeText: tr('badgeDiscount', { pct: formatZhFold(pct), off: pct }),
            shortBadgeText: tr('badgeDiscountShort', { off: pct })
        };
    }

    function getPreferredSku(baseSku, kind = 'membership') {
        const cleanSku = String(baseSku || '').trim();
        if (!cleanSku) return cleanSku;
        const st = getState();
        if (!st || st.isPreviewGuest || st.isPendingClaim) return cleanSku;
        if (!isFirstDiscountAvailable(kind)) return cleanSku;
        if (Number(st.discountPercent) === 10 && !cleanSku.endsWith('_promo90')) {
            return `${cleanSku}_promo90`;
        }
        return cleanSku;
    }

    function renderMembershipPromoBoxHtml(platform = 'web') {
        const st = getState();
        const isNative = platform === 'ios' || platform === 'android';
        const nativeNote = isNative
            ? `<div class="text-[10px] text-emerald-700/80 dark:text-emerald-300/80 leading-relaxed mt-1">${escapeHtml(tr('nativeFallbackNote'))}</div>`
            : '';

        if (st && st.active) {
            const pct = formatZhFold(st.discountPercent);
            const off = st.discountPercent;
            const name = st.influencerName || st.code;

            if (st.isPreviewGuest) {
                return `
                    <div class="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-slate-900 border-2 border-emerald-400/70 dark:border-emerald-600/70 shadow-2xs space-y-2" data-referral-box="guest-preview">
                        <div class="flex items-start justify-between gap-2 flex-wrap">
                            <div class="space-y-0.5 min-w-0">
                                <div class="text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
                                    ${escapeHtml(tr('guestPreviewTitle', { name, pct, off }))}
                                </div>
                                <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                    ${escapeHtml(tr('guestPreviewDesc', { pct, off }))}
                                </p>
                            </div>
                            <span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-bold shrink-0">${escapeHtml(st.code)}</span>
                        </div>
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold border border-emerald-200 dark:border-emerald-800">${escapeHtml(tr('memAvail', { pct, off }))}</span>
                            <span class="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold border border-emerald-200 dark:border-emerald-800">${escapeHtml(tr('topupAvail', { pct, off }))}</span>
                            <button type="button" id="lzhReferralGuestLoginBtn" class="ml-auto px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer transition">
                                ${escapeHtml(tr('guestSignInBtn'))}
                            </button>
                        </div>
                        ${nativeNote}
                    </div>
                `;
            }

            const anyAvail = st.membershipFirstDiscountAvailable || st.topupFirstDiscountAvailable;
            if (!anyAvail) {
                return `
                    <div class="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-500 dark:text-slate-400" data-referral-box="used">
                        <span>${escapeHtml(tr('boundAllUsed', { name, code: st.code }))}</span>
                        <span class="font-mono text-[10px] px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800">${escapeHtml(st.code)}</span>
                    </div>
                `;
            }

            return `
                <div class="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50/80 to-amber-50/60 dark:from-emerald-950/50 dark:via-slate-900 dark:to-amber-950/30 border-2 border-emerald-400 dark:border-emerald-600 shadow-2xs space-y-2" data-referral-box="active">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="text-xs font-extrabold text-emerald-800 dark:text-emerald-200">
                            ${escapeHtml(tr('boundTitle', { name, pct, off }))}
                        </div>
                        <span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-bold shrink-0">
                            ${escapeHtml(tr('boundCodeTag', { code: st.code }))}
                        </span>
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold border ${st.membershipFirstDiscountAvailable
                            ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                            : 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 border-slate-200 dark:border-slate-700 line-through'}">
                            ${escapeHtml(st.membershipFirstDiscountAvailable ? tr('memAvail', { pct, off }) : tr('memUsed'))}
                        </span>
                        <span class="px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold border ${st.topupFirstDiscountAvailable
                            ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                            : 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 border-slate-200 dark:border-slate-700 line-through'}">
                            ${escapeHtml(st.topupFirstDiscountAvailable ? tr('topupAvail', { pct, off }) : tr('topupUsed'))}
                        </span>
                    </div>
                    ${nativeNote}
                </div>
            `;
        }

        return `
            <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 space-y-2" data-referral-box="input">
                <div>
                    <div class="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <span>🎟️</span>
                        <span>${escapeHtml(tr('inputLabel'))}</span>
                    </div>
                    <p class="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(tr('inputSub'))}</p>
                </div>
                <div class="flex items-center gap-2">
                    <input type="text" id="lzhReferralCodeInput" maxlength="40" autocomplete="off"
                        placeholder="${escapeHtml(tr('inputPlaceholder'))}"
                        class="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-500" />
                    <button type="button" id="lzhReferralClaimBtn"
                        class="min-h-[38px] px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold cursor-pointer transition shrink-0">
                        ${escapeHtml(tr('applyBtn'))}
                    </button>
                </div>
                <div id="lzhReferralInputMsg" class="hidden text-[11px] font-bold"></div>
            </div>
        `;
    }

    function bindMembershipPromoBoxEvents() {
        const guestLoginBtn = document.getElementById('lzhReferralGuestLoginBtn');
        if (guestLoginBtn) {
            guestLoginBtn.onclick = () => {
                if (typeof global.closeMembershipModal === 'function') global.closeMembershipModal();
                if (typeof global.loginWithGoogle === 'function') global.loginWithGoogle();
            };
        }

        const input = document.getElementById('lzhReferralCodeInput');
        const btn = document.getElementById('lzhReferralClaimBtn');
        const msgEl = document.getElementById('lzhReferralInputMsg');
        if (!input || !btn) return;

        const submit = async () => {
            const val = String(input.value || '').trim();
            if (!val) {
                if (msgEl) {
                    msgEl.textContent = tr('errInvalidFormat');
                    msgEl.className = 'text-[11px] font-bold text-rose-500';
                    msgEl.classList.remove('hidden');
                }
                return;
            }
            btn.disabled = true;
            btn.textContent = tr('applyingBtn');
            if (msgEl) msgEl.classList.add('hidden');
            try {
                const res = await claimCode(val, { silent: false });
                if (!res.ok && msgEl) {
                    msgEl.textContent = res.error || tr('errApplyFailed');
                    msgEl.className = 'text-[11px] font-bold text-rose-500';
                    msgEl.classList.remove('hidden');
                }
            } finally {
                btn.disabled = false;
                btn.textContent = tr('applyBtn');
            }
        };

        btn.onclick = submit;
        input.onkeydown = (ev) => {
            if (ev.key === 'Enter') {
                ev.preventDefault();
                submit();
            }
        };
    }

    function initListeners() {
        captureFromCurrentUrl();
        if (typeof global.addEventListener === 'function') {
            global.addEventListener('lzh:state-updated', () => {
                if (!isGuestNow()) {
                    refreshMyReferral({ autoClaimPending: true });
                } else {
                    boundReferralState = null;
                }
            });
            global.addEventListener('lzh:language-changed', () => {
                notifyMembershipRerender();
            });
        }
        // Firebase auth 狀態就緒後自動同步／補綁 pending ref
        let hookRetries = 0;
        const tryHookAuth = () => {
            if (typeof firebase !== 'undefined' && firebase.auth && typeof firebase.auth().onAuthStateChanged === 'function') {
                firebase.auth().onAuthStateChanged((user) => {
                    if (user && !user.isAnonymous) {
                        refreshMyReferral({ autoClaimPending: true });
                    } else {
                        boundReferralState = null;
                        saveCachedBoundState(null);
                    }
                });
                return;
            }
            if (hookRetries < 15) {
                hookRetries += 1;
                setTimeout(tryHookAuth, 400);
            }
        };
        tryHookAuth();
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initListeners);
        } else {
            initListeners();
        }
    }

    const LZHReferral = {
        normalizeCode,
        extractCodeFromUrl,
        getPendingCode,
        getPendingMeta,
        savePendingReferral,
        clearPendingReferral,
        resolveCodeFromServer,
        refreshMyReferral,
        claimCode,
        getState,
        isFirstDiscountAvailable,
        computeDiscountedPrice,
        getPreferredSku,
        renderMembershipPromoBoxHtml,
        bindMembershipPromoBoxEvents
    };

    global.LZHReferral = LZHReferral;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = LZHReferral;
    }
})(typeof window !== 'undefined' ? window : globalThis);

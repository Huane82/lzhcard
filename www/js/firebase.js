// 你的 Firebase 設定資訊 (已補上東南亞區域 RTDB 網址)
const firebaseConfig = {
  apiKey: "AIzaSyCbAux_DnwsgYJn3tGwLPImcaIAzGkdiHE",
  authDomain: "flashcards-5f514.firebaseapp.com",
  databaseURL: "https://flashcards-5f514-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "flashcards-5f514",
  storageBucket: "flashcards-5f514.firebasestorage.app",
  messagingSenderId: "471941628425",
  appId: "1:471941628425:web:0737bcaa210f2c4d9aaed8",
  measurementId: "G-8KNV18H30V"
};

const hasFirebaseSdk = typeof firebase !== 'undefined' && typeof firebase.auth === 'function' && typeof firebase.firestore === 'function';

// 初始化 Firebase（離線冷啟動或 CDN 尚未載入時安全降級）
if (hasFirebaseSdk && !firebase.apps.length) {
  try {
    firebase.initializeApp(firebaseConfig);
  } catch (e) {
    console.warn("Firebase initializeApp 失敗：", e);
  }
}

let auth = null;
let db = null;
let rtdb = null;

try {
  if (typeof firebase !== 'undefined' && typeof firebase.auth === 'function') {
    auth = firebase.auth();
  }
} catch (e) {
  console.warn("Firebase Auth 初始化失敗：", e);
}

try {
  if (typeof firebase !== 'undefined' && typeof firebase.firestore === 'function') {
    db = firebase.firestore();
  }
} catch (e) {
  console.warn("Firebase Firestore 初始化失敗：", e);
}

try {
  if (typeof firebase !== 'undefined' && typeof firebase.database === 'function') {
    rtdb = firebase.database();
  }
} catch (e) {
  console.warn("Realtime Database 初始化失敗：", e);
}

if (typeof window !== 'undefined') {
  window.auth = auth;
  window.db = db;
  window.rtdb = rtdb;
}

if (db && typeof db.settings === 'function') {
  try {
    db.settings({
      experimentalForceLongPolling: true,
      useFetchStreams: false
    });
  } catch (e) {
    console.warn("Firestore settings 已初始化過：", e);
  }
}

/**
 * 📱 偵測是否執行於 Capacitor 原生行動應用環境 (Android / iOS WebView)
 */
function isNativeApp() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function') {
      return Boolean(window.Capacitor.isNativePlatform());
    }
    if (window.Capacitor && window.Capacitor.isNative) {
      return true;
    }
    const protocol = window.location ? window.location.protocol : '';
    return protocol === 'capacitor:' || protocol === 'ionic:';
  } catch (e) {
    return false;
  }
}

if (typeof window !== 'undefined') {
  window.isNativeApp = isNativeApp;
}

const LZH_INLINE_SVG_AVATAR = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='32' fill='%234f46e5'/%3E%3Ccircle cx='32' cy='25' r='11' fill='%23ffffff' fill-opacity='0.92'/%3E%3Cpath d='M14 54c2.8-9.5 10.2-14 18-14s15.2 4.5 18 14' fill='%23ffffff' fill-opacity='0.92'/%3E%3C/svg%3E";
const LZH_IDENTITY_CACHE_PREFIX = 'lzhcard_identity_cache_';

function isValidAvatarUrl(rawUrl) {
  const val = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!val) return false;
  return /^https?:\/\//i.test(val) || /^data:image\/(?:png|jpe?g|gif|webp|svg\+xml);/i.test(val);
}

function getCachedUserIdentity(uid) {
  if (!uid || typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${LZH_IDENTITY_CACHE_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveCachedUserIdentity(uid, patch) {
  if (!uid || !patch || typeof localStorage === 'undefined') return;
  try {
    const prev = getCachedUserIdentity(uid);
    const next = { ...prev, ...patch, updatedAt: Date.now() };
    localStorage.setItem(`${LZH_IDENTITY_CACHE_PREFIX}${uid}`, JSON.stringify(next));
  } catch (e) {}
}

function getProviderPhotoUrl(user) {
  if (!user || !Array.isArray(user.providerData)) return '';
  for (let i = 0; i < user.providerData.length; i++) {
    const p = user.providerData[i];
    if (p && isValidAvatarUrl(p.photoURL)) {
      return p.photoURL.trim();
    }
  }
  return '';
}

function getDefaultDicebearAvatar(uid) {
  if (uid) return `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(uid)}`;
  return 'https://api.dicebear.com/7.x/bottts/svg?seed=user';
}

function resolveAuthUserPhotoUrl(user, firestoreData = null) {
  if (!user) return getDefaultDicebearAvatar('');
  const uid = user.uid || '';
  const cached = getCachedUserIdentity(uid);
  const candidates = [
    user.photoURL,
    getProviderPhotoUrl(user),
    firestoreData && firestoreData.photoURL,
    typeof window !== 'undefined' && window.userData && window.userData.uid === uid ? window.userData.photoURL : '',
    cached.photoURL
  ];
  for (let i = 0; i < candidates.length; i++) {
    if (isValidAvatarUrl(candidates[i])) {
      return candidates[i].trim();
    }
  }
  return getDefaultDicebearAvatar(uid);
}

function handleLzhAvatarError(imgEl, fallbackUrl = '') {
  if (!imgEl) return;
  imgEl.referrerPolicy = 'no-referrer';
  const stage = Number(imgEl.dataset.avatarFallbackStage || '0');
  if (stage === 0 && isValidAvatarUrl(fallbackUrl) && imgEl.src !== fallbackUrl) {
    imgEl.dataset.avatarFallbackStage = '1';
    imgEl.src = fallbackUrl;
    return;
  }
  if (stage < 2 && imgEl.src !== LZH_INLINE_SVG_AVATAR) {
    imgEl.dataset.avatarFallbackStage = '2';
    imgEl.src = LZH_INLINE_SVG_AVATAR;
    return;
  }
  imgEl.onerror = null;
}

function applyAvatarImgWithFallback(imgEl, primaryUrl, fallbackUrl = '') {
  if (!imgEl) return;
  const resolvedFallback = isValidAvatarUrl(fallbackUrl) ? fallbackUrl.trim() : getDefaultDicebearAvatar('');
  const targetUrl = isValidAvatarUrl(primaryUrl) ? primaryUrl.trim() : resolvedFallback;
  imgEl.referrerPolicy = 'no-referrer';
  imgEl.onerror = () => handleLzhAvatarError(imgEl, resolvedFallback);
  if (imgEl.dataset.resolvedAvatarSrc === targetUrl && imgEl.complete && imgEl.naturalWidth > 0) {
    return;
  }
  imgEl.dataset.avatarFallbackStage = targetUrl === resolvedFallback ? '1' : '0';
  imgEl.dataset.resolvedAvatarSrc = targetUrl;
  imgEl.src = targetUrl;
}

if (typeof window !== 'undefined') {
  window.LZH_INLINE_SVG_AVATAR = LZH_INLINE_SVG_AVATAR;
  window.getCachedUserIdentity = getCachedUserIdentity;
  window.saveCachedUserIdentity = saveCachedUserIdentity;
  window.resolveAuthUserPhotoUrl = resolveAuthUserPhotoUrl;
  window.handleLzhAvatarError = handleLzhAvatarError;
  window.applyAvatarImgWithFallback = applyAvatarImgWithFallback;
}

function withAuthTimeout(promise, ms = 6500, label = 'AuthNetwork') {
  if (!promise || typeof promise.then !== 'function') return Promise.resolve(promise);
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`${label} timeout (${ms}ms)`));
    }, Math.max(400, Number(ms) || 6500));
    Promise.resolve(promise).then(
      (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

let _activeAuthSignInPromise = null;

function setAuthTriggerBusy(isBusy, providerLabel = '') {
  if (typeof document === 'undefined') return;
  const ids = ['welcomeGoogleBtn', 'welcomeAppleBtn', 'welcomeGuestBtn', 'settingsGoogleLoginBtn', 'settingsAppleLoginBtn'];
  ids.forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (isBusy) {
      if (!btn.dataset.origDisabledBeforeAuth) {
        btn.dataset.origDisabledBeforeAuth = btn.disabled ? '1' : '0';
      }
      btn.disabled = true;
      btn.classList.add('opacity-70', 'pointer-events-none');
    } else {
      const wasDisabled = btn.dataset.origDisabledBeforeAuth === '1';
      delete btn.dataset.origDisabledBeforeAuth;
      btn.classList.remove('opacity-70', 'pointer-events-none');
      if (id === 'welcomeGoogleBtn' || id === 'welcomeAppleBtn' || id === 'welcomeGuestBtn') {
        const tosOk = document.getElementById('tosCheckbox')?.checked;
        btn.disabled = typeof tosOk === 'boolean' ? !tosOk : wasDisabled;
      } else {
        btn.disabled = wasDisabled;
      }
    }
  });
}

function dismissWelcomeModalOnAuthSuccess() {
  try { localStorage.setItem('lzhcard_lang_picked_v1', 'true'); } catch (e) {}
  if (typeof closeFirstLaunchLangModal === 'function') closeFirstLaunchLangModal();
  if (typeof closeWelcomeModal === 'function') {
    closeWelcomeModal();
  } else if (typeof closeModal === 'function') {
    closeModal('welcomeModal');
  } else if (typeof document !== 'undefined') {
    const wm = document.getElementById('welcomeModal');
    if (wm) {
      wm.classList.add('hidden');
      wm.classList.remove('flex');
    }
  }
}

async function triggerPostLoginStorageSyncNonBlocking(uid) {
  if (typeof loadStorage !== 'function') return;
  try {
    const loadPromise = (typeof StorageEngine !== 'undefined' && StorageEngine._inFlightLoad && StorageEngine._inFlightLoad.key === uid)
      ? StorageEngine._inFlightLoad.promise
      : loadStorage();
    await withAuthTimeout(loadPromise, 2500, 'postLoginHydration').catch(() => {});
  } catch (e) {}
}

if (auth && typeof auth.getRedirectResult === 'function' && typeof window !== 'undefined') {
  auth.getRedirectResult().catch(() => {});
}

const LZH_TRUSTED_SANDBOX_ORIGIN_RE = /^(https:\/\/flashcards-5f514(?:--[a-z0-9-]+)?\.(?:web\.app|firebaseapp\.com)|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)$/i;

function isEmbeddedSandboxFrame() {
  try {
    if (window.self && window.top && window.self !== window.top) return true;
    const qs = new URLSearchParams(window.location ? window.location.search : '');
    if (qs.get('sandbox') === '1' || qs.get('testSession') === '1') return true;
  } catch (_) {
    return true;
  }
  return false;
}

function getAuthUiLang() {
  try {
    const raw = (typeof window.getCurrentLanguage === 'function' ? window.getCurrentLanguage() : '')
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

function notifySandboxParentAuthNeeded(providerName, reason) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        { type: 'lzh:sandbox-auth-needed', provider: providerName, reason: String(reason || 'iframe_blocked') },
        '*'
      );
    }
  } catch (_) {}
  if (typeof showToast === 'function') {
    const l = getAuthUiLang();
    const msg = l === 'en'
      ? 'Google/Apple login cannot run inside an embedded frame. Tap "Sandbox Sign-In", "Guest", or "Open" in the top bar.'
      : (l === 'ja'
        ? '埋め込みサンドボックス内ではGoogle/Appleログインが制限されます。上部の「免搶登ログイン」「ゲスト」または「別タブ」をご利用ください。'
        : '測試沙盒內嵌視窗受 Google／Apple 安全政策限制，請改點上方工具列的「免搶登登入」、「訪客」或「新分頁」開啟。');
    showToast(msg, 'warning');
  }
}

// 測試沙盒 URL 支援 ?sandbox=1&guest=1 一鍵進入乾淨訪客視角
(function initSandboxGuestFlag() {
  try {
    const qs = new URLSearchParams(window.location ? window.location.search : '');
    if (qs.get('sandbox') === '1' && qs.get('guest') === '1') {
      localStorage.setItem('lzhcard_lang_picked_v1', 'true');
      localStorage.setItem('lzhcard_tos_accepted', 'true');
      localStorage.setItem('lzhcard_guest_mode', 'true');
      localStorage.setItem('lzhcard_onboarding_completed', 'true');
      localStorage.setItem('lzhcard_onboarding_v2_done', 'true');
    }
  } catch (_) {}
})();

// 測試沙盒安全接收外層管理員面板下發之免搶登沙盒憑證（僅允許白名單 Origin）
if (typeof window !== 'undefined' && !window.__lzhSandboxMessageListenerBound) {
  window.__lzhSandboxMessageListenerBound = true;
  window.addEventListener('message', async (ev) => {
    try {
      if (!ev || !ev.origin || !LZH_TRUSTED_SANDBOX_ORIGIN_RE.test(ev.origin)) return;
      const data = ev.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'lzh:sandbox-apply-auth') {
        const replyTo = ev.source;
        const replyOrigin = ev.origin;
        try {
          if (auth && firebase?.auth?.Auth?.Persistence?.SESSION) {
            await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
          }
          if (data.accessToken && window.LzhApi && typeof window.LzhApi.setTokens === 'function') {
            window.LzhApi.setTokens(String(data.accessToken), '', data.user || null);
          }
          let signedInFirebase = false;
          if (data.firebaseCustomToken && auth && typeof auth.signInWithCustomToken === 'function') {
            localStorage.removeItem('lzhcard_guest_mode');
            localStorage.setItem('lzhcard_lang_picked_v1', 'true');
            localStorage.setItem('lzhcard_tos_accepted', 'true');
            await withAuthTimeout(auth.signInWithCustomToken(String(data.firebaseCustomToken)), 15000, 'sandboxCustomTokenSignIn');
            signedInFirebase = true;
            dismissWelcomeModalOnAuthSuccess();
          }
          if (replyTo && typeof replyTo.postMessage === 'function') {
            replyTo.postMessage({ type: 'lzh:sandbox-auth-result', ok: true, signedInFirebase }, replyOrigin);
          }
        } catch (err) {
          if (replyTo && typeof replyTo.postMessage === 'function') {
            replyTo.postMessage({ type: 'lzh:sandbox-auth-result', ok: false, error: err?.message || 'Sandbox auth failed' }, replyOrigin);
          }
        }
        return;
      }

      if (data.type === 'lzh:sandbox-enter-guest') {
        try {
          if (auth && auth.currentUser) {
            if (typeof SessionGuard !== 'undefined' && typeof SessionGuard.stop === 'function') SessionGuard.stop();
            await auth.signOut().catch(() => {});
          }
          if (window.LzhApi && typeof window.LzhApi.clearTokens === 'function') window.LzhApi.clearTokens();
          localStorage.setItem('lzhcard_lang_picked_v1', 'true');
          localStorage.setItem('lzhcard_tos_accepted', 'true');
          localStorage.setItem('lzhcard_guest_mode', 'true');
          localStorage.setItem('lzhcard_onboarding_completed', 'true');
          localStorage.setItem('lzhcard_onboarding_v2_done', 'true');
          dismissWelcomeModalOnAuthSuccess();
          if (ev.source && typeof ev.source.postMessage === 'function') {
            ev.source.postMessage({ type: 'lzh:sandbox-guest-ready', ok: true }, ev.origin);
          }
        } catch (_) {}
      }
    } catch (_) {}
  });
}

// 1. Google 一鍵登入 (網頁版 Popup / Capacitor 原生外掛橋接，防 WebView disallowed_useragent 封鎖)
async function loginWithGoogle() {
  if (_activeAuthSignInPromise) {
    return _activeAuthSignInPromise;
  }

  const run = async () => {
    if (!auth) {
      if (typeof showToast === 'function') showToast('登入服務尚未初始化，請稍後再試', 'error');
      return null;
    }
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    setAuthTriggerBusy(true, 'google');
    try {
      // v15.2：在觸發登入前先安全快照本機訪客資料，避免 onAuthStateChanged 搶跑覆蓋
      if (typeof window !== 'undefined' && window.LZHStarterAndHandover && typeof window.LZHStarterAndHandover.capturePreLoginGuestSnapshot === 'function') {
        await window.LZHStarterAndHandover.capturePreLoginGuestSnapshot().catch(() => {});
      }
      let result = null;
      let nativeProfileHint = null;

      if (isNativeApp()) {
        const capPlugins = window.Capacitor?.Plugins || {};
        if (capPlugins.FirebaseAuthentication && typeof capPlugins.FirebaseAuthentication.signInWithGoogle === 'function') {
          const nativeRes = await withAuthTimeout(capPlugins.FirebaseAuthentication.signInWithGoogle(), 45000, 'nativeGoogleSignIn');
          const idToken = nativeRes?.credential?.idToken || nativeRes?.idToken;
          if (!idToken) throw new Error('無法取得原生 Google ID Token');
          nativeProfileHint = nativeRes?.user || null;
          const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
          result = await withAuthTimeout(auth.signInWithCredential(credential), 15000, 'firebaseSignInWithCredential');
        } else if (capPlugins.GoogleAuth && typeof capPlugins.GoogleAuth.signIn === 'function') {
          const googleUser = await withAuthTimeout(capPlugins.GoogleAuth.signIn(), 45000, 'googleAuthSignIn');
          const idToken = googleUser?.authentication?.idToken || googleUser?.idToken;
          if (!idToken) throw new Error('無法取得 GoogleAuth ID Token');
          nativeProfileHint = {
            displayName: googleUser?.displayName || googleUser?.name || '',
            photoURL: googleUser?.imageUrl || ''
          };
          const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
          result = await withAuthTimeout(auth.signInWithCredential(credential), 15000, 'firebaseSignInWithCredential');
        } else {
          throw new Error('偵測到原生 App 環境，請確認已安裝 Capacitor Google / Firebase 原生登入外掛');
        }
      } else {
        const inIframe = isEmbeddedSandboxFrame() && (window.self !== window.top);
        if (inIframe && firebase?.auth?.Auth?.Persistence?.SESSION) {
          await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
        }
        try {
          result = await auth.signInWithPopup(provider);
        } catch (popupErr) {
          const code = String(popupErr?.code || '');
          if (inIframe) {
            // 嚴禁在 iframe 內降級呼叫 signInWithRedirect，否則 Google 會因防點擊劫持回傳 403 錯誤頁
            notifySandboxParentAuthNeeded('google', code || 'iframe_popup_blocked');
            return null;
          }
          if (code === 'auth/popup-blocked' && typeof auth.signInWithRedirect === 'function') {
            if (typeof showToast === 'function') showToast('瀏覽器封鎖了登入彈窗，正在切換為跳轉登入...', 'info');
            await auth.signInWithRedirect(provider);
            return null;
          }
          throw popupErr;
        }
      }

      if (result && result.user && nativeProfileHint) {
        const hintPhoto = nativeProfileHint.photoUrl || nativeProfileHint.photoURL || '';
        const hintName = nativeProfileHint.displayName || '';
        const patch = {};
        if (!result.user.photoURL && isValidAvatarUrl(hintPhoto)) patch.photoURL = hintPhoto;
        if (!result.user.displayName && hintName) patch.displayName = hintName;
        if (Object.keys(patch).length > 0 && typeof result.user.updateProfile === 'function') {
          await withAuthTimeout(result.user.updateProfile(patch), 3500, 'updateProfile').catch(() => {});
        }
        if (isValidAvatarUrl(hintPhoto) || hintName) {
          saveCachedUserIdentity(result.user.uid, {
            ...(isValidAvatarUrl(hintPhoto) ? { photoURL: hintPhoto } : {}),
            ...(hintName && !getCachedUserIdentity(result.user.uid).nickname ? { nickname: hintName } : {})
          });
        }
      }

      localStorage.removeItem('lzhcard_guest_mode');
      console.log("Google 登入成功:", result.user);
      dismissWelcomeModalOnAuthSuccess();
      if (typeof closeSettingsDrawer === 'function') {
        try { closeSettingsDrawer(); } catch (e) {}
      }

      // v15.2：交由單一 onAuthStateChanged 管線執行載入與訪客資料繼承／合併，杜絕雙重競態
      if (typeof showToast === 'function') {
        showToast(`歡迎回來，${result.user.displayName || '使用者'}！`, "success");
      }
      return result.user;
    } catch (error) {
      if (error && (error.code === 'auth/cancelled-popup-request' || error.code === 'auth/popup-closed-by-user')) {
        console.warn("登入視窗已關閉或重新觸發");
        return null;
      }
      console.error("Google 登入失敗:", error);
      const errMsg = /timeout/i.test(String(error?.message || ''))
        ? '登入連線逾時，請檢查網路後再試一次'
        : (error?.message || '請稍後再試');
      if (typeof showToast === 'function') showToast("登入失敗：" + errMsg, "error");
      return null;
    } finally {
      setAuthTriggerBusy(false);
    }
  };

  _activeAuthSignInPromise = run().finally(() => {
    _activeAuthSignInPromise = null;
  });
  return _activeAuthSignInPromise;
}

// 1.5 Apple 登入 (App Store Guideline 4.8：原生 Capacitor FirebaseAuthentication 或 Web OAuthProvider)
async function loginWithApple() {
  if (_activeAuthSignInPromise) {
    return _activeAuthSignInPromise;
  }

  const run = async () => {
    if (!auth) {
      if (typeof showToast === 'function') showToast('登入服務尚未初始化，請稍後再試', 'error');
      return null;
    }
    setAuthTriggerBusy(true, 'apple');
    try {
      if (typeof window !== 'undefined' && window.LZHStarterAndHandover && typeof window.LZHStarterAndHandover.capturePreLoginGuestSnapshot === 'function') {
        await window.LZHStarterAndHandover.capturePreLoginGuestSnapshot().catch(() => {});
      }
      let result = null;
      let nativeProfileHint = null;

      if (isNativeApp()) {
        const capPlugins = window.Capacitor?.Plugins || {};
        if (capPlugins.FirebaseAuthentication && typeof capPlugins.FirebaseAuthentication.signInWithApple === 'function') {
          const nativeRes = await withAuthTimeout(capPlugins.FirebaseAuthentication.signInWithApple(), 45000, 'nativeAppleSignIn');
          const idToken = nativeRes?.credential?.idToken || nativeRes?.idToken;
          const rawNonce = nativeRes?.credential?.rawNonce || nativeRes?.credential?.nonce || undefined;
          if (!idToken) throw new Error('無法取得原生 Apple ID Token');
          nativeProfileHint = nativeRes?.user || null;
          const provider = new firebase.auth.OAuthProvider('apple.com');
          const credential = rawNonce
            ? provider.credential({ idToken, rawNonce })
            : provider.credential({ idToken });
          result = await withAuthTimeout(auth.signInWithCredential(credential), 15000, 'appleCredentialSignIn');
        } else {
          throw new Error('偵測到原生 App 環境，請確認已安裝 Capacitor Firebase Authentication Apple 登入外掛');
        }
      } else {
        const inIframe = isEmbeddedSandboxFrame() && (window.self !== window.top);
        if (inIframe && firebase?.auth?.Auth?.Persistence?.SESSION) {
          await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
        }
        const provider = new firebase.auth.OAuthProvider('apple.com');
        provider.addScope('email');
        provider.addScope('name');
        try {
          result = await auth.signInWithPopup(provider);
        } catch (popupErr) {
          if (inIframe) {
            notifySandboxParentAuthNeeded('apple', popupErr?.code || 'iframe_popup_blocked');
            return null;
          }
          throw popupErr;
        }
      }

      if (result && result.user && nativeProfileHint) {
        const hintPhoto = nativeProfileHint.photoUrl || nativeProfileHint.photoURL || '';
        const hintName = nativeProfileHint.displayName || '';
        const patch = {};
        if (!result.user.photoURL && isValidAvatarUrl(hintPhoto)) patch.photoURL = hintPhoto;
        if (!result.user.displayName && hintName) patch.displayName = hintName;
        if (Object.keys(patch).length > 0 && typeof result.user.updateProfile === 'function') {
          await withAuthTimeout(result.user.updateProfile(patch), 3500, 'updateProfile').catch(() => {});
        }
      }

      localStorage.removeItem('lzhcard_guest_mode');
      dismissWelcomeModalOnAuthSuccess();
      if (typeof closeSettingsDrawer === 'function') {
        try { closeSettingsDrawer(); } catch (e) {}
      }
      if (typeof showToast === 'function') {
        showToast(`歡迎回來，${result.user.displayName || '使用者'}！`, "success");
      }
      return result.user;
    } catch (error) {
      const code = String(error?.code || '');
      const msg = String(error?.message || '');
      if (
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/popup-closed-by-user' ||
        /cancel/i.test(msg) ||
        /1001/.test(msg)
      ) {
        return null;
      }
      console.error("Apple 登入失敗:", error);
      const errMsg = /timeout/i.test(msg) ? '登入連線逾時，請檢查網路後再試一次' : (error?.message || '請稍後再試');
      if (typeof showToast === 'function') showToast("Apple 登入失敗：" + errMsg, "error");
      return null;
    } finally {
      setAuthTriggerBusy(false);
    }
  };

  _activeAuthSignInPromise = run().finally(() => {
    _activeAuthSignInPromise = null;
  });
  return _activeAuthSignInPromise;
}

if (typeof window !== 'undefined') {
  window.loginWithGoogle = loginWithGoogle;
  window.loginWithApple = loginWithApple;
  window.withAuthTimeout = withAuthTimeout;
}

// 2. Email 登入與註冊
async function loginWithEmail(email, password) {
  try {
    if (typeof window !== 'undefined' && window.LZHStarterAndHandover && typeof window.LZHStarterAndHandover.capturePreLoginGuestSnapshot === 'function') {
      await window.LZHStarterAndHandover.capturePreLoginGuestSnapshot().catch(() => {});
    }
    const result = await auth.signInWithEmailAndPassword(email, password);
    localStorage.removeItem('lzhcard_guest_mode');
    dismissWelcomeModalOnAuthSuccess();
    if (typeof closeSettingsDrawer === 'function') {
      try { closeSettingsDrawer(); } catch (e) {}
    }
    return result.user;
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      try {
        const newResult = await auth.createUserWithEmailAndPassword(email, password);
        localStorage.removeItem('lzhcard_guest_mode');
        dismissWelcomeModalOnAuthSuccess();
        if (typeof closeSettingsDrawer === 'function') {
          try { closeSettingsDrawer(); } catch (e) {}
        }
        if (typeof showToast === 'function') showToast("已自動為您註冊新帳號並登入！", "success");
        return newResult.user;
      } catch (regError) {
        if (typeof showToast === 'function') showToast("註冊失敗：" + regError.message, "error");
      }
    } else {
      if (typeof showToast === 'function') showToast("登入失敗：" + error.message, "error");
    }
  }
}

// ==========================================
// 🔐 帳號精準防搶登守衛 (SessionGuard)
// ==========================================
const SessionGuard = (() => {
  const randomSuffix = () => {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const arr = new Uint32Array(2);
        crypto.getRandomValues(arr);
        return arr[0].toString(36) + arr[1].toString(36);
      }
    } catch (e) {}
    return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  };

  const ACTIVE_SESSION_ID = `sess_${Date.now().toString(36)}_${randomSuffix()}`;

  let _trackedUid = null;
  let _statusRef = null;
  let _statusListener = null;
  let _connectedRef = null;
  let _connectedListener = null;
  let _heartbeatTimer = null;
  let _isRtdbConnected = false;
  let _isClaiming = false;
  let _sessionClaimedOnline = false;
  let _isHandlingKick = false;
  let _claimSeq = 0;

  function isDesktopWidgetClientSession() {
    if (typeof window !== 'undefined' && typeof window.isDesktopWidgetClient === 'function') {
      try {
        if (window.isDesktopWidgetClient()) return true;
      } catch (e) {}
    }
    try {
      if (typeof window !== 'undefined' && window.LZHDesktopWidget && window.LZHDesktopWidget.isElectron) {
        return true;
      }
      if (typeof document !== 'undefined' && document.documentElement) {
        if (document.documentElement.getAttribute('data-widget-mode') === 'desktop' ||
            document.documentElement.dataset?.widgetMode === 'desktop') {
          return true;
        }
      }
      if (typeof window !== 'undefined' && window.location && window.location.search) {
        if (new URLSearchParams(window.location.search).get('widget') === 'desktop') {
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function isSandboxOrStagingSession() {
    try {
      if (typeof window !== 'undefined' && window.LzhApi && typeof window.LzhApi.isSandboxSession === 'function') {
        if (window.LzhApi.isSandboxSession()) return true;
      }
      if (typeof window !== 'undefined' && window.LZH_ENV === 'staging') return true;
      if (typeof window !== 'undefined' && window.self && window.top && window.self !== window.top) return true;
      if (typeof window !== 'undefined' && window.location) {
        const host = String(window.location.hostname || '').toLowerCase();
        const port = String(window.location.port || '');
        if (host.includes('--staging') || host.includes('staging.') || port === '8443' || port === '3001') return true;
        const qs = new URLSearchParams(window.location.search || '');
        const envP = String(qs.get('env') || '').toLowerCase();
        if (envP === 'staging' || envP === 'test' || qs.get('sandbox') === '1' || qs.get('testSession') === '1' || qs.get('test_session') === '1') {
          return true;
        }
      }
      if (typeof localStorage !== 'undefined' && localStorage.getItem('lzh_env_mode') === 'staging') return true;
    } catch (e) {}
    return false;
  }

  function isAdminMultiDeviceSession() {
    try {
      if (typeof window !== 'undefined') {
        if (window.LZHEntitlements && typeof window.LZHEntitlements.isAdmin === 'function' && window.LZHEntitlements.isAdmin(window.userData)) {
          return true;
        }
        const u = window.userData;
        if (u && (u.role === 'admin' || u.isAdmin === true)) return true;
        if (window.LzhApi && typeof window.LzhApi.getCachedUser === 'function') {
          const cached = window.LzhApi.getCachedUser();
          if (cached && (cached.role === 'admin' || cached.isAdmin === true)) return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function getCompanionSessionRole() {
    if (isDesktopWidgetClientSession()) return 'widget';
    if (isSandboxOrStagingSession()) return 'sandbox';
    if (isAdminMultiDeviceSession()) return 'admin';
    return 'primary';
  }

  function isExemptCompanionSession() {
    return getCompanionSessionRole() !== 'primary';
  }

  function isNetworkOnline() {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  function isForegroundVisible() {
    return typeof document === 'undefined' || document.visibilityState !== 'hidden';
  }

  function getServerTimestamp() {
    return (typeof firebase !== 'undefined' && firebase.database && firebase.database.ServerValue)
      ? firebase.database.ServerValue.TIMESTAMP
      : Date.now();
  }

  function buildOnlinePatch(user) {
    const uid = (user && user.uid) || _trackedUid || '';
    const resolvedNickname = (window.userData && window.userData.nickname)
      || (user && user.displayName)
      || (user && user.email ? user.email.split('@')[0] : '')
      || (typeof t === 'function' ? t('defaultPlayerName') : '玩家');
    const resolvedAvatar = (user && user.photoURL)
      || (window.userData && window.userData.photoURL)
      || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(uid)}`;
    const resolvedCosmetics = (window.userData && window.userData.cosmetics)
      ? window.userData.cosmetics
      : { frame: 'default', banner: 'default', title: 'newcomer' };

    const membershipPatch = (typeof MembershipEngine !== 'undefined' && typeof MembershipEngine.getMyOnlineMembershipPayload === 'function')
      ? MembershipEngine.getMyOnlineMembershipPayload()
      : { membershipTier: 'free', membershipExpiresAt: 0 };

    const companionRole = getCompanionSessionRole();
    if (companionRole !== 'primary') {
      const base = {
        lastSeenAt: getServerTimestamp(),
        nickname: resolvedNickname,
        email: (user && user.email) || '',
        avatar: resolvedAvatar,
        frame: resolvedCosmetics.frame || 'default',
        cosmetics: resolvedCosmetics,
        hidePrivacy: !!(window.userData && window.userData.privacyHideStatus),
        ...membershipPatch
      };
      if (companionRole === 'widget') {
        return {
          ...base,
          widgetSessionId: ACTIVE_SESSION_ID,
          widgetSessionOnline: true,
          widgetSessionUpdatedAt: getServerTimestamp()
        };
      }
      if (companionRole === 'sandbox') {
        return {
          ...base,
          sandboxSessionId: ACTIVE_SESSION_ID,
          sandboxSessionOnline: true,
          sandboxSessionUpdatedAt: getServerTimestamp()
        };
      }
      // 管理員多裝置並存模式：維持在線狀態但不覆寫單裝置互踢鎖
      return {
        ...base,
        state: 'online',
        adminCompanionSessionId: ACTIVE_SESSION_ID,
        adminCompanionUpdatedAt: getServerTimestamp(),
        last_changed: getServerTimestamp()
      };
    }

    return {
      state: 'online',
      onlineSessionId: ACTIVE_SESSION_ID,
      sessionOnline: true,
      sessionUpdatedAt: getServerTimestamp(),
      last_changed: getServerTimestamp(),
      lastSeenAt: getServerTimestamp(),
      nickname: resolvedNickname,
      email: (user && user.email) || '',
      avatar: resolvedAvatar,
      frame: resolvedCosmetics.frame || 'default',
      cosmetics: resolvedCosmetics,
      hidePrivacy: !!(window.userData && window.userData.privacyHideStatus),
      ...membershipPatch
    };
  }

  function detachWatcher() {
    if (_statusRef && _statusListener) {
      try {
        _statusRef.off('value', _statusListener);
      } catch (e) {}
    }
    _statusListener = null;
  }

  function stopHeartbeat() {
    if (_heartbeatTimer) {
      clearInterval(_heartbeatTimer);
      _heartbeatTimer = null;
    }
  }

  function startHeartbeat() {
    stopHeartbeat();
    _heartbeatTimer = setInterval(() => {
      if (!_trackedUid || !_statusRef || _isHandlingKick || _isClaiming || !_sessionClaimedOnline) return;
      if (!isNetworkOnline() || !isForegroundVisible() || !_isRtdbConnected) return;
      const curUser = auth && auth.currentUser;
      if (!curUser || curUser.uid !== _trackedUid) return;

      const companionRole = getCompanionSessionRole();
      if (companionRole === 'widget') {
        _statusRef.update({
          widgetSessionId: ACTIVE_SESSION_ID,
          widgetSessionOnline: true,
          widgetSessionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
        return;
      }
      if (companionRole === 'sandbox') {
        _statusRef.update({
          sandboxSessionId: ACTIVE_SESSION_ID,
          sandboxSessionOnline: true,
          sandboxSessionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
        return;
      }
      if (companionRole === 'admin') {
        _statusRef.update({
          state: 'online',
          adminCompanionSessionId: ACTIVE_SESSION_ID,
          adminCompanionUpdatedAt: getServerTimestamp(),
          last_changed: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
        return;
      }

      _statusRef.update({
        state: 'online',
        onlineSessionId: ACTIVE_SESSION_ID,
        sessionOnline: true,
        sessionUpdatedAt: getServerTimestamp(),
        last_changed: getServerTimestamp(),
        lastSeenAt: getServerTimestamp()
      }).catch(() => {});
    }, 15000);
  }

  async function forceRemoteSessionLogout() {
    if (isExemptCompanionSession()) return;
    if (_isHandlingKick) return;
    _isHandlingKick = true;
    _sessionClaimedOnline = false;
    _isClaiming = false;

    const kickedStatusRef = _statusRef;
    detachWatcher();
    stopHeartbeat();

    if (_connectedRef && _connectedListener) {
      try { _connectedRef.off('value', _connectedListener); } catch (e) {}
    }
    _connectedListener = null;
    _connectedRef = null;
    _statusRef = null;
    _trackedUid = null;

    // 1. 取消離線覆寫與保留對方的在線 session，絕不反向覆蓋裝置 B 的狀態
    if (kickedStatusRef) {
      try {
        await kickedStatusRef.onDisconnect().cancel().catch(() => {});
      } catch (e) {}
    }

    // 2. 切斷聊天監聽與資料佇列，避免本地未存操作寫回雲端
    if (typeof detachChatRealtimeListeners === 'function') {
      detachChatRealtimeListeners({ preserveRemoteStatus: true });
    }
    if (typeof StorageEngine !== 'undefined') {
      if (typeof StorageEngine.cancelPendingSync === 'function') {
        StorageEngine.cancelPendingSync();
      }
      StorageEngine._hasLoadedOnce = false;
    }

    // 3. 關閉可能正在進行中的社交或對戰視窗
    if (typeof closeChatDrawer === 'function') closeChatDrawer();
    if (typeof closeModal === 'function') {
      closeModal('multiplayerModal');
      closeModal('gameArenaModal');
    }

    // 4. 執行本機 Firebase Auth 登出
    try {
      await auth.signOut();
    } catch (err) {
      console.warn('強制登出失敗:', err);
    }

    // 5. 顯示強制登出提示彈窗與 Toast
    if (typeof openSessionKickedModal === 'function') {
      openSessionKickedModal();
    }
    if (typeof showToast === 'function') {
      const msg = (typeof t === 'function' && t('toastSessionKickedOtherDevice') !== 'toastSessionKickedOtherDevice')
        ? t('toastSessionKickedOtherDevice')
        : '您的帳號已在另一台裝置上線';
      showToast(msg, 'warning');
    }
  }

  function attachSessionWatcher(uid) {
    if (isExemptCompanionSession()) return;
    if (!_statusRef || _trackedUid !== uid || _statusListener) return;

    _statusListener = _statusRef.on('value', snapshot => {
      if (isExemptCompanionSession()) return;
      if (_isHandlingKick || _isClaiming || !_sessionClaimedOnline) return;
      if (!_isRtdbConnected || !isNetworkOnline() || !isForegroundVisible()) return;
      const curUser = auth && auth.currentUser;
      if (!curUser || curUser.uid !== _trackedUid) return;

      const val = snapshot.val();
      if (!val || typeof val !== 'object') return;

      if (
        val.sessionOnline === true &&
        typeof val.onlineSessionId === 'string' &&
        val.onlineSessionId !== '' &&
        val.onlineSessionId !== ACTIVE_SESSION_ID
      ) {
        forceRemoteSessionLogout();
        return;
      }

      // 若被其他寫入意外清除了 sessionId 但仍在前景在線狀態，靜默補回宣告
      if (val.state === 'online' && (!val.onlineSessionId || val.onlineSessionId === '') && val.sessionOnline !== false) {
        _statusRef.update({
          onlineSessionId: ACTIVE_SESSION_ID,
          sessionOnline: true,
          sessionUpdatedAt: getServerTimestamp(),
          last_changed: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
      }
    });
  }

  async function claimSessionOnline(uid) {
    if (!uid || !rtdb || _isHandlingKick) return false;
    const curUser = auth && auth.currentUser;
    if (!curUser || curUser.uid !== uid) return false;
    if (!isNetworkOnline() || !isForegroundVisible()) return false;

    const mySeq = ++_claimSeq;
    _isClaiming = true;
    _sessionClaimedOnline = false;
    const companionRole = getCompanionSessionRole();

    try {
      const ref = rtdb.ref(`status/${uid}`);
      _statusRef = ref;

      if (companionRole === 'widget') {
        await ref.onDisconnect().update({
          widgetSessionOnline: false,
          widgetSessionId: '',
          widgetSessionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
      } else if (companionRole === 'sandbox') {
        await ref.onDisconnect().update({
          sandboxSessionOnline: false,
          sandboxSessionId: '',
          sandboxSessionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
      } else if (companionRole === 'admin') {
        // 管理員多裝置並存：離線時絕不覆寫其他管理員裝置之主在線狀態
        await ref.onDisconnect().update({
          adminCompanionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
      } else {
        await ref.onDisconnect().update({
          state: 'offline',
          sessionOnline: false,
          onlineSessionId: '',
          last_changed: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        }).catch(() => {});
      }

      await ref.update(buildOnlinePatch(curUser));

      if (
        mySeq !== _claimSeq ||
        _trackedUid !== uid ||
        _isHandlingKick ||
        !isNetworkOnline() ||
        !isForegroundVisible()
      ) {
        return false;
      }

      _sessionClaimedOnline = true;
      attachSessionWatcher(uid);
      return true;
    } catch (e) {
      console.warn('宣告前景連線 Session 失敗：', e);
      return false;
    } finally {
      if (mySeq === _claimSeq) {
        _isClaiming = false;
      }
    }
  }

  function start(uid) {
    if (!uid || !rtdb) return;
    _isHandlingKick = false;

    if (_trackedUid && _trackedUid !== uid) {
      stop();
    }

    _trackedUid = uid;
    _statusRef = rtdb.ref(`status/${uid}`);
    _connectedRef = rtdb.ref('.info/connected');

    if (_connectedListener) {
      try { _connectedRef.off('value', _connectedListener); } catch (e) {}
      _connectedListener = null;
    }

    _connectedListener = _connectedRef.on('value', snap => {
      const connected = snap.val() === true;
      _isRtdbConnected = connected;
      if (!connected) {
        _sessionClaimedOnline = false;
        return;
      }
      if (_trackedUid === uid && !_isHandlingKick && isNetworkOnline() && isForegroundVisible()) {
        claimSessionOnline(uid);
      }
    });

    startHeartbeat();
    if (_isRtdbConnected && isNetworkOnline() && isForegroundVisible()) {
      claimSessionOnline(uid);
    }
  }

  function stop() {
    _claimSeq++;
    _isClaiming = false;
    _sessionClaimedOnline = false;
    detachWatcher();
    stopHeartbeat();
    if (_connectedRef && _connectedListener) {
      try { _connectedRef.off('value', _connectedListener); } catch (e) {}
    }
    _connectedListener = null;
    _connectedRef = null;
    _statusRef = null;
    _trackedUid = null;
  }

  async function releaseSessionOnLogout(uid) {
    const targetUid = uid || _trackedUid || auth?.currentUser?.uid;
    const companionRole = getCompanionSessionRole();
    stop();
    if (!rtdb || !targetUid) return;
    try {
      const ref = rtdb.ref(`status/${targetUid}`);
      await ref.onDisconnect().cancel().catch(() => {});
      if (companionRole === 'widget') {
        await ref.update({
          widgetSessionOnline: false,
          widgetSessionId: '',
          widgetSessionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        });
      } else if (companionRole === 'sandbox') {
        await ref.update({
          sandboxSessionOnline: false,
          sandboxSessionId: '',
          sandboxSessionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        });
      } else if (companionRole === 'admin') {
        await ref.update({
          adminCompanionUpdatedAt: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        });
      } else {
        await ref.update({
          state: 'offline',
          sessionOnline: false,
          onlineSessionId: '',
          last_changed: getServerTimestamp(),
          lastSeenAt: getServerTimestamp()
        });
      }
    } catch (e) {
      console.warn('登出釋放 Session 失敗:', e);
    }
  }

  function handleBackgroundPause() {
    _claimSeq++;
    _isClaiming = false;
    _sessionClaimedOnline = false;
  }

  function handleForegroundResume() {
    if (!_trackedUid || _isHandlingKick) return;
    const curUser = auth && auth.currentUser;
    if (!curUser || curUser.uid !== _trackedUid) return;
    if (isNetworkOnline() && isForegroundVisible()) {
      claimSessionOnline(_trackedUid);
    }
  }

  function handleNetworkOffline() {
    _claimSeq++;
    _isClaiming = false;
    _sessionClaimedOnline = false;
    _isRtdbConnected = false;
  }

  function handleNetworkOnline() {
    if (!_trackedUid || _isHandlingKick) return;
    const curUser = auth && auth.currentUser;
    if (!curUser || curUser.uid !== _trackedUid) return;
    if (isForegroundVisible()) {
      claimSessionOnline(_trackedUid);
    }
  }

  function getSessionId() {
    return ACTIVE_SESSION_ID;
  }

  function isSessionClaimedOnline() {
    return _sessionClaimedOnline && !_isHandlingKick;
  }

  return {
    start,
    stop,
    claimSessionOnline,
    releaseSessionOnLogout,
    handleBackgroundPause,
    handleForegroundResume,
    handleNetworkOffline,
    handleNetworkOnline,
    getSessionId,
    isSessionClaimedOnline,
    isExemptCompanionSession,
    getCompanionSessionRole
  };
})();

function openSessionKickedModal() {
  const modal = document.getElementById('sessionKickedModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeSessionKickedModal() {
  const modal = document.getElementById('sessionKickedModal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

if (typeof window !== 'undefined') {
  window.SessionGuard = SessionGuard;
  window.openSessionKickedModal = openSessionKickedModal;
  window.closeSessionKickedModal = closeSessionKickedModal;
}

// ==========================================
// 🔄 v16.5.0 快速切換帳號與最近登入紀錄（不存憑證，安全保留雲端同步）
// ==========================================
const RECENT_ACCOUNTS_LS_KEY = 'lzhcard_recent_accounts_v1';
let _isSwitchingAccount = false;

function loadRecentAccounts() {
  try {
    const raw = localStorage.getItem(RECENT_ACCOUNTS_LS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((a) => a && a.uid) : [];
  } catch (_) {
    return [];
  }
}

function saveRecentAccounts(list) {
  try {
    localStorage.setItem(RECENT_ACCOUNTS_LS_KEY, JSON.stringify((list || []).slice(0, 6)));
  } catch (_) {}
}

function recordRecentAccount(user, nicknameOverride = '') {
  if (!user || !user.uid || user.isAnonymous) return;
  const providerId = (Array.isArray(user.providerData) && user.providerData[0]?.providerId) || '';
  const provider = /apple/i.test(providerId) ? 'apple' : 'google';
  const entry = {
    uid: String(user.uid),
    email: String(user.email || '').trim(),
    displayName: String(nicknameOverride || window.userData?.nickname || user.displayName || '').trim(),
    photoURL: isValidAvatarUrl(user.photoURL) ? String(user.photoURL) : '',
    provider,
    lastUsedAt: Date.now()
  };
  const prev = loadRecentAccounts().filter((a) => a.uid !== entry.uid);
  prev.unshift(entry);
  saveRecentAccounts(prev);
  renderRecentAccountsSwitcher();
}

function removeRecentAccount(uid) {
  if (!uid) return;
  const next = loadRecentAccounts().filter((a) => a.uid !== uid);
  saveRecentAccounts(next);
  renderRecentAccountsSwitcher();
}

function renderRecentAccountsSwitcher() {
  const host = typeof document !== 'undefined' ? document.getElementById('settingsRecentAccountsList') : null;
  if (!host) return;
  const appleBtn = document.getElementById('settingsSwitchAppleBtn');
  if (appleBtn) {
    const showApple = Boolean(typeof isIosPlatform === 'function' ? isIosPlatform() : (/iPad|iPhone|iPod|Macintosh/i.test(navigator.userAgent || '')));
    appleBtn.classList.toggle('hidden', !showApple);
    appleBtn.classList.toggle('flex', showApple);
  }
  const curUid = auth?.currentUser?.uid || window.userData?.uid || '';
  const accounts = loadRecentAccounts();
  const others = accounts.filter((a) => a.uid !== curUid);
  if (others.length === 0) {
    host.innerHTML = '';
    return;
  }
  const lang = (typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'zh-TW') || 'zh-TW';
  const isEn = String(lang).toLowerCase().startsWith('en');
  const isJa = String(lang).toLowerCase().startsWith('ja');
  const switchLbl = isJa ? '切替' : (isEn ? 'Switch' : '切換');
  const escHtml = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  host.innerHTML = others.slice(0, 4).map((acc) => {
    const name = acc.displayName || acc.email || 'User';
    const sub = acc.email || (acc.provider === 'apple' ? 'Apple ID' : 'Google');
    const avatar = acc.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`;
    return `
      <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700">
        <button type="button" data-quick-switch-provider="${escHtml(acc.provider)}" data-quick-switch-email="${escHtml(acc.email)}" class="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
          <img src="${escHtml(avatar)}" alt="" referrerpolicy="no-referrer" class="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-600 shrink-0">
          <div class="min-w-0 flex-1">
            <div class="text-[11.5px] font-bold text-slate-800 dark:text-slate-100 truncate">${escHtml(name)}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">${escHtml(sub)}</div>
          </div>
          <span class="px-2 py-0.5 rounded-md bg-[#007AFF]/12 text-[#007AFF] text-[10.5px] font-bold shrink-0">${escHtml(switchLbl)}</span>
        </button>
        <button type="button" data-remove-recent-uid="${escHtml(acc.uid)}" title="Remove" class="w-6 h-6 rounded-md text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 cursor-pointer">
          <i class="fa-solid fa-xmark text-[10px]"></i>
        </button>
      </div>
    `;
  }).join('');
  host.querySelectorAll('[data-quick-switch-provider]').forEach((btn) => {
    btn.onclick = () => {
      const prov = btn.getAttribute('data-quick-switch-provider') || 'google';
      const email = btn.getAttribute('data-quick-switch-email') || '';
      void switchAccount(prov, email);
    };
  });
  host.querySelectorAll('[data-remove-recent-uid]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      removeRecentAccount(btn.getAttribute('data-remove-recent-uid'));
    };
  });
}

async function switchAccount(providerType = 'google', loginHintEmail = '') {
  if (_activeAuthSignInPromise) return _activeAuthSignInPromise;
  if (!auth) {
    if (typeof showToast === 'function') showToast('登入服務尚未初始化，請稍後再試', 'error');
    return null;
  }
  const prevUid = auth?.currentUser?.uid || '';
  _isSwitchingAccount = true;
  try {
    // 1. 切換前先完整寫入目前帳號雲端存檔，確保零進度遺失
    if (prevUid && typeof StorageEngine !== 'undefined' && typeof StorageEngine.flushCloudSave === 'function') {
      await withAuthTimeout(StorageEngine.flushCloudSave(), 4000, 'switchFlushSave').catch(() => {});
    }
    if (prevUid && typeof detachChatRealtimeListeners === 'function') {
      try { detachChatRealtimeListeners({ preserveRemoteStatus: true }); } catch (_) {}
    }

    if (providerType === 'apple') {
      if (isNativeApp() && window.Capacitor?.Plugins?.FirebaseAuthentication?.signOut) {
        await window.Capacitor.Plugins.FirebaseAuthentication.signOut().catch(() => {});
      }
      const nextUser = await loginWithApple();
      if (nextUser) recordRecentAccount(nextUser);
      return nextUser;
    }

    // Google 快速切換（強制喚起帳號選擇器 select_account，並支援指定 login_hint）
    if (isNativeApp()) {
      const capPlugins = window.Capacitor?.Plugins || {};
      if (capPlugins.FirebaseAuthentication && typeof capPlugins.FirebaseAuthentication.signOut === 'function') {
        await capPlugins.FirebaseAuthentication.signOut().catch(() => {});
      } else if (capPlugins.GoogleAuth && typeof capPlugins.GoogleAuth.signOut === 'function') {
        await capPlugins.GoogleAuth.signOut().catch(() => {});
      }
      const nextUser = await loginWithGoogle();
      if (nextUser) recordRecentAccount(nextUser);
      return nextUser;
    }

    // Web：直接開啟 select_account 彈窗（使用者若取消仍維持原登入狀態不斷線）
    const provider = new firebase.auth.GoogleAuthProvider();
    const params = { prompt: 'select_account' };
    if (loginHintEmail && String(loginHintEmail).includes('@')) {
      params.login_hint = String(loginHintEmail).trim();
    }
    provider.setCustomParameters(params);
    setAuthTriggerBusy(true, 'google');
    try {
      const inIframe = isEmbeddedSandboxFrame() && (window.self !== window.top);
      if (inIframe && firebase?.auth?.Auth?.Persistence?.SESSION) {
        await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
      }
      const result = await auth.signInWithPopup(provider);
      if (result && result.user) {
        localStorage.removeItem('lzhcard_guest_mode');
        recordRecentAccount(result.user);
        dismissWelcomeModalOnAuthSuccess();
        if (typeof closeSettingsDrawer === 'function') {
          try { closeSettingsDrawer(); } catch (_) {}
        }
        if (typeof showToast === 'function') {
          const lang = (typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'zh-TW') || 'zh-TW';
          const msg = String(lang).startsWith('ja')
            ? `アカウントを ${result.user.email || result.user.displayName || ''} に切り替えました`
            : (String(lang).startsWith('en')
                ? `Switched to ${result.user.email || result.user.displayName || 'account'}`
                : `已切換帳號至 ${result.user.email || result.user.displayName || '新帳號'}`);
          showToast(msg, 'success');
        }
        return result.user;
      }
      return null;
    } catch (err) {
      if (err && (err.code === 'auth/cancelled-popup-request' || err.code === 'auth/popup-closed-by-user')) {
        return null;
      }
      if (typeof showToast === 'function') showToast('切換帳號失敗：' + (err?.message || '請稍後再試'), 'error');
      return null;
    } finally {
      setAuthTriggerBusy(false);
    }
  } finally {
    setTimeout(() => { _isSwitchingAccount = false; }, 1200);
  }
}

if (typeof window !== 'undefined') {
  window.switchAccount = switchAccount;
  window.renderRecentAccountsSwitcher = renderRecentAccountsSwitcher;
  window.removeRecentAccount = removeRecentAccount;
  window.recordRecentAccount = recordRecentAccount;
}

// 3. 登出（登出前先確保所有作答紀錄已同步至 Firestore，並立即標記為離線）
async function logoutUser() {
  try {
    const uid = auth?.currentUser?.uid || '';
    if (typeof StorageEngine !== 'undefined' && typeof StorageEngine.flushCloudSave === 'function') {
      await StorageEngine.flushCloudSave();
    }
    if (typeof detachChatRealtimeListeners === 'function') {
      detachChatRealtimeListeners({ preserveRemoteStatus: true });
    }
    if (typeof SessionGuard !== 'undefined') {
      await SessionGuard.releaseSessionOnLogout(uid);
    } else if (typeof setUserOfflineNow === 'function') {
      await setUserOfflineNow({ force: true });
    }
    localStorage.removeItem('lzhcard_guest_mode');
    await auth.signOut();
    console.log("已成功登出");
    if (typeof showToast === 'function') showToast("已成功登出帳號！", "info");
  } catch (error) {
    console.error("登出失敗:", error);
  }
}

function normalizeNicknameKey(raw) {
  return String(raw || '').trim().toLowerCase();
}

async function claimUniqueNicknameTransaction(uid, newNickname, extraUserFields = {}) {
  if (!uid || !db) throw new Error('資料庫尚未就緒');
  const trimmed = String(newNickname || '').trim().slice(0, 24);
  const newNorm = normalizeNicknameKey(trimmed);
  if (!newNorm) throw new Error('暱稱不能為空！');

  const userRef = db.collection('users').doc(uid);
  const newIdxRef = db.collection('nicknameIndex').doc(newNorm);

  await db.runTransaction(async (tx) => {
    const [userSnap, idxSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(newIdxRef)
    ]);

    if (idxSnap.exists && idxSnap.data() && idxSnap.data().uid && idxSnap.data().uid !== uid) {
      const takenErr = new Error('此暱稱已被其他玩家使用，請換一個暱稱');
      takenErr.code = 'NICKNAME_TAKEN';
      throw takenErr;
    }

    const existingData = userSnap.exists ? (userSnap.data() || {}) : {};
    const oldNorm = normalizeNicknameKey(existingData.nicknameLower || existingData.nickname || '');
    let oldIdxRef = null;
    let canDeleteOld = false;
    if (oldNorm && oldNorm !== newNorm) {
      oldIdxRef = db.collection('nicknameIndex').doc(oldNorm);
      const oldIdxSnap = await tx.get(oldIdxRef);
      if (oldIdxSnap.exists && oldIdxSnap.data() && oldIdxSnap.data().uid === uid) {
        canDeleteOld = true;
      }
    }

    const userMerge = {
      ...extraUserFields,
      nickname: trimmed,
      nicknameLower: newNorm,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    tx.set(userRef, userMerge, { merge: true });
    tx.set(newIdxRef, {
      uid,
      nickname: trimmed,
      nicknameLower: newNorm,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    if (canDeleteOld && oldIdxRef) {
      tx.delete(oldIdxRef);
    }
  });

  if (window.LzhApi && window.LzhApi.sync && typeof window.LzhApi.sync.patchProfile === 'function') {
    window.LzhApi.sync.patchProfile({ nickname: trimmed }).catch(() => {});
  }
  return { nickname: trimmed, nicknameLower: newNorm };
}

if (typeof window !== 'undefined') {
  window.normalizeNicknameKey = normalizeNicknameKey;
  window.claimUniqueNicknameTransaction = claimUniqueNicknameTransaction;
}

// 4. 🏷️ 儲存固定個人暱稱至 Firestore (相容設定抽屜 #settingsNicknameInput 與個人檔案 #profileNicknameInput)
async function handleSaveNickname(sourceHint = '') {
  const settingsInput = document.getElementById('settingsNicknameInput');
  const profileInput = document.getElementById('profileNicknameInput');
  let input = null;
  if (sourceHint === 'settings') {
    input = settingsInput || profileInput;
  } else if (sourceHint === 'profile') {
    input = profileInput || settingsInput;
  } else if (document.activeElement === settingsInput && settingsInput) {
    input = settingsInput;
  } else if (document.activeElement === profileInput && profileInput) {
    input = profileInput;
  } else {
    input = settingsInput?.dataset?.dirty === 'true'
      ? settingsInput
      : (profileInput?.dataset?.dirty === 'true' ? profileInput : (profileInput || settingsInput));
  }

  if (
    sourceHint !== 'settings' &&
    document.activeElement !== settingsInput &&
    settingsInput?.dataset?.dirty !== 'true' &&
    typeof saveProfileBasicInfo === 'function' &&
    document.getElementById('profileBioInput')
  ) {
    return saveProfileBasicInfo();
  }

  const newNickname = (input?.value || '').trim().slice(0, 24);

  if (!newNickname) {
    if (typeof showToast === 'function') showToast('暱稱不能為空！', 'warning');
    return false;
  }

  if (!auth || !auth.currentUser || !db || localStorage.getItem('lzhcard_guest_mode') === 'true') {
    if (typeof showToast === 'function') showToast('離線或訪客模式無法設定雲端固定暱稱！', 'warning');
    return false;
  }

  try {
    const currentUser = auth.currentUser;
    const claimed = await claimUniqueNicknameTransaction(currentUser.uid, newNickname, {
      email: currentUser.email || ''
    });

    if (typeof currentUser.updateProfile === 'function') {
      await currentUser.updateProfile({ displayName: claimed.nickname }).catch(() => {});
    }

    if (!window.userData) window.userData = {};
    window.userData.nickname = claimed.nickname;
    window.userData.nicknameLower = claimed.nicknameLower;
    window.userData.username = claimed.nickname;
    saveCachedUserIdentity(currentUser.uid, {
      nickname: claimed.nickname,
      bio: typeof window.userData.bio === 'string' ? window.userData.bio : undefined,
      cosmetics: window.userData.cosmetics && typeof window.userData.cosmetics === 'object' ? window.userData.cosmetics : undefined,
      privacy: window.userData.privacy && typeof window.userData.privacy === 'object' ? window.userData.privacy : undefined
    });

    if (settingsInput) {
      settingsInput.value = claimed.nickname;
      delete settingsInput.dataset.dirty;
    }
    if (profileInput) {
      profileInput.value = claimed.nickname;
      delete profileInput.dataset.dirty;
    }

    const emailEl = document.getElementById('settings-email');
    if (emailEl) {
      emailEl.removeAttribute('data-i18n');
      emailEl.innerText = claimed.nickname;
    }

    if (typeof syncMyPublicProfile === 'function') {
      await syncMyPublicProfile(true).catch(() => {});
    } else if (typeof writeCurrentUserOnlineStatus === 'function') {
      writeCurrentUserOnlineStatus();
    }
    if (typeof renderProfileSection === 'function') renderProfileSection();

    if (typeof showToast === 'function') showToast(`固定暱稱已成功更新為「${claimed.nickname}」！`, 'success');
    return true;
  } catch (err) {
    console.error("更新暱稱失敗:", err);
    if (err && (err.code === 'NICKNAME_TAKEN' || String(err.message || '').includes('已被其他玩家使用'))) {
      if (typeof showToast === 'function') showToast('此暱稱已被其他玩家使用，請換一個暱稱', 'warning');
      return false;
    }
    if (typeof showToast === 'function') showToast("更新暱稱失敗：" + err.message, "error");
    return false;
  }
}

// 🌐 5. 儲存多選字庫組合至雲端與 LocalStorage
async function saveSelectedCategoriesToCloud(categories) {
  if (!Array.isArray(categories)) return;
  const serialized = JSON.stringify(categories);
  localStorage.setItem('lzhcard_selected_categories', serialized);
  const uid = (auth && auth.currentUser && auth.currentUser.uid) ? auth.currentUser.uid : '';
  if (uid) {
    localStorage.setItem(`lzhcard_selected_categories__${uid}`, serialized);
  }
  window.selectedCategories = categories;

  if (uid && db) {
    try {
      await db.collection('users').doc(uid).set({
        selectedCategories: categories,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn("同步多選字庫至雲端失敗：", e);
    }
  }
}

// 🌐 6. 儲存好友列表至雲端 Firestore
async function saveFriendsToCloud(friends) {
  if (!Array.isArray(friends) || !auth || !auth.currentUser || !db) return;
  try {
    await db.collection('users').doc(auth.currentUser.uid).set({
      friends: friends,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } catch (e) {
    console.warn("同步好友列表至雲端失敗：", e);
  }
}

function sanitizeForFirestorePayload(value, depth = 0) {
  if (depth > 8) return null;
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (value === null) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    const outArr = [];
    for (let i = 0; i < value.length; i++) {
      const item = sanitizeForFirestorePayload(value[i], depth + 1);
      if (item !== undefined) outArr.push(item);
    }
    return outArr;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const outObj = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!k) continue;
      const cleaned = sanitizeForFirestorePayload(value[k], depth + 1);
      if (cleaned !== undefined) {
        outObj[k] = cleaned;
      }
    }
    return outObj;
  }
  return undefined;
}

function normalizeCosmeticsForPersistence(rawCosmetics) {
  const src = (rawCosmetics && typeof rawCosmetics === 'object') ? rawCosmetics : {};
  const dedupeStrArr = (arr) => Array.isArray(arr)
    ? Array.from(new Set(arr.map(x => (typeof x === 'string' ? x.trim() : '')).filter(Boolean))).slice(0, 100)
    : [];
  return {
    frame: (typeof src.frame === 'string' && src.frame.trim()) ? src.frame.trim() : 'default',
    banner: (typeof src.banner === 'string' && src.banner.trim()) ? src.banner.trim() : 'default',
    title: (typeof src.title === 'string' && src.title.trim()) ? src.title.trim() : 'newcomer',
    unlockedFrames: dedupeStrArr(src.unlockedFrames),
    unlockedBanners: dedupeStrArr(src.unlockedBanners),
    unlockedTitles: dedupeStrArr(src.unlockedTitles)
  };
}

// 💾 6.5 儲存使用者檔案、外觀設定、好友名單與隱私偏好至雲端 Firestore
async function saveUserData() {
  if (!window.userData) window.userData = {};
  if (!auth || !auth.currentUser || !db) return false;

  const uid = auth.currentUser.uid;
  const cleanCosmetics = normalizeCosmeticsForPersistence(window.userData.cosmetics);
  window.userData.cosmetics = cleanCosmetics;
  const cleanPrivacy = sanitizeForFirestorePayload(
    (window.userData.privacy && typeof window.userData.privacy === 'object')
      ? {
          isStatsPublic: window.userData.privacy.isStatsPublic !== false,
          hideOnLeaderboard: Boolean(window.userData.privacy.hideOnLeaderboard)
        }
      : { isStatsPublic: true, hideOnLeaderboard: false }
  );
  window.userData.privacy = cleanPrivacy;

  saveCachedUserIdentity(uid, {
    nickname: window.userData.nickname || '',
    bio: typeof window.userData.bio === 'string' ? window.userData.bio : '',
    cosmetics: cleanCosmetics,
    privacy: cleanPrivacy
  });

  try {
    // 僅允許前端寫入安全個人資料與學習進度欄位；金幣、會員、AI配額與已購買權益嚴格由後端 Worker 控制
    const rawPayload = {
      nickname: window.userData.nickname || '',
      bio: typeof window.userData.bio === 'string' ? window.userData.bio : '',
      friends: Array.isArray(window.userData.friends) ? window.userData.friends : [],
      privacyHideStatus: Boolean(window.userData.privacyHideStatus),
      cosmetics: cleanCosmetics,
      privacy: cleanPrivacy
    };
    if (window.userData.progression && typeof window.userData.progression === 'object') {
      rawPayload.progression = window.userData.progression;
    }
    if (window.userData.chatPrefs && typeof window.userData.chatPrefs === 'object') {
      rawPayload.chatPrefs = window.userData.chatPrefs;
    }
    if (Array.isArray(window.userData.blockedUids)) {
      rawPayload.blockedUids = Array.from(new Set(window.userData.blockedUids.filter(Boolean))).slice(0, 200);
    }

    const payload = sanitizeForFirestorePayload(rawPayload) || {};
    payload.updatedAt = firebase.firestore.FieldValue.serverTimestamp();

    await db.collection('users').doc(uid).set(payload, { merge: true });
    return true;
  } catch (e) {
    console.warn("同步使用者資料至雲端失敗：", e);
    try {
      await db.collection('users').doc(uid).set({
        cosmetics: cleanCosmetics,
        privacy: cleanPrivacy,
        nickname: window.userData.nickname || '',
        bio: typeof window.userData.bio === 'string' ? window.userData.bio : '',
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      return true;
    } catch (fallbackErr) {
      console.warn("外框與名片資料降級寫入亦失敗：", fallbackErr);
      return false;
    }
  }
}
if (typeof window !== 'undefined') {
  window.saveUserData = saveUserData;
  window.normalizeCosmeticsForPersistence = normalizeCosmeticsForPersistence;
}

// 7. 監聽帳號狀態切換，同步雲端資料與字庫記憶
if (auth && typeof auth.onAuthStateChanged === 'function') {
auth.onAuthStateChanged(async (user) => {
  window.__authStateResolvedOnce = true;
  if (typeof setAppLoaderProgress === 'function') {
    setAppLoaderProgress(35, '驗證帳號狀態中...');
  }

  const emailEl = document.getElementById('settings-email');
  const subtextEl = document.getElementById('settings-subtext');
  const avatarEl = document.getElementById('settings-avatar');
  const navAvatarEl = document.getElementById('nav-avatar');
  const loggedOutEl = document.getElementById('settings-logged-out');
  const loggedInEl = document.getElementById('settings-logged-in');

  let wasBrandNewAccount = false;

  if (user) {
    // 登入後立即清除訪客模式標記，解除商城與聊天室限制，並收合登入／設定彈窗
    localStorage.removeItem('lzhcard_guest_mode');
    dismissWelcomeModalOnAuthSuccess();
    if (typeof closeSettingsDrawer === 'function') {
      try { closeSettingsDrawer(); } catch (e) {}
    }

    const prevSameUidAdmin = Boolean(
      window.userData &&
      window.userData.uid === user.uid &&
      (window.userData.role === 'admin' || window.userData.isAdmin === true)
    );

    const cachedIdentity = getCachedUserIdentity(user.uid);
    const defaultAvatar = getDefaultDicebearAvatar(user.uid);
    let userNickname = cachedIdentity.nickname || user.displayName || (user.email ? user.email.split('@')[0] : '使用者');
    let userRole = prevSameUidAdmin ? 'admin' : 'user';
    let userIsAdmin = prevSameUidAdmin;
    let userCoins = 0;
    let userFriends = [];
    let userBlockedUids = Array.isArray(window.userData?.blockedUids) ? [...window.userData.blockedUids] : [];
    let remoteDocData = null;

    // 先寫入基本登入身分與即時可用頭像，避免 Firestore 讀取期間被誤判為訪客或漏圖
    const initialPhotoUrl = resolveAuthUserPhotoUrl(user, null);
    if (!window.userData) window.userData = {};
    window.userData.uid = user.uid;
    window.userData.email = user.email || '';
    window.userData.photoURL = initialPhotoUrl;
    window.userData.nickname = userNickname;
    window.userData.username = userNickname;

    if (avatarEl) applyAvatarImgWithFallback(avatarEl, initialPhotoUrl, defaultAvatar);
    if (navAvatarEl) applyAvatarImgWithFallback(navAvatarEl, initialPhotoUrl, defaultAvatar);

    let userBio = typeof cachedIdentity.bio === 'string' ? cachedIdentity.bio : '';
    let userCosmetics = (cachedIdentity.cosmetics && typeof cachedIdentity.cosmetics === 'object')
      ? normalizeCosmeticsForPersistence(cachedIdentity.cosmetics)
      : null;
    let userPurchasedCosmetics = [];
    let userPrivacy = (cachedIdentity.privacy && typeof cachedIdentity.privacy === 'object')
      ? {
          isStatsPublic: cachedIdentity.privacy.isStatsPublic !== false,
          hideOnLeaderboard: Boolean(cachedIdentity.privacy.hideOnLeaderboard)
        }
      : null;
    let userProgression = null;
    let userChatPrefs = null;
    let userMembership = null;
    let userAiUsage = null;
    let userCoinBoost = null;
    let userMembershipHistory = null;
    let userPurchasedDeckIds = null;
    let userPurchasedDecks = null;
    let userPrivacyHideStatus = false;

    if (userBio) window.userData.bio = userBio;
    if (userCosmetics) window.userData.cosmetics = userCosmetics;
    if (userPrivacy) window.userData.privacy = userPrivacy;

    let fetchedUserDoc = null;
    let userDocFetchError = null;
    let isListedInAdminsCollection = false;
    const userRef = db.collection('users').doc(user.uid);
    const adminPromise = withAuthTimeout(db.collection('admins').doc(user.uid).get(), 4500, 'adminsGet')
      .then((snap) => Boolean(snap && snap.exists))
      .catch(() => false);

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        fetchedUserDoc = await withAuthTimeout(userRef.get(), 5500, 'userDocGet');
        userDocFetchError = null;
        break;
      } catch (fetchErr) {
        userDocFetchError = fetchErr;
        if (attempt < 1) {
          await new Promise(r => setTimeout(r, 250));
        }
      }
    }

    isListedInAdminsCollection = await adminPromise;

    // v15.2：在 userRef.set 寫入文件之前精準判定是否為「全新未註冊過帳號」，防止後續誤判為舊帳號
    try {
      const docExistedBeforeLogin = Boolean(fetchedUserDoc && fetchedUserDoc.exists);
      const existingData = docExistedBeforeLogin ? (fetchedUserDoc.data() || {}) : null;
      const hasRemoteContent = Boolean(
        existingData && (
          (existingData.deckManifest && Object.keys(existingData.deckManifest).length > 0) ||
          (typeof existingData.deckChunkCount === 'number' && existingData.deckChunkCount > 0) ||
          (Array.isArray(existingData.decks) && existingData.decks.length > 0) ||
          (Array.isArray(existingData.wordList) && existingData.wordList.length > 0) ||
          existingData.starter100Seeded === true ||
          existingData.hasCompletedInitialProvision === true
        )
      );
      const creationMs = user.metadata?.creationTime ? Date.parse(user.metadata.creationTime) : 0;
      const lastSignInMs = user.metadata?.lastSignInTime ? Date.parse(user.metadata.lastSignInTime) : 0;
      const isFirstEverAuth = creationMs > 0 && lastSignInMs > 0 && Math.abs(lastSignInMs - creationMs) < 20000;
      wasBrandNewAccount = !userDocFetchError && (!docExistedBeforeLogin || (isFirstEverAuth && !hasRemoteContent));
    } catch (e) {
      wasBrandNewAccount = false;
    }

    try {
      if (fetchedUserDoc && fetchedUserDoc.exists) {
        const data = fetchedUserDoc.data() || {};
        remoteDocData = data;
        if (typeof data.nickname === 'string' && data.nickname.trim()) {
          userNickname = data.nickname.trim();
        }
        if (data.role === 'admin' || data.isAdmin === true || isListedInAdminsCollection) {
          userRole = 'admin';
          userIsAdmin = true;
        } else if (data.role) {
          userRole = data.role;
          userIsAdmin = false;
        } else {
          userRole = 'user';
          userIsAdmin = false;
        }
        if (typeof data.coins === 'number') userCoins = Math.max(0, Math.floor(data.coins));
        if (Array.isArray(data.friends)) userFriends = data.friends;
        if (Array.isArray(data.blockedUids)) userBlockedUids = Array.from(new Set(data.blockedUids.filter(Boolean)));
        if (typeof data.bio === 'string') userBio = data.bio;
        if (data.cosmetics && typeof data.cosmetics === 'object') userCosmetics = data.cosmetics;
        if (Array.isArray(data.purchasedCosmetics)) userPurchasedCosmetics = data.purchasedCosmetics;
        if (data.privacy && typeof data.privacy === 'object') userPrivacy = data.privacy;
        if (data.progression && typeof data.progression === 'object') userProgression = data.progression;
        if (data.chatPrefs && typeof data.chatPrefs === 'object') userChatPrefs = data.chatPrefs;
        if (data.membership && typeof data.membership === 'object') userMembership = data.membership;
        if (data.aiUsage && typeof data.aiUsage === 'object') userAiUsage = data.aiUsage;
        if (data.coinBoost && typeof data.coinBoost === 'object') userCoinBoost = data.coinBoost;
        if (Array.isArray(data.membershipHistory)) userMembershipHistory = data.membershipHistory;
        if (Array.isArray(data.purchasedDeckIds)) userPurchasedDeckIds = data.purchasedDeckIds;
        if (Array.isArray(data.purchasedDecks)) userPurchasedDecks = data.purchasedDecks;
        if (typeof data.privacyHideStatus === 'boolean') userPrivacyHideStatus = data.privacyHideStatus;

        // 檢查是否遭到管理員封鎖（時間已到則透過後端自動解鎖）
        if (!userIsAdmin && data.ban && data.ban.isBanned === true) {
          const banExpiresAt = Number(data.ban.expiresAt) || 0;
          const isExpired = banExpiresAt > 0 && Date.now() >= banExpiresAt;
          if (isExpired) {
            try {
              const tok = await withAuthTimeout(user.getIdToken(false), 4000, 'getIdToken');
              const workerBase = (typeof window !== 'undefined' && typeof window.LZH_API_BASE === 'string' && window.LZH_API_BASE)
                ? window.LZH_API_BASE
                : ((typeof SHARED_BACKEND_URL === 'string' && SHARED_BACKEND_URL)
                  ? SHARED_BACKEND_URL
                  : 'https://lzhcard-server.tailee5605.ts.net');
              const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
              const abortTimer = ctrl ? setTimeout(() => ctrl.abort(), 4500) : null;
              const banStatusRes = await fetch(`${workerBase}/ban/status`, {
                headers: { 'Authorization': `Bearer ${tok}` },
                ...(ctrl ? { signal: ctrl.signal } : {})
              }).finally(() => { if (abortTimer) clearTimeout(abortTimer); });
              if (banStatusRes.ok) {
                const banJson = await banStatusRes.json().catch(() => null);
                if (banJson && banJson.ban) {
                  data.ban = banJson.ban;
                  remoteDocData.ban = banJson.ban;
                }
              }
            } catch (unbanErr) {}
          }

          if (data.ban && data.ban.isBanned === true && (!data.ban.expiresAt || Date.now() < Number(data.ban.expiresAt))) {
            window.userData.ban = data.ban;
            if (typeof SessionGuard !== 'undefined') SessionGuard.stop();
            if (typeof detachChatRealtimeListeners === 'function') {
              detachChatRealtimeListeners({ preserveRemoteStatus: true });
            }
            window.__authInitialLoadDone = true;
            window.__appReadyToHideLoader = true;
            if (typeof hideAppLoader === 'function') hideAppLoader();
            if (typeof AdminConsole !== 'undefined' && typeof AdminConsole.showBanNoticeModal === 'function') {
              AdminConsole.showBanNoticeModal(data.ban);
            } else {
              window.__pendingBanNotice = data.ban;
            }
            return;
          }
        }
        window.userData.ban = { isBanned: false, reason: '', expiresAt: 0 };

        if (Array.isArray(data.selectedCategories) && data.selectedCategories.length > 0) {
          window.selectedCategories = data.selectedCategories;
          const serializedCats = JSON.stringify(data.selectedCategories);
          localStorage.setItem('lzhcard_selected_categories', serializedCats);
          localStorage.setItem(`lzhcard_selected_categories__${user.uid}`, serializedCats);
        } else {
          try {
            const scopedSavedCats = localStorage.getItem(`lzhcard_selected_categories__${user.uid}`);
            if (scopedSavedCats) {
              const parsedCats = JSON.parse(scopedSavedCats);
              if (Array.isArray(parsedCats) && parsedCats.length > 0) {
                window.selectedCategories = parsedCats;
                localStorage.setItem('lzhcard_selected_categories', scopedSavedCats);
              }
            }
          } catch (catErr) {}
        }
      } else {
        window.userData.ban = { isBanned: false, reason: '', expiresAt: 0 };
        if (isListedInAdminsCollection) {
          userRole = 'admin';
          userIsAdmin = true;
        } else if (!userDocFetchError) {
          userRole = 'user';
          userIsAdmin = false;
        }
      }

      const resolvedPhotoForDb = resolveAuthUserPhotoUrl(user, remoteDocData);
      if (!userDocFetchError) {
        const mergePayload = {
          email: user.email || '',
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        if (!(remoteDocData && typeof remoteDocData.nickname === 'string' && remoteDocData.nickname.trim())) {
          mergePayload.nickname = userNickname;
          mergePayload.nicknameLower = normalizeNicknameKey(userNickname);
        } else if (!remoteDocData.nicknameLower) {
          mergePayload.nicknameLower = normalizeNicknameKey(remoteDocData.nickname);
        }
        const authOrProviderPhoto = isValidAvatarUrl(user.photoURL)
          ? user.photoURL.trim()
          : getProviderPhotoUrl(user);
        if (authOrProviderPhoto) {
          mergePayload.photoURL = authOrProviderPhoto;
        } else if (isValidAvatarUrl(resolvedPhotoForDb) && !(remoteDocData && isValidAvatarUrl(remoteDocData.photoURL))) {
          mergePayload.photoURL = resolvedPhotoForDb;
        }
        await withAuthTimeout(userRef.set(mergePayload, { merge: true }), 5500, 'userDocMergeSet');

        // 為目前暱稱補建唯一索引（若尚無佔用者）
        const activeNorm = normalizeNicknameKey(mergePayload.nickname || (remoteDocData && remoteDocData.nickname) || userNickname);
        if (activeNorm) {
          try {
            const idxRef = db.collection('nicknameIndex').doc(activeNorm);
            const idxSnap = await withAuthTimeout(idxRef.get(), 4500, 'nicknameIdxGet');
            if (!idxSnap.exists) {
              await withAuthTimeout(idxRef.set({
                uid: user.uid,
                nickname: (remoteDocData && remoteDocData.nickname) ? remoteDocData.nickname.trim() : userNickname,
                nicknameLower: activeNorm,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
              }, { merge: true }), 4500, 'nicknameIdxSet');
            }
          } catch (idxErr) {}
        }
      }
    } catch (e) {
      console.warn("無法同步或讀取雲端使用者資料：", e);
      if (isListedInAdminsCollection) {
        userRole = 'admin';
        userIsAdmin = true;
      }
    }

    const userPhoto = resolveAuthUserPhotoUrl(user, remoteDocData);
    window.userData.photoURL = userPhoto;
    window.userData.nickname = userNickname;
    window.userData.username = userNickname;
    window.userData.role = userRole;
    window.userData.isAdmin = userIsAdmin;
    window.userData.coins = userCoins;
    window.userData.friends = userFriends;
    window.userData.blockedUids = userBlockedUids;
    window.userData.bio = userBio;
    window.userData.privacyHideStatus = userPrivacyHideStatus;
    window.userData.purchasedCosmetics = userPurchasedCosmetics;
    if (userCosmetics) {
      window.userData.cosmetics = normalizeCosmeticsForPersistence(userCosmetics);
    }
    if (userPrivacy) window.userData.privacy = userPrivacy;
    if (userProgression) window.userData.progression = userProgression;
    if (userChatPrefs) window.userData.chatPrefs = userChatPrefs;
    if (userMembership) window.userData.membership = userMembership;
    if (userAiUsage) window.userData.aiUsage = userAiUsage;
    if (userCoinBoost) window.userData.coinBoost = userCoinBoost;
    if (userMembershipHistory) window.userData.membershipHistory = userMembershipHistory;
    if (userPurchasedDeckIds) window.userData.purchasedDeckIds = userPurchasedDeckIds;
    if (userPurchasedDecks) window.userData.purchasedDecks = userPurchasedDecks;
    if (typeof ensureUserProfileDefaults === 'function') ensureUserProfileDefaults();
    saveCachedUserIdentity(user.uid, {
      nickname: userNickname,
      photoURL: userPhoto,
      bio: window.userData.bio || '',
      cosmetics: window.userData.cosmetics || undefined,
      privacy: window.userData.privacy || undefined
    });
    if (typeof MembershipEngine !== 'undefined' && typeof MembershipEngine.ensureMembershipDefaults === 'function') {
      MembershipEngine.ensureMembershipDefaults(window.userData);
    }
    window.__authInitialLoadDone = true;
    if (typeof checkMembershipExpiration === 'function') checkMembershipExpiration({ silent: false, sync: true });
    if (typeof syncChatPrefsFromUserData === 'function') syncChatPrefsFromUserData();
    if (typeof checkAdminPermissions === 'function') checkAdminPermissions();
    if (typeof renderBlockedUsersSettingsList === 'function') renderBlockedUsersSettingsList();

    ['profileNicknameInput', 'settingsNicknameInput'].forEach((elId) => {
      const el = document.getElementById(elId);
      if (el && document.activeElement !== el && el.dataset.dirty !== 'true') {
        el.value = userNickname;
      }
    });

    if (emailEl) {
      emailEl.removeAttribute('data-i18n');
      emailEl.innerText = userNickname;
    }
    if (subtextEl) {
      subtextEl.removeAttribute('data-i18n');
      const providerIds = Array.isArray(user.providerData) ? user.providerData.map(p => p.providerId) : [];
      const linkedLabel = providerIds.includes('apple.com')
        ? "已連結 Apple 帳號"
        : (providerIds.includes('google.com') ? "已連結 Google 帳號" : "已連結雲端帳號");
      subtextEl.innerText = user.email ? `已連結：${user.email}` : linkedLabel;
    }

    if (avatarEl) applyAvatarImgWithFallback(avatarEl, userPhoto, defaultAvatar);
    if (navAvatarEl) applyAvatarImgWithFallback(navAvatarEl, userPhoto, defaultAvatar);
    if (typeof applyNavAvatarFrame === 'function') applyNavAvatarFrame();
    if (loggedOutEl) loggedOutEl.style.display = 'none';
    if (loggedInEl) loggedInEl.style.display = 'block';
    recordRecentAccount(user);
    renderRecentAccountsSwitcher();

    if (typeof closeSessionKickedModal === 'function') {
      closeSessionKickedModal();
    }
    if (typeof SessionGuard !== 'undefined') {
      SessionGuard.start(user.uid);
    }
    if (typeof initChatRealtimeListeners === 'function') {
      initChatRealtimeListeners();
    }
    if (typeof checkAdminPermissions === 'function') {
      checkAdminPermissions();
    }
    if (typeof LZHEntitlements !== 'undefined' && typeof LZHEntitlements.notifyStateChange === 'function') {
      LZHEntitlements.notifyStateChange('auth_signed_in', { uid: user.uid, isAdmin: userIsAdmin });
    }
    if (window.LzhApi && typeof user.getIdToken === 'function') {
      const attemptExchangeWithRetry = async (attempt = 0) => {
        try {
          const fbTok = await user.getIdToken(attempt > 0);
          if (!fbTok) return;
          await window.LzhApi.auth.exchangeFirebase(fbTok);
          if (window.userData && window.userData.nickname && window.LzhApi.sync && typeof window.LzhApi.sync.patchProfile === 'function') {
            window.LzhApi.sync.patchProfile({
              nickname: window.userData.nickname,
              avatarUrl: window.userData.photoURL || undefined
            }).catch(() => {});
          }
          if (window.LearningStudio && typeof window.LearningStudio.syncAndRenderHome === 'function') {
            window.LearningStudio.syncAndRenderHome({ checkOnboarding: true });
          }
          await window.LzhApi.realtime.connect({ electronSse: true });
        } catch (err) {
          console.warn(`[LzhApi] 背景換發第一方憑證失敗（第 ${attempt + 1} 次）：`, err && err.message ? err.message : err);
          if (attempt < 3 && firebase.auth().currentUser && firebase.auth().currentUser.uid === user.uid) {
            const delayMs = [2000, 6000, 15000][attempt] || 15000;
            setTimeout(() => { attemptExchangeWithRetry(attempt + 1); }, delayMs);
          }
        }
      };
      attemptExchangeWithRetry(0);
    }
  } else {
    if (window.LzhApi && window.LzhApi.auth) {
      window.LzhApi.auth.logout().catch(() => {});
    }
    if (typeof SessionGuard !== 'undefined') {
      SessionGuard.stop();
    }
    if (typeof detachChatRealtimeListeners === 'function') {
      detachChatRealtimeListeners({ preserveRemoteStatus: true });
    }
    if (!window.userData) window.userData = {};
    window.userData.uid = '';
    window.userData.email = '';
    window.userData.photoURL = '';
    window.userData.nickname = '';
    window.userData.username = '訪客玩家';
    window.userData.role = 'user';
    window.userData.isAdmin = false;
    window.userData.coins = 0;
    window.userData.friends = [];
    window.userData.blockedUids = [];
    window.userData.bio = '';
    window.userData.cosmetics = { frame: 'default', banner: 'default', title: 'newcomer', unlockedFrames: [], unlockedBanners: [], unlockedTitles: [] };
    window.userData.purchasedCosmetics = [];
    window.userData.privacy = { isStatsPublic: true, hideOnLeaderboard: false };
    window.userData.progression = { xp: 0, level: 1, streakDays: 0, streakShields: 0, lastActiveDate: '', rankTier: '青銅 III', rankPoints: 0, duelWins: 0, duelTotal: 0, abyssBossCooldownUntil: 0 };
    window.userData.chatPrefs = { mutedChats: [], pinnedChats: [], manualUnreadChats: [], deletedChats: [] };
    window.userData.membership = { tier: 'free', tierPriceNtd: 0, startedAt: 0, expiresAt: 0, billingCycle: 'monthly', totalDonatedNtd: 0, autoDowngradedAt: 0 };
    window.userData.aiUsage = null;
    window.userData.coinBoost = { trialTier: 'free', trialExpiresAt: 0, credits: { def_fill: 0, article_gen: 0, vision_ocr: 0, fast_refine: 0 } };
    window.userData.membershipHistory = [];
    window.userData.purchasedDeckIds = [];
    window.userData.purchasedDecks = [];
    if (typeof ensureUserProfileDefaults === 'function') ensureUserProfileDefaults();
    if (typeof checkAdminPermissions === 'function') checkAdminPermissions();
    if (typeof renderBlockedUsersSettingsList === 'function') renderBlockedUsersSettingsList();
    if (typeof LZHEntitlements !== 'undefined' && typeof LZHEntitlements.notifyStateChange === 'function') {
      LZHEntitlements.notifyStateChange('auth_signed_out');
    }

    if (emailEl) {
      emailEl.setAttribute('data-i18n', 'guestMode');
      emailEl.innerText = (typeof t === 'function') ? t('guestMode') : "訪客模式";
    }
    if (subtextEl) {
      subtextEl.setAttribute('data-i18n', 'notLinkedGoogle');
      subtextEl.innerText = (typeof t === 'function') ? t('notLinkedGoogle') : "目前未連結 Google 帳號";
    }

    const guestAvatar = "https://api.dicebear.com/7.x/bottts/svg?seed=user";
    if (avatarEl) applyAvatarImgWithFallback(avatarEl, guestAvatar, guestAvatar);
    if (navAvatarEl) applyAvatarImgWithFallback(navAvatarEl, guestAvatar, guestAvatar);
    if (typeof applyNavAvatarFrame === 'function') applyNavAvatarFrame();
    if (loggedOutEl) loggedOutEl.style.display = 'block';
    if (loggedInEl) loggedInEl.style.display = 'none';
  }

  try {
    if (typeof setAppLoaderProgress === 'function') setAppLoaderProgress(60, '同步雲端字庫與設定...');
    if (typeof loadStorage === 'function') {
      await withAuthTimeout(loadStorage(), 10000, 'authInitialLoadStorage').catch(() => {});
    }

    // v15.2：登入完成後執行訪客資料繼承／獨立合併或新手 100 單字自動發放
    if (typeof window !== 'undefined' && window.LZHStarterAndHandover) {
      if (user) {
        await window.LZHStarterAndHandover.handlePostLoginHandover(user, { wasBrandNewAccount }).catch((e) => {
          console.warn('[LZHStarterAndHandover] 登入交接失敗:', e);
        });
      } else {
        const liveTos = localStorage.getItem('lzhcard_tos_accepted') === 'true';
        const liveGuest = localStorage.getItem('lzhcard_guest_mode') === 'true';
        if (liveTos && liveGuest) {
          await window.LZHStarterAndHandover.ensureStarter100ForCurrentScope({ isBrandNewAccount: false, silent: true }).catch(() => {});
        }
      }
    }

    // 統一更新歡迎彈窗顯示狀態（使用最新即時狀態，杜絕舊閉包錯亂）
    const isDesktopShellNow = (typeof window !== 'undefined' && typeof window.isDesktopWidgetClient === 'function')
      ? window.isDesktopWidgetClient()
      : (new URLSearchParams(window?.location?.search || '').get('widget') === 'desktop');
    if (!isDesktopShellNow) {
      if (typeof applyLanguageUI === 'function') applyLanguageUI();
      if (typeof updatePlatformComplianceUI === 'function') updatePlatformComplianceUI();
      const liveTosNow = localStorage.getItem('lzhcard_tos_accepted') === 'true';
      const liveGuestNow = localStorage.getItem('lzhcard_guest_mode') === 'true';
      if (user || (liveGuestNow && liveTosNow)) {
        dismissWelcomeModalOnAuthSuccess();
        if (user) {
          recordRecentAccount(user);
          if (typeof syncSettingsUI === 'function') syncSettingsUI();
        }
      } else if (!_isSwitchingAccount && typeof openWelcomeModal === 'function') {
        openWelcomeModal();
      }
    }

    if (typeof setAppLoaderProgress === 'function') setAppLoaderProgress(85, '載入畫面與權限中...');
    if (typeof updateUI === 'function') updateUI();
    if (typeof renderStore === 'function') renderStore();
    if (typeof updateUserCoinsUI === 'function') updateUserCoinsUI();
    if (typeof checkAdminPermissions === 'function') checkAdminPermissions();
    if (typeof updateUnreadBadgeUI === 'function') updateUnreadBadgeUI();
    if (typeof syncMyPublicProfile === 'function') syncMyPublicProfile(true);
    if (typeof renderProfileSection === 'function') renderProfileSection();
    if (typeof GameEngine !== 'undefined' && typeof GameEngine.renderHomePortal === 'function') {
      GameEngine.renderHomePortal();
    }
    if (user && !user.isAnonymous && typeof MembershipEngine !== 'undefined' && typeof MembershipEngine.recoverPendingPlayPurchases === 'function') {
      MembershipEngine.recoverPendingPlayPurchases({ silent: true }).catch(() => {});
    }
  } finally {
    window.__authInitialLoadDone = true;
    window.__appReadyToHideLoader = true;
    if (typeof hideAppLoader === 'function') hideAppLoader();
  }

  const isDesktopWidget = (typeof window !== 'undefined' && typeof window.isDesktopWidgetClient === 'function')
    ? window.isDesktopWidgetClient()
    : (Boolean(window?.LZHDesktopWidget?.isElectron) || new URLSearchParams(window?.location?.search || '').get('widget') === 'desktop');

  if (isDesktopWidget) return;

  const isTosAccepted = localStorage.getItem('lzhcard_tos_accepted') === 'true';
  const isCompleted = (typeof hasSeenOnboardingSetup === 'function')
    ? hasSeenOnboardingSetup()
    : (localStorage.getItem('lzhcard_onboarding_completed') === 'true');
  const isV2Done = (typeof hasSeenOnboardingTour === 'function')
    ? hasSeenOnboardingTour()
    : (localStorage.getItem('lzhcard_onboarding_v2_done') === 'true');

  if (isTosAccepted && !isCompleted && typeof startOnboardingFlow === 'function') {
    setTimeout(() => {
      startOnboardingFlow();
    }, 200);
  } else if (isTosAccepted && !isV2Done && typeof OnboardingTour !== 'undefined' && typeof OnboardingTour.start === 'function') {
    setTimeout(() => {
      OnboardingTour.start();
    }, 200);
  } else if (typeof StartupDeepLinkQueue !== 'undefined' && typeof StartupDeepLinkQueue.processWhenReady === 'function') {
    StartupDeepLinkQueue.processWhenReady();
  } else if (typeof MultiplayerEngine !== 'undefined' && typeof MultiplayerEngine.checkUrlDuelInvite === 'function') {
    MultiplayerEngine.checkUrlDuelInvite();
  }
});
} else if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    window.__appReadyToHideLoader = true;
    if (typeof hideAppLoader === 'function') {
      hideAppLoader();
    }
    if (typeof updateOfflineBannerUI === 'function') {
      updateOfflineBannerUI();
    }
  });
}

// ==========================================
// 🔒 條款同意與新手引導流程控制 (welcomeModal)
// ==========================================

function toggleAuthButtons() {
  const checkbox = document.getElementById('tosCheckbox');
  const googleBtn = document.getElementById('welcomeGoogleBtn');
  const appleBtn = document.getElementById('welcomeAppleBtn');
  const guestBtn = document.getElementById('welcomeGuestBtn');

  const isChecked = checkbox ? checkbox.checked : false;

  if (googleBtn) {
    googleBtn.disabled = !isChecked;
    if (isChecked) {
      googleBtn.className = "w-full min-h-[44px] py-3 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-xs";
    } else {
      googleBtn.className = "w-full min-h-[44px] py-3 bg-slate-200 dark:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-not-allowed";
    }
  }

  if (appleBtn) {
    appleBtn.disabled = !isChecked;
    const isHidden = appleBtn.classList.contains('hidden');
    if (isChecked) {
      appleBtn.className = `${isHidden ? 'hidden ' : ''}w-full min-h-[44px] py-3 bg-slate-900 hover:bg-black text-white border border-slate-800 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-xs`;
    } else {
      appleBtn.className = `${isHidden ? 'hidden ' : ''}w-full min-h-[44px] py-3 bg-slate-200 dark:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-not-allowed`;
    }
  }

  if (guestBtn) {
    guestBtn.disabled = !isChecked;
    if (isChecked) {
      guestBtn.className = "w-full min-h-[44px] py-3 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-pointer shadow-xs";
    } else {
      guestBtn.className = "w-full min-h-[44px] py-3 bg-slate-200 dark:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition cursor-not-allowed";
    }
  }
}

// 條款登入按鈕與歡迎彈窗流程統一由 js/settings.js 管理，此處不再重複宣告避免覆寫競態。

// ==========================================
// 🗑️ 永久註銷帳號與高安全性防呆機制
// ==========================================

function isDeleteAccountKeywordValid(rawText) {
  const val = String(rawText || '').trim();
  if (!val) return false;
  return val === '註銷帳號' || val.toUpperCase() === 'DELETE' || val === 'アカウント削除';
}

function validateDeleteAccountInput() {
  const input = document.getElementById('deleteAccountConfirmInput');
  const btn = document.getElementById('confirmDeleteAccountBtn');
  if (!input || !btn) return false;

  const isValid = isDeleteAccountKeywordValid(input.value);
  btn.disabled = !isValid;
  if (isValid) {
    btn.className = "flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold rounded-xl shadow-sm transition cursor-pointer flex items-center justify-center gap-1.5";
  } else {
    btn.className = "flex-1 py-2.5 bg-slate-200 dark:bg-slate-700 text-slate-400 text-xs font-extrabold rounded-xl transition cursor-not-allowed flex items-center justify-center gap-1.5";
  }
  return isValid;
}

function openDeleteAccountModal() {
  const user = auth && auth.currentUser ? auth.currentUser : null;
  if (!user) {
    if (typeof showToast === 'function') {
      const msg = (typeof t === 'function' && t('toastGuestCannotDeleteAccount') !== 'toastGuestCannotDeleteAccount')
        ? t('toastGuestCannotDeleteAccount')
        : '訪客模式未連結雲端帳號，無需進行註銷！';
      showToast(msg, 'warning');
    }
    return false;
  }

  const modal = document.getElementById('deleteAccountModal');
  const input = document.getElementById('deleteAccountConfirmInput');
  const emailHint = document.getElementById('deleteAccountUserEmail');
  if (input) input.value = '';
  if (emailHint) emailHint.textContent = user.email || user.uid;

  validateDeleteAccountInput();

  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
  return true;
}

function closeDeleteAccountModal() {
  const modal = document.getElementById('deleteAccountModal');
  const input = document.getElementById('deleteAccountConfirmInput');
  if (input) input.value = '';
  validateDeleteAccountInput();
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

async function reauthenticateCurrentUser(user) {
  if (!user) throw new Error('找不到目前登入使用者');
  const providerIds = Array.isArray(user.providerData) ? user.providerData.map(p => p.providerId) : [];

  if (providerIds.includes('google.com')) {
    if (isNativeApp()) {
      const capPlugins = window.Capacitor?.Plugins || {};
      if (capPlugins.FirebaseAuthentication && typeof capPlugins.FirebaseAuthentication.signInWithGoogle === 'function') {
        const nativeRes = await capPlugins.FirebaseAuthentication.signInWithGoogle();
        const idToken = nativeRes?.credential?.idToken || nativeRes?.idToken;
        if (!idToken) throw new Error('無法取得原生 Google 驗證憑證');
        const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
        return await user.reauthenticateWithCredential(credential);
      }
      if (capPlugins.GoogleAuth && typeof capPlugins.GoogleAuth.signIn === 'function') {
        const googleUser = await capPlugins.GoogleAuth.signIn();
        const idToken = googleUser?.authentication?.idToken || googleUser?.idToken;
        if (!idToken) throw new Error('無法取得 GoogleAuth 驗證憑證');
        const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
        return await user.reauthenticateWithCredential(credential);
      }
      throw new Error('原生環境需透過 Google 外掛重新驗證登入');
    }

    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return await user.reauthenticateWithPopup(provider);
  }

  if (providerIds.includes('apple.com')) {
    if (isNativeApp()) {
      const capPlugins = window.Capacitor?.Plugins || {};
      if (capPlugins.FirebaseAuthentication && typeof capPlugins.FirebaseAuthentication.signInWithApple === 'function') {
        const nativeRes = await capPlugins.FirebaseAuthentication.signInWithApple();
        const idToken = nativeRes?.credential?.idToken || nativeRes?.idToken;
        const rawNonce = nativeRes?.credential?.rawNonce || nativeRes?.credential?.nonce || undefined;
        if (!idToken) throw new Error('無法取得原生 Apple 驗證憑證');
        const provider = new firebase.auth.OAuthProvider('apple.com');
        const credential = rawNonce
          ? provider.credential({ idToken, rawNonce })
          : provider.credential({ idToken });
        return await user.reauthenticateWithCredential(credential);
      }
      throw new Error('原生環境需透過 Apple 登入外掛重新驗證');
    }
    const provider = new firebase.auth.OAuthProvider('apple.com');
    provider.addScope('email');
    provider.addScope('name');
    return await user.reauthenticateWithPopup(provider);
  }

  const err = new Error('為確保帳號安全，請先登出並重新登入後再執行永久註銷帳號。');
  err.code = 'auth/requires-recent-login';
  throw err;
}

async function deleteFirestoreUserAndSubcollections(uid) {
  if (!uid || typeof db === 'undefined' || !db) return;
  const userRef = db.collection('users').doc(uid);
  const chunksRef = userRef.collection('deckChunks');

  // 1. 先刪除所有 deckChunks 分片文件（每批最多 450 筆）
  try {
    const chunksSnap = await chunksRef.get();
    if (chunksSnap && !chunksSnap.empty) {
      const docs = chunksSnap.docs || [];
      for (let i = 0; i < docs.length; i += 450) {
        const batch = db.batch();
        docs.slice(i, i + 450).forEach(docSnap => batch.delete(docSnap.ref));
        await batch.commit();
      }
    }
  } catch (chunkErr) {
    console.warn('刪除使用者字庫分片失敗：', chunkErr);
  }

  // 2. 刪除公開檔案與使用者主文件
  await db.collection('publicProfiles').doc(uid).delete().catch(err => {
    console.warn('刪除 publicProfiles 文件失敗：', err);
  });
  await userRef.delete();
}

async function deleteRtdbUserRecords(uid) {
  if (!uid || typeof firebase === 'undefined' || !firebase.database) return;
  const rtdb = firebase.database();

  try {
    await rtdb.ref(`status/${uid}`).onDisconnect().cancel().catch(() => {});
  } catch (e) {}

  await rtdb.ref(`status/${uid}`).remove().catch(() => {});
  await rtdb.ref(`users/${uid}`).remove().catch(() => {});

  // 清理相關的好友申請紀錄
  try {
    const reqSnap = await rtdb.ref('friendRequests').once('value');
    const reqData = reqSnap.val() || {};
    const deletions = [];
    Object.keys(reqData).forEach(reqId => {
      const req = reqData[reqId];
      if (req && (req.fromUid === uid || req.toUid === uid)) {
        deletions.push(rtdb.ref(`friendRequests/${reqId}`).remove().catch(() => {}));
      }
    });
    if (deletions.length > 0) await Promise.all(deletions);
  } catch (e) {}
}

/**
 * 🧨 執行永久註銷帳號（嚴格順序：前置近期登入驗證 -> 1.刪除雲端資料庫 -> 2.清空本地儲存 -> 3.刪除 Auth 帳號）
 */
async function handlePermanentAccountDeletion() {
  const user = auth && auth.currentUser ? auth.currentUser : null;
  if (!user) {
    if (typeof showToast === 'function') showToast('目前尚未登入任何帳號！', 'warning');
    closeDeleteAccountModal();
    return false;
  }

  const input = document.getElementById('deleteAccountConfirmInput');
  if (input && !isDeleteAccountKeywordValid(input.value)) {
    if (typeof showToast === 'function') {
      showToast('請先正確輸入確認文字「註銷帳號」！', 'warning');
    }
    return false;
  }

  const btn = document.getElementById('confirmDeleteAccountBtn');
  const origBtnHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i><span>正在永久註銷...</span>`;
  }

  const uid = user.uid;

  try {
    // 預檢：若上次登入時間超過 4.5 分鐘且為 Google 或 Apple 登入，先行完成重新驗證再動手刪資料，避免刪除到一半因 requires-recent-login 中斷
    const lastSignInMs = user.metadata?.lastSignInTime ? Date.parse(user.metadata.lastSignInTime) : 0;
    const providerIds = Array.isArray(user.providerData) ? user.providerData.map(p => p.providerId) : [];
    if (lastSignInMs > 0 && (Date.now() - lastSignInMs) > 270000 && (providerIds.includes('google.com') || providerIds.includes('apple.com'))) {
      if (typeof showToast === 'function') {
        showToast('為確保帳號安全，請先完成帳號重新驗證...', 'info');
      }
      await reauthenticateCurrentUser(user);
    }

    // 步驟 0：中止所有延遲寫回排程，防止刪除後又寫回殘留資料
    if (typeof StorageEngine !== 'undefined' && typeof StorageEngine.cancelPendingSync === 'function') {
      StorageEngine.cancelPendingSync();
    }

    // 步驟 1：先於仍保有登入權限時刪除雲端資料庫 (Firestore + RTDB)
    await deleteFirestoreUserAndSubcollections(uid);
    await deleteRtdbUserRecords(uid);
    if (typeof detachChatRealtimeListeners === 'function') {
      detachChatRealtimeListeners();
    }

    // 步驟 2：清空所有與該 uid 關聯的 LocalIDB 與 localStorage 資料
    if (typeof StorageEngine !== 'undefined' && typeof StorageEngine.clearUserLocalData === 'function') {
      await StorageEngine.clearUserLocalData(uid);
    }

    if (typeof window !== 'undefined') {
      window.userData = {
        uid: '',
        email: '',
        photoURL: '',
        nickname: '',
        username: '訪客玩家',
        role: 'user',
        coins: 0,
        friends: [],
        bio: '',
        cosmetics: { frame: 'default', banner: 'default', title: 'newcomer', unlockedFrames: [], unlockedBanners: [], unlockedTitles: [] },
        privacy: { isStatsPublic: true },
        progression: { xp: 0, level: 1, streakDays: 0, rankTier: '青銅 III', rankPoints: 0, duelWins: 0, duelTotal: 0 }
      };
      if (typeof resetStudySessionState === 'function') resetStudySessionState();
    }

    // 步驟 3：最後呼叫 Firebase Auth 刪除使用者帳號
    try {
      await user.delete();
    } catch (authErr) {
      if (authErr && authErr.code === 'auth/requires-recent-login') {
        if (typeof showToast === 'function') {
          showToast('偵測到需要重新驗證登入身分以完成帳號刪除...', 'warning');
        }
        await reauthenticateCurrentUser(user);
        await user.delete();
      } else {
        throw authErr;
      }
    }

    closeDeleteAccountModal();
    if (typeof closeSettingsDrawer === 'function') closeSettingsDrawer();
    if (typeof syncSettingsUI === 'function') syncSettingsUI();
    if (typeof updateUI === 'function') updateUI();
    if (typeof renderProfileSection === 'function') renderProfileSection();
    if (typeof openWelcomeModal === 'function') openWelcomeModal();

    if (typeof showToast === 'function') {
      const doneMsg = (typeof t === 'function' && t('toastAccountDeletedSuccess') !== 'toastAccountDeletedSuccess')
        ? t('toastAccountDeletedSuccess')
        : '✅ 您的帳號與所有雲端及本機資料已永久註銷。';
      showToast(doneMsg, 'success');
    }
    return true;
  } catch (err) {
    console.error('永久註銷帳號失敗：', err);
    if (err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request')) {
      if (typeof showToast === 'function') showToast('已取消身分驗證，帳號註銷流程已中止。', 'info');
    } else if (err && err.code === 'auth/requires-recent-login') {
      if (typeof showToast === 'function') showToast('基於安全考量，請登出後重新登入一次再執行永久註銷帳號。', 'warning');
    } else {
      if (typeof showToast === 'function') showToast('註銷帳號失敗：' + (err?.message || '未知錯誤'), 'error');
    }
    return false;
  } finally {
    if (btn) {
      btn.innerHTML = origBtnHtml;
      validateDeleteAccountInput();
    }
  }
}

if (typeof window !== 'undefined') {
  window.isDeleteAccountKeywordValid = isDeleteAccountKeywordValid;
  window.validateDeleteAccountInput = validateDeleteAccountInput;
  window.openDeleteAccountModal = openDeleteAccountModal;
  window.closeDeleteAccountModal = closeDeleteAccountModal;
  window.handlePermanentAccountDeletion = handlePermanentAccountDeletion;
}

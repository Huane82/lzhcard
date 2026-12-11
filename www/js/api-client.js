/**
 * LZHCard - 第一方自建伺服器統一 API 與即時連線用戶端 (js/api-client.js)
 * - 預設連線至 Tailscale Funnel HTTPS 端點（未來購買正式網域時僅需更新 DEFAULT_API_BASE）
 * - 支援第一方 JWT + Refresh Token 自動輪換（Single-Flight 防併發重覆換發）
 * - 過渡期間無縫相容 Firebase ID Token，並可透過 /v1/auth/exchange-firebase 靜默換發第一方憑證
 * - 內建 WebSocket (/v1/ws) 與 Electron SSE (/v1/realtime/events) 雙軌即時連線與斷線自動重連
 */
(function (global) {
  'use strict';

  const PROD_API_BASE = 'https://lzhcard-server.tailee5605.ts.net';
  const STAGING_API_BASE = 'https://lzhcard-server.tailee5605.ts.net:8443';
  const PROD_WEB_ORIGIN = 'https://flashcards-5f514.web.app';
  const STAGING_WEB_ORIGIN = 'https://flashcards-5f514--staging-wbsphgxf.web.app';
  const TRUSTED_PROD_ORIGIN_RE = /^https:\/\/flashcards-5f514\.(?:web\.app|firebaseapp\.com)$/i;
  const DEFAULT_API_BASE = PROD_API_BASE;
  const STORAGE_KEYS = {
    BASE_OVERRIDE: 'lzh_api_base_override',
    ENV_MODE: 'lzh_env_mode',
    PROD_ORIGIN_RETURN: 'lzh_prod_origin_return',
    ACCESS_TOKEN: 'lzh_access_token_v1',
    REFRESH_TOKEN: 'lzh_refresh_token_v1',
    USER_CACHE: 'lzh_user_cache_v1',
    DEVICE_ID: 'lzh_device_id_v1'
  };

  function rememberTrustedProdOrigin(candidate) {
    try {
      const clean = String(candidate || '').trim().replace(/\/+$/, '');
      if (clean && TRUSTED_PROD_ORIGIN_RE.test(clean)) {
        localStorage.setItem(STORAGE_KEYS.PROD_ORIGIN_RETURN, clean);
        return clean;
      }
    } catch (_) {}
    return '';
  }

  function getSavedProdOrigin() {
    try {
      const qs = new URLSearchParams(global.location ? global.location.search : '');
      const fromQs = rememberTrustedProdOrigin(qs.get('prod_origin'));
      if (fromQs) return fromQs;
      const saved = String(localStorage.getItem(STORAGE_KEYS.PROD_ORIGIN_RETURN) || '').trim();
      if (saved && TRUSTED_PROD_ORIGIN_RE.test(saved)) return saved;
    } catch (_) {}
    return PROD_WEB_ORIGIN;
  }

  function isHostedWebDeployment() {
    try {
      if (!global.location) return false;
      const proto = String(global.location.protocol || '').toLowerCase();
      const host = String(global.location.hostname || '').toLowerCase();
      if (proto !== 'https:') return false;
      if (host === 'localhost' || host === '127.0.0.1') return false;
      if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent || '')) return false;
      if (global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function' && global.Capacitor.isNativePlatform()) return false;
      return /^flashcards-5f514(?:--[a-z0-9-]+)?\.(?:web\.app|firebaseapp\.com)$/i.test(host);
    } catch (_) {
      return false;
    }
  }

  function isEmbeddedFrame() {
    try {
      return Boolean(global.self && global.top && global.self !== global.top);
    } catch (_) {
      return true;
    }
  }

  function detectEnvironment() {
    try {
      const qs = new URLSearchParams(global.location ? global.location.search : '');
      rememberTrustedProdOrigin(qs.get('prod_origin'));
      const envParam = String(qs.get('env') || '').toLowerCase();
      const host = String(global.location ? global.location.hostname : '').toLowerCase();
      const port = String(global.location ? global.location.port : '');
      if (envParam === 'staging' || envParam === 'test') {
        localStorage.setItem(STORAGE_KEYS.ENV_MODE, 'staging');
        return 'staging';
      }
      if (envParam === 'prod' || envParam === 'production') {
        localStorage.removeItem(STORAGE_KEYS.ENV_MODE);
        if (!host.includes('--staging') && !host.includes('staging.')) {
          return 'prod';
        }
        return 'prod';
      }
      if (host.includes('--staging') || host.includes('staging.') || port === '8443' || port === '3001') {
        return 'staging';
      }
      if (localStorage.getItem(STORAGE_KEYS.ENV_MODE) === 'staging') {
        return 'staging';
      }
    } catch (_) {}
    return 'prod';
  }

  function isSandboxSession() {
    try {
      if (detectEnvironment() === 'staging') return true;
      if (isEmbeddedFrame()) return true;
      const qs = new URLSearchParams(global.location ? global.location.search : '');
      if (qs.get('sandbox') === '1' || qs.get('testSession') === '1' || qs.get('test_session') === '1') {
        return true;
      }
      if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent || '')) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function getSessionMode() {
    return isSandboxSession() ? 'sandbox' : 'primary';
  }

  function setEnvironment(mode) {
    try {
      if (mode === 'staging' || mode === 'test') {
        localStorage.setItem(STORAGE_KEYS.ENV_MODE, 'staging');
      } else {
        localStorage.removeItem(STORAGE_KEYS.ENV_MODE);
      }
      global.LZH_ENV = detectEnvironment();
      global.LZH_API_BASE = getBaseUrl();
    } catch (_) {}
  }

  function switchEnvironment(mode) {
    const target = (mode === 'staging' || mode === 'test') ? 'staging' : 'prod';
    setEnvironment(target);
    try {
      if (!global.location) return;
      if (isHostedWebDeployment()) {
        if (target === 'staging') {
          const curOrigin = String(global.location.origin || '').replace(/\/+$/, '');
          const returnOrigin = TRUSTED_PROD_ORIGIN_RE.test(curOrigin) ? curOrigin : getSavedProdOrigin();
          rememberTrustedProdOrigin(returnOrigin);
          const nextUrl = new URL(STAGING_WEB_ORIGIN + '/');
          nextUrl.searchParams.set('env', 'staging');
          if (returnOrigin) nextUrl.searchParams.set('prod_origin', returnOrigin);
          global.location.assign(nextUrl.toString());
          return;
        }
        const prodOrigin = getSavedProdOrigin();
        const nextUrl = new URL(prodOrigin + '/');
        nextUrl.searchParams.set('env', 'prod');
        global.location.assign(nextUrl.toString());
        return;
      }
      const localUrl = new URL(global.location.href);
      localUrl.searchParams.set('env', target);
      if (target === 'prod') {
        localUrl.searchParams.delete('prod_origin');
      }
      global.location.assign(localUrl.toString());
    } catch (_) {
      try {
        global.location.href = target === 'staging'
          ? `${STAGING_WEB_ORIGIN}/?env=staging`
          : `${PROD_WEB_ORIGIN}/?env=prod`;
      } catch (__) {}
    }
  }

  // 若剛從測試服切回正式服主網域 (?env=prod)，初始化完成後靜默清理網址列多餘參數
  try {
    if (global.location && global.history && typeof global.history.replaceState === 'function') {
      const qsInit = new URLSearchParams(global.location.search);
      const envInit = String(qsInit.get('env') || '').toLowerCase();
      const hostInit = String(global.location.hostname || '').toLowerCase();
      if ((envInit === 'prod' || envInit === 'production') && !hostInit.includes('--staging') && !hostInit.includes('staging.')) {
        localStorage.removeItem(STORAGE_KEYS.ENV_MODE);
        qsInit.delete('env');
        qsInit.delete('prod_origin');
        const cleaned = global.location.pathname + (qsInit.toString() ? `?${qsInit.toString()}` : '') + global.location.hash;
        global.history.replaceState(null, '', cleaned);
      }
    }
  } catch (_) {}

  function getBaseUrl() {
    try {
      const override = localStorage.getItem(STORAGE_KEYS.BASE_OVERRIDE);
      if (override && /^https?:\/\//i.test(override.trim())) {
        return override.trim().replace(/\/+$/, '');
      }
    } catch (_) {}
    return detectEnvironment() === 'staging' ? STAGING_API_BASE : PROD_API_BASE;
  }

  function getBannerLang() {
    try {
      const raw = (typeof global.getCurrentLanguage === 'function' ? global.getCurrentLanguage() : '')
        || localStorage.getItem('lzhcard_native_lang')
        || localStorage.getItem('user_native_lang')
        || localStorage.getItem('lzhcard_ui_lang')
        || (typeof navigator !== 'undefined' ? navigator.language : '')
        || 'zh-TW';
      const low = String(raw || '').toLowerCase();
      if (low.startsWith('ja')) return 'ja';
      if (low.startsWith('en') || !low.startsWith('zh')) return 'en';
    } catch (_) {}
    return 'zh-TW';
  }

  const BANNER_SVG_FLASK = '<svg class="lzh-stg-ico" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6"/><path d="M10 3v6.5L4.5 19a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9.5V3"/><path d="M7.5 14h9"/></svg>';
  const BANNER_SVG_ARROW = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';

  function renderStagingBannerContent(bar) {
    if (!bar) return;
    const lang = getBannerLang();
    const embedded = isEmbeddedFrame();
    const labels = lang === 'en'
      ? {
          badge: embedded ? 'Staging Sandbox' : 'Staging Preview',
          desc: embedded ? 'Isolated test session · No kick-out' : 'Isolated from production data',
          action: 'Switch to Production'
        }
      : (lang === 'ja'
        ? {
            badge: embedded ? 'テストサンドボックス' : 'テスト環境（Staging）',
            desc: embedded ? '独立テスト接続・同時ログイン保護' : '本番データと完全分離',
            action: '本番環境へ戻る'
          }
        : {
            badge: embedded ? '測試沙盒模式' : '測試服（Staging）',
            desc: embedded ? '隔離測試連線・不影響正式裝置登入' : '資料與正式服完全隔離',
            action: '切回正式服'
          });

    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', labels.badge);
    bar.innerHTML = embedded
      ? `<div class="lzh-stg-inner"><span class="lzh-stg-label">${BANNER_SVG_FLASK}<strong>${labels.badge}</strong><span class="lzh-stg-sep">·</span><span>${labels.desc}</span></span></div>`
      : `<div class="lzh-stg-inner" data-lzh-switch-prod="1"><span class="lzh-stg-label">${BANNER_SVG_FLASK}<strong>${labels.badge}</strong><span class="lzh-stg-desc">${labels.desc}</span></span><button type="button" id="lzhSwitchToProdBtn" data-lzh-switch-prod="1" class="lzh-stg-switch-btn"><span>${labels.action}</span>${BANNER_SVG_ARROW}</button></div>`;

    if (!embedded) {
      bar.style.cursor = 'pointer';
      bar.onclick = (ev) => {
        if (ev) {
          ev.preventDefault();
          ev.stopPropagation();
        }
        switchEnvironment('prod');
      };
    } else {
      bar.style.cursor = 'default';
      bar.onclick = null;
    }
  }

  function mountStagingBannerIfNeeded() {
    if (detectEnvironment() !== 'staging' || typeof document === 'undefined' || !document.body) return;
    let bar = document.getElementById('lzhStagingBanner');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'lzhStagingBanner';
      document.body.insertBefore(bar, document.body.firstChild);
    }
    renderStagingBannerContent(bar);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountStagingBannerIfNeeded);
    else mountStagingBannerIfNeeded();
  }
  if (typeof global.addEventListener === 'function') {
    global.addEventListener('lzh:language-changed', mountStagingBannerIfNeeded);
  }
  global.LZH_ENV = detectEnvironment();

  function setBaseUrlOverride(url) {
    try {
      if (!url) {
        localStorage.removeItem(STORAGE_KEYS.BASE_OVERRIDE);
      } else {
        localStorage.setItem(STORAGE_KEYS.BASE_OVERRIDE, String(url).trim().replace(/\/+$/, ''));
      }
      global.LZH_API_BASE = getBaseUrl();
    } catch (_) {}
  }

  function getPlatform() {
    try {
      if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent || '')) {
        return 'electron';
      }
      if (global.Capacitor && typeof global.Capacitor.getPlatform === 'function') {
        const p = String(global.Capacitor.getPlatform() || '').toLowerCase();
        if (p === 'android' || p === 'ios') return p;
      }
      if (typeof navigator !== 'undefined') {
        const ua = navigator.userAgent || '';
        if (/Android/i.test(ua) && global.location && (global.location.protocol === 'capacitor:' || global.location.protocol === 'https:')) {
          if (global.Capacitor && global.Capacitor.isNativePlatform && global.Capacitor.isNativePlatform()) {
            return 'android';
          }
        }
        if (/iPhone|iPad|iPod/i.test(ua) && global.location && global.location.protocol === 'capacitor:') {
          return 'ios';
        }
      }
    } catch (_) {}
    return 'web';
  }

  function getDeviceId() {
    try {
      let id = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
      if (!id) {
        const rand = (global.crypto && typeof global.crypto.randomUUID === 'function')
          ? global.crypto.randomUUID()
          : ('dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10));
        id = rand;
        localStorage.setItem(STORAGE_KEYS.DEVICE_ID, id);
      }
      return id;
    } catch (_) {
      return 'ephemeral-device';
    }
  }

  function getStoredAccessToken() {
    try {
      return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || '';
    } catch (_) {
      return '';
    }
  }

  function getStoredRefreshToken() {
    try {
      return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN) || '';
    } catch (_) {
      return '';
    }
  }

  function setTokens(accessToken, refreshToken, userObj) {
    try {
      if (accessToken) localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
      if (refreshToken) localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
      if (userObj) localStorage.setItem(STORAGE_KEYS.USER_CACHE, JSON.stringify(userObj));
    } catch (_) {}
  }

  function clearTokens() {
    try {
      localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_CACHE);
    } catch (_) {}
  }

  function getCachedUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.USER_CACHE);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  let _refreshInFlight = null;

  async function refreshTokens() {
    if (_refreshInFlight) return _refreshInFlight;
    const rt = getStoredRefreshToken();
    if (!rt) return null;

    _refreshInFlight = (async () => {
      try {
        const res = await fetch(`${getBaseUrl()}/v1/auth/refresh`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-LZH-Platform': getPlatform(),
            'X-LZH-Device-Id': getDeviceId(),
            'X-LZH-Session-Mode': getSessionMode()
          },
          body: JSON.stringify({
            refreshToken: rt,
            platform: getPlatform(),
            deviceId: getDeviceId(),
            sessionMode: getSessionMode()
          })
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            clearTokens();
          }
          return null;
        }
        const data = await res.json();
        if (data && data.accessToken) {
          setTokens(data.accessToken, data.refreshToken || rt, data.user || null);
          return data.accessToken;
        }
        return null;
      } catch (_) {
        return null;
      } finally {
        _refreshInFlight = null;
      }
    })();

    return _refreshInFlight;
  }

  async function getAuthToken(options) {
    const opts = options || {};
    const stored = getStoredAccessToken();
    if (stored && !opts.forceFirebase) return stored;

    // 過渡期：若尚未有第一方 JWT，嘗試取得 Firebase ID Token
    try {
      if (global.auth && global.auth.currentUser && typeof global.auth.currentUser.getIdToken === 'function') {
        const fbToken = await global.auth.currentUser.getIdToken(Boolean(opts.forceRefresh));
        if (fbToken) return fbToken;
      }
    } catch (_) {}
    return '';
  }

  async function request(path, options) {
    const opts = options || {};
    const method = (opts.method || 'GET').toUpperCase();
    const url = /^https?:\/\//i.test(path) ? path : `${getBaseUrl()}${path.startsWith('/') ? '' : '/'}${path}`;
    const skipAuth = Boolean(opts.skipAuth);

    const buildHeaders = async (overrideToken) => {
      const headers = Object.assign(
        {
          'X-LZH-Platform': getPlatform(),
          'X-LZH-Device-Id': getDeviceId(),
          'X-LZH-Session-Mode': getSessionMode()
        },
        opts.headers || {}
      );
      if (opts.body !== undefined && !(opts.body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      if (!skipAuth) {
        const tok = overrideToken || (await getAuthToken());
        if (tok && !headers.Authorization) {
          headers.Authorization = `Bearer ${tok}`;
        }
      }
      return headers;
    };

    const serializeBody = () => {
      if (opts.body === undefined || opts.body === null) return undefined;
      if (opts.body instanceof FormData || typeof opts.body === 'string') return opts.body;
      return JSON.stringify(opts.body);
    };

    let res = await fetch(url, {
      method,
      headers: await buildHeaders(),
      body: serializeBody(),
      signal: opts.signal
    });

    // 401 時若持有第一方 Refresh Token，靜默輪換一次並重試
    if (res.status === 401 && !skipAuth && !opts._retried && getStoredRefreshToken()) {
      const nextToken = await refreshTokens();
      if (nextToken) {
        res = await fetch(url, {
          method,
          headers: await buildHeaders(nextToken),
          body: serializeBody(),
          signal: opts.signal
        });
      }
    }

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch (_) {
      json = { ok: res.ok, raw: text };
    }

    if (
      res.status === 401 &&
      json &&
      (json.code === 'SESSION_KICKED' ||
        json.errorCode === 'SESSION_KICKED' ||
        json.code === 'SESSION_REPLACED' ||
        json.errorCode === 'SESSION_REPLACED') &&
      !isSandboxSession()
    ) {
      try {
        global.dispatchEvent(new CustomEvent('lzh:session-kicked', { detail: json }));
      } catch (_) {}
    }

    if (!res.ok && opts.throwOnError !== false) {
      const err = new Error((json && (json.error || json.message)) || `HTTP ${res.status}`);
      err.status = res.status;
      err.code = json && (json.code || json.errorCode);
      err.data = json;
      throw err;
    }

    return json;
  }

  // =========================================================================
  // Realtime Client (WebSocket primary + SSE for Electron/fallback)
  // =========================================================================
  class RealtimeClient {
    constructor() {
      this.ws = null;
      this.sse = null;
      this.listeners = new Map();
      this.rooms = new Set();
      this.reconnectAttempts = 0;
      this.reconnectTimer = null;
      this.pingTimer = null;
      this.manualClose = false;
      this.connected = false;
    }

    on(eventName, fn) {
      if (!this.listeners.has(eventName)) this.listeners.set(eventName, new Set());
      this.listeners.get(eventName).add(fn);
      return () => this.off(eventName, fn);
    }

    off(eventName, fn) {
      const set = this.listeners.get(eventName);
      if (set) {
        set.delete(fn);
        if (set.size === 0) this.listeners.delete(eventName);
      }
    }

    emit(eventName, payload, envelope) {
      const set = this.listeners.get(eventName);
      if (set) {
        set.forEach((fn) => {
          try { fn(payload, envelope); } catch (_) {}
        });
      }
      const anySet = this.listeners.get('*');
      if (anySet) {
        anySet.forEach((fn) => {
          try { fn(eventName, payload, envelope); } catch (_) {}
        });
      }
    }

    async connect(opts) {
      this.manualClose = false;
      const preferSse = Boolean(opts && opts.preferSse) || (getPlatform() === 'electron' && Boolean(opts && opts.electronSse));
      const token = await getAuthToken();
      if (!token) return false;

      this.disconnect(true);
      this.manualClose = false;

      if (preferSse && typeof EventSource !== 'undefined') {
        return this._connectSse(token);
      }
      return this._connectWs(token);
    }

    _connectWs(token) {
      const wsBase = getBaseUrl().replace(/^http/i, 'ws');
      const roomsParam = this.rooms.size > 0 ? `&rooms=${encodeURIComponent(Array.from(this.rooms).join(','))}` : '';
      const url = `${wsBase}/v1/ws?token=${encodeURIComponent(token)}${roomsParam}`;

      try {
        const ws = new WebSocket(url);
        this.ws = ws;

        ws.onopen = () => {
          this.connected = true;
          this.reconnectAttempts = 0;
          this._startPing();
          this.emit('client:open', { transport: 'ws' });
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data || '{}'));
            if (msg && msg.event) {
              this.emit(msg.event, msg.payload || {}, msg);
            }
          } catch (_) {}
        };

        ws.onclose = (ev) => {
          this.connected = false;
          this._stopPing();
          this.emit('client:close', { code: ev.code, reason: ev.reason });
          if (!this.manualClose && ev.code !== 4001) {
            this._scheduleReconnect();
          }
        };

        ws.onerror = () => {
          // close handler will handle reconnect
        };
        return true;
      } catch (_) {
        this._scheduleReconnect();
        return false;
      }
    }

    _connectSse(token) {
      const roomsParam = this.rooms.size > 0 ? `&rooms=${encodeURIComponent(Array.from(this.rooms).join(','))}` : '';
      const url = `${getBaseUrl()}/v1/realtime/events?token=${encodeURIComponent(token)}${roomsParam}`;
      try {
        const sse = new EventSource(url);
        this.sse = sse;
        sse.onopen = () => {
          this.connected = true;
          this.reconnectAttempts = 0;
          this.emit('client:open', { transport: 'sse' });
        };
        sse.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data || '{}'));
            if (msg && msg.event) {
              this.emit(msg.event, msg.payload || {}, msg);
            }
          } catch (_) {}
        };
        sse.onerror = () => {
          this.connected = false;
        };
        return true;
      } catch (_) {
        return false;
      }
    }

    subscribe(room) {
      const clean = String(room || '').trim();
      if (!clean) return;
      this.rooms.add(clean);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ action: 'subscribe', room: clean }));
        } catch (_) {}
      }
    }

    unsubscribe(room) {
      const clean = String(room || '').trim();
      if (!clean) return;
      this.rooms.delete(clean);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ action: 'unsubscribe', room: clean }));
        } catch (_) {}
      }
    }

    _startPing() {
      this._stopPing();
      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          try {
            this.ws.send(JSON.stringify({ action: 'ping' }));
          } catch (_) {}
        }
      }, 25000);
    }

    _stopPing() {
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
    }

    _scheduleReconnect() {
      if (this.reconnectTimer || this.manualClose) return;
      const delay = Math.min(30000, 1500 * Math.pow(1.6, Math.min(this.reconnectAttempts, 8)));
      this.reconnectAttempts += 1;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        if (!this.manualClose) {
          void this.connect();
        }
      }, delay);
    }

    disconnect(keepRooms) {
      this.manualClose = true;
      this._stopPing();
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.ws) {
        try { this.ws.close(1000, 'Client disconnect'); } catch (_) {}
        this.ws = null;
      }
      if (this.sse) {
        try { this.sse.close(); } catch (_) {}
        this.sse = null;
      }
      this.connected = false;
      if (!keepRooms) this.rooms.clear();
    }
  }

  const realtime = new RealtimeClient();

  const LzhApi = {
    DEFAULT_API_BASE,
    PROD_WEB_ORIGIN,
    STAGING_WEB_ORIGIN,
    detectEnvironment,
    setEnvironment,
    switchEnvironment,
    isSandboxSession,
    getSessionMode,
    getBaseUrl,
    setBaseUrlOverride,
    getPlatform,
    getDeviceId,
    getStoredAccessToken,
    getStoredRefreshToken,
    getCachedUser,
    setTokens,
    clearTokens,
    getAuthToken,
    refreshTokens,
    request,
    realtime,

    // Auth endpoints
    auth: {
      async register(email, password, nickname) {
        const res = await request('/v1/auth/register', {
          method: 'POST',
          skipAuth: true,
          body: { email, password, nickname, platform: getPlatform(), deviceId: getDeviceId(), sessionMode: getSessionMode() }
        });
        if (res && res.accessToken) setTokens(res.accessToken, res.refreshToken, res.user);
        return res;
      },
      async login(email, password) {
        const res = await request('/v1/auth/login', {
          method: 'POST',
          skipAuth: true,
          body: { email, password, platform: getPlatform(), deviceId: getDeviceId(), sessionMode: getSessionMode() }
        });
        if (res && res.accessToken) setTokens(res.accessToken, res.refreshToken, res.user);
        return res;
      },
      async exchangeFirebase(firebaseIdToken) {
        const res = await request('/v1/auth/exchange-firebase', {
          method: 'POST',
          skipAuth: true,
          headers: { Authorization: `Bearer ${firebaseIdToken}` },
          body: { idToken: firebaseIdToken, platform: getPlatform(), deviceId: getDeviceId(), sessionMode: getSessionMode() }
        });
        if (res && res.accessToken) setTokens(res.accessToken, res.refreshToken, res.user);
        return res;
      },
      async forgotPassword(email) {
        return request('/v1/auth/forgot-password', { method: 'POST', skipAuth: true, body: { email } });
      },
      async resetPassword(token, newPassword) {
        return request('/v1/auth/reset-password', { method: 'POST', skipAuth: true, body: { token, newPassword } });
      },
      async verifyEmail(token) {
        return request('/v1/auth/verify-email', { method: 'POST', skipAuth: true, body: { token } });
      },
      async me() {
        return request('/v1/auth/me');
      },
      async getAiSubToken() {
        return request('/v1/auth/ai-subtoken', { method: 'POST' });
      },
      async logout() {
        const rt = getStoredRefreshToken();
        try {
          await request('/v1/auth/logout', { method: 'POST', body: { refreshToken: rt }, throwOnError: false });
        } finally {
          clearTokens();
          realtime.disconnect();
        }
      },
      async deleteAccount() {
        const res = await request('/v1/auth/account', { method: 'DELETE' });
        clearTokens();
        realtime.disconnect();
        return res;
      }
    },

    sync: {
      beaconUrl() {
        return `${getBaseUrl()}/v1/sync/beacon`;
      },
      pull(sinceMs) {
        const q = sinceMs ? `?since=${encodeURIComponent(sinceMs)}` : '';
        return request(`/v1/sync/state${q}`);
      },
      push(payload) {
        return request('/v1/sync/state', { method: 'POST', body: payload });
      },
      patch(payload) {
        return request('/v1/sync/state', { method: 'PATCH', body: payload });
      },
      patchProfile(payload) {
        return request('/v1/sync/profile', { method: 'PATCH', body: payload });
      }
    },

    social: {
      directory(q, limit) {
        return request(`/v1/social/directory?q=${encodeURIComponent(q || '')}&limit=${limit || 25}`);
      },
      block(targetUserId, unblock) {
        return request('/v1/social/block', { method: 'POST', body: { targetUserId, unblock: Boolean(unblock) } });
      },
      announcements() {
        return request('/v1/announcements', { skipAuth: true });
      },
      postAnnouncement(title, content, priority) {
        return request('/v1/announcements', { method: 'POST', body: { title, content, priority } });
      },
      friends() {
        return request('/v1/social/friends');
      },
      requestFriend(toUserId) {
        return request('/v1/social/friends/request', { method: 'POST', body: { toUserId } });
      },
      respondFriend(requestId, decision) {
        return request('/v1/social/friends/respond', { method: 'POST', body: { requestId, decision } });
      },
      removeFriend(friendKey) {
        return request(`/v1/social/friends/${encodeURIComponent(friendKey)}`, { method: 'DELETE' });
      },
      ackRemovals() {
        return request('/v1/social/friends/removals/ack', { method: 'POST' });
      },
      chats() {
        return request('/v1/chats');
      },
      createGroup(payload) {
        return request('/v1/chats/groups', { method: 'POST', body: payload });
      },
      inviteGroup(threadKey, targetUserId) {
        return request(`/v1/chats/${encodeURIComponent(threadKey)}/invite`, { method: 'POST', body: { targetUserId } });
      },
      respondGroupInvite(inviteId, decision) {
        return request(`/v1/chats/invites/${encodeURIComponent(inviteId)}/respond`, { method: 'POST', body: { decision } });
      },
      messages(threadKey, limit) {
        return request(`/v1/chats/${encodeURIComponent(threadKey)}/messages?limit=${limit || 50}`);
      },
      sendMessage(threadKey, body) {
        return request(`/v1/chats/${encodeURIComponent(threadKey)}/messages`, { method: 'POST', body });
      },
      markRead(threadKey) {
        return request(`/v1/chats/${encodeURIComponent(threadKey)}/read`, { method: 'POST' });
      },
      putSnapshot(threadKey, payload) {
        return request(`/v1/classroom/${encodeURIComponent(threadKey)}/snapshot`, { method: 'PUT', body: payload });
      },
      getSnapshots(threadKey) {
        return request(`/v1/classroom/${encodeURIComponent(threadKey)}/snapshots`);
      }
    },

    multiplayer: {
      ghosts() {
        return request('/v1/multiplayer/ghosts');
      },
      putGhost(payload) {
        return request('/v1/multiplayer/ghosts/me', { method: 'PUT', body: payload });
      },
      joinMatchmaking(questions) {
        return request('/v1/multiplayer/matchmaking/join', { method: 'POST', body: { questions } });
      },
      leaveMatchmaking() {
        return request('/v1/multiplayer/matchmaking/leave', { method: 'DELETE' });
      },
      createDuel(questions) {
        return request('/v1/multiplayer/duels', { method: 'POST', body: { questions } });
      },
      joinDuel(roomCode) {
        return request(`/v1/multiplayer/duels/${encodeURIComponent(roomCode)}/join`, { method: 'POST' });
      },
      getDuel(roomCode) {
        return request(`/v1/multiplayer/duels/${encodeURIComponent(roomCode)}`);
      },
      answerDuel(roomCode, questionIndex, selectedIndex, elapsedMs) {
        return request(`/v1/multiplayer/duels/${encodeURIComponent(roomCode)}/answer`, {
          method: 'POST',
          body: { questionIndex, selectedIndex, elapsedMs }
        });
      },
      forfeitDuel(roomCode) {
        return request(`/v1/multiplayer/duels/${encodeURIComponent(roomCode)}/forfeit`, { method: 'POST' });
      },
      timeoutClaimDuel(roomCode) {
        return request(`/v1/multiplayer/duels/${encodeURIComponent(roomCode)}/timeout-claim`, { method: 'POST' });
      },
      createRaid(bossName, bossMaxHp, questions) {
        return request('/v1/multiplayer/raids', { method: 'POST', body: { bossName, bossMaxHp, questions } });
      },
      joinRaid(raidCode) {
        return request(`/v1/multiplayer/raids/${encodeURIComponent(raidCode)}/join`, { method: 'POST' });
      },
      getRaid(raidCode) {
        return request(`/v1/multiplayer/raids/${encodeURIComponent(raidCode)}`);
      },
      attackRaid(raidCode, questionIndex, selectedIndex) {
        return request(`/v1/multiplayer/raids/${encodeURIComponent(raidCode)}/attack`, {
          method: 'POST',
          body: { questionIndex, selectedIndex }
        });
      }
    },

    adminAnnouncements: {
      list() {
        return request('/v1/admin/announcements');
      },
      create(payload) {
        return request('/v1/announcements', { method: 'POST', body: payload });
      },
      cancel(id) {
        return request(`/v1/admin/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
      },
      restore(id) {
        return request(`/v1/admin/announcements/${encodeURIComponent(id)}/restore`, { method: 'POST' });
      },
      permanentDelete(id) {
        return request(`/v1/admin/announcements/${encodeURIComponent(id)}/permanent`, { method: 'DELETE' });
      }
    },

    learning: {
      onboardingStatus() {
        return request('/v1/learning/onboarding-status');
      },
      completeOnboarding(payload) {
        return request('/v1/learning/onboarding/complete', { method: 'POST', body: payload });
      },
      updatePreferences(payload) {
        return request('/v1/learning/preferences', { method: 'PATCH', body: payload });
      },
      subjects() {
        return request('/v1/learning/subjects');
      },
      createSubject(payload) {
        return request('/v1/learning/subjects', { method: 'POST', body: payload });
      },
      updateSubject(id, payload) {
        return request(`/v1/learning/subjects/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload });
      },
      deleteSubject(id) {
        return request(`/v1/learning/subjects/${encodeURIComponent(id)}`, { method: 'DELETE' });
      },
      templates() {
        return request('/v1/learning/templates');
      },
      createTemplate(payload) {
        return request('/v1/learning/templates', { method: 'POST', body: payload });
      },
      notes(params) {
        const qs = new URLSearchParams(params || {}).toString();
        return request(`/v1/learning/notes${qs ? '?' + qs : ''}`);
      },
      createNote(payload) {
        return request('/v1/learning/notes', { method: 'POST', body: payload });
      },
      updateNote(id, payload) {
        return request(`/v1/learning/notes/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload });
      },
      deleteNote(id) {
        return request(`/v1/learning/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      },
      dueCards(params) {
        const qs = new URLSearchParams(params || {}).toString();
        return request(`/v1/learning/cards/due${qs ? '?' + qs : ''}`);
      },
      reviewCard(id, rating) {
        return request(`/v1/learning/cards/${encodeURIComponent(id)}/review`, {
          method: 'POST',
          body: { rating }
        });
      },
      exams() {
        return request('/v1/learning/exams');
      },
      createExam(payload) {
        return request('/v1/learning/exams', { method: 'POST', body: payload });
      },
      updateExam(id, payload) {
        return request(`/v1/learning/exams/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload });
      },
      deleteExam(id) {
        return request(`/v1/learning/exams/${encodeURIComponent(id)}`, { method: 'DELETE' });
      },
      aiGenerate(payload) {
        return request('/v1/learning/ai-generate', { method: 'POST', body: payload });
      }
    }
  };

  global.LZH_API_BASE = getBaseUrl();
  global.LzhApi = LzhApi;
})(typeof window !== 'undefined' ? window : globalThis);

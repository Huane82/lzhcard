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
  const DEFAULT_API_BASE = PROD_API_BASE;
  const STORAGE_KEYS = {
    BASE_OVERRIDE: 'lzh_api_base_override',
    ENV_MODE: 'lzh_env_mode',
    ACCESS_TOKEN: 'lzh_access_token_v1',
    REFRESH_TOKEN: 'lzh_refresh_token_v1',
    USER_CACHE: 'lzh_user_cache_v1',
    DEVICE_ID: 'lzh_device_id_v1'
  };

  function detectEnvironment() {
    try {
      const qs = new URLSearchParams(global.location ? global.location.search : '');
      const envParam = String(qs.get('env') || '').toLowerCase();
      if (envParam === 'staging' || envParam === 'test') {
        localStorage.setItem(STORAGE_KEYS.ENV_MODE, 'staging');
        return 'staging';
      }
      if (envParam === 'prod' || envParam === 'production') {
        localStorage.removeItem(STORAGE_KEYS.ENV_MODE);
        return 'prod';
      }
      const host = String(global.location ? global.location.hostname : '').toLowerCase();
      const port = String(global.location ? global.location.port : '');
      if (host.includes('--staging') || host.includes('staging.') || port === '8443' || port === '3001') {
        return 'staging';
      }
      if (localStorage.getItem(STORAGE_KEYS.ENV_MODE) === 'staging') {
        return 'staging';
      }
    } catch (_) {}
    return 'prod';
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

  function renderStagingBannerContent(bar) {
    if (!bar) return;
    const lang = getBannerLang();
    if (lang === 'en') {
      bar.innerHTML = '🧪 <strong>Staging Preview</strong> · Isolated from production data <button type="button" id="lzhSwitchToProdBtn" style="margin-left:8px;text-decoration:underline;cursor:pointer;background:none;border:none;color:inherit;font-weight:800;">Switch to Production</button>';
    } else if (lang === 'ja') {
      bar.innerHTML = '🧪 <strong>テスト環境（Staging）</strong>・本番データと完全分離 <button type="button" id="lzhSwitchToProdBtn" style="margin-left:8px;text-decoration:underline;cursor:pointer;background:none;border:none;color:inherit;font-weight:800;">本番環境へ戻る</button>';
    } else {
      bar.innerHTML = '🧪 目前位於 <strong>測試服（Staging）</strong>・資料與正式服完全隔離 <button type="button" id="lzhSwitchToProdBtn" style="margin-left:8px;text-decoration:underline;cursor:pointer;background:none;border:none;color:inherit;font-weight:800;">切回正式服</button>';
    }
    const btn = document.getElementById('lzhSwitchToProdBtn');
    if (btn) {
      btn.onclick = () => {
        setEnvironment('prod');
        const url = new URL(location.href);
        url.searchParams.delete('env');
        location.href = url.toString();
      };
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
            'X-LZH-Device-Id': getDeviceId()
          },
          body: JSON.stringify({
            refreshToken: rt,
            platform: getPlatform(),
            deviceId: getDeviceId()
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
          'X-LZH-Device-Id': getDeviceId()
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

    if (res.status === 401 && json && (json.code === 'SESSION_KICKED' || json.errorCode === 'SESSION_KICKED')) {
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
          body: { email, password, nickname, platform: getPlatform(), deviceId: getDeviceId() }
        });
        if (res && res.accessToken) setTokens(res.accessToken, res.refreshToken, res.user);
        return res;
      },
      async login(email, password) {
        const res = await request('/v1/auth/login', {
          method: 'POST',
          skipAuth: true,
          body: { email, password, platform: getPlatform(), deviceId: getDeviceId() }
        });
        if (res && res.accessToken) setTokens(res.accessToken, res.refreshToken, res.user);
        return res;
      },
      async exchangeFirebase(firebaseIdToken) {
        const res = await request('/v1/auth/exchange-firebase', {
          method: 'POST',
          skipAuth: true,
          headers: { Authorization: `Bearer ${firebaseIdToken}` },
          body: { idToken: firebaseIdToken, platform: getPlatform(), deviceId: getDeviceId() }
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

/**
 * LZHCard v15.1 — 玩家數據收集與隱私開關模組 (js/telemetry.js)
 * 收集四項匿名體驗指標（設定頁提供開關可隨時關閉）：
 *  1. 每日活躍、留存與刷卡量趨勢
 *  2. 各模式使用比例（刷卡 / 情境對話 / 3D 大世界）
 *  3. 最常答錯的困難單字排行
 *  4. 裝置平台分布與前端錯誤自動回報
 */
(function (global) {
    'use strict';

    const OPT_IN_KEY = 'lzhcard_telemetry_enabled';
    const QUEUE_LIMIT = 40;
    let queue = [];
    let flushTimer = null;

    function isEnabled() {
        try {
            return localStorage.getItem(OPT_IN_KEY) !== 'false';
        } catch (e) {
            return true;
        }
    }

    function setEnabled(flag) {
        const on = Boolean(flag);
        try { localStorage.setItem(OPT_IN_KEY, on ? 'true' : 'false'); } catch (e) {}
        if (!on) queue = [];
        const el = document.getElementById('telemetryOptInToggle');
        if (el) el.checked = on;
        if (typeof global.showToast === 'function') {
            global.showToast(on ? '已開啟匿名數據回饋，感謝協助改善 LZHCard！' : '已關閉數據收集，本機不會再上傳使用分析', 'info');
        }
        return on;
    }

    function detectPlatform() {
        try {
            const cap = global.Capacitor;
            if (cap && typeof cap.getPlatform === 'function') {
                const p = String(cap.getPlatform() || '').toLowerCase();
                if (p === 'ios' || p === 'android') return p;
            }
            if (global.LZHDesktopWidget || /Electron/i.test(navigator.userAgent || '')) return 'desktop_win';
            if (/iPad|Macintosh/i.test(navigator.userAgent || '') && navigator.maxTouchPoints > 1) return 'ipad_web';
            if (/Android/i.test(navigator.userAgent || '')) return 'android_web';
            if (/iPhone|iPod/i.test(navigator.userAgent || '')) return 'ios_web';
        } catch (e) {}
        return 'web_desktop';
    }

    function track(eventType, payload = {}) {
        if (!isEnabled()) return;
        queue.push({
            eventType: String(eventType || 'custom').slice(0, 48),
            platform: detectPlatform(),
            env: global.LZH_ENV || 'prod',
            payload: payload && typeof payload === 'object' ? payload : {},
            ts: Date.now()
        });
        if (queue.length > QUEUE_LIMIT) queue = queue.slice(-QUEUE_LIMIT);
        if (!flushTimer) {
            flushTimer = setTimeout(flush, 6000);
        }
    }

    async function flush() {
        flushTimer = null;
        if (!isEnabled() || queue.length === 0 || navigator.onLine === false) return;
        const batch = queue.splice(0, 25);
        try {
            const base = (typeof global.LZH_API_BASE === 'string' && global.LZH_API_BASE)
                ? global.LZH_API_BASE.replace(/\/+$/, '')
                : 'https://lzhcard-server.tailee5605.ts.net';
            await fetch(`${base}/v1/telemetry/events`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ events: batch }),
                keepalive: true
            });
        } catch (e) {
            // 離線或網路暫斷直接丟棄，絕不影響使用者體驗
        }
    }

    function init() {
        const el = document.getElementById('telemetryOptInToggle');
        if (el) {
            el.checked = isEnabled();
            el.onchange = () => setEnabled(el.checked);
        }

        // 啟動事件（記錄裝置平台與活躍度）
        track('app_open', { lang: localStorage.getItem('lzhcard_target_lang') || 'en' });

        // 自動回報未捕捉前端錯誤
        global.addEventListener('error', (ev) => {
            if (!isEnabled()) return;
            track('client_error', {
                msg: String(ev && ev.message || '').slice(0, 180),
                src: String(ev && ev.filename || '').split('/').pop() || '',
                line: Number(ev && ev.lineno) || 0
            });
        });
        global.addEventListener('unhandledrejection', (ev) => {
            if (!isEnabled()) return;
            const reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'rejection';
            track('client_error', { msg: String(reason).slice(0, 180), src: 'promise', line: 0 });
        });

        // 頁面背景時自動送出剩餘事件
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') flush();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(init, 800));
    } else {
        setTimeout(init, 800);
    }

    global.LZHTelemetry = {
        isEnabled,
        setEnabled,
        track,
        flush
    };
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';

(function () {
    const I18N = {
        'zh-TW': {
            prod: '正式服',
            staging: '測試服',
            heroTitle: 'LZHCard 冒險與學習桌面版',
            heroSub: '整合 3D 冒險大世界、智能記憶字卡、狐狸桌寵與系統級懸浮點詞翻譯，透過啟動器一站完成高速下載、自動更新與檔案修復。',
            newsHead: '最新公告與更新日誌',
            notInstalled: '尚未安裝',
            upToDate: '已是最新版本',
            updateAvail: '發現新版本',
            btnDownload: '下載並安裝',
            btnUpdate: '立即更新遊戲',
            btnLaunch: '開始遊戲',
            btnCancel: '取消下載',
            cloudVer: '最新版本',
            localVer: '已安裝',
            connecting: '正在連線至 GitHub Releases...',
            downloading: '正在下載安裝包...',
            verifying: '正在校驗 SHA-256 檔案完整性...',
            extracting: '正在解壓縮並套用更新...',
            done: '安裝完成！',
            setTitle: '啟動器與安裝設定',
            lblInstallPath: '遊戲安裝目錄',
            btnPickDir: '變更目錄',
            lblMinOnLaunch: '啟動主程式後自動最小化啟動器',
            subMinOnLaunch: '節省背景資源，需要時可從工作列叫回',
            on: '已開啟',
            off: '已關閉',
            lblVerifyFiles: '檔案完整性驗證與修復',
            subVerifyFiles: '檢查主執行檔與 3D 資源是否完整無缺',
            btnVerify: '立即驗證',
            lblUninstall: '移除目前頻道的本機主程式',
            subUninstall: '僅刪除本機安裝檔，不影響雲端學習與大世界存檔',
            btnUninstall: '移除安裝',
            selfUpdate: '啟動器有新版',
            verifyOk: '檔案完整性驗證通過，所有核心檔案正常！',
            verifyFail: '偵測到檔案缺失或尚未安裝，建議點擊「下載並安裝」進行修復。',
            refreshed: '已同步雲端最新版本資訊',
            noReleaseHint: '尚未在 GitHub Releases 偵測到此版本壓縮包（HTTP 404）。請先執行「發布電腦版遊戲更新.bat」上傳檔案，或點左側地球圖示先開啟網頁版。'
        },
        en: {
            prod: 'Production',
            staging: 'Staging',
            heroTitle: 'LZHCard Desktop & 3D World',
            heroSub: 'All-in-one desktop client featuring 3D Adventure World, spaced-repetition flashcards, fox pet, and floating screen translator with one-click updates.',
            newsHead: 'Announcements & Patch Notes',
            notInstalled: 'Not Installed',
            upToDate: 'Up to Date',
            updateAvail: 'Update Available',
            btnDownload: 'Download & Install',
            btnUpdate: 'Update Now',
            btnLaunch: 'Launch Game',
            btnCancel: 'Cancel Download',
            cloudVer: 'Latest',
            localVer: 'Installed',
            connecting: 'Connecting to GitHub Releases...',
            downloading: 'Downloading package...',
            verifying: 'Verifying SHA-256 integrity...',
            extracting: 'Extracting & applying update...',
            done: 'Installation complete!',
            setTitle: 'Launcher & Install Settings',
            lblInstallPath: 'Install Directory',
            btnPickDir: 'Change Folder',
            lblMinOnLaunch: 'Minimize launcher on launch',
            subMinOnLaunch: 'Saves resources while LZHCard is running',
            on: 'Enabled',
            off: 'Disabled',
            lblVerifyFiles: 'Verify & Repair Game Files',
            subVerifyFiles: 'Check executable and 3D assets integrity',
            btnVerify: 'Verify Now',
            lblUninstall: 'Uninstall Current Channel',
            subUninstall: 'Removes local files only; cloud save stays safe',
            btnUninstall: 'Uninstall',
            selfUpdate: 'Launcher Update',
            verifyOk: 'Integrity check passed! All core files are intact.',
            verifyFail: 'Missing files or not installed. Click Download & Install to repair.',
            refreshed: 'Synced latest version manifest from cloud',
            noReleaseHint: 'Release package not uploaded to GitHub Releases yet (HTTP 404). Run the release script first or open Web App via the left globe button.'
        },
        ja: {
            prod: '本番サーバー',
            staging: 'テストサーバー',
            heroTitle: 'LZHCard デスクトップ完全版',
            heroSub: '3Dワールド、単語学習、デスクトップペット、画面翻訳をひとつに。公式ランチャーから高速ダウンロード・自動更新・修復が可能です。',
            newsHead: '最新お知らせ・アップデート情報',
            notInstalled: '未インストール',
            upToDate: '最新バージョン',
            updateAvail: '更新あり',
            btnDownload: 'ダウンロード＆インストール',
            btnUpdate: '今すぐ更新',
            btnLaunch: 'ゲームを起動',
            btnCancel: 'ダウンロード中止',
            cloudVer: '最新版',
            localVer: '導入済',
            connecting: 'GitHub Releases へ接続中...',
            downloading: 'パッケージをダウンロード中...',
            verifying: 'SHA-256 整合性を検証中...',
            extracting: '展開してアップデートを適用中...',
            done: 'インストール完了！',
            setTitle: 'ランチャー・インストール設定',
            lblInstallPath: 'インストール先フォルダ',
            btnPickDir: 'フォルダ変更',
            lblMinOnLaunch: '起動時にランチャーを最小化',
            subMinOnLaunch: 'バックグラウンド負荷を軽減します',
            on: 'オン',
            off: 'オフ',
            lblVerifyFiles: 'ファイル整合性の検証と修復',
            subVerifyFiles: '本体と3Dリソースの欠損をチェックします',
            btnVerify: '今すぐ検証',
            lblUninstall: '選択中チャンネルを削除',
            subUninstall: 'ローカル本体のみ削除（クラウドデータは保持）',
            btnUninstall: 'アンインストール',
            selfUpdate: 'ランチャー更新',
            verifyOk: 'ファイル検証に合格しました。すべて正常です！',
            verifyFail: 'ファイルが不足または未導入です。ダウンロードして修復してください。',
            refreshed: '最新のバージョン情報を取得しました',
            noReleaseHint: 'GitHub Releases にまだ配布ZIPが存在しません (HTTP 404)。先にリリーススクリプトでアップロードするか、左の地球アイコンからWeb版を開いてください。'
        }
    };

    let state = null;
    let currentChannel = 'prod';
    let currentLang = 'zh-TW';
    let isDownloading = false;
    let toastTimer = null;

    const $ = (id) => document.getElementById(id);

    function t(key) {
        return (I18N[currentLang] && I18N[currentLang][key]) || I18N['zh-TW'][key] || key;
    }

    function pickLangObj(obj, fallback = '') {
        if (!obj) return fallback;
        if (typeof obj === 'string') return obj;
        return obj[currentLang] || obj['zh-TW'] || obj.en || fallback;
    }

    function showToast(msg) {
        const el = $('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
    }

    function formatMb(bytes) {
        return `${((Number(bytes) || 0) / (1024 * 1024)).toFixed(1)} MB`;
    }

    function setError(msg) {
        const el = $('errorBanner');
        if (!el) return;
        if (!msg) {
            el.classList.remove('show');
            el.textContent = '';
            return;
        }
        el.textContent = msg;
        el.classList.add('show');
    }

    function render() {
        if (!state) return;
        const manifest = state.manifest || {};
        const ch = (manifest.channels && manifest.channels[currentChannel]) || {};
        const st = (state.statuses && state.statuses[currentChannel]) || { installed: false, needsUpdate: false, remoteVersion: ch.version || '18.1.0' };

        $('launcherVerTag').textContent = `v${state.launcherVersion || '1.0.0'}`;
        const selfUpBtn = $('launcherSelfUpdateBtn');
        if (state.launcherNeedsUpdate) {
            selfUpBtn.style.display = 'inline-flex';
            selfUpBtn.textContent = `${t('selfUpdate')} v${state.remoteLauncherVersion}`;
        } else {
            selfUpBtn.style.display = 'none';
        }

        $('tabProd').textContent = t('prod');
        $('tabStaging').textContent = t('staging');
        $('tabProd').classList.toggle('active', currentChannel === 'prod');
        $('tabStaging').classList.toggle('active', currentChannel === 'staging');
        document.querySelectorAll('.lang-btn').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-lang') === currentLang);
        });

        const heroImg = currentChannel === 'staging' ? '../assets/hero-staging.jpg' : '../assets/hero-prod.jpg';
        $('heroBg').style.backgroundImage = `url('${heroImg}')`;

        const chLabel = pickLangObj(ch.label, t(currentChannel));
        $('heroKicker').textContent = `LZHCard ${chLabel} · v${st.remoteVersion || ch.version || '18.1.0'}`;
        $('heroTitle').textContent = t('heroTitle');
        $('heroSub').textContent = t('heroSub');
        $('newsHeaderLabel').textContent = t('newsHead');
        $('releaseDateLabel').textContent = ch.releaseDate || '2026-12-12';

        const anns = Array.isArray(manifest.announcements) ? manifest.announcements.slice(0, 2) : [];
        const logs = Array.isArray(pickLangObj(ch.changelog)) ? pickLangObj(ch.changelog) : [];
        const newsEl = $('newsList');
        if (anns.length > 0) {
            newsEl.innerHTML = anns.map((a) => `
                <div class="news-item">
                    <div class="news-meta"><span>${pickLangObj(a.tag)}</span><span class="news-date">${a.date || ''}</span></div>
                    <div class="news-title">${pickLangObj(a.title)}</div>
                    <div class="news-desc">${pickLangObj(a.summary)}</div>
                </div>
            `).join('');
        } else {
            newsEl.innerHTML = logs.slice(0, 3).map((line) => `
                <div class="news-item"><div class="news-desc">${line}</div></div>
            `).join('');
        }

        $('verSummary').textContent = st.installed
            ? `${t('localVer')} v${st.localVersion || '1.0.0'}  ·  ${t('cloudVer')} v${st.remoteVersion}`
            : `${t('cloudVer')} v${st.remoteVersion}`;

        const pill = $('installStatusPill');
        pill.className = 'status-pill';
        if (!st.installed) {
            pill.textContent = t('notInstalled');
        } else if (st.needsUpdate) {
            pill.textContent = t('updateAvail');
            pill.classList.add('update');
        } else {
            pill.textContent = t('upToDate');
            pill.classList.add('ready');
        }

        const primary = $('primaryActionBtn');
        primary.classList.remove('danger');
        if (isDownloading) {
            primary.textContent = t('btnCancel');
            primary.classList.add('danger');
        } else if (!st.installed) {
            primary.textContent = t('btnDownload');
        } else if (st.needsUpdate) {
            primary.textContent = t('btnUpdate');
        } else {
            primary.textContent = t('btnLaunch');
        }

        // Settings modal texts
        $('setTitle').textContent = t('setTitle');
        $('lblInstallPath').textContent = t('lblInstallPath');
        $('valInstallPath').textContent = (state.config && state.config.installDir) || '';
        $('btnPickDir').textContent = t('btnPickDir');
        $('lblMinOnLaunch').textContent = t('lblMinOnLaunch');
        $('subMinOnLaunch').textContent = t('subMinOnLaunch');
        $('btnToggleMinLaunch').textContent = state.config && state.config.minimizeOnLaunch ? t('on') : t('off');
        $('lblVerifyFiles').textContent = t('lblVerifyFiles');
        $('subVerifyFiles').textContent = t('subVerifyFiles');
        $('btnModalVerify').textContent = t('btnVerify');
        $('lblUninstall').textContent = t('lblUninstall');
        $('subUninstall').textContent = t('subUninstall');
        $('btnUninstallChannel').textContent = t('btnUninstall');
    }

    async function loadState() {
        if (window.LzhLauncher) {
            state = await window.LzhLauncher.getState();
            currentChannel = (state.config && state.config.channel) || 'prod';
            currentLang = (state.config && state.config.lang) || 'zh-TW';
        } else {
            // Browser preview mode fallback (for headless visual QA)
            const res = await fetch('../../www/data/launcher-manifest.json').catch(() => null);
            const manifest = res && res.ok ? await res.json() : { channels: { prod: { version: '18.1.0' }, staging: { version: '18.1.0' } }, announcements: [] };
            state = {
                launcherVersion: '1.0.0',
                remoteLauncherVersion: '1.0.0',
                launcherNeedsUpdate: false,
                config: { installDir: 'C:\\Users\\Player\\AppData\\Local\\LZHCard\\Client', channel: 'prod', lang: 'zh-TW', minimizeOnLaunch: true },
                manifest,
                statuses: {
                    prod: { installed: false, needsUpdate: false, remoteVersion: manifest.channels?.prod?.version || '18.1.0' },
                    staging: { installed: true, localVersion: '18.0.0', needsUpdate: true, remoteVersion: manifest.channels?.staging?.version || '18.1.0' }
                }
            };
        }
        render();
    }

    function bindEvents() {
        $('btnMin').onclick = () => window.LzhLauncher && window.LzhLauncher.windowControl('minimize');
        $('btnClose').onclick = () => window.LzhLauncher && window.LzhLauncher.windowControl('close');

        $('btnRefresh').onclick = async () => {
            setError('');
            if (window.LzhLauncher) {
                const res = await window.LzhLauncher.refreshManifest();
                if (res && res.manifest) {
                    state.manifest = res.manifest;
                    state.statuses = res.statuses;
                }
            }
            render();
            showToast(t('refreshed'));
        };

        $('launcherSelfUpdateBtn').onclick = () => {
            const url = state?.manifest?.launcher?.setupUrl || state?.manifest?.launcher?.releasesPageUrl;
            if (url && window.LzhLauncher) window.LzhLauncher.openExternal(url);
        };

        document.querySelectorAll('.ch-tab').forEach((btn) => {
            btn.onclick = async () => {
                if (isDownloading) return;
                currentChannel = btn.getAttribute('data-channel') || 'prod';
                setError('');
                if (window.LzhLauncher) state.config = await window.LzhLauncher.updateConfig({ channel: currentChannel });
                render();
            };
        });

        document.querySelectorAll('.lang-btn').forEach((btn) => {
            btn.onclick = async () => {
                currentLang = btn.getAttribute('data-lang') || 'zh-TW';
                if (window.LzhLauncher) state.config = await window.LzhLauncher.updateConfig({ lang: currentLang });
                render();
            };
        });

        $('railWeb').onclick = () => {
            const url = state?.manifest?.channels?.[currentChannel]?.fallbackWebUrl || 'https://flashcards-5f514.web.app/';
            if (window.LzhLauncher) window.LzhLauncher.openExternal(url);
        };
        $('railFolder').onclick = () => window.LzhLauncher && window.LzhLauncher.openInstallDir(currentChannel);

        const openSettings = () => $('settingsModal').classList.add('show');
        const closeSettings = () => $('settingsModal').classList.remove('show');
        $('railSettings').onclick = openSettings;
        $('openSettingsQuickBtn').onclick = openSettings;
        $('closeSettingsBtn').onclick = closeSettings;
        $('settingsModal').onclick = (e) => { if (e.target === $('settingsModal')) closeSettings(); };

        $('btnPickDir').onclick = async () => {
            if (!window.LzhLauncher) return;
            const res = await window.LzhLauncher.pickInstallDir();
            if (res && res.ok) {
                state = await window.LzhLauncher.getState();
                render();
            }
        };

        $('btnToggleMinLaunch').onclick = async () => {
            const nextVal = !(state?.config?.minimizeOnLaunch);
            if (window.LzhLauncher) state.config = await window.LzhLauncher.updateConfig({ minimizeOnLaunch: nextVal });
            else state.config.minimizeOnLaunch = nextVal;
            render();
        };

        const runVerify = async () => {
            if (!window.LzhLauncher) { showToast(t('verifyOk')); return; }
            const res = await window.LzhLauncher.verifyInstall(currentChannel);
            if (res && res.status) state.statuses[currentChannel] = res.status;
            render();
            showToast(res && res.ok ? t('verifyOk') : t('verifyFail'));
        };
        $('verifyBtn').onclick = runVerify;
        $('btnModalVerify').onclick = runVerify;

        $('btnUninstallChannel').onclick = async () => {
            if (!window.LzhLauncher || isDownloading) return;
            const res = await window.LzhLauncher.uninstallChannel(currentChannel);
            if (res && res.ok) {
                state = await window.LzhLauncher.getState();
                render();
                closeSettings();
                showToast('OK');
            }
        };

        $('primaryActionBtn').onclick = async () => {
            setError('');
            if (!window.LzhLauncher) return;
            if (isDownloading) {
                await window.LzhLauncher.cancelDownload();
                isDownloading = false;
                $('progressWrap').classList.remove('show');
                render();
                return;
            }
            const st = state?.statuses?.[currentChannel];
            if (st && st.installed && !st.needsUpdate) {
                const res = await window.LzhLauncher.launchGame(currentChannel);
                if (!res || !res.ok) setError(res?.message || 'Launch failed');
                return;
            }
            isDownloading = true;
            $('progressWrap').classList.add('show');
            $('progressFill').style.width = '2%';
            $('progressPhase').textContent = t('connecting');
            $('progressPct').textContent = '0%';
            render();

            const res = await window.LzhLauncher.downloadAndInstall(currentChannel);
            isDownloading = false;
            if (res && res.ok) {
                state = await window.LzhLauncher.getState();
                $('progressFill').style.width = '100%';
                $('progressPhase').textContent = t('done');
                $('progressPct').textContent = '100%';
                setTimeout(() => $('progressWrap').classList.remove('show'), 1400);
                showToast(t('done'));
            } else {
                $('progressWrap').classList.remove('show');
                if (res && res.code === 'DOWNLOAD_HTTP_404') {
                    setError(t('noReleaseHint'));
                } else if (res && res.code !== 'CANCELLED') {
                    setError(res?.message || 'Download failed');
                }
            }
            render();
        };

        if (window.LzhLauncher && typeof window.LzhLauncher.onProgress === 'function') {
            window.LzhLauncher.onProgress((p) => {
                if (!p) return;
                if (p.phase === 'downloading') {
                    $('progressPhase').textContent = t('downloading');
                    const pct = Math.max(0, Math.min(100, Number(p.percent) || 0));
                    $('progressFill').style.width = `${pct.toFixed(1)}%`;
                    $('progressPct').textContent = `${pct.toFixed(1)}%`;
                    $('progressBytes').textContent = `${formatMb(p.receivedBytes)} / ${p.totalBytes > 0 ? formatMb(p.totalBytes) : '...'}`;
                    const spd = `${((Number(p.speedBps) || 0) / (1024 * 1024)).toFixed(2)} MB/s`;
                    $('progressSpeed').textContent = p.etaSec > 0 ? `${spd} · ${p.etaSec}s` : spd;
                } else if (p.phase === 'verifying') {
                    $('progressPhase').textContent = t('verifying');
                } else if (p.phase === 'extracting') {
                    $('progressPhase').textContent = t('extracting');
                }
            });
        }
    }

    bindEvents();
    void loadState();
})();

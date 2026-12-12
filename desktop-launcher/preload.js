'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('LzhLauncher', {
    windowControl: (action) => ipcRenderer.invoke('launcher:window-control', action),
    getState: () => ipcRenderer.invoke('launcher:get-state'),
    refreshManifest: () => ipcRenderer.invoke('launcher:refresh-manifest'),
    updateConfig: (patch) => ipcRenderer.invoke('launcher:update-config', patch),
    pickInstallDir: () => ipcRenderer.invoke('launcher:pick-install-dir'),
    openInstallDir: (channelId) => ipcRenderer.invoke('launcher:open-install-dir', channelId),
    openExternal: (url) => ipcRenderer.invoke('launcher:open-external', url),
    downloadAndInstall: (channelId) => ipcRenderer.invoke('launcher:download-and-install', channelId),
    cancelDownload: () => ipcRenderer.invoke('launcher:cancel-download'),
    verifyInstall: (channelId) => ipcRenderer.invoke('launcher:verify-install', channelId),
    uninstallChannel: (channelId) => ipcRenderer.invoke('launcher:uninstall-channel', channelId),
    launchGame: (channelId) => ipcRenderer.invoke('launcher:launch-game', channelId),
    onProgress: (cb) => {
        const listener = (_e, data) => cb(data);
        ipcRenderer.on('launcher:progress', listener);
        return () => ipcRenderer.removeListener('launcher:progress', listener);
    }
});

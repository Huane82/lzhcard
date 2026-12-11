const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('LZHDesktopWidget', {
    isElectron: true,
    platform: process.platform,
    setExpanded: (expanded) => ipcRenderer.invoke('widget:set-expanded', Boolean(expanded)),
    setFullscreenViewer: (open) => ipcRenderer.invoke('widget:set-fullscreen-viewer', Boolean(open)),
    moveBy: (dx, dy) => ipcRenderer.send('widget:move-by', {
        dx: Number(dx) || 0,
        dy: Number(dy) || 0
    }),
    snapToEdge: () => ipcRenderer.invoke('widget:snap-to-edge'),
    setAlwaysOnTop: (flag) => ipcRenderer.invoke('widget:set-always-on-top', Boolean(flag)),
    getAlwaysOnTop: () => ipcRenderer.invoke('widget:get-always-on-top'),
    getState: () => ipcRenderer.invoke('widget:get-state'),
    hideWidget: () => ipcRenderer.send('widget:hide'),
    showWidget: () => ipcRenderer.send('widget:show'),
    openExternalUrl: (url) => ipcRenderer.invoke('widget:open-external', String(url || '')),
    openSubtitleWindow: () => ipcRenderer.invoke('widget:open-subtitle'),
    closeSubtitleWindow: () => ipcRenderer.invoke('widget:close-subtitle'),
    openPetWindow: () => ipcRenderer.invoke('pet:open'),
    togglePetWindow: () => ipcRenderer.invoke('pet:toggle'),
    openFullAppWindow: () => ipcRenderer.invoke('desktop:open-full-app'),
    toggleFloatingWidgetWindow: () => ipcRenderer.invoke('desktop:toggle-floating-widget'),
    movePetBy: (dx, dy) => ipcRenderer.send('pet:move-by', { dx: Number(dx) || 0, dy: Number(dy) || 0 }),
    setPetPos: (x, y) => ipcRenderer.send('pet:set-pos', { x: Number(x) || 0, y: Number(y) || 0 }),
    getPetStageGeometry: () => ipcRenderer.invoke('pet:get-stage-geometry'),
    setPetSize: (width, height) => ipcRenderer.invoke('pet:set-size', { width: Number(width) || 268, height: Number(height) || 300 }),
    chompMainWindow: () => ipcRenderer.invoke('pet:chomp-main-window'),
    updateSubtitleText: (payload) => ipcRenderer.send('widget:update-subtitle', payload || {}),
    syncCompanion: (payload) => ipcRenderer.send('companion:sync', payload || {}),
    getSyncedCompanion: () => ipcRenderer.invoke('companion:get'),
    onCompanionUpdate: (callback) => {
        if (typeof callback !== 'function') return () => {};
        const listener = (_event, payload) => callback(payload || {});
        ipcRenderer.on('pet:companion-updated', listener);
        return () => ipcRenderer.removeListener('pet:companion-updated', listener);
    },
    onSubtitleUpdate: (callback) => {
        if (typeof callback !== 'function') return () => {};
        const listener = (_event, payload) => callback(payload || {});
        ipcRenderer.on('subtitle:update', listener);
        return () => ipcRenderer.removeListener('subtitle:update', listener);
    },
    onShortcutToggle: (callback) => {
        if (typeof callback !== 'function') return () => {};
        const listener = (_event, payload) => callback(payload || {});
        ipcRenderer.on('widget:shortcut-toggle', listener);
        return () => ipcRenderer.removeListener('widget:shortcut-toggle', listener);
    }
});

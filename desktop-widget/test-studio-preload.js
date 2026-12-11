const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('LzhTestStudioAPI', {
    getState: () => ipcRenderer.invoke('test-studio:get-state'),
    sendCommand: (payload) => ipcRenderer.invoke('test-studio:cmd', payload),
    onStateChange: (cb) => {
        if (typeof cb !== 'function') return () => {};
        const listener = (_ev, st) => cb(st);
        ipcRenderer.on('test-studio:state', listener);
        return () => ipcRenderer.removeListener('test-studio:state', listener);
    }
});

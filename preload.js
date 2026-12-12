const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.sendSync('data-load'),
  save: (json) => ipcRenderer.sendSync('data-save', json),
  version: () => ipcRenderer.sendSync('version'),
  copy: (text) => ipcRenderer.invoke('copy', text),
  updateState: () => ipcRenderer.invoke('update-state'),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdate: (fn) => ipcRenderer.on('update-state', (_e, s) => fn(s)),
});

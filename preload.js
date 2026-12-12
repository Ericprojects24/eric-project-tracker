const { contextBridge, ipcRenderer, webFrame } = require('electron');
contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.sendSync('data-load'),
  save: (json) => ipcRenderer.sendSync('data-save', json),
  version: () => ipcRenderer.sendSync('version'),
  setZoom: (f) => webFrame.setZoomFactor(f),
  titlebar: (color, symbolColor) => ipcRenderer.send('titlebar', color, symbolColor),
  windowOpts: (o) => ipcRenderer.send('window-opts', o),
  openData: () => ipcRenderer.invoke('open-data'),
  copy: (text) => ipcRenderer.invoke('copy', text),
  updateState: () => ipcRenderer.invoke('update-state'),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdate: (fn) => ipcRenderer.on('update-state', (_e, s) => fn(s)),
});

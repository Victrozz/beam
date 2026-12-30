const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('float', {
  on: (fn) => ipcRenderer.on('float', (_e, type, data) => fn(type, data)),
  tell: (type, data) => ipcRenderer.send('float', type, data),
  ask: (type, data) => ipcRenderer.invoke('float', type, data),
  item: (id, act) => ipcRenderer.invoke('item', { id, act }),
  pathFor: (file) => webUtils.getPathForFile(file),
});

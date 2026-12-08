const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getState: () => ipcRenderer.invoke('app:get-state'),
  setState: (patch) => ipcRenderer.invoke('app:set-state', patch),
  captureIdea: (payload) => ipcRenderer.send('idea:quick-add', payload),
  hideQuick: () => ipcRenderer.send('quick:hide'),
  dragPet: (dx, dy) => ipcRenderer.send('pet:drag', dx, dy),
  dragStart: () => ipcRenderer.send('pet:drag-start'),
  dragEnd: () => ipcRenderer.send('pet:drag-end'),
  bubble: (text) => ipcRenderer.send('pet:bubble', text),
  playMove: (tier) => ipcRenderer.send('pet:move', { tier }),
  showBoard: () => ipcRenderer.send('board:show'),
  hideBoard: () => ipcRenderer.send('board:hide'),
  openPicker: () => ipcRenderer.send('picker:open'),
  quit: () => ipcRenderer.send('app:quit'),
  onState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('app:state', listener);
    return () => ipcRenderer.removeListener('app:state', listener);
  },
  onIdeaAdd: (callback) => {
    const listener = (_event, idea) => callback(idea);
    ipcRenderer.on('idea:add', listener);
    return () => ipcRenderer.removeListener('idea:add', listener);
  },
  onQuickFocus: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('quick:focus', listener);
    return () => ipcRenderer.removeListener('quick:focus', listener);
  },
  onBubble: (callback) => {
    const listener = (_event, text) => callback(text);
    ipcRenderer.on('pet:bubble', listener);
    return () => ipcRenderer.removeListener('pet:bubble', listener);
  },
  onMove: (callback) => {
    const listener = (_event, payload) => callback(payload || {});
    ipcRenderer.on('pet:move', listener);
    return () => ipcRenderer.removeListener('pet:move', listener);
  },
  onAwake: (callback) => {
    const listener = (_event, awake) => callback(!!awake);
    ipcRenderer.on('pet:awake', listener);
    return () => ipcRenderer.removeListener('pet:awake', listener);
  },
  onPickerOpen: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('picker:open', listener);
    return () => ipcRenderer.removeListener('picker:open', listener);
  }
});

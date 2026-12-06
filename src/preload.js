const { contextBridge, ipcRenderer } = require('electron');

// 仅向网页暴露发送“有新访客消息”的通知能力，不开放 Node 或 IPC 通道。
contextBridge.exposeInMainWorld('qsasaTray', {
  notifyNewMessage: () => ipcRenderer.send('qsasa-tray-new-message')
});

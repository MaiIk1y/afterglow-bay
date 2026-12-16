// 给游戏页面一个「退出游戏」接口（网页版没有这个对象，按钮会保持隐藏）
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', { quit: () => ipcRenderer.send('quit') });

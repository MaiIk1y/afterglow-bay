// 晚霞湾桌面版：用 Electron 打开游戏页面。游戏文件在 app/ 里，由 build.mjs 从网页版复制生成。
const { app, BrowserWindow, Menu, protocol, net, ipcMain, shell, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, 'app');

// 用自定义协议 app:// 提供游戏文件，ES 模块和存档（localStorage）都按普通网站的规则工作
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
// 声音不用等点击；电脑没有可用显卡时允许退回软件渲染（只加载本地文件，不会打开外部网页）
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

// 同时只开一个游戏窗口
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 600,
    title: '晚霞湾', backgroundColor: '#0b3a44', show: false,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // F11 切换全屏
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // 外部链接交给系统浏览器，窗口本身只显示游戏
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) e.preventDefault(); });
  win.loadURL('app://game/index.html');
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.whenReady().then(() => {
  if (process.platform === 'darwin') {
    // macOS 要有应用菜单，Cmd+Q 退出、Cmd+H 隐藏、Ctrl+Cmd+F 全屏这些快捷键才能用
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: app.name, submenu: [
        { role: 'about', label: '关于晚霞湾' },
        { type: 'separator' },
        { role: 'hide', label: '隐藏晚霞湾' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出晚霞湾' },
      ] },
      { label: '窗口', submenu: [
        { role: 'togglefullscreen', label: '进入或退出全屏' },
        { role: 'minimize', label: '最小化' },
      ] },
    ]));
  } else Menu.setApplicationMenu(null);
  // 游戏里没有输入框，关掉拼写检查，也就不会去网上下载词典
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  protocol.handle('app', req => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url).pathname));
    if (path.relative(ROOT, file).startsWith('..')) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  ipcMain.on('quit', () => app.quit());
  createWindow();
});
app.on('window-all-closed', () => app.quit());

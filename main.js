// Electron 主进程窗口与自动更新模块。
const { app, BrowserWindow, ipcMain, screen, powerMonitor, clipboard } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

// 独立应用标识。
const APP_ID = 'com.foxcabin.app';
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// 窗口画布与外框尺寸。
const W = 288 + 8;
const H = 216 + 8;

let win = null;

// 窗口位置与置顶偏好。
const prefsFile = () => path.join(app.getPath('userData'), 'window.json');
function loadPrefs() {
  try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch { return {}; }
}
function savePrefs(patch) {
  try { fs.writeFileSync(prefsFile(), JSON.stringify({ ...loadPrefs(), ...patch })); } catch {}
}

// 屏幕范围与默认右下角位置。
function corner() {
  const { workArea: a } = screen.getPrimaryDisplay();
  return { x: a.x + a.width - W - 24, y: a.y + a.height - H - 24 };
}
const onScreen = (x, y) => screen.getAllDisplays().some(({ workArea: b }) =>
  x + 40 > b.x && x < b.x + b.width - 40 && y >= b.y && y < b.y + b.height - 20);
const startPos = (prefs) => (prefs.x != null && onScreen(prefs.x, prefs.y) ? { x: prefs.x, y: prefs.y } : corner());

function keepOnScreen() {
  const [x, y] = win.getPosition();
  if (onScreen(x, y)) return;
  const c = corner();
  win.setBounds({ ...c, width: W, height: H });
  savePrefs(c);
}

// 置顶控制。
let pinned = true;
function setPinned(on) {
  pinned = on;
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(on, 'screen-saver');
}

// 显示并刷新窗口层级。
function reveal(focus) {
  if (!win || win.isDestroyed()) return;
  keepOnScreen();
  if (win.isMinimized()) win.restore();
  if (focus) win.show(); else win.showInactive();
  if (pinned) {
    win.setAlwaysOnTop(false);
    setPinned(true);
  }
  win.moveTop();
}

function createWindow() {
  const prefs = loadPrefs();
  const iconFile = path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  win = new BrowserWindow({
    ...startPos(prefs),
    width: W,
    height: H,
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: '#2a1a10',
    title: 'Fox Cabin',
    icon: iconFile,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
    },
  });
  if (process.platform === 'win32') {
    const relaunchCommand = app.isPackaged ? `"${process.execPath}"` : `"${process.execPath}" "${__dirname}"`;
    win.setAppDetails({
      appId: APP_ID,
      appIconPath: iconFile,
      appIconIndex: 0,
      relaunchCommand,
      relaunchDisplayName: 'Fox Cabin',
    });
  }
  setPinned(prefs.pinned ?? true);
  win.setMenu(null);
  win.loadFile('index.html');
  setTimeout(() => reveal(false), 4000);
}
ipcMain.on('app:ready', () => reveal(true));

// 休眠恢复与显示器变动监听。
function watchScreen() {
  const later = () => setTimeout(() => reveal(false), 1000);
  powerMonitor.on('resume', later);
  powerMonitor.on('unlock-screen', later);
  screen.on('display-added', later);
  screen.on('display-removed', later);
  screen.on('display-metrics-changed', later);
}

// 窗口边缘拖动。
let grab = null;
ipcMain.on('win:grab', (_e, sx, sy) => {
  if (!win || win.isDestroyed()) return;
  const [x, y] = win.getPosition();
  grab = { sx, sy, x, y };
});
ipcMain.on('win:drag', (_e, sx, sy) => {
  if (!grab || !win || win.isDestroyed()) return;
  win.setBounds({
    x: Math.round(grab.x + sx - grab.sx),
    y: Math.round(grab.y + sy - grab.sy),
    width: W,
    height: H,
  });
});
ipcMain.on('win:release', () => {
  if (!grab) return;
  grab = null;
  if (!win || win.isDestroyed()) return;
  const [x, y] = win.getPosition();
  savePrefs({ x, y });
});

// 右键菜单功能。
ipcMain.handle('win:isPinned', () => pinned);
ipcMain.handle('win:togglePin', () => {
  setPinned(!pinned);
  savePrefs({ pinned });
  return pinned;
});
ipcMain.on('app:quit', () => app.quit());
ipcMain.handle('app:copy', (_e, text) => { clipboard.writeText(String(text)); return true; });

// 开机自启同步。
const login = () => (app.isPackaged ? { path: process.execPath } : { path: process.execPath, args: [__dirname] });
function setAutoStart(on) {
  app.setLoginItemSettings({ ...login(), openAtLogin: on });
  savePrefs({ autoStart: on });
}
function syncAutoStart() {
  if (loadPrefs().autoStart ?? true) setAutoStart(true);
}
ipcMain.handle('app:isAutoStart', () => app.getLoginItemSettings(login()).openAtLogin);
ipcMain.handle('app:toggleAutoStart', () => {
  const on = !app.getLoginItemSettings(login()).openAtLogin;
  setAutoStart(on);
  return on;
});

// 基于 GitHub Releases 的自动更新控制。
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;

let updating = false;
function notifyUpdate(status) {
  if (win && !win.isDestroyed()) win.webContents.send('app:updateStatus', status);
}

function setupUpdater() {
  autoUpdater.on('error', () => {});
  autoUpdater.on('checking-for-update', () => notifyUpdate({ state: 'checking' }));
  autoUpdater.on('download-progress', (p) => notifyUpdate({ state: 'downloading', pct: Math.round(p.percent || 0) }));
  autoUpdater.on('update-downloaded', () => {
    notifyUpdate({ state: 'installing' });
    setTimeout(() => autoUpdater.quitAndInstall(false, true), 600);
  });
}

ipcMain.handle('app:update', () => {
  if (!app.isPackaged) return Promise.resolve({ ok: false, msg: '仅打包安装版支持自动更新' });
  if (updating) return Promise.resolve({ ok: false, msg: '正在检查更新' });
  updating = true;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      updating = false;
      autoUpdater.removeListener('update-not-available', onLatest);
      autoUpdater.removeListener('update-downloaded', onDone);
      autoUpdater.removeListener('error', onErr);
      resolve(res);
    };
    const onLatest = () => finish({ ok: true, latest: true });
    const onDone = () => finish({ ok: true, latest: false });
    const onErr = (err) => finish({ ok: false, msg: String((err && err.message) || err || '网络异常') });
    autoUpdater.once('update-not-available', onLatest);
    autoUpdater.once('update-downloaded', onDone);
    autoUpdater.once('error', onErr);
    autoUpdater.checkForUpdates().catch(onErr);
  });
});

// 单实例启动与生命周期管理。
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => { if (win) { reveal(true); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    setupUpdater();
    syncAutoStart();
    createWindow();
    watchScreen();
  });
} else {
  app.quit();
}

const { app, BrowserWindow, Menu, ipcMain, clipboard, screen, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const isWin = process.platform === 'win32';
const ud = (f) => path.join(app.getPath('userData'), f);
let win = null;
let updateState = { state: 'idle' };

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// ---------- data: %APPDATA%\Eric's Project Tracker\data.json ----------
ipcMain.on('data-load', (e) => {
  try { e.returnValue = fs.readFileSync(ud('data.json'), 'utf8'); } catch { e.returnValue = null; }
});
ipcMain.on('data-save', (e, json) => {
  try {
    const f = ud('data.json'), bak = ud('data.backup.json');
    if (fs.existsSync(f)) {
      const old = fs.existsSync(bak) ? fs.statSync(bak).mtimeMs : 0;
      if (Date.now() - old > 864e5) fs.copyFileSync(f, bak); // daily safety copy
    }
    fs.writeFileSync(f + '.tmp', json);
    fs.renameSync(f + '.tmp', f);
    e.returnValue = true;
  } catch (err) { e.returnValue = String(err); }
});
ipcMain.on('version', (e) => { e.returnValue = app.getVersion(); });
ipcMain.handle('copy', (_e, t) => clipboard.writeText(String(t)));
ipcMain.handle('open-data', () => shell.openPath(app.getPath('userData')));
const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : null);
ipcMain.on('window-opts', (_e, o) => {
  if (!win || !o) return;
  try { win.setAlwaysOnTop(!!o.onTop); } catch {}
  try { win.setOpacity(Math.min(1, Math.max(0.6, Number(o.opacity) || 1))); } catch {}
  if (app.isPackaged && isWin) {
    try { if (app.getLoginItemSettings().openAtLogin !== !!o.login) app.setLoginItemSettings({ openAtLogin: !!o.login }); } catch {}
  }
});
ipcMain.on('titlebar', (_e, color, symbolColor) => {
  if (!win || !hex(color) || !hex(symbolColor)) return;
  try { win.setTitleBarOverlay({ color, symbolColor, height: 40 }); win.setBackgroundColor(color); } catch {}
});

// ---------- auto-update from GitHub Releases ----------
function sendUpdate(s) { updateState = s; if (win && !win.isDestroyed()) win.webContents.send('update-state', s); }
function initUpdater() {
  if (!app.isPackaged) { updateState = { state: 'dev' }; return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdate({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => sendUpdate({ state: 'latest', checked: Date.now() }));
  autoUpdater.on('update-available', (i) => sendUpdate({ state: 'downloading', version: i.version, percent: 0 }));
  autoUpdater.on('download-progress', (p) => sendUpdate({ ...updateState, state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => sendUpdate({ state: 'ready', version: i.version }));
  autoUpdater.on('error', (err) => sendUpdate({ state: 'error', msg: String((err && err.message) || err).split('\n')[0] }));
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 4000);
  setInterval(check, 2 * 60 * 60 * 1000);
}
ipcMain.handle('update-state', () => updateState);
ipcMain.handle('update-check', async () => {
  if (!app.isPackaged) return { state: 'dev' };
  try { await autoUpdater.checkForUpdates(); } catch {}
  return updateState;
});
ipcMain.handle('update-install', () => { if (updateState.state === 'ready') setImmediate(() => autoUpdater.quitAndInstall(true, true)); });

// ---------- one-time cleanup of the old zip updater (eric-update command, PATH entry) ----------
function legacyCleanup() {
  if (!isWin || !app.isPackaged || fs.existsSync(ud('legacy-cleaned'))) return;
  try { fs.rmSync(ud('eric-update.ps1'), { force: true }); } catch {}
  try {
    const script = fs.readFileSync(path.join(__dirname, 'legacy-cleanup.ps1'), 'utf8');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 30000 }, (err) => { if (!err) fs.writeFileSync(ud('legacy-cleaned'), new Date().toISOString()); });
  } catch {}
}

// ---------- window (remembers size and position) ----------
function loadBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(ud('window.json'), 'utf8'));
    const area = screen.getDisplayMatching(b).workArea;
    if (b.x < area.x + area.width - 100 && b.y < area.y + area.height - 100 && b.x + b.width > area.x + 100) return b;
  } catch {}
  return null;
}
function create() {
  const b = loadBounds();
  win = new BrowserWindow({
    width: (b && b.width) || 1320, height: (b && b.height) || 860, x: b ? b.x : undefined, y: b ? b.y : undefined,
    minWidth: 1000, minHeight: 660, backgroundColor: '#0b0d17', title: "Eric's Project Tracker", show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0d0f1d', symbolColor: '#c9cdea', height: 40 },
    webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'preload.js') }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.once('ready-to-show', () => { if (b && b.maximized) win.maximize(); win.show(); });
  win.on('close', () => {
    try { fs.writeFileSync(ud('window.json'), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })); } catch {}
  });
}
app.whenReady().then(() => { create(); initUpdater(); legacyCleanup(); });
app.on('window-all-closed', () => app.quit());

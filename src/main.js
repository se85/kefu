const { app, BrowserWindow, Tray, Menu, nativeImage, shell, session } = require('electron');
const path = require('path');

const SUPPORT_URL = process.env.SUPPORT_URL || 'https://qsasa.hyperphp.com/admin/dashboard.php';

// 将 PNG 图标直接内置到主进程，避免 SVG 在 Windows 托盘中无法显示或打包路径丢失。
const TRAY_ICON_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAqklEQVR42mNgGAUDDBjxSaomv/5PLYtuzxVlJNoB1LSYkEOY6Gk5NvOZ6Gk5NnuYBjoRMtHb9+j2sRBSeGuOCMWWqaW8IRwCtLKckDlMtLackHmDJxEOGQegJyhCfKo6AGY4sTTVHQBLSMTSNIkCdMMJ8YdfIhw5DiA1O5FbHzCRW4lQqzJioUQzVaMAV6OR1m3DwZUI6RUKyPYwEdt+p1WzfMA7JqNgwAEAi4xPrLVu+u0AAAAASUVORK5CYII=';

let mainWindow = null;
let tray = null;
let isQuitting = false;

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }

  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray() {
  if (tray) return;

  const icon = nativeImage.createFromBuffer(Buffer.from(TRAY_ICON_BASE64, 'base64'));
  if (icon.isEmpty()) {
    console.error('QSASA system tray icon could not be loaded.');
    return;
  }

  tray = new Tray(icon);
  tray.setToolTip('QSASA 客服系统');

  const contextMenu = Menu.buildFromTemplate([
    { label: '打开客服系统', click: showMainWindow },
    { type: 'separator' },
    { label: '退出客服系统', click: () => {
      isQuitting = true;
      app.quit();
    } }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', showMainWindow);
  tray.on('double-click', showMainWindow);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'QSASA 客服系统',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  mainWindow.loadURL(SUPPORT_URL);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('http://') && !url.startsWith('https://')) event.preventDefault();
  });

  // 点击窗口关闭按钮时隐藏到系统托盘，不退出后台程序。
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(['notifications', 'media', 'clipboard-read'].includes(permission));
  });

  createTray();
  createWindow();

  app.on('activate', () => {
    showMainWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

// Windows 下关闭主窗口后继续驻留系统托盘，只有托盘菜单中的“退出”才结束进程。
app.on('window-all-closed', () => {});

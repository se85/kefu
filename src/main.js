const { app, BrowserWindow, Tray, Menu, nativeImage, shell, session, ipcMain } = require('electron');
const path = require('path');

const SUPPORT_URL = process.env.SUPPORT_URL || 'https://qsasa.hyperphp.com/admin/dashboard.php';

// Windows 托盘图标使用内置 PNG，避免打包后路径丢失。
const TRAY_ICON_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAqklEQVR42mNgGAUDDBjxSaomv/5PLYtuzxVlJNoB1LSYkEOY6Gk5NvOZ6Gk5NnuYBjoRMtHb9+j2sRBSeGuOCMWWqaW8IRwCtLKckDlMtLackHmDJxEOGQegJyhCfKo6AGY4sTTVHQBLSMTSNIkCdMMJ8YdfIhw5DiA1O5FbHzCRW4lQqzJioUQzVaMAV6OR1m3DwZUI6RUKyPYwEdt+p1WzfMA7JqNgwAEAi4xPrLVu+u0AAAAASUVORK5CYII=';
const TRAY_ALERT_ICON_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA90lEQVR4nO2XwRGDIBBFWScFcNASkk6sJClLK9lOsITkkA7ICWZnYWRxAMkk/6YC7wHCAKiKsdZa/g4AgD5fasLf8xx9TyUgKEFyvT+DHkhillHF4C4a0Y9EVOAoWALnEoFACziVGErBj2ZIF6kbvwpye2+WsaxAa/AhAQq/PV7R7xoxaxWIBRw8BuZSJiGhEX1Z0U8ogXMRjZiEK1VxK3YwHt6JpEBu7ylIUvf0fUAskLv8pOV3BXgj0kZz6n3PFPwFflOAbyA5W7G0nj+SnXEa2tYJ+p6CpgLbOu3eEUrH8foZAaXajQLlBCNQW4K3X+VuKAF3kw9Ei3LTps0U7gAAAABJRU5ErkJggg==';

let mainWindow = null;
let tray = null;
let isQuitting = false;
let trayUnread = false;
let trayFlashTimer = null;
let showingAlertIcon = false;

const normalTrayIcon = () => nativeImage.createFromBuffer(Buffer.from(TRAY_ICON_BASE64, 'base64'));
const alertTrayIcon = () => nativeImage.createFromBuffer(Buffer.from(TRAY_ALERT_ICON_BASE64, 'base64'));

function setTrayUnread(unread) {
  trayUnread = Boolean(unread);
  if (!tray) return;

  if (!trayUnread) {
    if (trayFlashTimer) clearInterval(trayFlashTimer);
    trayFlashTimer = null;
    showingAlertIcon = false;
    tray.setImage(normalTrayIcon());
    tray.setToolTip('QSASA 客服系统');
    return;
  }

  if (trayFlashTimer) return;
  showingAlertIcon = true;
  tray.setImage(alertTrayIcon());
  tray.setToolTip('有访客新消息 - QSASA 客服系统');
  trayFlashTimer = setInterval(() => {
    if (!tray || !trayUnread) return;
    showingAlertIcon = !showingAlertIcon;
    tray.setImage(showingAlertIcon ? alertTrayIcon() : normalTrayIcon());
  }, 550);
}

function showMainWindow() {
  // 客服打开主程序查看时，清除托盘闪烁提醒。
  setTrayUnread(false);
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }

  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function installVisitorMessageMonitor() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const monitorScript = `(() => {
    if (window.__qsasaTrayMonitorInstalled) return;
    window.__qsasaTrayMonitorInstalled = true;
    const originalFetch = window.fetch.bind(window);
    let knownCounts = null;

    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      try {
        const requestUrl = args[0] instanceof Request ? args[0].url : String(args[0]);
        const url = new URL(requestUrl, window.location.href);
        if (url.pathname.endsWith('/api.php') && url.searchParams.get('action') === 'admin_list') {
          const data = await response.clone().json();
          if (Array.isArray(data.conversations)) {
            const nextCounts = new Map(data.conversations.map(item => [
              Number(item.id), Number(item.visitor_count || 0)
            ]));
            if (knownCounts !== null) {
              let hasNewVisitorMessage = false;
              for (const [id, count] of nextCounts) {
                if ((knownCounts.has(id) && count > knownCounts.get(id)) ||
                    (!knownCounts.has(id) && count > 0)) {
                  hasNewVisitorMessage = true;
                  break;
                }
              }
              // 主程序正在前台供客服查看时，不启动托盘提醒。
              if (hasNewVisitorMessage && !document.hasFocus() &&
                  window.qsasaTray && typeof window.qsasaTray.notifyNewMessage === 'function') {
                window.qsasaTray.notifyNewMessage();
              }
            }
            knownCounts = nextCounts;
          }
        }
      } catch (_) {}
      return response;
    };
  })();`;
  mainWindow.webContents.executeJavaScript(monitorScript).catch(err => {
    console.error('QSASA tray message monitor injection failed:', err);
  });
}

function createTray() {
  if (tray) return;

  const icon = normalTrayIcon();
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
  mainWindow.webContents.on('did-finish-load', installVisitorMessageMonitor);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('http://') && !url.startsWith('https://')) event.preventDefault();
  });

  mainWindow.on('focus', () => setTrayUnread(false));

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

ipcMain.on('qsasa-tray-new-message', () => {
  // 即使主窗口仍存在，只要客服没有把它切到前台查看，就持续闪烁。
  if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isFocused()) {
    setTrayUnread(true);
  }
});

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
  if (trayFlashTimer) clearInterval(trayFlashTimer);
});

// Windows 下关闭主窗口后继续驻留系统托盘，只有托盘菜单中的“退出”才结束进程。
app.on('window-all-closed', () => {});

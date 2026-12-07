const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = process.argv.includes('--dev');
const PET_W = 168;
const PET_H = 176;
const ICON_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAfElEQVR42mNgGAWjAAf4f9n+Pzqmp/5RB4w6YPA64NFqpf+EMFUcQIxFpOKh5QBqOoSqpSG5eOg5gJqWUy0bgrCamgEYkyo36gCKHPAuLg6OiYlrXOpp4gBsPqa6AwZVLhiyZcHQLIqp5QiaNNHpZjkljqBbh4UuFg9bAADy0QQf+KxNzAAAAABJRU5ErkJggg==';
const ICON = nativeImage.createFromDataURL(ICON_DATA_URL);
const PRELOAD = path.join(__dirname, 'preload.js');
const PET_HTML = path.join(__dirname, '..', 'renderer', 'pet.html');
const BOARD_HTML = path.join(__dirname, '..', 'renderer', 'index.html');

const DEFAULT_STATE = {
  petId: 25,
  petName: '皮卡丘',
  spriteUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
  mode: 'walk',
  x: null,
  y: null
};

let settings = { ...DEFAULT_STATE };
let petWindow = null;
let boardWindow = null;
let tray = null;
let direction = 1;
let idleUntil = 0;
let dirty = false;
let saveTimer = null;

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf8');
    settings = { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch (_) {
    settings = { ...DEFAULT_STATE };
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2), 'utf8');
    dirty = false;
  } catch (error) {
    console.error('[IdeaCritter] Failed to save settings:', error);
  }
}

function persistSoon() {
  dirty = true;
}

function createPetWindow() {
  const display = screen.getPrimaryDisplay();
  const work = display.workArea;
  const startX = Number.isFinite(settings.x) ? settings.x : work.x + work.width - PET_W - 80;
  const startY = Number.isFinite(settings.y) ? settings.y : work.y + work.height - PET_H - 72;

  petWindow = new BrowserWindow({
    width: PET_W,
    height: PET_H,
    x: startX,
    y: startY,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    icon: ICON,
    webPreferences: {
      preload: PRELOAD,
      nodeIntegration: false,
      contextIsolation: true,
      devTools: isDev
    }
  });

  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  petWindow.loadFile(PET_HTML);
  if (isDev) petWindow.webContents.openDevTools({ mode: 'detach' });

  petWindow.on('closed', () => {
    petWindow = null;
  });
}

function createBoardWindow() {
  boardWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: 'IdeaCritter',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    backgroundColor: '#f5f6fa',
    icon: ICON,
    webPreferences: {
      preload: PRELOAD,
      nodeIntegration: false,
      contextIsolation: true,
      devTools: isDev
    }
  });

  boardWindow.loadFile(BOARD_HTML);
  if (isDev) boardWindow.webContents.openDevTools({ mode: 'detach' });

  boardWindow.on('close', (event) => {
    event.preventDefault();
    boardWindow.hide();
  });

  boardWindow.on('closed', () => {
    boardWindow = null;
  });
}

function showBoard() {
  if (!boardWindow || boardWindow.isDestroyed()) createBoardWindow();
  if (boardWindow.isVisible()) boardWindow.focus();
  else boardWindow.show();
}

function broadcastState() {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send('app:state', settings);
  }
  if (boardWindow && !boardWindow.isDestroyed()) {
    boardWindow.webContents.send('app:state', settings);
  }
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function setMode(mode) {
  if (!['idle', 'walk', 'run', 'swim'].includes(mode)) return;
  settings.mode = mode;
  if (mode === 'swim' && petWindow && !petWindow.isDestroyed()) {
    const bounds = petWindow.getBounds();
    const display = screen.getDisplayMatching(bounds);
    const work = display.workArea;
    const targetY = work.y + work.height - PET_H - 14;
    petWindow.setPosition(bounds.x, targetY);
    settings.y = targetY;
  }
  saveSettings();
  broadcastState();
}

function buildTrayMenu() {
  const modeLabel = { idle: '原地待命', walk: '散步', run: '奔跑', swim: '游泳' }[settings.mode] || '散步';
  return Menu.buildFromTemplate([
    { label: '打开 IdeaCritter 面板', click: showBoard },
    { type: 'separator' },
    { label: `当前伙伴：${settings.petName || '未选择'}`, enabled: false },
    {
      label: `宠物状态：${modeLabel}`,
      submenu: [
        { label: '原地待命', type: 'radio', checked: settings.mode === 'idle', click: () => setMode('idle') },
        { label: '散步', type: 'radio', checked: settings.mode === 'walk', click: () => setMode('walk') },
        { label: '奔跑', type: 'radio', checked: settings.mode === 'run', click: () => setMode('run') },
        { label: '游泳', type: 'radio', checked: settings.mode === 'swim', click: () => setMode('swim') }
      ]
    },
    { label: '换一只宠物', click: () => { showBoard(); boardWindow.webContents.send('picker:open'); } },
    { label: '回到右下角', click: () => {
      if (!petWindow || petWindow.isDestroyed()) return;
      const display = screen.getDisplayMatching(petWindow.getBounds());
      const work = display.workArea;
      const x = work.x + work.width - PET_W - 80;
      const y = work.y + work.height - PET_H - (settings.mode === 'swim' ? 14 : 72);
      petWindow.setPosition(x, y);
      settings.x = x;
      settings.y = y;
      saveSettings();
    } },
    { type: 'separator' },
    { label: '退出 IdeaCritter', click: () => app.quit() }
  ]);
}

function createTray() {
  tray = new Tray(ICON);
  tray.setToolTip('IdeaCritter');
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', showBoard);
}

function clampPetPosition(x, y) {
  if (!petWindow || petWindow.isDestroyed()) return { x, y, blocked: false };
  const display = screen.getDisplayMatching({ x, y, width: PET_W, height: PET_H });
  const work = display.workArea;
  let blocked = false;
  let nextX = Math.max(work.x, Math.min(x, work.x + work.width - PET_W));
  let nextY = Math.max(work.y, Math.min(y, work.y + work.height - PET_H));
  if (nextX !== x) {
    blocked = true;
    direction = x < work.x ? 1 : -1;
  }
  if (settings.mode === 'swim') {
    const laneY = work.y + work.height - PET_H - 14;
    nextY = Math.min(nextY, laneY);
  }
  return { x: Math.round(nextX), y: Math.round(nextY), blocked };
}

function movePet(dx, dy) {
  if (!petWindow || petWindow.isDestroyed()) return false;
  const [x, y] = petWindow.getPosition();
  const next = clampPetPosition(x + dx, y + dy);
  petWindow.setPosition(next.x, next.y);
  settings.x = next.x;
  settings.y = next.y;
  persistSoon();
  return next.blocked;
}

function startMovementLoop() {
  setInterval(() => {
    if (!petWindow || petWindow.isDestroyed()) return;
    if (settings.mode === 'idle' || Date.now() < idleUntil) return;
    const now = Date.now();
    const speed = settings.mode === 'run' ? 2.6 : settings.mode === 'swim' ? 1.1 : 0.7;
    const dx = speed * direction;
    const dy = settings.mode === 'swim' ? Math.sin(now / 360) * 0.7 : 0;
    if (movePet(dx, dy)) idleUntil = now + 400;
  }, 33);
}

function registerIpc() {
  ipcMain.handle('app:get-state', () => settings);

  ipcMain.handle('app:set-state', (_event, patch) => {
    if (!patch || typeof patch !== 'object') return settings;
    const allowed = ['petId', 'petName', 'spriteUrl', 'mode'];
    allowed.forEach((key) => {
      if (patch[key] !== undefined) settings[key] = patch[key];
    });
    if (patch.mode) setMode(patch.mode);
    else {
      saveSettings();
      broadcastState();
    }
    return settings;
  });

  ipcMain.on('pet:drag', (_event, dx, dy) => {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    idleUntil = Date.now() + 1200;
    movePet(dx, dy);
  });

  ipcMain.on('pet:bubble', (_event, text) => {
    if (!petWindow || petWindow.isDestroyed()) return;
    petWindow.webContents.send('pet:bubble', String(text || '').slice(0, 90));
  });

  ipcMain.on('board:show', showBoard);
  ipcMain.on('board:hide', () => boardWindow && boardWindow.hide());
  ipcMain.on('picker:open', () => {
    showBoard();
    boardWindow.webContents.send('picker:open');
  });
  ipcMain.on('app:quit', () => app.quit());
}

app.whenReady().then(() => {
  loadSettings();
  registerIpc();
  createTray();
  createPetWindow();
  createBoardWindow();
  startMovementLoop();
  saveTimer = setInterval(() => {
    if (dirty) saveSettings();
  }, 4000);

  app.on('activate', () => showBoard());
});

app.on('window-all-closed', (event) => {
  event.preventDefault();
});

app.on('before-quit', () => {
  if (saveTimer) clearInterval(saveTimer);
  if (dirty) saveSettings();
});

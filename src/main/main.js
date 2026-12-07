const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = process.argv.includes('--dev');
const PET_W = 168;
const PET_H = 176;
const QUICK_W = 560;
const QUICK_H = 96;
const DEFAULT_SHORTCUT = 'CommandOrControl+Shift+I';
const ICON_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAfElEQVR42mNgGAWjAAf4f9n+Pzqmp/5RB4w6YPA64NFqpf+EMFUcQIxFpOKh5QBqOoSqpSG5eOg5gJqWUy0bgrCamgEYkyo36gCKHPAuLg6OiYlrXOpp4gBsPqa6AwZVLhiyZcHQLIqp5QiaNNHpZjkljqBbh4UuFg9bAADy0QQf+KxNzAAAAABJRU5ErkJggg==';
const ICON = nativeImage.createFromDataURL(ICON_DATA_URL);
const PRELOAD = path.join(__dirname, 'preload.js');
const PET_HTML = path.join(__dirname, '..', 'renderer', 'pet.html');
const BOARD_HTML = path.join(__dirname, '..', 'renderer', 'index.html');
const QUICK_HTML = path.join(__dirname, '..', 'renderer', 'quick.html');

const DEFAULT_STATE = {
  petId: 25,
  petName: '皮卡丘',
  spriteUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
  petTypes: ['electric'],
  mode: 'walk',
  shortcut: DEFAULT_SHORTCUT,
  x: null,
  y: null,
  pendingIdeas: []
};

let settings = { ...DEFAULT_STATE };
let petWindow = null;
let boardWindow = null;
let quickWindow = null;
let tray = null;
let direction = 1;
let idleUntil = 0;
let dirty = false;
let saveTimer = null;
let watchdogTimer = null;
let boardReady = false;
let pendingPickerOpen = false;
let isQuitting = false;
let shortcutActive = false;

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    settings = { ...DEFAULT_STATE, ...parsed };
  } catch (_) {
    settings = { ...DEFAULT_STATE };
  }
  if (!Array.isArray(settings.petTypes)) settings.petTypes = ['normal'];
  if (!Array.isArray(settings.pendingIdeas)) settings.pendingIdeas = [];
  if (!settings.shortcut) settings.shortcut = DEFAULT_SHORTCUT;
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

  petWindow.setAlwaysOnTop(true, 'screen-saver');
  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  petWindow.loadFile(PET_HTML);
  petWindow.show();
  if (isDev) petWindow.webContents.openDevTools({ mode: 'detach' });

  petWindow.on('closed', () => {
    petWindow = null;
    if (!isQuitting) setTimeout(ensurePetVisible, 300);
  });
}

function createBoardWindow() {
  boardReady = false;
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

  boardWindow.webContents.on('did-finish-load', () => {
    boardReady = true;
    if (pendingPickerOpen) {
      pendingPickerOpen = false;
      boardWindow.webContents.send('picker:open');
    }
    flushPendingIdeas();
  });

  boardWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    boardWindow.hide();
  });

  boardWindow.on('closed', () => {
    boardWindow = null;
    boardReady = false;
  });
}

function createQuickWindow() {
  quickWindow = new BrowserWindow({
    width: QUICK_W,
    height: QUICK_H,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    icon: ICON,
    webPreferences: {
      preload: PRELOAD,
      nodeIntegration: false,
      contextIsolation: true,
      devTools: isDev
    }
  });

  quickWindow.setAlwaysOnTop(true, 'screen-saver');
  quickWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  quickWindow.loadFile(QUICK_HTML);

  quickWindow.on('blur', () => quickWindow && quickWindow.hide());
  quickWindow.on('closed', () => { quickWindow = null; });
}

function showQuickCapture() {
  ensurePetVisible();
  if (!quickWindow || quickWindow.isDestroyed()) createQuickWindow();
  const display = screen.getDisplayMatching({ x: settings.x || 0, y: settings.y || 0, width: PET_W, height: PET_H });
  const work = display.workArea;
  const x = Math.round(work.x + (work.width - QUICK_W) / 2);
  const y = Math.round(work.y + Math.max(72, work.height * 0.18));
  quickWindow.setPosition(x, y);
  quickWindow.show();
  quickWindow.focus();
  quickWindow.webContents.send('quick:focus');
}

function registerShortcut(shortcut) {
  const target = shortcut || DEFAULT_SHORTCUT;
  if (settings.shortcut === target && globalShortcut.isRegistered(target)) {
    shortcutActive = true;
    return true;
  }

  // 先注册新键，成功后再释放旧键：新键被占用时旧键仍然可用，不会两头落空
  const previous = settings.shortcut && settings.shortcut !== target ? settings.shortcut : null;
  const ok = globalShortcut.register(target, showQuickCapture);
  if (!ok) {
    console.warn('[IdeaCritter] Failed to register shortcut:', target);
    if (previous && !globalShortcut.isRegistered(previous)) {
      globalShortcut.register(previous, showQuickCapture);
    }
    shortcutActive = previous ? globalShortcut.isRegistered(previous) : false;
    return false;
  }

  if (previous) globalShortcut.unregister(previous);
  settings.shortcut = target;
  shortcutActive = true;
  return true;
}

function formatShortcut(accelerator) {
  const source = String(accelerator || DEFAULT_SHORTCUT);
  if (process.platform !== 'darwin') {
    return source.replace('CommandOrControl', 'Ctrl').replace('Command', 'Ctrl');
  }
  const glyphs = {
    CommandOrControl: '⌘',
    Command: '⌘',
    Cmd: '⌘',
    Super: '⌘',
    Control: '⌃',
    Ctrl: '⌃',
    Alt: '⌥',
    Option: '⌥',
    Shift: '⇧'
  };
  return source
    .split('+')
    .map((part) => glyphs[part] || part.toUpperCase())
    .join('');
}

function showBoard() {
  if (!boardWindow || boardWindow.isDestroyed()) createBoardWindow();
  if (boardWindow.isVisible()) boardWindow.focus();
  else boardWindow.show();
}

function requestPickerOpen() {
  if (boardReady && boardWindow && !boardWindow.isDestroyed()) {
    boardWindow.webContents.send('picker:open');
  } else {
    pendingPickerOpen = true;
  }
  showBoard();
}

function quitApp() {
  isQuitting = true;
  globalShortcut.unregisterAll();
  [quickWindow, boardWindow, petWindow].forEach((window) => {
    if (window && !window.isDestroyed()) window.destroy();
  });
  app.quit();
}

function ensurePetVisible() {
  if (isQuitting) return;
  if (!petWindow || petWindow.isDestroyed()) {
    createPetWindow();
    return;
  }
  if (!petWindow.isVisible()) petWindow.show();
  petWindow.setAlwaysOnTop(true, 'screen-saver');
  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}

function publicState() {
  return { ...settings, appVersion: app.getVersion(), shortcutActive };
}

function broadcastState() {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send('app:state', publicState());
  }
  if (boardWindow && !boardWindow.isDestroyed()) {
    boardWindow.webContents.send('app:state', publicState());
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
  const shortcutLabel = formatShortcut(settings.shortcut);
  return Menu.buildFromTemplate([
    {
      label: shortcutActive ? `一键收灵感（${shortcutLabel}）` : '一键收灵感（快捷键被占用，点这里打开）',
      click: showQuickCapture
    },
    { label: '打开 IdeaCritter 面板', click: showBoard },
    { type: 'separator' },
    { label: `当前伙伴：${settings.petName || '未选择'}`, enabled: false },
    { label: '宠物常驻桌面 · 已开启', enabled: false },
    {
      label: `宠物状态：${modeLabel}`,
      submenu: [
        { label: '原地待命', type: 'radio', checked: settings.mode === 'idle', click: () => setMode('idle') },
        { label: '散步', type: 'radio', checked: settings.mode === 'walk', click: () => setMode('walk') },
        { label: '奔跑', type: 'radio', checked: settings.mode === 'run', click: () => setMode('run') },
        { label: '游泳', type: 'radio', checked: settings.mode === 'swim', click: () => setMode('swim') }
      ]
    },
    { label: '换一只宠物', click: requestPickerOpen },
    { label: '显示 / 复位桌面宠物', click: () => {
      ensurePetVisible();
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
    { label: '退出 IdeaCritter', click: quitApp }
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

function startPetWatchdog() {
  watchdogTimer = setInterval(() => {
    ensurePetVisible();
    if (petWindow && !petWindow.isDestroyed()) {
      const [x, y] = petWindow.getPosition();
      const next = clampPetPosition(x, y);
      if (next.x !== x || next.y !== y) petWindow.setPosition(next.x, next.y);
    }
  }, 1500);
}

function makeIdea(payload) {
  const title = String((payload && payload.title) || '').trim();
  if (!title) return null;
  const now = Date.now();
  return {
    id: 'idea-' + now + '-' + Math.random().toString(36).slice(2, 7),
    title,
    note: '',
    tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 6) : [],
    status: 'idea',
    priority: 'medium',
    demo: false,
    createdAt: now,
    updatedAt: now
  };
}

function flushPendingIdeas() {
  if (!boardReady || !boardWindow || boardWindow.isDestroyed() || !settings.pendingIdeas.length) return;
  const queue = settings.pendingIdeas.slice();
  settings.pendingIdeas = [];
  saveSettings();
  queue.forEach((idea) => boardWindow.webContents.send('idea:add', idea));
}

const MOVE_TIERS = ['mini', 'normal', 'ultimate'];

function playMove(tier) {
  const level = MOVE_TIERS.includes(tier) ? tier : 'mini';
  if (!petWindow || petWindow.isDestroyed()) return;
  petWindow.webContents.send('pet:move', { tier: level });
}

function deliverIdea(idea) {
  if (!idea) return;
  settings.pendingIdeas.push(idea);
  saveSettings();
  flushPendingIdeas();
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send('pet:bubble', '接住啦！这个灵感我先帮你收好。');
  }
  playMove('mini');
}

function registerIpc() {
  ipcMain.handle('app:get-state', () => publicState());

  ipcMain.handle('app:set-state', (_event, patch) => {
    if (!patch || typeof patch !== 'object') return publicState();
    const allowed = ['petId', 'petName', 'spriteUrl', 'petTypes', 'mode'];
    allowed.forEach((key) => {
      if (patch[key] !== undefined) settings[key] = patch[key];
    });
    if (!Array.isArray(settings.petTypes)) settings.petTypes = ['normal'];

    if (patch.shortcut && patch.shortcut !== settings.shortcut) {
      registerShortcut(patch.shortcut);
    }

    if (patch.mode) setMode(patch.mode);
    else {
      saveSettings();
      broadcastState();
    }
    return publicState();
  });

  ipcMain.on('idea:quick-add', (_event, payload) => deliverIdea(makeIdea(payload)));
  ipcMain.on('quick:hide', () => {
    if (quickWindow && !quickWindow.isDestroyed()) quickWindow.hide();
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

  ipcMain.on('pet:move', (_event, payload) => {
    playMove(payload && payload.tier);
  });

  ipcMain.on('board:show', showBoard);
  ipcMain.on('board:hide', () => boardWindow && boardWindow.hide());
  ipcMain.on('picker:open', requestPickerOpen);
  ipcMain.on('app:quit', quitApp);
}

app.whenReady().then(() => {
  loadSettings();
  registerIpc();
  registerShortcut(settings.shortcut);
  createTray();
  createPetWindow();
  createBoardWindow();
  createQuickWindow();
  startMovementLoop();
  startPetWatchdog();
  saveTimer = setInterval(() => {
    if (dirty) saveSettings();
  }, 4000);

  screen.on('display-added', ensurePetVisible);
  screen.on('display-removed', ensurePetVisible);
  screen.on('display-metrics-changed', ensurePetVisible);

  app.on('activate', () => {
    ensurePetVisible();
    showBoard();
  });
});

app.on('window-all-closed', (event) => {
  if (isQuitting) return;
  event.preventDefault();
  ensurePetVisible();
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  if (saveTimer) clearInterval(saveTimer);
  if (watchdogTimer) clearInterval(watchdogTimer);
  if (dirty) saveSettings();
});

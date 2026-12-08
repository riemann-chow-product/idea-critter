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
  scene: 'ground',
  focusMode: false,
  shortcut: DEFAULT_SHORTCUT,
  x: null,
  y: null,
  pendingIdeas: []
};

const SCENES = ['ground', 'air', 'water'];
const SCENE_SPEED = { ground: 0.7, air: 1.05, water: 0.55 };
const WATER_TYPES = ['water', 'ice'];
const HOVER_TYPES = ['flying', 'psychic', 'ghost', 'dragon', 'fairy', 'bug'];

// 交互：默认整扇窗口穿透，光标主动停在精灵本体上才临时接管点击
const HOVER_DELAY = 220;
const HOVER_ENTER_PAD = 4;
const HOVER_EXIT_PAD = 16;
const DRAG_RELEASE_GRACE = 450;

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
let sceneLockUntil = 0;
let nextSceneSwitchAt = 0;
let glideTimer = null;
let dashUntil = 0;
let hoverTimer = null;
let pointerInteractive = false;
let pointerOnBody = false;
let pointerEnteredAt = 0;
let lastCursor = null;
let lastCursorMovedAt = 0;
let dragging = false;
let dragGraceUntil = 0;

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  let parsed = null;
  try {
    parsed = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    settings = { ...DEFAULT_STATE, ...parsed };
  } catch (_) {
    settings = { ...DEFAULT_STATE };
  }
  // 0.0.3 及更早版本存的是 mode，迁移到 scene
  if (!parsed || !SCENES.includes(parsed.scene)) {
    settings.scene = parsed && parsed.mode === 'swim' ? 'water' : 'ground';
  }
  delete settings.mode;
  if (!Array.isArray(settings.petTypes)) settings.petTypes = ['normal'];
  if (!Array.isArray(settings.pendingIdeas)) settings.pendingIdeas = [];
  if (!settings.shortcut) settings.shortcut = DEFAULT_SHORTCUT;
  if (settings.focusMode) idleUntil = Date.now() + 24 * 60 * 60 * 1000;
}

function petAbilities(types) {
  const list = Array.isArray(types) ? types : settings.petTypes || [];
  const normalized = list.map((type) => String(type || '').toLowerCase());
  return {
    ground: true,
    air: true,
    water: normalized.some((type) => WATER_TYPES.includes(type)),
    airStyle: normalized.some((type) => HOVER_TYPES.includes(type)) ? 'hover' : 'hop'
  };
}

function sceneY(scene, work) {
  if (scene === 'water') return work.y + work.height - PET_H - 14;
  if (scene === 'air') return work.y + Math.round(work.height * 0.3);
  return work.y + work.height - PET_H - 72;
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
  const startY = Number.isFinite(settings.y) ? settings.y : sceneY(settings.scene, work);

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
  // 关键：默认整扇窗口不接收点击，底下的应用该怎么用怎么用
  pointerInteractive = false;
  pointerOnBody = false;
  pointerEnteredAt = 0;
  petWindow.setIgnoreMouseEvents(true);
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
  return {
    ...settings,
    appVersion: app.getVersion(),
    shortcutActive,
    petAbilities: petAbilities()
  };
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

function glideTo(targetX, targetY, duration) {
  if (!petWindow || petWindow.isDestroyed()) return;
  const [startX, startY] = petWindow.getPosition();
  const dx = Math.round(targetX) - startX;
  const dy = Math.round(targetY) - startY;
  if (!dx && !dy) return;
  const span = duration || 340;
  const startedAt = Date.now();
  idleUntil = startedAt + span + 80;
  if (glideTimer) clearInterval(glideTimer);
  glideTimer = setInterval(() => {
    if (!petWindow || petWindow.isDestroyed()) {
      clearInterval(glideTimer);
      glideTimer = null;
      return;
    }
    const t = Math.min(1, (Date.now() - startedAt) / span);
    const eased = 1 - Math.pow(1 - t, 3);
    const nx = Math.round(startX + dx * eased);
    const ny = Math.round(startY + dy * eased);
    petWindow.setPosition(nx, ny);
    settings.x = nx;
    settings.y = ny;
    if (t >= 1) {
      clearInterval(glideTimer);
      glideTimer = null;
      persistSoon();
    }
  }, 16);
}

function setScene(scene, options) {
  const opts = options || {};
  if (!SCENES.includes(scene)) return false;
  const abilities = petAbilities();
  const target = abilities[scene] === false ? 'ground' : scene;
  const changed = settings.scene !== target;
  settings.scene = target;

  const now = Date.now();
  // 手动选过的场景锁三分钟，之后交还给精灵自己决定
  if (!opts.auto) sceneLockUntil = now + 180000;
  scheduleNextSceneSwitch(7000, 15000);

  if (petWindow && !petWindow.isDestroyed()) {
    const [x] = petWindow.getPosition();
    const work = screen.getDisplayMatching(petWindow.getBounds()).workArea;
    glideTo(x, sceneY(target, work), opts.auto ? 420 : 340);
  }

  saveSettings();
  broadcastState();
  return changed;
}

function scheduleNextSceneSwitch(minDelay, maxDelay) {
  const min = Number.isFinite(minDelay) ? minDelay : 6000;
  const max = Number.isFinite(maxDelay) ? maxDelay : 12000;
  nextSceneSwitchAt = Date.now() + min + Math.random() * (max - min);
}

function maybeSwitchScene(now) {
  if (now < sceneLockUntil || now < nextSceneSwitchAt) return;
  const abilities = petAbilities();
  const pool = ['ground', 'air', 'air'];
  if (abilities.water) pool.push('water');
  const candidates = pool.filter((scene) => scene !== settings.scene);
  // 三分之一的机会什么都不做，让它自己待一会儿
  if (!candidates.length || Math.random() < 0.34) {
    scheduleNextSceneSwitch(5000, 11000);
    return;
  }
  const next = candidates[Math.floor(Math.random() * candidates.length)];
  setScene(next, { auto: true });
}

function buildTrayMenu() {
  const sceneLabel = { ground: '地上', air: '天上', water: '水里' }[settings.scene] || '地上';
  const abilities = petAbilities();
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
      label: `它在哪：${sceneLabel}`,
      submenu: [
        { label: '地上', type: 'radio', checked: settings.scene === 'ground', click: () => setScene('ground') },
        { label: '天上', type: 'radio', checked: settings.scene === 'air', click: () => setScene('air') },
        {
          label: abilities.water ? '水里' : '水里（这只精灵不会游泳）',
          type: 'radio',
          enabled: abilities.water,
          checked: settings.scene === 'water',
          click: () => setScene('water')
        }
      ]
    },
    { label: '换一只宠物', click: requestPickerOpen },
    {
      label: settings.focusMode ? '专注模式 · 已开启（点此关闭）' : '专注模式（让它停住，不挡点击）',
      type: 'checkbox',
      checked: !!settings.focusMode,
      click: () => setFocusMode(!settings.focusMode)
    },
    { label: '显示 / 复位桌面宠物', click: () => {
      ensurePetVisible();
      if (!petWindow || petWindow.isDestroyed()) return;
      const display = screen.getDisplayMatching(petWindow.getBounds());
      const work = display.workArea;
      const x = work.x + work.width - PET_W - 80;
      glideTo(x, sceneY(settings.scene, work), 300);
      saveSettings();
    } },
    { type: 'separator' },
    { label: '退出 IdeaCritter', click: quitApp }
  ]);
}

function setFocusMode(on) {
  settings.focusMode = !!on;
  if (settings.focusMode) {
    idleUntil = Date.now() + 24 * 60 * 60 * 1000;
    if (glideTimer) {
      clearInterval(glideTimer);
      glideTimer = null;
    }
    setPointerInteractive(false);
  } else {
    idleUntil = 0;
    scheduleNextSceneSwitch(3000, 8000);
  }
  saveSettings();
  broadcastState();
}

function createTray() {
  tray = new Tray(ICON);
  tray.setToolTip('IdeaCritter');
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', showBoard);
}

function clampPetPosition(x, y, freeY) {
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
  if (!freeY) {
    if (settings.scene === 'air') {
      const top = work.y + Math.round(work.height * 0.12);
      const bottom = work.y + Math.round(work.height * 0.58);
      nextY = Math.max(top, Math.min(nextY, bottom));
    } else {
      // 地面和水面是一条线：离开就慢慢落回去，不硬跳
      const target = sceneY(settings.scene, work);
      const diff = target - nextY;
      nextY = Math.abs(diff) <= 3 ? target : nextY + Math.sign(diff) * 3;
    }
  }
  return { x: Math.round(nextX), y: Math.round(nextY), blocked };
}

function movePet(dx, dy, freeY) {
  if (!petWindow || petWindow.isDestroyed()) return false;
  const [x, y] = petWindow.getPosition();
  const next = clampPetPosition(x + dx, y + dy, freeY);
  petWindow.setPosition(next.x, next.y);
  settings.x = next.x;
  settings.y = next.y;
  persistSoon();
  return next.blocked;
}

function startMovementLoop() {
  setInterval(() => {
    if (!petWindow || petWindow.isDestroyed()) return;
    if (settings.focusMode) return;
    const now = Date.now();
    if (now < idleUntil) return;
    maybeSwitchScene(now);
    if (glideTimer) return;
    const scene = settings.scene;
    const speed = (SCENE_SPEED[scene] || 0.7) * (now < dashUntil ? 3.2 : 1);
    const dx = speed * direction;
    const dy = scene === 'air' ? Math.sin(now / 620) * 0.45 : 0;
    if (movePet(dx, dy)) idleUntil = now + 400;
    if (Math.random() < 0.0009) dashUntil = now + 900 + Math.random() * 700;
  }, 33);
}

function startPetWatchdog() {
  watchdogTimer = setInterval(() => {
    ensurePetVisible();
    if (petWindow && !petWindow.isDestroyed()) {
      const [x, y] = petWindow.getPosition();
      const next = clampPetPosition(x, y, Date.now() < idleUntil);
      if (next.x !== x || next.y !== y) petWindow.setPosition(next.x, next.y);
    }
  }, 1500);
}

function setPointerInteractive(next) {
  if (!petWindow || petWindow.isDestroyed()) return;
  if (pointerInteractive === next) return;
  pointerInteractive = next;
  // forward: true 让光标移动事件仍能送到渲染层，方便画「可点」提示
  petWindow.setIgnoreMouseEvents(!next, { forward: true });
  if (petWindow.webContents && !petWindow.webContents.isDestroyed()) {
    petWindow.webContents.send('pet:awake', next);
  }
}

function cursorOnPetBody(cursor, pad) {
  if (!petWindow || petWindow.isDestroyed() || !cursor) return false;
  const [x, y] = petWindow.getPosition();
  // 精灵本体是 104×104，水平居中；地面/天上距底 24px，水里是 -8px（会被窗口裁掉一截）
  const left = x + (PET_W - 104) / 2;
  const top = y + (settings.scene === 'water' ? PET_H + 8 - 104 : PET_H - 24 - 104);
  return cursor.x >= left - pad && cursor.x <= left + 104 + pad &&
    cursor.y >= top - pad && cursor.y <= top + 104 + pad;
}

function startHoverWatcher() {
  hoverTimer = setInterval(() => {
    if (!petWindow || petWindow.isDestroyed()) return;
    const now = Date.now();

    if (settings.focusMode) {
      if (pointerInteractive) setPointerInteractive(false);
      return;
    }

    if (dragging || now < dragGraceUntil) {
      if (!pointerInteractive) setPointerInteractive(true);
      pointerOnBody = true;
      return;
    }
    // 宽限期结束就收回交互权：光标没再动过的话，必须重新「停一下」才能唤醒
    if (dragGraceUntil) {
      dragGraceUntil = 0;
      pointerOnBody = false;
      pointerEnteredAt = 0;
      setPointerInteractive(false);
      return;
    }

    const cursor = screen.getCursorScreenPoint();
    const moved = Boolean(cursor) && (!lastCursor || cursor.x !== lastCursor.x || cursor.y !== lastCursor.y);
    if (moved) {
      lastCursor = { x: cursor.x, y: cursor.y };
      lastCursorMovedAt = now;
    }

    const onBody = cursorOnPetBody(cursor, pointerOnBody ? HOVER_EXIT_PAD : HOVER_ENTER_PAD);
    if (onBody !== pointerOnBody) {
      pointerOnBody = onBody;
      if (!onBody) {
        pointerEnteredAt = 0;
        setPointerInteractive(false);
      }
    }

    if (!pointerOnBody || pointerInteractive) return;
    // 精灵自己走到静止光标下面不算「你在找它」：必须是光标真的移动到它身上
    if (moved && !pointerEnteredAt) pointerEnteredAt = now;
    if (!pointerEnteredAt || now - pointerEnteredAt < HOVER_DELAY) return;
    setPointerInteractive(true);
  }, 60);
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
    const previousPetId = settings.petId;
    if (patch.focusMode !== undefined && !!patch.focusMode !== !!settings.focusMode) {
      setFocusMode(patch.focusMode);
    }
    const allowed = ['petId', 'petName', 'spriteUrl', 'petTypes'];
    allowed.forEach((key) => {
      if (patch[key] !== undefined) settings[key] = patch[key];
    });
    if (!Array.isArray(settings.petTypes)) settings.petTypes = ['normal'];
    const petChanged = patch.petId !== undefined && patch.petId !== previousPetId;

    if (patch.shortcut && patch.shortcut !== settings.shortcut) {
      registerShortcut(patch.shortcut);
    }

    if (patch.scene && patch.scene !== settings.scene) {
      setScene(patch.scene);
    } else if (petChanged && petAbilities()[settings.scene] === false) {
      // 新伙伴去不了它现在待的地方（比如电系换到水里），回到地面
      setScene('ground', { auto: true });
    } else {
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
    movePet(dx, dy, true);
  });

  ipcMain.on('pet:drag-start', () => {
    dragging = true;
    setPointerInteractive(true);
  });

  ipcMain.on('pet:drag-end', () => {
    if (!dragging) return;
    dragging = false;
    // 松手后短暂保留交互，免得「点了却穿透」；之后 watchdog 会交给悬停逻辑
    dragGraceUntil = Date.now() + DRAG_RELEASE_GRACE;
    pointerEnteredAt = 0;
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
  // 先在自己该在的场景里待一会儿，再开始到处串
  scheduleNextSceneSwitch(6000, 12000);
  startMovementLoop();
  startPetWatchdog();
  startHoverWatcher();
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
  if (hoverTimer) clearInterval(hoverTimer);
  if (glideTimer) clearInterval(glideTimer);
  if (dirty) saveSettings();
});

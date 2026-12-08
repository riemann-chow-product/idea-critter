(function () {
  'use strict';

  const stage = document.getElementById('pet-stage');
  const sprite = document.getElementById('pet-sprite');
  const bubble = document.getElementById('bubble');
  const effects = document.getElementById('effects');
  const moveFlash = document.getElementById('move-flash');
  const moveRing = document.getElementById('move-ring');

  const TYPE_SET = new Set([
    'electric', 'fire', 'water', 'grass', 'poison', 'ice', 'flying', 'psychic',
    'ghost', 'rock', 'ground', 'fighting', 'bug', 'dragon', 'fairy', 'steel', 'dark', 'normal'
  ]);

  const EFFECT_GLYPHS = {
    electric: '✦', fire: '•', water: '○', grass: '❧', poison: '◌', ice: '◇',
    flying: '⌇', psychic: '✧', ghost: '◍', rock: '◆', ground: '▪',
    fighting: '✦', bug: '✱', dragon: '✧', fairy: '✦', steel: '◆', dark: '●', normal: '·'
  };

  let state = {
    petId: 25,
    petName: '皮卡丘',
    spriteUrl: '',
    petTypes: ['electric'],
    scene: 'ground',
    petAbilities: { ground: true, air: true, water: false, airStyle: 'hop' }
  };
  let bubbleTimer = null;
  let lastEffectAt = 0;
  let moveSet = null;
  let moveSetFor = 0;
  let lastMoveAt = 0;
  let flashTimer = null;

  function normalizeType(type) {
    const value = String(type || '').toLowerCase();
    return TYPE_SET.has(value) ? value : 'normal';
  }

  function currentTypes() {
    const types = Array.isArray(state.petTypes) ? state.petTypes.map(normalizeType) : [];
    return types.length ? types : ['normal'];
  }

  function currentScene() {
    return ['ground', 'air', 'water'].includes(state.scene) ? state.scene : 'ground';
  }

  function effectDelay() {
    const scene = currentScene();
    if (scene === 'air') return 380;
    if (scene === 'water') return 420;
    return 650;
  }

  function spawnEffect() {
    const types = currentTypes();
    const type = types[Math.floor(Math.random() * types.length)];
    const scene = currentScene();
    const count = scene === 'air' ? 2 : 1;
    const swimming = scene === 'water';

    for (let i = 0; i < count; i += 1) {
      const particle = document.createElement('span');
      particle.className = 'effect-particle type-' + type;
      particle.textContent = EFFECT_GLYPHS[type] || '✦';
      particle.style.left = Math.round(84 + (Math.random() - 0.5) * 48) + 'px';
      particle.style.top = Math.round((swimming ? 118 : 108) + (Math.random() - 0.5) * 28) + 'px';
      particle.style.setProperty('--effect-dx', Math.round((Math.random() - 0.5) * 42 - (scene === 'air' ? 12 : 0)) + 'px');
      particle.style.setProperty('--effect-dy', '-' + Math.round(18 + Math.random() * 26) + 'px');
      particle.style.setProperty('--effect-rotate', Math.round(Math.random() * 120 - 60) + 'deg');
      particle.style.setProperty('--effect-duration',
        (scene === 'air' ? 0.65 : scene === 'water' ? 1.1 : 0.9) + 's');
      effects.appendChild(particle);
      setTimeout(() => particle.remove(), 1700);
    }
  }

  setInterval(() => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastEffectAt < effectDelay()) return;
    lastEffectAt = now;
    spawnEffect();
  }, 90);

  const MOVE_TIERS = {
    mini: { count: 10, spread: 46, duration: 0.7, ring: false, flash: 'soft', shake: false },
    normal: { count: 14, spread: 52, duration: 0.8, ring: true, flash: false, shake: true },
    ultimate: { count: 26, spread: 70, duration: 1.2, ring: true, flash: true, shake: true }
  };

  function ensureMoveSet() {
    const petId = state.petId || 25;
    if (moveSetFor === petId) return;
    moveSetFor = petId;
    moveSet = null;
    window.PokemonCatalog.getMoves(petId, state.petName, currentTypes())
      .then((set) => {
        if (moveSetFor === petId) moveSet = set;
      })
      .catch(() => {});
  }

  function resolveMove(tier) {
    if (moveSet && moveSet[tier]) return moveSet[tier];
    return window.PokemonCatalog.fallbackMoveSet(currentTypes())[tier];
  }

  function burstParticles(tier, type) {
    const conf = MOVE_TIERS[tier] || MOVE_TIERS.mini;
    for (let i = 0; i < conf.count; i += 1) {
      const particle = document.createElement('span');
      const angle = (Math.PI * 2 * i) / conf.count + (Math.random() - 0.5) * 0.42;
      // 从身体边缘起飞，而不是从脸中间炸开，这样精灵本身始终看得见
      const startRadius = 30 + Math.random() * 10;
      const travel = conf.spread * (0.75 + Math.random() * 0.55);
      particle.className = 'effect-particle burst type-' + type;
      particle.textContent = EFFECT_GLYPHS[type] || '✦';
      particle.style.left = Math.round(84 + Math.cos(angle) * startRadius) + 'px';
      particle.style.top = Math.round(100 + Math.sin(angle) * startRadius) + 'px';
      particle.style.setProperty('--burst-dx', Math.round(Math.cos(angle) * travel) + 'px');
      particle.style.setProperty('--burst-dy', Math.round(Math.sin(angle) * travel) + 'px');
      particle.style.setProperty('--burst-duration', (conf.duration * (0.85 + Math.random() * 0.4)).toFixed(2) + 's');
      particle.style.animationDelay = Math.round(Math.random() * conf.duration * 180) + 'ms';
      effects.appendChild(particle);
      setTimeout(() => particle.remove(), conf.duration * 1600 + 700);
    }
  }

  function playMove(payload) {
    const tier = ['mini', 'normal', 'ultimate'].includes(payload && payload.tier) ? payload.tier : 'mini';
    const now = Date.now();
    if (now - lastMoveAt < 260) return;
    lastMoveAt = now;

    const conf = MOVE_TIERS[tier];
    const types = currentTypes();
    const type = types[Math.floor(Math.random() * types.length)];
    const move = resolveMove(tier);

    burstParticles(tier, type);

    if (conf.ring) {
      moveRing.className = 'move-ring type-' + type;
      void moveRing.offsetWidth;
      moveRing.classList.add('play');
    }
    if (conf.flash) {
      clearTimeout(flashTimer);
      moveFlash.className = 'move-flash type-' + type + (conf.flash === 'soft' ? ' soft' : '');
      void moveFlash.offsetWidth;
      moveFlash.classList.add('play');
      flashTimer = setTimeout(() => moveFlash.classList.remove('play'), conf.flash === 'soft' ? 520 : 720);
    }
    if (conf.shake) {
      stage.classList.remove('cast-shake');
      void stage.offsetWidth;
      stage.classList.add('cast-shake');
      setTimeout(() => stage.classList.remove('cast-shake'), 640);
    }
    // mini 档只做视觉反馈：收灵感时已经有一句「接住啦」，再盖一层招式名会打架
    if (move && tier !== 'mini') showBubble(state.petName + '使出了「' + move.cn + '」！');
  }

  function applyState(next) {
    if (!next) return;
    state = { ...state, ...next };
    const scene = currentScene();
    const airStyle = (state.petAbilities && state.petAbilities.airStyle) || 'hop';
    stage.className = 'pet-stage scene-' + scene + ' air-' + airStyle + ' type-' + currentTypes()[0];
    stage.dataset.type = currentTypes()[0];
    stage.dataset.scene = scene;
    const url = state.spriteUrl || window.PokemonCatalog.spriteUrl(25);
    const petId = state.petId || 25;
    if (sprite.dataset.spriteKey !== 'pixel:' + petId) {
      window.applyPokemonSprite(sprite, url, petId);
    }
    ensureMoveSet();
  }

  function showBubble(text) {
    const message = String(text || '').trim();
    if (!message) return;
    bubble.textContent = message;
    bubble.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 3200);
  }

  function setAwake(awake) {
    stage.classList.toggle('awake', !!awake);
  }

  window.IdeaBridge.onState(applyState);
  window.IdeaBridge.onBubble(showBubble);
  window.IdeaBridge.onMove(playMove);
  window.IdeaBridge.onAwake(setAwake);
  window.IdeaBridge.getState().then(applyState);

  if (!window.IdeaBridge.hasElectron) {
    stage.addEventListener('pointerenter', () => setAwake(true));
    stage.addEventListener('pointerleave', () => setAwake(false));
  }

  let dragging = false;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  let startX = 0;
  let startY = 0;

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    dragging = true;
    moved = false;
    lastX = startX = event.clientX;
    lastY = startY = event.clientY;
    window.IdeaBridge.dragStart();
    stage.setPointerCapture(event.pointerId);
  });

  stage.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (Math.abs(event.clientX - startX) + Math.abs(event.clientY - startY) > 4) moved = true;
    if (moved) window.IdeaBridge.dragPet(dx, dy);
  });

  function endDrag(event) {
    if (!dragging) return;
    dragging = false;
    window.IdeaBridge.dragEnd();
    if (stage.hasPointerCapture && stage.hasPointerCapture(event.pointerId)) {
      stage.releasePointerCapture(event.pointerId);
    }
    if (!moved) {
      window.IdeaBridge.showBoard();
      window.IdeaBridge.bubble('想到什么？快记下来！');
    }
  }

  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
})();

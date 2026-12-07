(function () {
  'use strict';

  const stage = document.getElementById('pet-stage');
  const sprite = document.getElementById('pet-sprite');
  const bubble = document.getElementById('bubble');
  const effects = document.getElementById('effects');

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
    mode: 'walk'
  };
  let bubbleTimer = null;
  let lastEffectAt = 0;

  function normalizeType(type) {
    const value = String(type || '').toLowerCase();
    return TYPE_SET.has(value) ? value : 'normal';
  }

  function currentTypes() {
    const types = Array.isArray(state.petTypes) ? state.petTypes.map(normalizeType) : [];
    return types.length ? types : ['normal'];
  }

  function effectDelay() {
    if (state.mode === 'run') return 180;
    if (state.mode === 'walk') return 650;
    if (state.mode === 'swim') return 420;
    return 2200;
  }

  function spawnEffect() {
    const types = currentTypes();
    const type = types[Math.floor(Math.random() * types.length)];
    const count = state.mode === 'run' ? 2 : 1;
    const swimming = state.mode === 'swim';

    for (let i = 0; i < count; i += 1) {
      const particle = document.createElement('span');
      particle.className = 'effect-particle type-' + type;
      particle.textContent = EFFECT_GLYPHS[type] || '✦';
      particle.style.left = Math.round(84 + (Math.random() - 0.5) * 48) + 'px';
      particle.style.top = Math.round((swimming ? 118 : 108) + (Math.random() - 0.5) * 28) + 'px';
      particle.style.setProperty('--effect-dx', Math.round((Math.random() - 0.5) * 42 - (state.mode === 'run' ? 14 : 0)) + 'px');
      particle.style.setProperty('--effect-dy', '-' + Math.round(18 + Math.random() * 26) + 'px');
      particle.style.setProperty('--effect-rotate', Math.round(Math.random() * 120 - 60) + 'deg');
      particle.style.setProperty('--effect-duration',
        (state.mode === 'run' ? 0.55 : state.mode === 'walk' ? 0.85 : swimming ? 1.1 : 1.4) + 's');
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

  function applyState(next) {
    if (!next) return;
    state = { ...state, ...next };
    const mode = ['idle', 'walk', 'run', 'swim'].includes(state.mode) ? state.mode : 'walk';
    stage.className = 'pet-stage mode-' + mode + ' type-' + currentTypes()[0];
    stage.dataset.type = currentTypes()[0];
    const url = state.spriteUrl || window.PokemonCatalog.spriteUrl(25);
    const petId = state.petId || 25;
    if (sprite.dataset.spriteKey !== 'pixel:' + petId) {
      window.applyPokemonSprite(sprite, url, petId);
    }
  }

  function showBubble(text) {
    const message = String(text || '').trim();
    if (!message) return;
    bubble.textContent = message;
    bubble.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 3200);
  }

  window.IdeaBridge.onState(applyState);
  window.IdeaBridge.onBubble(showBubble);
  window.IdeaBridge.getState().then(applyState);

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

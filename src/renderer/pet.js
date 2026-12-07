(function () {
  'use strict';

  const stage = document.getElementById('pet-stage');
  const sprite = document.getElementById('pet-sprite');
  const bubble = document.getElementById('bubble');

  let state = {
    petId: 25,
    petName: '皮卡丘',
    spriteUrl: '',
    mode: 'walk'
  };
  let bubbleTimer = null;

  function applyState(next) {
    if (!next) return;
    state = { ...state, ...next };
    stage.className = 'pet-stage mode-' + (['idle', 'walk', 'run', 'swim'].includes(state.mode) ? state.mode : 'walk');
    const url = state.spriteUrl || window.PokemonCatalog.spriteUrl(25);
    if (sprite.dataset.spriteKey !== url) {
      window.applyPokemonSprite(sprite, url, state.petId || 25);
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

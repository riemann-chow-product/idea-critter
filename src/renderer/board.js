(function () {
  'use strict';

  const STORAGE_KEY = 'idea-critter:ideas:v1';
  const STATUS_LABEL = { idea: '前期想法', doing: '执行中', done: '已落地' };
  const PRIORITY_COLOR = { low: '#a8b0c2', medium: '#ffcb3d', high: '#ff7a6b' };
  const PRIORITY_LABEL = { low: '低优先', medium: '中优先', high: '高优先' };

  const $ = (id) => document.getElementById(id);
  const esc = (value) => window.escapeHtml(value);

  function seedIdeas() {
    const now = Date.now();
    return [
      {
        id: 'demo-1', title: '给桌面宠物加一个「一键收灵感」快捷键',
        note: '按下快捷键直接弹出输入框，不用先打开面板。',
        tags: ['交互', '灵感'], status: 'idea', priority: 'high', demo: true,
        createdAt: now - 1000 * 60 * 18, updatedAt: now - 1000 * 60 * 18
      },
      {
        id: 'demo-2', title: '精灵自己在地面、空中、水里串门',
        note: '不用手动选状态，它会在三个场景之间自己换，换伙伴时也会留在原地。',
        tags: ['视觉'], status: 'doing', priority: 'medium', demo: true,
        createdAt: now - 1000 * 60 * 60 * 5, updatedAt: now - 1000 * 60 * 30
      },
      {
        id: 'demo-3', title: '灵感看板支持三栏拖拽',
        note: '从想法池拖到执行中，再拖到已落地。',
        tags: ['核心'], status: 'done', priority: 'high', demo: true,
        createdAt: now - 1000 * 60 * 60 * 26, updatedAt: now - 1000 * 60 * 60 * 2
      },
      {
        id: 'demo-4', title: '把伙伴换成伊布家族试试',
        note: '不同的精灵陪着工作，心情真的会不一样。',
        tags: ['彩蛋'], status: 'idea', priority: 'low', demo: true,
        createdAt: now - 1000 * 60 * 60 * 30, updatedAt: now - 1000 * 60 * 60 * 30
      }
    ];
  }

  function loadIdeas() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        const seeded = seedIdeas();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return seedIdeas();
    }
  }

  let ideas = loadIdeas();
  let petState = {
    petId: 25,
    petName: '皮卡丘',
    spriteUrl: '',
    scene: 'ground',
    petAbilities: { ground: true, air: true, water: false, airStyle: 'hop' }
  };
  let catalog = [];
  let filteredCatalog = [];
  let visibleCount = 48;
  let activeGen = 'all';
  let editingId = null;
  let newCardStatus = 'idea';
  let draggingId = null;
  let suppressClick = false;
  let noticeTimer = null;

  function saveIdeas() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ideas));
  }

  function notify(message, action) {
    const notice = $('notice');
    notice.textContent = message;
    if (action && action.run) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'notice-action';
      button.textContent = action.label || '撤销';
      button.addEventListener('click', () => {
        notice.classList.remove('show');
        clearTimeout(noticeTimer);
        action.run();
      });
      notice.appendChild(button);
      notice.classList.add('has-action');
    } else {
      notice.classList.remove('has-action');
    }
    notice.classList.add('show');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.classList.remove('show'), action ? 6000 : 2400);
  }

  function deleteIdea(id) {
    const index = ideas.findIndex((item) => item.id === id);
    if (index < 0) return null;
    const [removed] = ideas.splice(index, 1);
    saveIdeas();
    renderBoard();
    const clean = removed.title.replace(/[「」]/g, '').trim();
    const label = clean.length > 12 ? clean.slice(0, 12) + '…' : clean;
    notify('已删除「' + label + '」', {
      label: '撤销',
      run: () => {
        const at = Math.min(index, ideas.length);
        ideas.splice(at, 0, removed);
        saveIdeas();
        renderBoard();
        notify('已恢复这张卡片');
      }
    });
    return removed;
  }

  function speak(message) {
    window.IdeaBridge.bubble(message);
  }

  function flashBoard() {
    const flash = $('board-flash');
    if (!flash) return;
    flash.classList.remove('play');
    void flash.offsetWidth;
    flash.classList.add('play');
  }

  function parseTags(raw) {
    return String(raw || '')
      .split(/[,，#\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 6);
  }

  function createCard(idea) {
    const card = document.createElement('article');
    card.className = 'card';
    card.draggable = true;
    card.dataset.id = idea.id;
    card.style.setProperty('--priority', PRIORITY_COLOR[idea.priority] || PRIORITY_COLOR.medium);

    const tags = (idea.tags || [])
      .slice(0, 3)
      .map((tag) => '<span class="tag">#' + esc(tag) + '</span>')
      .join('');
    const demoTag = idea.demo ? '<span class="tag demo">示例</span>' : '';

    card.innerHTML =
      '<button class="card-del" type="button" aria-label="删除这张卡片" title="删除">×</button>' +
      '<h3>' + esc(idea.title || '未命名想法') + '</h3>' +
      (idea.note ? '<p class="note">' + esc(idea.note) + '</p>' : '') +
      '<div class="tags">' + tags + demoTag + '</div>' +
      '<div class="card-footer">' +
        '<span class="priority-label"><i></i>' + (PRIORITY_LABEL[idea.priority] || PRIORITY_LABEL.medium) + '</span>' +
        '<span>' + esc(window.formatDate(idea.updatedAt || idea.createdAt)) + '</span>' +
      '</div>';

    const removeButton = card.querySelector('.card-del');
    removeButton.addEventListener('pointerdown', (event) => event.stopPropagation());
    removeButton.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      deleteIdea(idea.id);
    });
    removeButton.addEventListener('dragstart', (event) => event.preventDefault());

    card.addEventListener('click', () => {
      if (suppressClick) return;
      openEditor(idea.id, idea.status);
    });

    card.addEventListener('dragstart', (event) => {
      draggingId = idea.id;
      suppressClick = true;
      card.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', idea.id);
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      draggingId = null;
      document.querySelectorAll('.column').forEach((column) => column.classList.remove('drag-over'));
      setTimeout(() => { suppressClick = false; }, 150);
    });

    return card;
  }

  function renderBoard() {
    const counts = { idea: 0, doing: 0, done: 0 };
    ideas.forEach((idea) => {
      if (counts[idea.status] !== undefined) counts[idea.status] += 1;
    });

    Object.keys(counts).forEach((status) => {
      const list = $('list-' + status);
      const items = ideas.filter((idea) => idea.status === status);
      list.innerHTML = '';
      $('count-' + status).textContent = String(items.length);
      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.innerHTML = status === 'idea'
          ? '还没有灵感<br>在上面写一句，让它从这里开始'
          : status === 'doing'
            ? '拖一张卡片到这里<br>让它开始发生'
            : '完成一件事后就拖到这里<br>给自己一个小小的掌声';
        list.appendChild(empty);
        return;
      }
      items.forEach((idea) => list.appendChild(createCard(idea)));
    });

    const total = ideas.length;
    $('stat-total').textContent = String(total);
    $('stat-doing').textContent = String(counts.doing);
    $('stat-done').textContent = String(counts.done);
    const percent = total ? Math.round((counts.done / total) * 100) : 0;
    $('progress-text').textContent = percent + '%';
    $('progress-bar').style.width = percent + '%';
  }

  function insertBeforeId(list, clientY) {
    const cards = Array.from(list.querySelectorAll('.card:not(.dragging)'));
    const target = cards.find((card) => {
      const box = card.getBoundingClientRect();
      return clientY < box.top + box.height / 2;
    });
    return target ? target.dataset.id : null;
  }

  function moveIdea(id, status, beforeId) {
    if (!STATUS_LABEL[status]) return;
    const idea = ideas.find((item) => item.id === id);
    if (!idea) return;
    const changedColumn = idea.status !== status;
    idea.status = status;
    idea.updatedAt = Date.now();

    const rest = ideas.filter((item) => item.id !== id);
    let index = beforeId ? rest.findIndex((item) => item.id === beforeId) : -1;
    if (index < 0) {
      for (let i = rest.length - 1; i >= 0; i -= 1) {
        if (rest[i].status === status) { index = i + 1; break; }
      }
    }
    if (index < 0) index = rest.length;
    rest.splice(index, 0, idea);
    ideas = rest;
    saveIdeas();
    renderBoard();

    if (changedColumn) {
      notify('「' + idea.title.slice(0, 16) + '」→ ' + STATUS_LABEL[status]);
      speak(status === 'done' ? '又落地一件事，厉害！' : '已移动到' + STATUS_LABEL[status]);
      if (status === 'done') {
        window.IdeaBridge.playMove('ultimate');
        flashBoard();
      } else {
        window.IdeaBridge.playMove('normal');
      }
    }
  }

  function bindBoardEvents() {
    ['idea', 'doing', 'done'].forEach((status) => {
      const list = $('list-' + status);
      list.addEventListener('dragover', (event) => {
        if (!draggingId) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        list.closest('.column').classList.add('drag-over');
      });
      list.addEventListener('dragleave', (event) => {
        if (!list.contains(event.relatedTarget)) {
          list.closest('.column').classList.remove('drag-over');
        }
      });
      list.addEventListener('drop', (event) => {
        event.preventDefault();
        list.closest('.column').classList.remove('drag-over');
        const id = draggingId || event.dataTransfer.getData('text/plain');
        if (!id) return;
        moveIdea(id, status, insertBeforeId(list, event.clientY));
      });
    });

    $('quick-add').addEventListener('click', addFromQuickCapture);
    $('quick-input').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') addFromQuickCapture();
    });

    document.querySelectorAll('[data-add]').forEach((button) => {
      button.addEventListener('click', () => openEditor(null, button.dataset.add));
    });
  }

  function addFromQuickCapture() {
    const input = $('quick-input');
    const raw = input.value.trim();
    if (!raw) {
      input.focus();
      return;
    }
    const tags = [];
    const title = raw.replace(/#([^\s#]+)/g, (_match, tag) => {
      tags.push(tag);
      return ' ';
    }).replace(/\s+/g, ' ').trim();
    if (!title) {
      notify('再写几个字吧，想法不能只有标签');
      return;
    }
    const now = Date.now();
    ideas.unshift({
      id: 'idea-' + now + '-' + Math.random().toString(36).slice(2, 7),
      title,
      note: '',
      tags,
      status: 'idea',
      priority: 'medium',
      demo: false,
      createdAt: now,
      updatedAt: now
    });
    input.value = '';
    saveIdeas();
    renderBoard();
    notify('已收进「前期想法」');
    speak('接住啦！这个灵感我先帮你收好。');
    window.IdeaBridge.playMove('mini');
  }

  function addIdeaObject(idea) {
    if (!idea || !idea.id) return;
    if (ideas.some((item) => item.id === idea.id)) return;
    ideas.unshift(idea);
    saveIdeas();
    renderBoard();
    notify('快捷键灵感已收进「前期想法」');
  }

  function openEditor(id, status) {
    editingId = id || null;
    newCardStatus = status || 'idea';
    const idea = id ? ideas.find((item) => item.id === id) : null;
    $('edit-title').textContent = idea ? '编辑卡片' : '新建卡片';
    $('edit-name').value = idea ? idea.title : '';
    $('edit-note').value = idea ? idea.note || '' : '';
    $('edit-tags').value = idea ? (idea.tags || []).join(', ') : '';
    $('edit-priority').value = idea ? idea.priority || 'medium' : 'medium';
    $('edit-status').value = idea ? idea.status : newCardStatus;
    $('delete-card').hidden = !idea;
    $('edit-modal').hidden = false;
    setTimeout(() => $('edit-name').focus(), 30);
  }

  function closeEditor() {
    $('edit-modal').hidden = true;
    editingId = null;
  }

  function bindEditorEvents() {
    $('close-edit').addEventListener('click', closeEditor);
    $('cancel-edit').addEventListener('click', closeEditor);
    $('edit-modal').addEventListener('click', (event) => {
      if (event.target === $('edit-modal')) closeEditor();
    });

    $('delete-card').addEventListener('click', () => {
      if (!editingId) return;
      const id = editingId;
      closeEditor();
      deleteIdea(id);
    });

    $('edit-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const title = $('edit-name').value.trim();
      if (!title) return;
      const payload = {
        title,
        note: $('edit-note').value.trim(),
        tags: parseTags($('edit-tags').value),
        priority: $('edit-priority').value,
        status: $('edit-status').value,
        updatedAt: Date.now()
      };
      if (editingId) {
        const idea = ideas.find((item) => item.id === editingId);
        if (idea) Object.assign(idea, payload, { demo: false });
      } else {
        const now = Date.now();
        ideas.unshift(Object.assign({
          id: 'idea-' + now + '-' + Math.random().toString(36).slice(2, 7),
          createdAt: now
        }, payload));
      }
      const wasEditing = Boolean(editingId);
      saveIdeas();
      renderBoard();
      closeEditor();
      notify(wasEditing ? '卡片已更新' : '新卡片已创建');
    });
  }

  function applyPetState(next) {
    if (!next) return;
    petState = { ...petState, ...next };
    const versionBadge = $('app-version');
    if (versionBadge && petState.appVersion) {
      versionBadge.textContent = 'v' + petState.appVersion;
    }
    const footerHint = $('footer-hint');
    if (footerHint && petState.shortcutActive === false) {
      footerHint.textContent = '一键收灵感快捷键被其他软件占用 · 可从托盘菜单打开 · 数据只保存在这台 Mac';
    }
    const url = petState.spriteUrl || window.PokemonCatalog.spriteUrl(25);
    const petId = petState.petId || 25;
    const spriteKey = 'art:' + petId;
    const brandSprite = $('brand-sprite');
    const chipSprite = $('chip-sprite');
    if (brandSprite.dataset.spriteKey !== spriteKey) {
      window.applyPokemonSprite(brandSprite, url, petId, true);
    }
    if (chipSprite.dataset.spriteKey !== spriteKey) {
      window.applyPokemonSprite(chipSprite, url, petId, true);
    }
    $('chip-name').textContent = petState.petName || '未选择';
    const focusToggle = $('focus-toggle');
    if (focusToggle) {
      focusToggle.classList.toggle('active', !!petState.focusMode);
      focusToggle.title = petState.focusMode ? '已开启：精灵停住，完全不挡点击' : '让它停住，完全不挡点击';
    }
    const abilities = petState.petAbilities || { ground: true, air: true, water: false };
    document.querySelectorAll('[data-scene]').forEach((button) => {
      const scene = button.dataset.scene;
      button.classList.toggle('active', scene === petState.scene);
      const locked = abilities[scene] === false;
      button.disabled = locked;
      button.title = locked
        ? (scene === 'water' ? '这只精灵不会游泳' : '这只精灵去不了这里')
        : '';
    });
  }

  function bindPetEvents() {
    window.IdeaBridge.onState(applyPetState);
    window.IdeaBridge.getState().then(applyPetState);

    const sceneTips = {
      ground: '我在地面上溜达，灵感来了叫你。',
      air: '飞起来啦，视野好一点。',
      water: '下水了，边游边想。'
    };

    document.querySelectorAll('[data-scene]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.disabled) return;
        const scene = button.dataset.scene;
        window.IdeaBridge.setState({ scene }).then((state) => {
          applyPetState(state);
          speak(sceneTips[scene] || '');
        });
      });
    });

    const focusToggle = $('focus-toggle');
    if (focusToggle) {
      focusToggle.addEventListener('click', () => {
        const next = !petState.focusMode;
        window.IdeaBridge.setState({ focusMode: next }).then((state) => {
          applyPetState(state);
          speak(next ? '好，我就待着不动了。' : '我又活过来啦。');
        });
      });
    }

    $('pet-chip').addEventListener('click', openPicker);
    $('open-picker').addEventListener('click', openPicker);
    $('hide-board').addEventListener('click', () => window.IdeaBridge.hideBoard());
    $('clear-demo').addEventListener('click', () => {
      const before = ideas.length;
      ideas = ideas.filter((idea) => !idea.demo);
      if (ideas.length === before) {
        notify('示例卡片已经清空啦');
        return;
      }
      saveIdeas();
      renderBoard();
      notify('示例卡片已清空');
    });

    window.IdeaBridge.onPickerOpen(openPicker);
    window.IdeaBridge.onIdeaAdd(addIdeaObject);
  }

  function renderGenFilters() {
    const wrapper = $('gen-filters');
    wrapper.innerHTML = '';
    const gens = [{ value: 'all', label: '全部世代' }];
    for (let gen = 1; gen <= 9; gen += 1) gens.push({ value: String(gen), label: '第 ' + gen + ' 世代' });
    gens.forEach((gen) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = gen.label;
      button.className = gen.value === activeGen ? 'active' : '';
      button.addEventListener('click', () => {
        activeGen = gen.value;
        visibleCount = 48;
        renderGenFilters();
        renderCatalog();
      });
      wrapper.appendChild(button);
    });
  }

  function loadCatalog() {
    $('dex-status').textContent = '正在读取全国图鉴…';
    window.PokemonCatalog.loadAll().then((list) => {
      catalog = list;
      $('dex-status').textContent = list.length > 151
        ? '已收录 ' + list.length + ' 只精灵与形态 · 搜索支持中文名（前 151 只）与英文名'
        : '网络暂时不可用，先展示第一世代的 151 只伙伴';
      renderCatalog();
    });
  }

  function renderCatalog() {
    const query = $('pokemon-search').value;
    filteredCatalog = window.PokemonCatalog.filter(catalog, query, activeGen);
    const shown = filteredCatalog.slice(0, visibleCount);
    const grid = $('pokemon-grid');
    grid.innerHTML = '';

    if (!shown.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = '没有找到这只精灵，换个名字或编号试试';
      grid.appendChild(empty);
    }

    shown.forEach((pokemon) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pokemon-item' + (pokemon.id === petState.petId ? ' selected' : '');
      button.innerHTML =
        '<img loading="lazy" alt="" src="' + esc(pokemon.sprite) + '">' +
        '<b>' + esc(pokemon.cn) + '</b>' +
        '<span>#' + String(pokemon.id).padStart(4, '0') + '</span>';
      window.applyPokemonSprite(button.querySelector('img'), pokemon.sprite, pokemon.id, true);
      button.addEventListener('click', () => selectPokemon(pokemon));
      grid.appendChild(button);
    });

    $('dex-count').textContent = '显示 ' + shown.length + ' / ' + filteredCatalog.length;
    $('load-more').hidden = shown.length >= filteredCatalog.length;
  }

  function openPicker() {
    $('pet-modal').hidden = false;
    renderGenFilters();
    if (!catalog.length) loadCatalog();
    else renderCatalog();
    setTimeout(() => $('pokemon-search').focus(), 30);
  }

  function closePicker() {
    $('pet-modal').hidden = true;
  }

  function selectPokemon(pokemon) {
    const sceneBefore = petState.scene;
    window.PokemonCatalog.getTypes(pokemon.id, pokemon.name).then((types) => {
      return window.IdeaBridge.setState({
        petId: pokemon.id,
        petName: pokemon.cn,
        spriteUrl: pokemon.sprite,
        petTypes: types
      });
    }).then((state) => {
      applyPetState(state);
      closePicker();
      notify(pokemon.cn + ' 成了你的新伙伴');
      // 场景会尽量保持；新伙伴去不了原地时（比如电系换到水里）退回地面
      if (state.scene !== sceneBefore) {
        const where = { ground: '地面', air: '空中', water: '水里' }[sceneBefore] || '原地';
        speak(pokemon.cn + '去不了' + where + '，先回地面啦。');
      } else {
        speak('我是' + pokemon.cn + '，接下来的灵感一起搞定！');
      }
    });
  }

  function bindPickerEvents() {
    $('close-pet').addEventListener('click', closePicker);
    $('pet-modal').addEventListener('click', (event) => {
      if (event.target === $('pet-modal')) closePicker();
    });
    $('pokemon-search').addEventListener('input', () => {
      visibleCount = 48;
      renderCatalog();
    });
    $('load-more').addEventListener('click', () => {
      visibleCount += 48;
      renderCatalog();
    });
  }

  bindBoardEvents();
  bindEditorEvents();
  bindPetEvents();
  bindPickerEvents();
  renderBoard();
  setTimeout(() => speak('灵感来了，随手记一个吧！'), 900);
  if (new URLSearchParams(window.location.search).get('picker') === '1') {
    setTimeout(openPicker, 150);
  }
})();

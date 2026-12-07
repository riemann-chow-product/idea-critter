(function () {
  'use strict';

  const STATE_KEY = 'idea-critter:state:v1';
  const DEFAULT_STATE = {
    petId: 25,
    petName: '皮卡丘',
    spriteUrl: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
    petTypes: ['electric'],
    mode: 'walk',
    shortcut: 'CommandOrControl+Shift+I',
    x: null,
    y: null,
    pendingIdeas: []
  };

  // 纯浏览器预览（无 Electron）时的兜底版本号；Electron 下由主进程注入 package.json 里的真实版本
  const BROWSER_PREVIEW_VERSION = '0.0.3';

  function readLocalState() {
    try {
      return { ...DEFAULT_STATE, ...JSON.parse(localStorage.getItem(STATE_KEY) || '{}') };
    } catch (_) {
      return { ...DEFAULT_STATE };
    }
  }

  const hasElectron = typeof window.electronAPI !== 'undefined';
  let localState = readLocalState();
  const localStateListeners = [];
  const localBubbleListeners = [];
  const localPickerListeners = [];
  const localIdeaListeners = [];
  const localQuickFocusListeners = [];

  function emitLocalState() {
    localStateListeners.forEach((fn) => fn({ ...localState }));
  }

  const bridge = {
    hasElectron,
    getState() {
      if (hasElectron) return window.electronAPI.getState();
      return Promise.resolve({ ...localState, appVersion: BROWSER_PREVIEW_VERSION });
    },
    setState(patch) {
      if (hasElectron) return window.electronAPI.setState(patch);
      localState = { ...localState, ...patch };
      localStorage.setItem(STATE_KEY, JSON.stringify(localState));
      emitLocalState();
      return Promise.resolve({ ...localState });
    },
    captureIdea(payload) {
      if (hasElectron) {
        window.electronAPI.captureIdea(payload);
      } else {
        localIdeaListeners.forEach((fn) => fn(payload));
      }
    },
    hideQuick() {
      if (hasElectron) window.electronAPI.hideQuick();
    },
    onIdeaAdd(callback) {
      if (hasElectron) return window.electronAPI.onIdeaAdd(callback);
      localIdeaListeners.push(callback);
      return () => {
        const index = localIdeaListeners.indexOf(callback);
        if (index >= 0) localIdeaListeners.splice(index, 1);
      };
    },
    onQuickFocus(callback) {
      if (hasElectron) return window.electronAPI.onQuickFocus(callback);
      localQuickFocusListeners.push(callback);
      callback();
      return () => {
        const index = localQuickFocusListeners.indexOf(callback);
        if (index >= 0) localQuickFocusListeners.splice(index, 1);
      };
    },
    onState(callback) {
      if (hasElectron) return window.electronAPI.onState(callback);
      localStateListeners.push(callback);
      callback({ ...localState });
      return () => {
        const index = localStateListeners.indexOf(callback);
        if (index >= 0) localStateListeners.splice(index, 1);
      };
    },
    dragPet(dx, dy) {
      if (hasElectron) window.electronAPI.dragPet(dx, dy);
    },
    bubble(text) {
      if (hasElectron) {
        window.electronAPI.bubble(text);
      } else {
        localBubbleListeners.forEach((fn) => fn(String(text || '')));
      }
    },
    onBubble(callback) {
      if (hasElectron) return window.electronAPI.onBubble(callback);
      localBubbleListeners.push(callback);
      return () => {
        const index = localBubbleListeners.indexOf(callback);
        if (index >= 0) localBubbleListeners.splice(index, 1);
      };
    },
    showBoard() {
      if (hasElectron) window.electronAPI.showBoard();
      else window.focus();
    },
    hideBoard() {
      if (hasElectron) window.electronAPI.hideBoard();
    },
    openPicker() {
      if (hasElectron) window.electronAPI.openPicker();
      else localPickerListeners.forEach((fn) => fn());
    },
    onPickerOpen(callback) {
      if (hasElectron) return window.electronAPI.onPickerOpen(callback);
      localPickerListeners.push(callback);
      return () => {
        const index = localPickerListeners.indexOf(callback);
        if (index >= 0) localPickerListeners.splice(index, 1);
      };
    },
    quit() {
      if (hasElectron) window.electronAPI.quit();
    }
  };

  window.IdeaBridge = bridge;

  const CN_NAMES = {
    1: '妙蛙种子', 2: '妙蛙草', 3: '妙蛙花', 4: '小火龙', 5: '火恐龙', 6: '喷火龙',
    7: '杰尼龟', 8: '卡咪龟', 9: '水箭龟', 10: '绿毛虫', 11: '铁甲蛹', 12: '巴大蝶',
    13: '独角虫', 14: '铁壳蛹', 15: '大针蜂', 16: '波波', 17: '比比鸟', 18: '大比鸟',
    19: '小拉达', 20: '拉达', 21: '烈雀', 22: '大嘴雀', 23: '阿柏蛇', 24: '阿柏怪',
    25: '皮卡丘', 26: '雷丘', 27: '穿山鼠', 28: '穿山王', 29: '尼多兰', 30: '尼多娜',
    31: '尼多后', 32: '尼多朗', 33: '尼多力诺', 34: '尼多王', 35: '皮皮', 36: '皮可西',
    37: '六尾', 38: '九尾', 39: '胖丁', 40: '胖可丁', 41: '超音蝠', 42: '大嘴蝠',
    43: '走路草', 44: '臭臭花', 45: '霸王花', 46: '派拉斯', 47: '派拉斯特', 48: '毛球',
    49: '巴多拉', 50: '地鼠', 51: '三地鼠', 52: '喵喵', 53: '猫老大', 54: '可达鸭',
    55: '哥达鸭', 56: '猴怪', 57: '火暴猴', 58: '卡蒂狗', 59: '风速狗', 60: '蚊香蝌蚪',
    61: '蚊香蛙', 62: '快泳蛙', 63: '凯西', 64: '勇基拉', 65: '胡地', 66: '腕力',
    67: '豪喇花枝', 68: '怪力', 69: '喇叭芽', 70: '口呆花', 71: '大食花', 72: '玛瑙水母',
    73: '毒刺水母', 74: '小拳石', 75: '隆隆石', 76: '隆隆岩', 77: '小火马', 78: '烈焰马',
    79: '呆壳兽', 80: '呆呆王', 81: '小磁怪', 82: '三合一磁怪', 83: '大葱鸭', 84: '嘟嘟',
    85: '嘟嘟利', 86: '小海狮', 87: '白海狮', 88: '臭泥', 89: '臭臭泥', 90: '大舌贝',
    91: '铁甲贝', 92: '鬼斯', 93: '鬼斯通', 94: '耿鬼', 95: '大岩蛇', 96: '催眠貘',
    97: '引梦貘人', 98: '大钳蟹', 99: '巨钳蟹', 100: '霹雳电球', 101: '顽皮雷弹',
    102: '蛋蛋', 103: '椰蛋树', 104: '卡拉卡拉', 105: '嘎啦嘎啦', 106: '飞腿郎',
    107: '快拳郎', 108: '大舌头', 109: '瓦斯弹', 110: '双弹瓦斯', 111: '独角犀牛',
    112: '钻角犀兽', 113: '吉利蛋', 114: '蔓藤怪', 115: '袋兽', 116: '墨海马',
    117: '海刺龙', 118: '角金鱼', 119: '金鱼王', 120: '海星', 121: '宝石海星',
    122: '魔墙人偶', 123: '飞天螳螂', 124: '迷唇姐', 125: '电击兽', 126: '鸭嘴火兽',
    127: '凯罗斯', 128: '肯泰罗', 129: '鲤鱼王', 130: '暴鲤龙', 131: '拉普拉斯',
    132: '百变怪', 133: '伊布', 134: '水精灵', 135: '雷精灵', 136: '火精灵',
    137: '3D龙', 138: '菊石兽', 139: '多刺菊石兽', 140: '化石盔', 141: '镰刀盔',
    142: '化石翼龙', 143: '卡比兽', 144: '急冻鸟', 145: '闪电鸟', 146: '火焰鸟',
    147: '迷你龙', 148: '哈克龙', 149: '快龙', 150: '超梦', 151: '梦幻'
  };

  const GEN1_EN = [
    'bulbasaur', 'ivysaur', 'venusaur', 'charmander', 'charmeleon', 'charizard', 'squirtle', 'wartortle', 'blastoise',
    'caterpie', 'metapod', 'butterfree', 'weedle', 'kakuna', 'beedrill', 'pidgey', 'pidgeotto', 'pidgeot',
    'rattata', 'raticate', 'spearow', 'fearow', 'ekans', 'arbok', 'pikachu', 'raichu', 'sandshrew', 'sandslash',
    'nidoran-f', 'nidorina', 'nidoqueen', 'nidoran-m', 'nidorino', 'nidoking', 'clefairy', 'clefable', 'vulpix',
    'ninetales', 'jigglypuff', 'wigglytuff', 'zubat', 'golbat', 'oddish', 'gloom', 'vileplume', 'paras', 'parasect',
    'venonat', 'venomoth', 'diglett', 'dugtrio', 'meowth', 'persian', 'psyduck', 'golduck', 'mankey', 'primeape',
    'growlithe', 'arcanine', 'poliwag', 'poliwhirl', 'poliwrath', 'abra', 'kadabra', 'alakazam', 'machop', 'machoke',
    'machamp', 'bellsprout', 'weepinbell', 'victreebel', 'tentacool', 'tentacruel', 'geodude', 'graveler', 'golem',
    'ponyta', 'rapidash', 'slowpoke', 'slowbro', 'magnemite', 'magneton', 'farfetchd', 'doduo', 'dodrio', 'seel',
    'dewgong', 'grimer', 'muk', 'shellder', 'cloyster', 'gastly', 'haunter', 'gengar', 'onix', 'drowzee', 'hypno',
    'krabby', 'kingler', 'voltorb', 'electrode', 'exeggcute', 'exeggutor', 'cubone', 'marowak', 'hitmonlee',
    'hitmonchan', 'lickitung', 'koffing', 'weezing', 'rhyhorn', 'rhydon', 'chansey', 'tangela', 'kangaskhan',
    'horsea', 'seadra', 'goldeen', 'seaking', 'staryu', 'starmie', 'mr-mime', 'scyther', 'jynx', 'electabuzz',
    'magmar', 'pinsir', 'tauros', 'magikarp', 'gyarados', 'lapras', 'ditto', 'eevee', 'vaporeon', 'jolteon',
    'flareon', 'porygon', 'omanyte', 'omastar', 'kabuto', 'kabutops', 'aerodactyl', 'snorlax', 'articuno', 'zapdos',
    'moltres', 'dratini', 'dragonair', 'dragonite', 'mewtwo', 'mew'
  ];

  function spriteUrl(id) {
    return 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/' + id + '.png';
  }

  function artworkUrl(id) {
    return 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/' + id + '.png';
  }

  function generationOf(id) {
    if (id <= 151) return 1;
    if (id <= 251) return 2;
    if (id <= 386) return 3;
    if (id <= 493) return 4;
    if (id <= 649) return 5;
    if (id <= 721) return 6;
    if (id <= 809) return 7;
    if (id <= 905) return 8;
    return 9;
  }

  const FALLBACK = GEN1_EN.map((name, index) => {
    const id = index + 1;
    return { id, name, cn: CN_NAMES[id] || name, sprite: spriteUrl(id), gen: 1 };
  });

  let catalogPromise = null;

  function loadAll() {
    if (catalogPromise) return catalogPromise;
    catalogPromise = fetch('https://pokeapi.co/api/v2/pokemon?limit=2000')
      .then((response) => {
        if (!response.ok) throw new Error('PokeAPI unavailable');
        return response.json();
      })
      .then((data) => {
        const list = data.results.map((item) => {
          const match = item.url && item.url.match(/\/(\d+)\/$/);
          const id = match ? Number(match[1]) : 0;
          return {
            id,
            name: item.name,
            cn: CN_NAMES[id] || item.name,
            sprite: spriteUrl(id),
            gen: generationOf(id)
          };
        }).filter((item) => item.id > 0);
        return list.length ? list : FALLBACK;
      })
      .catch(() => FALLBACK);
    return catalogPromise;
  }

  function filterPokemon(list, query, generation) {
    const q = String(query || '').trim().toLowerCase();
    return list.filter((item) => {
      if (generation && generation !== 'all' && item.gen !== Number(generation)) return false;
      if (!q) return true;
      const padded = String(item.id).padStart(4, '0');
      return (
        item.name.includes(q) ||
        String(item.cn).toLowerCase().includes(q) ||
        padded.includes(q) ||
        String(item.id) === q
      );
    });
  }

  const TYPE_HINTS = {
    1: ['grass', 'poison'], 2: ['grass', 'poison'], 3: ['grass', 'poison'],
    4: ['fire'], 5: ['fire'], 6: ['fire', 'flying'],
    7: ['water'], 8: ['water'], 9: ['water'],
    25: ['electric'], 26: ['electric'], 100: ['electric'], 101: ['electric'], 125: ['electric'], 145: ['electric', 'flying'], 135: ['electric'],
    37: ['fire'], 38: ['fire'], 58: ['fire'], 59: ['fire'], 126: ['fire'], 134: ['water'], 136: ['fire'], 146: ['fire', 'flying'],
    129: ['water'], 130: ['water', 'flying'], 131: ['water', 'ice'], 144: ['ice', 'flying'],
    92: ['ghost', 'poison'], 93: ['ghost', 'poison'], 94: ['ghost', 'poison'],
    63: ['psychic'], 64: ['psychic'], 65: ['psychic'], 96: ['psychic'], 97: ['psychic'], 150: ['psychic'], 151: ['psychic'],
    74: ['rock', 'ground'], 75: ['rock', 'ground'], 76: ['rock', 'ground'], 95: ['rock', 'ground'],
    133: ['normal']
  };

  function fallbackTypes(id, name) {
    if (TYPE_HINTS[id]) return TYPE_HINTS[id];
    const n = String(name || '').toLowerCase();
    if (/pika|raichu|electr|volt|zap|jolteon/.test(n)) return ['electric'];
    if (/char|flare|fire|molt|arcanine|growlithe/.test(n)) return ['fire'];
    if (/squirt|blasto|vapore|water|lapras|psyduck|seel|dewgong/.test(n)) return ['water'];
    if (/bulba|ivys|venus|grass|leaf|oddish|gloom|vileplume|bellsprout/.test(n)) return ['grass', 'poison'];
    if (/gast|haunt|gengar|ghost|shuppet|banette/.test(n)) return ['ghost', 'poison'];
    if (/abra|kadabra|alakazam|mew|drowzee|hypno|psy/.test(n)) return ['psychic'];
    if (/geod|gravel|golem|onix|rock|rhyhorn|rhydon/.test(n)) return ['rock', 'ground'];
    if (/artic|ice|glaceon|cryogonal/.test(n)) return ['ice', 'flying'];
    if (/drat|dragon|dragonite|aerodactyl/.test(n)) return ['dragon', 'flying'];
    return ['normal'];
  }

  const typeCache = new Map();

  function getTypes(id, name) {
    const key = Number(id) || 25;
    if (typeCache.has(key)) return typeCache.get(key);
    const promise = fetch('https://pokeapi.co/api/v2/pokemon/' + key)
      .then((response) => {
        if (!response.ok) throw new Error('PokeAPI unavailable');
        return response.json();
      })
      .then((data) => {
        const types = (data.types || []).map((item) => item.type.name).slice(0, 2);
        return types.length ? types : fallbackTypes(key, name);
      })
      .catch(() => fallbackTypes(key, name));
    typeCache.set(key, promise);
    return promise;
  }

  window.PokemonCatalog = {
    loadAll,
    filter: filterPokemon,
    generationOf,
    spriteUrl,
    artworkUrl,
    getTypes,
    fallback: FALLBACK,
    cnNames: CN_NAMES
  };

  window.escapeHtml = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  window.formatDate = function (timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '';
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    const time = date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return sameDay ? time : date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
  };

  const SPRITE_FALLBACK = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
    '<ellipse cx="64" cy="72" rx="42" ry="40" fill="#ffd33f"/>' +
    '<path d="M28 38 22 10l30 24zM100 38 106 10 76 34z" fill="#ffd33f"/>' +
    '<circle cx="49" cy="66" r="7" fill="#282830"/><circle cx="79" cy="66" r="7" fill="#282830"/>' +
    '<circle cx="36" cy="83" r="7" fill="#ef6a6a"/><circle cx="92" cy="83" r="7" fill="#ef6a6a"/>' +
    '<path d="M58 82h12" stroke="#282830" stroke-width="4" stroke-linecap="round"/>' +
    '</svg>'
  );

  window.applyPokemonSprite = function (image, url, id, preferArtwork) {
    if (!image) return;
    const pokemonId = id || 25;
    const primary = url || spriteUrl(pokemonId);
    const pixelMirror = 'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/' + pokemonId + '.png';
    const art = artworkUrl(pokemonId);
    const artMirror = 'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/other/official-artwork/' + pokemonId + '.png';
    const candidates = preferArtwork
      ? [art, artMirror, primary, pixelMirror]
      : [primary, pixelMirror];
    const unique = candidates.filter((candidate, index) => candidates.indexOf(candidate) === index);
    let index = 0;
    image.dataset.spriteKey = (preferArtwork ? 'art:' : 'pixel:') + pokemonId;
    image.onerror = function () {
      index += 1;
      if (index < unique.length) {
        image.src = unique[index];
      } else {
        image.onerror = null;
        image.src = SPRITE_FALLBACK;
      }
    };
    image.src = unique[0];
  };
})();

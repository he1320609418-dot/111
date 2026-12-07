(function () {
  'use strict';

  const { WEAPON_CATEGORIES, WEAPON_ROSTER, DIFFICULTIES, DEFAULT_MAPS, SAMPLE_LOADOUTS } = window.DFRandomizerData;
  const Parser = window.DFRandomizerParser;

  const STORAGE_KEY = 'df_hazard_loadout_randomizer_v2';

  const clone = (obj) => JSON.parse(JSON.stringify(obj));

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 纯 Web Audio 合成战术音效
  const TacticalSound = (() => {
    let ctx = null;
    function getCtx() {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctx = new AudioCtx();
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function playTone(freq, duration, type, volume, endFreq) {
      if (!state.soundEnabled) return;
      const c = getCtx();
      if (!c) return;
      try {
        const now = c.currentTime;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) {
          osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
        }
        gain.gain.setValueAtTime(volume || 0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + duration + 0.01);
      } catch (_) {}
    }

    return {
      tick() {
        playTone(620 + Math.random() * 140, 0.03, 'square', 0.018);
      },
      lock() {
        playTone(540, 0.09, 'triangle', 0.045, 880);
        setTimeout(() => playTone(1080, 0.12, 'sine', 0.035), 55);
      },
      deploy() {
        playTone(440, 0.08, 'triangle', 0.04, 660);
        setTimeout(() => playTone(660, 0.08, 'triangle', 0.04, 880), 70);
        setTimeout(() => playTone(990, 0.18, 'sine', 0.05), 140);
      }
    };
  })();

  function createDefaultState() {
    return {
      // 独立改枪码备忘库（与抽枪系统无关，只负责存储和一键复制）
      savedCodes: clone(SAMPLE_LOADOUTS),
      maps: clone(DEFAULT_MAPS),
      enabledCategories: WEAPON_CATEGORIES.map((c) => c.id),
      dualProbability: 50,
      rollDifficulty: true,
      fastMode: false,
      soundEnabled: true,
      history: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('df_hazard_loadout_randomizer_v1');
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const base = createDefaultState();
      const codes = Array.isArray(parsed.savedCodes)
        ? parsed.savedCodes
        : Array.isArray(parsed.loadouts)
          ? parsed.loadouts
          : base.savedCodes;
      return {
        savedCodes: codes,
        maps: Array.isArray(parsed.maps) && parsed.maps.length ? parsed.maps : base.maps,
        enabledCategories: Array.isArray(parsed.enabledCategories) ? parsed.enabledCategories : base.enabledCategories,
        dualProbability: typeof parsed.dualProbability === 'number' ? parsed.dualProbability : 50,
        rollDifficulty: typeof parsed.rollDifficulty === 'boolean' ? parsed.rollDifficulty : true,
        fastMode: Boolean(parsed.fastMode),
        soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : []
      };
    } catch (_) {
      return createDefaultState();
    }
  }

  let state = loadState();
  let isRolling = false;

  // 当前舞台锁定结果（纯地图 + 单双枪 + 枪械大类与名称）
  const currentResult = {
    map: null,
    difficulty: null,
    mode: null,
    slots: [null, null] // each: { category, weaponName }
  };

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  const $ = (id) => document.getElementById(id);
  const el = {
    btnToggleFast: $('btn-toggle-fast'),
    dotFast: $('dot-fast'),
    btnToggleSound: $('btn-toggle-sound'),
    dotSound: $('dot-sound'),
    btnOpenImport: $('btn-open-import'),
    btnRollAll: $('btn-roll-all'),
    btnRollLoadout: $('btn-roll-loadout'),
    btnRollMap: $('btn-roll-map'),
    btnRerollMapInline: $('btn-reroll-map-inline'),
    btnCopyBrief: $('btn-copy-brief'),
    chkRollDifficulty: $('chk-roll-difficulty'),
    statusMap: $('status-map'),
    mapDisplay: $('map-display'),
    mapCodeTag: $('map-code-tag'),
    resultMapName: $('result-map-name'),
    resultMapDiff: $('result-map-diff'),
    rangeDualRate: $('range-dual-rate'),
    labelDualRate: $('label-dual-rate'),
    probSingleText: $('prob-single-text'),
    probDualText: $('prob-dual-text'),
    statusTier1: $('status-tier-1'),
    modeCardSingle: $('mode-card-single'),
    modeCardDual: $('mode-card-dual'),
    slotsContainer: $('slots-container'),
    categoryPoolChips: $('category-pool-chips'),
    btnCatsAll: $('btn-cats-all'),
    btnCatsInvert: $('btn-cats-invert'),
    tabCountArmory: $('tab-count-armory'),
    tabCountMaps: $('tab-count-maps'),
    tabCountHistory: $('tab-count-history'),
    armorySearch: $('armory-search'),
    armoryFilterCat: $('armory-filter-cat'),
    armoryList: $('armory-list'),
    btnImportInline: $('btn-import-inline'),
    btnExportJson: $('btn-export-json'),
    btnImportJsonTrigger: $('btn-import-json-trigger'),
    inputImportJson: $('input-import-json'),
    btnRestoreSamples: $('btn-restore-samples'),
    btnClearArmory: $('btn-clear-armory'),
    mapConfigList: $('map-config-list'),
    btnOpenAddMap: $('btn-open-add-map'),
    btnResetMaps: $('btn-reset-maps'),
    historyList: $('history-list'),
    btnClearHistory: $('btn-clear-history'),
    dialogImport: $('dialog-import'),
    btnCloseImport: $('btn-close-import'),
    btnCancelImport: $('btn-cancel-import'),
    btnConfirmImport: $('btn-confirm-import'),
    importPaneBatch: $('import-pane-batch'),
    importPaneSingle: $('import-pane-single'),
    textareaBatchCodes: $('textarea-batch-codes'),
    selectFallbackCat: $('select-fallback-cat'),
    btnFillSamplePaste: $('btn-fill-sample-paste'),
    parsePreviewCount: $('parse-preview-count'),
    parsePreviewList: $('parse-preview-list'),
    singleCat: $('single-cat'),
    singleWeapon: $('single-weapon'),
    singleCode: $('single-code'),
    singleTag: $('single-tag'),
    dialogAddMap: $('dialog-add-map'),
    formAddMap: $('form-add-map'),
    btnCloseAddMap: $('btn-close-add-map'),
    btnCancelAddMap: $('btn-cancel-add-map'),
    inputMapName: $('input-map-name'),
    inputMapCode: $('input-map-code'),
    dialogConfirm: $('dialog-confirm'),
    dialogConfirmTitle: $('dialog-confirm-title'),
    dialogConfirmMessage: $('dialog-confirm-message'),
    btnConfirmOk: $('btn-confirm-ok'),
    toastRegion: $('toast-region')
  };

  function getCategoryMeta(catId) {
    return WEAPON_CATEGORIES.find((c) => c.id === catId) || WEAPON_CATEGORIES[0];
  }

  function showToast(message, variant) {
    const toast = document.createElement('div');
    toast.className = `toast${variant === 'warn' ? ' is-warn' : ''}`;
    toast.textContent = message;
    el.toastRegion.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2400);
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('fallback');
      }
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    showToast(successMsg || '已复制');
  }

  function askConfirm(title, message, okLabel) {
    return new Promise((resolve) => {
      el.dialogConfirmTitle.textContent = title;
      el.dialogConfirmMessage.textContent = message;
      el.btnConfirmOk.textContent = okLabel || '确认';
      el.dialogConfirm.returnValue = '';

      const onClose = () => {
        const result = el.dialogConfirm.returnValue === 'confirm';
        el.dialogConfirm.returnValue = '';
        el.dialogConfirm.removeEventListener('close', onClose);
        resolve(result);
      };
      el.dialogConfirm.addEventListener('close', onClose);
      el.dialogConfirm.showModal();
    });
  }

  function installDialogLightDismissFallback() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    }
  }

  function updateMetrics() {
    el.tabCountArmory.textContent = String(state.savedCodes.length);
    el.tabCountMaps.textContent = String(state.maps.length);
    el.tabCountHistory.textContent = String(state.history.length);
  }

  function syncTopToggles() {
    el.btnToggleFast.setAttribute('aria-pressed', String(state.fastMode));
    el.dotFast.classList.toggle('is-on', state.fastMode);

    el.btnToggleSound.setAttribute('aria-pressed', String(state.soundEnabled));
    el.dotSound.classList.toggle('is-on', state.soundEnabled);

    el.chkRollDifficulty.checked = state.rollDifficulty;
    el.rangeDualRate.value = String(state.dualProbability);
    el.labelDualRate.textContent = `${state.dualProbability}%`;
    el.probDualText.textContent = `${state.dualProbability}%`;
    el.probSingleText.textContent = `${100 - state.dualProbability}%`;

    if (!CSS.supports('accent-color', 'auto')) {
      el.rangeDualRate.style.setProperty('--progress', `${state.dualProbability}%`);
    }
  }

  function populateCategorySelects() {
    const filterVal = el.armoryFilterCat.value || 'all';
    el.armoryFilterCat.innerHTML = '<option value="all">全部大类</option>';
    el.selectFallbackCat.innerHTML = '';
    el.singleCat.innerHTML = '';

    for (const cat of WEAPON_CATEGORIES) {
      el.armoryFilterCat.insertAdjacentHTML('beforeend', `<option value="${cat.id}">${cat.name}</option>`);
      el.selectFallbackCat.insertAdjacentHTML('beforeend', `<option value="${cat.id}">${cat.name}</option>`);
      el.singleCat.insertAdjacentHTML('beforeend', `<option value="${cat.id}">${cat.name}</option>`);
    }
    el.armoryFilterCat.value = filterVal;
  }

  // 04 抽枪大类池：统计的是内置全枪械名单数量，与改枪码无关
  function renderCategoryPoolChips() {
    el.categoryPoolChips.innerHTML = '';
    for (const cat of WEAPON_CATEGORIES) {
      const weaponCount = (WEAPON_ROSTER[cat.id] || []).length;
      const isEnabled = state.enabledCategories.includes(cat.id);

      const label = document.createElement('label');
      label.className = `cat-chip${isEnabled ? ' is-enabled' : ''}`;
      label.innerHTML = `
        <input type="checkbox" data-cat-toggle="${cat.id}" ${isEnabled ? 'checked' : ''}>
        <span>${escapeHtml(cat.name)}</span>
        <span class="cat-chip-count">${weaponCount}</span>
      `;
      el.categoryPoolChips.appendChild(label);
    }
  }

  // 右侧：独立改枪码备忘库（只用于储存和一键复制）
  function renderSavedCodesList() {
    const keyword = (el.armorySearch.value || '').trim().toLowerCase();
    const filterCat = el.armoryFilterCat.value || 'all';

    const filtered = state.savedCodes.filter((item) => {
      if (filterCat !== 'all' && item.category !== filterCat) return false;
      if (!keyword) return true;
      const catName = getCategoryMeta(item.category).name;
      return (
        item.weaponName.toLowerCase().includes(keyword) ||
        item.fullCode.toLowerCase().includes(keyword) ||
        (item.tag || '').toLowerCase().includes(keyword) ||
        catName.includes(keyword)
      );
    });

    if (!filtered.length) {
      el.armoryList.innerHTML = '<div class="empty-state">暂无保存的改枪码，点击“+ 存入”添加（不影响抽枪）</div>';
      return;
    }

    el.armoryList.innerHTML = filtered
      .map((item) => {
        const cat = getCategoryMeta(item.category);
        return `
          <div class="armory-item" data-code-id="${escapeHtml(item.id)}">
            <div class="armory-item-top">
              <div class="armory-item-title">
                <span class="armory-weapon" title="${escapeHtml(item.weaponName)}">${escapeHtml(item.weaponName)}</span>
                <span class="cat-badge">${escapeHtml(cat.name)}</span>
                ${item.tag ? `<span class="armory-tag-pill">${escapeHtml(item.tag)}</span>` : ''}
              </div>
              <button type="button" class="btn btn-ghost btn-sm link-danger" data-action="delete-code" data-id="${escapeHtml(item.id)}">删除</button>
            </div>
            <div class="armory-code-text">${escapeHtml(item.fullCode)}</div>
            <div class="armory-copy-row">
              <div class="armory-copy-btns">
                <button type="button" class="btn btn-primary btn-sm" data-action="copy-full" data-id="${escapeHtml(item.id)}">复制完整码</button>
                <button type="button" class="btn btn-outline btn-sm" data-action="copy-short" data-id="${escapeHtml(item.id)}">仅复制代码</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderMapConfigList() {
    el.mapConfigList.innerHTML = state.maps
      .map((m) => {
        const diffHtml = m.difficulties
          .map((diffKey) => {
            const diff = DIFFICULTIES[diffKey];
            if (!diff) return '';
            const checked = m.enabledDifficulties.includes(diffKey);
            return `
              <label class="diff-toggle-pill">
                <input type="checkbox" data-action="toggle-map-diff" data-map-id="${escapeHtml(m.id)}" data-diff="${diffKey}" ${checked ? 'checked' : ''}>
                <span>${diff.shortName}</span>
              </label>
            `;
          })
          .join('');

        return `
          <div class="map-cfg-card${m.enabled ? '' : ' is-disabled'}">
            <div class="map-cfg-top">
              <label class="map-cfg-title">
                <input type="checkbox" data-action="toggle-map" data-map-id="${escapeHtml(m.id)}" ${m.enabled ? 'checked' : ''}>
                <span>${escapeHtml(m.name)}</span>
              </label>
              ${m.custom ? `<button type="button" class="link-btn link-danger" data-action="delete-map" data-map-id="${escapeHtml(m.id)}">删除</button>` : ''}
            </div>
            <div class="map-cfg-diffs">${diffHtml}</div>
          </div>
        `;
      })
      .join('');
  }

  function renderHistoryList() {
    if (!state.history.length) {
      el.historyList.innerHTML = '<div class="empty-state">暂无抽取记录</div>';
      return;
    }

    el.historyList.innerHTML = state.history
      .map((entry) => {
        const mapPart = entry.mapName
          ? `${escapeHtml(entry.mapName)}${entry.diffName ? ` · ${escapeHtml(entry.diffName)}` : ''}`
          : '仅抽枪械';
        const modePart = entry.mode === 'dual' ? '双枪' : entry.mode === 'single' ? '单枪' : '';
        const title = modePart ? `${mapPart} / ${modePart}` : mapPart;

        const weaponsHtml = (entry.weapons || [])
          .map(
            (w, idx) =>
              `<div><strong>武器 ${idx + 1}：</strong>${escapeHtml(w.categoryName)} · ${escapeHtml(w.weaponName)}</div>`
          )
          .join('');

        return `
          <div class="history-card">
            <div class="history-head">
              <div class="history-summary">${title}</div>
              <button type="button" class="btn btn-ghost btn-sm" data-action="copy-history" data-history-id="${escapeHtml(entry.id)}">复制</button>
            </div>
            ${weaponsHtml ? `<div class="history-weapons">${weaponsHtml}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  function renderAll() {
    updateMetrics();
    syncTopToggles();
    renderCategoryPoolChips();
    renderSavedCodesList();
    renderMapConfigList();
    renderHistoryList();
  }

  function buildBriefText(data) {
    const lines = ['【三角洲行动 · 烽火地带随机抽取】'];
    if (data.mapName) {
      lines.push(`行动地图：${data.mapName}${data.diffName ? `（${data.diffName}）` : ''}`);
    }
    if (data.mode) {
      lines.push(`武装配置：${data.mode === 'dual' ? '双枪' : '单枪'}`);
    }
    if (data.weapons && data.weapons.length) {
      data.weapons.forEach((w, idx) => {
        lines.push(`武器 ${idx + 1}：${w.categoryName} · ${w.weaponName}`);
      });
    }
    return lines.join('\n');
  }

  function pushHistory(record) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const time = `${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    state.history.unshift({
      id: uid('his'),
      time,
      ...record
    });
    if (state.history.length > 30) state.history.length = 30;
    saveState();
    updateMetrics();
    renderHistoryList();
  }

  // ==================== 地图抽取 ====================
  function setMapStatus(text, stateClass) {
    el.statusMap.textContent = text;
    el.statusMap.className = `status-pill${stateClass ? ` ${stateClass}` : ''}`;
  }

  function paintMapResult(mapObj, diffObj) {
    el.mapCodeTag.textContent = mapObj.code || 'MAP';
    el.resultMapName.textContent = mapObj.name;

    if (diffObj) {
      el.resultMapDiff.textContent = diffObj.name;
      el.resultMapDiff.className = `diff-badge ${diffObj.badgeClass}`;
    } else {
      el.resultMapDiff.textContent = '难度自选';
      el.resultMapDiff.className = 'diff-badge diff-standby';
    }
  }

  async function rollMapOnly(silentRecord) {
    const activeMaps = state.maps.filter((m) => m.enabled);
    if (!activeMaps.length) {
      showToast('请至少在地图池中启用 1 张地图！', 'warn');
      return null;
    }

    const chosenMap = pickRandom(activeMaps);
    let chosenDiff = null;
    if (state.rollDifficulty) {
      const diffPool = chosenMap.enabledDifficulties.length ? chosenMap.enabledDifficulties : chosenMap.difficulties;
      if (diffPool.length) {
        chosenDiff = DIFFICULTIES[pickRandom(diffPool)] || null;
      }
    }

    el.mapDisplay.classList.remove('is-locked');
    el.mapDisplay.classList.add('is-rolling');
    setMapStatus('抽取中', 'is-rolling');

    if (!state.fastMode) {
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const fakeMap = pickRandom(activeMaps);
        const fakeDiffKey = fakeMap.enabledDifficulties.length
          ? pickRandom(fakeMap.enabledDifficulties)
          : fakeMap.difficulties[0];
        paintMapResult(fakeMap, state.rollDifficulty ? DIFFICULTIES[fakeDiffKey] : null);
        TacticalSound.tick();
        await sleep(45 + i * 14);
      }
    }

    el.mapDisplay.classList.remove('is-rolling');
    el.mapDisplay.classList.add('is-locked');
    setMapStatus('已锁定', 'is-locked');
    paintMapResult(chosenMap, chosenDiff);
    TacticalSound.lock();

    currentResult.map = chosenMap;
    currentResult.difficulty = chosenDiff;
    updateCopyBriefButton();

    if (!silentRecord) {
      pushHistory({
        mapName: chosenMap.name,
        diffName: chosenDiff ? chosenDiff.name : '',
        mode: null,
        weapons: []
      });
    }

    return { map: chosenMap, difficulty: chosenDiff };
  }

  // ==================== 独立三级抽枪引擎（完全不依赖改枪码） ====================
  function getEligibleCategories(excludeWeaponNames) {
    const excluded = new Set(excludeWeaponNames || []);
    return WEAPON_CATEGORIES.filter((cat) => {
      if (!state.enabledCategories.includes(cat.id)) return false;
      const list = WEAPON_ROSTER[cat.id] || [];
      return list.some((name) => !excluded.has(name));
    });
  }

  function getEligibleWeaponsInCategory(catId, excludeWeaponNames) {
    const excluded = new Set(excludeWeaponNames || []);
    return (WEAPON_ROSTER[catId] || []).filter((name) => !excluded.has(name));
  }

  function setSlotRerollEnabled(slotIdx, enabled) {
    const btn = $(`weapon-slot-${slotIdx}`).querySelector('.btn-reroll-slot');
    if (btn) btn.disabled = !enabled;
  }

  function resetSlotToLockedInactive(slotIdx) {
    const slotEl = $(`weapon-slot-${slotIdx}`);
    slotEl.classList.add('is-inactive');
    slotEl.classList.remove('is-active-locked');
    $(`slot-tier2-${slotIdx}`).classList.remove('is-rolling', 'is-locked');
    $(`slot-tier3-${slotIdx}`).classList.remove('is-rolling', 'is-locked');

    const stCat = $(`status-slot-cat-${slotIdx}`);
    const stWeapon = $(`status-slot-weapon-${slotIdx}`);
    stCat.textContent = '未启用';
    stCat.className = 'status-pill';
    stWeapon.textContent = '未启用';
    stWeapon.className = 'status-pill';

    $(`result-cat-${slotIdx}`).textContent = '双枪解锁';
    const wNameEl = $(`result-weapon-name-${slotIdx}`);
    wNameEl.textContent = '单枪未激活';
    wNameEl.classList.add('is-muted');
    setSlotRerollEnabled(slotIdx, false);
    currentResult.slots[slotIdx] = null;
  }

  async function rollSingleSlot(slotIdx, excludeWeaponNames) {
    const slotEl = $(`weapon-slot-${slotIdx}`);
    const tier2El = $(`slot-tier2-${slotIdx}`);
    const tier3El = $(`slot-tier3-${slotIdx}`);
    const stCat = $(`status-slot-cat-${slotIdx}`);
    const stWeapon = $(`status-slot-weapon-${slotIdx}`);
    const catNameEl = $(`result-cat-${slotIdx}`);
    const weaponNameEl = $(`result-weapon-name-${slotIdx}`);

    slotEl.classList.remove('is-inactive', 'is-active-locked');
    weaponNameEl.classList.remove('is-muted');
    setSlotRerollEnabled(slotIdx, false);

    const eligibleCats = getEligibleCategories(excludeWeaponNames);
    if (!eligibleCats.length) {
      stCat.textContent = '未选大类';
      stCat.className = 'status-pill is-warn';
      stWeapon.textContent = '无法抽取';
      stWeapon.className = 'status-pill is-warn';
      catNameEl.textContent = '请勾选大类';
      weaponNameEl.textContent = '无可用枪械';
      currentResult.slots[slotIdx] = null;
      return null;
    }

    // 第二级：抽取枪械大类
    const chosenCat = pickRandom(eligibleCats);
    tier2El.classList.remove('is-locked');
    tier2El.classList.add('is-rolling');
    stCat.textContent = '抽取中';
    stCat.className = 'status-pill is-rolling';

    stWeapon.textContent = '等待中';
    stWeapon.className = 'status-pill';

    if (!state.fastMode) {
      const steps = 9;
      for (let i = 0; i < steps; i++) {
        catNameEl.textContent = pickRandom(eligibleCats).name;
        TacticalSound.tick();
        await sleep(40 + i * 12);
      }
    }

    catNameEl.textContent = chosenCat.name;
    tier2El.classList.remove('is-rolling');
    tier2El.classList.add('is-locked');
    stCat.textContent = '已锁定';
    stCat.className = 'status-pill is-locked';
    TacticalSound.lock();

    // 第三级：抽取具体枪械名称
    const pool = getEligibleWeaponsInCategory(chosenCat.id, excludeWeaponNames);
    const chosenWeapon = pickRandom(pool);

    tier3El.classList.remove('is-locked');
    tier3El.classList.add('is-rolling');
    stWeapon.textContent = '抽取中';
    stWeapon.className = 'status-pill is-rolling';

    if (!state.fastMode) {
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        weaponNameEl.textContent = pickRandom(pool);
        TacticalSound.tick();
        await sleep(40 + i * 13);
      }
    }

    weaponNameEl.textContent = chosenWeapon;
    tier3El.classList.remove('is-rolling');
    tier3El.classList.add('is-locked');
    stWeapon.textContent = '已锁定';
    stWeapon.className = 'status-pill is-locked';
    slotEl.classList.add('is-active-locked');
    setSlotRerollEnabled(slotIdx, true);
    TacticalSound.lock();

    const slotResult = { category: chosenCat, weaponName: chosenWeapon };
    currentResult.slots[slotIdx] = slotResult;
    return slotResult;
  }

  async function rollTier1Mode() {
    const isDual = Math.random() * 100 < state.dualProbability;
    const chosenMode = isDual ? 'dual' : 'single';

    el.statusTier1.textContent = '抽取中';
    el.statusTier1.className = 'status-pill is-rolling';
    el.modeCardSingle.classList.remove('is-selected', 'is-dimmed', 'is-highlight');
    el.modeCardDual.classList.remove('is-selected', 'is-dimmed', 'is-highlight');

    if (!state.fastMode) {
      const flips = 8;
      for (let i = 0; i < flips; i++) {
        const showSingle = i % 2 === 0;
        el.modeCardSingle.classList.toggle('is-highlight', showSingle);
        el.modeCardDual.classList.toggle('is-highlight', !showSingle);
        TacticalSound.tick();
        await sleep(48 + i * 15);
      }
    }

    el.modeCardSingle.classList.remove('is-highlight');
    el.modeCardDual.classList.remove('is-highlight');

    if (chosenMode === 'single') {
      el.modeCardSingle.classList.add('is-selected');
      el.modeCardDual.classList.add('is-dimmed');
      el.statusTier1.textContent = '单枪';
    } else {
      el.modeCardDual.classList.add('is-selected');
      el.modeCardSingle.classList.add('is-dimmed');
      el.statusTier1.textContent = '双枪';
    }
    el.statusTier1.className = 'status-pill is-locked';
    TacticalSound.lock();

    currentResult.mode = chosenMode;
    return chosenMode;
  }

  async function rollLoadoutPipeline(silentRecord) {
    const eligibleCats = getEligibleCategories([]);
    if (!eligibleCats.length) {
      showToast('请至少在“04 抽枪大类池”中勾选 1 个枪械大类！', 'warn');
      return null;
    }

    const mode = await rollTier1Mode();
    if (!state.fastMode) await sleep(120);

    const weapons = [];
    if (mode === 'single') {
      resetSlotToLockedInactive(1);
      $('slot-role-0').textContent = '主武器（单枪）';
      const s0 = await rollSingleSlot(0, []);
      if (s0) weapons.push(s0);
    } else {
      $('slot-role-0').textContent = '主武器 1';
      $('slot-role-1').textContent = '主武器 2';
      const s0 = await rollSingleSlot(0, []);
      if (s0) weapons.push(s0);
      if (!state.fastMode) await sleep(100);
      const excludeNames = s0 ? [s0.weaponName] : [];
      const s1 = await rollSingleSlot(1, excludeNames);
      if (s1) weapons.push(s1);
    }

    updateCopyBriefButton();

    if (!silentRecord && weapons.length) {
      pushHistory({
        mapName: currentResult.map ? currentResult.map.name : '',
        diffName: currentResult.difficulty ? currentResult.difficulty.name : '',
        mode,
        weapons: weapons.map((w) => ({
          categoryName: w.category.name,
          weaponName: w.weaponName
        }))
      });
    }

    return { mode, weapons };
  }

  function updateCopyBriefButton() {
    const hasResult = Boolean(currentResult.map || currentResult.slots[0]);
    el.btnCopyBrief.disabled = isRolling || !hasResult;
  }

  function setBusy(busy) {
    isRolling = busy;
    el.btnRollAll.disabled = busy;
    el.btnRollLoadout.disabled = busy;
    el.btnRollMap.disabled = busy;
    el.btnRerollMapInline.disabled = busy;
    updateCopyBriefButton();
  }

  async function handleRollAll() {
    if (isRolling) return;
    if (!state.maps.some((m) => m.enabled)) {
      showToast('请先在“地图池”中启用至少 1 张地图！', 'warn');
      return;
    }
    if (!getEligibleCategories([]).length) {
      showToast('请至少勾选 1 个抽枪大类！', 'warn');
      return;
    }

    setBusy(true);
    try {
      const mapRes = await rollMapOnly(true);
      if (!state.fastMode) await sleep(110);
      const loadoutRes = await rollLoadoutPipeline(true);
      if (mapRes && loadoutRes && loadoutRes.weapons.length) {
        TacticalSound.deploy();
        pushHistory({
          mapName: mapRes.map.name,
          diffName: mapRes.difficulty ? mapRes.difficulty.name : '',
          mode: loadoutRes.mode,
          weapons: loadoutRes.weapons.map((w) => ({
            categoryName: w.category.name,
            weaponName: w.weaponName
          }))
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRollLoadoutOnly() {
    if (isRolling) return;
    setBusy(true);
    try {
      await rollLoadoutPipeline(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleRollMapOnly() {
    if (isRolling) return;
    setBusy(true);
    try {
      await rollMapOnly(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleRerollSlot(slotIdx) {
    if (isRolling) return;
    const otherIdx = slotIdx === 0 ? 1 : 0;
    const excludeNames = [];
    if (currentResult.mode === 'dual' && currentResult.slots[otherIdx]) {
      excludeNames.push(currentResult.slots[otherIdx].weaponName);
    }

    setBusy(true);
    try {
      const res = await rollSingleSlot(slotIdx, excludeNames);
      if (res) {
        showToast(`已重抽：${res.category.name} · ${res.weaponName}`);
      }
    } finally {
      setBusy(false);
    }
  }

  // ==================== 独立改枪码储存弹窗 ====================
  let activeImportMode = 'batch';

  function openImportDialog() {
    el.textareaBatchCodes.value = '';
    el.singleWeapon.value = '';
    el.singleCode.value = '';
    el.singleTag.value = '';
    switchImportMode('batch');
    updateBatchPreview();
    el.dialogImport.showModal();
  }

  function switchImportMode(mode) {
    activeImportMode = mode;
    document.querySelectorAll('.import-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.importMode === mode);
    });
    el.importPaneBatch.hidden = mode !== 'batch';
    el.importPaneSingle.hidden = mode !== 'single';
  }

  function updateBatchPreview() {
    const items = Parser.parseBatch(el.textareaBatchCodes.value, el.selectFallbackCat.value);
    el.parsePreviewCount.textContent = `${items.length} 条`;
    if (!items.length) {
      el.parsePreviewList.innerHTML = '<div class="empty-mini">粘贴改枪码后自动识别分类</div>';
      return;
    }

    el.parsePreviewList.innerHTML = items
      .map(
        (item) => `
          <div class="parse-row">
            <div class="parse-row-left">
              <span class="cat-badge">${escapeHtml(item.categoryName)}</span>
              <strong>${escapeHtml(item.weaponName)}</strong>
            </div>
            <span style="color:var(--accent-primary);font-family:var(--font-mono);font-size:13.5px;">${escapeHtml(item.shortCode)}</span>
          </div>
        `
      )
      .join('');
  }

  function handleConfirmImport() {
    if (activeImportMode === 'batch') {
      const items = Parser.parseBatch(el.textareaBatchCodes.value, el.selectFallbackCat.value);
      if (!items.length) {
        showToast('请先粘贴有效的改枪码', 'warn');
        return;
      }

      const existingSet = new Set(state.savedCodes.map((l) => l.fullCode.toUpperCase()));
      let added = 0;
      let skipped = 0;

      for (const item of items) {
        if (existingSet.has(item.fullCode.toUpperCase())) {
          skipped++;
          continue;
        }
        state.savedCodes.unshift({
          id: uid('code'),
          category: item.category,
          weaponName: item.weaponName,
          fullCode: item.fullCode,
          shortCode: item.shortCode,
          tag: item.tag
        });
        existingSet.add(item.fullCode.toUpperCase());
        added++;
      }

      saveState();
      renderAll();
      el.dialogImport.close();
      showToast(skipped > 0 ? `已保存 ${added} 条（跳过 ${skipped} 条重复）` : `已保存 ${added} 条改枪码`);
    } else {
      const catId = el.singleCat.value;
      const rawCode = el.singleCode.value.trim();
      const customWeapon = el.singleWeapon.value.trim();
      const customTag = el.singleTag.value.trim();

      if (!rawCode) {
        showToast('请填写改枪码', 'warn');
        el.singleCode.focus();
        return;
      }

      const parsed = Parser.parseLine(rawCode, catId);
      const weaponName = customWeapon || (parsed ? parsed.weaponName : `${getCategoryMeta(catId).name}配装`);
      const shortCode = parsed ? parsed.shortCode : rawCode;
      const fullCode = rawCode.includes('-') ? rawCode : `${weaponName}-烽火地带-${shortCode}`;

      state.savedCodes.unshift({
        id: uid('code'),
        category: catId,
        weaponName,
        fullCode,
        shortCode,
        tag: customTag
      });

      saveState();
      renderAll();
      el.dialogImport.close();
      showToast(`已保存：${weaponName}`);
    }
  }

  function handleExportJson() {
    const payload = {
      app: 'DeltaForce-Hazard-Randomizer',
      version: 2,
      exportedAt: new Date().toISOString(),
      savedCodes: state.savedCodes,
      maps: state.maps
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `delta-force-codes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 备份');
  }

  function handleImportJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        const codes = Array.isArray(data.savedCodes) ? data.savedCodes : data.loadouts;
        if (!Array.isArray(codes)) throw new Error('invalid');
        state.savedCodes = codes;
        if (Array.isArray(data.maps) && data.maps.length) {
          state.maps = data.maps;
        }
        saveState();
        renderAll();
        showToast(`已恢复 ${state.savedCodes.length} 条改枪码`);
      } catch (_) {
        showToast('备份文件格式无效', 'warn');
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    el.btnToggleFast.addEventListener('click', () => {
      state.fastMode = !state.fastMode;
      saveState();
      syncTopToggles();
      showToast(state.fastMode ? '极速模式已开' : '滚动动画已开');
    });

    el.btnToggleSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      saveState();
      syncTopToggles();
      if (state.soundEnabled) TacticalSound.tick();
    });

    el.btnOpenImport.addEventListener('click', openImportDialog);
    el.btnImportInline.addEventListener('click', openImportDialog);

    el.btnRollAll.addEventListener('click', handleRollAll);
    el.btnRollLoadout.addEventListener('click', handleRollLoadoutOnly);
    el.btnRollMap.addEventListener('click', handleRollMapOnly);
    el.btnRerollMapInline.addEventListener('click', handleRollMapOnly);

    el.chkRollDifficulty.addEventListener('change', (e) => {
      state.rollDifficulty = e.target.checked;
      saveState();
    });

    el.rangeDualRate.addEventListener('input', (e) => {
      state.dualProbability = Number(e.target.value);
      saveState();
      syncTopToggles();
    });

    el.btnCopyBrief.addEventListener('click', () => {
      const weapons = currentResult.slots
        .filter(Boolean)
        .map((s) => ({
          categoryName: s.category.name,
          weaponName: s.weaponName
        }));
      const text = buildBriefText({
        mapName: currentResult.map ? currentResult.map.name : '',
        diffName: currentResult.difficulty ? currentResult.difficulty.name : '',
        mode: currentResult.mode,
        weapons
      });
      copyText(text, '抽取结果已复制');
    });

    el.slotsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-reroll-slot');
      if (!btn || btn.disabled) return;
      handleRerollSlot(Number(btn.dataset.slot));
    });

    el.categoryPoolChips.addEventListener('change', (e) => {
      const catId = e.target.dataset.catToggle;
      if (!catId) return;
      if (e.target.checked) {
        if (!state.enabledCategories.includes(catId)) state.enabledCategories.push(catId);
      } else {
        state.enabledCategories = state.enabledCategories.filter((id) => id !== catId);
      }
      saveState();
      renderCategoryPoolChips();
    });

    el.btnCatsAll.addEventListener('click', () => {
      state.enabledCategories = WEAPON_CATEGORIES.map((c) => c.id);
      saveState();
      renderCategoryPoolChips();
    });

    el.btnCatsInvert.addEventListener('click', () => {
      state.enabledCategories = WEAPON_CATEGORIES.filter((c) => !state.enabledCategories.includes(c.id)).map(
        (c) => c.id
      );
      saveState();
      renderCategoryPoolChips();
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b.dataset.tab === target;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('.tab-pane').forEach((pane) => {
          pane.hidden = pane.id !== `tab-${target}`;
        });
      });
    });

    el.armorySearch.addEventListener('input', renderSavedCodesList);
    el.armoryFilterCat.addEventListener('change', renderSavedCodesList);

    el.armoryList.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;
      const action = actionEl.dataset.action;
      const id = actionEl.dataset.id;
      const item = state.savedCodes.find((l) => l.id === id);
      if (!item) return;

      if (action === 'copy-full') {
        copyText(item.fullCode, `已复制完整码：${item.weaponName}`);
      } else if (action === 'copy-short') {
        copyText(item.shortCode, `已复制代码段：${item.shortCode}`);
      } else if (action === 'delete-code') {
        state.savedCodes = state.savedCodes.filter((l) => l.id !== id);
        saveState();
        renderAll();
        showToast(`已删除：${item.weaponName}`);
      }
    });

    el.btnExportJson.addEventListener('click', handleExportJson);
    el.btnImportJsonTrigger.addEventListener('click', () => el.inputImportJson.click());
    el.inputImportJson.addEventListener('change', (e) => {
      handleImportJsonFile(e.target.files[0]);
      e.target.value = '';
    });

    el.btnRestoreSamples.addEventListener('click', async () => {
      const ok = await askConfirm('填入示例改枪码', '将补充未存在的示例改枪码，不会删除你已保存的改枪码。', '确认填入');
      if (!ok) return;
      const existing = new Set(state.savedCodes.map((l) => l.fullCode.toUpperCase()));
      let added = 0;
      for (const sample of SAMPLE_LOADOUTS) {
        if (!existing.has(sample.fullCode.toUpperCase())) {
          state.savedCodes.push(clone(sample));
          added++;
        }
      }
      saveState();
      renderAll();
      showToast(added > 0 ? `已填入 ${added} 条示例` : '示例改枪码均已存在');
    });

    el.btnClearArmory.addEventListener('click', async () => {
      if (!state.savedCodes.length) return;
      const ok = await askConfirm('清空改枪码', '确定要清空所有已保存的改枪码吗？（清空后仍可正常抽枪）', '确认清空');
      if (!ok) return;
      state.savedCodes = [];
      saveState();
      renderAll();
      showToast('已清空改枪码库', 'warn');
    });

    el.mapConfigList.addEventListener('change', (e) => {
      const action = e.target.dataset.action;
      const mapId = e.target.dataset.mapId;
      const targetMap = state.maps.find((m) => m.id === mapId);
      if (!targetMap) return;

      if (action === 'toggle-map') {
        targetMap.enabled = e.target.checked;
      } else if (action === 'toggle-map-diff') {
        const diffKey = e.target.dataset.diff;
        if (e.target.checked) {
          if (!targetMap.enabledDifficulties.includes(diffKey)) {
            targetMap.enabledDifficulties.push(diffKey);
          }
        } else {
          targetMap.enabledDifficulties = targetMap.enabledDifficulties.filter((d) => d !== diffKey);
        }
      }
      saveState();
      renderMapConfigList();
    });

    el.mapConfigList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="delete-map"]');
      if (!btn) return;
      const mapId = btn.dataset.mapId;
      state.maps = state.maps.filter((m) => m.id !== mapId);
      saveState();
      renderAll();
      showToast('已移除地图');
    });

    el.btnOpenAddMap.addEventListener('click', () => {
      el.formAddMap.reset();
      el.dialogAddMap.showModal();
    });

    el.btnCloseAddMap.addEventListener('click', () => el.dialogAddMap.close());
    el.btnCancelAddMap.addEventListener('click', () => el.dialogAddMap.close());

    el.formAddMap.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = el.inputMapName.value.trim();
      if (!name) return;
      const code = (el.inputMapCode.value.trim() || 'MAP').toUpperCase();
      const diffs = Array.from(el.formAddMap.querySelectorAll('input[name="new-map-diff"]:checked')).map(
        (i) => i.value
      );
      const validDiffs = diffs.length ? diffs : ['normal'];

      state.maps.push({
        id: uid('map'),
        name,
        code,
        enabled: true,
        difficulties: validDiffs,
        enabledDifficulties: [...validDiffs],
        custom: true
      });
      saveState();
      renderAll();
      el.dialogAddMap.close();
      showToast(`已添加地图：${name}`);
    });

    el.btnResetMaps.addEventListener('click', async () => {
      const ok = await askConfirm('恢复默认地图池', '将恢复默认烽火地带 6 张地图配置。', '确认恢复');
      if (!ok) return;
      state.maps = clone(DEFAULT_MAPS);
      saveState();
      renderAll();
      showToast('已恢复默认地图池');
    });

    el.historyList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="copy-history"]');
      if (!btn) return;
      const entry = state.history.find((h) => h.id === btn.dataset.historyId);
      if (entry) {
        copyText(buildBriefText(entry), '抽取结果已复制');
      }
    });

    el.btnClearHistory.addEventListener('click', async () => {
      if (!state.history.length) return;
      const ok = await askConfirm('清空记录', '确定清空所有历史抽取记录吗？', '确认清空');
      if (!ok) return;
      state.history = [];
      saveState();
      renderAll();
      showToast('记录已清空');
    });

    el.btnCloseImport.addEventListener('click', () => el.dialogImport.close());
    el.btnCancelImport.addEventListener('click', () => el.dialogImport.close());
    el.btnConfirmImport.addEventListener('click', handleConfirmImport);

    document.querySelectorAll('.import-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchImportMode(btn.dataset.importMode));
    });

    el.textareaBatchCodes.addEventListener('input', updateBatchPreview);
    el.selectFallbackCat.addEventListener('change', updateBatchPreview);

    el.btnFillSamplePaste.addEventListener('click', () => {
      el.textareaBatchCodes.value = [
        'AUG突击步枪-烽火地带-6FQA9M208L1K4V7NB3C5D #满改',
        'P90冲锋枪-烽火地带-6FQB4R802T6N9W1XK7J3P #巷战',
        'SVD射手步枪-烽火地带-6FQC7S105M3P8Y2ZL9H6V #远距',
        '沙漠之鹰手枪-烽火地带-6FQD2T509K8Q1C4BM6N3W #跑刀'
      ].join('\n');
      updateBatchPreview();
    });
  }

  function init() {
    installDialogLightDismissFallback();
    populateCategorySelects();
    bindEvents();
    renderAll();
  }

  init();
})();

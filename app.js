'use strict';

(function initMobileApp() {
  const store = window.PracticeStore;
  const audio = window.PracticeAudio;

  const RING_RADIUS = 112;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
  const LONG_PRESS_MS = 420;

  let appState = store.loadFromStorage(window.localStorage);
  let lastIncrementTs = 0;
  let lastMistakeTs = 0;
  let cooldownToastTimer = null;
  let wakeLockSentinel = null;
  let activeSheetId = null;

  // Tooltip & long-press state
  let activeTooltipTarget = null;
  let longPressTimer = null;
  let longPressStart = null;
  let longPressHideTimer = null;
  let suppressNextClick = false;
  let suppressResetTimer = null;

  // DOM References
  const el = {
    openItemsBtn: document.getElementById('openItemsBtn'),
    openHistoryBtn: document.getElementById('openHistoryBtn'),
    wakeBadgeBtn: document.getElementById('wakeBadgeBtn'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    soundWave1: document.getElementById('soundWave1'),
    soundWave2: document.getElementById('soundWave2'),
    soundMuteLine: document.getElementById('soundMuteLine'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),

    activeItemTitle: document.getElementById('activeItemTitle'),
    activeItemTitleInput: document.getElementById('activeItemTitleInput'),
    modeTargetBtn: document.getElementById('modeTargetBtn'),
    modeStreakBtn: document.getElementById('modeStreakBtn'),

    counterStage: document.getElementById('counterStage'),
    ringContainer: document.getElementById('ringContainer'),
    ringProgress: document.getElementById('ringProgress'),
    goalBadge: document.getElementById('goalBadge'),
    mainCount: document.getElementById('mainCount'),
    targetDecBtn: document.getElementById('targetDecBtn'),
    targetInput: document.getElementById('targetInput'),
    targetIncBtn: document.getElementById('targetIncBtn'),

    streakBar: document.getElementById('streakBar'),
    ruleResetBtn: document.getElementById('ruleResetBtn'),
    ruleMinusBtn: document.getElementById('ruleMinusBtn'),
    bestStreakNum: document.getElementById('bestStreakNum'),
    attemptsNum: document.getElementById('attemptsNum'),
    cooldownToast: document.getElementById('cooldownToast'),

    mistakeBtn: document.getElementById('mistakeBtn'),
    mistakeIconUndo: document.getElementById('mistakeIconUndo'),
    mistakeIconFail: document.getElementById('mistakeIconFail'),
    incrementBtn: document.getElementById('incrementBtn'),
    resetBtn: document.getElementById('resetBtn'),

    sheetItems: document.getElementById('sheetItems'),
    sheetHistory: document.getElementById('sheetHistory'),
    sheetSettings: document.getElementById('sheetSettings'),
    todayRepsNum: document.getElementById('todayRepsNum'),
    todayRoundsNum: document.getElementById('todayRoundsNum'),
    newItemForm: document.getElementById('newItemForm'),
    newItemInput: document.getElementById('newItemInput'),
    itemsList: document.getElementById('itemsList'),
    weekChartHeader: document.getElementById('weekChartHeader'),
    weekTotalText: document.getElementById('weekTotalText'),
    weekChart: document.getElementById('weekChart'),
    historyList: document.getElementById('historyList'),

    cooldownSelect: document.getElementById('cooldownSelect'),
    volumeRange: document.getElementById('volumeRange'),
    volumeValueText: document.getElementById('volumeValueText'),
    testSoundBtn: document.getElementById('testSoundBtn'),
    hapticToggle: document.getElementById('hapticToggle'),
    wakeLockToggle: document.getElementById('wakeLockToggle'),
    pedalToggle: document.getElementById('pedalToggle'),

    glassTooltip: document.getElementById('glassTooltip'),
  };

  // Initialize SVG ring stroke
  el.ringProgress.style.strokeDasharray = `${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`;
  el.ringProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE);

  function saveState() {
    store.saveToStorage(window.localStorage, appState);
  }

  // ==================== SVG Helpers ====================
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    return node;
  }

  function createTargetIcon(size = 12) {
    const svg = createSvgEl('svg', {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    svg.append(
      createSvgEl('circle', { cx: 12, cy: 12, r: 9 }),
      createSvgEl('circle', { cx: 12, cy: 12, r: 4.5 }),
      createSvgEl('circle', { cx: 12, cy: 12, r: 1.2, fill: 'currentColor' })
    );
    return svg;
  }

  function createStreakIcon(size = 12) {
    const svg = createSvgEl('svg', {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    svg.append(
      createSvgEl('path', {
        d: 'M12 2c.5 3.5-2 5.5-2 8.5a4 4 0 0 0 8 0c0-2-1-3.5-2-5 2.5 1.5 4 4.2 4 7a8 8 0 1 1-16 0c0-4.2 3.2-7.8 8-10.5z',
      })
    );
    return svg;
  }

  function createCloseIcon(size = 13) {
    const svg = createSvgEl('svg', {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'aria-hidden': 'true',
    });
    svg.append(
      createSvgEl('line', { x1: 6, y1: 6, x2: 18, y2: 18 }),
      createSvgEl('line', { x1: 18, y1: 6, x2: 6, y2: 18 })
    );
    return svg;
  }

  // ==================== Tooltip (Long-press for Touch + Hover for Mouse) ====================
  function positionGlassTooltip(target) {
    const tip = el.glassTooltip;
    if (!tip || !target) return;
    const text = target.getAttribute('data-tooltip');
    if (!text) {
      hideGlassTooltip();
      return;
    }

    tip.textContent = text;
    tip.setAttribute('aria-hidden', 'false');
    tip.style.left = '0px';
    tip.style.top = '0px';

    const margin = 10;
    const gap = 10;
    const rect = target.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();

    let left = rect.left + (rect.width - tipRect.width) / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - tipRect.width - margin));

    let top = rect.top - tipRect.height - gap;
    if (top < margin) {
      top = rect.bottom + gap;
    }
    top = Math.max(margin, Math.min(top, window.innerHeight - tipRect.height - margin));

    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
    tip.classList.add('is-visible');
  }

  function showGlassTooltip(target) {
    if (!target || !target.getAttribute('data-tooltip')) return;
    if (longPressHideTimer) {
      clearTimeout(longPressHideTimer);
      longPressHideTimer = null;
    }
    activeTooltipTarget = target;
    positionGlassTooltip(target);
  }

  function hideGlassTooltip() {
    activeTooltipTarget = null;
    if (longPressHideTimer) {
      clearTimeout(longPressHideTimer);
      longPressHideTimer = null;
    }
    if (!el.glassTooltip) return;
    el.glassTooltip.classList.remove('is-visible');
    el.glassTooltip.setAttribute('aria-hidden', 'true');
  }

  function setTooltip(node, text) {
    if (!node) return;
    node.setAttribute('data-tooltip', text);
    node.setAttribute('aria-label', text);
    if (activeTooltipTarget === node) {
      positionGlassTooltip(node);
    }
  }

  function cancelLongPressTimer() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    longPressStart = null;
  }

  function scheduleSuppressReset() {
    if (suppressResetTimer) clearTimeout(suppressResetTimer);
    suppressResetTimer = setTimeout(() => {
      suppressNextClick = false;
      suppressResetTimer = null;
    }, 450);
  }

  // Capture click suppression if a long-press tooltip was just triggered
  document.addEventListener('click', (e) => {
    if (suppressNextClick) {
      suppressNextClick = false;
      if (suppressResetTimer) {
        clearTimeout(suppressResetTimer);
        suppressResetTimer = null;
      }
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  document.addEventListener('pointerdown', (e) => {
    audio.unlockAudio();
    ensureWakeLockIfEnabled();

    if (e.pointerType === 'mouse') return;
    const target = e.target && e.target.closest ? e.target.closest('[data-tooltip]') : null;
    if (!target) {
      hideGlassTooltip();
      return;
    }
    if (activeTooltipTarget && activeTooltipTarget !== target) {
      hideGlassTooltip();
    }

    cancelLongPressTimer();
    longPressStart = { x: e.clientX, y: e.clientY };
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      suppressNextClick = true;
      scheduleSuppressReset();
      showGlassTooltip(target);
      if (appState.settings.hapticEnabled) audio.vibrate(10);
    }, LONG_PRESS_MS);
  });

  document.addEventListener('pointermove', (e) => {
    if (!longPressTimer || !longPressStart) return;
    const dx = Math.abs(e.clientX - longPressStart.x);
    const dy = Math.abs(e.clientY - longPressStart.y);
    if (dx > 10 || dy > 10) {
      cancelLongPressTimer();
    }
  });

  document.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    cancelLongPressTimer();
    if (activeTooltipTarget) {
      longPressHideTimer = setTimeout(() => {
        hideGlassTooltip();
      }, 1100);
    }
  });

  document.addEventListener('pointercancel', () => {
    cancelLongPressTimer();
    hideGlassTooltip();
  });

  // Mouse hover support for desktop browsers / preview
  document.addEventListener('mouseover', (e) => {
    if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;
    const target = e.target && e.target.closest ? e.target.closest('[data-tooltip]') : null;
    if (!target) return;
    if (target !== activeTooltipTarget) showGlassTooltip(target);
  });

  document.addEventListener('mouseout', (e) => {
    if (!activeTooltipTarget || longPressHideTimer) return;
    const related = e.relatedTarget && e.relatedTarget.closest
      ? e.relatedTarget.closest('[data-tooltip]')
      : null;
    if (related !== activeTooltipTarget) {
      if (related) showGlassTooltip(related);
      else hideGlassTooltip();
    }
  });

  document.addEventListener('scroll', () => {
    cancelLongPressTimer();
    hideGlassTooltip();
  }, true);

  // ==================== Wake Lock ====================
  async function requestWakeLock() {
    if (!appState.settings.wakeLockEnabled) return;
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    if (wakeLockSentinel) return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
        renderWakeBadge();
      });
      renderWakeBadge();
    } catch (_err) {
      wakeLockSentinel = null;
    }
  }

  async function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    try {
      await wakeLockSentinel.release();
    } catch (_err) {
      // Ignore
    }
    wakeLockSentinel = null;
    renderWakeBadge();
  }

  function ensureWakeLockIfEnabled() {
    if (appState.settings.wakeLockEnabled && !wakeLockSentinel) {
      requestWakeLock();
    }
  }

  function renderWakeBadge() {
    const enabled = Boolean(appState.settings.wakeLockEnabled);
    el.wakeBadgeBtn.classList.toggle('is-wake-on', enabled);
    setTooltip(
      el.wakeBadgeBtn,
      enabled
        ? (wakeLockSentinel ? '屏幕常亮防息屏已生效 · 点击关闭' : '屏幕常亮已启用 · 点击关闭')
        : '屏幕常亮防息屏已关闭 · 点击开启'
    );
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && appState.settings.wakeLockEnabled) {
      requestWakeLock();
    }
  });

  // ==================== Feedback & Animations ====================
  function triggerAnim(node, className) {
    if (!node) return;
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
  }

  function flashCooldownToast() {
    el.cooldownToast.classList.add('is-visible');
    if (cooldownToastTimer) clearTimeout(cooldownToastTimer);
    cooldownToastTimer = setTimeout(() => {
      el.cooldownToast.classList.remove('is-visible');
    }, 1050);
  }

  function handleFeedbackEvent(event) {
    const { soundEnabled, soundVolume, hapticEnabled } = appState.settings;

    if (event === 'increment') {
      triggerAnim(el.mainCount, 'anim-pop');
      if (soundEnabled) audio.playIncrement(soundVolume);
      if (hapticEnabled) audio.vibrate(14);
    } else if (event === 'goal') {
      triggerAnim(el.ringContainer, 'anim-pop');
      if (soundEnabled) audio.playGoal(soundVolume);
      if (hapticEnabled) audio.vibrate([16, 36, 22, 36, 30]);
    } else if (event === 'mistake') {
      triggerAnim(el.ringContainer, 'anim-shake');
      if (soundEnabled) audio.playMistake(soundVolume);
      if (hapticEnabled) audio.vibrate([24, 40, 24]);
    } else if (event === 'undo') {
      triggerAnim(el.mainCount, 'anim-pop');
      if (hapticEnabled) audio.vibrate(10);
    }
  }

  // ==================== Core Actions ====================
  function doIncrement(fromSwipe = false) {
    const now = Date.now();
    const cooldown = Number.isFinite(appState.settings.cooldownMs) ? appState.settings.cooldownMs : 800;
    if (cooldown > 0 && now - lastIncrementTs < cooldown) {
      flashCooldownToast();
      return false;
    }
    lastIncrementTs = now;
    const res = store.incrementActive(appState, new Date());
    appState = res.state;
    saveState();
    renderAll();
    if (fromSwipe) triggerAnim(el.ringContainer, 'anim-swipe-right');
    handleFeedbackEvent(res.event);
    return true;
  }

  function doMistake(fromSwipe = false) {
    const now = Date.now();
    if (now - lastMistakeTs < 250) return false;
    lastMistakeTs = now;
    const res = store.triggerMistakeOrUndo(appState, new Date());
    appState = res.state;
    saveState();
    renderAll();
    if (fromSwipe) triggerAnim(el.ringContainer, 'anim-swipe-left');
    handleFeedbackEvent(res.event);
    return true;
  }

  function doReset() {
    appState = store.resetCurrentCount(appState, new Date());
    saveState();
    renderAll();
    if (appState.settings.hapticEnabled) audio.vibrate(10);
  }

  // ==================== Render ====================
  function renderMainStage() {
    const item = store.getActiveItem(appState);
    const s = appState.settings;
    if (!item) return;

    const isGoal = item.count >= item.target;
    const isStreak = item.mode === 'streak';
    const ratio = item.target > 0 ? Math.min(1, item.count / item.target) : 0;

    renderWakeBadge();

    el.soundWave1.classList.toggle('hidden', !s.soundEnabled);
    el.soundWave2.classList.toggle('hidden', !s.soundEnabled);
    el.soundMuteLine.classList.toggle('hidden', s.soundEnabled);
    setTooltip(el.soundToggleBtn, s.soundEnabled ? '提示音已开启 · 点击静音' : '提示音已静音 · 点击开启');

    el.activeItemTitle.textContent = item.name;
    el.modeTargetBtn.classList.toggle('is-active', !isStreak);
    el.modeStreakBtn.classList.toggle('is-active', isStreak);

    el.ringContainer.classList.toggle('is-goal', isGoal);
    el.goalBadge.classList.toggle('hidden', !isGoal);
    el.mainCount.textContent = String(item.count);
    el.mainCount.classList.toggle('is-wide', String(item.count).length >= 3);

    if (document.activeElement !== el.targetInput) {
      el.targetInput.value = String(item.target);
    }

    const offset = RING_CIRCUMFERENCE * (1 - ratio);
    el.ringProgress.style.strokeDashoffset = String(offset);

    el.streakBar.classList.toggle('hidden', !isStreak);
    el.ruleResetBtn.classList.toggle('is-active', item.mistakeRule === 'reset');
    el.ruleMinusBtn.classList.toggle('is-active', item.mistakeRule === 'minus1');
    el.bestStreakNum.textContent = String(item.bestStreak || 0);
    el.attemptsNum.textContent = String(item.attempts || 0);

    el.mistakeBtn.classList.toggle('is-mistake-mode', isStreak);
    el.mistakeIconUndo.classList.toggle('hidden', isStreak);
    el.mistakeIconFail.classList.toggle('hidden', !isStreak);
    setTooltip(
      el.mistakeBtn,
      isStreak
        ? (item.mistakeRule === 'minus1' ? '记录弹错：计数退回 1' : '记录弹错：计数归零')
        : '撤销 -1'
    );

    // Settings controls sync
    el.cooldownSelect.value = String(s.cooldownMs);
    const volPct = Math.round((s.soundVolume || 0) * 100);
    el.volumeRange.value = String(volPct);
    el.volumeValueText.textContent = `${volPct}%`;
    el.hapticToggle.checked = Boolean(s.hapticEnabled);
    el.wakeLockToggle.checked = Boolean(s.wakeLockEnabled);
    el.pedalToggle.checked = Boolean(s.pedalEnabled);
  }

  function renderItemsSheet() {
    const todayKey = store.getLocalDateKey();
    const todayRec = (appState.history && appState.history[todayKey]) || { totalReps: 0, completedRounds: 0 };
    el.todayRepsNum.textContent = String(todayRec.totalReps || 0);
    el.todayRoundsNum.textContent = String(todayRec.completedRounds || 0);

    el.itemsList.innerHTML = '';
    appState.items.forEach((item) => {
      const card = document.createElement('div');
      card.className = `item-card${item.id === appState.activeItemId ? ' is-active' : ''}`;

      const main = document.createElement('div');
      main.className = 'item-card-main';

      const nameEl = document.createElement('div');
      nameEl.className = 'item-card-name';
      nameEl.textContent = item.name;

      const metaEl = document.createElement('div');
      metaEl.className = 'item-card-meta';

      const isStreak = item.mode === 'streak';
      const modeTag = document.createElement('span');
      modeTag.className = `badge-mode-icon${isStreak ? ' is-streak' : ''}`;
      modeTag.appendChild(isStreak ? createStreakIcon(12) : createTargetIcon(12));
      setTooltip(modeTag, isStreak ? '难点连对模式' : '目标计数模式');

      const numsEl = document.createElement('span');
      numsEl.className = 'item-card-nums';
      numsEl.textContent = `${item.count}/${item.target}`;

      const totalEl = document.createElement('span');
      totalEl.className = 'item-card-total';
      totalEl.textContent = `· 累计 ${item.totalReps}`;

      metaEl.append(modeTag, numsEl, totalEl);
      main.append(nameEl, metaEl);

      const delBtn = document.createElement('button');
      delBtn.className = 'item-delete-btn';
      delBtn.type = 'button';
      delBtn.appendChild(createCloseIcon(13));
      setTooltip(delBtn, '删除该段落');
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        hideGlassTooltip();
        appState = store.deleteItem(appState, item.id, new Date());
        saveState();
        renderAll();
      });

      card.addEventListener('click', () => {
        if (item.id !== appState.activeItemId) {
          appState = store.setActiveItem(appState, item.id);
          saveState();
          renderAll();
        }
        closeSheet('sheetItems');
      });

      card.append(main, delBtn);
      el.itemsList.appendChild(card);
    });
  }

  function renderHistorySheet() {
    const days = store.getLast7DaysStats(appState, new Date());
    const weekSum = days.reduce((sum, d) => sum + d.totalReps, 0);
    el.weekTotalText.textContent = String(weekSum);
    setTooltip(el.weekChartHeader, `最近 7 天累计练习 ${weekSum} 次`);

    const maxReps = Math.max(1, ...days.map((d) => d.totalReps));
    el.weekChart.innerHTML = '';
    days.forEach((d, idx) => {
      const col = document.createElement('div');
      const isToday = idx === days.length - 1;
      col.className = `chart-col${isToday ? ' is-today' : ''}`;
      setTooltip(col, `${d.label} · 练习 ${d.totalReps} 次`);

      const val = document.createElement('div');
      val.className = 'chart-val';
      val.textContent = d.totalReps > 0 ? String(d.totalReps) : '';

      const barWrap = document.createElement('div');
      barWrap.className = 'chart-bar-wrap';

      const bar = document.createElement('div');
      bar.className = 'chart-bar';
      const heightPct = d.totalReps > 0 ? Math.max(10, Math.round((d.totalReps / maxReps) * 100)) : 4;
      bar.style.height = `${heightPct}%`;

      barWrap.appendChild(bar);

      const label = document.createElement('div');
      label.className = 'chart-label';
      label.textContent = d.label;

      col.append(val, barWrap, label);
      el.weekChart.appendChild(col);
    });

    const keys = Object.keys(appState.history || {})
      .filter((k) => {
        const r = appState.history[k];
        return r && (r.totalReps > 0 || r.mistakes > 0);
      })
      .sort((a, b) => b.localeCompare(a));

    el.historyList.innerHTML = '';
    if (keys.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = '暂无练习记录，轻触圆环开始第一遍吧 ♪';
      el.historyList.appendChild(empty);
      return;
    }

    const todayKey = store.getLocalDateKey();
    keys.forEach((k) => {
      const rec = appState.history[k];
      const dayCard = document.createElement('div');
      dayCard.className = 'history-day-card';

      const head = document.createElement('div');
      head.className = 'history-day-head';
      const title = document.createElement('span');
      title.textContent = k === todayKey ? `今天 (${k.slice(5)})` : k;
      const total = document.createElement('span');
      total.className = 'history-day-total';
      total.textContent = `${rec.totalReps || 0} 次`;
      head.append(title, total);
      dayCard.appendChild(head);

      const byItem = rec.byItem || {};
      Object.values(byItem)
        .filter((it) => it && (it.reps > 0 || it.mistakes > 0))
        .forEach((it) => {
          const row = document.createElement('div');
          row.className = 'history-item-row';
          const left = document.createElement('span');
          left.textContent = it.name || '练习段落';

          const right = document.createElement('span');
          right.className = 'history-item-stats';

          const repsSpan = document.createElement('span');
          repsSpan.textContent = String(it.reps || 0);
          right.appendChild(repsSpan);

          if (it.mistakes > 0) {
            const errPill = document.createElement('span');
            errPill.className = 'history-mistake-pill';
            errPill.textContent = `-${it.mistakes}`;
            right.appendChild(errPill);
          }

          row.append(left, right);
          dayCard.appendChild(row);
        });

      el.historyList.appendChild(dayCard);
    });
  }

  function renderAll() {
    renderMainStage();
    renderItemsSheet();
    renderHistorySheet();
  }

  // ==================== Bottom Sheet Drawer Management ====================
  function openSheet(id) {
    hideGlassTooltip();
    const sheet = document.getElementById(id);
    if (!sheet) return;
    if (activeSheetId && activeSheetId !== id) {
      closeSheet(activeSheetId);
    }
    if (id === 'sheetItems') renderItemsSheet();
    if (id === 'sheetHistory') renderHistorySheet();
    activeSheetId = id;
    sheet.classList.remove('hidden');
    requestAnimationFrame(() => {
      sheet.classList.add('is-open');
    });
  }

  function closeSheet(id) {
    const targetId = id || activeSheetId;
    if (!targetId) return;
    const sheet = document.getElementById(targetId);
    if (!sheet) return;
    sheet.classList.remove('is-open');
    if (activeSheetId === targetId) activeSheetId = null;
    setTimeout(() => {
      if (!sheet.classList.contains('is-open')) {
        sheet.classList.add('hidden');
      }
    }, 240);
  }

  document.querySelectorAll('.sheet-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSheet(backdrop.id);
    });

    const header = backdrop.querySelector('.sheet-header');
    const panel = backdrop.querySelector('.bottom-sheet');
    if (header && panel) {
      let dragStartY = null;
      let dragDy = 0;

      header.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.sheet-close-btn')) return;
        dragStartY = e.clientY;
        dragDy = 0;
        panel.style.transition = 'none';
      });

      header.addEventListener('pointermove', (e) => {
        if (dragStartY === null) return;
        dragDy = Math.max(0, e.clientY - dragStartY);
        panel.style.transform = `translateY(${dragDy}px)`;
      });

      const endDrag = () => {
        if (dragStartY === null) return;
        panel.style.transition = '';
        panel.style.transform = '';
        if (dragDy > 60) {
          closeSheet(backdrop.id);
        }
        dragStartY = null;
        dragDy = 0;
      };
      header.addEventListener('pointerup', endDrag);
      header.addEventListener('pointercancel', endDrag);
    }
  });

  document.querySelectorAll('[data-close-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => closeSheet(btn.getAttribute('data-close-sheet')));
  });

  // ==================== Center Dial Tap & Swipe Gestures ====================
  let stageGesture = null;

  el.counterStage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target.closest('.target-stepper') || e.target.closest('#streakBar') || e.target.closest('#activeItemTitleInput')) {
      stageGesture = null;
      return;
    }
    stageGesture = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
      insideRing: Boolean(e.target.closest('#ringContainer')),
    };
  });

  el.counterStage.addEventListener('pointerup', (e) => {
    if (!stageGesture) return;
    const g = stageGesture;
    stageGesture = null;

    if (suppressNextClick) return;

    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const elapsed = Date.now() - g.time;

    if (absX >= 48 && absX > absY * 1.3) {
      if (dx > 0) {
        doIncrement(true);
      } else {
        doMistake(true);
      }
      return;
    }

    if (g.insideRing && absX < 12 && absY < 12 && elapsed < 380) {
      doIncrement(false);
    }
  });

  el.counterStage.addEventListener('pointercancel', () => {
    stageGesture = null;
  });

  // ==================== UI Event Bindings ====================
  el.openItemsBtn.addEventListener('click', () => openSheet('sheetItems'));
  el.openHistoryBtn.addEventListener('click', () => openSheet('sheetHistory'));
  el.openSettingsBtn.addEventListener('click', () => openSheet('sheetSettings'));

  el.wakeBadgeBtn.addEventListener('click', async () => {
    const next = !appState.settings.wakeLockEnabled;
    appState = store.updateSettings(appState, { wakeLockEnabled: next });
    saveState();
    if (next) await requestWakeLock();
    else await releaseWakeLock();
    renderAll();
  });

  el.soundToggleBtn.addEventListener('click', () => {
    appState = store.updateSettings(appState, { soundEnabled: !appState.settings.soundEnabled });
    saveState();
    renderAll();
  });

  // Inline rename
  el.activeItemTitle.addEventListener('click', () => {
    const item = store.getActiveItem(appState);
    if (!item) return;
    hideGlassTooltip();
    el.activeItemTitleInput.value = item.name;
    el.activeItemTitle.classList.add('hidden');
    el.activeItemTitleInput.classList.remove('hidden');
    el.activeItemTitleInput.focus();
    el.activeItemTitleInput.select();
  });

  function commitTitleRename() {
    const item = store.getActiveItem(appState);
    el.activeItemTitleInput.classList.add('hidden');
    el.activeItemTitle.classList.remove('hidden');
    if (!item) return;
    const nextName = el.activeItemTitleInput.value.trim();
    if (nextName && nextName !== item.name) {
      appState = store.updateItem(appState, item.id, { name: nextName }, new Date());
      saveState();
      renderAll();
    }
  }

  el.activeItemTitleInput.addEventListener('blur', commitTitleRename);
  el.activeItemTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      el.activeItemTitleInput.blur();
    } else if (e.key === 'Escape') {
      el.activeItemTitleInput.value = '';
      el.activeItemTitleInput.blur();
    }
  });

  // Mode & Mistake rule
  el.modeTargetBtn.addEventListener('click', () => {
    const item = store.getActiveItem(appState);
    if (!item || item.mode === 'target') return;
    appState = store.updateItem(appState, item.id, { mode: 'target' }, new Date());
    saveState();
    renderAll();
  });

  el.modeStreakBtn.addEventListener('click', () => {
    const item = store.getActiveItem(appState);
    if (!item || item.mode === 'streak') return;
    appState = store.updateItem(appState, item.id, { mode: 'streak' }, new Date());
    saveState();
    renderAll();
  });

  el.ruleResetBtn.addEventListener('click', () => {
    const item = store.getActiveItem(appState);
    if (!item || item.mistakeRule === 'reset') return;
    appState = store.updateItem(appState, item.id, { mistakeRule: 'reset' }, new Date());
    saveState();
    renderAll();
  });

  el.ruleMinusBtn.addEventListener('click', () => {
    const item = store.getActiveItem(appState);
    if (!item || item.mistakeRule === 'minus1') return;
    appState = store.updateItem(appState, item.id, { mistakeRule: 'minus1' }, new Date());
    saveState();
    renderAll();
  });

  // Target stepper
  function updateTarget(nextVal) {
    const item = store.getActiveItem(appState);
    if (!item) return;
    const clamped = Math.max(1, Math.min(999, Math.round(Number(nextVal) || 10)));
    appState = store.updateItem(appState, item.id, { target: clamped }, new Date());
    saveState();
    renderAll();
  }

  el.targetDecBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const item = store.getActiveItem(appState);
    if (item) updateTarget(item.target - 1);
  });

  el.targetIncBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const item = store.getActiveItem(appState);
    if (item) updateTarget(item.target + 1);
  });

  el.targetInput.addEventListener('change', () => updateTarget(el.targetInput.value));
  el.targetInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      el.targetInput.blur();
    }
  });

  // Dock buttons
  el.incrementBtn.addEventListener('click', () => doIncrement(false));
  el.mistakeBtn.addEventListener('click', () => doMistake(false));
  el.resetBtn.addEventListener('click', doReset);

  // Create item in sheet
  el.newItemForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = el.newItemInput.value.trim();
    if (!name) return;
    const current = store.getActiveItem(appState);
    appState = store.createItem(appState, {
      name,
      mode: current ? current.mode : 'target',
      target: current ? current.target : 10,
      mistakeRule: current ? current.mistakeRule : 'reset',
    }, new Date());
    el.newItemInput.value = '';
    el.newItemInput.blur();
    saveState();
    renderAll();
  });

  // Settings controls
  el.cooldownSelect.addEventListener('change', () => {
    appState = store.updateSettings(appState, { cooldownMs: Number(el.cooldownSelect.value) });
    saveState();
    renderAll();
  });

  el.volumeRange.addEventListener('input', () => {
    const vol = Number(el.volumeRange.value) / 100;
    el.volumeValueText.textContent = `${el.volumeRange.value}%`;
    appState = store.updateSettings(appState, {
      soundVolume: vol,
      soundEnabled: vol > 0 ? true : appState.settings.soundEnabled,
    });
    saveState();
    renderMainStage();
  });

  el.testSoundBtn.addEventListener('click', () => {
    audio.unlockAudio();
    audio.playGoal(appState.settings.soundVolume);
  });

  el.hapticToggle.addEventListener('change', () => {
    appState = store.updateSettings(appState, { hapticEnabled: el.hapticToggle.checked });
    saveState();
    if (el.hapticToggle.checked) audio.vibrate(14);
  });

  el.wakeLockToggle.addEventListener('change', async () => {
    const next = el.wakeLockToggle.checked;
    appState = store.updateSettings(appState, { wakeLockEnabled: next });
    saveState();
    if (next) await requestWakeLock();
    else await releaseWakeLock();
    renderMainStage();
  });

  el.pedalToggle.addEventListener('change', () => {
    appState = store.updateSettings(appState, { pedalEnabled: el.pedalToggle.checked });
    saveState();
  });

  // ==================== Bluetooth Pedal & External Keyboard ====================
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeSheetId) {
      closeSheet(activeSheetId);
      return;
    }

    if (!appState.settings.pedalEnabled || activeSheetId) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const incKeys = [' ', 'Spacebar', 'PageDown', 'ArrowRight', 'ArrowDown', 'Enter'];
    const misKeys = ['Backspace', 'PageUp', 'ArrowLeft', 'ArrowUp'];

    if (incKeys.includes(e.key) || e.code === 'Space' || e.code === 'NumpadAdd') {
      e.preventDefault();
      doIncrement(false);
    } else if (misKeys.includes(e.key) || e.code === 'NumpadSubtract') {
      e.preventDefault();
      doMistake(false);
    }
  });

  // ==================== Offline Service Worker ====================
  if ('serviceWorker' in navigator) {
    const isSecure = window.location.protocol === 'https:'
      || window.location.hostname === 'localhost'
      || window.location.hostname === '127.0.0.1';
    if (isSecure) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  // Boot
  renderAll();
  requestWakeLock();
})();

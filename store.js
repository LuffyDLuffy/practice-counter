(function attachMobileStore(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.PracticeStore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function createMobileStore() {
  'use strict';

  const STORAGE_KEY = 'practice_counter_mobile_v1';

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getLocalDateKey(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function generateId() {
    return `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getDefaultSettings() {
    return {
      cooldownMs: 800,
      soundEnabled: true,
      soundVolume: 0.6,
      hapticEnabled: true,
      wakeLockEnabled: true,
      pedalEnabled: true,
    };
  }

  function createSampleItem(nowIso) {
    const ts = nowIso || new Date().toISOString();
    return {
      id: 'item_default_1',
      name: '今日主攻段落（示例）',
      mode: 'target', // 'target' | 'streak'
      target: 10,
      mistakeRule: 'reset', // 'reset' | 'minus1'
      count: 0,
      bestStreak: 0,
      attempts: 0,
      completedRounds: 0,
      totalReps: 0,
      createdAt: ts,
      updatedAt: ts,
    };
  }

  function getDefaultState(now = new Date()) {
    const iso = now.toISOString();
    const sample = createSampleItem(iso);
    return {
      version: 1,
      activeItemId: sample.id,
      settings: getDefaultSettings(),
      items: [sample],
      history: {},
    };
  }

  function normalizeItem(raw, nowIso) {
    const ts = nowIso || new Date().toISOString();
    const targetNum = Number.isFinite(Number(raw && raw.target))
      ? Math.max(1, Math.min(999, Math.round(Number(raw.target))))
      : 10;
    const countNum = Number.isFinite(Number(raw && raw.count))
      ? Math.max(0, Math.round(Number(raw.count)))
      : 0;
    return {
      id: (raw && typeof raw.id === 'string' && raw.id.trim()) ? raw.id : generateId(),
      name: (raw && typeof raw.name === 'string' && raw.name.trim()) ? raw.name.trim() : '未命名练习段落',
      mode: raw && raw.mode === 'streak' ? 'streak' : 'target',
      target: targetNum,
      mistakeRule: raw && raw.mistakeRule === 'minus1' ? 'minus1' : 'reset',
      count: countNum,
      bestStreak: Number.isFinite(Number(raw && raw.bestStreak)) ? Math.max(0, Math.round(Number(raw.bestStreak))) : 0,
      attempts: Number.isFinite(Number(raw && raw.attempts)) ? Math.max(0, Math.round(Number(raw.attempts))) : 0,
      completedRounds: Number.isFinite(Number(raw && raw.completedRounds)) ? Math.max(0, Math.round(Number(raw.completedRounds))) : 0,
      totalReps: Number.isFinite(Number(raw && raw.totalReps)) ? Math.max(0, Math.round(Number(raw.totalReps))) : 0,
      createdAt: (raw && typeof raw.createdAt === 'string') ? raw.createdAt : ts,
      updatedAt: (raw && typeof raw.updatedAt === 'string') ? raw.updatedAt : ts,
    };
  }

  function normalizeSettings(raw) {
    const def = getDefaultSettings();
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      cooldownMs: Number.isFinite(Number(s.cooldownMs))
        ? Math.max(0, Math.min(5000, Math.round(Number(s.cooldownMs))))
        : def.cooldownMs,
      soundEnabled: typeof s.soundEnabled === 'boolean' ? s.soundEnabled : def.soundEnabled,
      soundVolume: Number.isFinite(Number(s.soundVolume))
        ? Math.max(0, Math.min(1, Number(s.soundVolume)))
        : def.soundVolume,
      hapticEnabled: typeof s.hapticEnabled === 'boolean' ? s.hapticEnabled : def.hapticEnabled,
      wakeLockEnabled: typeof s.wakeLockEnabled === 'boolean' ? s.wakeLockEnabled : def.wakeLockEnabled,
      pedalEnabled: typeof s.pedalEnabled === 'boolean' ? s.pedalEnabled : def.pedalEnabled,
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') {
      return getDefaultState();
    }
    const nowIso = new Date().toISOString();
    const items = Array.isArray(raw.items) && raw.items.length > 0
      ? raw.items.map((it) => normalizeItem(it, nowIso))
      : [createSampleItem(nowIso)];

    const activeExists = items.some((it) => it.id === raw.activeItemId);
    const activeItemId = activeExists ? raw.activeItemId : items[0].id;
    const history = raw.history && typeof raw.history === 'object' && !Array.isArray(raw.history)
      ? clone(raw.history)
      : {};

    return {
      version: 1,
      activeItemId,
      settings: normalizeSettings(raw.settings),
      items,
      history,
    };
  }

  function ensureTodayRecord(nextState, item, dateKey) {
    if (!nextState.history || typeof nextState.history !== 'object') {
      nextState.history = {};
    }
    if (!nextState.history[dateKey]) {
      nextState.history[dateKey] = {
        totalReps: 0,
        completedRounds: 0,
        mistakes: 0,
        byItem: {},
      };
    }
    const day = nextState.history[dateKey];
    if (!day.byItem || typeof day.byItem !== 'object') {
      day.byItem = {};
    }
    if (!day.byItem[item.id]) {
      day.byItem[item.id] = {
        name: item.name,
        reps: 0,
        completedRounds: 0,
        mistakes: 0,
      };
    } else {
      day.byItem[item.id].name = item.name;
    }
    return day;
  }

  function getActiveItem(state) {
    if (!state || !Array.isArray(state.items) || state.items.length === 0) return null;
    return state.items.find((it) => it.id === state.activeItemId) || state.items[0];
  }

  function incrementActive(state, now = new Date()) {
    const next = clone(state);
    const item = getActiveItem(next);
    if (!item) return { state: next, event: 'none' };

    const dateKey = getLocalDateKey(now);
    const day = ensureTodayRecord(next, item, dateKey);
    const itemDay = day.byItem[item.id];

    item.count += 1;
    item.totalReps += 1;
    item.attempts += 1;
    item.updatedAt = now.toISOString();

    if (item.mode === 'streak' && item.count > item.bestStreak) {
      item.bestStreak = item.count;
    }

    day.totalReps += 1;
    itemDay.reps += 1;

    const justReachedGoal = item.count === item.target;
    if (justReachedGoal) {
      item.completedRounds += 1;
      day.completedRounds += 1;
      itemDay.completedRounds += 1;
    }

    return {
      state: next,
      event: justReachedGoal ? 'goal' : 'increment',
    };
  }

  function triggerMistakeOrUndo(state, now = new Date()) {
    const next = clone(state);
    const item = getActiveItem(next);
    if (!item) return { state: next, event: 'none' };

    const dateKey = getLocalDateKey(now);
    const day = ensureTodayRecord(next, item, dateKey);
    const itemDay = day.byItem[item.id];
    item.updatedAt = now.toISOString();

    if (item.mode === 'streak') {
      item.attempts += 1;
      day.mistakes += 1;
      itemDay.mistakes += 1;
      if (item.mistakeRule === 'minus1') {
        item.count = Math.max(0, item.count - 1);
      } else {
        item.count = 0;
      }
      return { state: next, event: 'mistake' };
    }

    if (item.count > 0) {
      item.count -= 1;
      if (item.totalReps > 0) item.totalReps -= 1;
      if (item.attempts > 0) item.attempts -= 1;
      if (day.totalReps > 0) day.totalReps -= 1;
      if (itemDay.reps > 0) itemDay.reps -= 1;
    }
    return { state: next, event: 'undo' };
  }

  function resetCurrentCount(state, now = new Date()) {
    const next = clone(state);
    const item = getActiveItem(next);
    if (!item) return next;
    item.count = 0;
    item.updatedAt = now.toISOString();
    return next;
  }

  function createItem(state, payload = {}, now = new Date()) {
    const next = clone(state);
    const iso = now.toISOString();
    const newItem = normalizeItem({
      id: generateId(),
      name: payload.name || '新练习段落',
      mode: payload.mode || 'target',
      target: payload.target || 10,
      mistakeRule: payload.mistakeRule || 'reset',
      count: 0,
      bestStreak: 0,
      attempts: 0,
      completedRounds: 0,
      totalReps: 0,
      createdAt: iso,
      updatedAt: iso,
    }, iso);
    next.items.unshift(newItem);
    next.activeItemId = newItem.id;
    return next;
  }

  function updateItem(state, id, patch = {}, now = new Date()) {
    const next = clone(state);
    const idx = next.items.findIndex((it) => it.id === id);
    if (idx === -1) return next;

    const current = next.items[idx];
    const merged = normalizeItem({
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: now.toISOString(),
    }, now.toISOString());

    next.items[idx] = merged;

    const todayKey = getLocalDateKey(now);
    if (next.history && next.history[todayKey] && next.history[todayKey].byItem && next.history[todayKey].byItem[id]) {
      next.history[todayKey].byItem[id].name = merged.name;
    }
    return next;
  }

  function deleteItem(state, id, now = new Date()) {
    const next = clone(state);
    const remaining = next.items.filter((it) => it.id !== id);
    if (remaining.length === 0) {
      const fallback = createSampleItem(now.toISOString());
      fallback.id = generateId();
      fallback.name = '今日练习段落';
      next.items = [fallback];
      next.activeItemId = fallback.id;
    } else {
      next.items = remaining;
      if (next.activeItemId === id) {
        next.activeItemId = remaining[0].id;
      }
    }
    return next;
  }

  function setActiveItem(state, id) {
    const next = clone(state);
    if (next.items.some((it) => it.id === id)) {
      next.activeItemId = id;
    }
    return next;
  }

  function updateSettings(state, patch = {}) {
    const next = clone(state);
    next.settings = normalizeSettings({
      ...next.settings,
      ...patch,
    });
    return next;
  }

  function getLast7DaysStats(state, now = new Date()) {
    const base = now instanceof Date ? new Date(now.getTime()) : new Date(now);
    base.setHours(12, 0, 0, 0);
    const result = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(base.getTime());
      d.setDate(base.getDate() - offset);
      const dateKey = getLocalDateKey(d);
      const rec = state && state.history && state.history[dateKey] ? state.history[dateKey] : null;
      result.push({
        dateKey,
        label: offset === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`,
        totalReps: rec && Number.isFinite(rec.totalReps) ? rec.totalReps : 0,
        completedRounds: rec && Number.isFinite(rec.completedRounds) ? rec.completedRounds : 0,
        mistakes: rec && Number.isFinite(rec.mistakes) ? rec.mistakes : 0,
      });
    }
    return result;
  }

  function loadFromStorage(storage, key = STORAGE_KEY) {
    try {
      if (!storage || typeof storage.getItem !== 'function') {
        return getDefaultState();
      }
      const raw = storage.getItem(key);
      if (!raw || !raw.trim()) {
        return getDefaultState();
      }
      return normalizeState(JSON.parse(raw));
    } catch (_err) {
      return getDefaultState();
    }
  }

  function saveToStorage(storage, state, key = STORAGE_KEY) {
    try {
      if (!storage || typeof storage.setItem !== 'function') return false;
      storage.setItem(key, JSON.stringify(state));
      return true;
    } catch (_err) {
      return false;
    }
  }

  return {
    STORAGE_KEY,
    getLocalDateKey,
    getDefaultSettings,
    createSampleItem,
    getDefaultState,
    normalizeState,
    getActiveItem,
    incrementActive,
    triggerMistakeOrUndo,
    resetCurrentCount,
    createItem,
    updateItem,
    deleteItem,
    setActiveItem,
    updateSettings,
    getLast7DaysStats,
    loadFromStorage,
    saveToStorage,
  };
});

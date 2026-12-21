// The word sets and their saving to localStorage.
//
// The history: the sets that were used, the last used one first. Every set keeps everything that belongs to it:
// the words, the position in the file ("as in the file" order), the records and the pairs that are switched off.
// A built-in set (folder sets/) is one of them: at the very first start all of them are put into the history,
// after that they are like the files of the user (they can be deleted and pushed out by newer sets).
import { BUILTIN_SETS_DIR, BUILTIN_SETS_INDEX, MAX_SET_BYTES, SETS_KEY } from "../core/config.js";
import { EventTypes } from "../core/event-types.js";
import { mergeChangedSet, nameFromFile, parseWordSet, samePairs, sanitizeWordSet, viewForGame } from "../core/wordset.js";
import { GAME_IDS } from "../core/config.js";

export function createSetStore({ bus, store }) {
  let items = []; // the last used first
  let currentId = null;

  const current = () => items.find((item) => item.id === currentId) || null;
  const limits = () => ({ maxBytes: MAX_SET_BYTES, maxPairs: Number(store.getSettings().maxPairs) || 50 });
  const historySize = () => Math.max(1, Number(store.getSettings().historySize) || 10);

  function read() {
    try {
      const raw = localStorage.getItem(SETS_KEY);
      if (raw === null) return { fresh: true, items: [], current: null };
      const data = JSON.parse(raw);
      const list = (Array.isArray(data?.items) ? data.items : []).map(sanitizeWordSet).filter(Boolean);
      return { fresh: false, items: list, current: typeof data?.current === "string" ? data.current : null };
    } catch (e) {
      return { fresh: false, items: [], current: null };
    }
  }

  function write() {
    try {
      localStorage.setItem(SETS_KEY, JSON.stringify({ v: 1, current: currentId, items }));
    } catch (e) {
      console.warn("The word sets were not saved:", e);
    }
  }

  // Others get a copy, so a change is always made here
  // The game that is chosen: position and records of the snapshot are its own
  const activeGame = () => (GAME_IDS.includes(store.getSettings().game) ? store.getSettings().game : GAME_IDS[0]);
  const snapshot = (item) => {
    const view = viewForGame(item, activeGame());
    return { ...view, pairs: item.pairs.map((p) => [...p]), excluded: [...(item.excluded || [])], progress: undefined };
  };
  const summary = (item) => ({ id: item.id, name: item.name, langA: item.langA, langB: item.langB, pairs: item.pairs.length, source: item.source });
  const reportList = () => bus.emit(EventTypes.SETS_CHANGED, { items: items.map(summary), currentId });

  // The history is not longer than the setting says; the current set always stays
  function trim() {
    const limit = historySize();
    if (items.length <= limit) return false;
    const now = current();
    const others = items.filter((x) => x !== now).slice(0, now ? limit - 1 : limit);
    items = items.filter((x) => x === now || others.includes(x));
    return true;
  }

  function update(change) {
    const item = current();
    if (!item) return;
    Object.assign(item, change);
    write();
    bus.emit(EventTypes.SET_UPDATED, { set: snapshot(item) });
  }

  // The position and the records of one game
  function updateProgress(game, change) {
    const item = current();
    if (!item || !GAME_IDS.includes(game)) return;
    update({ progress: { ...item.progress, [game]: { ...item.progress[game], ...change } } });
  }

  // The set becomes the current one and the first of the history
  function activate(id, restored = false) {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    currentId = id;
    if (!restored) {
      item.lastUsed = Date.now();
      items = [item, ...items.filter((x) => x !== item)];
    }
    trim();
    write();
    bus.emit(EventTypes.SET_LOADED, { set: snapshot(item), restored });
    reportList();
  }

  // The file of a built-in set is read again when the set is opened: a new version of the app may have changed it
  async function fetchBuiltin(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    const name = decodeURIComponent(path.split("/").pop());
    const parsed = parseWordSet(await res.text(), name, { maxBytes: MAX_SET_BYTES, maxPairs: 500 });
    if (!parsed.ok) throw new Error(`${path}: ${parsed.key}`);
    return parsed.set;
  }

  async function refreshBuiltin(item) {
    if (item.source !== "builtin" || !item.path) return;
    try {
      const fresh = await fetchBuiltin(item.path);
      if (samePairs(item.pairs, fresh.pairs) && item.langA === fresh.langA && item.langB === fresh.langB) return;
      Object.assign(item, mergeChangedSet(item, fresh));
      write();
      if (item.id === currentId) bus.emit(EventTypes.SET_LOADED, { set: snapshot(item), restored: false });
      reportList();
    } catch (e) {
      // Offline or the file is gone: the saved copy is used
    }
  }

  // A file of the user (already checked)
  bus.on(EventTypes.SET_LOAD, ({ set: next }) => {
    const entry = sanitizeWordSet(next);
    if (!entry) return;
    // The same file again: the set that is already in the history keeps its progress and goes to the top
    if (!items.some((x) => x.id === entry.id)) items = [entry, ...items];
    activate(entry.id);
  });

  bus.on(EventTypes.SET_OPEN, ({ id }) => {
    activate(id);
    const item = current();
    if (item) refreshBuiltin(item);
  });

  bus.on(EventTypes.SET_REMOVE, ({ id }) => {
    items = items.filter((x) => x.id !== id);
    if (id !== currentId) {
      write();
      reportList();
      return;
    }
    currentId = null;
    if (items.length) activate(items[0].id, true);
    else closeCurrent();
  });

  bus.on(EventTypes.SETS_CLEAR, () => {
    items = [];
    closeCurrent();
  });

  function closeCurrent() {
    currentId = null;
    write();
    bus.emit(EventTypes.SET_CLOSED);
    reportList();
  }

  // A finished game: { position?, record?: { count, ms } }
  bus.on(EventTypes.GAME_END, ({ game, completed, position, count, ms, newRecord }) => {
    const item = current();
    if (!completed || !item) return;
    const progress = item.progress[game];
    if (!progress) return;
    const change = {};
    if (Number.isInteger(position)) change.position = position;
    if (newRecord) change.records = { ...progress.records, [count]: ms };
    if (Object.keys(change).length) updateProgress(game, change);
  });

  // A game without a result (Flip Card) saves only its place in the file
  bus.on(EventTypes.GAME_PROGRESS, ({ game, position }) => {
    if (Number.isInteger(position) && position >= 0) updateProgress(game, { position });
  });

  // "Reset records": the records of the chosen game
  bus.on(EventTypes.RECORD_RESET, () => updateProgress(activeGame(), { records: {} }));

  // A pair is switched off / on. The last pair that is on cannot be switched off (a game needs a pair).
  bus.on(EventTypes.WORD_TOGGLE, ({ index, included }) => {
    const item = current();
    if (!item || !Number.isInteger(index) || index < 0 || index >= item.pairs.length) return;
    const off = new Set(item.excluded || []);
    if (included) off.delete(index);
    else if (item.pairs.length - off.size > 1) off.add(index);
    // It is reported also when nothing changed: a switch that was refused goes back
    update({ excluded: [...off].sort((a, b) => a - b) });
  });

  // The history became shorter in the settings
  let shownGame = null;
  bus.on(EventTypes.SETTINGS_SAVE, () => {
    // Another game was chosen: the position and the records of that game go to the screens
    const game = activeGame();
    if (shownGame && game !== shownGame && current()) bus.emit(EventTypes.SET_UPDATED, { set: snapshot(current()) });
    shownGame = game;
    if (trim()) {
      write();
      reportList();
    }
  });

  // The first start ever: the built-in sets are put into the history, the first of the list is opened
  async function seed() {
    try {
      const res = await fetch(BUILTIN_SETS_INDEX, { cache: "no-cache" });
      if (!res.ok) return;
      const files = (await res.json())?.sets;
      if (!Array.isArray(files)) return;
      const found = [];
      for (const file of files) {
        try {
          const path = BUILTIN_SETS_DIR + encodeURIComponent(String(file));
          const set = await fetchBuiltin(path);
          found.push({ ...set, id: `b:${file}`, source: "builtin", path, name: nameFromFile(String(file)) });
        } catch (e) {
          console.warn("A built-in word set was skipped:", file, e);
        }
      }
      if (!found.length) return;
      // The first of the list is the newest, so it is the first of the history
      const now = Date.now();
      items = found.map((set, i) => ({ ...sanitizeWordSet({ ...set, lastUsed: now - i }) }));
      activate(items[0].id, true);
    } catch (e) {
      // No index (offline): the page stays empty until the user loads a file
    }
  }

  // The saved history is restored when the app starts
  function init() {
    const saved = read();
    if (saved.fresh) {
      seed();
      return;
    }
    items = saved.items;
    if (saved.current && items.some((x) => x.id === saved.current)) activate(saved.current, true);
    else reportList();
  }

  return { init };
}

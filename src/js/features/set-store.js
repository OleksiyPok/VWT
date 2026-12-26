// The word sets and their saving to localStorage.
//
// The list of the sets: the last used one first; nothing is deleted by the program, the user deletes. Every set keeps everything that belongs to it:
// the words, the position in the file ("as in the file" order), the records and the pairs that are switched off.
// A built-in set (folder sets/) is one of them: at every start the folder is read and the sets that were not
// offered yet are put into the list (the first start: all of them; later: the new files of the folder).
// A set that the user deleted ("seen" but not in the list) does not come back until "Restore" is pressed.

import { BUILTIN_SETS_DIR, BUILTIN_SETS_INDEX, MAX_SET_BYTES, SETS_KEY } from "../core/config.js";
import { EventTypes } from "../core/event-types.js";
import { mergeChangedSet, nameFromFile, parseWordSet, samePairs, sanitizeWordSet, viewForGame } from "../core/wordset.js";
import { GAME_IDS } from "../core/config.js";

// The format of the saved data
const SETS_VERSION = 2;

export function createSetStore({ bus, store }) {
  let items = []; // the last used first
  let currentId = null;
  let seen = []; // the files of the folder that were already put into the list (once)
  let indexFiles = []; // the files that the folder offers now (to know how many deleted sets can come back)
  let saveFailed = false; // the message about a full storage is shown once

  const current = () => items.find((item) => item.id === currentId) || null;
  const limits = () => ({ maxBytes: MAX_SET_BYTES, maxPairs: Number(store.getSettings().maxPairs) || 50 });

  function read() {
    try {
      const raw = localStorage.getItem(SETS_KEY);
      if (raw === null) return { fresh: true, items: [], current: null, seen: [] };
      const data = JSON.parse(raw);
      // Data of another format is not carried over: the list of the sets and the sizes of the letters start anew
      if (data?.v !== SETS_VERSION) {
        Object.keys(localStorage).filter((key) => key.startsWith("VWT-") && key.endsWith("-scale")).forEach((key) => localStorage.removeItem(key));
        return { fresh: true, items: [], current: null, seen: [] };
      }
      const list = (Array.isArray(data?.items) ? data.items : []).map(sanitizeWordSet).filter(Boolean);
      const seenFiles = Array.isArray(data.seen) ? data.seen.map(String) : [];
      return { fresh: false, items: list, current: typeof data?.current === "string" ? data.current : null, seen: seenFiles };
    } catch (e) {
      return { fresh: false, items: [], current: null, seen: [] };
    }
  }

  function write() {
    try {
      localStorage.setItem(SETS_KEY, JSON.stringify({ v: SETS_VERSION, current: currentId, seen, items }));
    } catch (e) {
      console.warn("The word sets were not saved:", e);
      if (!saveFailed) bus.emit(EventTypes.SET_ERROR, { key: "setsSaveFailed" });
      saveFailed = true;
    }
  }

  // Others get a copy, so a change is always made here
  // The game that is chosen: position and records of the snapshot are its own
  const activeGame = () => (GAME_IDS.includes(store.getSettings().game) ? store.getSettings().game : GAME_IDS[0]);
  const snapshot = (item) => {
    const view = viewForGame(item, activeGame());
    return { ...view, pairs: item.pairs.map((p) => [...p]), excluded: [...(item.excluded || [])], progress: undefined };
  };
  // Has the set something that is lost when it is deleted (records, switched-off words)?
  const hasProgress = (item) => (item.excluded || []).length > 0 || Object.values(item.progress || {}).some((p) => Object.keys(p.records || {}).length > 0);
  const summary = (item) => ({ id: item.id, name: item.name, langA: item.langA, langB: item.langB, pairs: item.pairs.length, source: item.source, lastUsed: item.lastUsed || 0, hasProgress: hasProgress(item) });
  // restorable: the sets of the folder that were deleted (they can come back)
  const restorable = () => indexFiles.filter((file) => !items.some((x) => x.id === `b:${file}`)).length;
  const reportList = () => bus.emit(EventTypes.SETS_CHANGED, { items: items.map(summary), currentId, restorable: restorable() });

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

  // Sets are deleted (one or many). The current one may be among them: then the next set opens
  function removeSets(ids) {
    const gone = new Set(ids);
    if (!items.some((x) => gone.has(x.id))) return;
    const hadCurrent = gone.has(currentId);
    items = items.filter((x) => !gone.has(x.id));
    if (!hadCurrent) {
      write();
      reportList();
      return;
    }
    currentId = null;
    if (items.length) activate(items[0].id, true);
    else closeCurrent();
  }
  bus.on(EventTypes.SET_REMOVE_MANY, ({ ids }) => removeSets(Array.isArray(ids) ? ids : []));

  // The deleted sets of the folder (and the new files of it) come back
  bus.on(EventTypes.SETS_RESTORE, async () => {
    seen = seen.filter((file) => items.some((x) => x.id === `b:${file}`));
    await syncBuiltin();
    write();
    if (!current() && items.length) activate(items[0].id, true);
    else reportList();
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

  // A game without a result (Word Cards) saves only its place in the file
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
    // The person decided about the word: its count starts anew and it is not brought back by "Restart"
    const progress = Object.fromEntries(
      Object.entries(item.progress).map(([game, p]) => {
        const streaks = { ...p.streaks };
        delete streaks[index];
        return [game, { ...p, streaks, auto: (p.auto || []).filter((i) => i !== index) }];
      }),
    );
    // It is reported also when nothing changed: a switch that was refused goes back
    update({ excluded: [...off].sort((a, b) => a - b), progress });
  });

  // Auto exclude: a right answer adds to the count of the word, a wrong one clears it
  bus.on(EventTypes.WORD_STREAK, ({ game, index, correct, after }) => {
    const item = current();
    const progress = item?.progress[game];
    if (!progress || !Number.isInteger(index) || index < 0 || index >= item.pairs.length) return;
    const streaks = { ...progress.streaks };
    const count = correct ? (streaks[index] || 0) + 1 : 0;
    const off = new Set(item.excluded || []);
    const exclude = count >= after && !off.has(index) && item.pairs.length - off.size > 1;
    if (count && !exclude) streaks[index] = count;
    else delete streaks[index];
    if (!exclude) {
      // Nothing to show: it is only saved
      item.progress = { ...item.progress, [game]: { ...progress, streaks } };
      write();
      return;
    }
    off.add(index);
    const auto = [...new Set([...(progress.auto || []), index])];
    update({ excluded: [...off].sort((a, b) => a - b), progress: { ...item.progress, [game]: { ...progress, streaks, auto } } });
  });

  bus.on(EventTypes.STREAK_RESET, ({ game }) => {
    const item = current();
    const progress = item?.progress[game];
    if (!progress) return;
    const back = new Set(progress.auto || []);
    update({ excluded: (item.excluded || []).filter((i) => !back.has(i)), progress: { ...item.progress, [game]: { ...progress, streaks: {}, auto: [] } } });
  });

  // The history became shorter in the settings
  let shownGame = null;
  bus.on(EventTypes.SETTINGS_SAVE, () => {
    // Another game was chosen: the position and the records of that game go to the screens
    const game = activeGame();
    if (shownGame && game !== shownGame && current()) bus.emit(EventTypes.SET_UPDATED, { set: snapshot(current()) });
    shownGame = game;
  });

  // The folder sets/: the files that were not offered yet are read and put into the history (at the end:
  // the sets that are used stay at the top). Returns true when something was added.
  async function syncBuiltin() {
    try {
      const res = await fetch(BUILTIN_SETS_INDEX, { cache: "no-cache" });
      if (!res.ok) return false;
      const files = (await res.json())?.sets;
      if (!Array.isArray(files)) return false;
      indexFiles = files.map(String);
      const before = seen.length;
      const fresh = files.map(String).filter((file, i, all) => all.indexOf(file) === i && !seen.includes(file) && !items.some((x) => x.id === `b:${file}`));
      // Files that are in the history already are only noted
      seen = [...new Set([...seen, ...files.map(String).filter((file) => items.some((x) => x.id === `b:${file}`))])];
      const loaded = await Promise.all(
        fresh.map(async (file) => {
          try {
            const path = BUILTIN_SETS_DIR + encodeURIComponent(file);
            const set = await fetchBuiltin(path);
            return { file, entry: sanitizeWordSet({ ...set, id: `b:${file}`, source: "builtin", path, name: nameFromFile(file), lastUsed: 0 }) };
          } catch (e) {
            console.warn("A built-in word set was skipped:", file, e);
            return null; // not noted: the next start tries again
          }
        }),
      );
      const added = loaded.filter((x) => x && x.entry);
      added.forEach(({ file, entry }) => {
        seen.push(file);
        items.push(entry);
      });
      return added.length > 0 || seen.length !== before;
    } catch (e) {
      // No index (offline): the sets of the history are used
      return false;
    }
  }

  // The saved history is restored when the app starts
  function init() {
    const saved = read();
    items = saved.items;
    seen = saved.seen;
    if (saved.current && items.some((x) => x.id === saved.current)) activate(saved.current, true);
    else reportList();
    // The folder is read at every start: the new sets appear in the list; when nothing is open, the first one is opened
    syncBuiltin().then((changed) => {
      if (changed) write();
      if (changed && !current() && items.length) activate(items[0].id, true);
      else reportList();
    });
  }

  return { init };
}

// The library of the word sets in localStorage: words, folder, position, records, switched-off pairs.
// Built-in sets (folder sets/) are added once (the list "seen"); a deleted one comes back only with "Restore".

import { BUILTIN_SETS_DIR, BUILTIN_SETS_INDEX, MAX_SET_BYTES, SETS_KEY } from "../core/config.js";
import { EventTypes } from "../core/event-types.js";
import { MAX_FOLDER_DEPTH, serializeWordSet, cleanFolderName, folderKey, isInside, mergeChangedSet, parseWordSet, resolveFolder, samePairs, sanitizeWordSet, validFolder, viewForGame, withPair } from "../core/wordset.js";
import { GAME_IDS } from "../core/config.js";

// The format of the saved data
const SETS_VERSION = 3;

export function createSetStore({ bus, store }) {
  let items = []; // the last used first
  let currentId = null;
  let seen = []; // the files of the folder that were already put into the list (once)
  let indexFiles = []; // the files that the folder offers now (to know how many deleted sets can come back)
  let folders = []; // the folders that the user made (an empty folder is kept only here)
  let saveFailed = false; // the message about a full storage is shown once

  const current = () => items.find((item) => item.id === currentId) || null;
  const limits = () => ({ maxBytes: MAX_SET_BYTES, maxPairs: Number(store.getSettings().maxPairs) || 50 });

  function read() {
    try {
      const raw = localStorage.getItem(SETS_KEY);
      if (raw === null) return { fresh: true, items: [], current: null, seen: [], folders: [] };
      const data = JSON.parse(raw);
      // Data of another format is not carried over: the list of the sets starts anew
      if (data?.v !== SETS_VERSION && data?.v !== 2) {
        return { fresh: true, items: [], current: null, seen: [], folders: [] };
      }
      // Version 2: the top folder was the first language ("nl"); now it is the pair ("nl-en")
      const rawItems = (Array.isArray(data?.items) ? data.items : []).map((x) => (data.v === 2 && x && validFolder(x.folder) ? { ...x, folder: withPair(validFolder(x.folder), x.langA, x.langB), ...(x.source === "builtin" ? {} : { folderUser: true }) } : x));
      const list = rawItems.map(sanitizeWordSet).filter(Boolean);
      const seenFiles = Array.isArray(data.seen) ? data.seen.map(String) : [];
      const pairOf = (lang) => {
        const pairs = new Set(list.filter((x) => x.langA === lang).map((x) => x.langB));
        return pairs.size === 1 ? [...pairs][0] : null;
      };
      const own = (Array.isArray(data.folders) ? data.folders : []).map(validFolder).filter((f) => f && f.length).map((f) => (data.v === 2 && pairOf(f[0]) ? withPair(f, f[0], pairOf(f[0])) : f));
      return { fresh: false, items: list, current: typeof data?.current === "string" ? data.current : null, seen: seenFiles, folders: own };
    } catch (e) {
      return { fresh: false, items: [], current: null, seen: [], folders: [] };
    }
  }

  function write() {
    try {
      localStorage.setItem(SETS_KEY, JSON.stringify({ v: SETS_VERSION, current: currentId, seen, folders, items }));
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
  const summary = (item) => ({
    id: item.id,
    name: item.name,
    langA: item.langA,
    langB: item.langB,
    pairs: item.pairs.length,
    learned: (item.excluded || []).length, // the words that are switched off (by hand or by auto exclude)
    folder: item.folder,
    source: item.source,
    lastUsed: item.lastUsed || 0,
    hasProgress: hasProgress(item),
  });
  // All folders: of the sets (with the ones above them) and the empty ones
  const allFolders = () => {
    const map = new Map();
    [...items.map((x) => x.folder), ...folders].forEach((f) => {
      for (let n = 1; n <= f.length; n++) map.set(folderKey(f.slice(0, n)), f.slice(0, n));
    });
    return [...map.values()].sort((a, b) => folderKey(a).localeCompare(folderKey(b)));
  };
  // Built-in sets that were deleted
  const restorable = () => indexFiles.filter((file) => !items.some((x) => x.id === `b:${file}`)).length;
  const reportList = () => bus.emit(EventTypes.SETS_CHANGED, { items: items.map(summary), folders: allFolders(), currentId, restorable: restorable() });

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
    return { ...parsed.set, folderMeta: parsed.set.folderMeta ?? null };
  }

  const urlOf = (file) => BUILTIN_SETS_DIR + file.split("/").map(encodeURIComponent).join("/");

  async function refreshBuiltin(item, quiet = false) {
    if (item.source !== "builtin" || !item.path) return;
    try {
      const fresh = await fetchBuiltin(item.path);
      const folder = item.folderUser ? item.folder : resolveFolder({ meta: fresh.folderMeta });
      const sameFolder = folderKey(folder) === folderKey(item.folder);
      if (samePairs(item.pairs, fresh.pairs) && item.langA === fresh.langA && item.langB === fresh.langB && sameFolder && item.folderMeta !== undefined && (item.renamed || item.name === fresh.name)) return;
      Object.assign(item, mergeChangedSet(item, fresh), { folder, folderMeta: fresh.folderMeta });
      if (quiet) return;
      write();
      if (item.id === currentId) bus.emit(EventTypes.SET_LOADED, { set: snapshot(item), restored: false });
      reportList();
    } catch (e) {
      // Offline or the file is gone: the saved copy is used
    }
  }

  // A file against the library: "same" (nothing to do), "update" (same folder + name or file name, other words), "new"
  const fileTitle = (id) => (id.startsWith("u:") ? id.slice(2, id.lastIndexOf(":")) : null);
  const lower = (x) => String(x).toLowerCase();
  const sameWords = (a, b) => a.langA === b.langA && a.langB === b.langB && samePairs(a.pairs, b.pairs);
  function classify(entry, batch = []) {
    const pool = [...items, ...batch];
    const exact = pool.find((x) => x.id === entry.id);
    if (exact) return { kind: "same", item: exact };
    const place = pool.find((x) => lower(x.name) === lower(entry.name) && folderKey(x.folder) === folderKey(entry.folder));
    const title = fileTitle(entry.id);
    const byFile = title === null ? [] : pool.filter((x) => fileTitle(x.id) === title);
    const match = place || (byFile.length === 1 ? byFile[0] : null);
    if (!match) return { kind: "new", item: null };
    return { kind: sameWords(match, entry) ? "same" : "update", item: match };
  }
  function applyUpdate(item, entry) {
    const merged = mergeChangedSet(item, entry);
    Object.assign(item, merged, { name: item.renamed ? item.name : entry.name, source: "user", path: "", folder: item.folderUser ? item.folder : entry.folder, folderUser: true });
  }

  // A checked file: new, same, or an update of a set that is here
  bus.on(EventTypes.SET_LOAD, ({ set: next }) => {
    const entry = sanitizeWordSet(next);
    if (!entry) return;
    const { kind, item } = classify(entry);
    if (kind === "new") {
      items = [entry, ...items];
      activate(entry.id);
      return;
    }
    if (kind === "update") applyUpdate(item, entry);
    activate(item.id);
  });

  // Export: files with "# path:" in the folders of the library
  bus.on(EventTypes.SETS_EXPORT, ({ ids, share }) => {
    const used = new Set();
    const files = items
      .filter((x) => Array.isArray(ids) && ids.includes(x.id))
      .map((item) => {
        const base = item.name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "set";
        const dir = item.folder.map((n) => n.replace(/[\\/:*?"<>|]+/g, "-")).join("/");
        let path = `${dir ? dir + "/" : ""}${base}.txt`;
        for (let n = 2; used.has(path.toLowerCase()); n++) path = `${dir ? dir + "/" : ""}${base} (${n}).txt`;
        used.add(path.toLowerCase());
        return { path, text: serializeWordSet(item), single: `${base}.txt` };
      });
    if (files.length) bus.emit(EventTypes.SETS_EXPORT_READY, { files, share });
  });

  // Import of many sets: first a preview, then SET_IMPORT
  let pending = [];
  bus.on(EventTypes.SET_IMPORT_PREVIEW, ({ sets = [], bad = 0, badNames = [] }) => {
    let bads = bad;
    pending = [];
    const rows = [];
    for (const raw of sets) {
      const entry = sanitizeWordSet(raw);
      if (!entry) {
        bads++;
        continue;
      }
      const { kind } = classify(entry, pending.filter((x) => x.kind === "new").map((x) => x.entry));
      if (kind !== "same") pending.push({ kind, entry });
      rows.push({ name: entry.name, folder: entry.folder, pairs: entry.pairs.length, kind });
    }
    bus.emit(EventTypes.IMPORT_PREVIEW, { items: rows, bad: bads, badNames });
  });

  // The previewed sets are added or replace the old ones
  bus.on(EventTypes.SET_IMPORT, () => {
    const todo = pending;
    pending = [];
    let any = false;
    for (const { entry } of todo) {
      const { kind, item } = classify(entry);
      if (kind === "new") items.push(entry);
      else if (kind === "update") applyUpdate(item, entry);
      else continue;
      any = true;
    }
    if (!any) return;
    write();
    if (!current()) activate(items[0].id, true);
    else {
      bus.emit(EventTypes.SET_LOADED, { set: snapshot(current()), restored: true });
      reportList();
    }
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

  // The list "Recent" is emptied: the sets, their records and switched off words stay
  bus.on(EventTypes.SETS_HISTORY_CLEAR, () => {
    items.forEach((item) => (item.lastUsed = 0));
    write();
    reportList();
  });

  // The deleted sets of the folder (and the new files of it) come back
  bus.on(EventTypes.SETS_RESTORE, async () => {
    seen = seen.filter((file) => items.some((x) => x.id === `b:${file}`));
    await syncBuiltin();
    write();
    if (!current() && items.length) activate(items[0].id, true);
    else reportList();
  });

  const folderOk = (f) => Array.isArray(f) && f.length <= MAX_FOLDER_DEPTH && validFolder(f) !== null;
  const changedLibrary = () => {
    write();
    reportList();
  };

  // The sets go to a folder; [] is the top of the library
  bus.on(EventTypes.SET_MOVE, ({ ids, folder }) => {
    const target = validFolder(folder) ?? (Array.isArray(folder) && !folder.length ? [] : null);
    if (!target || !Array.isArray(ids)) return;
    let any = false;
    items.forEach((item) => {
      if (!ids.includes(item.id)) return;
      item.folder = [...target];
      item.folderUser = true;
      any = true;
    });
    if (any) changedLibrary();
  });

  // Editing: the text of the set, read again like a file; the set is not refreshed from the folder any more
  bus.on(EventTypes.SET_EDIT_REQUEST, ({ id }) => {
    const item = items.find((x) => x.id === id);
    if (item) bus.emit(EventTypes.SET_EDIT_TEXT, { id, text: serializeWordSet(item, { path: false }) });
  });
  bus.on(EventTypes.SET_EDIT, ({ id, text }) => {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    const parsed = parseWordSet(text, `${item.name}.txt`, limits());
    if (!parsed.ok) {
      bus.emit(EventTypes.SET_ERROR, { key: parsed.key, params: parsed.params });
      return;
    }
    const merged = mergeChangedSet(item, parsed.set);
    Object.assign(item, merged, { name: item.name, source: "user", path: "", folderUser: true });
    write();
    if (item.id === currentId) bus.emit(EventTypes.SET_LOADED, { set: snapshot(item), restored: true });
    reportList();
    bus.emit(EventTypes.SET_EDITED, { id });
  });

  bus.on(EventTypes.SET_RENAME, ({ id, name }) => {
    const item = items.find((x) => x.id === id);
    const next = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!item || !next || next === item.name) return;
    item.name = next;
    item.renamed = true;
    if (item.id === currentId) bus.emit(EventTypes.SET_UPDATED, { set: snapshot(item) });
    changedLibrary();
  });

  // A new (empty) folder in a folder
  bus.on(EventTypes.FOLDER_CREATE, ({ folder }) => {
    if (!folderOk(folder) || !folder.length) return;
    if (!allFolders().some((f) => folderKey(f) === folderKey(folder))) folders.push([...folder]);
    changedLibrary();
  });

  // Rename a folder (the sets and folders inside follow)
  bus.on(EventTypes.FOLDER_RENAME, ({ folder, name }) => {
    const next = cleanFolderName(name);
    if (!folderOk(folder) || !folder.length || !next) return;
    const target = [...folder.slice(0, -1), next];
    if (folderKey(target) === folderKey(folder)) return;
    if (allFolders().some((f) => folderKey(f) === folderKey(target))) return;
    const shift = (f) => [...target, ...f.slice(folder.length)];
    items.forEach((item) => {
      if (!isInside(item.folder, folder)) return;
      item.folder = shift(item.folder);
      item.folderUser = true;
    });
    folders = folders.map((f) => (isInside(f, folder) ? shift(f) : f));
    changedLibrary();
  });

  // Move a folder with everything in it; a folder of the same name at the new place takes the content in
  bus.on(EventTypes.FOLDER_MOVE, ({ folder, to }) => {
    if (!folderOk(folder) || !folder.length || !folderOk(to) || isInside(to, folder)) return;
    const target = [...to, folder[folder.length - 1]];
    if (folderKey(target) === folderKey(folder)) return;
    const height = Math.max(folder.length, ...allFolders().filter((f) => isInside(f, folder)).map((f) => f.length)) - folder.length + 1;
    if (to.length + height > MAX_FOLDER_DEPTH) return;
    const shift = (f) => [...target, ...f.slice(folder.length)];
    let currentMoved = false;
    items.forEach((item) => {
      if (!isInside(item.folder, folder)) return;
      item.folder = shift(item.folder);
      item.folderUser = true;
      if (item.id === currentId) currentMoved = true;
    });
    const moved = folders.map((f) => (isInside(f, folder) ? shift(f) : f));
    // The folder itself stays known even when it is empty, and so does the one it came from
    const kept = [target, folder.slice(0, -1)].filter((f) => f.length);
    folders = [...new Map([...moved, ...kept].map((f) => [folderKey(f), f])).values()];
    changedLibrary();
    if (currentMoved) bus.emit(EventTypes.SET_UPDATED, { set: snapshot(current()) });
  });

  // Delete a folder: its content goes one level up
  bus.on(EventTypes.FOLDER_DELETE, ({ folder }) => {
    if (!folderOk(folder) || !folder.length) return;
    const up = (f) => [...folder.slice(0, -1), ...f.slice(folder.length)];
    items.forEach((item) => {
      if (!isInside(item.folder, folder)) return;
      item.folder = up(item.folder);
      item.folderUser = true;
    });
    folders = folders.filter((f) => folderKey(f) !== folderKey(folder)).map((f) => (isInside(f, folder) ? up(f) : f)).filter((f) => f.length);
    changedLibrary();
  });

  function closeCurrent() {
    currentId = null;
    write();
    bus.emit(EventTypes.SET_CLOSED);
    reportList();
  }

  // A finished game: { position?, recordKey, ms, newRecord }
  bus.on(EventTypes.GAME_END, ({ game, completed, position, recordKey, ms, newRecord }) => {
    const item = current();
    if (!completed || !item) return;
    const progress = item.progress[game];
    if (!progress) return;
    const change = {};
    if (Number.isInteger(position)) change.position = position;
    if (newRecord) change.records = { ...progress.records, [recordKey]: ms };
    if (Object.keys(change).length) updateProgress(game, change);
  });

  // A game without a result (Word Cards) saves only its place in the file
  bus.on(EventTypes.GAME_PROGRESS, ({ game, position }) => {
    if (Number.isInteger(position) && position >= 0) updateProgress(game, { position });
  });

  // "Reset records": the records of the chosen game
  bus.on(EventTypes.RECORD_RESET, () => updateProgress(activeGame(), { records: {} }));

  // A pair is switched off / on. When the last one is off, all words are learned (the games show that).
  bus.on(EventTypes.WORD_TOGGLE, ({ index, included }) => {
    const item = current();
    if (!item || !Number.isInteger(index) || index < 0 || index >= item.pairs.length) return;
    const off = new Set(item.excluded || []);
    if (included) off.delete(index);
    else off.add(index);
    // The person decided about the word: its count starts anew
    const progress = Object.fromEntries(
      Object.entries(item.progress).map(([game, p]) => {
        const streaks = { ...p.streaks };
        delete streaks[index];
        return [game, { ...p, streaks }];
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
    const exclude = count >= after && !off.has(index);
    if (count && !exclude) streaks[index] = count;
    else delete streaks[index];
    if (!exclude) {
      // Nothing to show: it is only saved
      item.progress = { ...item.progress, [game]: { ...progress, streaks } };
      write();
      return;
    }
    off.add(index);
    update({ excluded: [...off].sort((a, b) => a - b), progress: { ...item.progress, [game]: { ...progress, streaks } } });
  });

  bus.on(EventTypes.STREAK_RESET, ({ game, all }) => {
    if (!GAME_IDS.includes(game)) return;
    (all ? items : [current()]).forEach((item) => {
      if (item?.progress[game]) item.progress = { ...item.progress, [game]: { ...item.progress[game], streaks: {} } };
    });
    write();
  });

  // "Enable all" in the list of the words
  bus.on(EventTypes.WORDS_ENABLE_ALL, () => update({ excluded: [] }));

  // "Start again" on the screen "All words learned": every word is on, the counts of right answers start anew
  bus.on(EventTypes.LEARNED_RESTART, () => {
    const item = current();
    if (!item) return;
    const progress = Object.fromEntries(Object.entries(item.progress).map(([game, p]) => [game, { ...p, streaks: {} }]));
    update({ excluded: [], progress });
  });

  // The history became shorter in the settings
  let shownGame = null;
  bus.on(EventTypes.SETTINGS_SAVE, () => {
    // Another game was chosen: the position and the records of that game go to the screens
    const game = activeGame();
    if (shownGame && game !== shownGame && current()) bus.emit(EventTypes.SET_UPDATED, { set: snapshot(current()) });
    shownGame = game;
  });

  // A built-in file moved into a subfolder: the set keeps its progress under the new id
  function migrateIds(files) {
    const base = (f) => f.split("/").pop();
    let changed = false;
    const rename = (oldFile, file) => {
      const item = items.find((x) => x.id === `b:${oldFile}`);
      if (item) {
        item.id = `b:${file}`;
        item.path = urlOf(file);
        if (!item.folderUser) item.folder = resolveFolder({ meta: item.folderMeta });
        if (currentId === `b:${oldFile}`) currentId = item.id;
      }
      seen = seen.map((f) => (f === oldFile ? file : f));
      changed = true;
    };
    const known = new Set(files);
    const names = new Map();
    files.forEach((f) => names.set(base(f), (names.has(base(f)) ? null : f)));
    for (const item of [...items]) {
      if (item.source !== "builtin" || !item.id.startsWith("b:")) continue;
      const old = item.id.slice(2);
      if (known.has(old)) continue;
      const file = names.get(base(old));
      if (file && file !== old && !items.some((x) => x.id === `b:${file}`)) rename(old, file);
    }
    return changed;
  }

  // The folder sets/: the files that were not offered yet are read and put into the history (at the end:
  // the sets that are used stay at the top). Returns true when something was added.
  async function syncBuiltin() {
    try {
      const res = await fetch(BUILTIN_SETS_INDEX, { cache: "no-cache" });
      if (!res.ok) return false;
      const files = (await res.json())?.sets;
      if (!Array.isArray(files)) return false;
      indexFiles = files.map(String);
      let moved = migrateIds(indexFiles);
      const before = seen.length;
      const fresh = files.map(String).filter((file, i, all) => all.indexOf(file) === i && !seen.includes(file) && !items.some((x) => x.id === `b:${file}`));
      // Files that are in the history already are only noted
      seen = [...new Set([...seen, ...files.map(String).filter((file) => items.some((x) => x.id === `b:${file}`))])];
      const loaded = await Promise.all(
        fresh.map(async (file) => {
          try {
            const path = urlOf(file);
            const set = await fetchBuiltin(path);
            return { file, entry: sanitizeWordSet({ ...set, id: `b:${file}`, source: "builtin", path, lastUsed: 0 }) };
          } catch (e) {
            console.warn("A built-in word set was skipped:", file, e);
            return null; // not noted: the next start tries again
          }
        }),
      );
      // Sets of the history whose file was never read for its folder (an older version): read once
      const unread = items.filter((x) => x.source === "builtin" && x.path && !x.folderUser && x.folderMeta === undefined);
      await Promise.all(unread.map((x) => refreshBuiltin(x, true)));
      const added = loaded.filter((x) => x && x.entry);
      added.forEach(({ file, entry }) => {
        seen.push(file);
        items.push(entry);
      });
      return added.length > 0 || seen.length !== before || moved || unread.length > 0;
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
    folders = saved.folders;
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

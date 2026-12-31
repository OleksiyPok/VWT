// The word set: reading of the file and the choice of the words for a game.
// Pure functions: no DOM, no storage.
//
// Format of the file (UTF-8):
//   line 1:   two language codes, e.g.  nl;ru   (the separator is a tab or ";")
//   line 2..: a pair of words,          huis;дом
// Empty lines are skipped. Lines that start with "#" are information about the set:
//   # path: nl-en/A2/Topic   the folder in the library (parts divided by "/"); without it: the folder of the language pair, "nl-en"
//   # name: My name        the shown name (default: the name of the file)
// Other "# key: value" lines are ignored.

import { GAME_IDS, PAIR_OPTIONS } from "./config.js";

const BOM = /^\uFEFF/;

// The separator of the file is the one found in the first line
function detectSeparator(line) {
  if (line.includes("\t")) return "\t";
  if (line.includes(";")) return ";";
  return "";
}

// A cell as written by a spreadsheet may be in quotes
function cleanCell(value) {
  let v = String(value ?? "").trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).replace(/""/g, '"').trim();
  return v;
}

// "my words.txt" -> "my words"
export function nameFromFile(fileName) {
  const name = String(fileName || "").replace(/\.[^.]*$/, "").trim();
  return name || "Word set";
}

// ---- The folders of the library ----
// A folder is a list of names: ["nl", "A2", "Topic"]; the first one is the language code. Names have no "/".
export const MAX_FOLDER_DEPTH = 4;
export const MAX_FOLDER_NAME = 40;
export const cleanFolderName = (name) => String(name ?? "").replace(/[\\/]+/g, "-").replace(/\s+/g, " ").trim().slice(0, MAX_FOLDER_NAME);
export const folderKey = (folder) => folder.join("/");
// "nl/A2/Topic" -> ["nl","A2","Topic"]; nothing usable -> null
export function folderFromText(text) {
  const parts = String(text ?? "").split("/").map(cleanFolderName).filter(Boolean).slice(0, MAX_FOLDER_DEPTH);
  return parts.length ? parts : null;
}
// A list that is saved: names are checked again; not a list -> null
export function validFolder(raw) {
  if (!Array.isArray(raw)) return null;
  const parts = raw.map((x) => (typeof x === "string" ? cleanFolderName(x) : "")).filter(Boolean).slice(0, MAX_FOLDER_DEPTH);
  return parts.length === raw.length ? parts : null;
}
export const isInside = (folder, parent) => parent.length <= folder.length && parent.every((x, i) => x === folder[i]);

const LANG_RE = /^[a-z]{2,3}$/;
export const PAIR_RE = /^([a-z]{2,3})-([a-z]{2,3})$/;
// The top folder of a set without any other place: its languages, "nl-en"
export const pairFolder = (langA, langB) => (LANG_RE.test(langA) && LANG_RE.test(langB) ? `${langA}-${langB}` : cleanFolderName(langA) || "Imported");
// A path that starts with the first language only ("nl/A2") gets the pair on top ("nl-en/A2")
export function withPair(folder, langA, langB) {
  return folder?.length && folder[0] === langA && LANG_RE.test(langA) && LANG_RE.test(langB) ? [pairFolder(langA, langB), ...folder.slice(1)] : folder;
}
// The title of a set outside its folder: "topic · name" (the topic is the last folder, below the language pair).
// A name that starts with the topic already ("Reizen B1 01") is shown as it is.
export function displayTitle({ name, folder }) {
  const topic = folder?.length > 1 ? folder[folder.length - 1] : "";
  if (!topic || name.toLowerCase().startsWith(topic.toLowerCase())) return name;
  return `${topic} \u00B7 ${name}`;
}

// Where a set goes: the folder written in its file, then the folders where the file lay (dirs), then the pair of its languages
export function resolveFolder({ meta, dirs, langA, langB }) {
  const found = validFolder(meta) || (dirs?.length ? validFolder(dirs) : null);
  return found ? withPair(found, langA, langB) : [pairFolder(langA, langB)];
}

// A short number from a text (djb2): it tells two versions of a file with one name apart
function hashText(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Text of the file -> { ok: true, set } or { ok: false, key, params } (key = key of the text of the error in src/i18n).
// limits: { maxPairs, maxBytes }; a file over a limit is refused (not cut).
// set.id: the same name and the same words give the same id, so the same file is not kept twice.
export function parseWordSet(text, fileName, limits = {}) {
  const { maxPairs = Infinity, maxBytes = Infinity } = limits;
  const bytes = new TextEncoder().encode(String(text ?? "")).length;
  if (bytes > maxBytes) return { ok: false, key: "fileTooLarge", params: { kb: Math.round(maxBytes / 1024) } };
  const all = String(text ?? "")
    .replace(BOM, "")
    .split(/\r\n|\n|\r/)
    .filter((line) => line.trim() !== "");
  // "# key: value" lines are information about the set
  const info = {};
  for (const line of all) {
    const m = /^\s*#\s*([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (m && !(m[1].toLowerCase() in info)) info[m[1].toLowerCase()] = m[2].trim();
  }
  const lines = all.filter((line) => !line.trimStart().startsWith("#"));
  if (!lines.length) return { ok: false, key: "fileEmpty" };

  const separator = detectSeparator(lines[0]);
  if (!separator) return { ok: false, key: "fileNoHeader" };
  const [langA, langB] = lines[0].split(separator).map(cleanCell);
  if (!langA || !langB) return { ok: false, key: "fileNoHeader" };

  const pairs = [];
  for (const line of lines.slice(1)) {
    const parts = line.split(separator).map(cleanCell);
    if (parts.length >= 2 && parts[0] && parts[1]) pairs.push([parts[0], parts[1]]);
  }
  if (!pairs.length) return { ok: false, key: "fileNoPairs" };
  if (pairs.length > maxPairs) return { ok: false, key: "fileTooManyPairs", params: { n: pairs.length, max: maxPairs } };

  const fileTitle = nameFromFile(fileName);
  const id = `u:${fileTitle}:${hashText(JSON.stringify([langA, langB, pairs]))}`;
  const name = info.name ? info.name.slice(0, 80) : fileTitle;
  return { ok: true, set: { id, source: "user", path: "", name, langA, langB, pairs, folderMeta: folderFromText(info.path), progress: {}, excluded: [] } };
}

// A word set read back from localStorage: null if it is damaged
export function sanitizeWordSet(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.pairs)) return null;
  const pairs = raw.pairs.filter((p) => Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "string" && p[0] && p[1]).map((p) => [p[0], p[1]]);
  if (!pairs.length || typeof raw.langA !== "string" || typeof raw.langB !== "string") return null;
  // The progress of every game: the position in the file and the records
  const progress = {};
  for (const game of GAME_IDS) {
    const src = raw.progress?.[game] || {};
    const records = {};
    for (const [count, ms] of Object.entries(src.records || {})) {
      if (/^\d+$/.test(count) && Number.isFinite(ms) && ms > 0) records[count] = ms;
    }
    const position = Number.isInteger(src.position) && src.position >= 0 ? src.position % pairs.length : 0;
    // Right answers in a row of the words (auto exclude)
    const isPlace = (i) => Number.isInteger(i) && i >= 0 && i < pairs.length;
    const streaks = Object.fromEntries(Object.entries(src.streaks || {}).filter(([i, n]) => isPlace(Number(i)) && Number.isInteger(n) && n > 0));
    progress[game] = { position, records, streaks };
  }
  // Pairs that the user has switched off in the word list: places in the file, without repeats
  let excluded = Array.isArray(raw.excluded) ? [...new Set(raw.excluded.filter((i) => Number.isInteger(i) && i >= 0 && i < pairs.length))].sort((a, b) => a - b) : [];
  const source = raw.source === "builtin" ? "builtin" : "user";
  const path = source === "builtin" && typeof raw.path === "string" ? raw.path : "";
  const id = typeof raw.id === "string" && raw.id ? raw.id : `${source === "builtin" ? "b" : "u"}:${raw.name}`;
  const lastUsed = Number.isFinite(raw.lastUsed) ? raw.lastUsed : 0;
  const name = String(raw.name || "Word set");
  // The folder: the choice of the user and the place of a loaded set are kept; a built-in set takes it from its file
  const own = validFolder(raw.folder);
  const dirs = Array.isArray(raw.dirs) ? raw.dirs : id.startsWith("b:") ? id.slice(2).split("/").slice(0, -1) : null;
  const folderUser = raw.folderUser === true && own !== null;
  const folder = folderUser || (source === "user" && own !== null) ? own : resolveFolder({ meta: raw.folderMeta, dirs, langA: raw.langA, langB: raw.langB });
  // folderMeta: the folder written in the built-in file (null: none; missing: the file is not read yet)
  const folderMeta = source === "builtin" && raw.folderMeta !== undefined ? validFolder(raw.folderMeta) : undefined;
  return { id, source, path, lastUsed, name, renamed: raw.renamed === true, folder, folderUser, folderMeta, langA: raw.langA, langB: raw.langB, pairs, progress, excluded };
}

// The set as the game sees it: position and records are those of the chosen game
export function viewForGame(item, game) {
  const p = item.progress?.[game] || { position: 0, records: {} };
  return { ...item, position: p.position, records: { ...p.records } };
}

// The same word set after its file was changed: the progress that still fits is kept.
// Switched off pairs are found again by their words, the position only if the number of pairs is the same.
export function mergeChangedSet(old, fresh) {
  const key = (p) => `${p[0]}\u0000${p[1]}`;
  const off = new Set((old.excluded || []).map((i) => old.pairs[i]).filter(Boolean).map(key));
  let excluded = fresh.pairs.map((p, i) => (off.has(key(p)) ? i : -1)).filter((i) => i >= 0);
  if (excluded.length >= fresh.pairs.length) excluded = [];
  const same = old.pairs.length === fresh.pairs.length;
  const progress = {};
  // The counts of the words are kept by their places: they start anew if the pairs changed
  const unchanged = samePairs(old.pairs, fresh.pairs);
  for (const game of GAME_IDS) {
    progress[game] = { ...old.progress[game], position: same ? old.progress[game].position : 0 };
    if (!unchanged) progress[game].streaks = {};
  }
  return { ...old, name: old.renamed ? old.name : fresh.name, langA: fresh.langA, langB: fresh.langB, pairs: fresh.pairs, excluded, progress };
}

export const samePairs = (a, b) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);

// Fisher-Yates; `random` returns a number in [0, 1)
export function shuffle(items, random = Math.random) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The places in the file of the pairs that take part in the games (the switched off ones are not there).
// If everything is switched off (all words are learned, see allLearned) the games are not played; all pairs stand in as a safety net.
// Every word is switched off (learned): there is nothing to play, the screen "All words learned" is shown
export const allLearned = (set) => !!set && set.pairs.length > 0 && (set.excluded || []).length >= set.pairs.length;

export function activeIndices(set) {
  const off = new Set(set.excluded || []);
  const all = set.pairs.map((_, i) => i);
  const active = all.filter((i) => !off.has(i));
  return active.length ? active : all;
}

// The words of one game. Switched off pairs (set.excluded) are skipped in both orders.
//   "random":     `count` different pairs, any of the file;
//   "sequential": the next `count` pairs from set.position; at the end of the file it goes on from the beginning.
// A file with fewer pairs than `count` gives all of them.
// Returns { pairs, indices, nextPosition }: indices are the places of the pairs in the file,
// nextPosition is where the next game starts in the sequential mode.
export function pickRound(set, { count, order }, random = Math.random) {
  const total = set.pairs.length;
  const active = activeIndices(set);
  const n = Math.max(1, Math.min(count, active.length));
  if (order === "sequential") {
    const start = set.position % total;
    const usable = new Set(active);
    const indices = [];
    for (let k = 0; k < total && indices.length < n; k++) {
      const i = (start + k) % total;
      if (usable.has(i)) indices.push(i);
    }
    return { pairs: indices.map((i) => set.pairs[i]), indices, nextPosition: (indices[indices.length - 1] + 1) % total };
  }
  const indices = shuffle(active, random).slice(0, n);
  return { pairs: indices.map((i) => set.pairs[i]), indices, nextPosition: set.position };
}

// The number of pairs of Word Pairs: the largest allowed number that is not more than wanted
// (a set with 7 words gives 6 pairs, not a board with a corner)
export function fitPairsCount(n) {
  const fit = PAIR_OPTIONS.filter((x) => x <= n);
  return fit.length ? fit[fit.length - 1] : n;
}

// The tiles of a game: both words of every pair, mixed.
// { id, pair, side: "A" | "B", text, lang }
export function makeTiles(pairs, set, random = Math.random) {
  const tiles = [];
  pairs.forEach(([a, b], pair) => {
    tiles.push({ pair, side: "A", text: a, lang: set.langA });
    tiles.push({ pair, side: "B", text: b, lang: set.langB });
  });
  return shuffle(tiles, random).map((tile, id) => ({ ...tile, id }));
}

// The words of Word Rows: the words of the left column are the pairs in the order of the round;
// the pool (the right column) is the second words in an order where no word stands opposite its own pair.
// Returns the places in the round (0..n-1) in the order of the pool.
export function poolOrder(n, random = Math.random) {
  const order = Array.from({ length: n }, (_, i) => i);
  if (n < 2) return order;
  for (let tries = 0; tries < 100; tries++) {
    const a = shuffle(order, random);
    if (a.every((w, i) => w !== i)) return a;
  }
  // Rotation by one always works
  return order.map((_, i) => (i + 1) % n);
}

// Two tiles are a pair if they are the two words of one line of the file (also when the same word is in the file twice)
export function isPair(first, second, pairs) {
  if (first.side === second.side) return false;
  const [a, b] = first.side === "A" ? [first, second] : [second, first];
  return pairs.some(([pa, pb]) => pa === a.text && pb === b.text);
}

// Time for the screen, with one digit after the point: 12345 -> "12.3"; 65432 -> "1:05.4"
export function formatTime(ms) {
  const tenths = Math.max(0, Math.round(ms / 100));
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  const tenth = tenths % 10;
  return minutes ? `${minutes}:${String(seconds).padStart(2, "0")}.${tenth}` : `${seconds}.${tenth}`;
}

// The set as the text of a file (the way it can be loaded again): the information lines, the header, the pairs.
// This is the only place where the folder is written into a file (the export).
export function serializeWordSet(set, { path = true } = {}) {
  const lines = [];
  if (path && set.folder?.length) lines.push(`# path: ${folderKey(set.folder)}`);
  if (set.name) lines.push(`# name: ${set.name}`);
  lines.push(`${set.langA};${set.langB}`);
  for (const [a, b] of set.pairs) lines.push(`${a.replace(/;/g, ",")};${b.replace(/;/g, ",")}`);
  return lines.join("\n") + "\n";
}

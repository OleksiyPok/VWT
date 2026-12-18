// The dictionary: reading of the file and the choice of the words for a game.
// Pure functions: no DOM, no storage.
//
// Format of the file (UTF-8):
//   line 1:   two language codes, e.g.  nl;ru   (the separator is a tab or ";")
//   line 2..: a pair of words,          huis;дом
// Empty lines are skipped. The content of the file is not checked any further.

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
  return name || "Dictionary";
}

// Text of the file -> { ok: true, dict } or { ok: false, key } (key = key of the text of the error in src/i18n)
export function parseDictionary(text, fileName) {
  const lines = String(text ?? "")
    .replace(BOM, "")
    .split(/\r\n|\n|\r/)
    .filter((line) => line.trim() !== "");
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

  return { ok: true, dict: { name: nameFromFile(fileName), langA, langB, pairs, position: 0, records: {}, excluded: [] } };
}

// A dictionary read back from localStorage: null if it is damaged
export function sanitizeDictionary(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.pairs)) return null;
  const pairs = raw.pairs.filter((p) => Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "string" && p[0] && p[1]).map((p) => [p[0], p[1]]);
  if (!pairs.length || typeof raw.langA !== "string" || typeof raw.langB !== "string") return null;
  const records = {};
  for (const [count, ms] of Object.entries(raw.records || {})) {
    if (/^\d+$/.test(count) && Number.isFinite(ms) && ms > 0) records[count] = ms;
  }
  const position = Number.isInteger(raw.position) && raw.position >= 0 ? raw.position % pairs.length : 0;
  // Pairs that the user has switched off in the word list: places in the file, without repeats
  let excluded = Array.isArray(raw.excluded) ? [...new Set(raw.excluded.filter((i) => Number.isInteger(i) && i >= 0 && i < pairs.length))].sort((a, b) => a - b) : [];
  if (excluded.length >= pairs.length) excluded = [];
  return { name: String(raw.name || "Dictionary"), langA: raw.langA, langB: raw.langB, pairs, position, records, excluded };
}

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
// If everything is switched off, all pairs are used.
export function activeIndices(dict) {
  const off = new Set(dict.excluded || []);
  const all = dict.pairs.map((_, i) => i);
  const active = all.filter((i) => !off.has(i));
  return active.length ? active : all;
}

// The words of one game. Switched off pairs (dict.excluded) are skipped in both orders.
//   "random":     `count` different pairs, any of the file;
//   "sequential": the next `count` pairs from dict.position; at the end of the file it goes on from the beginning.
// A file with fewer pairs than `count` gives all of them.
// Returns { pairs, indices, nextPosition }: indices are the places of the pairs in the file,
// nextPosition is where the next game starts in the sequential mode.
export function pickRound(dict, { count, order }, random = Math.random) {
  const total = dict.pairs.length;
  const active = activeIndices(dict);
  const n = Math.max(1, Math.min(count, active.length));
  if (order === "sequential") {
    const start = dict.position % total;
    const usable = new Set(active);
    const indices = [];
    for (let k = 0; k < total && indices.length < n; k++) {
      const i = (start + k) % total;
      if (usable.has(i)) indices.push(i);
    }
    return { pairs: indices.map((i) => dict.pairs[i]), indices, nextPosition: (indices[indices.length - 1] + 1) % total };
  }
  const indices = shuffle(active, random).slice(0, n);
  return { pairs: indices.map((i) => dict.pairs[i]), indices, nextPosition: dict.position };
}

// The tiles of a game: both words of every pair, mixed.
// { id, pair, side: "A" | "B", text, lang }
export function makeTiles(pairs, dict, random = Math.random) {
  const tiles = [];
  pairs.forEach(([a, b], pair) => {
    tiles.push({ pair, side: "A", text: a, lang: dict.langA });
    tiles.push({ pair, side: "B", text: b, lang: dict.langB });
  });
  return shuffle(tiles, random).map((tile, id) => ({ ...tile, id }));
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

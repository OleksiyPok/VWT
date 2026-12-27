// Settings: current values, defaults and saving to localStorage
import { GAME_IDS, PAIR_OPTIONS, STORAGE_KEY } from "./config.js";
import { THEME_VALUES, resolveThemaKey } from "./theme-registry.js";
import { EventTypes } from "./event-types.js";

// The settings that belong to one game (they are kept for every game apart, see `games` in config.json)
export const GAME_SETTING_KEYS = ["colorByLang", "order", "speech", "soundOk", "soundFail", "rowsPool", "studyBoth", "autoExclude", "autoExcludeAfter"];
const ORDERS = ["random", "sequential"];
const ROWS_POOLS = ["gaps", "collapse"];
const AUTO_EXCLUDE_COUNTS = [1, 2, 3, 4, 5]; // right answers in a row
// "Auto exclude" works only at random and when the translation is not shown at once
export const autoExcludeAvailable = (settings) => settings.order === "random" && settings.studyBoth !== true;
export function createState({ bus, config }) {
  const KEY = STORAGE_KEY;
  // Defaults come from config/config.json (store.setDefaultActive)
  let defaultsActive = {};
  let current = {};

  function readStorage() {
    try {
      const v = localStorage.getItem(KEY);
      return v ? JSON.parse(v) : null;
    } catch (e) {
      return null;
    }
  }

  // The settings of every game: its own saved value, else the default
  function mergeGames(stored, defaults) {
    const flag = (v, d) => (typeof v === "boolean" ? v : d === true);
    const games = {};
    GAME_IDS.forEach((id) => {
      const mine = stored?.games?.[id] || {};
      const def = defaults?.games?.[id] || {};
      const g = {};
      g.order = ORDERS.includes(mine.order) ? mine.order : ORDERS.includes(def.order) ? def.order : "random";
      ["colorByLang", "speech", "soundOk", "soundFail"].forEach((key) => (g[key] = flag(mine[key], def[key])));
      if ("rowsPool" in def) g.rowsPool = ROWS_POOLS.includes(mine.rowsPool) ? mine.rowsPool : def.rowsPool;
      if ("studyBoth" in def) g.studyBoth = flag(mine.studyBoth, def.studyBoth);
      if ("autoExclude" in def) g.autoExclude = flag(mine.autoExclude, def.autoExclude);
      if ("autoExcludeAfter" in def) g.autoExcludeAfter = AUTO_EXCLUDE_COUNTS.includes(mine.autoExcludeAfter) ? mine.autoExcludeAfter : def.autoExcludeAfter;
      games[id] = g;
    });
    return games;
  }

  function setDefaultActive(defs) {
    defaultsActive = { ...defaultsActive, ...(defs || {}) };
  }

  function allowed(selectEl, value) {
    if (!selectEl || !selectEl.options) return false;
    const v = value == null ? "" : String(value);
    return Array.from(selectEl.options).some((o) => String(o.value) === v);
  }

  // A saved value that is not in the list of the select is replaced by the default
  function mergeWithDefaults(stored, defaults, els) {
    const { uiLangSelect, maxPairsSelect } = els || {};
    const out = {};
    out.uiLang = stored?.uiLang && config.UI_LANGS.includes(stored.uiLang) && allowed(uiLangSelect, stored.uiLang) ? stored.uiLang : defaults?.uiLang;
    out.thema = THEME_VALUES.includes(resolveThemaKey(stored?.thema)) ? resolveThemaKey(stored.thema) : defaults?.thema;
    const pairs = Number.parseInt(stored?.pairsCount, 10);
    // A saved number that is not in the list any more (5, 7) goes to the nearest smaller one
    const fit = PAIR_OPTIONS.filter((x) => x <= pairs);
    out.pairsCount = PAIR_OPTIONS.includes(pairs) ? pairs : fit.length && pairs <= PAIR_OPTIONS[PAIR_OPTIONS.length - 1] ? fit[fit.length - 1] : defaults?.pairsCount;
    out.maxPairs = allowed(maxPairsSelect, stored?.maxPairs) ? Number(stored.maxPairs) : defaults?.maxPairs;
    out.game = GAME_IDS.includes(stored?.game) ? stored.game : defaults?.game || GAME_IDS[0];
    out.games = mergeGames(stored, defaults);
    // The names of the voices are checked when they are used (the list depends on the browser and on the word set)
    out.voiceA = typeof stored?.voiceA === "string" ? stored.voiceA : defaults?.voiceA || "";
    out.voiceB = typeof stored?.voiceB === "string" ? stored.voiceB : defaults?.voiceB || "";
    return out;
  }

  // The common settings and the settings of the game that is chosen now (they are read as one list: `order`, `speech`, ...).
  // The settings of a game are changed only with setGameSetting().
  function setSettings(s) {
    const next = { ...(s || {}) };
    GAME_SETTING_KEYS.forEach((key) => delete next[key]);
    current = { ...current, ...next };
    bus.emit(EventTypes.CONFIG_LOADED, current);
  }

  const gameOf = (id) => current.games?.[id] || defaultsActive.games?.[id] || {};
  const getSettings = () => ({ ...current, ...gameOf(current.game) });
  const getGameSettings = (id) => ({ ...gameOf(id) });

  function setGameSetting(id, key, value, els) {
    if (!GAME_IDS.includes(id) || !GAME_SETTING_KEYS.includes(key)) return;
    const games = { ...(current.games || {}), [id]: { ...gameOf(id), [key]: value } };
    saveSettings({ ...current, games }, els);
  }
  const getDefaultActive = () => ({ ...defaultsActive });

  function saveSettings(s, els) {
    const toSave = mergeWithDefaults({ ...(s || {}), games: s?.games ?? current.games }, defaultsActive, els);
    current = toSave;
    try {
      localStorage.setItem(KEY, JSON.stringify(toSave));
    } catch (e) {}
    bus.emit(EventTypes.SETTINGS_SAVE, getSettings());
  }

  function loadSettingsFromLocal(els) {
    const raw = readStorage() || {};
    return { raw, merged: mergeWithDefaults(raw, defaultsActive, els) };
  }

  return { setDefaultActive, setSettings, getSettings, getGameSettings, setGameSetting, saveSettings, loadSettingsFromLocal, getDefaultActive };
}

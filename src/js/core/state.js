// Settings: current values, defaults and saving to localStorage
import { GAME_IDS, HELP_LANGS, PAIR_OPTIONS, STORAGE_KEY } from "./config.js";
import { THEME_VALUES, resolveThemaKey } from "./theme-registry.js";
import { EventTypes } from "./event-types.js";

// The settings that belong to one game (they are kept for every game apart, see `games` in config.json)
export const GAME_SETTING_KEYS = ["colorByLang", "order", "speech", "soundOk", "soundFail", "rowsPool", "studyBoth", "autoExclude", "autoExcludeAfter", "reverse"];
const ORDERS = ["random", "sequential"];
const ROWS_POOLS = ["gaps", "collapse"];
const AUTO_EXCLUDE_COUNTS = [1, 2, 3, 4, 5]; // right answers in a row
// "Auto exclude" works in both orders, except when the translation is shown at once
export const autoExcludeAvailable = (settings) => settings.studyBoth !== true;

// Choices made outside the settings window (the size of the letters, the language of the help)
const PREFERENCE_DEFAULTS = { studyScale: 1, choiceScale: 1, helpLanguage: "app" };
const PREFERENCE_KEYS = Object.keys(PREFERENCE_DEFAULTS);
// Keys of earlier versions: their values move into the settings
const OLD_KEYS = { "VWT-study-scale": "studyScale", "VWT-choice-scale": "choiceScale", "VWT-help-language": "helpLanguage" };
const UNUSED_KEYS = ["VWT-flip-scale", "VWT-quiz-scale"];
export function createState({ bus, config }) {
  const KEY = STORAGE_KEY;
  // Defaults come from config/config.json (store.setDefaultActive)
  let defaultsActive = { ...PREFERENCE_DEFAULTS };
  let current = {};

  function readStorage() {
    try {
      const v = localStorage.getItem(KEY);
      return v ? JSON.parse(v) : null;
    } catch (e) {
      return null;
    }
  }

  function writeStorage(value) {
    try {
      localStorage.setItem(KEY, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function moveOldKeys(stored) {
    try {
      const found = Object.keys(OLD_KEYS).filter((key) => localStorage.getItem(key) !== null);
      found.forEach((key) => {
        const value = localStorage.getItem(key);
        stored[OLD_KEYS[key]] ??= OLD_KEYS[key] === "helpLanguage" ? value : Number(value);
      });
      // The old keys are removed only when their values are saved
      if (found.length && !writeStorage(stored)) return stored;
      [...found, ...UNUSED_KEYS].forEach((key) => localStorage.removeItem(key));
    } catch (e) {}
    return stored;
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
      if ("reverse" in def) g.reverse = flag(mine.reverse, def.reverse);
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
    const { uiLangSelect, maxPairsSelect, recentCountSelect } = els || {};
    const out = {};
    out.uiLang = stored?.uiLang && config.UI_LANGS.includes(stored.uiLang) && allowed(uiLangSelect, stored.uiLang) ? stored.uiLang : defaults?.uiLang;
    out.thema = THEME_VALUES.includes(resolveThemaKey(stored?.thema)) ? resolveThemaKey(stored.thema) : defaults?.thema;
    const pairs = Number.parseInt(stored?.pairsCount, 10);
    // A saved number that is not in the list any more (5, 7) goes to the nearest smaller one
    const fit = PAIR_OPTIONS.filter((x) => x <= pairs);
    out.pairsCount = PAIR_OPTIONS.includes(pairs) ? pairs : fit.length && pairs <= PAIR_OPTIONS[PAIR_OPTIONS.length - 1] ? fit[fit.length - 1] : defaults?.pairsCount;
    out.maxPairs = allowed(maxPairsSelect, stored?.maxPairs) ? Number(stored.maxPairs) : defaults?.maxPairs;
    out.recentCount = allowed(recentCountSelect, stored?.recentCount) ? Number(stored.recentCount) : defaults?.recentCount;
    out.game = GAME_IDS.includes(stored?.game) ? stored.game : defaults?.game || GAME_IDS[0];
    out.games = mergeGames(stored, defaults);
    // The names of the voices are checked when they are used (the list depends on the browser and on the word set)
    // The voice of each language ("nl": name); voiceA / voiceB are older settings (one voice for a side) that are used until a voice is chosen
    const voices = stored?.voices && typeof stored.voices === "object" ? stored.voices : {};
    out.voices = Object.fromEntries(Object.entries(voices).filter(([k, v]) => /^[a-z]{2,3}$/.test(k) && typeof v === "string"));
    out.voiceA = typeof stored?.voiceA === "string" ? stored.voiceA : defaults?.voiceA || "";
    out.voiceB = typeof stored?.voiceB === "string" ? stored.voiceB : defaults?.voiceB || "";
    const scale = (v) => (Number.isFinite(v) && v > 0 ? v : 1);
    out.studyScale = scale(stored?.studyScale);
    out.choiceScale = scale(stored?.choiceScale);
    out.helpLanguage = HELP_LANGS.includes(stored?.helpLanguage) ? stored.helpLanguage : "app";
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
    // The window of settings does not know the preferences: they stay as they are
    const kept = Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, current[key]]));
    const toSave = mergeWithDefaults({ ...kept, ...(s || {}), games: s?.games ?? current.games }, defaultsActive, els);
    current = toSave;
    writeStorage(toSave);
    bus.emit(EventTypes.SETTINGS_SAVE, getSettings());
  }

  // One preference is saved alone: the games are not told that the settings changed
  function setPreference(key, value) {
    if (!PREFERENCE_KEYS.includes(key)) return;
    current = { ...current, [key]: value };
    writeStorage({ ...(readStorage() || {}), [key]: value });
  }

  function loadSettingsFromLocal(els) {
    const raw = moveOldKeys(readStorage() || {});
    return { raw, merged: mergeWithDefaults(raw, defaultsActive, els) };
  }

  return { setDefaultActive, setSettings, getSettings, getGameSettings, setGameSetting, setPreference, saveSettings, loadSettingsFromLocal, getDefaultActive };
}

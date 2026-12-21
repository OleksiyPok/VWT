// Settings: current values, defaults and saving to localStorage
import { GAME_IDS, MAX_PAIRS, MIN_PAIRS, STORAGE_KEY } from "./config.js";
import { THEME_VALUES, resolveThemaKey } from "./theme-registry.js";
import { EventTypes } from "./event-types.js";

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
    const { uiLangSelect, orderSelect, resultWordsSelect, maxPairsSelect, historySizeSelect, rowPoolSelect } = els || {};
    const out = {};
    out.uiLang = stored?.uiLang && config.UI_LANGS.includes(stored.uiLang) && allowed(uiLangSelect, stored.uiLang) ? stored.uiLang : defaults?.uiLang;
    out.thema = THEME_VALUES.includes(resolveThemaKey(stored?.thema)) ? resolveThemaKey(stored.thema) : defaults?.thema;
    const pairs = Number.parseInt(stored?.pairsCount, 10);
    out.pairsCount = pairs >= MIN_PAIRS && pairs <= MAX_PAIRS ? pairs : defaults?.pairsCount;
    out.maxPairs = allowed(maxPairsSelect, stored?.maxPairs) ? Number(stored.maxPairs) : defaults?.maxPairs;
    out.historySize = allowed(historySizeSelect, stored?.historySize) ? Number(stored.historySize) : defaults?.historySize;
    out.game = GAME_IDS.includes(stored?.game) ? stored.game : defaults?.game || GAME_IDS[0];
    out.rowPool = allowed(rowPoolSelect, stored?.rowPool) ? String(stored.rowPool) : defaults?.rowPool;
    out.order = allowed(orderSelect, stored?.order) ? String(stored.order) : defaults?.order;
    out.resultWords = allowed(resultWordsSelect, stored?.resultWords) ? String(stored.resultWords) : defaults?.resultWords;
    const flag = (v, d) => (typeof v === "boolean" ? v : d === true);
    out.speech = flag(stored?.speech, defaults?.speech);
    // Before version 1.0.4 one switch "sounds" served both signals
    out.soundOk = flag(stored?.soundOk ?? stored?.sounds, defaults?.soundOk);
    out.soundFail = flag(stored?.soundFail ?? stored?.sounds, defaults?.soundFail);
    out.colorByLang = flag(stored?.colorByLang, defaults?.colorByLang);
    // The names of the voices are checked when they are used (the list depends on the browser and on the word set)
    out.voiceA = typeof stored?.voiceA === "string" ? stored.voiceA : defaults?.voiceA || "";
    out.voiceB = typeof stored?.voiceB === "string" ? stored.voiceB : defaults?.voiceB || "";
    return out;
  }

  function setSettings(s) {
    current = { ...current, ...(s || {}) };
    bus.emit(EventTypes.CONFIG_LOADED, current);
  }

  const getSettings = () => ({ ...current });
  const getDefaultActive = () => ({ ...defaultsActive });

  function saveSettings(s, els) {
    const toSave = mergeWithDefaults(s || {}, defaultsActive, els);
    current = toSave;
    try {
      localStorage.setItem(KEY, JSON.stringify(toSave));
    } catch (e) {}
    bus.emit(EventTypes.SETTINGS_SAVE, toSave);
  }

  function loadSettingsFromLocal(els) {
    const raw = readStorage() || {};
    return { raw, merged: mergeWithDefaults(raw, defaultsActive, els) };
  }

  return { setDefaultActive, setSettings, getSettings, saveSettings, loadSettingsFromLocal, getDefaultActive };
}

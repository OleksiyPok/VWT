// The current dictionary and its saving to localStorage (words, position in the file, records).
// It lives until the next file is loaded.
import { DICTIONARY_KEY } from "../core/config.js";
import { sanitizeDictionary } from "../core/dictionary.js";
import { EventTypes } from "../core/event-types.js";

export function createDictionaryStore({ bus }) {
  let dict = null;

  function read() {
    try {
      const raw = localStorage.getItem(DICTIONARY_KEY);
      return raw ? sanitizeDictionary(JSON.parse(raw)) : null;
    } catch (e) {
      return null;
    }
  }

  function write() {
    try {
      localStorage.setItem(DICTIONARY_KEY, JSON.stringify(dict));
    } catch (e) {
      console.warn("The dictionary was not saved:", e);
    }
  }

  // Others get a copy, so a change is always made here
  const snapshot = () => ({ ...dict, records: { ...dict.records }, excluded: [...(dict.excluded || [])] });

  function update(change) {
    if (!dict) return;
    dict = { ...dict, ...change };
    write();
    bus.emit(EventTypes.DICT_UPDATED, { dict: snapshot() });
  }

  bus.on(EventTypes.DICT_LOAD, ({ dict: next }) => {
    dict = sanitizeDictionary(next);
    if (!dict) return;
    write();
    bus.emit(EventTypes.DICT_LOADED, { dict: snapshot(), restored: false });
  });

  // A finished game: { position?, record?: { count, ms } }
  bus.on(EventTypes.GAME_END, ({ completed, position, count, ms, newRecord }) => {
    if (!completed || !dict) return;
    const change = {};
    if (Number.isInteger(position)) change.position = position;
    if (newRecord) change.records = { ...dict.records, [count]: ms };
    if (Object.keys(change).length) update(change);
  });

  bus.on(EventTypes.RECORD_RESET, () => update({ records: {} }));

  // A pair is switched off / on. The last pair that is on cannot be switched off (a game needs a pair).
  bus.on(EventTypes.WORD_TOGGLE, ({ index, included }) => {
    if (!dict || !Number.isInteger(index) || index < 0 || index >= dict.pairs.length) return;
    const off = new Set(dict.excluded || []);
    if (included) off.delete(index);
    else if (dict.pairs.length - off.size > 1) off.add(index);
    // It is reported also when nothing changed: a switch that was refused goes back
    update({ excluded: [...off].sort((a, b) => a - b) });
  });

  // The saved dictionary is restored when the app starts
  function init() {
    dict = read();
    if (dict) bus.emit(EventTypes.DICT_LOADED, { dict: snapshot(), restored: true });
  }

  return { init };
}

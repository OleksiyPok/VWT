// The game Word Rows: the words of the first language stand in a column, every one has a place;
// the words of the second language (the pool) are put on the places by two taps (a word, then a place).
// "Check" shows which words are in the right places: they are locked, the wrong ones are marked.
// The states, the timer and the records are in game-base.js.
import { poolOrder } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";
import { createGameBase } from "./game-base.js";

export function createRows({ bus, store }) {
  let lefts = []; // the words of the first language, in the order of the round: { i, text, lang }
  let words = []; // the words of the second language: { id, text, lang }; id = place of its pair in the round
  let slots = []; // slots[i] = id of the word on the place i, or null
  let locked = []; // the word of the place is right (checked)
  let wrong = []; // the word of the place was checked and is wrong
  let pool = []; // the words that wait: ids; in the mode "gaps" a taken word leaves null
  let selected = null; // id of the chosen word of the pool
  let checks = 0;
  let home = []; // home[id] = the cell of the word in the pool at the start (the mode "gaps" brings it back there)
  let collapse = false; // the setting "rowsPool": the pool closes its gaps

  function takeFromPool(id) {
    const at = pool.indexOf(id);
    if (at < 0) return;
    if (collapse) pool.splice(at, 1);
    else pool[at] = null;
  }

  // A word goes back to the pool: to its own cell (gaps) or to the end (collapse)
  function returnToPool(id) {
    if (collapse) pool.push(id);
    else pool[home[id]] = id;
  }

  const canCheck = () => slots.some((w, i) => w !== null && !locked[i] && !wrong[i]);

  const base = createGameBase({
    bus,
    store,
    id: "rows",
    hooks: {
      begin(round, set) {
        const n = round.pairs.length;
        lefts = round.pairs.map(([a], i) => ({ i, text: a, lang: set.langA }));
        words = round.pairs.map(([, b], id) => ({ id, text: b, lang: set.langB }));
        slots = Array(n).fill(null);
        locked = Array(n).fill(false);
        wrong = Array(n).fill(false);
        pool = poolOrder(n);
        home = [];
        pool.forEach((id, at) => (home[id] = at));
        selected = null;
        checks = 0;
        collapse = store.getSettings().rowsPool === "collapse";
      },
      view: () => ({
        rows: { lefts, words, slots: [...slots], locked: [...locked], wrong: [...wrong], pool: [...pool], selected, checks, canCheck: canCheck() },
      }),
      reset() {
        lefts = [];
        words = [];
        slots = [];
        locked = [];
        wrong = [];
        pool = [];
        selected = null;
        checks = 0;
      },
    },
  });

  const playing = () => base.active() && base.isPlaying();

  // Only the words of the first language are pronounced (the words of the pool are the translations and the answers)
  const sayLeft = (i) => {
    const left = lefts[i];
    if (left) bus.emit(EventTypes.SPEAK, { text: left.text, lang: left.lang, side: "A" });
  };
  bus.on(EventTypes.ROWS_LEFT, ({ index }) => {
    if (playing()) sayLeft(index);
  });

  // A word of the pool: chosen or the choice is removed
  bus.on(EventTypes.ROWS_WORD, ({ word }) => {
    if (!playing() || !pool.includes(word)) return;
    if (selected === word) {
      selected = null;
    } else {
      selected = word;
    }
    base.report();
  });

  // A place: the chosen word goes there (a word that was there goes back to the pool);
  // without a chosen word the word of the place goes back to the pool
  bus.on(EventTypes.ROWS_SLOT, ({ slot }) => {
    if (!playing() || locked[slot] === undefined) return;
    sayLeft(slot); // the word of the first language of this place
    if (locked[slot]) return;
    const old = slots[slot];
    if (selected !== null) {
      takeFromPool(selected);
      if (old !== null) returnToPool(old);
      slots[slot] = selected;
      selected = null;
    } else if (old !== null) {
      returnToPool(old);
      slots[slot] = null;
    } else {
      return;
    }
    wrong[slot] = false;
    base.report();
  });

  // The button of a place: its word goes back to the pool
  bus.on(EventTypes.ROWS_RETURN, ({ slot }) => {
    if (!playing() || locked[slot] !== false || slots[slot] === null) return;
    returnToPool(slots[slot]);
    slots[slot] = null;
    wrong[slot] = false;
    base.report();
  });

  // "Reset": all words that are not locked go back to the pool
  bus.on(EventTypes.ROWS_RESET, () => {
    if (!playing()) return;
    slots.forEach((w, i) => {
      if (w === null || locked[i]) return;
      returnToPool(w);
      slots[i] = null;
      wrong[i] = false;
    });
    selected = null;
    base.report();
  });

  // "Check": the words that were not checked yet are locked if they are right, marked if they are wrong
  bus.on(EventTypes.ROWS_CHECK, () => {
    if (!playing() || !canCheck()) return;
    checks += 1;
    selected = null;
    let anyWrong = false;
    slots.forEach((w, i) => {
      if (w === null || locked[i] || wrong[i]) return;
      // The same word twice in the file: any of them is right
      if (words[w].text === words[i].text) locked[i] = true;
      else {
        wrong[i] = true;
        anyWrong = true;
      }
    });
    bus.emit(anyWrong ? EventTypes.MATCH_FAIL : EventTypes.MATCH_OK, { ids: [] });
    base.report();
    if (locked.every(Boolean)) base.finish({ checks });
  });

  function init() {
    base.report();
  }

  return { init };
}

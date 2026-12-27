// The game Word Choice: a word of the first language and four translations, one of them is right.
// A tap on a translation shows at once if it is right (the right one is marked, a wrong one too), then the next word comes by itself.
// As Word Cards it is for learning: no timer, no result screen, no records. It does not use game-base.js.
// The order of the words ("random" / as in the file) and the words that are switched off work as in Word Cards.
import { activeIndices } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";

const ID = "choice";
const OPTIONS = 4;
const RIGHT_MS = 800; // after a right answer the next word comes
const WRONG_MS = 1800; // after a wrong one the right word is seen a little longer

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export function createChoice({ bus, store }) {
  let set = null;
  let index = -1; // the pair of the question (place in the file)
  let question = null; // { options: [pair index], correct: place of the right one in options, chosen: place or null }
  let serial = 0; // grows with every new question
  let timer = 0;

  const active = () => store.getSettings().game === ID;
  const isOff = (i) => (set?.excluded || []).includes(i);
  const sequential = () => store.getSettings().order === "sequential";
  const autoExclude = () => store.getSettings().autoExclude === true && !sequential();
  // As in Word Cards: in the order of the file the list is gone through once, it ends at the last word
  const canNext = () => !sequential() || activeIndices(set).some((i) => i > index);

  // The translations to choose from: the right one and up to three others (different words), mixed
  function makeQuestion() {
    const text = (i) => String(set.pairs[i][1]).trim().toLowerCase();
    const wanted = activeIndices(set).filter((i) => i !== index);
    const others = shuffle([...wanted, ...set.pairs.map((_, i) => i).filter((i) => i !== index && !wanted.includes(i))]);
    const picked = [];
    const seen = new Set([text(index)]);
    for (const i of others) {
      if (picked.length >= OPTIONS - 1) break;
      if (seen.has(text(i))) continue;
      seen.add(text(i));
      picked.push(i);
    }
    const options = shuffle([index, ...picked]);
    question = { options, correct: options.indexOf(index), chosen: null };
  }

  function report() {
    if (!active()) return;
    const pair = set && index >= 0 ? set.pairs[index] : null;
    bus.emit(EventTypes.GAME_STATE, {
      game: ID,
      state: set ? "choice" : "empty",
      set,
      count: 0,
      result: null,
      tiles: [],
      selected: null,
      rows: null,
      choice:
        pair && question
          ? {
              key: serial,
              index,
              // The number of the word among the words that are in the game
              place: Math.min(activeIndices(set).length, activeIndices(set).filter((i) => i < index).length + 1),
              left: activeIndices(set).length,
              excluded: isOff(index),
              canExclude: set.pairs.length - (set.excluded || []).length > 1, // the last word that is on stays on
              word: { text: pair[0], lang: set.langA },
              options: question.options.map((i) => ({ text: set.pairs[i][1], lang: set.langB })),
              correct: question.correct,
              chosen: question.chosen,
              canNext: canNext(),
              sequential: sequential(),
            }
          : null,
    });
  }

  // The next word: the order of the file goes on from the saved place, "random" takes any other word
  function pick(from = null) {
    if (!set) return;
    clearTimeout(timer);
    const list = activeIndices(set);
    const total = set.pairs.length;
    if (!list.length) return; // everything is switched off: the question stays
    if (sequential()) {
      const start = (from ?? set.position) % total;
      const usable = new Set(list);
      for (let k = 0; k < total; k++) {
        const i = (start + k) % total;
        if (usable.has(i)) {
          index = i;
          break;
        }
      }
      bus.emit(EventTypes.GAME_PROGRESS, { game: ID, position: (index + 1) % total });
    } else {
      const others = list.filter((i) => i !== index);
      const source = others.length ? others : list;
      index = source[Math.floor(Math.random() * source.length)];
    }
    makeQuestion();
    serial += 1;
  }

  function say(force = false) {
    if (!set || index < 0) return;
    bus.emit(EventTypes.SPEAK, { text: set.pairs[index][0], lang: set.langA, side: "A", force });
  }

  function next() {
    if (!set || !active() || index < 0 || !canNext()) return;
    pick(sequential() ? index + 1 : null);
    report();
    say();
  }

  function choose({ option }) {
    if (!set || !active() || !question || question.chosen !== null || !(option >= 0 && option < question.options.length)) return;
    question.chosen = option;
    const ok = option === question.correct;
    bus.emit(ok ? EventTypes.MATCH_OK : EventTypes.MATCH_FAIL, { ids: [index] });
    if (autoExclude()) bus.emit(EventTypes.WORD_STREAK, { game: ID, index, correct: ok, after: store.getSettings().autoExcludeAfter });
    report();
    clearTimeout(timer);
    if (canNext()) timer = setTimeout(next, ok ? RIGHT_MS : WRONG_MS);
  }

  // "Restart": every word of the set is switched on again, the counts of right answers start anew. Then the first word
  // of the file (in the order of the file) or any word (at random)
  function restart() {
    if (!set || !active()) return;
    const someOff = (set.excluded || []).length > 0;
    bus.emit(EventTypes.STREAK_RESET, { game: ID });
    if (someOff) bus.emit(EventTypes.WORDS_ENABLE_ALL);
    // Already on the first word, not answered, and nothing to switch on: the question stays
    if (sequential() && !someOff && index === activeIndices(set)[0] && question?.chosen === null) return;
    if (!sequential()) index = -1; // at random: any word, as at the start
    pick(sequential() ? 0 : null);
    report();
    say();
  }

  function init() {
    bus.on(EventTypes.CHOICE_RESTART, restart);
    bus.on(EventTypes.CHOICE_TOGGLE_WORD, () => {
      if (set && index >= 0 && active()) bus.emit(EventTypes.WORD_TOGGLE, { index, included: isOff(index) });
    });
    bus.on(EventTypes.CHOICE_CHOOSE, choose);
    bus.on(EventTypes.CHOICE_SAY, () => active() && say());
    bus.on(EventTypes.CHOICE_NEXT, () => {
      // A tap after the answer does not wait for the timer
      if (question?.chosen !== null) next();
    });
    // The button "Pronounce": the word of the question
    bus.on(EventTypes.SPEAK_AGAIN, () => active() && say(true));

    bus.on(EventTypes.SET_LOADED, ({ set: next }) => {
      set = next;
      index = -1;
      question = null;
      if (active()) pick();
      report();
    });
    bus.on(EventTypes.SET_CLOSED, () => {
      clearTimeout(timer);
      set = null;
      index = -1;
      question = null;
      report();
    });
    // The switches of the words changed: the question stays, the next one uses the new data
    bus.on(EventTypes.SET_UPDATED, ({ set: updated }) => {
      set = updated;
      report();
    });
    // The game was chosen (the word is taken if there is none), the order was changed
    bus.on(EventTypes.SETTINGS_SAVE, () => {
      if (!active()) return clearTimeout(timer);
      if (set && index < 0) pick();
      if (set && index >= 0 && sequential() && set.position !== (index + 1) % set.pairs.length) {
        bus.emit(EventTypes.GAME_PROGRESS, { game: ID, position: (index + 1) % set.pairs.length });
      }
      report();
    });
  }

  return { init };
}

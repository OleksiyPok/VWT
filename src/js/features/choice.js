// The game Word Choice: a word of the first language and four translations, one of them is right.
// A tap on a translation shows at once if it is right (the right one is marked, a wrong one too), then the next word comes by itself.
// As Word Cards it is for learning: no timer, no result screen, no records. It does not use game-base.js.
// The order of the words ("random" / as in the file) and the words that are switched off work as in Word Cards.
import { activeIndices, allLearned } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";
import { autoExcludeAvailable } from "../core/state.js";
import { createCircle } from "../core/circle.js";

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
  const circle = createCircle(); // the order of the words: a circle through the words that are in the game
  let randomMode = false; // the mode the circle was made for
  let serial = 0; // grows with every new question
  let timer = 0;

  const active = () => store.getSettings().game === ID;
  const isOff = (i) => (set?.excluded || []).includes(i);
  const sequential = () => store.getSettings().order === "sequential";
  // Reverse translation: the word of the translation language is asked, the words of the first language are the answers
  const reverse = () => store.getSettings().reverse === true;
  const askCol = () => (reverse() ? 1 : 0);
  const answerCol = () => (reverse() ? 0 : 1);
  let reverseShown = false; // the direction the question was made for
  const autoExclude = () => store.getSettings().autoExclude === true && autoExcludeAvailable(store.getSettings());
  // As in Word Cards: the words go in circles, at the end of the circle a new one begins
  const canNext = () => activeIndices(set).length > 0;

  // The translations to choose from: the right one and up to three others (different words), mixed
  function makeQuestion() {
    const text = (i) => String(set.pairs[i][answerCol()]).trim().toLowerCase();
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
    reverseShown = reverse();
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
              place: circle.place(set),
              left: activeIndices(set).length,
              excluded: isOff(index),
              reverse: reverse(),
              word: { text: pair[askCol()], lang: reverse() ? set.langB : set.langA, side: reverse() ? "B" : "A" },
              options: question.options.map((i) => ({ text: set.pairs[i][answerCol()], lang: reverse() ? set.langA : set.langB, side: reverse() ? "A" : "B" })),
              correct: question.correct,
              chosen: question.chosen,
              canNext: canNext(),
              sequential: sequential(),
            }
          : null,
    });
  }

  // The question is made for the word `i` (place in the file)
  function show(i) {
    if (i < 0) return;
    clearTimeout(timer);
    index = i;
    if (sequential()) bus.emit(EventTypes.GAME_PROGRESS, { game: ID, position: (index + 1) % set.pairs.length });
    makeQuestion();
    serial += 1;
  }

  // The first word of a circle: "as in the file" goes on from the saved place (or from `from`), "random" begins with any word
  function begin(from = null) {
    if (!set || !activeIndices(set).length) return; // everything is switched off: the question stays
    randomMode = !sequential();
    show(circle.start(set, randomMode, sequential() ? (from ?? set.position) : null));
  }

  // Reverse: the shown word is the translation, it is spoken only by the button; the right answer (the source word) is spoken after it is chosen
  function say(force = false) {
    if (!set || index < 0 || (reverse() && !force)) return;
    bus.emit(EventTypes.SPEAK, { text: set.pairs[index][askCol()], lang: reverse() ? set.langB : set.langA, side: reverse() ? "B" : "A", force });
  }

  function next() {
    if (!set || !active() || index < 0 || !canNext() || allLearned(set)) return;
    show(circle.next(set, !sequential()));
    report();
    say();
  }

  function choose({ option }) {
    if (!set || !active() || allLearned(set) || !question || question.chosen !== null || !(option >= 0 && option < question.options.length)) return;
    question.chosen = option;
    const ok = option === question.correct;
    if (ok && reverse()) bus.emit(EventTypes.SPEAK, { text: set.pairs[index][answerCol()], lang: set.langA, side: "A", force: false });
    bus.emit(ok ? EventTypes.MATCH_OK : EventTypes.MATCH_FAIL, { ids: [index] });
    if (autoExclude()) bus.emit(EventTypes.WORD_STREAK, { game: ID, index, correct: ok, after: store.getSettings().autoExcludeAfter });
    report();
    clearTimeout(timer);
    if (canNext()) timer = setTimeout(next, ok ? RIGHT_MS : WRONG_MS);
  }

  // "Restart": every word of the set is switched on again, the counts of right answers start anew. Then a new circle:
  // from the first word of the file (in the order of the file) or from any word (at random)
  function restart() {
    if (!set || !active() || allLearned(set)) return;
    const someOff = (set.excluded || []).length > 0;
    bus.emit(EventTypes.STREAK_RESET, { game: ID });
    if (someOff) bus.emit(EventTypes.WORDS_ENABLE_ALL);
    // Already on the first word, not answered, and nothing to switch on: the question stays
    if (sequential() && !someOff && index === activeIndices(set)[0] && circle.place(set) === 1 && question?.chosen === null) return;
    randomMode = !sequential();
    show(circle.start(set, randomMode, sequential() ? 0 : null));
    report();
    say();
  }

  function init() {
    bus.on(EventTypes.CHOICE_RESTART, restart);
    bus.on(EventTypes.CHOICE_TOGGLE_WORD, () => {
      if (set && index >= 0 && active() && !allLearned(set)) bus.emit(EventTypes.WORD_TOGGLE, { index, included: isOff(index) });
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
      circle.clear();
      if (active()) begin();
      report();
    });
    bus.on(EventTypes.SET_CLOSED, () => {
      clearTimeout(timer);
      set = null;
      index = -1;
      question = null;
      circle.clear();
      report();
    });
    // The switches of the words changed: the question stays, the next one uses the new data
    bus.on(EventTypes.SET_UPDATED, ({ set: updated }) => {
      const wasLearned = allLearned(set);
      set = updated;
      if (allLearned(set)) clearTimeout(timer);
      // "Start again" after "All words learned": a new circle from the beginning
      if (wasLearned && !allLearned(set) && active()) {
        circle.clear();
        randomMode = !sequential();
        show(circle.start(set, randomMode, sequential() ? 0 : null));
        report();
        say();
        return;
      }
      report();
    });
    // The game was chosen (the word is taken if there is none), the order was changed
    bus.on(EventTypes.SETTINGS_SAVE, () => {
      if (!active()) return clearTimeout(timer);
      // The direction was changed: the same word is asked the other way round
      if (set && index >= 0 && reverseShown !== reverse() && question) {
        clearTimeout(timer);
        makeQuestion();
        serial += 1;
        report();
        say();
        return;
      }
      if (set && index < 0) begin();
      else if (set && index >= 0 && randomMode !== !sequential()) {
        randomMode = !sequential();
        circle.switchMode(set, randomMode);
      }
      if (set && index >= 0 && sequential() && set.position !== (index + 1) % set.pairs.length) {
        bus.emit(EventTypes.GAME_PROGRESS, { game: ID, position: (index + 1) % set.pairs.length });
      }
      report();
    });
  }

  return { init };
}

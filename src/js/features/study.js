// The game Word Cards: one card with a word, a tap shows the translation under it, "Next" shows the next word.
// With "show both words" the card has both words at once.
// For the first learning of the words: no timer, no result, no records. It does not use game-base.js:
// it has no "ready" and "finished" screens, only the card.
import { activeIndices } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";
import { autoExcludeAvailable } from "../core/state.js";

const ID = "study";

export function createStudy({ bus, store }) {
  let set = null;
  let index = -1; // the pair on the card (place in the file)
  let turned = false; // the translation is on top
  let history = []; // the cards that were before (for "Previous")
  // Where the card goes when the word changes: 1 - forward (to the left), -1 - back, 2 - "Restart" (dissolves), 0 - no movement (a set was opened)
  let moveDir = 0;
  let serial = 0; // grows with every new card (the screen redraws the card only when it changes)
  let countable = false; // a new card whose translation was not opened: "Next" counts it as known

  const active = () => store.getSettings().game === ID;
  const autoExclude = () => store.getSettings().autoExclude === true && autoExcludeAvailable(store.getSettings());
  const count = (correct) => {
    if (autoExclude()) bus.emit(EventTypes.WORD_STREAK, { game: ID, index, correct, after: store.getSettings().autoExcludeAfter });
  };

  const say = (side, force = false) => {
    if (!set || index < 0) return;
    const [a, b] = set.pairs[index];
    bus.emit(EventTypes.SPEAK, side === "A" ? { text: a, lang: set.langA, side, force } : { text: b, lang: set.langB, side, force });
  };

  // The words that were switched off do not come back, also with "Previous" (only the list of words brings them back)
  const isOff = (i) => (set?.excluded || []).includes(i);
  const cleanHistory = () => history.filter((i) => !isOff(i));

  // In the order of the file the study ends at the last word: there is no going on from it to the first one
  function canNext() {
    if (store.getSettings().order !== "sequential") return true;
    return activeIndices(set).some((i) => i > index);
  }

  // "Previous": in the order of the file it is the word before this one in the file (whatever was before the switch from "random"),
  // at random it is the card that was shown before
  const sequential = () => store.getSettings().order === "sequential";
  const before = () => (set ? activeIndices(set).filter((i) => i < index) : []);
  const canPrev = () => (sequential() ? before().length > 0 : cleanHistory().length > 0);

  // The number of the word of the card among the words that are in the game
  const placeAmongLeft = () => Math.min(activeIndices(set).length, before().length + 1);

  function report() {
    if (!active()) return;
    const pair = set && index >= 0 ? set.pairs[index] : null;
    bus.emit(EventTypes.GAME_STATE, {
      game: ID,
      state: set ? "study" : "empty",
      set,
      count: 0,
      result: null,
      tiles: [],
      selected: null,
      rows: null,
      study: pair ? { key: serial, dir: moveDir, index, pairs: set.pairs, place: placeAmongLeft(), left: activeIndices(set).length, sequential: store.getSettings().order === "sequential", canNext: canNext(),  excluded: (set.excluded || []).includes(index), canExclude: set.pairs.length - (set.excluded || []).length > 1, turned, canPrev: canPrev(), both: store.getSettings().studyBoth === true, front: { text: pair[0], lang: set.langA }, back: { text: pair[1], lang: set.langB } } : null,
    });
  }

  // The next card: "as in the file" goes on from the saved place, "random" takes any other pair
  function pick(from = null) {
    if (!set) return;
    const list = activeIndices(set);
    const total = set.pairs.length;
    if (index >= 0) history = [...history.slice(-99), index];
    if (store.getSettings().order === "sequential") {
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
      const from = others.length ? others : list;
      index = from[Math.floor(Math.random() * from.length)];
    }
    turned = false;
    countable = true;
    serial += 1;
  }

  function next() {
    if (!set || !active() || index < 0 || !canNext()) return;
    moveDir = 1;
    if (countable && !isOff(index)) count(true);
    pick(sequential() ? index + 1 : null); // in the order of the file it goes on from this word, not from the saved place
    report();
    say("A");
  }

  // The card that was before. In the order of the file the place goes back too, so "Next" shows the card that was left
  function prev() {
    if (!set || !active()) return;
    if (!canPrev()) return;
    moveDir = -1;
    if (sequential()) index = before().pop();
    else {
      history = cleanHistory();
      index = history[history.length - 1];
      history = history.slice(0, -1);
    }
    if (sequential()) bus.emit(EventTypes.GAME_PROGRESS, { game: ID, position: (index + 1) % set.pairs.length });
    turned = false;
    countable = false; // the card was seen already
    serial += 1;
    report();
    say("A");
  }

  // "Restart": every word of the set is switched on again, the counts of right answers start anew. Then the first word
  // of the file (in the order of the file) or any word (at random)
  function restart() {
    if (!set || !active()) return;
    const someOff = (set.excluded || []).length > 0;
    bus.emit(EventTypes.STREAK_RESET, { game: ID });
    if (someOff) bus.emit(EventTypes.WORDS_ENABLE_ALL);
    // Already on the first word and nothing to switch on: the card stays (no move, no change of the history)
    if (sequential() && !someOff && index === activeIndices(set)[0]) return;
    moveDir = 2; // not a move to a side: the old word dissolves, the new one appears
    if (!sequential()) {
      index = -1;
      history = [];
    }
    pick(sequential() ? 0 : null);
    report();
    say("A");
  }

  // A tap speaks only the word of the first language (the translation: the button "Pronounce")
  function turn() {
    if (!set || index < 0 || !active()) return;
    if (store.getSettings().studyBoth === true) return say("A"); // both words are on the card: nothing to turn
    turned = !turned;
    if (turned) {
      countable = false;
      count(false); // the translation was needed
    }
    report();
    if (!turned) say("A");
  }

  // The key Space: the word is switched off (learned) or on, as the switch in the list of words
  function toggleWord() {
    if (!set || index < 0 || !active()) return;
    bus.emit(EventTypes.WORD_TOGGLE, { index, included: isOff(index) });
  }

  function init() {
    bus.on(EventTypes.STUDY_TOGGLE_WORD, toggleWord);
    bus.on(EventTypes.STUDY_TURN, turn);
    // The button "Pronounce": the word that is on top of the card
    bus.on(EventTypes.SPEAK_AGAIN, () => {
      if (active()) say(turned && store.getSettings().studyBoth !== true ? "B" : "A", true);
    });
    bus.on(EventTypes.STUDY_NEXT, next);
    bus.on(EventTypes.STUDY_PREV, prev);
    bus.on(EventTypes.STUDY_RESTART, restart);

    bus.on(EventTypes.SET_LOADED, ({ set: next }) => {
      set = next;
      index = -1;
      history = [];
      moveDir = 0;
      if (active()) pick();
      report();
    });
    bus.on(EventTypes.SET_CLOSED, () => {
      set = null;
      index = -1;
      history = [];
      turned = false;
      report();
    });
    // The position or the switches of the words changed: the card stays, the new data are used by the next card
    bus.on(EventTypes.SET_UPDATED, ({ set: next }) => {
      set = next;
      report(); // the switch "Exclude the word" follows the list of words
    });
    // The game was chosen (the card is taken if there is none), the order was changed: the button shows it
    bus.on(EventTypes.SETTINGS_SAVE, () => {
      if (!active()) return;
      if (set && index < 0) {
        moveDir = 0;
        pick();
      }
      // Switched from "random" to the order of the file: the saved place follows the card on the screen
      if (set && index >= 0 && sequential() && set.position !== (index + 1) % set.pairs.length) {
        bus.emit(EventTypes.GAME_PROGRESS, { game: ID, position: (index + 1) % set.pairs.length });
      }
      report();
    });
  }

  return { init };
}

// The game Word Choice: one of four translations of a word is chosen.
// For now it has only what all games share: the word set, the order of the words and the buttons above the field.
import { EventTypes } from "../core/event-types.js";

const ID = "quiz";

export function createQuiz({ bus, store }) {
  let set = null;

  function report() {
    if (store.getSettings().game !== ID) return;
    bus.emit(EventTypes.GAME_STATE, { game: ID, state: set ? "quiz" : "empty", set, count: 0, result: null, tiles: [], selected: null, row: null });
  }

  function init() {
    const use = ({ set: next }) => {
      set = next;
      report();
    };
    bus.on(EventTypes.SET_LOADED, use);
    bus.on(EventTypes.SET_UPDATED, use);
    bus.on(EventTypes.SET_CLOSED, () => use({ set: null }));
    bus.on(EventTypes.SETTINGS_SAVE, report);
  }

  return { init };
}

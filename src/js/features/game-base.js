// What all games have in common: the states (empty, ready, playing, paused, finished), the timer, the record,
// the result, the end of a game, a new word set, the pause when the tab is hidden.
// A game (pairs.js, rows.js) gives the hooks and calls finish() when the last pair is done.
//
//   hooks.begin(round, set)  a new game starts: the game makes its own data
//   hooks.fit(n)             (optional) the number of pairs that the game really takes instead of n
//   hooks.view()             what the game adds to the report while it is played (tiles, places, ...)
//   hooks.final()            the same for the finished game (the field of the result screen); view() if it is missing
//   hooks.reset()            the game is dropped: its data is cleared
//
// Only the chosen game (setting "game") answers the commands and reports; the other one waits.
// It does not touch the page: it listens to commands and reports with events.
import { FINISH_DELAY_MS } from "../core/config.js";
import { activeIndices, allLearned, pickRound, recordKey } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";

export function createGameBase({ bus, store, id, hooks }) {
  let set = null;
  let state = "empty"; // empty | ready | playing | paused | finished
  let round = null; // { pairs, indices, nextPosition }
  let result = null; // { ms, count, newRecord, record, pairs, indices, ... } of the finished game
  let lastMs = 0; // the time of the last stop of the timer
  let finishTimer = 0;
  let finishing = false; // the last pair is found, the result is not shown yet
  let wasActive = store.getSettings().game === id;

  const active = () => store.getSettings().game === id;
  const isPlayed = () => state === "playing" || state === "paused";

  bus.on(EventTypes.TIMER_STOPPED, ({ ms }) => {
    lastMs = ms;
  });

  function report() {
    if (!active()) return;
    bus.emit(EventTypes.GAME_STATE, {
      game: id,
      state,
      set,
      count: round ? round.pairs.length : 0,
      result,
      ...(isPlayed() ? hooks.view() : state === "finished" ? (hooks.final || hooks.view)() : { tiles: [], selected: null, rows: null }),
    });
  }

  function setState(next) {
    state = next;
    report();
  }

  // The game is dropped: the timer and the data of the game are cleared
  function dropGame() {
    clearTimeout(finishTimer);
    finishing = false;
    bus.emit(EventTypes.TIMER_RESET);
    hooks.reset();
  }

  function start() {
    if (!set || state === "playing" || allLearned(set)) return;
    dropGame();
    result = null;
    const settings = store.getSettings();
    // A game can adjust the number of pairs (Word Pairs fills a rectangle)
    const wanted = Math.min(settings.pairsCount, activeIndices(set).length);
    round = pickRound(set, { count: hooks.fit ? hooks.fit(wanted) : wanted, order: settings.order });
    round.reverse = settings.reverse === true;
    hooks.begin(round, set);
    setState("playing");
    bus.emit(EventTypes.TIMER_START);
  }

  // The game is left before its end ("Finish", a new set, another game): the result is not kept
  function interrupt() {
    const interrupted = isPlayed() && !finishing;
    dropGame();
    if (interrupted) bus.emit(EventTypes.GAME_END, { game: id, completed: false });
  }

  // "Finish" / "Close"
  function abort() {
    if (state === "empty") return;
    interrupt();
    result = null;
    setState(set ? "ready" : "empty");
  }

  function pause() {
    if (state !== "playing") return;
    bus.emit(EventTypes.TIMER_PAUSE);
    setState("paused");
  }

  function resume() {
    if (state !== "paused") return;
    setState("playing");
    bus.emit(EventTypes.TIMER_RESUME);
  }

  // All pairs are done. `extra` is added to the result (Word Rows: the number of checks)
  function finish(extra = {}) {
    finishing = true;
    bus.emit(EventTypes.TIMER_STOP);
    const ms = Math.round(lastMs);
    const count = round.pairs.length;
    const key = recordKey(count, round.reverse);
    const record = set?.records?.[key] ?? null;
    const newRecord = record == null || ms < record;
    result = { ms, count, newRecord, record: newRecord ? ms : record, pairs: round.pairs, indices: round.indices, ...extra };
    bus.emit(EventTypes.GAME_END, { game: id, completed: true, ms, recordKey: key, newRecord, position: round.nextPosition });
    // The last move is seen for a moment first
    finishTimer = setTimeout(() => setState("finished"), FINISH_DELAY_MS);
  }

  bus.on(EventTypes.SET_LOADED, ({ set: next }) => {
    set = next;
    if (isPlayed()) interrupt();
    result = null;
    round = null;
    setState("ready");
  });

  // The last set was deleted from the history
  bus.on(EventTypes.SET_CLOSED, () => {
    set = null;
    interrupt();
    result = null;
    round = null;
    setState("empty");
  });

  // The records or the position changed: the screen "ready" shows the new record
  bus.on(EventTypes.SET_UPDATED, ({ set: next }) => {
    set = next;
    if (state === "ready") report();
  });

  // Another game was chosen: the old one is left, the new one starts from the screen "ready"
  bus.on(EventTypes.SETTINGS_SAVE, () => {
    const now = active();
    if (now === wasActive) return;
    wasActive = now;
    interrupt();
    result = null;
    round = null;
    state = set ? "ready" : "empty";
    if (now) report();
  });

  bus.on(EventTypes.GAME_START, () => active() && start());
  bus.on(EventTypes.GAME_ABORT, () => active() && abort());
  bus.on(EventTypes.GAME_PAUSE, () => active() && pause());
  bus.on(EventTypes.GAME_RESUME, () => active() && resume());

  // The tab is hidden: the game waits (the words must not be seen without the timer)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active()) pause();
  });

  return {
    report,
    finish,
    active,
    get set() {
      return set;
    },
    get round() {
      return round;
    },
    isPlaying: () => state === "playing",
  };
}

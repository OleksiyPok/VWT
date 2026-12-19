// The game Match: the choice of the words, the tiles, the two taps, the end of the game.
// It does not touch the page: it listens to commands and reports with events.
import { FINISH_DELAY_MS } from "../core/config.js";
import { isPair, makeTiles, pickRound } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";

export function createMatch({ bus, store }) {
  let set = null;
  let state = "empty"; // empty | ready | playing | paused | finished
  let round = null; // { pairs, nextPosition }
  let tiles = [];
  let selected = null; // id of the selected tile
  let left = 0; // tiles on the screen
  let lastMs = 0; // the time of the last stop of the timer
  let finishTimer = 0;
  let finishing = false; // the last pair is found, the result is not shown yet
  let result = null; // { ms, newRecord, record } of the finished game

  bus.on(EventTypes.TIMER_STOPPED, ({ ms }) => {
    lastMs = ms;
  });

  const recordFor = (count) => set?.records?.[count] ?? null;

  function report() {
    bus.emit(EventTypes.GAME_STATE, {
      state,
      set,
      tiles: state === "playing" || state === "paused" ? tiles.map((t) => ({ ...t })) : [],
      selected,
      count: round ? round.pairs.length : 0,
      result,
    });
  }

  function setState(next) {
    state = next;
    report();
  }

  // The game is dropped: the timer, the tiles and the selection are cleared
  function dropGame() {
    clearTimeout(finishTimer);
    finishing = false;
    bus.emit(EventTypes.TIMER_RESET);
    tiles = [];
    selected = null;
    left = 0;
  }

  function start() {
    if (!set || state === "playing") return;
    dropGame();
    result = null;
    const settings = store.getSettings();
    round = pickRound(set, { count: settings.pairsCount, order: settings.order });
    tiles = makeTiles(round.pairs, set);
    left = tiles.length;
    selected = null;
    setState("playing");
    bus.emit(EventTypes.TIMER_START);
  }

  // "Finish" / "Close": the result is not kept
  function abort() {
    if (state === "empty") return;
    // A game that is already finished (only the flash of the last pair is left) is not "interrupted"
    const interrupted = (state === "playing" || state === "paused") && !finishing;
    dropGame();
    result = null;
    if (interrupted) bus.emit(EventTypes.GAME_END, { completed: false });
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

  function finish() {
    finishing = true;
    bus.emit(EventTypes.TIMER_STOP);
    const ms = Math.round(lastMs);
    const count = round.pairs.length;
    const record = recordFor(count);
    const newRecord = record == null || ms < record;
    result = { ms, count, newRecord, record: newRecord ? ms : record, pairs: round.pairs, indices: round.indices };
    bus.emit(EventTypes.GAME_END, { completed: true, ms, count, newRecord, position: round.nextPosition });
    // The last pair flashes and disappears first
    finishTimer = setTimeout(() => setState("finished"), FINISH_DELAY_MS);
  }

  function tap({ id }) {
    if (state !== "playing") return;
    const tile = tiles[id];
    if (!tile || tile.gone) return;

    if (selected === id) {
      selected = null;
      bus.emit(EventTypes.TILE_SELECT, { id, selected: false });
      return;
    }
    // Every tap on a tile can be pronounced (it is cancelled by the next tap)
    bus.emit(EventTypes.SPEAK, { text: tile.text, lang: tile.lang, side: tile.side });
    if (selected === null) {
      selected = id;
      bus.emit(EventTypes.TILE_SELECT, { id, selected: true });
      return;
    }

    const first = tiles[selected];
    const ids = [first.id, tile.id];
    selected = null;
    if (isPair(first, tile, round.pairs)) {
      first.gone = tile.gone = true;
      left -= 2;
      bus.emit(EventTypes.MATCH_OK, { ids });
      if (left === 0) finish();
    } else {
      bus.emit(EventTypes.MATCH_FAIL, { ids });
    }
  }

  bus.on(EventTypes.SET_LOADED, ({ set: next }) => {
    const interrupted = (state === "playing" || state === "paused") && !finishing;
    set = next;
    if (state === "playing" || state === "paused") {
      dropGame();
      if (interrupted) bus.emit(EventTypes.GAME_END, { completed: false });
    }
    result = null;
    round = null;
    setState("ready");
  });

  // The last set was deleted from the history
  bus.on(EventTypes.SET_CLOSED, () => {
    const interrupted = (state === "playing" || state === "paused") && !finishing;
    set = null;
    dropGame();
    if (interrupted) bus.emit(EventTypes.GAME_END, { completed: false });
    result = null;
    round = null;
    setState("empty");
  });

  // The records or the position changed: the screen "ready" shows the new record
  bus.on(EventTypes.SET_UPDATED, ({ set: next }) => {
    set = next;
    if (state === "ready") report();
  });

  bus.on(EventTypes.GAME_START, start);
  bus.on(EventTypes.GAME_ABORT, abort);
  bus.on(EventTypes.GAME_PAUSE, pause);
  bus.on(EventTypes.GAME_RESUME, resume);
  bus.on(EventTypes.TILE_TAP, tap);

  // The tab is hidden: the game waits (the words must not be seen without the timer)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });

  function init() {
    report();
  }

  return { init };
}

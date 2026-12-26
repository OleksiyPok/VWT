// The game Word Pairs: the tiles with both languages mixed, two taps choose a pair.
// The states, the timer and the records are in game-base.js.
import { fitCardsCount, isPair, makeTiles } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";
import { createGameBase } from "./game-base.js";

export function createMatch({ bus, store }) {
  let tiles = [];
  let selected = null; // id of the selected tile
  let left = 0; // tiles on the screen

  const base = createGameBase({
    bus,
    store,
    id: "cards",
    hooks: {
      fit: fitCardsCount,
      begin(round, set) {
        tiles = makeTiles(round.pairs, set);
        left = tiles.length;
        selected = null;
      },
      view: () => ({ tiles: tiles.map((t) => ({ ...t })), selected }),
      // The result screen shows the field of the game: all tiles as they stood, all found
      final: () => ({ tiles: tiles.map((t) => ({ ...t, gone: false })), selected: null }),
      reset() {
        tiles = [];
        selected = null;
        left = 0;
      },
    },
  });

  function tap({ id }) {
    if (!base.active() || !base.isPlaying()) return;
    const tile = tiles[id];
    if (!tile || tile.gone) return;

    if (selected === id) {
      selected = null;
      bus.emit(EventTypes.TILE_SELECT, { id, selected: false });
      return;
    }
    // A tap on a word of the first language can be pronounced (it is cancelled by the next tap); the translations are silent
    if (tile.side === "A") bus.emit(EventTypes.SPEAK, { text: tile.text, lang: tile.lang, side: tile.side });
    if (selected === null) {
      selected = id;
      bus.emit(EventTypes.TILE_SELECT, { id, selected: true });
      return;
    }

    const first = tiles[selected];
    const ids = [first.id, tile.id];
    selected = null;
    if (isPair(first, tile, base.round.pairs)) {
      first.gone = tile.gone = true;
      left -= 2;
      bus.emit(EventTypes.MATCH_OK, { ids });
      if (left === 0) base.finish();
    } else {
      bus.emit(EventTypes.MATCH_FAIL, { ids });
    }
  }

  bus.on(EventTypes.TILE_TAP, tap);

  function init() {
    base.report();
  }

  return { init };
}

// The game Word Pairs: the tiles with both languages mixed, two taps choose a pair.
// The states, the timer and the records are in game-base.js.
import { fitPairsCount, isPair, makeTiles } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";
import { createGameBase } from "./game-base.js";

export function createPairs({ bus, store }) {
  let tiles = [];
  let selected = null; // id of the selected tile
  let left = 0; // tiles on the screen

  const base = createGameBase({
    bus,
    store,
    id: "pairs",
    hooks: {
      fit: fitPairsCount,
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

  const say = ({ text, lang, side }, quiet = false) => bus.emit(EventTypes.SPEAK, { text, lang, side, quiet });

  function tap({ id }) {
    if (!base.active() || !base.isPlaying()) return;
    const tile = tiles[id];
    if (!tile || tile.gone) return;

    if (selected === id) {
      selected = null;
      bus.emit(EventTypes.TILE_SELECT, { id, selected: false });
      return;
    }
    // A tapped word of the first language is kept for the button "Pronounce", it is not spoken by the tap
    if (tile.side === "A") say(tile, true);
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
      // "Auto-speak words": the word of the first language, when its pair is right and leaves the field
      say(first.side === "A" ? first : tile);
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

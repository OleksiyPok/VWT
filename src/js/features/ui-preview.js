// The look of the field before the game: the same places and sizes as in the game, but grey stripes instead of the words.
// It is only a picture (not a game): the tiles do not react, the words are not shown.
import { columnsFor, columnsForWide } from "./ui-board.js";

// The lengths of the stripes (% of the tile): different, so it looks like words
const STRIPES = [62, 46, 74, 54, 68, 40, 58, 70];

export function createUiPreview(ctx) {
  const { elements: E } = ctx;

  function tile(i, extra = "") {
    const el = document.createElement("div");
    el.className = `tile ${extra}`.trim();
    const stripe = document.createElement("span");
    stripe.className = "stripe";
    stripe.style.width = `${STRIPES[i % STRIPES.length]}%`;
    el.append(stripe);
    return el;
  }

  function cards(count) {
    const total = count * 2;
    const el = document.createElement("div");
    el.className = "board";
    el.style.setProperty("--cols", columnsFor(total));
    el.style.setProperty("--cols-wide", columnsForWide(total));
    el.append(...Array.from({ length: total }, (_, i) => tile(i * 3)));
    return el;
  }

  function row(count) {
    const game = document.createElement("div");
    game.className = "row-game";
    game.style.setProperty("--rows", count);
    const main = document.createElement("div");
    main.className = "row-main";
    const list = document.createElement("div");
    list.className = "row-list";
    for (let i = 0; i < count; i++) {
      const item = document.createElement("div");
      item.className = "row-item";
      const place = document.createElement("div");
      place.className = "row-place";
      place.append(tile(i * 5 + 1, "row-slot is-empty"));
      item.append(tile(i * 3), place);
      list.append(item);
    }
    const pool = document.createElement("div");
    pool.className = "row-pool";
    pool.append(...Array.from({ length: count }, (_, i) => tile(i * 7 + 2)));
    main.append(list, pool);
    game.append(main);
    return game;
  }

  function build(gameId, count) {
    if (!E.previewBoard) return;
    E.previewBoard.replaceChildren(gameId === "row" ? row(count) : cards(count));
  }

  function clear() {
    E.previewBoard?.replaceChildren();
  }

  return { build, clear };
}

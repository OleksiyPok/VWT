// The tiles: drawing, selection, the flash of a right pair and the red mark of a wrong one.
import { MATCH_FLASH_MS, MISMATCH_MS } from "../core/config.js";
import { EventTypes } from "../core/event-types.js";

// Columns by the number of tiles: 8 -> 2x4, 12 -> 3x4, 20 -> 4x5
const columnsFor = (n) => (n <= 8 ? 2 : n <= 12 ? 3 : 4);

// The size of the text by the length of the word
const sizeFor = (text) => (text.length > 22 ? "s" : text.length > 12 ? "m" : "l");

export function createUiBoard(ctx) {
  const { bus, elements } = ctx;
  const timers = new Map(); // tile -> timer of its flash

  const tileEl = (id) => elements.board?.querySelector(`[data-id="${id}"]`);

  function clearTimers() {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
  }

  // A mark that goes away after `ms`; a new mark of the same tile replaces the old one
  function mark(el, className, ms, after) {
    clearTimeout(timers.get(el));
    el.classList.add(className);
    timers.set(
      el,
      setTimeout(() => {
        timers.delete(el);
        el.classList.remove(className);
        after?.(el);
      }, ms),
    );
  }

  // Draws the tiles (the start of a game, the end of a pause)
  function build(tiles, selected) {
    clearTimers();
    const board = elements.board;
    if (!board) return;
    board.style.setProperty("--cols", columnsFor(tiles.length));
    board.dataset.cols = columnsFor(tiles.length);
    board.style.setProperty("--tile-h", tiles.length > 12 ? "56px" : "64px");
    board.replaceChildren(
      ...tiles.map((tile) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "tile";
        el.dataset.id = tile.id;
        el.dataset.size = sizeFor(tile.text);
        el.lang = tile.lang;
        el.dir = "auto";
        el.textContent = tile.text;
        if (tile.gone) el.classList.add("is-gone");
        if (tile.id === selected) el.classList.add("is-selected");
        return el;
      }),
    );
  }

  function clear() {
    clearTimers();
    elements.board?.replaceChildren();
  }

  function bind() {
    elements.board?.addEventListener("click", (e) => {
      const el = e.target.closest(".tile");
      if (el) bus.emit(EventTypes.TILE_TAP, { id: Number(el.dataset.id) });
    });

    bus.on(EventTypes.TILE_SELECT, ({ id, selected }) => {
      const el = tileEl(id);
      if (!el) return;
      el.classList.toggle("is-selected", selected);
      // A new choice of a tile that is still red: the red mark goes at once
      if (selected) el.classList.remove("is-error");
    });

    bus.on(EventTypes.MATCH_OK, ({ ids }) => {
      ids.forEach((id) => {
        const el = tileEl(id);
        if (!el) return;
        el.classList.remove("is-selected", "is-error");
        mark(el, "is-ok", MATCH_FLASH_MS, (done) => done.classList.add("is-gone"));
      });
    });

    bus.on(EventTypes.MATCH_FAIL, ({ ids }) => {
      ids.forEach((id) => {
        const el = tileEl(id);
        if (!el) return;
        el.classList.remove("is-selected");
        mark(el, "is-error", MISMATCH_MS);
      });
    });
  }

  return { build, clear, bind };
}

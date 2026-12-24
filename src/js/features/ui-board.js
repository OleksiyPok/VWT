// The tiles: drawing, selection, the flash of a right pair and the red mark of a wrong one.
import { MATCH_FLASH_MS, MISMATCH_MS } from "../core/config.js";
import { EventTypes } from "../core/event-types.js";

// Columns by the number of tiles: never fewer than 3, and the rectangle is full:
// 8 -> 4x2, 12 -> 3x4, 16 -> 4x4, 18 -> 3x6, 20 -> 4x5 (see PAIR_OPTIONS)
export const columnsFor = (n) => (n % 3 === 0 ? 3 : n % 4 === 0 ? 4 : n % 5 === 0 ? 5 : 4);

// One size of the text for all tiles: the biggest one at which the longest word still fits
const FONT_SIZES = [18, 17, 16, 15, 14, 13, 12, 11];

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
  function build(tiles, selected, final = false) {
    clearTimers();
    const board = elements.board;
    if (!board) return;
    board.style.setProperty("--cols", columnsFor(tiles.length));
    board.replaceChildren(
      ...tiles.map((tile) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "tile";
        el.dataset.id = tile.id;
        el.dataset.side = tile.side;
        el.lang = tile.lang;
        el.dir = "auto";
        el.textContent = tile.text;
        if (tile.gone) el.classList.add("is-gone");
        if (final) el.classList.add("is-ok");
        if (tile.id === selected) el.classList.add("is-selected");
        return el;
      }),
    );
    fitText();
  }

  const canvas = document.createElement("canvas").getContext("2d");

  // A screen with "--tile-font-max" allows bigger text: the biggest size (up to it) at which every word of the whole set
  // fits into a tile, so the size is the same in every game of the set
  function largerSizes(board, tile) {
    const max = Number(getComputedStyle(board).getPropertyValue("--tile-font-max"));
    const pairs = ctx.view.set?.pairs;
    if (!max || !pairs || !canvas) return [];
    const style = getComputedStyle(tile);
    const width = tile.clientWidth - 8;
    const height = tile.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const texts = pairs.flat().map((t) => String(t).trim().split(/\s+/));
    const fits = (size) => {
      canvas.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
      const space = canvas.measureText(" ").width;
      return texts.every((words) => {
        let lines = 1;
        let line = 0;
        for (const w of words) {
          const wide = canvas.measureText(w).width;
          if (wide > width) return false;
          if (line && line + space + wide > width) {
            lines += 1;
            line = wide;
          } else line += (line ? space : 0) + wide;
        }
        return lines * size * 1.15 <= height;
      });
    };
    for (let size = max; size > FONT_SIZES[0]; size--) if (fits(size)) return [size];
    return [];
  }

  // The words of a game are shown in one size. The tiles must be on the screen to be measured.
  function fitText() {
    const board = elements.board;
    const list = board ? Array.from(board.children) : [];
    if (!list.length || !board.offsetParent) return;
    const overflows = () => list.some((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
    board.classList.add("is-measuring");
    for (const size of [...largerSizes(board, list[0]), ...FONT_SIZES]) {
      board.style.setProperty("--tile-font", `${size}px`);
      if (!overflows()) break;
    }
    // A word that does not fit even in the smallest size is broken
    board.classList.remove("is-measuring");
  }

  function clear() {
    clearTimers();
    elements.board?.replaceChildren();
  }

  function bind() {
    // The width of the tiles changes with the window: the size is chosen again
    window.addEventListener("resize", fitText);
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

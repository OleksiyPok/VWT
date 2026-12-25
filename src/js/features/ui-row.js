// The screen of Match Row: the words of the first language with a place for each, the pool of the other words.
// On a narrow screen a place stands under its word, on a wide one beside it (see game.css); the pool is the last column.
import { EventTypes } from "../core/event-types.js";
import { largerSizes } from "./larger-text.js";

// One size of the text for all words: the biggest one at which the longest word still fits
const FONT_SIZES = [18, 17, 16, 15, 14, 13, 12, 11];

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiRow(ctx) {
  const { bus, elements: E, view } = ctx;

  function tile(className, side, lang, text) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `tile ${className}`;
    el.dataset.side = side;
    if (lang) el.lang = lang;
    el.dir = "auto";
    el.textContent = text;
    return el;
  }

  // Draws the whole screen from the report of the game
  function build(row, final = false) {
    const board = E.rowBoard;
    if (!board || !row) return;
    const { lefts, words, slots, locked, wrong, pool, selected } = row;
    const list = document.createElement("div");
    list.className = "row-list";
    lefts.forEach((left) => {
      const item = document.createElement("div");
      item.className = "row-item";
      const leftTile = tile("row-left", "A", left.lang, left.text);
      leftTile.disabled = true;
      const place = document.createElement("div");
      place.className = "row-place";
      const wordId = slots[left.i];
      const slot = wordId === null ? tile("row-slot is-empty", "B", "", "") : tile("row-slot", "B", words[wordId].lang, words[wordId].text);
      slot.dataset.slot = left.i;
      if (locked[left.i]) slot.classList.add("is-locked");
      if (wrong[left.i]) slot.classList.add("is-wrong");
      place.append(slot);
      if (wordId !== null && !locked[left.i]) {
        const back = document.createElement("button");
        back.type = "button";
        back.className = "row-return";
        back.dataset.slot = left.i;
        back.textContent = "\u21A9";
        back.title = view.texts.rowReturnTitle || "";
        back.setAttribute("aria-label", view.texts.rowReturnTitle || "");
        place.append(back);
      }
      item.append(leftTile, place);
      list.append(item);
    });

    E.rowGame?.classList.toggle("is-final", final);
    const poolEl = document.createElement("div");
    poolEl.className = "row-pool";
    pool.forEach((id) => {
      if (id === null) {
        const gap = document.createElement("div");
        gap.className = "row-gap";
        poolEl.append(gap);
        return;
      }
      const el = tile("row-word", "B", words[id].lang, words[id].text);
      el.dataset.word = id;
      if (id === selected) el.classList.add("is-selected");
      poolEl.append(el);
    });

    const main = document.createElement("div");
    main.className = "row-main";
    main.append(list);
    if (!final) main.append(poolEl);
    board.style.setProperty("--rows", lefts.length);
    board.replaceChildren(main);
    if (E.rowCheckBtn) E.rowCheckBtn.disabled = !row.canCheck;
    if (E.rowChecks) E.rowChecks.textContent = fill(view.texts.rowChecksLabel, { n: row.checks });
    fitText();
  }

  function clear() {
    E.rowBoard?.replaceChildren();
  }

  // The words are shown in one size. The tiles must be on the screen to be measured.
  function fitText() {
    const board = E.rowBoard;
    const list = board ? Array.from(board.querySelectorAll(".tile")) : [];
    if (!list.length || !board.offsetParent) return;
    const overflows = () => list.some((el) => el.scrollWidth > el.clientWidth + 1);
    const narrowest = list.reduce((a, b) => (b.clientWidth < a.clientWidth ? b : a));
    // 42px: the padding and the button that sends a placed word back
    for (const size of [...largerSizes(board, narrowest, view.set?.pairs, 42), ...FONT_SIZES]) {
      board.style.setProperty("--tile-font", `${size}px`);
      if (!overflows()) break;
    }
  }

  // Where the right column is now decides who a scroll over it moves (classes are used by game.css):
  // - riding: it stands at its natural place and goes with the page, its own scroll is off, so the page scrolls;
  // - floating: it stands still on the screen, it scrolls itself and never moves the page;
  // - otherwise (the buttons under the left column hold it): it scrolls itself first, then the page goes on.
  function markFloating() {
    const pool = E.rowBoard?.querySelector(".row-pool");
    const main = E.rowBoard?.querySelector(".row-main");
    const scroller = document.querySelector(".scroll-container");
    if (!pool || !main || !scroller || !pool.offsetParent) return;
    const top = (parseFloat(getComputedStyle(pool).top) || 0) + 0.5;
    const p = pool.getBoundingClientRect();
    const atTop = p.top - scroller.getBoundingClientRect().top <= top;
    const held = p.bottom >= main.getBoundingClientRect().bottom - 0.5;
    pool.classList.toggle("is-floating", atTop && !held);
    pool.classList.toggle("is-riding", !atTop && pool.scrollTop <= 0);
    return atTop && !held;
  }

  // A scroll that began over the right column may move the page only while the column moves too. When the column
  // stops (it has become "floating"), the page stops with it, even if the finger or the wheel goes on.
  let fromPool = false;
  let lockTop = null;
  let idleTimer = 0;
  let lastTop = 0;
  // The page position where the column began to stand still (the scroll event comes a few pixels later)
  function boundary(scroller) {
    const pool = E.rowBoard.querySelector(".row-pool");
    const main = E.rowBoard.querySelector(".row-main");
    const now = scroller.scrollTop;
    const top = parseFloat(getComputedStyle(pool).top) || 0;
    const base = scroller.getBoundingClientRect().top;
    const over =
      now < lastTop
        ? main.getBoundingClientRect().bottom - pool.getBoundingClientRect().bottom
        : -(top - (main.getBoundingClientRect().top - base));
    return now < lastTop ? now + Math.max(0, over) : now - Math.max(0, -over);
  }
  function onPageScroll(e) {
    const floating = markFloating();
    const scroller = e.currentTarget;
    if (fromPool && floating && lockTop === null) lockTop = boundary(scroller);
    lastTop = scroller.scrollTop;
    if (lockTop !== null) scroller.scrollTop = lockTop;
    scheduleIdle();
  }
  function scheduleIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      lockTop = null;
      fromPool = false;
    }, 300);
  }
  function poolGestureStart() {
    fromPool = true;
    lockTop = null;
    lastTop = document.querySelector(".scroll-container")?.scrollTop || 0;
    clearTimeout(idleTimer);
  }
  function poolWheel() {
    if (!fromPool) {
      lockTop = null;
      lastTop = document.querySelector(".scroll-container")?.scrollTop || 0;
    }
    fromPool = true;
    scheduleIdle();
  }

  function bind() {
    if (window.ResizeObserver && E.rowBoard) new ResizeObserver(fitText).observe(E.rowBoard);
    window.addEventListener("resize", () => {
      fitText();
      markFloating();
    });
    document.querySelector(".scroll-container")?.addEventListener("scroll", onPageScroll, { passive: true });
    E.rowBoard?.addEventListener("touchstart", (e) => (e.target.closest(".row-pool") ? poolGestureStart() : (fromPool = false)), { passive: true });
    E.rowBoard?.addEventListener("touchend", scheduleIdle, { passive: true });
    E.rowBoard?.addEventListener("touchcancel", scheduleIdle, { passive: true });
    E.rowBoard?.addEventListener("wheel", (e) => (e.target.closest(".row-pool") ? poolWheel() : (fromPool = false)), { passive: true });
    E.rowBoard?.addEventListener("scroll", markFloating, { passive: true, capture: true });
    if (E.rowBoard) new MutationObserver(markFloating).observe(E.rowBoard, { childList: true, subtree: true });
    E.rowBoard?.addEventListener("click", (e) => {
      const back = e.target.closest(".row-return");
      if (back) return bus.emit(EventTypes.ROW_RETURN, { slot: Number(back.dataset.slot) });
      const slot = e.target.closest(".row-slot");
      if (slot) return bus.emit(EventTypes.ROW_SLOT, { slot: Number(slot.dataset.slot) });
      const word = e.target.closest(".row-word");
      if (word) return bus.emit(EventTypes.ROW_WORD, { word: Number(word.dataset.word) });
      // A tap on the word beside a place works as a tap on the place, but only when a word of the pool is chosen
      // (without a choice it must not send the placed word back)
      const beside = E.rowBoard.querySelector(".row-word.is-selected") && e.target.closest(".row-item")?.querySelector(".row-slot");
      if (beside) bus.emit(EventTypes.ROW_SLOT, { slot: Number(beside.dataset.slot) });
    });
    E.rowCheckBtn?.addEventListener("click", () => bus.emit(EventTypes.ROW_CHECK));
    E.rowResetBtn?.addEventListener("click", () => bus.emit(EventTypes.ROW_RESET));
  }

  return { build, clear, bind };
}

// The screen of Word Rows: the words of the first language with a place for each, the pool of the other words.
// On a narrow screen a place stands under its word, on a wide one beside it (see game.css); the pool is the last column.
import { EventTypes } from "../core/event-types.js";
import { largerSizes } from "./larger-text.js";

// One size of the text for all words: the biggest one at which the longest word still fits
const FONT_SIZES = [18, 17, 16, 15, 14, 13, 12, 11];

// The bar of the game stands this far from the top of the screen at the field (the buttons are fully seen, not at the very edge)
const TOP_GAP = 12;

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
      leftTile.dataset.left = left.i;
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
    const first = !board.firstChild;
    // A tap changes the words, not the place where the columns are scrolled to
    const scrolled = columns().map((c) => c.scrollTop);
    board.replaceChildren(main);
    if (!first) columns().forEach((c, i) => (c.scrollTop = scrolled[i] || 0));
    if (E.rowCheckBtn) E.rowCheckBtn.disabled = !row.canCheck;
    if (E.rowChecks) E.rowChecks.textContent = fill(view.texts.rowChecksLabel, { n: row.checks });
    layout();
    markEdges();
    if (first && !final) showField();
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

  // Both columns have the height of the screen that is left under the bar of the game and scroll each by itself
  // (the page does not move when they are scrolled, see game.css)
  function layout() {
    const board = E.rowBoard;
    const scroller = document.querySelector(".scroll-container");
    if (!board || !scroller || !board.offsetParent || E.rowGame?.classList.contains("is-final")) return;
    const bar = E.screenPlaying?.querySelector(".game-bar");
    const head = board.getBoundingClientRect().top - (bar || board).getBoundingClientRect().top;
    board.style.setProperty("--row-h", `${Math.max(220, Math.floor(scroller.clientHeight - head - TOP_GAP - 12))}px`);
  }

  const columns = () => (E.rowBoard ? Array.from(E.rowBoard.querySelectorAll(".row-list, .row-pool")) : []);
  const atTop = () => columns().every((c) => c.scrollTop <= 1);
  const atEnd = () => columns().every((c) => c.scrollTop + c.clientHeight >= c.scrollHeight - 1);
  const scroller = () => document.querySelector(".scroll-container");
  // The page position at which the bar of the game is at the top of the screen (the field fills the screen)
  const fieldTop = () => {
    const sc = scroller();
    const bar = E.screenPlaying?.querySelector(".game-bar");
    return sc && bar ? Math.round(sc.scrollTop + bar.getBoundingClientRect().top - sc.getBoundingClientRect().top - TOP_GAP) : 0;
  };

  // The page is away from the field (the foot or the head is shown): the columns are held, a finger on them moves the page
  function markEdges() {
    const sc = scroller();
    if (!sc || !E.rowGame || E.rowGame.classList.contains("is-final")) return;
    E.rowGame.classList.toggle("is-held", Math.abs(sc.scrollTop - fieldTop()) > 2);
    // The columns pass a finger to the page only where the page may follow (both columns at the start or at the end).
    // Otherwise the browser must not even begin to move the page: moving it and returning it afterwards twitches the screen.
    // ...and only if there is a place for the page to go: at the field of a phone there is nothing above it
    const max = sc.scrollHeight - sc.clientHeight;
    E.rowGame.classList.toggle("is-chain", (atTop() && sc.scrollTop > 1) || (atEnd() && sc.scrollTop < max - 1));
  }

  // A finger or a wheel on the columns moves the page only to the side where both columns have come to the end:
  // down (to the foot) when both are at their end, up (to the head) when both are at their start.
  // A short column "is at both edges", so the long one decides.
  let home = 0; // the page position where the gesture began (the field)
  let fromColumn = false;
  let idle = 0;
  let last = 0;
  function begin(e) {
    const sc = scroller();
    fromColumn = Boolean(e.target.closest(".row-list, .row-pool")) && !E.rowGame.classList.contains("is-held");
    last = sc.scrollTop;
    home = fieldTop();
    clearTimeout(idle);
    markEdges();
  }
  function settle() {
    clearTimeout(idle);
    idle = setTimeout(() => (fromColumn = false), 350);
  }
  function onPageScroll() {
    const sc = scroller();
    const top = sc.scrollTop;
    if (fromColumn && E.rowGame && !E.rowGame.classList.contains("is-final")) {
      const dir = top - last;
      // The page was at the field: it may leave it only to the side that is allowed now
      if ((dir > 0 && Math.abs(last - home) < 1 && !atEnd()) || (dir < 0 && Math.abs(last - home) < 1 && !atTop())) {
        sc.scrollTop = home;
        return;
      }
    }
    last = top;
    markEdges();
  }

  // At the start of the game the bar of the game goes to the top of the screen, the field has all the rest
  function showField() {
    const scroller = document.querySelector(".scroll-container");
    const bar = E.screenPlaying?.querySelector(".game-bar");
    if (!scroller || !bar) return;
    scroller.scrollTop += bar.getBoundingClientRect().top - scroller.getBoundingClientRect().top - TOP_GAP;
  }

  function bind() {
    E.rowBoard?.addEventListener("scroll", markEdges, { passive: true, capture: true });
    scroller()?.addEventListener("scroll", onPageScroll, { passive: true });
    E.rowBoard?.addEventListener("touchstart", begin, { passive: true });
    E.rowBoard?.addEventListener("touchend", settle, { passive: true });
    E.rowBoard?.addEventListener("touchcancel", settle, { passive: true });
    E.rowBoard?.addEventListener(
      "wheel",
      (e) => {
        if (!fromColumn) begin(e);
        settle();
      },
      { passive: true },
    );
    if (window.ResizeObserver && E.rowBoard) new ResizeObserver(() => {
        layout();
        fitText();
      }).observe(E.rowBoard);
    // The height of the screen changed (the bars of the browser, the full screen): the field is measured again
    // and the page stays at the field or at the foot, where it was
    const remeasure = () => {
      const sc = scroller();
      if (!sc || !E.rowGame || E.rowGame.classList.contains("is-final") || !E.rowBoard?.offsetParent) return;
      const atFoot = sc.scrollTop > fieldTop() + 2;
      layout();
      fitText();
      requestAnimationFrame(() => {
        sc.scrollTop = atFoot ? sc.scrollHeight : fieldTop();
        markEdges();
      });
    };
    window.addEventListener("resize", remeasure);
    window.visualViewport?.addEventListener("resize", remeasure);
    document.addEventListener("fullscreenchange", remeasure);
    E.rowBoard?.addEventListener("click", (e) => {
      const left = e.target.closest(".row-left");
      if (left) {
        // with a chosen word of the pool a tap on a word of the first language is a tap on its place (that says the word too)
        const place = E.rowBoard.querySelector(".row-word.is-selected") && left.closest(".row-item")?.querySelector(".row-slot");
        if (place) bus.emit(EventTypes.ROW_SLOT, { slot: Number(place.dataset.slot) });
        else bus.emit(EventTypes.ROW_LEFT, { index: Number(left.dataset.left) });
        return;
      }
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

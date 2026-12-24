// The screen of Flip Card: the card is a window on a strip: the word, a thin line, the translation.
// A tap moves the strip up (the word leaves, the line and the translation follow), the next tap moves it down.
// With "both words" the strip is not moved: the two words stand one above the other with the line between.
// The next / previous word: the zones on both sides of the card (and the arrows of the keyboard). The words can be selected.
import { EventTypes } from "../core/event-types.js";

const MOVE_MS = 520; // a little more than the transition in game.css
const FONT_MAX = 34; // px, as in game.css
const FONT_MIN = 11;

const MOUSE_TAP_MS = 250; // the mouse waits for a second click (a double click selects a word, it does not turn the card)

export function createUiFlip(ctx) {
  const { bus, elements: E } = ctx;
  let key = null; // the card that is drawn
  let backTimer = 0;
  let lastFlip = null;

  function face(el, side) {
    if (!el) return;
    el.dataset.side = side.side;
    el.lang = side.lang || "";
    el.dir = "auto";
    el.textContent = side.text;
  }

  // One size of the letters for all the words of the set: the biggest one at which every word of the set stands on one line
  // (the words are not broken; a phrase may go to the next line between its words) and the lines stay in the height of the card.
  const canvas = document.createElement("canvas").getContext("2d");
  let fitted = null; // { pairs, width, height, size }

  function fit(flip) {
    const face = E.flipFront;
    if (!face || !canvas || !flip.pairs) return;
    const style = getComputedStyle(face);
    const width = face.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = face.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (width <= 0 || height <= 0) return; // the card is not shown
    if (fitted && fitted.pairs === flip.pairs && fitted.width === width && fitted.height === height) return;
    const texts = flip.pairs.flat().map((t) => String(t).trim().split(/\s+/));
    let size = FONT_MAX;
    let tight = false;
    for (; size >= FONT_MIN; size--) {
      canvas.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
      const space = canvas.measureText(" ").width;
      const fits = texts.every((words) => {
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
        return lines * size * 1.2 <= height;
      });
      if (fits) break;
    }
    if (size < FONT_MIN) {
      size = FONT_MIN;
      tight = true;
    }
    fitted = { pairs: flip.pairs, width, height, size };
    E.flipCard.style.setProperty("--flip-font", `${size}px`);
    E.flipCard.classList.toggle("is-tight", tight);
  }

  function build(flip) {
    if (!flip || !E.flipCard) return;
    const wasTurned = E.flipCard.classList.contains("is-turned");
    const turned = flip.turned && !flip.both;
    if (flip.key !== key) {
      key = flip.key;
      clearTimeout(backTimer);
      face(E.flipFront, { ...flip.front, side: "A" });
      const back = () => face(E.flipBack, { ...flip.back, side: "B" });
      // The card goes down to the new word: the new translation is put below only when the strip has left it
      if (wasTurned && !turned && !flip.both) backTimer = setTimeout(back, MOVE_MS);
      else back();
    }
    E.flipCard.classList.toggle("is-both", flip.both);
    E.flipCard.classList.toggle("is-turned", turned);
    lastFlip = flip;
    fit(flip);
    E.flipCard.setAttribute("aria-pressed", String(turned));
    E.flipCard.setAttribute("aria-disabled", String(flip.both));
    if (E.flipPrevBtn) E.flipPrevBtn.disabled = !flip.canPrev;
    if (E.flipNextBtn) E.flipNextBtn.disabled = !flip.canNext;
    // The number of the word in the file, only in the order of the file
    if (E.flipCounter) {
      E.flipCounter.classList.toggle("is-hidden", !flip.sequential);
      E.flipCounter.textContent = flip.sequential ? `${flip.number} / ${flip.total}` : "";
    }
    // "Use the word": the same switch as in the list of words (on = the word is in the game; the last one that is on stays on)
    E.flipCard.classList.toggle("is-excluded", flip.excluded);
    if (E.flipIncludeCheck) {
      E.flipIncludeCheck.dataset.index = String(flip.index);
      E.flipIncludeCheck.checked = !flip.excluded;
      E.flipIncludeCheck.disabled = !flip.excluded && !flip.canExclude;
    }
  }

  function clear() {
    key = null;
    clearTimeout(backTimer);
    E.flipCard?.classList.remove("is-turned");
  }

  const selectedIn = (el) => {
    const sel = window.getSelection?.();
    return Boolean(sel && !sel.isCollapsed && el.contains(sel.anchorNode));
  };

  // A tap turns the card, but not when the words are being selected (a drag or a double click)
  function bindCard() {
    const card = E.flipCard;
    if (!card) return;
    let timer = 0;
    card.addEventListener("click", (e) => {
      clearTimeout(timer);
      if (e.detail > 1 || selectedIn(card)) return;
      const turn = () => {
        if (!selectedIn(card)) bus.emit(EventTypes.FLIP_TURN);
      };
      if (e.pointerType === "mouse") timer = setTimeout(turn, MOUSE_TAP_MS);
      else turn();
    });
    // From the keyboard: Enter on the card (Space switches the word off / on)
    card.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      bus.emit(EventTypes.FLIP_TURN);
    });
  }

  function bind() {
    bindCard();
    E.flipIncludeCheck?.addEventListener("change", () => {
      const index = Number(E.flipIncludeCheck.dataset.index);
      if (Number.isInteger(index)) bus.emit(EventTypes.WORD_TOGGLE, { index, included: E.flipIncludeCheck.checked });
    });
    // The card has another size (turn of the phone, the window): the size of the letters is counted again
    if (window.ResizeObserver && E.flipCard) new ResizeObserver(() => lastFlip && fit(lastFlip)).observe(E.flipCard);
    // After a click with the mouse or a finger the button does not stay in the focus: both arrows look the same
    const press = (type) => (e) => {
      bus.emit(type);
      if (e.detail > 0) e.currentTarget.blur();
    };
    E.flipNextBtn?.addEventListener("click", press(EventTypes.FLIP_NEXT));
    E.flipPrevBtn?.addEventListener("click", press(EventTypes.FLIP_PREV));
    E.flipRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_RESTART));
  }

  return { build, clear, bind };
}

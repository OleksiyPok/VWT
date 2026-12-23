// The screen of Flip Card: the card is a window on a strip: the word, a thin line, the translation.
// A tap moves the strip up (the word leaves, the line and the translation follow), the next tap moves it down.
// With "both words" the strip is not moved: the two words stand one above the other with the line between.
// The next / previous word: the zones on both sides of the card (and the arrows of the keyboard). The words can be selected.
import { EventTypes } from "../core/event-types.js";

const MOVE_MS = 520; // a little more than the transition in game.css
const MOUSE_TAP_MS = 250; // the mouse waits for a second click (a double click selects a word, it does not turn the card)

export function createUiFlip(ctx) {
  const { bus, elements: E } = ctx;
  let key = null; // the card that is drawn
  let backTimer = 0;

  function face(el, side) {
    if (!el) return;
    el.dataset.side = side.side;
    el.lang = side.lang || "";
    el.dir = "auto";
    el.textContent = side.text;
    el.classList.toggle("is-long", side.text.length > 22);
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
    E.flipNextBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_NEXT));
    E.flipPrevBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_PREV));
    E.flipRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_RESTART));
  }

  return { build, clear, bind };
}

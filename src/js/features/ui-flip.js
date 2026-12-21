// The screen of Flip Card: the card is a window on a strip: the word, a thin line, the translation.
// A tap moves the strip up (the word leaves, the line and the translation follow), the next tap moves it down.
// With "both words" the strip is not moved: the two words stand one above the other with the line between.
import { EventTypes } from "../core/event-types.js";

const MOVE_MS = 520; // a little more than the transition in game.css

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
    E.flipCard.disabled = flip.both;
    if (E.flipPrevBtn) E.flipPrevBtn.disabled = !flip.canPrev;
  }

  function clear() {
    key = null;
    clearTimeout(backTimer);
    E.flipCard?.classList.remove("is-turned");
  }

  function bind() {
    E.flipCard?.addEventListener("click", () => bus.emit(EventTypes.FLIP_TURN));
    E.flipNextBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_NEXT));
    E.flipPrevBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_PREV));
    E.flipRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_RESTART));
  }

  return { build, clear, bind };
}

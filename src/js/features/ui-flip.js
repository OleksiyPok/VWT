// The screen of Flip Card: the card with two faces. A new card shows the front at once; the card that is turned back
// shows the new translation only after it has turned away (the new translation must not be seen while it turns).
import { EventTypes } from "../core/event-types.js";

const TURN_MS = 260; // a little more than the transition in game.css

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
    if (flip.key !== key) {
      key = flip.key;
      clearTimeout(backTimer);
      face(E.flipFront, { ...flip.front, side: "A" });
      const back = () => face(E.flipBack, { ...flip.back, side: "B" });
      if (wasTurned && !flip.turned) backTimer = setTimeout(back, TURN_MS);
      else back();
    }
    E.flipCard.classList.toggle("is-turned", flip.turned);
    E.flipCard.setAttribute("aria-pressed", String(flip.turned));
  }

  function clear() {
    key = null;
    clearTimeout(backTimer);
    E.flipCard?.classList.remove("is-turned");
  }

  function bind() {
    E.flipCard?.addEventListener("click", () => bus.emit(EventTypes.FLIP_TURN));
    E.flipNextBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_NEXT));
  }

  return { build, clear, bind };
}

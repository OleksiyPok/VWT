// The screen of Flip Card: the card is a window on a strip: the word, a thin line, the translation.
// A tap moves the strip up (the word leaves, the line and the translation follow), the next tap moves it down.
// With "both words" the strip is not moved: the two words stand one above the other with the line between.
// A horizontal move of the card (finger, mouse, touchpad) or the mouse wheel shows the next / previous word.
import { EventTypes } from "../core/event-types.js";

const MOVE_MS = 520; // a little more than the transition in game.css
const SWIPE_PX = 50; // a shorter move of the card does nothing
const DRAG_PX = 8; // from here on it is a move and not a tap
const WHEEL_STEP = 30; // the turn of the wheel that counts
const WHEEL_PAUSE_MS = 200; // one step for one gesture: the next one comes after a pause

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
  }

  function clear() {
    key = null;
    clearTimeout(backTimer);
    E.flipCard?.classList.remove("is-turned");
  }

  // step: 1 = the next word, -1 = the previous one. The new card comes from the side the old one did not go to
  function move(step) {
    const card = E.flipCard;
    if (!card || (step < 0 && E.flipPrevBtn?.disabled)) return;
    const from = document.documentElement.dir === "rtl" ? -step : step;
    card.classList.add("is-swapping");
    bus.emit(step > 0 ? EventTypes.FLIP_NEXT : EventTypes.FLIP_PREV);
    void card.offsetWidth; // the new state is drawn before the transition is on again
    card.classList.remove("is-swapping");
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      card.animate([{ transform: `translateX(${from * 40}%)`, opacity: 0.2 }, { transform: "none", opacity: 1 }], { duration: 180, easing: "ease-out" });
    }
  }

  // To the left = the next word (in the languages written from right to left: to the right)
  const stepOf = (dx) => (dx < 0 ? 1 : -1) * (document.documentElement.dir === "rtl" ? -1 : 1);

  function bindSwipe() {
    const card = E.flipCard;
    if (!card) return;
    let start = null; // { id, x, y }
    let dragged = false; // the click after a move is not a tap
    const release = () => {
      start = null;
      card.classList.remove("is-dragging");
      card.style.transform = "";
    };
    card.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      dragged = false;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    card.addEventListener("pointermove", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      if (!dragged) {
        if (Math.abs(dx) < DRAG_PX || Math.abs(dx) <= Math.abs(e.clientY - start.y)) return;
        dragged = true;
        card.setPointerCapture(e.pointerId);
        card.classList.add("is-dragging");
      }
      card.style.transform = `translateX(${dx}px)`;
    });
    card.addEventListener("pointerup", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const swiped = dragged && Math.abs(dx) >= SWIPE_PX;
      release();
      if (swiped) move(stepOf(dx));
    });
    card.addEventListener("pointercancel", release);
    card.addEventListener("click", (e) => {
      // detail 0: the card was pressed from the keyboard
      if (!dragged || e.detail === 0) bus.emit(EventTypes.FLIP_TURN);
      dragged = false;
    });

    let wheelTimer = 0;
    let wheelSum = 0;
    let wheelDone = false;
    card.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey) return; // zoom
        e.preventDefault();
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(() => {
          wheelSum = 0;
          wheelDone = false;
        }, WHEEL_PAUSE_MS);
        if (wheelDone) return;
        const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
        wheelSum += (sideways ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : 1);
        if (Math.abs(wheelSum) < WHEEL_STEP) return;
        wheelDone = true;
        // wheel down = next; a touchpad moved to the left (deltaX > 0) = next, as a finger does
        move(sideways ? stepOf(-wheelSum) : Math.sign(wheelSum));
      },
      { passive: false },
    );
  }

  function bind() {
    bindSwipe();
    E.flipNextBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_NEXT));
    E.flipPrevBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_PREV));
    E.flipRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_RESTART));
  }

  return { build, clear, bind };
}

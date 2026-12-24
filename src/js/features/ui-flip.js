// The screen of Flip Card: the card is a window on a strip: the word, a thin line, the translation.
// A tap moves the strip up (the word leaves, the line and the translation follow), the next tap moves it down.
// With "both words" the strip is not moved: the two words stand one above the other with the line between.
// The next / previous word: the zones on both sides of the card (and the arrows of the keyboard). The words can be selected.
import { EventTypes } from "../core/event-types.js";

const QUICK_MS = 240; // the card goes down to the word before the sideways move (an arrow was pressed)
const FADE_MS = 160; // "Restart": the old word dissolves, the first one appears at once
const SLIDE_MS = 420; // the sideways move to the next / previous word
const SLIDE_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";
const FONT_MAX = 34; // px, as in game.css; "--flip-font-max" of the card changes it
const FONT_MIN = 11;

const MOUSE_TAP_MS = 250; // the mouse waits for a second click (a double click selects a word, it does not turn the card)

export function createUiFlip(ctx) {
  const { bus, elements: E } = ctx;
  let key = null; // the card that is drawn
  let backTimer = 0;
  let lastFlip = null;
  let pending = null; // the change of the words that waits until the card has gone down to the word
  let fading = null; // "Restart": { anim, finish }
  let sliding = null; // the move to the next word: { ghost, vline, animations }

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
    const max = Number(getComputedStyle(E.flipCard).getPropertyValue("--flip-font-max")) || FONT_MAX;
    if (fitted && fitted.pairs === flip.pairs && fitted.width === width && fitted.height === height && fitted.max === max) return;
    const texts = flip.pairs.flat().map((t) => String(t).trim().split(/\s+/));
    let size = max;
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
    fitted = { pairs: flip.pairs, width, height, max, size };
    E.flipCard.style.setProperty("--flip-font", `${size}px`);
    E.flipCard.classList.toggle("is-tight", tight);
  }

  function build(flip) {
    if (!flip || !E.flipCard) return;
    const wasTurned = E.flipCard.classList.contains("is-turned");
    const turned = flip.turned && !flip.both;
    if (flip.key !== key) {
      key = flip.key;
      settle();
      const apply = () => {
        pending = null;
        face(E.flipFront, { ...flip.front, side: "A" });
        face(E.flipBack, { ...flip.back, side: "B" });
      };
      const moves = flip.dir !== 0 && E.flipCard.offsetWidth > 0 && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (!moves) apply();
      else if (flip.dir === 2) fade(apply, turned);
      else if (wasTurned && !turned && !flip.both) {
        // The translation is on the screen: first the card goes down to the word (the old one), then it moves sideways
        pending = apply;
        E.flipCard.classList.add("is-quick");
        backTimer = setTimeout(() => {
          E.flipCard.classList.remove("is-quick");
          slide(flip.dir, apply);
        }, QUICK_MS);
      } else slide(flip.dir, apply);
    }
    E.flipCard.classList.toggle("is-both", flip.both);
    if (!fading) E.flipCard.classList.toggle("is-turned", turned);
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

  // The new word comes from the side: the old word, the vertical line and the new word move as one strip (dir 1: to the left)
  function slide(dir, apply) {
    const card = E.flipCard;
    const strip = card.querySelector(".flip-strip");
    const width = card.clientWidth;
    const ghost = document.createElement("div");
    ghost.className = "flip-ghost";
    ghost.setAttribute("aria-hidden", "true");
    const old = strip.cloneNode(true);
    old.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    ghost.append(old);
    const vline = document.createElement("div");
    vline.className = "flip-vline";
    vline.setAttribute("aria-hidden", "true");
    card.append(ghost, vline);
    apply();
    const opts = { duration: SLIDE_MS, easing: SLIDE_EASING };
    const line = 2;
    const run = (el, from, to) => el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], opts);
    const animations = [run(ghost, 0, -dir * width), run(strip, dir * width, 0), run(vline, dir > 0 ? width : -line, dir > 0 ? -line : width)];
    sliding = { ghost, vline, animations };
    animations[0].onfinish = () => settle();
  }

  // "Restart": the word and the translation dissolve, the first word appears at once (a sideways move would run through the whole file)
  function fade(apply, turned) {
    const card = E.flipCard;
    const strip = card.querySelector(".flip-strip");
    card.classList.add("is-instant"); // the strip does not go down slowly
    const anim = strip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: "ease-out", fill: "forwards" });
    const finish = () => {
      fading = null;
      apply();
      card.classList.toggle("is-turned", lastFlip ? lastFlip.turned && !lastFlip.both : turned);
      card.classList.remove("is-instant");
      anim.cancel();
    };
    fading = { anim, finish };
    anim.onfinish = finish;
  }

  // Ends the move at once (a new word came, or the card is cleared): the ghost goes, a delayed change is made
  function settle() {
    clearTimeout(backTimer);
    E.flipCard?.classList.remove("is-quick");
    if (fading) fading.finish();
    if (pending) pending();
    if (sliding) {
      sliding.animations.forEach((a) => a.cancel());
      sliding.ghost.remove();
      sliding.vline.remove();
      sliding = null;
    }
  }

  function clear() {
    key = null;
    settle();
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

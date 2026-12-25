// The screen of Word Cards: the card is a window on a strip: the word, a thin line, the translation.
// A tap moves the strip up (the word leaves, the line and the translation follow), the next tap moves it down.
// With "both words" the strip is not moved: the two words stand one above the other with the line between.
// The next / previous word: the zones on both sides of the card (and the arrows of the keyboard). The words can be selected.
import { EventTypes } from "../core/event-types.js";

const FADE_MS = 160; // "Restart": the old word dissolves, the first one appears at once
// The next / previous word: the old one dissolves, then the new one appears and comes a short way from the side
const OUT_MS = 90;
const IN_MS = 170;
const SHIFT = 28; // px
const FONT_MAX = 34; // px, as in game.css; "--flip-font-max" of the card changes it
const FONT_MIN = 11;
// The size chosen by the buttons of the full screen: a part of the size that is counted for the set
const SCALE_KEY = "VWT-flip-scale";
const SCALE_STEP = 1.15;

const MOUSE_TAP_MS = 250; // the mouse waits for a second click (a double click selects a word, it does not turn the card)

export function createUiFlip(ctx) {
  const { bus, elements: E } = ctx;
  let key = null; // the card that is drawn
  let lastFlip = null;
  let scale = 1;
  try {
    scale = Number(localStorage.getItem(SCALE_KEY)) || 1;
  } catch (e) {}
  let size = FONT_MAX; // the size on the card
  let auto = FONT_MAX; // the size counted for the set
  let fading = null; // "Restart": { anim, finish }
  let changing = null; // the change to the next word: { ghost, animations }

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

  const words = (text) => String(text).trim().split(/\s+/);

  // Do all texts stand in the card with letters of this size
  function fits(texts, px, style, width, height) {
    canvas.font = `${style.fontWeight} ${px}px ${style.fontFamily}`;
    const space = canvas.measureText(" ").width;
    return texts.every((list) => {
      let lines = 1;
      let line = 0;
      for (const w of list) {
        const wide = canvas.measureText(w).width;
        if (wide > width) return false;
        if (line && line + space + wide > width) {
          lines += 1;
          line = wide;
        } else line += (line ? space : 0) + wide;
      }
      return lines * px * 1.2 <= height;
    });
  }

  function fit(flip) {
    const face = E.flipFront;
    if (!face || !canvas || !flip.pairs) return;
    const style = getComputedStyle(face);
    const width = face.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = face.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (width <= 0 || height <= 0) return; // the card is not shown
    const max = Number(getComputedStyle(E.flipCard).getPropertyValue("--flip-font-max")) || FONT_MAX;
    if (!fitted || fitted.pairs !== flip.pairs || fitted.width !== width || fitted.height !== height || fitted.max !== max) {
      const texts = flip.pairs.flat().map(words);
      let px = max;
      while (px >= FONT_MIN && !fits(texts, px, style, width, height)) px--;
      fitted = { pairs: flip.pairs, width, height, max, size: Math.max(px, FONT_MIN), tight: px < FONT_MIN };
    }
    // In the full screen the chosen size is used; a bigger one only as far as the words of this card allow it
    const own = [words(flip.front.text), words(flip.back.text)];
    const full = document.body.classList.contains("is-full");
    auto = fitted.size;
    size = full ? Math.max(FONT_MIN, Math.round(auto * scale)) : auto;
    while (size > auto && !fits(own, size, style, width, height)) size--;
    E.flipCard.style.setProperty("--flip-font", `${size}px`);
    E.flipCard.classList.toggle("is-tight", fitted.tight);
    if (E.flipSizeValue) E.flipSizeValue.textContent = String(size);
    if (E.flipSmallerBtn) E.flipSmallerBtn.disabled = size <= FONT_MIN;
    if (E.flipLargerBtn) E.flipLargerBtn.disabled = !fits(own, size + 1, style, width, height);
  }

  const refit = () => lastFlip && fit(lastFlip);

  function resize(factor) {
    const next = factor > 1 ? Math.max(size + 1, Math.round(size * factor)) : Math.min(size - 1, Math.round(size * factor));
    scale = next / auto;
    try {
      localStorage.setItem(SCALE_KEY, String(scale));
    } catch (e) {}
    refit();
  }

  function build(flip) {
    if (!flip || !E.flipCard) return;
    const wasTurned = E.flipCard.classList.contains("is-turned");
    const turned = flip.turned && !flip.both;
    const appears = key === null; // the card comes on the screen (the tab was chosen): nothing moves
    if (flip.key !== key) {
      key = flip.key;
      settle();
      const apply = () => {
        face(E.flipFront, { ...flip.front, side: "A" });
        face(E.flipBack, { ...flip.back, side: "B" });
      };
      const moves = !appears && flip.dir !== 0 && E.flipCard.offsetWidth > 0 && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (!moves) apply();
      else if (flip.dir === 2) fade(apply, turned);
      else change(flip.dir, apply, wasTurned && !flip.both);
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

  // The old word dissolves, the new one appears and moves to its place (dir 1: from the right). When the translation was
  // on the card, both go by the diagonal: the new word comes from above, where the word stands above its translation
  function change(dir, apply, wasTurned) {
    const card = E.flipCard;
    const strip = card.querySelector(".flip-strip");
    const ghost = document.createElement("div");
    ghost.className = "flip-ghost";
    ghost.setAttribute("aria-hidden", "true");
    const old = strip.cloneNode(true);
    old.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    old.style.transform = getComputedStyle(strip).transform;
    old.style.transition = "none";
    const font = getComputedStyle(E.flipFront).fontSize;
    old.querySelectorAll(".flip-face").forEach((n) => (n.style.fontSize = font));
    ghost.append(old);
    card.classList.add("is-changing");
    card.append(ghost);
    apply();
    const up = wasTurned ? SHIFT : 0;
    const out = ghost.animate(
      [{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: `${-dir * SHIFT}px ${up}px` }],
      { duration: OUT_MS, easing: "ease-in", fill: "forwards" },
    );
    const into = strip.animate(
      [{ opacity: 0, translate: `${dir * SHIFT}px ${-up}px` }, { opacity: 1, translate: "0 0" }],
      { duration: IN_MS, delay: OUT_MS, easing: "ease-out", fill: "backwards" },
    );
    changing = { ghost, animations: [out, into] };
    into.onfinish = () => settle();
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

  // Ends the change at once (a new word came, or the card is cleared): the ghost goes
  function settle() {
    if (fading) fading.finish();
    if (changing) {
      changing.animations.forEach((a) => a.cancel());
      changing.ghost.remove();
      changing = null;
    }
    E.flipCard?.classList.remove("is-changing");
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
    if (window.ResizeObserver && E.flipCard) new ResizeObserver(refit).observe(E.flipCard);
    E.flipSmallerBtn?.addEventListener("click", () => resize(1 / SCALE_STEP));
    E.flipLargerBtn?.addEventListener("click", () => resize(SCALE_STEP));
    // After a click with the mouse or a finger the button does not stay in the focus: both arrows look the same
    const press = (type) => (e) => {
      bus.emit(type);
      if (e.detail > 0) e.currentTarget.blur();
    };
    E.flipNextBtn?.addEventListener("click", press(EventTypes.FLIP_NEXT));
    E.flipPrevBtn?.addEventListener("click", press(EventTypes.FLIP_PREV));
    E.flipRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.FLIP_RESTART));
  }

  return { build, clear, bind, refit };
}

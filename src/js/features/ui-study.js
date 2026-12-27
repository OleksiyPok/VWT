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
const SHRINK_MS = 140; // the translation that goes away; the whole change takes the same time
const FONT_MAX = 34; // px, as in game.css; "--study-font-max" of the card changes it
const FONT_MIN = 11;
// The size chosen by the buttons of the full screen: a part of the size that is counted for the set
const SCALE_KEY = "VWT-study-scale";
const SCALE_STEP = 1.15;

const MOUSE_TAP_MS = 250; // the mouse waits for a second click (a double click selects a word, it does not turn the card)

export function createUiStudy(ctx) {
  const { bus, elements: E } = ctx;
  let key = null; // the card that is drawn
  let lastStudy = null;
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

  function fit(study) {
    const face = E.studyFront;
    if (!face || !canvas || !study.pairs) return;
    const style = getComputedStyle(face);
    const width = face.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = face.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (width <= 0 || height <= 0) return; // the card is not shown
    const max = Number(getComputedStyle(E.studyCard).getPropertyValue("--study-font-max")) || FONT_MAX;
    if (!fitted || fitted.pairs !== study.pairs || fitted.width !== width || fitted.height !== height || fitted.max !== max) {
      const texts = study.pairs.flat().map(words);
      let px = max;
      while (px >= FONT_MIN && !fits(texts, px, style, width, height)) px--;
      fitted = { pairs: study.pairs, width, height, max, size: Math.max(px, FONT_MIN), tight: px < FONT_MIN };
    }
    // In the full screen the chosen size is used; a bigger one only as far as the words of this card allow it
    const own = [words(study.front.text), words(study.back.text)];
    auto = fitted.size;
    size = Math.max(FONT_MIN, Math.round(auto * scale));
    while (size > auto && !fits(own, size, style, width, height)) size--;
    E.studyCard.style.setProperty("--study-font", `${size}px`);
    E.studyCard.classList.toggle("is-tight", fitted.tight);
    if (E.studySizeValue) E.studySizeValue.textContent = String(size);
    if (E.studySmallerBtn) E.studySmallerBtn.disabled = size <= FONT_MIN;
    if (E.studyLargerBtn) E.studyLargerBtn.disabled = !fits(own, size + 1, style, width, height);
  }

  const refit = () => lastStudy && fit(lastStudy);

  function resize(factor) {
    const next = factor > 1 ? Math.max(size + 1, Math.round(size * factor)) : Math.min(size - 1, Math.round(size * factor));
    scale = next / auto;
    try {
      localStorage.setItem(SCALE_KEY, String(scale));
    } catch (e) {}
    refit();
  }

  function build(study) {
    if (!study || !E.studyCard) return;
    const wasTurned = E.studyCard.classList.contains("is-turned");
    const turned = study.turned && !study.both;
    const appears = key === null; // the card comes on the screen (the tab was chosen): nothing moves
    if (study.key !== key) {
      key = study.key;
      settle();
      const apply = () => {
        face(E.studyFront, { ...study.front, side: "A" });
        face(E.studyBack, { ...study.back, side: "B" });
      };
      const moves = !appears && study.dir !== 0 && E.studyCard.offsetWidth > 0 && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (!moves) apply();
      else if (study.dir === 2) fade(apply, turned);
      else change(study.dir, apply, wasTurned && !study.both);
    }
    E.studyCard.classList.toggle("is-both", study.both);
    if (!fading) E.studyCard.classList.toggle("is-turned", turned);
    lastStudy = study;
    fit(study);
    E.studyCard.setAttribute("aria-pressed", String(turned));
    if (E.studyPrevBtn) E.studyPrevBtn.disabled = !study.canPrev;
    if (E.studyNextBtn) E.studyNextBtn.disabled = !study.canNext;
    // The number of the word / the number of the words that are left
    if (E.studyCounter) {
      // At random the place of the word means nothing: only the number of the words that are left
      E.studyCounter.textContent = `${study.sequential ? study.place : "…"} / ${study.left}`;
    }
    // "Use the word": the same switch as in the list of words (on = the word is in the game; the last one that is on stays on)
    E.studyCard.classList.toggle("is-excluded", study.excluded);
    if (E.studyIncludeCheck) {
      E.studyIncludeCheck.dataset.index = String(study.index);
      E.studyIncludeCheck.checked = !study.excluded;
      E.studyIncludeCheck.disabled = !study.excluded && !study.canExclude;
    }
  }

  // The old word dissolves, the new one appears and moves to its place (dir 1: from the right). When the translation was
  // on the card, it shrinks where it is (it does not belong to the next word), and the new word comes by the diagonal
  // from above, where the word stands above its translation
  function change(dir, apply, wasTurned) {
    const card = E.studyCard;
    const strip = card.querySelector(".study-strip");
    const ghost = document.createElement("div");
    ghost.className = "study-ghost";
    ghost.setAttribute("aria-hidden", "true");
    const old = strip.cloneNode(true);
    old.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    old.style.transform = getComputedStyle(strip).transform;
    old.style.transition = "none";
    const font = getComputedStyle(E.studyFront).fontSize;
    old.querySelectorAll(".study-face").forEach((n) => (n.style.fontSize = font));
    ghost.append(old);
    card.classList.add("is-changing");
    card.append(ghost);
    apply();
    const up = wasTurned ? SHIFT : 0;
    const outMs = wasTurned ? SHRINK_MS : OUT_MS;
    const out = ghost.animate(
      wasTurned
        ? [{ opacity: 1, scale: 1 }, { opacity: 0.7, scale: 0.65, offset: 0.55 }, { opacity: 0, scale: 0.2 }]
        : [{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: `${-dir * SHIFT}px 0px` }],
      { duration: outMs, easing: "ease-in", fill: "forwards" },
    );
    const into = strip.animate(
      [{ opacity: 0, translate: `${dir * SHIFT}px ${-up}px` }, { opacity: 1, translate: "0 0" }],
      { duration: OUT_MS + IN_MS - outMs, delay: outMs, easing: "ease-out", fill: "backwards" },
    );
    changing = { ghost, animations: [out, into] };
    into.onfinish = () => settle();
  }

  // "Restart": the word and the translation dissolve, the first word appears at once (a sideways move would run through the whole file)
  function fade(apply, turned) {
    const card = E.studyCard;
    const strip = card.querySelector(".study-strip");
    card.classList.add("is-instant"); // the strip does not go down slowly
    const anim = strip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: "ease-out", fill: "forwards" });
    const finish = () => {
      fading = null;
      apply();
      card.classList.toggle("is-turned", lastStudy ? lastStudy.turned && !lastStudy.both : turned);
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
    E.studyCard?.classList.remove("is-changing");
  }

  function clear() {
    key = null;
    settle();
    E.studyCard?.classList.remove("is-turned");
  }

  const selectedIn = (el) => {
    const sel = window.getSelection?.();
    return Boolean(sel && !sel.isCollapsed && el.contains(sel.anchorNode));
  };

  // A tap turns the card, but not when the words are being selected (a drag or a double click)
  function bindCard() {
    const card = E.studyCard;
    if (!card) return;
    let timer = 0;
    card.addEventListener("click", (e) => {
      clearTimeout(timer);
      if (e.detail > 1 || selectedIn(card)) return;
      const turn = () => {
        if (!selectedIn(card)) bus.emit(EventTypes.STUDY_TURN);
      };
      if (e.pointerType === "mouse") timer = setTimeout(turn, MOUSE_TAP_MS);
      else turn();
    });
    // From the keyboard: Enter on the card (Space switches the word off / on)
    card.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      bus.emit(EventTypes.STUDY_TURN);
    });
  }

  function bind() {
    bindCard();
    E.studyIncludeCheck?.addEventListener("change", () => {
      const index = Number(E.studyIncludeCheck.dataset.index);
      if (Number.isInteger(index)) bus.emit(EventTypes.WORD_TOGGLE, { index, included: E.studyIncludeCheck.checked });
    });
    // The card has another size (turn of the phone, the window): the size of the letters is counted again
    if (window.ResizeObserver && E.studyCard) new ResizeObserver(refit).observe(E.studyCard);
    E.studySmallerBtn?.addEventListener("click", () => resize(1 / SCALE_STEP));
    E.studyLargerBtn?.addEventListener("click", () => resize(SCALE_STEP));
    // After a click with the mouse or a finger the button does not stay in the focus: both arrows look the same
    const press = (type) => (e) => {
      bus.emit(type);
      if (e.detail > 0) e.currentTarget.blur();
    };
    E.studyNextBtn?.addEventListener("click", press(EventTypes.STUDY_NEXT));
    E.studyPrevBtn?.addEventListener("click", press(EventTypes.STUDY_PREV));
    E.studyRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.STUDY_RESTART));
  }

  return { build, clear, bind, refit };
}

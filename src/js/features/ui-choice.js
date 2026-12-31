// The screen of Word Choice: the word on top, under it the four translations (buttons).
// After a tap the right translation is green, a wrong tapped one is red; the next word comes by itself (see choice.js).
import { EventTypes } from "../core/event-types.js";

// The size chosen by the buttons of the full screen: a part of the size that is counted for the width of the card
const SCALE_STEP = 1.15;
const FONT_MIN = 14;
const FONT_MAX = 96;

export function createUiChoice(ctx) {
  const { bus, store, elements: E } = ctx;
  let key = null; // the question that is drawn
  let size = 30; // the size of the word of the question
  let auto = 30; // the size without the choice of the person

  // The word: in the window of the page it has its own size by the width of the card; in the full screen the size of the buttons
  function fit() {
    const card = E.choiceCard;
    if (!card || !card.clientWidth) return;
    auto = Math.min(34, Math.max(22, Math.round(card.clientWidth / 11)));
    size = Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(auto * store.getSettings().choiceScale)));
    E.choiceGame?.style.setProperty("--choice-font", `${size}px`);
    E.choiceGame?.style.setProperty("--choice-answer-font", `${Math.max(14, Math.round(size * 0.6))}px`);
    if (E.choiceSizeValue) E.choiceSizeValue.textContent = String(size);
    if (E.choiceSmallerBtn) E.choiceSmallerBtn.disabled = size <= FONT_MIN;
    if (E.choiceLargerBtn) E.choiceLargerBtn.disabled = size >= FONT_MAX;
  }

  function resize(factor) {
    const next = factor > 1 ? Math.max(size + 1, Math.round(size * factor)) : Math.min(size - 1, Math.round(size * factor));
    store.setPreference("choiceScale", next / auto);
    fit();
  }

  function build(choice) {
    if (!choice || !E.choiceAnswers) return clear();
    // Reverse: the shown word is not spoken by hand, the button is idle
    const speakBtn = E.choiceGame?.querySelector("[data-speak]");
    if (speakBtn) {
      speakBtn.classList.toggle("is-idle", Boolean(choice.reverse));
      speakBtn.setAttribute("aria-disabled", String(Boolean(choice.reverse)));
    }
    if (key !== choice.key) {
      key = choice.key;
      E.choiceWord.textContent = choice.word.text;
      E.choiceWord.lang = choice.word.lang || "";
      E.choiceWord.dir = "auto";
      E.choiceWord.dataset.side = choice.word.side || "A";
      const buttons = choice.options.map((option, i) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "tile choice-answer";
        el.dataset.option = i;
        el.dataset.side = option.side || "B";
        el.lang = option.lang || "";
        el.dir = "auto";
        const number = document.createElement("span");
        number.className = "choice-key";
        number.textContent = String(i + 1);
        number.setAttribute("aria-hidden", "true");
        const text = document.createElement("span");
        text.className = "choice-text";
        text.textContent = option.text;
        el.append(number, text);
        return el;
      });
      E.choiceAnswers.replaceChildren(...buttons);
    }
    const answered = choice.chosen !== null;
    E.choiceGame?.classList.toggle("is-answered", answered);
    Array.from(E.choiceAnswers.children).forEach((el, i) => {
      el.classList.toggle("is-ok", answered && i === choice.correct);
      el.classList.toggle("is-error", answered && i === choice.chosen && i !== choice.correct);
      el.disabled = answered;
    });
    // The number of the word in the circle / the number of the words that are in the game (in both orders) (as in Word Cards)
    if (E.choiceCounter) {
      E.choiceCounter.textContent = `${choice.place} / ${choice.left}`;
    }
    // "Show the word": the same switch as in the list of words (on = the word is in the game; the last one that is on stays on)
    E.choiceCard?.classList.toggle("is-excluded", choice.excluded);
    if (E.choiceIncludeCheck) {
      E.choiceIncludeCheck.dataset.index = String(choice.index);
      E.choiceIncludeCheck.checked = !choice.excluded;
      E.choiceIncludeCheck.disabled = false;
    }
    fit();
  }

  function clear() {
    key = null;
    E.choiceAnswers?.replaceChildren();
    if (E.choiceWord) E.choiceWord.textContent = "";
    if (E.choiceCounter) E.choiceCounter.textContent = "";
  }

  function bind() {
    E.choiceIncludeCheck?.addEventListener("change", () => {
      const index = Number(E.choiceIncludeCheck.dataset.index);
      if (Number.isInteger(index)) bus.emit(EventTypes.WORD_TOGGLE, { index, included: E.choiceIncludeCheck.checked });
    });
    E.choiceRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.CHOICE_RESTART));
    E.choiceSmallerBtn?.addEventListener("click", () => resize(1 / SCALE_STEP));
    E.choiceLargerBtn?.addEventListener("click", () => resize(SCALE_STEP));
    if (window.ResizeObserver && E.choiceCard) new ResizeObserver(fit).observe(E.choiceCard);
    new MutationObserver(fit).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    E.choiceAnswers?.addEventListener("click", (e) => {
      const option = e.target.closest(".choice-answer");
      if (option) bus.emit(EventTypes.CHOICE_CHOOSE, { option: Number(option.dataset.option) });
    });
    E.choiceWord?.addEventListener("click", () => {
      if (!E.choiceGame.classList.contains("is-answered")) bus.emit(EventTypes.CHOICE_SAY);
    });
    // After the answer a tap on the field does not wait for the timer
    E.choiceGame?.addEventListener("click", (e) => {
      if (E.choiceGame.classList.contains("is-answered") && !e.target.closest("button, label, input")) bus.emit(EventTypes.CHOICE_NEXT);
    });
  }

  return { build, clear, bind };
}

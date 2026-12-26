// The screen of Word Choice: the word on top, under it the four translations (buttons).
// After a tap the right translation is green, a wrong tapped one is red; the next word comes by itself (see quiz.js).
import { EventTypes } from "../core/event-types.js";

// The size chosen by the buttons of the full screen: a part of the size that is counted for the width of the card
const SCALE_KEY = "VWT-quiz-scale";
const SCALE_STEP = 1.15;
const FONT_MIN = 14;
const FONT_MAX = 96;

export function createUiQuiz(ctx) {
  const { bus, elements: E } = ctx;
  let key = null; // the question that is drawn
  let scale = 1;
  try {
    scale = Number(localStorage.getItem(SCALE_KEY)) || 1;
  } catch (e) {}
  let size = 30; // the size of the word of the question
  let auto = 30; // the size without the choice of the person

  // The word: in the window of the page it has its own size by the width of the card; in the full screen the size of the buttons
  function fit() {
    const card = E.quizCard;
    if (!card || !card.clientWidth) return;
    auto = Math.min(34, Math.max(22, Math.round(card.clientWidth / 11)));
    size = Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(auto * scale)));
    E.quizGame?.style.setProperty("--quiz-font", `${size}px`);
    E.quizGame?.style.setProperty("--quiz-option-font", `${Math.max(14, Math.round(size * 0.6))}px`);
    if (E.quizSizeValue) E.quizSizeValue.textContent = String(size);
    if (E.quizSmallerBtn) E.quizSmallerBtn.disabled = size <= FONT_MIN;
    if (E.quizLargerBtn) E.quizLargerBtn.disabled = size >= FONT_MAX;
  }

  function resize(factor) {
    const next = factor > 1 ? Math.max(size + 1, Math.round(size * factor)) : Math.min(size - 1, Math.round(size * factor));
    scale = next / auto;
    try {
      localStorage.setItem(SCALE_KEY, String(scale));
    } catch (e) {}
    fit();
  }

  function build(quiz) {
    if (!quiz || !E.quizChoices) return clear();
    if (key !== quiz.key) {
      key = quiz.key;
      E.quizWord.textContent = quiz.word.text;
      E.quizWord.lang = quiz.word.lang || "";
      E.quizWord.dir = "auto";
      const buttons = quiz.options.map((option, i) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "tile quiz-option";
        el.dataset.option = i;
        el.dataset.side = "B";
        el.lang = option.lang || "";
        el.dir = "auto";
        const number = document.createElement("span");
        number.className = "quiz-key";
        number.textContent = String(i + 1);
        number.setAttribute("aria-hidden", "true");
        const text = document.createElement("span");
        text.className = "quiz-text";
        text.textContent = option.text;
        el.append(number, text);
        return el;
      });
      E.quizChoices.replaceChildren(...buttons);
    }
    const answered = quiz.chosen !== null;
    E.quizGame?.classList.toggle("is-answered", answered);
    Array.from(E.quizChoices.children).forEach((el, i) => {
      el.classList.toggle("is-ok", answered && i === quiz.correct);
      el.classList.toggle("is-error", answered && i === quiz.chosen && i !== quiz.correct);
      el.disabled = answered;
    });
    // The number of the word in the file, only in the order of the file (as in Word Cards)
    if (E.quizCounter) {
      E.quizCounter.classList.toggle("is-hidden", !quiz.sequential);
      E.quizCounter.textContent = quiz.sequential ? `${quiz.number} / ${quiz.total}` : "";
    }
    // "Show the word": the same switch as in the list of words (on = the word is in the game; the last one that is on stays on)
    E.quizCard?.classList.toggle("is-excluded", quiz.excluded);
    if (E.quizIncludeCheck) {
      E.quizIncludeCheck.dataset.index = String(quiz.index);
      E.quizIncludeCheck.checked = !quiz.excluded;
      E.quizIncludeCheck.disabled = !quiz.excluded && !quiz.canExclude;
    }
    fit();
  }

  function clear() {
    key = null;
    E.quizChoices?.replaceChildren();
    if (E.quizWord) E.quizWord.textContent = "";
    if (E.quizCounter) E.quizCounter.textContent = "";
  }

  function bind() {
    E.quizIncludeCheck?.addEventListener("change", () => {
      const index = Number(E.quizIncludeCheck.dataset.index);
      if (Number.isInteger(index)) bus.emit(EventTypes.WORD_TOGGLE, { index, included: E.quizIncludeCheck.checked });
    });
    E.quizRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.QUIZ_RESTART));
    E.quizSmallerBtn?.addEventListener("click", () => resize(1 / SCALE_STEP));
    E.quizLargerBtn?.addEventListener("click", () => resize(SCALE_STEP));
    if (window.ResizeObserver && E.quizCard) new ResizeObserver(fit).observe(E.quizCard);
    new MutationObserver(fit).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    E.quizChoices?.addEventListener("click", (e) => {
      const option = e.target.closest(".quiz-option");
      if (option) bus.emit(EventTypes.QUIZ_CHOOSE, { option: Number(option.dataset.option) });
    });
    // After the answer a tap on the field does not wait for the timer
    E.quizGame?.addEventListener("click", (e) => {
      if (E.quizGame.classList.contains("is-answered") && !e.target.closest("button, label, input")) bus.emit(EventTypes.QUIZ_NEXT);
    });
  }

  return { build, clear, bind };
}

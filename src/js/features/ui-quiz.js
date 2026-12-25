// The screen of Word Choice: the word on top, under it the four translations (buttons).
// After a tap the right translation is green, a wrong tapped one is red; the next word comes by itself (see quiz.js).
import { EventTypes } from "../core/event-types.js";

export function createUiQuiz(ctx) {
  const { bus, elements: E } = ctx;
  let key = null; // the question that is drawn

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
    if (E.quizCounter) E.quizCounter.textContent = `\u2713 ${quiz.right}  \u2717 ${quiz.wrong}`;
  }

  function clear() {
    key = null;
    E.quizChoices?.replaceChildren();
    if (E.quizWord) E.quizWord.textContent = "";
    if (E.quizCounter) E.quizCounter.textContent = "";
  }

  function bind() {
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

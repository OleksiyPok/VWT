// Texts of the page (by the selected interface language).
import { EventTypes } from "../core/event-types.js";

export function createUiLabels(ctx) {
  const { bus, langLoader, elements, view } = ctx;

  // The texts of the page; then ctx.onLabelsUpdated(texts) (the theme, the menu, the screens and the lists follow)
  function updateUILabels(lang) {
    const texts = langLoader.getTexts(lang);
    if (!texts) return;
    view.texts = texts;
    view.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key && texts[key]) el.textContent = texts[key];
    });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.getAttribute("data-i18n-title");
      if (key && texts[key]) el.title = texts[key];
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key && texts[key]) el.placeholder = texts[key];
    });
    const setText = (el, text) => {
      if (el && text) el.textContent = text;
    };
    setText(elements.helpTitle, texts.helpBtnTitle);
    [
      [elements.helpAppBtn, texts.helpBtnTitle],
      [elements.settingsAppBtn, texts.settingsTitle],
      [elements.settingsAppCloseBtn, texts.closeBtnTitle],
      [elements.helpAppCloseBtn, texts.closeBtnTitle],
      [elements.wordsAppCloseBtn, texts.closeBtnTitle],
      [elements.setsAppCloseBtn, texts.closeBtnTitle],
    ].forEach(([el, text]) => {
      if (!el || !text) return;
      el.title = text;
      el.setAttribute("aria-label", text);
    });
    // The buttons "Previous" and "Next" are arrows: the words are their names for the screen readers and the tooltips
    [
      [elements.studyPrevBtn, texts.studyPrevBtn],
      [elements.studyNextBtn, texts.studyNextBtn],
    ].forEach(([el, text]) => {
      if (!el || !text) return;
      el.title = text;
      el.setAttribute("aria-label", text);
    });
    [
      [elements.studySmallerBtn, texts.fontSmallerBtn],
      [elements.studyLargerBtn, texts.fontLargerBtn],
      [elements.choiceSmallerBtn, texts.fontSmallerBtn],
      [elements.choiceLargerBtn, texts.fontLargerBtn],
    ].forEach(([el, text]) => {
      if (!el || !text) return;
      el.title = text;
      el.setAttribute("aria-label", text);
    });
    elements.studyCard?.setAttribute("aria-label", texts.studyCardLabel || "");
    // The aria-label of the tabs of the games
    elements.gameTabs?.setAttribute("aria-label", texts.gameLabel || "Game");
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    ctx.onLabelsUpdated?.(texts);
    bus.emit(EventTypes.UI_TEXTS_UPDATE, { lang });
  }

  // Shows a window with a message (key = key in the UI texts); `detail` is added after it
  function showAlert(key, detail = "") {
    const text = view.texts[key] || key;
    // `detail` is a text that is added after the message, or values for the {n} places of the message
    alert(typeof detail === "object" && detail ? text.replace(/\{(\w+)\}/g, (m, k) => (k in detail ? detail[k] : m)) : text + (detail || ""));
  }

  // A question with the buttons OK / Cancel: true if the answer is yes
  function confirmAction(key, values = {}) {
    const text = view.texts[key] || key;
    return window.confirm(text.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m)));
  }

  return { updateUILabels, showAlert, confirmAction };
}

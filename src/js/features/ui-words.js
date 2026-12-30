// The word list window: all pairs of the word set, every pair with a switch.
// A pair that is switched off does not take part in the games (random and "as in the file").
import { EventTypes } from "../core/event-types.js";

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiWords(ctx, { languageName }) {
  const { bus, elements: E, view } = ctx;
  let rows = []; // [{ row, input }] in the order of the file

  const isOpen = () => !E.wordsAppModal?.classList.contains("hidden");
  const open = () => E.wordsAppModal?.classList.remove("hidden");
  const close = () => E.wordsAppModal?.classList.add("hidden");

  // The rows are drawn again only for a new word set
  function build() {
    const set = view.set;
    rows = [];
    if (!E.wordsList) return;
    if (!set) {
      E.wordsList.replaceChildren();
      return;
    }
    const cell = (text, lang) => {
      const el = document.createElement("div");
      el.className = "word-cell";
      el.lang = lang;
      el.dir = "auto";
      el.textContent = text;
      return el;
    };
    E.wordsList.replaceChildren(
      ...set.pairs.map(([a, b], index) => {
        const row = document.createElement("div");
        row.className = "word-row";
        const label = document.createElement("label");
        label.className = "word-switch";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.className = "switch";
        input.addEventListener("change", () => bus.emit(EventTypes.WORD_TOGGLE, { index, included: input.checked }));
        label.append(input);
        row.append(cell(a, set.langA), cell(b, set.langB), label);
        rows.push({ row, input });
        return row;
      }),
    );
    sync();
  }

  // The switches, the dimming of the switched off rows and the counter follow the word set
  function sync() {
    const set = view.set;
    if (!set || rows.length !== set.pairs.length) return;
    const off = new Set(set.excluded || []);
    const active = set.pairs.length - off.size;
    const title = view.texts.wordSwitchTitle || "";
    rows.forEach(({ row, input }, i) => {
      const included = !off.has(i);
      input.checked = included;
      // The last pair that is on stays on
      input.disabled = included && active <= 1;
      input.title = title;
      input.setAttribute("aria-label", title);
      row.classList.toggle("is-off", !included);
    });
    if (E.wordsAllBtn) E.wordsAllBtn.disabled = off.size === 0;
    if (E.wordsCount) {
      // The arrow goes from the first column to the second one
      const arrow = document.documentElement.dir === "rtl" ? "\u2190" : "\u2192";
      const count = fill(view.texts.wordsInGame, { n: active, total: set.pairs.length });
      E.wordsCount.textContent = `${languageName(set.langA)} ${arrow} ${languageName(set.langB)} \u00b7 ${count}`;
    }
  }

  function bind() {
    E.wordsAllBtn?.addEventListener("click", () => bus.emit(EventTypes.WORDS_ENABLE_ALL));
    bus.on(EventTypes.SET_LOADED, build);
    bus.on(EventTypes.SET_CLOSED, build);
    bus.on(EventTypes.SET_UPDATED, sync);
  }

  return { isOpen, open, close, sync, bind };
}

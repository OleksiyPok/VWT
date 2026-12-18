// The word list window: all pairs of the dictionary, every pair with a switch.
// A pair that is switched off does not take part in the games (random and "as in the file").
import { EventTypes } from "../core/event-types.js";

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiWords(ctx) {
  const { bus, elements: E, view } = ctx;
  let rows = []; // [{ row, input }] in the order of the file

  const isOpen = () => !E.wordsAppModal?.classList.contains("hidden");
  const open = () => E.wordsAppModal?.classList.remove("hidden");
  const close = () => E.wordsAppModal?.classList.add("hidden");

  // The rows are drawn again only for a new dictionary
  function build() {
    const dict = view.dict;
    rows = [];
    if (!E.wordsList) return;
    if (!dict) {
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
      ...dict.pairs.map(([a, b], index) => {
        const row = document.createElement("div");
        row.className = "word-row";
        const label = document.createElement("label");
        label.className = "word-switch";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.className = "switch";
        input.addEventListener("change", () => bus.emit(EventTypes.WORD_TOGGLE, { index, included: input.checked }));
        label.append(input);
        row.append(cell(a, dict.langA), cell(b, dict.langB), label);
        rows.push({ row, input });
        return row;
      }),
    );
    sync();
  }

  // The switches, the dimming of the switched off rows and the counter follow the dictionary
  function sync() {
    const dict = view.dict;
    if (!dict || rows.length !== dict.pairs.length) return;
    const off = new Set(dict.excluded || []);
    const active = dict.pairs.length - off.size;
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
    if (E.wordsCount) E.wordsCount.textContent = fill(view.texts.wordsInGame, { n: active, total: dict.pairs.length });
  }

  function bind() {
    bus.on(EventTypes.DICT_LOADED, build);
    bus.on(EventTypes.DICT_UPDATED, sync);
  }

  return { isOpen, open, close, sync, bind };
}

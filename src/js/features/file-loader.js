// Choosing and reading of the file with the words.
import { parseDictionary } from "../core/dictionary.js";
import { EventTypes } from "../core/event-types.js";

export function createFileLoader({ bus, ui }) {
  let hasDictionary = false;

  async function onFile(file) {
    if (!file) return;
    let text;
    try {
      text = await file.text();
    } catch (e) {
      bus.emit(EventTypes.DICT_ERROR, { key: "fileReadError" });
      return;
    }
    bus.emit(EventTypes.FILE_READ, { name: file.name, text });
  }

  // A file that cannot be used never replaces the dictionary; a good one replaces it only after the answer "yes"
  bus.on(EventTypes.FILE_READ, ({ name, text }) => {
    const parsed = parseDictionary(text, name);
    if (!parsed.ok) {
      bus.emit(EventTypes.DICT_ERROR, { key: parsed.key });
      return;
    }
    if (hasDictionary && !ui.confirm("replaceDictionaryConfirm")) return;
    bus.emit(EventTypes.DICT_LOAD, { dict: parsed.dict });
  });

  bus.on(EventTypes.DICT_LOADED, () => {
    hasDictionary = true;
  });

  bus.on(EventTypes.DICT_ERROR, ({ key }) => ui.showAlert(key));

  function init() {
    const input = ui.elements.fileInput;
    ui.elements.loadFileBtn?.addEventListener("click", () => input?.click());
    ui.elements.dictBlock?.addEventListener("dragover", (e) => e.preventDefault());
    ui.elements.dictBlock?.addEventListener("drop", (e) => {
      e.preventDefault();
      onFile(e.dataTransfer?.files?.[0]);
    });
    input?.addEventListener("change", () => {
      onFile(input.files?.[0]);
      // The same file can be chosen again
      input.value = "";
    });
  }

  return { init };
}

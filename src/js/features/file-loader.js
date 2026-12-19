// Choosing and reading of the file with the words.
import { MAX_SET_BYTES } from "../core/config.js";
import { parseWordSet } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";

export function createFileLoader({ bus, store, ui }) {
  async function onFile(file) {
    if (!file) return;
    // A file far over the limit is not even read
    if (file.size > MAX_SET_BYTES) {
      bus.emit(EventTypes.SET_ERROR, { key: "fileTooLarge", params: { kb: Math.round(MAX_SET_BYTES / 1024) } });
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch (e) {
      bus.emit(EventTypes.SET_ERROR, { key: "fileReadError" });
      return;
    }
    bus.emit(EventTypes.FILE_READ, { name: file.name, text });
  }

  // A file that cannot be used is not kept; a good one becomes the current set and goes to the history
  bus.on(EventTypes.FILE_READ, ({ name, text }) => {
    const maxPairs = Number(store.getSettings().maxPairs) || 50;
    const parsed = parseWordSet(text, name, { maxBytes: MAX_SET_BYTES, maxPairs });
    if (!parsed.ok) {
      bus.emit(EventTypes.SET_ERROR, { key: parsed.key, params: parsed.params });
      return;
    }
    bus.emit(EventTypes.SET_LOAD, { set: parsed.set });
  });

  bus.on(EventTypes.SET_ERROR, ({ key, params }) => ui.showAlert(key, params));

  function init() {
    const input = ui.elements.fileInput;
    ui.elements.loadFileBtn?.addEventListener("click", () => input?.click());
    ui.elements.setBlock?.addEventListener("dragover", (e) => e.preventDefault());
    ui.elements.setBlock?.addEventListener("drop", (e) => {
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

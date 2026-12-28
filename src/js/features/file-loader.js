// Choosing and reading of the files with the words: one file (it opens), many files, a folder or a ZIP (they are added to the library).
import { MAX_SET_BYTES } from "../core/config.js";
import { parseWordSet } from "../core/wordset.js";
import { readZip, writeZip } from "../core/zip.js";
import { EventTypes } from "../core/event-types.js";

const MAX_ZIP_BYTES = 8 * 1024 * 1024;
const isWords = (name) => /\.(txt|csv|tsv)$/i.test(name) && !/(^|\/)(SOURCES|README|LICENSE)\.[^/]*$/i.test(name);
const isZip = (name) => /\.zip$/i.test(name);

export function createFileLoader({ bus, store, ui }) {
  const limits = () => ({ maxBytes: MAX_SET_BYTES, maxPairs: Number(store.getSettings().maxPairs) || 50 });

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
    const parsed = parseWordSet(text, name, limits());
    if (!parsed.ok) {
      bus.emit(EventTypes.SET_ERROR, { key: parsed.key, params: parsed.params });
      return;
    }
    bus.emit(EventTypes.SET_LOAD, { set: parsed.set });
  });

  bus.on(EventTypes.SET_ERROR, ({ key, params }) => ui.showAlert(key, params));
  // Export: one set is a text file, many sets are one ZIP (the folders of the library are the folders of the ZIP)
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  bus.on(EventTypes.SETS_EXPORT_READY, ({ files }) => {
    if (files.length === 1) download(new Blob([files[0].text], { type: "text/plain;charset=utf-8" }), files[0].path.split("/").pop());
    else download(new Blob([writeZip(files.map((f) => ({ name: f.path, text: f.text })))], { type: "application/zip" }), "VWT-sets.zip");
  });

  // The files that were chosen -> [{ path, text|bytes }]: the path has the folders of the file (the folder that was chosen is not counted)
  async function collect(files, fromFolder) {
    const found = [];
    let bad = 0;
    const badNames = [];
    for (const file of files) {
      try {
        if (isZip(file.name)) {
          if (file.size > MAX_ZIP_BYTES) throw new Error("zip too large");
          for (const entry of await readZip(await file.arrayBuffer(), { maxBytes: MAX_ZIP_BYTES })) {
            if (isWords(entry.name)) found.push({ path: entry.name, size: entry.bytes.length, text: new TextDecoder("utf-8").decode(entry.bytes) });
          }
        } else {
          const rel = fromFolder ? String(file.webkitRelativePath || file.name).split("/").slice(1).join("/") : file.name;
          if (!isWords(rel)) continue;
          if (file.size > MAX_SET_BYTES) {
            bad++;
            badNames.push(rel);
            continue;
          }
          found.push({ path: rel, size: file.size, text: await file.text() });
        }
      } catch (e) {
        bad++;
        badNames.push(file.name);
      }
    }
    return { found, bad, badNames };
  }

  async function onMany(files, fromFolder = false) {
    const list = [...files];
    if (!list.length) return;
    // One plain file: it opens at once, as before
    if (list.length === 1 && !fromFolder && !isZip(list[0].name)) return onFile(list[0]);
    const { found, bad: unreadable, badNames } = await collect(list, fromFolder);
    const sets = [];
    let bad = unreadable;
    for (const f of found) {
      const parts = f.path.split("/");
      const parsed = parseWordSet(f.text, parts[parts.length - 1], limits());
      if (!parsed.ok) {
        bad++;
        badNames.push(f.path);
        continue;
      }
      sets.push({ ...parsed.set, dirs: parts.slice(0, -1) });
    }
    bus.emit(EventTypes.SET_IMPORT_PREVIEW, { sets, bad, badNames });
  }

  function init() {
    const E = ui.elements;
    E.loadFileBtn?.addEventListener("click", () => E.fileInput?.click());
    E.loadFolderBtn?.addEventListener("click", () => E.folderInput?.click());
    E.setBlock?.addEventListener("dragover", (e) => e.preventDefault());
    E.setBlock?.addEventListener("drop", (e) => {
      e.preventDefault();
      onMany(e.dataTransfer?.files || []);
    });
    E.fileInput?.addEventListener("change", () => {
      onMany(E.fileInput.files);
      // The same file can be chosen again
      E.fileInput.value = "";
    });
    E.folderInput?.addEventListener("change", () => {
      onMany(E.folderInput.files, true);
      E.folderInput.value = "";
    });
  }

  return { init };
}

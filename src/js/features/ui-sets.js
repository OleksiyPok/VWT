// The window "Sets": the library of the word sets.
//
// The sets are in folders (a folder is a list of names: language / level / topic). The window shows one folder at a time:
// the folders of it, then its sets; a click on a folder goes into it, the path above ("breadcrumbs") goes back.
// A search shows the sets of all folders in one list. Every row has a menu button (open, move, rename, delete).
// Managing: checkboxes, "Move selected", "Delete selected", "Restore" (the deleted sets of the folder).
// One bottom sheet (#setsSheet) does the menus, "Move to", the names of folders and sets.
// "Back" (in the header) goes up one step: close the sheet, leave the search, go to the folder above, then close the window.
import { EventTypes } from "../core/event-types.js";
import { MAX_FOLDER_DEPTH, cleanFolderName, folderKey, isInside } from "../core/wordset.js";

// The memory of the browser (localStorage) is common for all pages of one address and is about 5 million characters.
// The browser does not tell the real limit, so it is an estimate; the size is counted in characters (about 1 byte each for Latin text).
const STORAGE_LIMIT = 5 * 1024 * 1024;
const sizeText = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function storageUsage() {
  try {
    let all = 0;
    let own = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const size = key.length + (localStorage.getItem(key) || "").length;
      all += size;
      if (key.startsWith("VWT-")) own += size;
    }
    return { all, own };
  } catch (e) {
    return null;
  }
}

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));
// The list "Recent": the sets that were opened last (only the names, one tap opens)
const RECENT_LIMIT = 10;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function createUiSets(ctx, { languageName, onManage }) {
  const { bus, elements: E, view } = ctx;
  let list = { items: [], folders: [], currentId: null, restorable: 0 };
  let selected = new Set();
  let path = []; // the folder that is shown
  let query = "";
  let tab = "library"; // "library" | "recent"
  let sheet = null; // { type: "set" | "folder" | "move" | "name", ... }

  const isOpen = () => !E.setsAppModal?.classList.contains("hidden");
  const open = () => E.setsAppModal?.classList.remove("hidden");
  const close = () => {
    E.setsAppModal?.classList.add("hidden");
    selected = new Set();
    path = [];
    query = "";
    sheet = null;
    if (E.setsSearch) E.setsSearch.value = "";
    render();
  };

  const t = () => view.texts;
  // The first name of a folder is the learned language: it is shown by the name of the language
  const folderLabel = (name, depth) => (depth === 0 && /^[a-z]{2,3}$/.test(name) ? languageName(name) : name);
  const pathLabel = (folder) => folder.map((n, i) => folderLabel(n, i)).join(" \u203A ");
  const sameFolder = (a, b) => folderKey(a) === folderKey(b);

  const dateText = (ms) => {
    try {
      return new Date(ms).toLocaleDateString(view.lang || undefined, { day: "numeric", month: "short", year: "numeric" });
    } catch (e) {
      return new Date(ms).toLocaleDateString();
    }
  };

  // Deletes with a question when something is lost (records, switched-off words)
  function remove(ids) {
    if (!ids.length) return;
    const lost = list.items.filter((x) => ids.includes(x.id) && x.hasProgress).length;
    if (lost && !ctx.confirmAction("setsDeleteConfirm", { n: ids.length })) return;
    bus.emit(EventTypes.SET_REMOVE_MANY, { ids });
  }

  const setsIn = (folder) => list.items.filter((x) => isInside(x.folder, folder));
  const learnedText = (sets) => {
    const total = sets.reduce((n, x) => n + x.pairs, 0);
    const learned = sets.reduce((n, x) => n + x.learned, 0);
    return fill(t().setLearnedText, { a: learned, b: total });
  };

  // What the list shows: [{ kind: "folder", folder } | { kind: "set", item }]
  function entries() {
    const q = query.trim().toLowerCase();
    if (q) {
      return list.items
        .filter((x) => x.name.toLowerCase().includes(q) || pathLabel(x.folder).toLowerCase().includes(q))
        .sort((a, b) => collator.compare(a.name, b.name))
        .map((item) => ({ kind: "set", item }));
    }
    const sub = new Map();
    list.folders.forEach((f) => {
      if (f.length === path.length + 1 && isInside(f, path)) sub.set(folderKey(f), f);
    });
    const folders = [...sub.values()].sort((a, b) => collator.compare(folderLabel(a[a.length - 1], a.length - 1), folderLabel(b[b.length - 1], b.length - 1)));
    const here = list.items.filter((x) => sameFolder(x.folder, path)).sort((a, b) => collator.compare(a.name, b.name));
    return [...folders.map((folder) => ({ kind: "folder", folder })), ...here.map((item) => ({ kind: "set", item }))];
  }

  const menuButton = (label, handler) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "row-menu-btn";
    btn.textContent = "\u22EF";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.addEventListener("click", handler);
    return btn;
  };

  // A row: [check] name ........ count [menu]; the details are in the tooltip (and the path when a search shows many folders)
  function row({ name, prefix, count, title, sub, current, selectedRow, folder, onOpen, menu, pick }) {
    const el = document.createElement("div");
    el.className = "set-row" + (folder ? " folder-row" : "") + (current ? " is-current" : "") + (selectedRow ? " is-selected" : "");
    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "set-open";
    openBtn.title = title || name;
    const main = document.createElement("span");
    main.className = "set-row-main";
    const nameEl = document.createElement("span");
    nameEl.className = "set-row-name";
    // The part of the name that is the same in the whole folder (the topic) is pale: the end of the name stands out
    if (prefix) {
      nameEl.append(Object.assign(document.createElement("span"), { className: "set-row-prefix", textContent: prefix }), name.slice(prefix.length));
    } else nameEl.textContent = name;
    main.append(nameEl);
    if (sub) {
      const subEl = document.createElement("span");
      subEl.className = "set-row-sub";
      subEl.textContent = sub;
      main.append(subEl);
    }
    const countEl = document.createElement("span");
    countEl.className = "set-count";
    countEl.textContent = count;
    openBtn.append(main, countEl);
    openBtn.addEventListener("click", onOpen);
    el.append(...[pick, openBtn, menu].filter(Boolean));
    return el;
  }

  function folderRow(folder) {
    const inside = setsIn(folder);
    const label = folderLabel(folder[folder.length - 1], folder.length - 1);
    const el = row({
      name: label,
      count: inside.length ? String(inside.length) : "",
      title: inside.length ? `${label} \u00B7 ${fill(t().folderSetsText, { n: inside.length })} \u00B7 ${learnedText(inside)}` : `${label} \u00B7 ${t().folderEmptyText}`,
      folder: true,
      onOpen: () => goTo(folder),
      menu: menuButton(t().rowMenuTitle, () => openSheet({ type: "folder", folder })),
    });
    return el;
  }

  function setRow(item) {
    const tip = [`${languageName(item.langA)} \u21C4 ${languageName(item.langB)}`, fill(t().pairsCountText, { n: item.pairs })];
    if (item.learned) tip.push(fill(t().setLearnedText, { a: item.learned, b: item.pairs }));
    if (item.lastUsed) tip.push(dateText(item.lastUsed));
    const pick = document.createElement("label");
    pick.className = "set-pick";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "set-check";
    check.checked = selected.has(item.id);
    check.setAttribute("aria-label", item.name);
    check.addEventListener("change", () => {
      if (check.checked) selected.add(item.id);
      else selected.delete(item.id);
      render();
    });
    pick.append(check);
    const topic = item.folder.length ? item.folder[item.folder.length - 1] : "";
    const prefix = !query.trim() && topic && item.name.length > topic.length + 1 && item.name.toLowerCase().startsWith(`${topic.toLowerCase()} `) ? item.name.slice(0, topic.length + 1) : "";
    const el = row({
      name: item.name,
      prefix,
      count: String(item.pairs),
      title: `${item.name} \u00B7 ${tip.join(" \u00B7 ")}`,
      sub: query.trim() ? pathLabel(item.folder) || t().libraryRoot : "",
      current: item.id === list.currentId,
      selectedRow: selected.has(item.id),
      onOpen: () => bus.emit(EventTypes.SET_OPEN, { id: item.id }),
      menu: menuButton(t().rowMenuTitle, () => openSheet({ type: "set", item })),
      pick,
    });
    el.querySelector(".set-open").dataset.id = item.id;
    if (item.learned) {
      const bar = document.createElement("span");
      bar.className = "set-progress";
      const fillBar = document.createElement("span");
      fillBar.style.width = `${Math.min(100, Math.round((item.learned / item.pairs) * 100))}%`;
      bar.append(fillBar);
      el.append(bar);
    }
    return el;
  }

  function renderCrumbs() {
    const nav = E.setsCrumbs;
    if (!nav) return;
    const show = !query.trim() && path.length > 0;
    nav.classList.toggle("is-hidden", !show);
    if (!show) return;
    const crumb = (label, folder, last) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "crumb" + (last ? " is-last" : "");
      btn.textContent = label;
      if (!last) btn.addEventListener("click", () => goTo(folder));
      return btn;
    };
    const parts = [crumb(t().libraryRoot, [], false)];
    path.forEach((name, i) => parts.push(crumb(folderLabel(name, i), path.slice(0, i + 1), i === path.length - 1)));
    nav.replaceChildren(...parts.flatMap((p, i) => (i ? [Object.assign(document.createElement("span"), { className: "crumb-sep", textContent: "\u203A" }), p] : [p])));
  }

  function render() {
    if (!E.setsList) return;
    const { items, restorable } = list;
    // A folder that is gone (deleted, renamed): the window goes up to the nearest one that exists
    while (path.length && !list.folders.some((f) => sameFolder(f, path))) path = path.slice(0, -1);
    selected = new Set([...selected].filter((id) => items.some((x) => x.id === id)));
    const recent = tab === "recent" && items.length > 0;
    E.setsTabs?.classList.toggle("is-hidden", !items.length);
    E.setsTabLibrary?.classList.toggle("is-active", !recent);
    E.setsTabRecent?.classList.toggle("is-active", recent);
    E.setsAddRow?.classList.toggle("is-hidden", recent);
    if (recent) {
      renderRecent();
      return;
    }
    const rows = entries();
    const shownSets = rows.filter((r) => r.kind === "set").map((r) => r.item);
    E.setsEmpty?.classList.toggle("is-hidden", items.length > 0);
    E.setsRestoreBtn?.classList.toggle("is-hidden", !restorable);
    E.setsExportAllBtn?.classList.toggle("is-hidden", !items.length);
    E.setsBar?.classList.toggle("is-hidden", !shownSets.length);
    E.setsSearch?.classList.toggle("is-hidden", !items.length);
    E.setsNewFolderBtn?.classList.toggle("is-hidden", !!query.trim());
    renderCrumbs();
    const usage = storageUsage();
    E.setsStorage?.classList.toggle("is-hidden", !usage);
    if (usage && E.setsStorage) {
      const percent = ((usage.all / STORAGE_LIMIT) * 100).toFixed(1);
      E.setsStorage.textContent = fill(t().storageUsage, { own: sizeText(usage.own), all: sizeText(usage.all), limit: sizeText(STORAGE_LIMIT), percent });
    }
    if (E.setsRestoreBtn) E.setsRestoreBtn.textContent = fill(t().setsRestoreBtn, { n: restorable });
    if (E.setsDeleteBtn) {
      E.setsDeleteBtn.textContent = fill(t().setsDeleteSelected, { n: selected.size });
      E.setsDeleteBtn.disabled = selected.size === 0;
    }
    if (E.setsExportBtn) {
      E.setsExportBtn.textContent = fill(t().setsExportSelected, { n: selected.size });
      E.setsExportBtn.disabled = selected.size === 0;
    }
    if (E.setsMoveBtn) {
      E.setsMoveBtn.textContent = fill(t().setsMoveSelected, { n: selected.size });
      E.setsMoveBtn.disabled = selected.size === 0;
    }
    if (E.setsSelectAllCheck) {
      const inView = shownSets.filter((x) => selected.has(x.id)).length;
      E.setsSelectAllCheck.checked = shownSets.length > 0 && inView === shownSets.length;
      E.setsSelectAllCheck.indeterminate = inView > 0 && inView < shownSets.length;
    }
    E.setsList.classList.remove("recent-list");
    const nodes = rows.map((r) => (r.kind === "folder" ? folderRow(r.folder) : setRow(r.item)));
    if (!nodes.length && items.length) {
      const empty = document.createElement("p");
      empty.className = "hint-text";
      empty.textContent = query.trim() ? t().libraryNoResults : t().folderEmptyText;
      nodes.push(empty);
    }
    E.setsList.replaceChildren(...nodes);
    renderSheet();
  }

  // "Recent": the newest first; only what was opened (a set that was only imported is not here)
  function renderRecent() {
    E.setsSearch?.classList.add("is-hidden");
    E.setsCrumbs?.classList.add("is-hidden");
    E.setsBar?.classList.add("is-hidden");
    E.setsStorage?.classList.add("is-hidden");
    const recent = list.items
      .filter((x) => x.lastUsed > 0)
      .sort((a, b) => b.lastUsed - a.lastUsed)
      .slice(0, RECENT_LIMIT);
    const nodes = recent.map((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "recent-row" + (item.id === list.currentId ? " is-current" : "");
      btn.dataset.id = item.id;
      btn.title = item.folder.length ? pathLabel(item.folder) : t().libraryRoot;
      const name = Object.assign(document.createElement("span"), { className: "recent-name", textContent: item.name });
      const date = Object.assign(document.createElement("span"), { className: "recent-date", textContent: dateText(item.lastUsed) });
      btn.append(name, date);
      btn.addEventListener("click", () => bus.emit(EventTypes.SET_OPEN, { id: item.id }));
      return btn;
    });
    if (!nodes.length) nodes.push(Object.assign(document.createElement("p"), { className: "hint-text", textContent: t().recentEmpty }));
    E.setsList.replaceChildren(...nodes);
    E.setsList.classList.add("recent-list");
    renderSheet();
  }

  function goTo(folder) {
    path = [...folder];
    query = "";
    if (E.setsSearch) E.setsSearch.value = "";
    if (path.length) onManage?.();
    render();
  }

  // ---- The sheet ----
  // The sheet is one step "deeper" for the Back button; it is closed with dismiss() (that is the same as Back)
  function openSheet(next) {
    onManage?.();
    show(next);
  }
  function show(next) {
    sheet = next;
    if (next.type === "paste") {
      E.setsSheetInput.value = "";
      E.setsSheetText.value = next.edit ? next.edit.text : "";
    }
    if (next.type === "name") {
      const { mode } = next;
      const last = next.folder?.length ? next.folder[next.folder.length - 1] : "";
      E.setsSheetInput.value = mode === "setName" ? next.item.name : mode === "folderName" ? folderLabel(last, next.folder.length - 1) : "";
    }
    renderSheet();
    if (next.type === "name") E.setsSheetInput.focus();
    if (next.type === "paste") E.setsSheetText.focus();
  }

  const sheetBtn = (label, handler, cls = "") => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `lib-btn ${cls}`.trim();
    btn.textContent = label;
    btn.addEventListener("click", handler);
    return btn;
  };

  let onDismiss = null;
  const dismiss = () => onDismiss?.();
  const folderName = (f) => folderLabel(f[f.length - 1], f.length - 1);
  const subfolders = (at) =>
    list.folders.filter((f) => f.length === at.length + 1 && isInside(f, at)).sort((a, b) => collator.compare(folderName(a), folderName(b)));

  function renderSheet() {
    const box = E.setsSheet;
    if (!box) return;
    box.classList.toggle("is-hidden", !sheet);
    if (!sheet) return;
    const actions = [];
    const rows = [];
    const input = E.setsSheetInput;
    input.classList.toggle("is-hidden", sheet.type !== "name" && !(sheet.type === "paste" && !sheet.edit));
    E.setsSheetText?.classList.toggle("is-hidden", sheet.type !== "paste");
    E.setsSheetPath.textContent = "";
    if (sheet.type === "set") {
      const item = sheet.item;
      E.setsSheetTitle.textContent = item.name;
      rows.push(
        sheetBtn(t().menuOpen, () => bus.emit(EventTypes.SET_OPEN, { id: item.id })),
        sheetBtn(t().menuEdit, () => bus.emit(EventTypes.SET_EDIT_REQUEST, { id: item.id })),
        sheetBtn(t().menuMove, () => show({ type: "move", ids: [item.id], at: [...item.folder] })),
        sheetBtn(t().menuRename, () => show({ type: "name", mode: "setName", item })),
        sheetBtn(t().menuExport, () => {
          dismiss();
          bus.emit(EventTypes.SETS_EXPORT, { ids: [item.id] });
        }),
        sheetBtn(t().menuDelete, () => {
          dismiss();
          remove([item.id]);
        }),
      );
    } else if (sheet.type === "folder") {
      const folder = sheet.folder;
      E.setsSheetTitle.textContent = folderName(folder);
      rows.push(
        sheetBtn(t().menuOpen, () => {
          dismiss();
          goTo(folder);
        }),
        sheetBtn(t().menuRename, () => show({ type: "name", mode: "folderName", folder })),
        sheetBtn(t().menuExport, () => {
          dismiss();
          bus.emit(EventTypes.SETS_EXPORT, { ids: setsIn(folder).map((x) => x.id) });
        }),
        sheetBtn(t().menuDelete, () => {
          dismiss();
          if (ctx.confirmAction("folderDeleteConfirm", { name: folderName(folder) })) bus.emit(EventTypes.FOLDER_DELETE, { folder });
        }),
      );
    } else if (sheet.type === "paste") {
      E.setsSheetTitle.textContent = sheet.edit ? sheet.edit.name : t().pasteBtn;
      input.onkeydown = null;
      const edit = sheet.edit;
      // The file reader checks the text and opens the set; if the text is wrong the message comes and the sheet stays
      actions.push(
        sheetBtn(
          edit ? t().editSave : t().pasteCreate,
          () => {
            const text = E.setsSheetText.value;
            if (!text.trim()) return;
            if (edit) {
              bus.emit(EventTypes.SET_EDIT, { id: edit.id, text });
              return;
            }
            const name = E.setsSheetInput.value.trim() || t().pasteDefaultName;
            bus.emit(EventTypes.FILE_READ, { name: `${name}.txt`, text });
          },
          "is-primary",
        ),
      );
    } else if (sheet.type === "import") {
      const info = sheet.info;
      const fresh = info.items.filter((x) => x.kind !== "same");
      const replaced = fresh.filter((x) => x.kind === "update").length;
      const same = info.items.length - fresh.length;
      E.setsSheetTitle.textContent = t().importTitle;
      E.setsSheetPath.textContent = fill(t().importSummary, { added: fresh.length - replaced, upd: replaced, same, bad: info.bad });
      fresh.slice(0, 200).forEach((x) => {
        const row = document.createElement("div");
        row.className = "import-row";
        row.textContent = `${x.folder.length ? pathLabel(x.folder) + " \u203A " : ""}${x.name}${x.kind === "update" ? ` \u21BB ${t().importReplaces}` : ""}`;
        rows.push(row);
      });
      if (fresh.length > 200) rows.push(Object.assign(document.createElement("div"), { className: "import-row", textContent: `\u2026 +${fresh.length - 200}` }));
      if (info.badNames.length) {
        const shown = info.badNames.slice(0, 5).join(", ") + (info.badNames.length > 5 ? ", \u2026" : "");
        rows.push(Object.assign(document.createElement("div"), { className: "import-row is-muted", textContent: fill(t().importSkipped, { names: shown }) }));
      }
      if (fresh.length) {
        actions.push(
          sheetBtn(
            fill(t().importBtn, { n: fresh.length }),
            () => {
              bus.emit(EventTypes.SET_IMPORT);
              dismiss();
            },
            "is-primary",
          ),
        );
      }
    } else if (sheet.type === "move") {
      const move = sheet;
      E.setsSheetTitle.textContent = t().moveTitle;
      E.setsSheetPath.textContent = move.at.length ? pathLabel(move.at) : t().libraryRoot;
      if (move.at.length) rows.push(sheetBtn("\u2039 " + t().setsBackBtn, () => show({ ...move, at: move.at.slice(0, -1) }), "sheet-up"));
      subfolders(move.at).forEach((f) => rows.push(sheetBtn(folderName(f) + " \u203A", () => show({ ...move, at: f }), "sheet-folder")));
      actions.push(
        sheetBtn(
          t().sheetMoveHere,
          () => {
            bus.emit(EventTypes.SET_MOVE, { ids: move.ids, folder: move.at });
            selected = new Set();
            dismiss();
          },
          "is-primary",
        ),
      );
      if (move.at.length < MAX_FOLDER_DEPTH) actions.push(sheetBtn(t().setsNewFolderBtn, () => show({ type: "name", mode: "moveFolder", move })));
    } else if (sheet.type === "name") {
      const { mode } = sheet;
      E.setsSheetTitle.textContent = mode === "setName" || mode === "folderName" ? t().menuRename : t().setsNewFolderBtn;
      const submit = () => {
        const value = input.value.trim();
        if (!value) return;
        if (mode === "setName") bus.emit(EventTypes.SET_RENAME, { id: sheet.item.id, name: value });
        else if (mode === "folderName") bus.emit(EventTypes.FOLDER_RENAME, { folder: sheet.folder, name: value });
        else if (mode === "newFolder") bus.emit(EventTypes.FOLDER_CREATE, { folder: [...path, cleanFolderName(value)] });
        else if (mode === "moveFolder") {
          // The new folder is made inside the folder that is shown in the sheet and the sheet goes into it
          const folder = [...sheet.move.at, cleanFolderName(value)];
          bus.emit(EventTypes.FOLDER_CREATE, { folder });
          show({ ...sheet.move, at: folder });
          return;
        }
        dismiss();
      };
      input.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      };
      actions.push(sheetBtn(t().sheetOk, submit, "is-primary"));
    }
    E.setsSheetList.replaceChildren(...rows);
    E.setsSheetActions.replaceChildren(...actions, sheetBtn(t().sheetCancel, () => dismiss()));
  }

  const canBack = () => !!sheet || path.length > 0 || !!query.trim();

  // One step up. false - there is nowhere to go back (the window is closed instead)
  function back() {
    if (!canBack()) return false;
    if (sheet) {
      sheet = sheet.type === "name" && sheet.mode === "moveFolder" ? sheet.move : null;
    } else if (query.trim()) {
      query = "";
      if (E.setsSearch) E.setsSearch.value = "";
    } else path = path.slice(0, -1);
    render();
    // Still deeper: the next step of "Back" must come to this view again
    if (canBack()) onManage?.();
    return true;
  }

  function bind(handlers = {}) {
    onDismiss = handlers.dismiss || (() => back());
    bus.on(EventTypes.SETS_CHANGED, (next) => {
      list = { restorable: 0, folders: [], ...next };
      render();
    });
    // A set was opened (or a file loaded): the window is not needed any more
    // The new text was accepted: the sheet is not needed any more
    bus.on(EventTypes.SET_EDITED, () => sheet?.edit && dismiss());
    // The text of a set for editing
    bus.on(EventTypes.SET_EDIT_TEXT, ({ id, text }) => {
      const item = list.items.find((x) => x.id === id);
      if (item && isOpen()) show({ type: "paste", edit: { id, text, name: item.name } });
    });
    // Files were read: the window "Sets" shows what will be added and asks
    bus.on(EventTypes.IMPORT_PREVIEW, (info) => {
      if (!isOpen()) bus.emit(EventTypes.UI_SETS_MODAL_OPEN);
      openSheet({ type: "import", info });
    });
    bus.on(EventTypes.SET_LOADED, ({ restored }) => {
      if (!restored && isOpen()) bus.emit(EventTypes.UI_SETS_MODAL_CLOSE);
    });
    E.setsSelectAllCheck?.addEventListener("change", () => {
      const ids = entries().filter((r) => r.kind === "set").map((r) => r.item.id);
      selected = E.setsSelectAllCheck.checked ? new Set([...selected, ...ids]) : new Set([...selected].filter((id) => !ids.includes(id)));
      render();
    });
    E.setsDeleteBtn?.addEventListener("click", () => remove([...selected]));
    E.setsExportAllBtn?.addEventListener("click", () => list.items.length && bus.emit(EventTypes.SETS_EXPORT, { ids: list.items.map((x) => x.id) }));
    E.setsExportBtn?.addEventListener("click", () => selected.size && bus.emit(EventTypes.SETS_EXPORT, { ids: [...selected] }));
    E.setsMoveBtn?.addEventListener("click", () => selected.size && openSheet({ type: "move", ids: [...selected], at: [...path] }));
    E.setsRestoreBtn?.addEventListener("click", () => bus.emit(EventTypes.SETS_RESTORE));
    E.setsNewFolderBtn?.addEventListener("click", () => {
      if (path.length >= MAX_FOLDER_DEPTH) return;
      openSheet({ type: "name", mode: "newFolder" });
    });
    const setTab = (next) => {
      tab = next;
      render();
    };
    E.setsTabLibrary?.addEventListener("click", () => setTab("library"));
    E.setsTabRecent?.addEventListener("click", () => setTab("recent"));
    E.setsPasteBtn?.addEventListener("click", () => openSheet({ type: "paste" }));
    E.setsSearch?.addEventListener("input", () => {
      const was = !!query.trim();
      query = E.setsSearch.value;
      if (!was && query.trim()) onManage?.();
      render();
    });
    E.setsSheet?.addEventListener("click", (e) => {
      if (e.target === E.setsSheet) dismiss();
    });
  }

  return { isOpen, open, close, canBack, back, render, bind };
}

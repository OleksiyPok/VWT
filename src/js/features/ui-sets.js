// The window "Sets" has two views of one list of the word sets (the last used one first).
// Choosing: a click on a set opens it. The button "Manage" switches to managing.
// Managing: checkboxes, "Delete selected", "Load file", "Restore" (the deleted sets of the folder), "Back".
// Without sets only managing is possible (there is nothing to choose).
import { EventTypes } from "../core/event-types.js";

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

export function createUiSets(ctx, { languageName }) {
  const { bus, elements: E, view } = ctx;
  let list = { items: [], currentId: null, restorable: 0 };
  let selected = new Set();
  let managing = false;

  const isOpen = () => !E.setsAppModal?.classList.contains("hidden");
  const open = () => E.setsAppModal?.classList.remove("hidden");
  const close = () => {
    E.setsAppModal?.classList.add("hidden");
    managing = false;
    selected = new Set();
    render();
  };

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

  function render() {
    if (!E.setsList) return;
    const t = view.texts;
    const { items, currentId, restorable } = list;
    selected = new Set([...selected].filter((id) => items.some((x) => x.id === id)));
    // Without sets there is nothing to choose: only managing (load a file, restore) makes sense
    const manage = managing || !items.length;
    if (!manage) selected = new Set();
    E.setsEmpty?.classList.toggle("is-hidden", items.length > 0);
    E.setsViewTools?.classList.toggle("is-hidden", manage);
    E.setsManageTools?.classList.toggle("is-hidden", !manage);
    E.setsBackBtn?.classList.toggle("is-hidden", !items.length);
    E.setsRestoreBtn?.classList.toggle("is-hidden", !restorable);
    E.setsBar?.classList.toggle("is-hidden", !manage || !items.length);
    const usage = manage ? storageUsage() : null;
    E.setsStorage?.classList.toggle("is-hidden", !usage);
    if (usage && E.setsStorage) {
      const percent = ((usage.all / STORAGE_LIMIT) * 100).toFixed(1);
      E.setsStorage.textContent = fill(t.storageUsage, { own: sizeText(usage.own), all: sizeText(usage.all), limit: sizeText(STORAGE_LIMIT), percent });
    }
    if (E.setsRestoreBtn) E.setsRestoreBtn.textContent = fill(t.setsRestoreBtn, { n: restorable });
    if (E.setsDeleteBtn) {
      E.setsDeleteBtn.textContent = fill(t.setsDeleteSelected, { n: selected.size });
      E.setsDeleteBtn.disabled = selected.size === 0;
    }
    if (E.setsSelectAllCheck) {
      E.setsSelectAllCheck.checked = items.length > 0 && selected.size === items.length;
      E.setsSelectAllCheck.indeterminate = selected.size > 0 && selected.size < items.length;
    }
    E.setsList.replaceChildren(
      ...items.map((item) => {
        const row = document.createElement("div");
        row.className = "set-row" + (item.id === currentId ? " is-current" : "") + (selected.has(item.id) ? " is-selected" : "");
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "set-open";
        openBtn.dataset.id = item.id;
        const name = document.createElement("span");
        name.className = "set-row-name";
        name.textContent = item.name;
        const meta = document.createElement("span");
        meta.className = "set-row-meta";
        const parts = [`${languageName(item.langA)} \u21C4 ${languageName(item.langB)}`, fill(t.pairsCountText, { n: item.pairs })];
        if (item.source === "builtin") parts.push(t.setBuiltinBadge || "");
        if (item.lastUsed) parts.push(dateText(item.lastUsed));
        meta.textContent = parts.filter(Boolean).join(" \u00B7 ");
        openBtn.append(name, meta);
        if (manage) {
          const pick = document.createElement("label");
          pick.className = "set-pick";
          const check = document.createElement("input");
          check.type = "checkbox";
          check.className = "set-check";
          check.checked = selected.has(item.id);
          check.setAttribute("aria-label", item.name);
          const toggle = (on) => {
            if (on) selected.add(item.id);
            else selected.delete(item.id);
            render();
          };
          check.addEventListener("change", () => toggle(check.checked));
          // while managing, a click on the name also only marks the set (nothing opens)
          openBtn.addEventListener("click", () => toggle(!selected.has(item.id)));
          pick.append(check);
          row.append(pick, openBtn);
        } else {
          openBtn.addEventListener("click", () => bus.emit(EventTypes.SET_OPEN, { id: item.id }));
          row.append(openBtn);
        }
        return row;
      }),
    );
  }

  // Esc: from "Manage" back to the choice of a set. false - there is nowhere to go back (the window is closed instead)
  function back() {
    if (!managing || !list.items.length) return false;
    managing = false;
    render();
    return true;
  }

  function bind() {
    bus.on(EventTypes.SETS_CHANGED, (next) => {
      list = { restorable: 0, ...next };
      render();
    });
    // A set was opened (or a file loaded): the window is not needed any more
    bus.on(EventTypes.SET_LOADED, ({ restored }) => {
      if (!restored && isOpen()) bus.emit(EventTypes.UI_SETS_MODAL_CLOSE);
    });
    E.setsManageBtn?.addEventListener("click", () => {
      managing = true;
      render();
    });
    E.setsBackBtn?.addEventListener("click", () => {
      managing = false;
      render();
    });
    E.setsSelectAllCheck?.addEventListener("change", () => {
      selected = E.setsSelectAllCheck.checked ? new Set(list.items.map((x) => x.id)) : new Set();
      render();
    });
    E.setsDeleteBtn?.addEventListener("click", () => {
      const ids = [...selected];
      remove(ids);
    });
    E.setsRestoreBtn?.addEventListener("click", () => bus.emit(EventTypes.SETS_RESTORE));
  }

  return { isOpen, open, close, back, render, bind };
}

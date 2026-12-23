// The window "Sets": the list of the word sets (the last used one first). A click on a set opens it, "x" deletes it.
// "Select" turns on the selection: several sets are deleted at once. "Restore" brings back the deleted sets of the folder.
// Here is also the button that loads a file.
import { EventTypes } from "../core/event-types.js";

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiSets(ctx, { languageName }) {
  const { bus, elements: E, view } = ctx;
  let list = { items: [], currentId: null, restorable: 0 };
  let selecting = false;
  let selected = new Set();

  const isOpen = () => !E.setsAppModal?.classList.contains("hidden");
  const open = () => E.setsAppModal?.classList.remove("hidden");
  const close = () => {
    E.setsAppModal?.classList.add("hidden");
    stopSelecting();
  };

  function stopSelecting() {
    selecting = false;
    selected = new Set();
    render();
  }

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
    bus.emit(ids.length === 1 ? EventTypes.SET_REMOVE : EventTypes.SET_REMOVE_MANY, ids.length === 1 ? { id: ids[0] } : { ids });
  }

  function render() {
    if (!E.setsList) return;
    const t = view.texts;
    const { items, currentId, restorable } = list;
    selected = new Set([...selected].filter((id) => items.some((x) => x.id === id)));
    if (selecting && !items.length) selecting = false;
    E.setsEmpty?.classList.toggle("is-hidden", items.length > 0);
    E.setsTools?.classList.toggle("is-hidden", selecting);
    E.setsSelectBtn?.classList.toggle("is-hidden", items.length === 0);
    E.setsRestoreBtn?.classList.toggle("is-hidden", !restorable);
    if (E.setsRestoreBtn) E.setsRestoreBtn.textContent = fill(t.setsRestoreBtn, { n: restorable });
    E.setsSelectTools?.classList.toggle("is-hidden", !selecting);
    if (E.setsDeleteBtn) {
      E.setsDeleteBtn.textContent = fill(t.setsDeleteSelected, { n: selected.size });
      E.setsDeleteBtn.disabled = selected.size === 0;
    }
    E.setsList.classList.toggle("is-selecting", selecting);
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
        if (selecting) {
          const check = document.createElement("input");
          check.type = "checkbox";
          check.className = "set-check";
          check.checked = selected.has(item.id);
          check.tabIndex = -1;
          check.setAttribute("aria-hidden", "true");
          const toggle = () => {
            if (selected.has(item.id)) selected.delete(item.id);
            else selected.add(item.id);
            render();
          };
          openBtn.addEventListener("click", toggle);
          row.append(check, openBtn);
        } else {
          openBtn.addEventListener("click", () => bus.emit(EventTypes.SET_OPEN, { id: item.id }));
          const removeBtn = document.createElement("button");
          removeBtn.type = "button";
          removeBtn.className = "set-remove";
          removeBtn.dataset.id = item.id;
          removeBtn.textContent = "\u2715";
          removeBtn.title = t.setRemoveTitle || "";
          removeBtn.setAttribute("aria-label", t.setRemoveTitle || "");
          removeBtn.addEventListener("click", () => remove([item.id]));
          row.append(openBtn, removeBtn);
        }
        return row;
      }),
    );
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
    E.setsSelectBtn?.addEventListener("click", () => {
      selecting = true;
      selected = new Set();
      render();
    });
    // "Cancel": the selection is dropped, nothing is deleted
    E.setsCancelBtn?.addEventListener("click", stopSelecting);
    E.setsSelectAllBtn?.addEventListener("click", () => {
      selected = selected.size === list.items.length ? new Set() : new Set(list.items.map((x) => x.id));
      render();
    });
    E.setsDeleteBtn?.addEventListener("click", () => {
      const ids = [...selected];
      remove(ids);
      // The sets that were deleted are not selected any more; the selection stays on while there are sets
      selected = new Set();
      render();
    });
    E.setsRestoreBtn?.addEventListener("click", () => bus.emit(EventTypes.SETS_RESTORE));
  }

  return { isOpen, open, close, render, bind };
}

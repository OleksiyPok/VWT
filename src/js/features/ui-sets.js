// The window "Sets": one list of the word sets (the last used one first).
// A click on the name opens the set; the checkboxes select sets, "Delete selected" deletes them (the only way to delete).
// "Restore" brings back the deleted sets of the folder. Here is also the button that loads a file.
import { EventTypes } from "../core/event-types.js";

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiSets(ctx, { languageName }) {
  const { bus, elements: E, view } = ctx;
  let list = { items: [], currentId: null, restorable: 0 };
  let selected = new Set();

  const isOpen = () => !E.setsAppModal?.classList.contains("hidden");
  const open = () => E.setsAppModal?.classList.remove("hidden");
  const close = () => {
    E.setsAppModal?.classList.add("hidden");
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
    E.setsEmpty?.classList.toggle("is-hidden", items.length > 0);
    E.setsBar?.classList.toggle("is-hidden", items.length === 0);
    E.setsTools?.classList.toggle("is-hidden", !restorable);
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
        openBtn.addEventListener("click", () => bus.emit(EventTypes.SET_OPEN, { id: item.id }));
        row.append(pick, openBtn);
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

  return { isOpen, open, close, render, bind };
}

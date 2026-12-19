// The window "Sets": the history of the word sets. A click on a set opens it, "x" deletes it from the history;
// here is also the button that loads a file and the button that clears the history.
import { EventTypes } from "../core/event-types.js";

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiSets(ctx, { languageName }) {
  const { bus, elements: E, view } = ctx;
  let list = { items: [], currentId: null };

  const isOpen = () => !E.setsAppModal?.classList.contains("hidden");
  const open = () => E.setsAppModal?.classList.remove("hidden");
  const close = () => E.setsAppModal?.classList.add("hidden");

  function render() {
    if (!E.setsList) return;
    const t = view.texts;
    const { items, currentId } = list;
    E.setsEmpty?.classList.toggle("is-hidden", items.length > 0);
    E.clearSetsBtn?.classList.toggle("is-hidden", items.length === 0);
    E.setsList.replaceChildren(
      ...items.map((item) => {
        const row = document.createElement("div");
        row.className = "set-row" + (item.id === currentId ? " is-current" : "");
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "set-open";
        openBtn.dataset.id = item.id;
        const name = document.createElement("span");
        name.className = "set-row-name";
        name.textContent = item.name;
        const meta = document.createElement("span");
        meta.className = "set-row-meta";
        meta.textContent = `${languageName(item.langA)} \u21C4 ${languageName(item.langB)} \u00B7 ${fill(t.pairsCountText, { n: item.pairs })}`;
        openBtn.append(name, meta);
        openBtn.addEventListener("click", () => bus.emit(EventTypes.SET_OPEN, { id: item.id }));
        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "set-remove";
        removeBtn.dataset.id = item.id;
        removeBtn.textContent = "\u2715";
        removeBtn.title = t.setRemoveTitle || "";
        removeBtn.setAttribute("aria-label", t.setRemoveTitle || "");
        removeBtn.addEventListener("click", () => bus.emit(EventTypes.SET_REMOVE, { id: item.id }));
        row.append(openBtn, removeBtn);
        return row;
      }),
    );
  }

  function bind() {
    bus.on(EventTypes.SETS_CHANGED, (next) => {
      list = next;
      render();
    });
    // A set was opened (or a file loaded): the window is not needed any more
    bus.on(EventTypes.SET_LOADED, ({ restored }) => {
      if (!restored && isOpen()) bus.emit(EventTypes.UI_SETS_MODAL_CLOSE);
    });
    E.clearSetsBtn?.addEventListener("click", () => {
      if (ctx.confirmAction("clearSetsConfirm")) bus.emit(EventTypes.SETS_CLEAR);
    });
  }

  return { isOpen, open, close, render, bind };
}

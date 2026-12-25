// The choice of the game: the arrows go to the neighbouring game, the name opens the list of all games under the row.
import { EventTypes } from "../core/event-types.js";

export function createGameSwitch(ctx, { onToggle }) {
  const { bus, elements: E } = ctx;

  const items = () => [...(E.gameList?.querySelectorAll(".game-tab") || [])];
  const current = () => items().findIndex((item) => item.getAttribute("aria-selected") === "true");
  const isOpen = () => !!E.gameList && !E.gameList.hidden;

  function setOpen(on) {
    if (!E.gameList || isOpen() === on) return;
    E.gameList.hidden = !on;
    E.gameBackdrop.hidden = !on;
    E.gameMenuBtn.setAttribute("aria-expanded", String(on));
    onToggle?.(on);
  }

  // A button pressed by the mouse or a finger does not keep the focus (Space stays free for the game)
  const release = (event) => {
    if (event.detail > 0) event.target.closest("button")?.blur();
  };

  function step(by, event) {
    setOpen(false);
    const all = items();
    const next = all[(current() + by + all.length) % all.length];
    if (next) bus.emit(EventTypes.GAME_SELECT, { id: next.dataset.game });
    release(event);
  }

  // The name of the chosen game on the middle button
  function update() {
    if (E.gameName) E.gameName.textContent = items()[current()]?.textContent || "";
  }

  function bind() {
    E.gamePrevBtn?.addEventListener("click", (e) => step(-1, e));
    E.gameNextBtn?.addEventListener("click", (e) => step(1, e));
    E.gameMenuBtn?.addEventListener("click", (e) => {
      setOpen(!isOpen());
      release(e);
      if (isOpen() && e.detail === 0) items()[current()]?.focus();
    });
    E.gameBackdrop?.addEventListener("click", () => setOpen(false));
    E.gameList?.addEventListener("click", (e) => {
      if (!e.target.closest(".game-tab")) return;
      setOpen(false);
      if (e.detail > 0) release(e);
      else E.gameMenuBtn.focus();
    });
    E.gameList?.addEventListener("keydown", (e) => {
      const all = items();
      const at = all.indexOf(document.activeElement);
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      all[(to + all.length) % all.length].focus();
    });
    // The focus left the list (Tab): the list is closed
    E.gameList?.addEventListener("focusout", (e) => {
      if (e.relatedTarget && !E.gameList.contains(e.relatedTarget) && e.relatedTarget !== E.gameMenuBtn) setOpen(false);
    });
  }

  function close() {
    const focused = E.gameList?.contains(document.activeElement);
    setOpen(false);
    if (focused) E.gameMenuBtn.focus();
  }

  return { bind, update, close, isOpen };
}

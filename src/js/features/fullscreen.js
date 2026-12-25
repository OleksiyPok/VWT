// Full screen: only the game is left on the page (class "is-full" of <body>, see game.css).
// Where the browser allows it, its own bars are hidden too.
export function createFullscreen({ onChange, getTexts }) {
  let full = false;
  let forced = false; // a round of a game on a small phone: the full screen is the only way, there is no button
  const buttons = () => document.querySelectorAll("[data-fullscreen]");

  function updateButtons() {
    const texts = getTexts();
    const text = (full ? texts.fullscreenExitBtn : texts.fullscreenBtn) || "";
    buttons().forEach((btn) => {
      btn.querySelector("use")?.setAttribute("href", full ? "#i-full-exit" : "#i-full");
      if (!text) return;
      btn.title = text;
      btn.setAttribute("aria-label", text);
    });
  }

  function set(on) {
    if (on === full) return;
    full = on;
    document.body.classList.toggle("is-full", full);
    updateButtons();
    try {
      if (full) document.documentElement.requestFullscreen?.()?.catch(() => {});
      else if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
    } catch (e) {}
    onChange?.(full);
  }

  // Forced by the game (see ui-screens.js): not a choice of the person, so "Back" does not stop at it (it leaves the game)
  function force(on) {
    if (on === forced) return;
    forced = on;
    full = on;
    document.body.classList.toggle("is-full", on);
    document.body.classList.toggle("is-full-only", on);
    updateButtons();
    try {
      if (on) document.documentElement.requestFullscreen?.()?.catch(() => {});
      else if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
    } catch (e) {}
  }

  function bind() {
    buttons().forEach((btn) =>
      btn.addEventListener("click", (e) => {
        set(!full);
        if (e.detail > 0) btn.blur();
      }),
    );
    // The browser left the full screen by itself (Esc, "Back" of the phone)
    document.addEventListener("fullscreenchange", () => {
      if (!document.fullscreenElement && !forced) set(false);
    });
  }

  return { bind, updateButtons, force, leave: () => !forced && set(false) };
}

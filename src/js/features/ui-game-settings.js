// The window of the settings of one game: the switches that belong to the game on the screen (data-games of the rows).
// The button with the gear stands in the block of every game above the field.
export function createUiGameSettings(ctx) {
  const { elements: E } = ctx;

  const isOpen = () => Boolean(E.gameSettingsModal) && !E.gameSettingsModal.classList.contains("hidden");

  function open() {
    const game = ctx.store.getSettings().game;
    E.gameSettingsModal.querySelectorAll("[data-games]").forEach((row) => row.classList.toggle("is-off", !row.dataset.games.split(" ").includes(game)));
    if (E.gameSettingsName) E.gameSettingsName.textContent = E.gameName?.textContent || "";
    E.gameSettingsModal.classList.remove("hidden");
  }

  const close = () => E.gameSettingsModal?.classList.add("hidden");

  return { isOpen, open, close };
}

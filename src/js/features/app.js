// The application: loads the data, applies the settings and connects the modules by events.
import { APP_VERSION } from "../core/config.js";
import { EventTypes } from "../core/event-types.js";
import { autoExcludeAvailable } from "../core/state.js";

export function createApp({ bus, config, langLoader, store, ui, utils, developer, modules }) {
  // F1 opens the help window (and not the help of the browser); Esc closes the open window, else leaves the game;
  // Space starts the game, goes on after a pause, or plays again
  function handleKeyControls(event) {
    const anyWindowOpen = ui.isAppHelpModalOpen() || ui.isSettingsModalOpen() || ui.isAboutModalOpen() || ui.isWordsModalOpen() || ui.isSetsModalOpen();

    // The list of the games is open: Esc closes it, the other keys belong to the list
    if (ui.isGameListOpen()) {
      if (event.key === "Escape" || event.key === "F1") event.preventDefault();
      if (event.key === "Escape") ui.closeGameList();
      return;
    }

    if (event.key === "F1") {
      event.preventDefault();
      if (!anyWindowOpen) bus.emit(EventTypes.UI_HELP_MODAL_OPEN);
      return;
    }

    // Ctrl + , opens the settings. The physical key (code) is used, so it works in every keyboard layout
    if (event.code === "Comma" && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      if (!anyWindowOpen) bus.emit(EventTypes.UI_SETTINGS_MODAL_OPEN);
      return;
    }

    // F presses the button of the full screen, where there is one. The physical key, so it works in every keyboard layout
    if (event.code === "KeyF" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      const typing = document.activeElement?.matches("select, textarea, input:not([type='checkbox'])");
      const button = [...document.querySelectorAll("[data-fullscreen]")].find((el) => el.offsetParent);
      if (!button || anyWindowOpen || ui.isMenuOpen() || typing || event.repeat) return;
      event.preventDefault();
      button.click();
      return;
    }

    if (event.key === "Escape") {
      if (ui.isMenuOpen()) ui.closeMenu();
      else if (ui.isGameSettingsOpen()) bus.emit(EventTypes.UI_GAME_SETTINGS_CLOSE);
      else if (ui.isAboutModalOpen()) bus.emit(EventTypes.UI_ABOUT_MODAL_CLOSE);
      // in "Manage" Esc goes back to the choice of a set, from the choice it closes the window
      else if (ui.isSetsModalOpen()) ui.setsBack() || bus.emit(EventTypes.UI_SETS_MODAL_CLOSE);
      else if (ui.isWordsModalOpen()) bus.emit(EventTypes.UI_WORDS_MODAL_CLOSE);
      else if (ui.isAppHelpModalOpen()) bus.emit(EventTypes.UI_HELP_MODAL_CLOSE);
      else if (ui.isSettingsModalOpen()) bus.emit(EventTypes.UI_SETTINGS_MODAL_CLOSE);
      // No window is open: the game is left ("Finish", on the result screen "Close")
      else if (["playing", "paused", "finished"].includes(ui.getScreen())) bus.emit(EventTypes.GAME_ABORT);
      else ui.leaveFullscreen();
      return;
    }

    // Word Cards: the arrows to the sides change the word, up and down show / hide the translation
    if (event.key.startsWith("Arrow") && ui.getScreen() === "study") {
      const typing = document.activeElement?.matches("select, textarea, input:not([type='checkbox'])");
      if (anyWindowOpen || ui.isMenuOpen() || typing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const forward = document.documentElement.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
      if (event.key === "ArrowUp" || event.key === "ArrowDown") bus.emit(EventTypes.STUDY_TURN);
      else bus.emit(event.key === forward ? EventTypes.STUDY_NEXT : EventTypes.STUDY_PREV);
      event.preventDefault();
      return;
    }

    // Word Choice: the keys 1-4 choose a translation, Enter / the arrow to the side goes on at once after the answer
    if (ui.getScreen() === "choice" && !anyWindowOpen && !ui.isMenuOpen() && !event.ctrlKey && !event.metaKey && !event.altKey && !document.activeElement?.matches("select, textarea, input:not([type='checkbox'])")) {
      if (/^[1-4]$/.test(event.key)) {
        bus.emit(EventTypes.CHOICE_CHOOSE, { option: Number(event.key) - 1 });
        event.preventDefault();
        return;
      }
      if (event.key === " ") {
        if (!event.repeat) bus.emit(EventTypes.CHOICE_TOGGLE_WORD);
        event.preventDefault();
        return;
      }
      if (event.key === "Enter" || event.key === "ArrowRight" || event.key === "ArrowLeft") {
        bus.emit(EventTypes.CHOICE_NEXT);
        event.preventDefault();
        return;
      }
    }

    // Word Cards: Space switches the word off (learned) / on, wherever the focus is (not in a field of text)
    if (event.key === " " && ui.getScreen() === "study" && !anyWindowOpen && !ui.isMenuOpen() && !event.ctrlKey && !event.metaKey && !event.altKey && !document.activeElement?.matches("select, textarea, input:not([type='checkbox'])")) {
      event.preventDefault();
      if (!event.repeat) bus.emit(EventTypes.STUDY_TOGGLE_WORD);
      return;
    }

    // Space works when no button or field has the focus (a focused button is pressed by the browser itself)
    const free = !document.activeElement || document.activeElement === document.body;
    if (event.key === " " && free && !anyWindowOpen && !ui.isMenuOpen() && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const screen = ui.getScreen();
      if (screen === "ready" || screen === "finished") bus.emit(EventTypes.GAME_START);
      else if (screen === "paused") bus.emit(EventTypes.GAME_RESUME);
      else return;
      event.preventDefault();
    }
  }

  async function init() {
    const appCfg = await config.load();
    utils.setDebug(appCfg.developerMode);

    store.setDefaultActive(appCfg);
    ui.setDeveloperVisibility(appCfg);

    const versionEl = document.getElementById("version");
    if (versionEl) versionEl.textContent = `version: ${APP_VERSION}`;
    developer.init(appCfg);

    await langLoader.loadAll(config.UI_LANGS);
    const { raw, merged } = store.loadSettingsFromLocal(ui.elements);
    store.setSettings(merged);
    ui.applySettingsToUI(merged, { raw });
    store.saveSettings(merged, ui.elements);

    bus.on(EventTypes.APP_INIT, () => {
      ui.init();
      modules.fileLoader.init();
      modules.pairs.init();
      modules.rows.init();
      modules.study.init();
      modules.choice.init();
      // The saved word set comes after the game is ready to hear about it
      modules.setStore.init();
      modules.voices.load();
    });

    bus.on(EventTypes.SETTINGS_APPLY_TO_UI, ({ saveFromUI }) => {
      const s = ui.readSettingsFromUI();
      store.setSettings(s);
      ui.onSettingsApplied(s);
      if (saveFromUI) store.saveSettings(s, ui.elements);
    });

    // Another game (the tabs): the choice is saved with the settings, the games switch on the event SETTINGS_SAVE
    bus.on(EventTypes.GAME_SELECT, ({ id }) => {
      store.setSettings({ game: id });
      store.saveSettings(store.getSettings(), ui.elements);
      ui.onSettingsApplied(store.getSettings());
    });

    // A setting of the game that is chosen (its window of settings; the order of the words): kept for this game only
    bus.on(EventTypes.GAME_SETTING, ({ key, value }) => {
      const game = store.getSettings().game;
      const available = autoExcludeAvailable(store.getSettings());
      store.setGameSetting(game, key, value, ui.elements);
      // "Auto exclude" became available or not (Random, Show both words): the counts of right answers start anew
      if (autoExcludeAvailable(store.getSettings()) !== available) bus.emit(EventTypes.STREAK_RESET, { game, all: true });
      ui.onSettingsApplied(store.getSettings());
    });
    bus.on(EventTypes.ORDER_SELECT, ({ order }) => {
      if (order !== "random" && order !== "sequential") return;
      bus.emit(EventTypes.GAME_SETTING, { key: "order", value: order });
    });

    bus.on(EventTypes.UI_TRANSLATE, ({ lang }) => ui.updateUILabels(lang));

    bus.on(EventTypes.SETTINGS_RESET, () => {
      const defaults = store.getDefaultActive();
      store.setSettings(defaults);
      store.saveSettings(defaults, ui.elements);
      ui.applySettingsToUI(store.getSettings(), { raw: defaults });
    });

    window.addEventListener("pagehide", () => bus.emit(EventTypes.APP_CLOSED));
    document.addEventListener("keydown", handleKeyControls);
    // A button or a switch is pressed by Space when the key goes up: in Word Cards this must not happen
    document.addEventListener("keyup", (e) => {
      if (e.key === " " && ui.getScreen() === "study" && !ui.isSettingsModalOpen() && !ui.isSetsModalOpen() && !ui.isWordsModalOpen() && !ui.isAppHelpModalOpen() && !ui.isAboutModalOpen() && !ui.isMenuOpen() && !ui.isGameListOpen()) e.preventDefault();
    });

    bus.emit(EventTypes.APP_INIT);
  }

  return { init };
}

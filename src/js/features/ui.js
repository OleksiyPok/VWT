// The page: connects the ui-*.js modules, the controls of the settings and the events of the bus.
import { EventTypes } from "../core/event-types.js";
import { createHelp } from "./help.js";
import { closeLiveLists } from "./live-select.js";
import { createUiLabels } from "./ui-labels.js";
import { createUiBoard } from "./ui-board.js";
import { createUiRow } from "./ui-row.js";
import { createUiPreview } from "./ui-preview.js";
import { createUiFlip } from "./ui-flip.js";
import { createUiQuiz } from "./ui-quiz.js";
import { createUiGameSettings } from "./ui-game-settings.js";
import { createUiScreens } from "./ui-screens.js";
import { createUiSelects } from "./ui-selects.js";
import { createUiWords } from "./ui-words.js";
import { createUiSets } from "./ui-sets.js";
import { cacheElements, createUiContext } from "./ui-elements.js";
import { createModalHistory, createModals } from "./modals.js";
import { createGameSwitch } from "./game-switch.js";
import { createTheme } from "./theme.js";
import { createAppMenu } from "./app-menu.js";
import { createFullscreen } from "./fullscreen.js";

export function createUI({ bus, store, config, langLoader, utils }) {
  const ctx = createUiContext({ bus, store, config, utils, langLoader });
  cacheElements(ctx);
  // The texts changed: the theme, the menu, the screens and the lists of the voices follow
  ctx.onLabelsUpdated = (texts) => {
    theme.updateLabels(texts);
    appMenu.updateTexts(texts);
    screens.render();
    selects.render();
    words.sync();
    sets.render();
    fullscreen.updateButtons();
    updateSpeakLabels(texts);
  };
  const { elements } = ctx;

  const theme = createTheme(ctx);
  const help = createHelp(ctx);
  const appMenu = createAppMenu({ bus, getTexts: (lang) => langLoader.getTexts(lang) });
  const labels = createUiLabels(ctx);
  ctx.confirmAction = labels.confirmAction;
  const board = createUiBoard(ctx);
  const row = createUiRow(ctx);
  const preview = createUiPreview(ctx);
  const flip = createUiFlip(ctx);
  const quiz = createUiQuiz(ctx);
  const gameSettings = createUiGameSettings(ctx);
  const gameSwitch = createGameSwitch(ctx, { onToggle: (on) => modalHistory.list(on) });
  const screens = createUiScreens(ctx, { board, row, preview, flip, quiz, gameSwitch, onGameActive: (active) => modalHistory.game(active), forceFull: (on) => fullscreen.force(on) });
  const selects = createUiSelects(ctx, { languageName: screens.languageName });
  const words = createUiWords(ctx, { languageName: screens.languageName });
  const sets = createUiSets(ctx, { languageName: screens.languageName, onManage: () => modalHistory.deeper() });
  const settingsWindow = createModals({ elements, onOpen: () => screens.render() });
  theme.renderThemeSelectOptions();
  const fullscreen = createFullscreen({ onChange: (on) => {
    modalHistory.full(on);
    flip.refit();
  }, getTexts: () => ctx.view.texts });
  const updateSpeakLabels = (texts) => {
    if (texts.gameSettingsTitle) {
      document.querySelectorAll("[data-game-settings]").forEach((btn) => {
        btn.title = texts.gameSettingsTitle;
        btn.setAttribute("aria-label", texts.gameSettingsTitle);
      });
    }
    if (!texts.speakBtn) return;
    document.querySelectorAll("[data-speak]").forEach((btn) => {
      btn.title = texts.speakBtn;
      btn.setAttribute("aria-label", texts.speakBtn);
    });
  };

  const modalHistory = createModalHistory({
    stepBack: () => sets.back(),
    leaveGame: () => bus.emit(EventTypes.GAME_ABORT),
    leaveFull: () => fullscreen.leave(),
    leaveList: () => gameSwitch.close(),
    isAnyOpen: () => gameSettings.isOpen() || help.isAppHelpModalOpen() || settingsWindow.isSettingsModalOpen() || appMenu.isAboutOpen() || words.isOpen() || sets.isOpen(),
    closeAll: () => {
      gameSettings.close();
      words.close();
      sets.close();
      appMenu.closeAbout();
      help.closeHelpModal();
      closeLiveLists();
      settingsWindow.closeSettingsModal();
    },
  });
  const { updateUILabels, showAlert, confirmAction } = labels;

  // false - there is no view to go back to
  const setsBack = () => {
    if (!sets.canBack()) return false;
    modalHistory.back();
    return true;
  };

  const setSelect = (select, value, fallback) => {
    if (!select) return;
    const v = String(value ?? "");
    select.value = Array.from(select.options).some((o) => o.value === v) ? v : fallback;
  };

  // The settings were applied: what depends on them is drawn again (the record of the chosen number of pairs, the voices)
  function onSettingsApplied(s) {
    applyTileColors(s);
    screens.render();
    selects.render();
  }

  // One colour of all tiles, or a slightly different colour for each of the two languages (see game.css)
  function applyTileColors(s) {
    if (elements.gameArea) elements.gameArea.dataset.colors = s.colorByLang ? "language" : "single";
  }

  // The settings go to the page (when the app starts, and after "Reset defaults")
  function applySettingsToUI(s, { raw = {} } = {}) {
    setSelect(elements.uiLangSelect, s.uiLang, "en");
    setSelect(elements.pairsSelect, s.pairsCount, "8");
    setSelect(elements.orderSelect, s.order, "random");
    setSelect(elements.rowPoolSelect, s.rowPool, "gaps");
    setSelect(elements.maxPairsSelect, s.maxPairs, "50");
    if (elements.speechCheck) elements.speechCheck.checked = s.speech === true;
    if (elements.soundOkCheck) elements.soundOkCheck.checked = s.soundOk === true;
    if (elements.soundFailCheck) elements.soundFailCheck.checked = s.soundFail === true;
    if (elements.colorByLangCheck) elements.colorByLangCheck.checked = s.colorByLang === true;
    if (elements.flipBothCheck) elements.flipBothCheck.checked = s.flipBoth === true;
    applyTileColors(s);
    selects.reset();
    theme.applyThemeFromSettings({ thema: raw.thema ?? s.thema });
    updateUILabels(elements.uiLangSelect?.value || s.uiLang || store.getDefaultActive().uiLang);
  }

  // The settings from the page (a value that is not in the list is replaced by the saved one or the default)
  function readSettingsFromUI() {
    const current = store.getSettings();
    const defaults = store.getDefaultActive();
    const allowedOpt = (sel, val) => sel && Array.from(sel.options).some((opt) => String(opt.value) === String(val));
    const pick = (sel, key) => (allowedOpt(sel, sel?.value) ? sel.value : (current[key] ?? defaults[key]));
    return {
      uiLang: config.UI_LANGS.includes(elements.uiLangSelect?.value) ? pick(elements.uiLangSelect, "uiLang") : current.uiLang || defaults.uiLang,
      pairsCount: parseInt(pick(elements.pairsSelect, "pairsCount"), 10),
      order: pick(elements.orderSelect, "order"),
      rowPool: pick(elements.rowPoolSelect, "rowPool"),
      game: current.game || defaults.game,
      maxPairs: parseInt(pick(elements.maxPairsSelect, "maxPairs"), 10),
      speech: elements.speechCheck ? elements.speechCheck.checked : current.speech === true,
      soundOk: elements.soundOkCheck ? elements.soundOkCheck.checked : current.soundOk === true,
      soundFail: elements.soundFailCheck ? elements.soundFailCheck.checked : current.soundFail === true,
      colorByLang: elements.colorByLangCheck ? elements.colorByLangCheck.checked : current.colorByLang === true,
      flipBoth: elements.flipBothCheck ? elements.flipBothCheck.checked : current.flipBoth === true,
      ...selects.read(current),
      thema: theme.getThemaFromSelects() || current.thema || defaults.thema,
    };
  }

  function setDeveloperVisibility(appCfg) {
    if (elements.developerPanel) elements.developerPanel.style.display = appCfg?.developerMode ? "" : "none";
  }

  function bindHandlers() {
    const E = elements;
    board.bind();
    row.bind();
    flip.bind();
    quiz.bind();
    fullscreen.bind();
    document.querySelectorAll("[data-speak]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        bus.emit(EventTypes.SPEAK_AGAIN);
        if (e.detail > 0) btn.blur();
      }),
    );
    // The result screen: a tap on a word of the finished field says it at once (there is no button "Pronounce" then)
    E.screenPlaying?.addEventListener("click", (e) => {
      if (!E.screenPlaying.classList.contains("is-final")) return;
      const tile = e.target.closest(".tile[data-side]");
      const text = tile?.textContent.trim();
      // forced: it is the only way to hear the word now, so it does not depend on the switch "Speech"
      if (text) bus.emit(EventTypes.SPEAK, { text, lang: tile.lang, side: tile.dataset.side, force: true });
    });
    bus.on(EventTypes.SPEAK_READY, ({ ready }) => {
      const btn = E.screenPlaying?.querySelector("[data-speak]");
      if (btn) btn.disabled = !ready;
    });
    screens.bind();
    gameSwitch.bind();
    selects.bind();
    words.bind();
    sets.bind();
    E.setsBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_SETS_MODAL_OPEN));
    E.setsBackBtn?.addEventListener("click", () => setsBack() || bus.emit(EventTypes.UI_SETS_MODAL_CLOSE));
    E.setsAppCloseBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_SETS_MODAL_CLOSE));
    E.setsAppModal?.addEventListener("click", (e) => {
      if (e.target === E.setsAppModal) bus.emit(EventTypes.UI_SETS_MODAL_CLOSE);
    });
    bus.on(EventTypes.UI_SETS_MODAL_OPEN, () => {
      sets.render();
      sets.open();
      modalHistory.opened();
    });
    bus.on(EventTypes.UI_SETS_MODAL_CLOSE, () => {
      sets.close();
      modalHistory.closed();
    });
    E.wordsBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_WORDS_MODAL_OPEN));
    E.wordsAppCloseBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_WORDS_MODAL_CLOSE));
    E.wordsAppModal?.addEventListener("click", (e) => {
      if (e.target === E.wordsAppModal) bus.emit(EventTypes.UI_WORDS_MODAL_CLOSE);
    });
    bus.on(EventTypes.UI_WORDS_MODAL_OPEN, () => {
      words.sync();
      words.open();
      modalHistory.opened();
    });
    bus.on(EventTypes.UI_WORDS_MODAL_CLOSE, () => {
      words.close();
      modalHistory.closed();
    });
    E.resetSettingsBtn?.addEventListener("click", () => bus.emit(EventTypes.SETTINGS_RESET));
    E.helpAppBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_HELP_MODAL_OPEN));
    E.helpAppCloseBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_HELP_MODAL_CLOSE));
    E.settingsAppBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_SETTINGS_MODAL_OPEN));
    E.settingsAppCloseBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_SETTINGS_MODAL_CLOSE));
    E.helpAppModal?.addEventListener("click", (e) => {
      if (e.target === E.helpAppModal) bus.emit(EventTypes.UI_HELP_MODAL_CLOSE);
    });
    E.settingsAppModal?.addEventListener("click", (e) => {
      if (e.target === E.settingsAppModal) bus.emit(EventTypes.UI_SETTINGS_MODAL_CLOSE);
    });
    bus.on(EventTypes.UI_HELP_MODAL_OPEN, () => {
      help.loadHelpContent();
      help.openHelpModal();
      modalHistory.opened();
    });
    bus.on(EventTypes.UI_HELP_MODAL_CLOSE, () => {
      help.closeHelpModal();
      modalHistory.closed();
    });
    bus.on(EventTypes.UI_SETTINGS_MODAL_OPEN, () => {
      settingsWindow.openSettingsModal();
      modalHistory.opened();
    });
    bus.on(EventTypes.UI_GAME_SETTINGS_OPEN, () => {
      gameSettings.open();
      modalHistory.opened();
    });
    bus.on(EventTypes.UI_GAME_SETTINGS_CLOSE, () => {
      gameSettings.close();
      modalHistory.closed();
    });
    document.querySelectorAll("[data-game-settings]").forEach((btn) => btn.addEventListener("click", () => bus.emit(EventTypes.UI_GAME_SETTINGS_OPEN)));
    E.gameSettingsCloseBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_GAME_SETTINGS_CLOSE));
    E.gameSettingsModal?.addEventListener("click", (e) => {
      if (e.target === E.gameSettingsModal) bus.emit(EventTypes.UI_GAME_SETTINGS_CLOSE);
    });
    bus.on(EventTypes.UI_ABOUT_MODAL_OPEN, () => {
      appMenu.openAbout();
      modalHistory.opened();
    });
    bus.on(EventTypes.UI_ABOUT_MODAL_CLOSE, () => {
      appMenu.closeAbout();
      modalHistory.closed();
    });
    bus.on(EventTypes.UI_SETTINGS_MODAL_CLOSE, () => {
      closeLiveLists();
      settingsWindow.closeSettingsModal();
      modalHistory.closed();
    });
    E.uiLangSelect?.addEventListener("change", (e) => {
      bus.emit(EventTypes.UI_TRANSLATE, { lang: e.target.value });
      bus.emit(EventTypes.SETTINGS_APPLY_TO_UI, { saveFromUI: true });
    });
    const onThemaChange = () => {
      theme.applyThemeFromSelects();
      bus.emit(EventTypes.SETTINGS_APPLY_TO_UI, { saveFromUI: true });
    };
    E.themaSelect?.addEventListener("change", onThemaChange);
    E.themaModeSelect?.addEventListener("change", onThemaChange);
    E.themaModeBtn?.addEventListener("click", () => {
      theme.nextThemaMode();
      onThemaChange();
    });
    [E.pairsSelect, E.maxPairsSelect, E.orderSelect, E.rowPoolSelect, E.colorByLangCheck, E.flipBothCheck, E.speechCheck, E.soundOkCheck, E.soundFailCheck].forEach((el) => el?.addEventListener("change", () => bus.emit(EventTypes.SETTINGS_APPLY_TO_UI, { saveFromUI: true })));
  }

  function init() {
    appMenu.init();
    bindHandlers();
  }

  return {
    elements,
    updateUILabels,
    showAlert,
    confirm: confirmAction,
    applySettingsToUI,
    onSettingsApplied,
    readSettingsFromUI,
    setDeveloperVisibility,
    getScreen: () => ctx.view.game.state,
    isAppHelpModalOpen: help.isAppHelpModalOpen,
    isSettingsModalOpen: settingsWindow.isSettingsModalOpen,
    isGameSettingsOpen: gameSettings.isOpen,
    isWordsModalOpen: words.isOpen,
    isSetsModalOpen: sets.isOpen,
    setsBack,
    leaveFullscreen: fullscreen.leave,
    isAboutModalOpen: appMenu.isAboutOpen,
    isMenuOpen: appMenu.isMenuOpen,
    closeMenu: appMenu.closeMenu,
    isGameListOpen: gameSwitch.isOpen,
    closeGameList: gameSwitch.close,
    init,
  };
}

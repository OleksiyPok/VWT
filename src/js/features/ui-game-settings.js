// The window of the settings of one game: the switches that belong to the game on the screen (data-games of the rows).
// The button with the gear stands in the block of every game above the field.
// Every switch with data-game-setting is one setting of the game that is chosen (it is kept apart for every game).
import { EventTypes } from "../core/event-types.js";
import { autoExcludeAvailable } from "../core/state.js";

export function createUiGameSettings(ctx) {
  const { bus, store, elements: E } = ctx;

  const isOpen = () => Boolean(E.gameSettingsModal) && !E.gameSettingsModal.classList.contains("hidden");
  const inputs = () => (E.gameSettingsModal ? Array.from(E.gameSettingsModal.querySelectorAll("[data-game-setting]")) : []);
  // A switch that stands for two values ("gaps" / "collapse") has them in data-on / data-off
  const valueOf = (el) => {
    if (el.tagName === "SELECT") return Number(el.value);
    return el.dataset.on ? (el.checked ? el.dataset.on : el.dataset.off) : el.checked;
  };

  // The switches show the settings of the game that is chosen now
  function refresh() {
    refreshFlags();
    const settings = store.getSettings();
    inputs().forEach((el) => {
      const value = settings[el.dataset.gameSetting];
      if (el.tagName === "SELECT") el.value = String(value);
      else el.checked = el.dataset.on ? value === el.dataset.on : value === true;
      // A setting of "Auto exclude"
      if ("autoExclude" in el.dataset) {
        // The number (the list) belongs to the switch: it works only when the switch is on
        el.disabled = !autoExcludeAvailable(settings) || (el.tagName === "SELECT" && settings.autoExclude !== true);
        el.closest(".switch-row")?.classList.toggle("is-disabled", el.disabled);
      }
    });
  }

  // The indicators in the blocks of the games: Random, auto-exclude (only the games that have it) and its number
  function refreshFlags() {
    const settings = store.getSettings();
    const text = (key) => E.gameSettingsModal?.querySelector(`[data-i18n="${key}"]`)?.textContent || "";
    const random = settings.order === "random";
    const hasAuto = "autoExclude" in settings;
    const auto = hasAuto && settings.autoExclude === true && autoExcludeAvailable(settings);
    const hasDirection = "reverse" in settings;
    const hasBoth = "studyBoth" in settings;
    const texts = ctx.view?.texts || {};
    document.querySelectorAll(".game-flag").forEach((el) => {
      const kind = el.dataset.flag;
      // Random and "in the order of the file" are two signs of one setting: only the one that is on is shown
      el.classList.toggle("is-none", kind === "random" ? !random : kind === "sequential" ? random : kind === "direction" ? !hasDirection : kind === "both" ? !hasBoth : !hasAuto);
      if (kind === "direction") {
        el.classList.toggle("is-reverse", settings.reverse === true);
        el.title = (settings.reverse === true ? texts.choiceDirReverse : texts.choiceDirForward) || "";
      }
      // A card of one or two parts: the shape shows the setting "Show both words"
      if (kind === "both") {
        el.classList.toggle("is-both", settings.studyBoth === true);
        el.setAttribute("aria-pressed", String(settings.studyBoth === true));
        el.title = text("studyBothLabel");
      }
      el.classList.toggle("is-on", kind === "auto" ? auto : true);
      // The number is changed only while auto-exclude works. The button itself is dead only where auto-exclude cannot
      // work: a long press must reach it while the switch is off
      if (kind === "auto") {
        el.disabled = !(hasAuto && autoExcludeAvailable(settings));
        el.setAttribute("aria-disabled", String(!auto));
      }
      // The texts of Random / "as in the file" come from the page (data-i18n-title); the auto-exclude one has the number
      if (kind === "auto") {
        el.title = `${text("autoExcludeLabel")}: ${settings.autoExcludeAfter ?? ""}`;
        el.querySelector(".game-flag-n").textContent = hasAuto ? String(settings.autoExcludeAfter ?? "") : "";
      }
      el.setAttribute("aria-label", el.title);
    });
  }

  function open() {
    const game = store.getSettings().game;
    E.gameSettingsModal.querySelectorAll("[data-games]").forEach((row) => row.classList.toggle("is-off", !row.dataset.games.split(" ").includes(game)));
    if (E.gameSettingsName) E.gameSettingsName.textContent = E.gameName?.textContent || "";
    refresh();
    E.gameSettingsModal.classList.remove("hidden");
  }

  const close = () => E.gameSettingsModal?.classList.add("hidden");

  // A tap on an indicator changes its setting: Random <-> "as in the file"; the number goes round 1..5
  function onFlag(el) {
    const settings = store.getSettings();
    if (el.dataset.flag === "auto") {
      if (settings.autoExclude !== true) return;
      bus.emit(EventTypes.GAME_SETTING, { key: "autoExcludeAfter", value: (Number(settings.autoExcludeAfter) % 5) + 1 });
      return;
    }
    if (el.dataset.flag === "both") {
      bus.emit(EventTypes.GAME_SETTING, { key: "studyBoth", value: settings.studyBoth !== true });
      return;
    }
    if (el.dataset.flag === "direction") {
      bus.emit(EventTypes.GAME_SETTING, { key: "reverse", value: settings.reverse !== true });
      return;
    }
    const focused = document.activeElement === el;
    bus.emit(EventTypes.ORDER_SELECT, { order: settings.order === "random" ? "sequential" : "random" });
    // The other sign stands in its place now: the focus of the keyboard goes with it
    if (focused) el.parentElement.querySelector(".game-flag[data-flag]:not(.is-none)")?.focus();
  }

  // A long press (1 s) on the indicator of auto-exclude switches it on or off, as its switch in the window does
  const HOLD_MS = 1000;
  function bindFlag(el) {
    let timer = 0;
    let held = false;
    const cancel = () => clearTimeout(timer);
    if (el.dataset.flag === "auto") {
      el.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        held = false;
        cancel();
        timer = setTimeout(() => {
          held = true;
          bus.emit(EventTypes.GAME_SETTING, { key: "autoExclude", value: store.getSettings().autoExclude !== true });
          try {
            navigator.vibrate?.(40);
          } catch (err) {}
        }, HOLD_MS);
      });
      el.addEventListener("keydown", () => (held = false));
      ["pointerup", "pointerleave", "pointercancel"].forEach((type) => el.addEventListener(type, cancel));
      el.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    el.addEventListener("click", () => {
      if (!held) return onFlag(el);
      held = false; // the long press has done its work: this click is not a tap
    });
  }

  function bind() {
    document.querySelectorAll(".game-flag").forEach(bindFlag);
    inputs().forEach((el) => el.addEventListener("change", () => bus.emit(EventTypes.GAME_SETTING, { key: el.dataset.gameSetting, value: valueOf(el) })));
  }

  return { isOpen, open, close, refresh, bind };
}

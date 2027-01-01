// The screens of the main page: empty, ready, playing, paused, finished (one is shown, the others are hidden),
// the word set block, the timer and the record in the settings window.
import { activeIndices, allLearned, fitPairsCount, formatTime, recordKey } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";
import { MAX_PAIRS, MIN_PAIRS } from "../core/config.js";

// "{n} pairs" + { n: 8 }
const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiScreens(ctx, { board, rows, preview, study, choice, gameSwitch, onGameActive, forceFull }) {
  const { bus, elements: E, view, utils, store } = ctx;

  const names = {};
  // "nl" -> "Dutch" (in the language of the interface); an unknown code stays as it is
  function languageName(code) {
    try {
      names[view.lang] = names[view.lang] || new Intl.DisplayNames([view.lang], { type: "language" });
      return names[view.lang].of(code) || code;
    } catch (e) {
      return code;
    }
  }

  // The number of pairs of the next game: the setting, but not more than the file has
  function pairsInGame() {
    const wanted = Math.min(MAX_PAIRS, Math.max(MIN_PAIRS, Number(store.getSettings().pairsCount) || MIN_PAIRS));
    const n = view.set ? Math.min(wanted, activeIndices(view.set).length) : wanted;
    // Word Pairs fills a rectangle (see fitPairsCount)
    return store.getSettings().game === "pairs" ? fitPairsCount(n) : n;
  }

  const recordText = (count) => {
    const ms = view.set?.records?.[recordKey(count, store.getSettings().reverse === true)];
    return ms ? formatTime(ms) : "\u2014";
  };

  function renderSet() {
    const set = view.set;
    E.setBlock?.classList.toggle("is-empty", !set);
    E.setInfo?.classList.toggle("is-hidden", !set);
    E.wordsBtn?.classList.toggle("is-hidden", !set);
    if (!set) return;
    // "18" or, when some pairs are switched off in the word list, "15 / 18"
    const total = set.pairs.length;
    const active = total - (set.excluded || []).length;
    E.setName.textContent = set.name;
    E.setMeta.textContent = `${languageName(set.langA)} \u21C4 ${languageName(set.langB)} \u00B7 ${fill(view.texts.pairsCountText, { n: active === total ? total : `${active} / ${total}` })}`;
  }

  function renderReady() {
    const count = pairsInGame();
    E.readyRecordLabel.textContent = view.texts.recordLabel;
    E.readyRecordValue.textContent = recordText(count);
  }

  function renderResult() {
    const result = view.game.result;
    if (!result) return;
    // The time stays in the timer of the field; the number of checks of Word Rows stays above the field
    setTimer(result.ms);
    const isNew = result.newRecord;
    E.resultRecord.dataset.new = String(isNew);
    E.resultRecord.textContent = isNew ? view.texts.newRecord || "" : `${view.texts.recordLabel || ""}: ${formatTime(result.record)}`;
  }

  // The record in the settings window: for the number of pairs that is chosen there
  function renderRecordSettings() {
    if (!E.labelRecord) return;
    const count = pairsInGame();
    E.labelRecord.textContent = fill(view.texts.recordPairsLabel, { n: count });
    E.recordValue.textContent = view.set ? recordText(count) : "\u2014";
    if (E.resetRecordBtn) E.resetRecordBtn.disabled = !view.set || !Object.keys(view.set.records || {}).length;
  }

  function show(el, visible) {
    el?.classList.toggle("is-hidden", !visible);
  }

  // The switches "Random" (the ready screen of the games, Word Cards) show the order of the settings:
  // on = random, off = as in the file.
  function renderOrder() {
    const random = store.getSettings().order !== "sequential";
    document.querySelectorAll("[data-order-switch]").forEach((el) => {
      el.checked = random;
    });
  }

  // Which screen is on: everything is drawn from view.game and view.set
  function render() {
    renderOrder();
    const { state, tiles, selected } = view.game;
    renderSet();
    renderRecordSettings();
    // All words are learned: nothing to play, the screen with "Start again" stands in place of the game
    const learned = allLearned(view.set) && ["study", "choice", "ready"].includes(state);
    const playing = state === "playing";
    const paused = state === "paused";
    // The result screen keeps the layout of the game (the set and the tabs stay hidden), the field does not move
    const inGame = playing || paused || state === "finished";
    onGameActive?.(inGame); // "Back" of the phone leaves the game, as Esc does
    show(E.setBlock, !inGame);
    show(E.gameTabs, !inGame);
    const game = store.getSettings().game;
    const gameId = ["study", "choice", "rows"].includes(game) ? game : "pairs";
    // On a small phone the rounds of Word Pairs and Word Rows are played only in the full screen (there is no button for it)
    forceFull?.(inGame && ["pairs", "rows"].includes(gameId) && window.matchMedia("(pointer: coarse) and ((max-width: 575px) or (max-height: 500px))").matches);
    E.gameTabs?.querySelectorAll(".game-tab").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.game === gameId)));
    gameSwitch.update();
    if (inGame) gameSwitch.close();
    show(E.board, gameId === "pairs");
    show(E.rowsGame, gameId === "rows");
    E.screenPlaying?.classList.toggle("is-rows", gameId === "rows");
    document.body.classList.toggle("is-rows-playing", gameId === "rows" && playing);
    show(E.screenEmpty, state === "empty");
    show(E.screenLearned, learned);
    if (learned && E.learnedText) E.learnedText.textContent = fill(view.texts.learnedText, { n: view.set.pairs.length });
    show(E.studyGame, state === "study" && !learned);
    show(E.choiceGame, state === "choice" && !learned);
    if (state === "study" && !learned) study.build(view.game.study);
    else study.clear();
    if (state === "choice" && !learned) choice.build(view.game.choice);
    else choice.clear();
    const ready = state === "ready" && !learned;
    show(E.screenReady, ready);
    show(E.previewBar, ready);
    show(E.preview, ready);
    // The result screen shows the field of the finished game (it is not played any more)
    const finished = state === "finished";
    show(E.screenPlaying, playing || finished);
    E.screenPlaying?.classList.toggle("is-final", finished);
    show(E.screenPaused, paused);
    show(E.screenFinished, finished);
    if (ready) {
      renderReady();
      preview.build(gameId, pairsInGame());
    } else preview.clear();
    if (state === "finished") renderResult();
    // The tiles are not drawn during a pause: the words cannot be studied for free
    const shown = playing || finished;
    if (shown && gameId === "pairs") board.build(tiles, selected, finished);
    else board.clear();
    if (shown && gameId === "rows") rows.build(view.game.rows, finished);
    else rows.clear();
  }

  // The timer text follows the time of the timer. Every character has its own cell of a fixed width
  // (see .t-digit in game.css), so the digits stay in their places while the time runs.
  let timerText = "";
  function setTimer(ms) {
    const el = E.timerValue;
    if (!el) return;
    const text = formatTime(ms);
    if (text === timerText) return;
    const shape = (t) => t.replace(/\d/g, "0");
    if (shape(text) !== shape(timerText)) {
      el.replaceChildren(
        ...Array.from(text, (ch) => {
          const cellEl = document.createElement("span");
          cellEl.className = /\d/.test(ch) ? "t-digit" : "t-sep";
          cellEl.textContent = ch;
          return cellEl;
        }),
      );
    } else {
      Array.from(text).forEach((ch, i) => {
        if (ch !== timerText[i]) el.children[i].textContent = ch;
      });
    }
    timerText = text;
  }

  function bind() {
    bus.on(EventTypes.TIMER_TICK, ({ ms }) => setTimer(ms));
    E.gameTabs?.addEventListener("click", (e) => {
      const tab = e.target.closest(".game-tab");
      if (tab && tab.getAttribute("aria-selected") !== "true") bus.emit(EventTypes.GAME_SELECT, { id: tab.dataset.game });
    });
    document.querySelectorAll("[data-order-switch]").forEach((el) =>
      el.addEventListener("change", () => bus.emit(EventTypes.ORDER_SELECT, { order: el.checked ? "random" : "sequential" })),
    );
    E.startBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_START));
    E.learnedRestartBtn?.addEventListener("click", () => bus.emit(EventTypes.LEARNED_RESTART));
    E.learnedSetsBtn?.addEventListener("click", () => bus.emit(EventTypes.UI_SETS_MODAL_OPEN));
    E.againBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_START));
    E.resumeBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_RESUME));
    [E.finishBtn, E.barFinishBtn, E.rowsFinishBtn, E.pausedFinishBtn, E.closeBtn].forEach((btn) => btn?.addEventListener("click", () => bus.emit(EventTypes.GAME_ABORT)));
    E.resetRecordBtn?.addEventListener("click", () => {
      if (ctx.confirmAction("resetRecordConfirm")) bus.emit(EventTypes.RECORD_RESET);
    });

    bus.on(EventTypes.GAME_STATE, (game) => {
      view.game = game;
      if (game.set !== undefined) view.set = game.set;
      render();
    });
    // Records changed (a finished game, a reset): the lines with the record follow
    bus.on(EventTypes.SET_UPDATED, ({ set }) => {
      view.set = set;
      render();
    });
    bus.on(EventTypes.SET_CLOSED, () => {
      view.set = null;
      render();
    });
    bus.on(EventTypes.SET_LOADED, ({ set }) => {
      view.set = set;
      utils.log("Word set:", set.name, set.pairs.length);
    });
  }

  return { render, bind, languageName, pairsInGame };
}

// The screens of the main page: empty, ready, playing, paused, finished (one is shown, the others are hidden),
// the word set block, the timer and the record in the settings window.
import { activeIndices, formatTime } from "../core/wordset.js";
import { EventTypes } from "../core/event-types.js";
import { MAX_PAIRS, MIN_PAIRS } from "../core/config.js";

// "{n} pairs" + { n: 8 }
const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiScreens(ctx, { board, row, preview }) {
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
    return view.set ? Math.min(wanted, activeIndices(view.set).length) : wanted;
  }

  const recordText = (count) => {
    const ms = view.set?.records?.[count];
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
    const active = activeIndices(set).length;
    E.setName.textContent = set.name;
    E.setMeta.textContent = `${languageName(set.langA)} \u21C4 ${languageName(set.langB)} \u00B7 ${fill(view.texts.pairsCountText, { n: active === total ? total : `${active} / ${total}` })}`;
  }

  function renderReady() {
    const count = pairsInGame();
    E.readyRecordLabel.textContent = fill(view.texts.recordPairsLabel, { n: count });
    E.readyRecordValue.textContent = recordText(count);
  }

  function renderResult() {
    const result = view.game.result;
    if (!result) return;
    E.resultTime.textContent = formatTime(result.ms);
    const isNew = result.newRecord;
    E.resultRecord.dataset.new = String(isNew);
    E.resultRecord.textContent = isNew ? view.texts.newRecord || "" : `${view.texts.recordLabel || ""}: ${formatTime(result.record)}`;
    // Match Row: the number of checks
    if (E.resultChecks) {
      const has = Number.isInteger(result.checks);
      show(E.resultChecks, has);
      E.resultChecks.textContent = has ? fill(view.texts.rowChecksLabel, { n: result.checks }) : "";
    }
    renderPairs(result.indices || []);
  }

  // The words on the result screen as right pairs (the first language on the left, the second one on the right).
  // Setting "resultWords": "all" = all pairs of the file, the pairs of the game that is over are coloured, the others are not;
  // "game" = only the pairs of the game. `played` = places of the pairs of the game in the file.
  function renderPairs(played) {
    if (!E.resultPairs || !view.set) return;
    const inGame = new Set(played);
    const off = new Set(view.set.excluded || []);
    const onlyGame = store.getSettings().resultWords === "game";
    const cell = (text, side, lang, active, excluded) => {
      const el = document.createElement("div");
      el.className = `pair-cell${active ? " is-played" : ""}${excluded && !active ? " is-excluded" : ""}`;
      el.dataset.side = side;
      el.lang = lang;
      el.dir = "auto";
      el.textContent = text;
      return el;
    };
    const places = onlyGame ? played : view.set.pairs.map((_, i) => i);
    E.resultPairs.replaceChildren(
      ...places.flatMap((i) => {
        const [a, b] = view.set.pairs[i];
        return [cell(a, "A", view.set.langA, inGame.has(i), off.has(i)), cell(b, "B", view.set.langB, inGame.has(i), off.has(i))];
      }),
    );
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

  // Which screen is on: everything is drawn from view.game and view.set
  function render() {
    const { state, tiles, selected } = view.game;
    renderSet();
    renderRecordSettings();
    const playing = state === "playing";
    const paused = state === "paused";
    show(E.setBlock, !playing && !paused);
    show(E.gameTabs, !playing && !paused);
    const gameId = store.getSettings().game === "row" ? "row" : "cards";
    E.gameTabs?.querySelectorAll(".game-tab").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.game === gameId)));
    show(E.board, gameId === "cards");
    show(E.rowGame, gameId === "row");
    show(E.screenEmpty, state === "empty");
    show(E.screenReady, state === "ready");
    show(E.preview, state === "ready");
    show(E.screenPlaying, playing);
    show(E.screenPaused, paused);
    show(E.screenFinished, state === "finished");
    if (state === "ready") {
      renderReady();
      preview.build(gameId, pairsInGame());
    } else preview.clear();
    if (state === "finished") renderResult();
    // The tiles are not drawn during a pause: the words cannot be studied for free
    if (playing && gameId === "cards") board.build(tiles, selected);
    else board.clear();
    if (playing && gameId === "row") row.build(view.game.row);
    else row.clear();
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
    E.startBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_START));
    E.againBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_START));
    E.resumeBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_RESUME));
    [E.finishBtn, E.pausedFinishBtn, E.closeBtn].forEach((btn) => btn?.addEventListener("click", () => bus.emit(EventTypes.GAME_ABORT)));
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

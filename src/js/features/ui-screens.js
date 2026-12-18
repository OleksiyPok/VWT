// The screens of the main page: empty, ready, playing, paused, finished (one is shown, the others are hidden),
// the dictionary block, the timer and the record in the settings window.
import { activeIndices, formatTime } from "../core/dictionary.js";
import { EventTypes } from "../core/event-types.js";
import { MAX_PAIRS, MIN_PAIRS } from "../core/config.js";

// "{n} pairs" + { n: 8 }
const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiScreens(ctx, { board }) {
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
    return view.dict ? Math.min(wanted, activeIndices(view.dict).length) : wanted;
  }

  const recordText = (count) => {
    const ms = view.dict?.records?.[count];
    return ms ? formatTime(ms) : "\u2014";
  };

  function renderDictionary() {
    const dict = view.dict;
    E.dictBlock?.classList.toggle("is-empty", !dict);
    E.dictInfo?.classList.toggle("is-hidden", !dict);
    E.wordsBtn?.classList.toggle("is-hidden", !dict);
    if (!dict) return;
    // "18" or, when some pairs are switched off in the word list, "15 / 18"
    const total = dict.pairs.length;
    const active = activeIndices(dict).length;
    E.dictName.textContent = dict.name;
    E.dictMeta.textContent = `${languageName(dict.langA)} \u21C4 ${languageName(dict.langB)} \u00B7 ${fill(view.texts.pairsCountText, { n: active === total ? total : `${active} / ${total}` })}`;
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
    renderPairs(result.indices || []);
  }

  // The words on the result screen as right pairs (the first language on the left, the second one on the right).
  // Setting "resultWords": "all" = all pairs of the file, the pairs of the game that is over are coloured, the others are not;
  // "game" = only the pairs of the game. `played` = places of the pairs of the game in the file.
  function renderPairs(played) {
    if (!E.resultPairs || !view.dict) return;
    const inGame = new Set(played);
    const off = new Set(view.dict.excluded || []);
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
    const places = onlyGame ? played : view.dict.pairs.map((_, i) => i);
    E.resultPairs.replaceChildren(
      ...places.flatMap((i) => {
        const [a, b] = view.dict.pairs[i];
        return [cell(a, "A", view.dict.langA, inGame.has(i), off.has(i)), cell(b, "B", view.dict.langB, inGame.has(i), off.has(i))];
      }),
    );
  }

  // The record in the settings window: for the number of pairs that is chosen there
  function renderRecordSettings() {
    if (!E.labelRecord) return;
    const count = pairsInGame();
    E.labelRecord.textContent = fill(view.texts.recordPairsLabel, { n: count });
    E.recordValue.textContent = view.dict ? recordText(count) : "\u2014";
    if (E.resetRecordBtn) E.resetRecordBtn.disabled = !view.dict || !Object.keys(view.dict.records || {}).length;
  }

  function show(el, visible) {
    el?.classList.toggle("is-hidden", !visible);
  }

  // Which screen is on: everything is drawn from view.game and view.dict
  function render() {
    const { state, tiles, selected } = view.game;
    renderDictionary();
    renderRecordSettings();
    const playing = state === "playing";
    const paused = state === "paused";
    show(E.dictBlock, !playing && !paused);
    show(E.screenEmpty, state === "empty");
    show(E.screenReady, state === "ready");
    show(E.screenPlaying, playing);
    show(E.screenPaused, paused);
    show(E.screenFinished, state === "finished");
    if (state === "ready") renderReady();
    if (state === "finished") renderResult();
    // The tiles are not drawn during a pause: the words cannot be studied for free
    if (playing) board.build(tiles, selected);
    else board.clear();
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
    E.startBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_START));
    E.againBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_START));
    E.resumeBtn?.addEventListener("click", () => bus.emit(EventTypes.GAME_RESUME));
    [E.finishBtn, E.pausedFinishBtn, E.closeBtn].forEach((btn) => btn?.addEventListener("click", () => bus.emit(EventTypes.GAME_ABORT)));
    E.resetRecordBtn?.addEventListener("click", () => {
      if (ctx.confirmAction("resetRecordConfirm")) bus.emit(EventTypes.RECORD_RESET);
    });

    bus.on(EventTypes.GAME_STATE, (game) => {
      view.game = game;
      if (game.dict !== undefined) view.dict = game.dict;
      render();
    });
    // Records changed (a finished game, a reset): the lines with the record follow
    bus.on(EventTypes.DICT_UPDATED, ({ dict }) => {
      view.dict = dict;
      render();
    });
    bus.on(EventTypes.DICT_LOADED, ({ dict }) => {
      view.dict = dict;
      utils.log("Dictionary:", dict.name, dict.pairs.length);
    });
  }

  return { render, bind, languageName, pairsInGame };
}

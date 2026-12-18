// Names of the events of the event bus
export const EventTypes = Object.freeze({
  APP_INIT: "app:init",
  APP_CLOSED: "app:closed",

  CONFIG_LOADED: "app:config:loaded",

  SETTINGS_SAVE: "settings:save",
  SETTINGS_RESET: "settings:resetToDefaults",
  SETTINGS_APPLY_TO_UI: "settings:applyToUI",

  UI_TEXTS_UPDATE: "ui:texts:update",
  UI_TRANSLATE: "ui:translate",

  UI_HELP_MODAL_OPEN: "ui:helpModal:open",
  UI_HELP_MODAL_CLOSE: "ui:helpModal:close",
  UI_SETTINGS_MODAL_OPEN: "ui:settingsModal:open",
  UI_SETTINGS_MODAL_CLOSE: "ui:settingsModal:close",
  UI_WORDS_MODAL_OPEN: "ui:wordsModal:open",
  UI_WORDS_MODAL_CLOSE: "ui:wordsModal:close",
  UI_ABOUT_MODAL_OPEN: "ui:aboutModal:open",
  UI_ABOUT_MODAL_CLOSE: "ui:aboutModal:close",

  // A file was chosen and read: { name, text } (file-loader.js)
  FILE_READ: "dict:fileRead",
  // The dictionary to keep (already checked): { dict }. The store saves it and answers with DICT_LOADED
  DICT_LOAD: "dict:load",
  // A dictionary is now current (loaded from a file or restored from localStorage): { dict, restored }
  DICT_LOADED: "dict:loaded",
  // Records or the position in the file changed: { dict }
  DICT_UPDATED: "dict:updated",
  // A pair is switched on or off in the word list: { index, included } (index = place in the file)
  WORD_TOGGLE: "dict:wordToggle",
  // The file cannot be used: { key } (key = key of the text in src/i18n)
  DICT_ERROR: "dict:error",

  // Commands of the buttons and the keys
  GAME_START: "game:start", // a new game (the next set of words)
  GAME_PAUSE: "game:pause", // the page is hidden
  GAME_RESUME: "game:resume", // "Continue"
  GAME_ABORT: "game:abort", // "Finish" (the result is not saved) and "Close"
  TILE_TAP: "game:tileTap", // { id }

  // What the game reports
  // { state: "empty" | "ready" | "playing" | "paused" | "finished", tiles, count, ms, newRecord, record }
  GAME_STATE: "game:state",
  // A tile is selected or the selection is removed: { id, selected }
  TILE_SELECT: "game:tileSelect",
  MATCH_OK: "game:matchOk", // { ids }
  MATCH_FAIL: "game:matchFail", // { ids }
  GAME_END: "game:end", // { completed, ms, newRecord }
  RECORD_RESET: "game:recordReset", // the records of the dictionary are cleared

  TIMER_START: "timer:start",
  TIMER_PAUSE: "timer:pause",
  TIMER_RESUME: "timer:resume",
  TIMER_STOP: "timer:stop",
  TIMER_RESET: "timer:reset",
  TIMER_TICK: "timer:tick", // { ms }
  TIMER_STOPPED: "timer:stopped", // { ms }

  // A tile was tapped (not removed): the word can be pronounced: { text, lang, side }
  SPEAK: "audio:speak",
  // The voices of the browser: { voices: [{ name, lang }] }
  VOICES_LOADED: "voices:loaded",
  VOICES_CHANGED: "voices:changed",
});

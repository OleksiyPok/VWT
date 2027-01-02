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
  UI_GAME_SETTINGS_OPEN: "ui:gameSettings:open",
  UI_GAME_SETTINGS_CLOSE: "ui:gameSettings:close",
  UI_ABOUT_MODAL_OPEN: "ui:aboutModal:open",
  UI_ABOUT_MODAL_CLOSE: "ui:aboutModal:close",

  // A file was chosen and read: { name, text } (file-loader.js)
  FILE_READ: "set:fileRead",
  SETS_EXPORT: "set:export", // { ids, share? }: the store answers with SETS_EXPORT_READY
  SETS_EXPORT_READY: "set:exportReady", // { files: [{ path, text }], share? }
  // Many sets at once (files, a folder, a ZIP): first a preview, then the user agrees (nothing opens)
  SET_IMPORT_PREVIEW: "set:importPreview", // { sets, bad, badNames }: what was read; nothing is added yet
  IMPORT_PREVIEW: "set:importPreviewReady", // { items: [{ name, folder, pairs, same }], bad, badNames }: for the window of the check
  SET_IMPORT: "set:import", // the user agreed: the sets of the last preview are added
  // The word set to keep (already checked): { set }. The store saves it and answers with SET_LOADED
  SET_LOAD: "set:load",
  // The user chose a set of the history: { id }
  SET_OPEN: "set:open",
  // Delete one set from the history: { id }; delete the whole history
  SET_REMOVE_MANY: "set:removeMany", // { ids }
  SETS_HISTORY_CLEAR: "set:clearHistory", // the list "Recent" gets empty, the sets stay
  SET_MOVE: "set:move", // { ids, folder }: the sets go to a folder (a list of names; [] = the top)
  SET_EDIT_REQUEST: "set:editRequest", // { id }: the store answers with SET_EDIT_TEXT
  SET_EDIT_TEXT: "set:editText", // { id, text }: the set as the text of a file
  SET_EDITED: "set:edited", // { id }: the changed text was accepted
  SET_EDIT: "set:edit", // { id, text }: the user changed the text of the set
  SET_RENAME: "set:rename", // { id, name }
  FOLDER_CREATE: "folder:create", // { folder }
  FOLDER_RENAME: "folder:rename", // { folder, name }: the last name of the folder changes
  FOLDER_MOVE: "folder:move", // { folder, to }: the folder with its content goes into the folder "to" ([] = the top)
  FOLDER_DELETE: "folder:delete", // { folder }: the sets of it go one level up
  SETS_RESTORE: "set:restore", // the deleted sets of the folder come back
  // The history changed (a new order, a set added or deleted): { items: [{ id, name, langA, langB, pairs, source }], currentId }
  SETS_CHANGED: "set:historyChanged",
  // There is no current set any more (the last one was deleted)
  SET_CLOSED: "set:closed",
  UI_SETS_MODAL_OPEN: "ui:setsModal:open",
  UI_SETS_MODAL_CLOSE: "ui:setsModal:close",
  // A word set is now current (loaded from a file or restored from localStorage): { set, restored }
  SET_LOADED: "set:loaded",
  // Records or the position in the file changed: { set }
  SET_UPDATED: "set:updated",
  // A pair is switched on or off in the word list: { index, included } (index = place in the file)
  WORD_STREAK: "set:wordStreak", // { game, index, correct, after }: the right answers of a word in a row; after `after` of them it is switched off
  STREAK_RESET: "set:streakReset", // { game, all }: the counts of right answers start anew (of the current set, or of all sets); the switched off words stay off
  LEARNED_RESTART: "set:learnedRestart", // the screen "All words learned": every word is on again, the counts start anew
  WORDS_ENABLE_ALL: "set:wordsEnableAll", // every word of the set is switched on
  WORD_TOGGLE: "set:wordToggle",
  // The file cannot be used: { key, params? } (key = key of the text in src/i18n, params fill its {n} places)
  SET_ERROR: "set:error",

  // Commands of the buttons and the keys
  GAME_START: "game:start", // a new game (the next set of words)
  GAME_PAUSE: "game:pause", // the page is hidden
  GAME_RESUME: "game:resume", // "Continue"
  GAME_ABORT: "game:abort", // "Finish" (the result is not saved) and "Close"
  TILE_TAP: "game:tileTap", // { id }
  GAME_SELECT: "game:select", // the user chose a game: { id } (one of GAME_IDS)
  // Word Rows (the pool = the words on the right): a word of the pool or a place was tapped, "Check", "Reset all"
  ROWS_WORD: "rows:word", // { word } word = place in the round of the pair the word belongs to
  ROWS_LEFT: "rows:left", // { index } a word of the first language is tapped (it is pronounced)
  ROWS_SLOT: "rows:slot", // { slot }
  ROWS_RETURN: "rows:return", // { slot } the word of the place goes back to the pool
  ROWS_CHECK: "rows:check",
  ROWS_RESET: "rows:reset",

  // Word Cards: the card is turned, the next card; the order of the words is chosen on the button of the game
  STUDY_TURN: "study:turn",
  STUDY_NEXT: "study:next",
  STUDY_PREV: "study:prev",
  STUDY_TOGGLE_WORD: "study:toggleWord", // the key Space: switch the word on the card off / on
  STUDY_RESTART: "study:restart", // "Start from the beginning": the first word of the file
  CHOICE_CHOOSE: "choice:choose", // { option } one of the translations is tapped
  CHOICE_RESTART: "choice:restart", // the first word of the file, the score from zero (order of the file only)
  CHOICE_TOGGLE_WORD: "choice:toggleWord", // Space: the word is switched off / on
  CHOICE_SAY: "choice:say", // the word of the question is tapped
  CHOICE_NEXT: "choice:next", // a tap on the field after the answer: the next word at once
  GAME_SETTING: "game:setting", // { key, value }: a setting of the game that is chosen
  ORDER_SELECT: "game:orderSelect", // { order: "random" | "sequential" }
  // The place in the file of a game without a result is saved: { game, position }
  GAME_PROGRESS: "game:progress",

  // What the game reports
  // { state: "empty" | "ready" | "playing" | "paused" | "finished", tiles, count, ms, newRecord, record }
  GAME_STATE: "game:state",
  // A tile is selected or the selection is removed: { id, selected }
  TILE_SELECT: "game:tileSelect",
  MATCH_OK: "game:matchOk", // { ids }
  MATCH_FAIL: "game:matchFail", // { ids }
  GAME_END: "game:end", // { game, completed, ms, newRecord }
  RECORD_RESET: "game:recordReset", // the records of the word set are cleared

  TIMER_START: "timer:start",
  TIMER_PAUSE: "timer:pause",
  TIMER_RESUME: "timer:resume",
  TIMER_STOP: "timer:stop",
  TIMER_RESET: "timer:reset",
  TIMER_TICK: "timer:tick", // { ms }
  TIMER_STOPPED: "timer:stopped", // { ms }

  // A tile was tapped (not removed): the word can be pronounced: { text, lang, side }
  SPEAK: "audio:speak",
  // The button "Pronounce": the word is said also when "Speech" is off
  SPEAK_AGAIN: "audio:speakAgain",
  // Whether there is a tapped word to say again: { ready }
  SPEAK_READY: "audio:speakReady",
  // The voices of the browser: { voices: [{ name, lang }] }
  VOICES_LOADED: "voices:loaded",
  VOICES_CHANGED: "voices:changed",
});

// Elements of the page (found once by selector) and the state shared by the ui-*.js modules.
export const SELECTORS = {
  helpAppBtn: "#helpAppBtn",
  helpAppModal: "#helpAppModal",
  helpAppCloseBtn: "#helpAppCloseBtn",
  helpAppContent: "#helpAppContent",
  helpTitle: "#helpTitle",
  settingsAppBtn: "#settingsAppBtn",
  settingsAppModal: "#settingsAppModal",
  settingsAppCloseBtn: "#settingsAppCloseBtn",
  settingsTitle: "#settingsTitle",
  uiLangSelect: "#uiLangSelect",
  themaModeSelect: "#themaModeSelect",
  themaModeBtn: "#themaModeBtn",
  themaModeIcon: "#themaModeIcon",
  themaSelect: "#themaSelect",
  resetSettingsBtn: "#resetSettingsBtn",
  developerPanel: "#developer",

  // The game settings
  pairsSelect: "#pairsSelect",
  orderSelect: "#orderSelect",
  speechCheck: "#speechCheck",
  soundOkCheck: "#soundOkCheck",
  soundFailCheck: "#soundFailCheck",
  colorByLangCheck: "#colorByLangCheck",
  gameArea: "#gameArea",
  voiceASelect: "#voiceASelect",
  voiceBSelect: "#voiceBSelect",
  voiceAGroup: "#voiceAGroup",
  voiceBGroup: "#voiceBGroup",
  labelVoiceA: "#labelVoiceA",
  labelVoiceB: "#labelVoiceB",
  labelRecord: "#labelRecord",
  recordValue: "#recordValue",
  resetRecordBtn: "#resetRecordBtn",

  // The main page
  setBlock: "#setBlock",
  setInfo: "#setInfo",
  setName: "#setName",
  setMeta: "#setMeta",
  loadFileBtn: "#loadFileBtn",
  setsBtn: "#setsBtn",
  setsAppModal: "#setsAppModal",
  setsAppCloseBtn: "#setsAppCloseBtn",
  setsList: "#setsList",
  setsEmpty: "#setsEmpty",
  setsRestoreBtn: "#setsRestoreBtn",
  setsViewTools: "#setsViewTools",
  setsManageBtn: "#setsManageBtn",
  setsManageTools: "#setsManageTools",
  setsBackBtn: "#setsBackBtn",
  setsBar: "#setsBar",
  setsSelectAllCheck: "#setsSelectAllCheck",
  setsDeleteBtn: "#setsDeleteBtn",
  maxPairsSelect: "#maxPairsSelect",
  wordsBtn: "#wordsBtn",
  wordsAppModal: "#wordsAppModal",
  wordsAppCloseBtn: "#wordsAppCloseBtn",
  wordsCount: "#wordsCount",
  gameTabs: "#gameTabs",
  flipGame: "#flipGame",
  flipCard: "#flipCard",
  flipFront: "#flipFront",
  flipBack: "#flipBack",
  flipNextBtn: "#flipNextBtn",
  flipPrevBtn: "#flipPrevBtn",
  flipBothCheck: "#flipBothCheck",
  flipRestartBtn: "#flipRestartBtn",
  rowGame: "#rowGame",
  rowBoard: "#rowBoard",
  rowChecks: "#rowChecks",
  rowCheckBtn: "#rowCheckBtn",
  rowResetBtn: "#rowResetBtn",
  rowPoolSelect: "#rowPoolSelect",
  wordsLangs: "#wordsLangs",
  wordsLangA: "#wordsLangA",
  wordsLangB: "#wordsLangB",
  wordsList: "#wordsList",
  fileInput: "#fileInput",
  screenEmpty: "#screenEmpty",
  screenReady: "#screenReady",
  screenPlaying: "#screenPlaying",
  screenPaused: "#screenPaused",
  screenFinished: "#screenFinished",
  readyRecordLabel: "#readyRecordLabel",
  readyRecordValue: "#readyRecordValue",
  startBtn: "#startBtn",
  timerValue: "#timerValue",
  board: "#board",
  preview: "#preview",
  previewBoard: "#previewBoard",
  finishBtn: "#finishBtn",
  resumeBtn: "#resumeBtn",
  pausedFinishBtn: "#pausedFinishBtn",
  resultRecord: "#resultRecord",
  againBtn: "#againBtn",
  closeBtn: "#closeBtn",
};

// ctx = { bus, store, config, utils, langLoader, elements, view } is passed to every ui-*.js module
export function createUiContext({ bus, store, config, utils, langLoader }) {
  return {
    bus,
    store,
    config,
    utils,
    langLoader,
    elements: {},
    // What the page shows now (kept here, not read back from the DOM)
    view: {
      texts: {}, // texts of the selected interface language
      lang: "en", // language of the interface
      set: null, // the current word set
      game: { state: "empty", tiles: [], selected: null, count: 0, result: null }, // the last GAME_STATE
      voices: [], // voices of the browser: [{ name, lang }]
    },
  };
}

export function cacheElements({ elements }) {
  for (const key in SELECTORS) elements[key] = document.querySelector(SELECTORS[key]) || null;
}

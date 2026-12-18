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
  resultWordsSelect: "#resultWordsSelect",
  speechCheck: "#speechCheck",
  soundOkCheck: "#soundOkCheck",
  soundFailCheck: "#soundFailCheck",
  colorByLangCheck: "#colorByLangCheck",
  gameArea: "#gameArea",
  resultPairs: "#resultPairs",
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
  dictBlock: "#dictBlock",
  dictInfo: "#dictInfo",
  dictName: "#dictName",
  dictMeta: "#dictMeta",
  loadFileBtn: "#loadFileBtn",
  wordsBtn: "#wordsBtn",
  wordsAppModal: "#wordsAppModal",
  wordsAppCloseBtn: "#wordsAppCloseBtn",
  wordsCount: "#wordsCount",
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
  finishBtn: "#finishBtn",
  resumeBtn: "#resumeBtn",
  pausedFinishBtn: "#pausedFinishBtn",
  resultTime: "#resultTime",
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
      dict: null, // the current dictionary
      game: { state: "empty", tiles: [], selected: null, count: 0, result: null }, // the last GAME_STATE
      voices: [], // voices of the browser: [{ name, lang }]
    },
  };
}

export function cacheElements({ elements }) {
  for (const key in SELECTORS) elements[key] = document.querySelector(SELECTORS[key]) || null;
}

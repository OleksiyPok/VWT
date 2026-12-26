// Constants and the default settings (config/config.json).

// Shown on the main screen (change it with every change of the app)
export const APP_VERSION = "1.2.15";

// Key of the saved settings in localStorage
export const STORAGE_KEY = "VWT-settings";

// Key of the word sets in localStorage: the history of the sets, each with its words, position, records and switched off pairs
export const SETS_KEY = "VWT-sets";

// Built-in word sets: the folder (files in the same format as a file of the user) and the list of the files in it
export const BUILTIN_SETS_DIR = "sets/";
export const BUILTIN_SETS_INDEX = "sets/index.json";

// A file with the words is refused above this size (bytes); the largest number of pairs is a setting (MAX_PAIRS_OPTIONS)
export const MAX_SET_BYTES = 64 * 1024;

// The games of the app (ids): "study" = Word Cards, "choice" = Word Choice, "pairs" = Word Pairs, "rows" = Word Rows. Every game keeps its own records and position in the file
export const GAME_IDS = ["study", "choice", "pairs", "rows"];

// Number of pairs in one game (settings). Only the numbers that fill a rectangle of the tiles of Word Pairs
// in 3 or 4 columns without a gap: 8 tiles = 4x2, 12 = 3x4, 16 = 4x4, 18 = 3x6, 20 = 4x5
// (5 pairs would be 5 columns of 70 px, 7 pairs would have a corner)
export const PAIR_OPTIONS = [4, 6, 8, 9, 10];
export const MIN_PAIRS = PAIR_OPTIONS[0];
export const MAX_PAIRS = PAIR_OPTIONS[PAIR_OPTIONS.length - 1];

// How long a wrong pair stays highlighted, and the flash of a right pair before it disappears (ms)
export const MISMATCH_MS = 500;
export const MATCH_FLASH_MS = 250;

// The last tiles disappear first, then the screen of the result appears (ms)
export const FINISH_DELAY_MS = 350;

// Folder of the help pages
export const HELP_DIR = "docs/help/";

// Languages of the help pages (docs/help/help.<lang>.html); a missing page is replaced by the English one
export const HELP_LANGS = [
  "ar",
  "cs",
  "de",
  "en",
  "es",
  "fr",
  "it",
  "nl",
  "pl",
  "pt",
  "ru",
  "tr",
  "uk",
];

// Language chosen in the help window
export const HELP_LANGUAGE_KEY = "VWT-help-language";

// Default settings come only from config/config.json.
// config.json: common values; the "mobile" block overrides them on phones and tablets.
export function createConfig() {
  const PATHS = {
    CONFIG: "config/config.json",
    UI_TEXTS_DIR: "src/i18n",
  };
  // Languages of the interface (src/i18n)
  const UI_LANGS = Object.freeze([
    "ar",
    "cs",
    "de",
    "en",
    "es",
    "fr",
    "it",
    "nl",
    "pl",
    "pt",
    "ru",
    "tr",
    "uk",
  ]);
  async function load() {
    const res = await fetch(PATHS.CONFIG, { cache: "no-store" });
    if (!res.ok) throw new Error(`${PATHS.CONFIG}: ${res.status}`);
    const { mobile, ...common } = await res.json();
    const isMobile = /Mobi|Android|iPhone|iPad|Windows Phone|IEMobile/i.test(
      navigator.userAgent || ""
    );
    return { ...common, ...(isMobile ? mobile || {} : {}) };
  }

  return { PATHS, UI_LANGS, load };
}

// The text for an AI client: asks for a word set in the file format of the program.
// The text is always English (it works the same in every AI); the form around it follows the interface language.
export const PROMPT_LANGS = ["nl", "en", "de", "fr", "es", "it", "pt", "pl", "cs", "uk", "ru", "tr", "ar", "sv", "da", "no", "fi", "el", "hu", "ro", "bg", "hr", "sr", "sk", "sl", "lt", "lv", "et", "ja", "ko", "zh", "hi", "he"];

let english = null;
function englishName(code) {
  try {
    english = english || new Intl.DisplayNames(["en"], { type: "language" });
    return english.of(code) || code;
  } catch (e) {
    return code;
  }
}

// A file name: only letters, digits, space and . _ -
export function cleanFileName(text) {
  return String(text || "")
    .replace(/\.txt$/i, "")
    .replace(/[^\p{L}\p{N} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

// "travelling in the mountains" -> "Travelling in the mountains 01"
export function suggestFileName(topic) {
  const base = cleanFileName(topic);
  return base ? `${base.charAt(0).toUpperCase()}${base.slice(1)} 01` : "";
}

export function buildPrompt({ langA, langB, topic, count, name }) {
  const a = englishName(langA);
  const b = englishName(langB);
  const lines = [
    `Make a ${a} vocabulary list with ${b} translations.`,
    `Topic: ${String(topic).trim()}`,
    `Exactly ${count} pairs.`,
    "",
    "Reply with one code block only:",
    `- line 1: ${langA};${langB}`,
    `- then one pair per line: ${a};${b}`,
    "",
    "Use real words or short phrases on the topic, correct spelling, base forms, the usual translation.",
    'No duplicates, numbering, empty lines or ";" inside a word.',
    "",
    `File name: ${name || "Words 01"}.txt (UTF-8)`,
  ];
  return lines.join("\n");
}

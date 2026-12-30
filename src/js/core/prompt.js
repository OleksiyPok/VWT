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
  const a = `${englishName(langA)} (${langA})`;
  const b = `${englishName(langB)} (${langB})`;
  const lines = [
    `Create a vocabulary list for learning ${englishName(langA)}. Translation language: ${englishName(langB)}.`,
    `Topic: ${String(topic).trim()}`,
    `Number of pairs: exactly ${count}.`,
    "",
    "Answer with the file content only: one code block, nothing before or after it.",
    "Format:",
    `- Line 1 is exactly: ${langA};${langB}`,
    `- Then one pair per line: a word or short phrase in ${a};its translation in ${b}`,
    "- The separator is a semicolon (;). Do not use a semicolon inside a word or translation.",
    "- No empty lines, numbering, headings, comments or explanations.",
    "",
    "Rules:",
    "- Every word must be directly about the topic. No generic words.",
    "- No duplicates and no near-duplicates (the same word in another form).",
    "- Correct standard spelling. Use base forms: nouns in the singular, verbs in the infinitive.",
    "- Use only words that really exist. If you are not sure about a word, leave it out and take another.",
    "- Short, accurate translations (the most usual meaning in this topic).",
    "",
    `Suggested file name: ${name || "Words 01"}.txt (UTF-8)`,
  ];
  return lines.join("\n");
}

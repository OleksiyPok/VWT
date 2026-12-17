// Helpers for the list of the voices. Pure functions.

// "nl-NL" -> "nl"
export const baseLang = (code) => String(code || "").split(/[-_]/)[0].toLowerCase();

// The voices ({ name, lang }) that speak the language
export function voicesForLang(voices, lang) {
  const base = baseLang(lang);
  return voices.filter((v) => baseLang(v.lang) === base);
}

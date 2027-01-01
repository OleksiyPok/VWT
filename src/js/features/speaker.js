// Pronounces the word of a tapped tile, if "Speech" is on. A new word cancels the previous one,
// so the next tap is never blocked.
import { EventTypes } from "../core/event-types.js";
import { baseLang, voicesForLang } from "../core/voice-list.js";

export function createSpeaker({ bus, store }) {
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;

  // The voice chosen in the settings; if there is none (or it is for another language), the best one of the language
  function pickVoice(lang, side) {
    const all = synth.getVoices();
    const candidates = voicesForLang(all, lang);
    const settings = store.getSettings();
    const own = settings.voices?.[baseLang(lang)];
    const wanted = own !== undefined ? own : settings[side === "A" ? "voiceA" : "voiceB"];
    const chosen = wanted && candidates.find((v) => v.name === wanted);
    if (chosen) return chosen;
    const exact = candidates.filter((v) => v.lang.toLowerCase().replace("_", "-") === String(lang).toLowerCase());
    return [...exact, ...candidates].find((v) => v.default) || exact[0] || candidates[0] || null;
  }

  // The last tapped word of the matching games (the button "Pronounce" says it again)
  let last = null;
  let game = store.getSettings().game;
  const matching = () => ["pairs", "rows"].includes(store.getSettings().game);

  function keep(word) {
    last = word;
    bus.emit(EventTypes.SPEAK_READY, { ready: Boolean(word) });
  }

  // `quiet`: the word is only kept for the button "Pronounce"
  function speak({ text, lang, side, force, quiet }) {
    if (matching() && !force) keep({ text, lang, side });
    if (!synth || (!force && (quiet || !store.getSettings().speech))) return;
    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      const voice = pickVoice(lang, side);
      if (voice) utterance.voice = voice;
      synth.speak(utterance);
    } catch (e) {
      console.warn("Speech failed:", e);
    }
  }

  const stop = () => {
    try {
      synth?.cancel();
    } catch (e) {}
  };

  bus.on(EventTypes.SPEAK, speak);
  bus.on(EventTypes.SPEAK_AGAIN, () => {
    if (matching() && last) speak({ ...last, force: true });
  });
  bus.on(EventTypes.GAME_START, () => keep(null));
  bus.on(EventTypes.GAME_ABORT, () => keep(null));
  bus.on(EventTypes.SET_LOADED, () => keep(null));
  bus.on(EventTypes.SETTINGS_SAVE, () => {
    if (store.getSettings().game === game) return;
    game = store.getSettings().game;
    keep(null);
  });
  // The last word is spoken to the end when the round is finished; a game that is left stops the voice
  bus.on(EventTypes.GAME_END, ({ completed }) => !completed && stop());
  bus.on(EventTypes.GAME_PAUSE, stop);
}

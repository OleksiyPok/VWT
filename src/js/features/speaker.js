// Pronounces the word of a tapped tile, if "Speech" is on. A new word cancels the previous one,
// so the next tap is never blocked.
import { EventTypes } from "../core/event-types.js";
import { voicesForLang } from "../core/voice-list.js";

export function createSpeaker({ bus, store }) {
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;

  // The voice chosen in the settings; if there is none (or it is for another language), the best one of the language
  function pickVoice(lang, side) {
    const all = synth.getVoices();
    const candidates = voicesForLang(all, lang);
    const wanted = store.getSettings()[side === "A" ? "voiceA" : "voiceB"];
    const chosen = wanted && candidates.find((v) => v.name === wanted);
    if (chosen) return chosen;
    const exact = candidates.filter((v) => v.lang.toLowerCase().replace("_", "-") === String(lang).toLowerCase());
    return [...exact, ...candidates].find((v) => v.default) || exact[0] || candidates[0] || null;
  }

  function speak({ text, lang, side }) {
    if (!synth || !store.getSettings().speech) return;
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
  bus.on(EventTypes.GAME_END, stop);
  bus.on(EventTypes.GAME_PAUSE, stop);
}

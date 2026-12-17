// The list of the voices of the browser (they may appear a little later than the page).
import { EventTypes } from "../core/event-types.js";

export function createVoices({ bus }) {
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;

  function publish(event) {
    const voices = (synth?.getVoices() || []).map((v) => ({ name: v.name, lang: v.lang }));
    bus.emit(event, { voices });
  }

  async function load() {
    if (!synth) return;
    if ("onvoiceschanged" in synth) synth.onvoiceschanged = () => publish(EventTypes.VOICES_CHANGED);
    publish(EventTypes.VOICES_LOADED);
    // Some browsers fill the list after a while
    for (let i = 0; i < 10 && !synth.getVoices().length; i++) {
      await new Promise((r) => setTimeout(r, 200));
    }
    publish(EventTypes.VOICES_CHANGED);
  }

  return { load };
}

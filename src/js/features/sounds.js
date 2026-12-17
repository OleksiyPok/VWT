// Short signals (Web Audio, no files): a right pair, a mistake, the end of the game.
// Settings: "soundOk" for a right pair and for the end of the game, "soundFail" for a mistake.
// A new sound cuts the previous one, so the next tap is never blocked.
import { EventTypes } from "../core/event-types.js";

// [frequency in Hz, start in s, length in s]
const SOUNDS = {
  ok: { wave: "sine", volume: 0.2, notes: [[660, 0, 0.07], [880, 0.07, 0.1]] },
  fail: { wave: "triangle", volume: 0.22, notes: [[200, 0, 0.14], [150, 0.1, 0.16]] },
  end: { wave: "sine", volume: 0.2, notes: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.25]] },
};

export function createSounds({ bus, store }) {
  let context = null;
  let playing = []; // oscillators of the sound that is playing now

  function getContext() {
    if (!context) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      try {
        context = new Ctx();
      } catch (e) {
        return null;
      }
    }
    if (context.state === "suspended") context.resume?.();
    return context;
  }

  function stopAll() {
    playing.forEach((o) => {
      try {
        o.stop();
      } catch (e) {}
    });
    playing = [];
  }

  function play(name) {
    const settings = store.getSettings();
    if (!(name === "fail" ? settings.soundFail : settings.soundOk)) return;
    const sound = SOUNDS[name];
    const ctx = getContext();
    if (!sound || !ctx) return;
    stopAll();
    const t0 = ctx.currentTime;
    sound.notes.forEach(([freq, start, length]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = sound.wave;
      osc.frequency.value = freq;
      // A short fade avoids clicks
      gain.gain.setValueAtTime(0.0001, t0 + start);
      gain.gain.exponentialRampToValueAtTime(sound.volume, t0 + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + start);
      osc.stop(t0 + start + length + 0.02);
      playing.push(osc);
    });
  }

  bus.on(EventTypes.MATCH_OK, () => play("ok"));
  bus.on(EventTypes.MATCH_FAIL, () => play("fail"));
  bus.on(EventTypes.GAME_END, ({ completed }) => completed && play("end"));
}

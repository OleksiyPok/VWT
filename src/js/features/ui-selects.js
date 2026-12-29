// The lists of the voices (one for each language of the word set) in the settings window.
import { EventTypes } from "../core/event-types.js";
import { baseLang, voicesForLang } from "../core/voice-list.js";

const fill = (template, values) => String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));

export function createUiSelects(ctx, { languageName }) {
  const { bus, elements: E, view, store } = ctx;
  const synthSupported = "speechSynthesis" in window;
  // The voices that the user has chosen in this session, by language (they are not lost while the list is empty)
  const chosen = {};

  const sides = [
    { key: "voiceA", select: () => E.voiceASelect, group: () => E.voiceAGroup, label: () => E.labelVoiceA, lang: () => view.set?.langA },
    { key: "voiceB", select: () => E.voiceBSelect, group: () => E.voiceBGroup, label: () => E.labelVoiceB, lang: () => view.set?.langB },
  ];

  function render() {
    const settings = store.getSettings();
    sides.forEach(({ key, select, group, label, lang }) => {
      const el = select();
      if (!el) return;
      const code = lang();
      group()?.classList.toggle("setting-off", !synthSupported || !code);
      if (!code) return;
      label().textContent = fill(view.texts.voiceLabel, { lang: languageName(code) });
      const voices = voicesForLang(view.voices, code);
      el.replaceChildren(new Option(view.texts.voiceAuto || "Auto", ""), ...voices.map((v) => new Option(`${v.name} (${v.lang})`, v.name)));
      const base = baseLang(code);
      const wanted = chosen[base] ?? settings.voices?.[base] ?? settings[key] ?? "";
      el.value = voices.some((v) => v.name === wanted) ? wanted : "";
    });
  }

  // The voices of the settings, one for each language: a voice is taken from the list only if the user changed it (see `chosen`)
  function read(current) {
    return { voices: { ...(current.voices || {}), ...chosen } };
  }

  function reset() {
    Object.keys(chosen).forEach((k) => delete chosen[k]);
  }

  function bind() {
    sides.forEach(({ select, lang }) => {
      select()?.addEventListener("change", (e) => {
        if (lang()) chosen[baseLang(lang())] = e.target.value;
        bus.emit(EventTypes.SETTINGS_APPLY_TO_UI, { saveFromUI: true });
      });
    });
    const onVoices = ({ voices }) => {
      view.voices = voices;
      render();
    };
    bus.on(EventTypes.VOICES_LOADED, onVoices);
    bus.on(EventTypes.VOICES_CHANGED, onVoices);
    bus.on(EventTypes.SET_LOADED, render);
    bus.on(EventTypes.SET_CLOSED, render);
  }

  return { render, read, reset, bind };
}

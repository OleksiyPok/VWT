// Entry point: creates the modules and connects them.

import { createConfig } from "./core/config.js";
import { createEventBus } from "./core/event-bus.js";
import { createLangLoader } from "./core/i18n.js";
import { createState } from "./core/state.js";
import { Utils } from "./core/utils.js";
import { createApp } from "./features/app.js";
import { createDeveloper } from "./features/developer.js";
import { createSetStore } from "./features/set-store.js";
import { createFileLoader } from "./features/file-loader.js";
import { createPairs } from "./features/pairs.js";
import { createRows } from "./features/rows.js";
import { createStudy } from "./features/study.js";
import { createChoice } from "./features/choice.js";
import { createSounds } from "./features/sounds.js";
import { createSpeaker } from "./features/speaker.js";
import { initSnap } from "./features/scroll-steps.js";
import { initPageHeight } from "./features/page-height.js";
import { createTimer } from "./features/timer.js";
import { createUI } from "./features/ui.js";
import { createVoices } from "./features/voices.js";
import { createWakeLock } from "./features/wake-lock.js";

const bus = createEventBus();
const Config = createConfig();
const LangLoader = createLangLoader({ config: Config, utils: Utils });
const State = createState({ bus: bus, config: Config });
const UI = createUI({ bus: bus, store: State, config: Config, langLoader: LangLoader, utils: Utils });
const Developer = createDeveloper({ bus: bus, ui: UI });

createTimer({ bus: bus });
createSpeaker({ bus: bus, store: State });
createSounds({ bus: bus, store: State });
createWakeLock({ bus: bus });

const App = createApp({
  bus: bus,
  config: Config,
  langLoader: LangLoader,
  store: State,
  ui: UI,
  utils: Utils,
  developer: Developer,
  modules: {
    setStore: createSetStore({ bus: bus, store: State }),
    fileLoader: createFileLoader({ bus: bus, store: State, ui: UI }),
    pairs: createPairs({ bus: bus, store: State }),
    rows: createRows({ bus: bus, store: State }),
    study: createStudy({ bus: bus, store: State }),
    choice: createChoice({ bus: bus, store: State }),
    voices: createVoices({ bus: bus }),
  },
});

App.init();
initSnap();
initPageHeight();

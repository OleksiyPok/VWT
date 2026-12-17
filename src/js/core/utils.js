// Small helpers without dependencies on other modules

let debug = false;

// Switch the debug output on or off (developerMode in config/config.json)
function setDebug(on) {
  debug = Boolean(on);
}

function log(...args) {
  if (debug) console.log(...args);
}

// "Hello {name}" + { name: "x" } -> "Hello x"
function fillTemplate(template, values = {}) {
  return String(template || "").replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));
}

export const Utils = { setDebug, log, fillTemplate };

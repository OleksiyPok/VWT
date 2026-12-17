// Keeps the screen on while a game is going.
import { EventTypes } from "../core/event-types.js";

export function createWakeLock({ bus }) {
  let lock = null;
  let wanted = false;

  async function request() {
    if (lock || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    try {
      lock = await navigator.wakeLock.request("screen");
      lock.addEventListener?.("release", () => {
        lock = null;
      });
    } catch (e) {
      lock = null;
    }
  }

  function release() {
    try {
      lock?.release?.();
    } catch (e) {}
    lock = null;
  }

  bus.on(EventTypes.GAME_STATE, ({ state }) => {
    wanted = state === "playing";
    if (wanted) request();
    else release();
  });

  // The browser drops the lock when the page is hidden: it is asked again when the game goes on
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && wanted) request();
  });
}

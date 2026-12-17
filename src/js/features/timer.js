// The timer of the game. It is commanded by events and reports the time on every frame.
// The time is measured with performance.now(); a pause does not count.
import { EventTypes } from "../core/event-types.js";

export function createTimer({ bus }) {
  let startedAt = 0; // performance.now() of the last start / resume
  let before = 0; // milliseconds before the last start (after pauses)
  let running = false;
  let frame = 0;

  const elapsed = () => before + (running ? performance.now() - startedAt : 0);

  function loop() {
    bus.emit(EventTypes.TIMER_TICK, { ms: elapsed() });
    if (running) frame = requestAnimationFrame(loop);
  }

  function begin() {
    startedAt = performance.now();
    running = true;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(loop);
  }

  function halt() {
    before = elapsed();
    running = false;
    cancelAnimationFrame(frame);
  }

  bus.on(EventTypes.TIMER_START, () => {
    before = 0;
    begin();
  });
  bus.on(EventTypes.TIMER_PAUSE, () => {
    if (!running) return;
    halt();
    bus.emit(EventTypes.TIMER_TICK, { ms: before });
  });
  bus.on(EventTypes.TIMER_RESUME, () => {
    if (!running) begin();
  });
  bus.on(EventTypes.TIMER_STOP, () => {
    halt();
    bus.emit(EventTypes.TIMER_TICK, { ms: before });
    bus.emit(EventTypes.TIMER_STOPPED, { ms: before });
  });
  bus.on(EventTypes.TIMER_RESET, () => {
    halt();
    before = 0;
    bus.emit(EventTypes.TIMER_TICK, { ms: 0 });
  });
}

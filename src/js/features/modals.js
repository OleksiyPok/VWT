// Settings window: opens and closes it.
export function createModals({ elements, onOpen }) {
  const isSettingsModalOpen = () => !elements.settingsAppModal?.classList.contains("hidden");

  function openSettingsModal() {
    onOpen?.();
    elements.settingsAppModal?.classList.remove("hidden");
  }

  const closeSettingsModal = () => elements.settingsAppModal?.classList.add("hidden");

  return { isSettingsModalOpen, openSettingsModal, closeSettingsModal };
}

// The "Back" button of the browser / phone goes level by level, as Esc does: the entries of the history are a stack.
//   "game"   - a game is on the screen (play, pause, result): Back leaves the game
//   "window" - a window is open: Back closes it
//   "deeper" - a view inside a window (Manage): Back returns to the window first
//   "full"   - the full screen: Back leaves it
// Without a level Back works as usual (it leaves the page). Closing with the cross, the backdrop or Esc removes the entries too.
export function createModalHistory({ isAnyOpen, closeAll, stepBack, leaveGame, leaveFull, leaveList }) {
  const levels = [];
  let ignore = 0; // the "popstate" events that we caused ourselves with history.back() / go()

  const push = (kind) => {
    levels.push(kind);
    history.pushState({ appLevel: levels.length }, "");
  };
  const windowLevels = () => levels.filter((k) => k === "window" || k === "deeper").length;
  // Takes the top levels away (they are already gone from the screen) and the entries of the history with them
  const drop = (count) => {
    if (count <= 0) return;
    levels.splice(levels.length - count, count);
    ignore += 1;
    history.go(-count);
  };

  const level = (kind, active) => {
    const at = levels.lastIndexOf(kind);
    if (active && at < 0) {
      if (!windowLevels()) push(kind);
    } else if (!active && at >= 0) {
      if (at === levels.length - 1) drop(1);
      else levels[at] = "dead";
    }
  };

  window.addEventListener("popstate", () => {
    if (ignore) {
      ignore -= 1;
      return;
    }
    const kind = levels.pop();
    if (kind === "deeper") {
      if (stepBack()) return;
      closeAll();
      if (levels[levels.length - 1] === "window") drop(1);
    } else if (kind === "window") closeAll();
    else if (kind === "game") leaveGame();
    else if (kind === "full") leaveFull();
    else if (kind === "list") leaveList();
    else if (kind === "dead") history.back(); // a level that ended under another one: its entry is only passed through
  });

  return {
    opened() {
      if (!levels.includes("window")) push("window");
    },
    deeper() {
      if (levels[levels.length - 1] === "window") push("deeper");
    },
    back() {
      if (levels[levels.length - 1] === "deeper") history.back();
      else stepBack();
    },
    closed() {
      if (!windowLevels() || isAnyOpen()) return;
      drop(windowLevels());
    },
    // The game is on the screen (true) or not (false)
    game(active) {
      level("game", active);
    },
    full(active) {
      level("full", active);
    },
    // The list of the games is open (true) or closed (false)
    list(active) {
      level("list", active);
    },
  };
}

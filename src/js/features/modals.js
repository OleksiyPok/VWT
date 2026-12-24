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

// An open window owns one history entry, so the "Back" button of the browser / phone closes the window
// first (back to the main page) and only the next "Back" leaves the page. Without a window Back works as usual.
// A view inside a window (deeper) owns one more entry: "Back" returns from it to the window first.
// Closing with the cross, the backdrop or Esc also removes the history entries.
export function createModalHistory({ isAnyOpen, closeAll, stepBack }) {
  let depth = 0;

  // "Back" pressed while a window is open: the entry is already gone, only the screen follows.
  window.addEventListener("popstate", () => {
    if (!depth) return;
    depth -= 1;
    if (depth && stepBack()) return;
    closeAll();
    if (depth) {
      depth = 0;
      history.back();
    }
  });

  const push = () => {
    depth += 1;
    history.pushState({ appModal: depth }, "");
  };

  return {
    opened() {
      if (!depth) push();
    },
    deeper() {
      if (depth === 1) push();
    },
    back() {
      if (depth > 1) history.back();
      else stepBack();
    },
    closed() {
      if (!depth || isAnyOpen()) return;
      const steps = depth;
      depth = 0;
      history.go(-steps);
    },
  };
}

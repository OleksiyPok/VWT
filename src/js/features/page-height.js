// The pages of the games have one height: each of them can be scrolled up to the selector of the game, also a short one.
// So the page does not jump when the game is changed. The height goes to "--page-height" (see game.css).
const GAP = 8; // px above the selector of the game at the lowest position of the page

export function initPageHeight() {
  const scroller = document.querySelector(".scroll-container");
  const layout = scroller?.querySelector(".layout");
  const selector = document.getElementById("gameTabs");
  if (!layout || !selector || !window.ResizeObserver) return;

  const update = () => {
    // The place of the selector in the page does not depend on the scroll position
    if (!selector.offsetParent) return;
    const top = selector.getBoundingClientRect().top - layout.getBoundingClientRect().top;
    layout.style.setProperty("--page-height", `${scroller.clientHeight + Math.max(0, Math.round(top - GAP))}px`);
  };
  // What is above the selector changes its height: the title, the name of the set, the language
  const observer = new ResizeObserver(update);
  [...layout.children].forEach((el) => observer.observe(el));
  observer.observe(selector);
  observer.observe(scroller);
}

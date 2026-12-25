// Where the screen allows bigger text ("--tile-font-max" of the field): the biggest size (up to it) at which every word
// of the whole set fits into a tile, so the size is the same in every game of the set.
const canvas = document.createElement("canvas").getContext("2d");
const USUAL_MAX = 18; // px, the sizes up to this one are tried by the games themselves

// `tile` is the narrowest tile of the field, `reserve` is the width in it that the word cannot take.
// Returns [size] or [] (nothing bigger than usual fits).
export function largerSizes(field, tile, pairs, reserve) {
  const max = Number(getComputedStyle(field).getPropertyValue("--tile-font-max"));
  if (!max || !pairs || !canvas) return [];
  const style = getComputedStyle(tile);
  const width = tile.clientWidth - reserve;
  const height = tile.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const texts = pairs.flat().map((t) => String(t).trim().split(/\s+/));
  const fits = (size) => {
    canvas.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    const space = canvas.measureText(" ").width;
    return texts.every((words) => {
      let lines = 1;
      let line = 0;
      for (const w of words) {
        const wide = canvas.measureText(w).width;
        if (wide > width) return false;
        if (line && line + space + wide > width) {
          lines += 1;
          line = wide;
        } else line += (line ? space : 0) + wide;
      }
      return lines * size * 1.15 <= height;
    });
  };
  for (let size = max; size > USUAL_MAX; size--) if (fits(size)) return [size];
  return [];
}

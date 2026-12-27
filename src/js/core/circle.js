// The order of the words of the learning games (Word Cards, Word Choice): one circle through the words that are in the game.
// "As in the file": the words go in the order of the file. "Random": every word once in a mixed order, no word comes twice in a circle.
// When the circle ends, a new one begins (in the same mode). The words that are switched off are skipped.
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export function createCircle() {
  let deck = []; // the places of the words (in the file) in the order of the circle
  let pos = -1; // the place in the deck of the word that is shown

  const isOn = (set, i) => !(set.excluded || []).includes(i);
  const all = (set) => set.pairs.map((_, i) => i);
  const make = (set, random) => (random ? shuffle(all(set)) : all(set));
  const firstOn = (set, from = 0) => {
    for (let k = Math.max(0, from); k < deck.length; k++) if (isOn(set, deck[k])) return k;
    return -1;
  };
  // The deck follows the number of the words of the set (the words were changed)
  const fit = (set, random) => {
    if (deck.length === set.pairs.length) return;
    const current = pos >= 0 ? deck[pos] : -1;
    deck = make(set, random);
    pos = current >= 0 && current < deck.length ? deck.indexOf(current) : firstOn(set);
  };

  return {
    clear() {
      deck = [];
      pos = -1;
    },
    has: () => pos >= 0,
    current: () => (pos >= 0 ? deck[pos] : -1),

    // A new circle. In the order of the file it starts at the word `from` (the first word that is on from it), at random with
    // the word `from` if it is given, else with any word. Returns the place of the word (-1: no word is on)
    start(set, random, from = null) {
      deck = make(set, random);
      if (random && from !== null && from >= 0 && isOn(set, from)) {
        deck = [from, ...deck.filter((i) => i !== from)];
        pos = 0;
      } else if (!random) {
        pos = firstOn(set, from ?? 0);
        if (pos < 0) pos = firstOn(set);
      } else pos = firstOn(set);
      return this.current();
    },

    // The mode was changed while a word is on the screen: the circle goes on in the new mode with this word
    switchMode(set, random) {
      const current = this.current();
      if (current < 0) return this.start(set, random);
      if (random) {
        deck = [current, ...shuffle(all(set).filter((i) => i !== current))];
        pos = 0;
      } else {
        deck = all(set);
        pos = current;
      }
      return current;
    },

    // The next word; at the end of the circle a new circle begins
    next(set, random) {
      fit(set, random);
      const k = firstOn(set, pos + 1);
      if (k >= 0) {
        pos = k;
        return deck[pos];
      }
      const last = this.current();
      deck = make(set, random);
      // At random a new circle does not begin with the word that was the last one
      if (random && deck.length > 1 && deck[0] === last) deck.push(deck.shift());
      pos = firstOn(set);
      if (pos < 0) return last;
      return deck[pos];
    },

    previous(set) {
      for (let k = pos - 1; k >= 0; k--) {
        if (isOn(set, deck[k])) {
          pos = k;
          return deck[k];
        }
      }
      return -1;
    },
    canPrevious(set) {
      for (let k = pos - 1; k >= 0; k--) if (isOn(set, deck[k])) return true;
      return false;
    },

    // The number of the word in the circle among the words that are on (the words that were shown before it, and itself)
    place(set) {
      let n = 0;
      for (let k = 0; k < pos; k++) if (isOn(set, deck[k])) n += 1;
      return Math.min(set.pairs.length - (set.excluded || []).length, n + 1);
    },
  };
}

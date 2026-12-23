/** The digits and symbols typed in place of a letter. */
const SIGNS: { [letter: string]: string } = {
  a: "4@",
  b: "8",
  e: "3",
  g: "9",
  i: "1!",
  l: "1",
  o: "0",
  s: "5$",
  t: "7",
  z: "2",
};

/** The symbols of SIGNS, which are not letters or digits. */
const SYMBOLS = "@$!";

type Lookalikes = {
  /** The same letter with fewer accents. */
  letters: string[];
  signs: string[];
};

/**
 * What can be typed in place of a letter, without the letter itself.
 * An accent can only be left out: another one makes another word.
 */
function lookalikes(char: string): Lookalikes {
  // In other scripts the marks are part of the letter
  if (!/\p{Script=Latin}/u.test(char)) return { letters: [], signs: [] };

  const [first, ...marks] = [...char.normalize("NFD")];
  // The bar of this letter is not a mark of Unicode
  const base = first === "đ" ? "d" : first;
  const letters = new Set([base]);
  for (let kept = 0; kept < 1 << marks.length; kept++) {
    const letter = (base + marks.filter((_, i) => kept & (1 << i)).join("")).normalize("NFC");
    if ([...letter].length === 1) letters.add(letter);
  }
  letters.delete(char);
  return { letters: [...letters], signs: [...(SIGNS[base] ?? "")] };
}

export { Lookalikes, SYMBOLS, lookalikes };

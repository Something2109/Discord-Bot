import type { TrackedWord } from "../web/types";

const LETTER = "[\\p{L}\\p{N}]";
// Between two letters: a few symbols or spaces, on the same line
const GAP = "[^\\p{L}\\p{N}\\n]{0,3}";

/** The form used to compare words: the same accent can be typed as one character or two. */
function wordKey(word: string): string {
  return word.normalize("NFC").toLowerCase();
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The pattern of a word that may be stretched or split.
 * No gap goes next to a symbol, where it could match the symbol itself
 * and make the search of a long message explode.
 */
function disguisedPattern(key: string): string {
  const runs = [...key.matchAll(/(.)\1*/gsu)].map(([run, char]) => ({
    char,
    length: [...run].length,
    isLetter: /[\p{L}\p{N}]/u.test(char),
  }));
  return runs
    .map(({ char, length, isLetter }, i) => {
      if (!isLetter) return escapeRegex(char).repeat(length);
      const gap = runs[i - 1]?.isLetter ? GAP : "";
      return `${gap}${char}(?:${GAP}${char}){${length - 1},}`;
    })
    .join("");
}

function wordPattern({ word, anywhere, disguised }: Omit<TrackedWord, "count">): string {
  const key = wordKey(word);
  const pattern = `(${disguised ? disguisedPattern(key) : escapeRegex(key)})`;
  // Not \b, it only knows ASCII letters
  return anywhere ? pattern : `(?<!${LETTER})${pattern}(?!${LETTER})`;
}

/**
 * Find the tracked words said in a text.
 * @returns The word of each match as it is saved, in the order of the text.
 */
function findWords(tracked: Omit<TrackedWord, "count">[], text: string): string[] {
  if (tracked.length === 0) return [];

  // The regex takes the first word that matches, the longer one must win
  const words = [...tracked].sort((a, b) => wordKey(b.word).length - wordKey(a.word).length);
  const regex = new RegExp(words.map(wordPattern).join("|"), "giu");
  // A match may not look like its word, its group tells which one it is
  return [...text.normalize("NFC").matchAll(regex)].map(
    ([, ...groups]) => words[groups.findIndex((group) => group !== undefined)].word
  );
}

export { findWords, wordKey };

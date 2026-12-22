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
 * A letter next to a symbol of the word is only stretched, never split: the gap
 * could match that symbol too, and a short message would freeze the bot.
 */
function disguisedPattern(key: string, anywhere: boolean): string {
  const runs = [...key.matchAll(/(.)\1*/gisu)].map(([run, char]) => ({
    char,
    length: [...run].length,
    isLetter: /[\p{L}\p{N}]/u.test(char),
  }));
  // A run found from its first letter is not searched again from each of the others.
  // A whole word still is: its first letters may belong to the word before
  const first = runs[0];
  const start =
    anywhere && first?.isLetter ? `(?<!${first.char}${runs[1]?.isLetter === false ? "" : GAP})` : "";
  const pattern = runs
    .map(({ char, length, isLetter }, i) => {
      if (!isLetter) return escapeRegex(char).repeat(length);
      const [before, after] = [runs[i - 1], runs[i + 1]];
      const gap = before?.isLetter ? GAP : "";
      const nextToSymbol = before?.isLetter === false || after?.isLetter === false;
      return gap + (nextToSymbol ? `${char}{${length},}` : `${char}(?:${GAP}${char}){${length - 1},}`);
    })
    .join("");
  return start + pattern;
}

function wordPattern({ word, anywhere, disguised }: Omit<TrackedWord, "count">): string {
  const key = wordKey(word);
  const pattern = `(${disguised ? disguisedPattern(key, anywhere) : escapeRegex(key)})`;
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
  return [...wordKey(text).matchAll(regex)].map(
    ([, ...groups]) => words[groups.findIndex((group) => group !== undefined)].word
  );
}

export { findWords, wordKey };

import type { TrackedWord } from "../web/types";
import { Lookalikes, SYMBOLS, lookalikes } from "./lookalike";

const LETTER = "[\\p{L}\\p{N}]";
// Between two letters: a few symbols or spaces, on the same line
const GAP = "[^\\p{L}\\p{N}\\n]{0,3}";
const SIGN_GAP = `[^\\p{L}\\p{N}\\n${SYMBOLS}]{0,3}`;
const IS_LETTER = new RegExp(LETTER, "u");

/** The form used to compare words: the same accent can be typed as one character or two. */
function wordKey(word: string): string {
  return word.normalize("NFC").toLowerCase();
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** One letter of a word: what matches it, and what does without a real letter, if anything. */
type LetterPattern = { any: string; signs?: string };

function oneOf(chars: string[]): string {
  const set = `[${chars.filter((char) => char !== "!").map(escapeRegex).join("")}]`;
  // At the end of a word it is only an exclamation
  return chars.includes("!") ? `(?:${set}|!(?=${LETTER}))` : set;
}

function letterPattern(char: string, { letters, signs }: Lookalikes): LetterPattern {
  if (/\p{N}/u.test(char)) return { any: char, signs: char };
  return { any: oneOf([char, ...letters, ...signs]), signs: signs.length > 0 ? oneOf(signs) : undefined };
}

/** Refuse what has no real letter: 50 is a number, not a disguised word. */
function notOnlySigns(signs: (string | undefined)[]): string {
  return signs.includes(undefined) ? "" : `(?!${signs.join("")})`;
}

function lookalikePattern(key: string): string {
  const letters = [...key].map((char) =>
    IS_LETTER.test(char)
      ? letterPattern(char, lookalikes(char))
      : { any: escapeRegex(char), signs: escapeRegex(char) }
  );
  return notOnlySigns(letters.map(({ signs }) => signs)) + letters.map(({ any }) => any).join("");
}

/**
 * The pattern of a word that may be stretched or split.
 * A letter next to a symbol of the word is only stretched, never split: the gap
 * could match that symbol too, and a short message would freeze the bot.
 */
function disguisedPattern(key: string, anywhere: boolean, lookalike: boolean): string {
  const gapPattern = lookalike ? SIGN_GAP : GAP;
  const runs = [...key.matchAll(/(.)\1*/gsu)].map(([run, char]) => ({
    char,
    length: [...run].length,
    isLetter: IS_LETTER.test(char),
  }));
  // Two letters in a row that match the same character freeze the bot like the
  // gap does, so only the first one keeps it
  let taken: string[] = [];
  const letters = runs.map(({ char, isLetter }, i): LetterPattern => {
    if (!lookalike || !isLetter) {
      taken = [];
      return { any: char };
    }
    const used = [...taken, runs[i - 1]?.char, runs[i + 1]?.char];
    const free = (other: string) => !used.includes(other);
    const found = lookalikes(char);
    const kept = { letters: found.letters.filter(free), signs: found.signs.filter(free) };
    taken = [...kept.letters, ...kept.signs];
    return letterPattern(char, kept);
  });

  const build = (letterOf: (i: number) => string) =>
    runs
      .map(({ char, length, isLetter }, i) => {
        if (!isLetter) return escapeRegex(char).repeat(length);
        const [before, after] = [runs[i - 1], runs[i + 1]];
        const letter = letterOf(i);
        const gap = before?.isLetter ? gapPattern : "";
        const nextToSymbol = before?.isLetter === false || after?.isLetter === false;
        const stretched = nextToSymbol
          ? `${letter}{${length},}`
          : `${letter}(?:${gapPattern}${letter}){${length - 1},}`;
        return gap + stretched;
      })
      .join("");

  // A run found from its first letter is not searched again from each of the others.
  // A whole word still is: its first letters may belong to the word before
  const start =
    anywhere && runs[0]?.isLetter
      ? `(?<!${letters[0].any}${runs[1]?.isLetter === false ? "" : gapPattern})`
      : "";
  const hasOnlySigns = lookalike && letters.every(({ signs }, i) => signs || !runs[i].isLetter);
  return start + (hasOnlySigns ? notOnlySigns([build((i) => letters[i].signs!)]) : "") + build((i) => letters[i].any);
}

function wordPattern({ word, anywhere, disguised, lookalike }: Omit<TrackedWord, "count">): string {
  const key = wordKey(word);
  const exact = disguised ? disguisedPattern(key, anywhere, false) : escapeRegex(key);
  const similar = disguised ? disguisedPattern(key, anywhere, true) : lookalikePattern(key);
  // The exact one too: with lookalike, a gap cannot have the symbols that stand for letters
  const pattern = `(${lookalike ? `${exact}|${similar}` : exact})`;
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
  const regex = new RegExp(words.map(wordPattern).join("|"), "gu");
  // A match may not look like its word, its group tells which one it is
  return [...wordKey(text).matchAll(regex)].map(
    ([, ...groups]) => words[groups.findIndex((group) => group !== undefined)].word
  );
}

export { findWords, wordKey };

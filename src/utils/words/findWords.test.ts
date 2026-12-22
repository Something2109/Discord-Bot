import assert from "node:assert/strict";
import type { WordOptions } from "../web/types";
import { findWords } from "./findWords";

describe("findWords", () => {
  const said = (text: string, ...words: [string, Partial<WordOptions>?][]) =>
    findWords(words.map(([word, options]) => ({ word, anywhere: false, disguised: false, ...options })), text);
  const anywhere = { anywhere: true };
  const disguised = { disguised: true };

  it("finds whole words only by default", () => {
    assert.deepEqual(said('Bad, not badge. "BAD"', ["bad"]), ["bad", "bad"]);
    assert.deepEqual(said("đm thật, không phải đmx", ["đm"]), ["đm"]);
    assert.deepEqual(said("i like c++ a lot, axb", ["c++"], ["a.b"]), ["c++"]);
    assert.deepEqual(said("anything"), []);
  });

  it("finds a word inside another with anywhere", () => {
    assert.deepEqual(said("vãilồn badge", ["vãi", anywhere], ["bad"]), ["vãi"]);
  });

  it("tries the longer word first, whatever the order", () => {
    assert.deepEqual(said("vãilồn", ["vãi", anywhere], ["vãilồn"]), ["vãilồn"]);
    assert.deepEqual(said("vãilồnx", ["vãi", anywhere], ["vãilồn"]), ["vãi"]);
  });

  it("finds stretched and split words with disguised", () => {
    for (const text of ["vãi", "vãiiii", "VÃI", "v ã i", "v.ã.i", "v\u200bãi", "v...ã i"])
      assert.deepEqual(said(text, ["vãi", disguised]), ["vãi"], text);
    for (const text of ["v....ãi", "v\nãi", "vãilồn", "vai"])
      assert.deepEqual(said(text, ["vãi", disguised]), [], text);
  });

  it("needs every repeated letter of a disguised word", () => {
    assert.deepEqual(said("god", ["good", disguised]), []);
    assert.deepEqual(said("good", ["god", disguised]), ["god"]);
  });

  it("combines both options", () => {
    assert.deepEqual(said("la nam", ["an", disguised]), []);
    assert.deepEqual(said("la nam", ["an", { ...anywhere, ...disguised }]), ["an"]);
  });

  it("keeps the symbols and spaces of a disguised word", () => {
    assert.deepEqual(said("c++, đồ nguuu", ["c++", disguised], ["đồ ngu", disguised]), ["c++", "đồ ngu"]);
  });

  it("compares accents in any Unicode form, returning the word as saved", () => {
    assert.deepEqual(said("vãi".normalize("NFD"), ["vãi"]), ["vãi"]);
    assert.deepEqual(said("vãi", ["vãi".normalize("NFD")]), ["vãi".normalize("NFD")]);
  });

  it("stays fast on long messages", () => {
    const both = { ...anywhere, ...disguised };
    const start = Date.now();
    for (const text of ["a".repeat(4000), "ab ".repeat(1333), "-.".repeat(2000)])
      said(text, ["aaaaaaab", both], ["ababababc", both], ["-.".repeat(20) + "x", both]);
    assert.ok(Date.now() - start < 200);
  });

  // Short messages, for a pattern that explodes to fail and not to hang
  for (const [word, part, times] of [
    ["a-a-a-b", "a-", 300],
    ["a a a b", "a ", 150],
    ["h h h hi", "h ", 120],
    ["sſsſsx", "s", 120],
  ] as const) {
    it(`stays fast with the disguised word ${word}`, () => {
      const start = Date.now();
      said(part.repeat(times), [word, disguised]);
      said(part.repeat(times), [word, { ...anywhere, ...disguised }]);
      assert.ok(Date.now() - start < 100);
    });
  }

  it("stays fast on a long run of a letter outside ASCII", () => {
    const start = Date.now();
    said("ſ".repeat(4000), ["saſſaaſaſ", { ...anywhere, ...disguised }]);
    assert.ok(Date.now() - start < 200);
  });

  it("finds a split word after the end of another", () => {
    assert.deepEqual(said("la a n", ["an", disguised]), ["an"]);
    assert.deepEqual(said("laa a n", ["an", { ...anywhere, ...disguised }]), ["an"]);
  });

  it("finds a letter that changes length in lower case", () => {
    assert.deepEqual(said("İSTANBUL", ["i\u0307stanbul"]), ["i\u0307stanbul"]);
  });
});

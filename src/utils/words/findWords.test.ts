import assert from "node:assert/strict";
import type { WordOptions } from "../web/types";
import { findWords } from "./findWords";

describe("findWords", () => {
  const said = (text: string, ...words: [string, Partial<WordOptions>?][]) =>
    findWords(
      words.map(([word, options]) => ({ word, anywhere: false, disguised: false, lookalike: false, ...options })),
      text
    );
  const anywhere = { anywhere: true };
  const disguised = { disguised: true };
  const lookalike = { lookalike: true };
  const every = { ...anywhere, ...disguised, ...lookalike };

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

  it("finds a word without its accents, or with only some, with lookalike", () => {
    for (const text of ["ngốc", "ngoc", "NGÔC", "ngóc", "ngoc".normalize("NFD")])
      assert.deepEqual(said(text, ["ngốc", lookalike]), ["ngốc"], text);
    for (const text of ["ngọc", "ngồc", "ngocs"]) assert.deepEqual(said(text, ["ngốc", lookalike]), [], text);
    assert.deepEqual(said("do ngu", ["đồ ngu", lookalike]), ["đồ ngu"]);
    assert.deepEqual(said("ngoc", ["ngốc"], ["ngốc x", disguised]), []);
    assert.deepEqual(said("ngốc", ["ngoc", lookalike]), []);
  });

  it("finds the letters typed as digits or symbols with lookalike", () => {
    for (const text of ["b4d", "b@d", "8ad", "hey b@d!"])
      assert.deepEqual(said(text, ["bad", lookalike]), ["bad"], text);
    assert.deepEqual(said("ng0c sh!t $hit chi11", ["ngốc", lookalike], ["shit", lookalike], ["chill", lookalike]), [
      "ngốc",
      "shit",
      "shit",
      "chill",
    ]);
    assert.deepEqual(said("b4d", ["bad"], ["bad x", disguised]), []);
  });

  it("does not take a number or an exclamation for a word", () => {
    assert.deepEqual(said("50 người, 5 0, <@5050505050>", ["so", every], ["ai", lookalike]), []);
    assert.deepEqual(said("a! dạ!", ["ai", lookalike], ["dai", lookalike]), []);
    assert.deepEqual(said("50 so", ["so", lookalike], ["50"]), ["50", "so"]);
    assert.deepEqual(said("50", ["50", lookalike]), ["50"]);
  });

  it("combines lookalike with the other options", () => {
    const both = { ...disguised, ...lookalike };
    for (const text of ["b.4.d", "b44d", "b a d", "b@@@d", "b$a$d", "8 4 d"])
      assert.deepEqual(said(text, ["bad", both]), ["bad"], text);
    assert.deepEqual(said("ng00c n.g.o.c", ["ngốc", both]), ["ngốc", "ngốc"]);
    assert.deepEqual(said("xxb4dxx", ["bad", { ...anywhere, ...lookalike }]), ["bad"]);
    assert.deepEqual(said("xxb.4dxx", ["bad", every]), ["bad"]);
  });

  // Letters next to each other that can be typed the same way
  for (const [word, part] of [
    ["ililiz", "1"],
    ["ilililb", "i1l"],
    ["aáàãb", "a"],
    ["asasasx", "@$"],
    ["a@a@a@x", "@"],
    ["sossosx", "50 "],
    ["bititix", "!1"],
  ] as const) {
    it(`stays fast with the lookalike word ${word}`, () => {
      const start = Date.now();
      for (const options of [lookalike, { ...disguised, ...lookalike }, every])
        said(part.repeat(4000 / part.length), [word, options]);
      assert.ok(Date.now() - start < 300, `${Date.now() - start} ms`);
    });
  }

  it("finds a letter that changes length in lower case", () => {
    assert.deepEqual(said("İSTANBUL", ["i\u0307stanbul"]), ["i\u0307stanbul"]);
  });
});

/** The command lines the panel runs. */
export const COMMANDS = {
  music: {
    pause: "music pause",
    resume: "music unpause",
    skip: "music skip",
    stop: "music stop",
    loop: "music loop",
    unloop: "music unloop",
    list: "music list",
  },
  word: {
    add: "word-ranking word add",
    edit: "word-ranking word edit",
    remove: "word-ranking word remove",
  },
  reply: {
    add: "word-ranking reply add",
    edit: "word-ranking reply edit",
    remove: "word-ranking reply remove",
  },
  bound: {
    add: "word-ranking bound add",
    remove: "word-ranking bound remove",
  },
  image: { remove: "image delete" },
} as const;

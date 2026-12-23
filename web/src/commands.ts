/** The command lines the panel runs. */
export const COMMANDS = {
  server: { start: "mc-server start", console: "mc-server cmd" },
  whitelist: {
    add: "mc-whitelist add",
    remove: "mc-whitelist remove",
    on: "mc-whitelist on",
    off: "mc-whitelist off",
  },
  version: {
    current: "mc-version current",
    list: "mc-version list",
    install: "mc-version install",
    update: "mc-version update",
  },
  config: { set: "config set", reset: "config reset" },
  world: {
    rename: "world rename",
    describe: "world describe",
    allow: "world allow",
    deny: "world deny",
    backup: "world backup",
    restore: "world restore",
  },
  music: {
    pause: "music pause",
    resume: "music unpause",
    skip: "music skip",
    stop: "music stop",
    loop: "music loop",
    unloop: "music unloop",
    add: "music add",
    remove: "music remove",
    shuffle: "music shuffle",
    seek: "music seek",
    join: "music connect",
    leave: "music leave",
  },
  playlist: {
    save: "music playlist save",
    play: "music playlist play",
    remove: "music playlist remove",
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
  wordLimits: {
    cooldown: "word-ranking cooldown set",
    exempt: "word-ranking exempt add",
    count: "word-ranking exempt remove",
  },
  bound: {
    add: "word-ranking bound add",
    remove: "word-ranking bound remove",
  },
  image: { remove: "image delete" },
} as const;

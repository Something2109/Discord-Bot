/**
 * An event of the server read from one line of its log.
 */
type ServerEvent =
  | { type: "done" }
  | { type: "saved" }
  | { type: "save-off" }
  | { type: "stopping" }
  | { type: "crash" }
  | { type: "join"; player: string }
  | { type: "leave"; player: string }
  | { type: "chat"; player: string; text: string }
  /** The text is the whole sentence, like "Steve drowned". */
  | { type: "death"; player: string; text: string }
  /** The text is the whole sentence, like "Steve has made the advancement [Stone Age]". */
  | { type: "advancement"; player: string; text: string };

// "[12:34:56] [Server thread/INFO]: " in vanilla, "[12:34:56 INFO]: " in Paper
const PREFIX = /^(?:\[[^\]]*\]\s*)+:\s*/;
const DONE = /^Done \([\d.,]+m?s\)! For help, type "help"/;
// "the world" before 1.13
const SAVED = /^Saved the (?:game|world)$/;
const SAVE_OFF = /^(?:Automatic saving is now disabled|Saving is already turned off|Turned off world auto-saving)$/;
const STOPPING = /^Stopping (?:the )?server$/;
const CRASH = /^(?:Encountered an unexpected exception|This crash report has been saved to)/;
// Player names: 3 to 16 letters, digits and _, and . for Bedrock players.
// Read from the lines the server writes itself, not from "joined the game",
// which 26.x logs as "System chat: ..." like any message made by /tellraw.
// An IPv6 address has brackets too
const JOIN = /^([\w.]{1,16})\[.*?\] logged in with entity id \d+/;
const LEAVE = /^([\w.]{1,16}) lost connection: /;
// The name has the prefix of the team, if any
const CHAT = /^(?:\[Not Secure\] )?<([^<>]{1,64})> (.+)$/s;
// What 26.x writes before the messages the server sends to everyone. /tellraw can fake one, but
// only operators run it, and what a player writes always has the name in < > first.
const SYSTEM = /^System chat: /;
const ADVANCEMENT =
  /^([\w.]{1,16}) has (?:made the advancement|completed the challenge|reached the goal) \[.+\]$/;
// The starts of the vanilla messages: any other line may also start with a name
const DEATH = new RegExp(
  "^([\\w.]{1,16}) (?:" +
    [
      "was (?:slain|shot|blown up|killed|pummeled|fireballed|impaled|skewered|speared|stung|pricked|poked)",
      "was (?:squashed|squished|struck by lightning|burned to a crisp|burnt to a crisp|roasted|frozen to death)",
      "was (?:obliterated|smashed|doomed to fall)",
      "fell (?:from|off|while|too far|out of the world)|hit the ground too hard|experienced kinetic energy",
      "drowned|died|blew up|burned to death|went up in flames|went off with a bang|froze to death|starved to death",
      "walked into|tried to swim in lava|discovered the floor was lava|suffocated in a wall|withered away",
      "left the confines of this world|didn't want to live in the same world as",
    ].join("|") +
    ")\\b"
);

/** What a log line says, without its prefix, undefined for a line without one. */
function messageOf(line: string): string | undefined {
  const prefix = line.match(PREFIX);
  return prefix ? line.slice(prefix[0].length).trimEnd() : undefined;
}

/**
 * Read the server event of a log line.
 * Lines written by players start with < after the prefix, and the messages
 * of /say with [, so they never pass for another event. Only a death or an advancement
 * is also read after "System chat:", where /tellraw writes too.
 * @param line One line of the server output.
 * @returns The event, or undefined for the other lines.
 */
function parseLine(line: string): ServerEvent | undefined {
  const message = messageOf(line);
  if (message === undefined) return undefined;

  if (DONE.test(message)) return { type: "done" };
  if (SAVED.test(message)) return { type: "saved" };
  if (SAVE_OFF.test(message)) return { type: "save-off" };
  if (STOPPING.test(message)) return { type: "stopping" };
  if (CRASH.test(message)) return { type: "crash" };

  const join = message.match(JOIN);
  if (join) return { type: "join", player: join[1] };

  const leave = message.match(LEAVE);
  if (leave) return { type: "leave", player: leave[1] };

  const chat = message.match(CHAT);
  if (chat) return { type: "chat", player: chat[1], text: chat[2] };

  const told = message.replace(SYSTEM, "");
  const advancement = told.match(ADVANCEMENT);
  if (advancement) return { type: "advancement", player: advancement[1], text: told };

  const death = told.match(DEATH);
  if (death) return { type: "death", player: death[1], text: told };

  return undefined;
}

export { messageOf, parseLine, ServerEvent };

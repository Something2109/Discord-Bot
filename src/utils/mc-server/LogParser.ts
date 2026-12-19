/**
 * An event of the server read from one line of its log.
 */
type ServerEvent =
  | { type: "done" }
  | { type: "join"; player: string }
  | { type: "leave"; player: string };

// "[12:34:56] [Server thread/INFO]: " in vanilla, "[12:34:56 INFO]: " in Paper
const PREFIX = /^(?:\[[^\]]*\]\s*)+:\s*/;
const DONE = /^Done \([\d.,]+m?s\)! For help, type "help"/;
// Player names: 3 to 16 letters, digits and _, and . for Bedrock players.
// Read from the lines the server writes itself, not from "joined the game",
// which 26.x logs as "System chat: ..." like any message made by /tellraw
const JOIN = /^([\w.]{1,16})\[[^\]]*\] logged in with entity id \d+/;
const LEAVE = /^([\w.]{1,16}) lost connection: /;

/**
 * Read the server event of a log line.
 * Lines written by players start with < or [ after the prefix, and
 * the messages of /say or /tellraw with [ or "System chat:", so they never match.
 * @param line One line of the server output.
 * @returns The event, or undefined for the other lines.
 */
function parseLine(line: string): ServerEvent | undefined {
  const prefix = line.match(PREFIX);
  if (!prefix) return undefined;
  const message = line.slice(prefix[0].length).trimEnd();

  if (DONE.test(message)) return { type: "done" };

  const join = message.match(JOIN);
  if (join) return { type: "join", player: join[1] };

  const leave = message.match(LEAVE);
  if (leave) return { type: "leave", player: leave[1] };

  return undefined;
}

export { parseLine };

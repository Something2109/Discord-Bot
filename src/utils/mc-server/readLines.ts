import { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";

/**
 * Call back with each whole line of a stream. Unlike the readline of node, only
 * a new line ends one: players can write U+2028 in the chat, and what follows
 * it would pass for a line of the server.
 */
export function readLines(stream: Readable, onLine: (line: string) => void) {
  const decoder = new StringDecoder("utf8");
  let rest = "";
  stream.on("data", (chunk: Buffer) => {
    const lines = (rest + decoder.write(chunk)).split(/\r?\n/);
    rest = lines.pop() ?? "";
    lines.forEach(onLine);
  });
  stream.on("end", () => {
    rest += decoder.end();
    if (rest) onLine(rest);
  });
}

import { config } from "../Config";
import { tokenize } from "./Cli";

const HIDDEN = "(hidden)";

/**
 * A command line and its values as they may be logged: without the value given to a secret setting,
 * nor to one that does not exist, as its name may be the one of a secret typed wrong.
 */
function hideSecrets(line: string, args: string[] = []): { line: string; args: string[] } {
  const words = tokenize(line);
  const [group, command, name] = [...words, ...args];
  if (group !== "config" || command !== "set" || name === undefined) return { line, args };

  const secret = config.isSecret(name);
  if (secret === false) return { line, args };
  const shown = secret ? 3 : 2;
  return {
    line: words.length > shown ? [...words.slice(0, shown), HIDDEN].join(" ") : line,
    args: args.map((arg, i) => (words.length + i < shown ? arg : HIDDEN)),
  };
}

export { hideSecrets };

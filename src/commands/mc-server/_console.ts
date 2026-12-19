/**
 * The commands Discord can send. The console runs as op, so the others
 * (op, stop, ban, gamerule...) stay for the console and web panel.
 */
const DISCORD_COMMANDS = [
  /^list$/,
  /^say .+$/,
  /^whitelist (add|remove) [\w.]{1,16}$/,
  /^whitelist list$/,
  /^time set (day|noon|night|midnight|\d+)$/,
  /^time query (daytime|gametime|day)$/,
  /^weather (clear|rain|thunder)( \d+)?$/,
];

export const DISCORD_HELP = "list, say, whitelist add/remove/list, time set/query, weather";

export function allowedOnDiscord(command: string) {
  return DISCORD_COMMANDS.some((pattern) => pattern.test(command));
}

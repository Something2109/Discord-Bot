import { Context } from "../../command/Command";

/** Who asks for the worlds: a command, a suggestion or a panel. */
export type WorldScope = Pick<Context, "source" | "guildId">;

/**
 * The worlds a command may act on: only those of the guild on Discord,
 * all of them (undefined) from the console and web panel.
 */
export function guildScope({ source, guildId }: WorldScope) {
  return source === "discord" ? guildId ?? "" : undefined;
}

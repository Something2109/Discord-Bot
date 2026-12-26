import type { Updater } from "../Updater";

/**
 * The updates of the server, sent only while the guild of their channel may read them:
 * the server may have been started since with a world of another guild.
 * @param mayRead True if the guild may know what happens in the server now.
 */
function guildUpdates(
  updater: Pick<Updater, "send" | "guildId">,
  mayRead: (guildId: string) => boolean
): Pick<Updater, "send"> {
  return {
    async send(message) {
      const { guildId } = updater;
      return guildId && !mayRead(guildId) ? undefined : updater.send(message);
    },
  };
}

export { guildUpdates };

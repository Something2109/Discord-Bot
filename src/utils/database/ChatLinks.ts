import { SqliteStore } from "./Store";

type ChatLink = { guildId: string; channelId: string };

/** The channel each guild shares with the chat of the Minecraft server. */
type ChatLinkStore = {
  get(guildId: string): string | undefined;
  list(): ChatLink[];
  set(guildId: string, channelId: string): void;
  /** @returns False if the guild had none. */
  remove(guildId: string): boolean;
};

function chatLinks({ db }: SqliteStore): ChatLinkStore {
  return {
    get(guildId) {
      const row = db.prepare("SELECT channel_id FROM chat_link WHERE guild_id = ?").get(guildId);
      return row?.channel_id as string | undefined;
    },
    list() {
      return db
        .prepare("SELECT guild_id, channel_id FROM chat_link")
        .all()
        .map((row) => ({ guildId: row.guild_id as string, channelId: row.channel_id as string }));
    },
    set(guildId, channelId) {
      db.prepare(
        `INSERT INTO chat_link (guild_id, channel_id) VALUES (?, ?)
         ON CONFLICT (guild_id) DO UPDATE SET channel_id = excluded.channel_id`
      ).run(guildId, channelId);
    },
    remove(guildId) {
      return db.prepare("DELETE FROM chat_link WHERE guild_id = ?").run(guildId).changes > 0;
    },
  };
}

export { ChatLinkStore, chatLinks };

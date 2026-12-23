import type { SqliteStore } from "./Store";

/** A user tagged when a banned word is said. */
type WordMention = { word: string; userId: string };

/** The users the bot tags instead of the author, for each banned word of a guild. */
class WordMentions {
  constructor(private readonly store: SqliteStore, private readonly guildId: string) {}

  /** Every tagged user, by word, in the order they were added. */
  all(): WordMention[] {
    return this.store.db
      .prepare("SELECT word, user_id FROM word_mention WHERE guild_id = ? ORDER BY word, rowid")
      .all(this.guildId)
      .map((row) => ({ word: row.word as string, userId: row.user_id as string }));
  }

  /** The users of the said words, each once. */
  of(said: string[]): string[] {
    return [...new Set(this.all().filter(({ word }) => said.includes(word)).map(({ userId }) => userId))];
  }

  /** @param word A tracked word, as it is saved. @returns False if the user already is tagged. */
  add(word: string, userId: string): boolean {
    const { changes } = this.store.db
      .prepare("INSERT OR IGNORE INTO word_mention (guild_id, word, user_id) VALUES (?, ?, ?)")
      .run(this.guildId, word, userId);
    return changes > 0;
  }

  /** @returns False if the user was not tagged. */
  remove(word: string, userId: string): boolean {
    const { changes } = this.store.db
      .prepare("DELETE FROM word_mention WHERE guild_id = ? AND word = ? AND user_id = ?")
      .run(this.guildId, word, userId);
    return changes > 0;
  }
}

export { WordMentions, WordMention };

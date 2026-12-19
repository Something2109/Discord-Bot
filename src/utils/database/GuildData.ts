import { SentenceList, WordList } from "./Lists";
import { SqliteStore } from "./Store";

/**
 * The data of a guild, kept in the shared sqlite file.
 */
class GuildData {
  readonly words: WordList;
  readonly sentences: SentenceList;

  constructor(readonly id: string, store: SqliteStore) {
    this.words = new WordList(store, id);
    this.sentences = new SentenceList(store, id);
  }
}

export { GuildData };

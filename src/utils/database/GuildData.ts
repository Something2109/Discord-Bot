import { SentenceList, WordList, WorldList } from "./Lists";
import { SqliteStore } from "./Store";

/**
 * The data of a guild, kept in the shared sqlite file.
 */
class GuildData {
  readonly words: WordList;
  readonly worlds: WorldList;
  readonly sentences: SentenceList;

  constructor(readonly id: string, store: SqliteStore) {
    this.words = new WordList(store, id);
    this.worlds = new WorldList(store, id);
    this.sentences = new SentenceList(store, id);
  }
}

export { GuildData };

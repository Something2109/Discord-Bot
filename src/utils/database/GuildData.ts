import { SentenceList, WordList } from "./Lists";
import { PlaylistList } from "./Playlists";
import { SqliteStore } from "./Store";

/**
 * The data of a guild, kept in the shared sqlite file.
 */
class GuildData {
  readonly words: WordList;
  readonly sentences: SentenceList;
  readonly playlists: PlaylistList;

  constructor(readonly id: string, store: SqliteStore) {
    this.words = new WordList(store, id);
    this.sentences = new SentenceList(store, id);
    this.playlists = new PlaylistList(store, id);
  }
}

export { GuildData };

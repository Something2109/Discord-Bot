import { SentenceList, WordList } from "./Lists";
import { PlaylistList } from "./Playlists";
import { ReplyChances } from "./ReplyChances";
import { SqliteStore } from "./Store";
import { WordMentions } from "./WordMentions";
import { WordRules } from "./WordRules";
import { Cooldown } from "../words/Cooldown";

/**
 * The data of a guild, kept in the shared sqlite file.
 */
class GuildData {
  readonly words: WordList;
  readonly wordRules: WordRules;
  readonly mentions: WordMentions;
  readonly chances: ReplyChances;
  readonly cooldown = new Cooldown();
  readonly sentences: SentenceList;
  readonly playlists: PlaylistList;

  constructor(readonly id: string, store: SqliteStore) {
    this.words = new WordList(store, id);
    this.wordRules = new WordRules(store, id);
    this.mentions = new WordMentions(store, id);
    this.chances = new ReplyChances(store, id);
    this.sentences = new SentenceList(store, id);
    this.playlists = new PlaylistList(store, id);
  }
}

export { GuildData };

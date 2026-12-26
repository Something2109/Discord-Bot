import type { AudioInfo } from "../music/sources/MusicSource";
import type { PlaylistInfo } from "../web/types";
import { SqliteStore } from "./Store";

const MAX_PLAYLISTS = 50;
const MAX_SONGS = 500;
const MAX_NAME = 50;

/** The same accents typed in another Unicode form are the same name. The case is kept. */
const clean = (name: string) => name.trim().normalize("NFC");

/**
 * The playlists saved by a guild.
 */
class PlaylistList {
  constructor(private store: SqliteStore, private guildId: string) {}

  list(): PlaylistInfo[] {
    return this.store.db
      .prepare(
        `SELECT p.name, COUNT(s.position) AS count, COALESCE(SUM(s.length), 0) AS length
         FROM playlist p LEFT JOIN playlist_song s ON s.playlist_id = p.id
         WHERE p.guild_id = ? GROUP BY p.id`
      )
      .all(this.guildId)
      .map((row) => ({ name: row.name as string, count: row.count as number, length: row.length as number }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** @returns The name as it is saved, or undefined if there is no such playlist. */
  find(name: string): string | undefined {
    const row = this.store.db
      .prepare("SELECT name FROM playlist WHERE guild_id = ? AND name = ?")
      .get(this.guildId, clean(name));
    return row?.name as string | undefined;
  }

  /** @returns The songs in order, or undefined if there is no such playlist. */
  songs(name: string): AudioInfo[] | undefined {
    if (this.find(name) === undefined) return undefined;
    return this.store.db
      .prepare(
        `SELECT s.url, s.title, s.length, s.picture FROM playlist_song s
         JOIN playlist p ON p.id = s.playlist_id
         WHERE p.guild_id = ? AND p.name = ? ORDER BY s.position`
      )
      .all(this.guildId, clean(name))
      .map((row) => ({
        url: row.url as string,
        title: row.title as string,
        length: (row.length as number | null) ?? undefined,
        picture: (row.picture as string | null) ?? undefined,
      }));
  }

  /**
   * Save the songs under a name.
   * @param replace True to replace the playlist already using the name.
   * @returns Why it is refused, or undefined once saved.
   */
  save(name: string, songs: AudioInfo[], replace = false): string | undefined {
    const saved = clean(name);
    const used = this.find(saved) !== undefined;
    if (!saved) return "Give the playlist a name.";
    if (saved.length > MAX_NAME) return `The name must have at most ${MAX_NAME} characters.`;
    // The menus put a name with spaces between quotes in the command line
    if (saved.includes('"')) return "The name cannot have a double quote.";
    if (songs.length === 0) return "There is no song to save.";
    if (songs.length > MAX_SONGS) return `A playlist has at most ${MAX_SONGS} songs, this one has ${songs.length}.`;
    if (used && !replace) return `There is already a playlist named ${saved}.`;
    if (!used && this.list().length >= MAX_PLAYLISTS) return `A server has at most ${MAX_PLAYLISTS} playlists.`;

    this.store.db.exec("BEGIN");
    try {
      this.remove(saved);
      const { lastInsertRowid } = this.store.db
        .prepare("INSERT INTO playlist (guild_id, name) VALUES (?, ?)")
        .run(this.guildId, saved);
      const add = this.store.db.prepare(
        "INSERT INTO playlist_song (playlist_id, position, url, title, length, picture) VALUES (?, ?, ?, ?, ?, ?)"
      );
      // YouTube gives the length as text in some replies
      songs.forEach(({ url, title, length, picture }, i) =>
        add.run(lastInsertRowid, i, url, title, Number(length) || null, picture ?? null)
      );
      this.store.db.exec("COMMIT");
    } catch (error) {
      this.store.db.exec("ROLLBACK");
      throw error;
    }
    return undefined;
  }

  /** @returns False if there is no such playlist. */
  remove(name: string): boolean {
    const { changes } = this.store.db
      .prepare("DELETE FROM playlist WHERE guild_id = ? AND name = ?")
      .run(this.guildId, clean(name));
    return changes > 0;
  }
}

export { PlaylistList };

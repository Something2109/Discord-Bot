import type { AudioInfo } from "../music/sources/MusicSource";
import { SqliteStore } from "./Store";

/**
 * The guilds whose music goes on with their saved playlists when the queue ends.
 */
class Autoplay {
  constructor(private readonly store: SqliteStore) {}

  /** @returns The playlist chosen, empty for all of them, undefined if it is off. */
  get(guildId: string): string | undefined {
    const row = this.store.db.prepare("SELECT playlist FROM autoplay WHERE guild_id = ?").get(guildId);
    return row?.playlist as string | undefined;
  }

  /** @param playlist The name as it is saved, empty for all of them. */
  set(guildId: string, playlist: string): void {
    this.store.db
      .prepare(
        `INSERT INTO autoplay (guild_id, playlist) VALUES (?, ?)
         ON CONFLICT (guild_id) DO UPDATE SET playlist = excluded.playlist`
      )
      .run(guildId, playlist);
  }

  /** @returns False if it was off. */
  remove(guildId: string): boolean {
    return this.store.db.prepare("DELETE FROM autoplay WHERE guild_id = ?").run(guildId).changes > 0;
  }

  /**
   * A random song to go on with, among the half not played for the longest time.
   * A playlist removed since leaves all the others.
   * @returns Undefined if it is off or no song is saved.
   */
  pick(guildId: string): AudioInfo | undefined {
    const playlist = this.get(guildId);
    if (playlist === undefined) return undefined;
    const row = this.store.db
      .prepare(
        `WITH song AS (
           SELECT s.url, s.title, s.length, s.picture FROM playlist_song s
           JOIN playlist p ON p.id = s.playlist_id
           WHERE p.guild_id = :guild AND (
             p.name = :playlist
             OR NOT EXISTS (SELECT 1 FROM playlist WHERE guild_id = :guild AND name = :playlist)
           )
           GROUP BY s.url
         ),
         played AS (SELECT url, MAX(id) AS last FROM song_play WHERE guild_id = :guild GROUP BY url)
         SELECT * FROM (
           SELECT song.* FROM song LEFT JOIN played ON played.url = song.url
           ORDER BY played.last, RANDOM() LIMIT (SELECT (COUNT(*) + 1) / 2 FROM song)
         ) ORDER BY RANDOM() LIMIT 1`
      )
      .get({ guild: guildId, playlist });
    return (
      row && {
        url: row.url as string,
        title: row.title as string,
        length: (row.length as number | null) ?? undefined,
        picture: (row.picture as string | null) ?? undefined,
      }
    );
  }
}

export { Autoplay };

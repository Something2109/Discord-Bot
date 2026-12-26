import type { AudioInfo } from "../music/sources/MusicSource";
import { SqliteStore } from "./Store";

/** A song that was played, with when. */
type PlayedSong = AudioInfo & { time: number };

type SongCount = { url: string; title: string; count: number };

/** The end of a period that still goes on. */
const NEVER = Number.MAX_SAFE_INTEGER;

/**
 * Each song the bot played in a guild, and who asked for it.
 */
class SongPlays {
  constructor(private readonly store: SqliteStore) {}

  add(guildId: string, { url, title, length, by }: AudioInfo, time: number): void {
    this.store.db
      .prepare("INSERT INTO song_play (guild_id, url, title, length, user_id, time) VALUES (?, ?, ?, ?, ?, ?)")
      .run(guildId, url, title, Number(length) || null, by ?? null, time);
  }

  count(guildId: string): number {
    const row = this.store.db.prepare("SELECT COUNT(*) AS total FROM song_play WHERE guild_id = ?").get(guildId);
    return row!.total as number;
  }

  /** The songs played, the last one first. */
  recent(guildId: string, limit: number, offset = 0): PlayedSong[] {
    return this.store.db
      .prepare(
        `SELECT url, title, length, user_id, time FROM song_play
         WHERE guild_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`
      )
      .all(guildId, limit, offset)
      .map((row) => ({
        url: row.url as string,
        title: row.title as string,
        length: (row.length as number | null) ?? undefined,
        by: (row.user_id as string | null) ?? undefined,
        time: row.time as number,
      }));
  }

  /** The songs played the most between two times, the second one not included. */
  songs(guildId: string, limit: number, from = 0, to = NEVER): SongCount[] {
    // With MAX, sqlite takes the title of the same row: the last one the song had
    return this.store.db
      .prepare(
        `SELECT url, title, COUNT(*) AS total, MAX(id) AS last FROM song_play
         WHERE guild_id = ? AND time >= ? AND time < ?
         GROUP BY url ORDER BY total DESC, last DESC LIMIT ?`
      )
      .all(guildId, from, to, limit)
      .map((row) => ({ url: row.url as string, title: row.title as string, count: row.total as number }));
  }

  /** Who asked for the most songs played since a time. */
  users(guildId: string, limit: number, from = 0): { id: string; count: number }[] {
    return this.store.db
      .prepare(
        `SELECT user_id, COUNT(*) AS total FROM song_play
         WHERE guild_id = ? AND time >= ? AND user_id IS NOT NULL
         GROUP BY user_id ORDER BY total DESC, user_id LIMIT ?`
      )
      .all(guildId, from, limit)
      .map((row) => ({ id: row.user_id as string, count: row.total as number }));
  }
}

export { PlayedSong, SongPlays };

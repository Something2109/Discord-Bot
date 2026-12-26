import type { AudioInfo } from "./sources/MusicSource";

/**
 * Who wants to skip the song playing. The votes are only for that song.
 */
class SkipVotes {
  private song?: AudioInfo;
  private readonly voters = new Set<string>();

  /**
   * @param listeners Who listens now: the vote of someone who left does not count.
   * @returns The votes, and how many it takes: more than half of the listeners.
   */
  add(song: AudioInfo, user: string, listeners: string[]) {
    // The same link can be twice in the queue, so the object tells the songs apart
    if (song !== this.song) this.voters.clear();
    this.song = song;
    this.voters.add(user);
    const votes = listeners.filter((id) => this.voters.has(id)).length;
    return { votes, needed: Math.floor(listeners.length / 2) + 1 };
  }
}

export { SkipVotes };

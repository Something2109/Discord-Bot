import type { PlayerDeaths } from "../database/PlayerDeaths";
import type { PlaySessions } from "../database/PlaySessions";
import { Logger } from "../Logger";
import type { PlayerStats } from "../web/types";
import { startOf } from "../words/period";
import type { Server } from "./Server";
import { parseWorldId } from "./world/worldId";

const seconds = (time: number) => Math.floor(time / 1000);

/**
 * Counts how long each player plays, and how many times they die, in the worlds of each guild.
 */
class PlayTimes {
  private readonly logger = new Logger("MCS");
  /** The players in the game now, with their session. */
  private readonly open = new Map<string, { id: number; guildId: string }>();

  /** The sessions and deaths are where they are saved, asked for each time: the database opens after this is made. */
  constructor(
    private readonly server: Pick<Server, "playerList" | "world" | "on">,
    private readonly sessions: () => PlaySessions,
    private readonly deaths: () => PlayerDeaths
  ) {
    // Sent for who joins and leaves, and for any end of the server, a crash included
    server.on("change", () => this.update());
    server.on("game", (event) => {
      if (event.type === "death") this.died(event.player);
    });
  }

  /** Called every minute too, so a bot that is killed loses a minute at most. */
  update(now = Date.now()) {
    try {
      const sessions = this.sessions();
      const players = new Map(this.server.playerList.map(({ name, time }) => [name, time.getTime()]));
      for (const [player, { id }] of this.open) {
        sessions.extend(id, now);
        if (!players.has(player)) this.open.delete(player);
      }

      const world = parseWorldId(this.server.world);
      for (const [player, start] of players) {
        if (this.open.has(player)) continue;
        this.open.set(player, { id: sessions.begin(world, player, start), guildId: world.guildId });
      }
    } catch (error) {
      // The game goes on without its times
      this.logger.error(error, "Cannot save the play times");
    }
  }

  private died(player: string) {
    try {
      this.deaths().add(parseWorldId(this.server.world), player, Date.now());
    } catch (error) {
      this.logger.error(error, "Cannot save a death");
    }
  }

  /** The players of the worlds of a guild, who played the most first. */
  list(guildId: string, now = new Date()): PlayerStats[] {
    const [week, month] = [startOf("week", now).getTime(), startOf("month", now).getTime()];
    const deaths = this.deaths().totals(guildId, week, month);
    return this.sessions()
      .totals(guildId, week, month)
      .map(({ player, week, month, all, last }) => ({
        player,
        week: seconds(week),
        month: seconds(month),
        all: seconds(all),
        lastOnline: new Date(last).toISOString(),
        online: this.open.get(player)?.guildId === guildId,
        deaths: deaths.get(player) ?? { week: 0, month: 0, all: 0 },
      }));
  }
}

export { PlayTimes };

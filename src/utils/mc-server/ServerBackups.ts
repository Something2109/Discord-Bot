import { Config } from "../Config";
import { Logger } from "../Logger";
import { AutoBackup } from "./AutoBackup";
import { Server } from "./Server";
import { WorldService } from "./world/WorldService";

/** How many of the backups made while the server runs are kept of each world. */
const AUTO_KEPT = 3;

/**
 * Backs up the world the server plays: when it stops, and from time to time
 * while it runs, as the settings say.
 */
class ServerBackups {
  private readonly logger = new Logger("MCS");
  private readonly auto: AutoBackup;
  private stopping?: Promise<void>;

  /** @param tell Tell the users about the backups. */
  constructor(
    private readonly server: Pick<Server, "online" | "playerList" | "world" | "on">,
    private readonly worlds: Pick<WorldService, "backup" | "backupStopped">,
    private readonly config: Pick<Config, "get">,
    private readonly tell: (description: string) => void
  ) {
    this.auto = new AutoBackup({
      online: () => server.online,
      players: () => server.playerList.length,
      // Without backups kept, they are only made by hand
      interval: () => (this.kept ? Number(config.get("mc.backup_interval")) : 0),
      run: () => this.backupRunning(),
    });
    server.on("stopped", (world) => (this.stopping = this.backupStopped(world)));
    server.on("game", (event) => {
      if (event.type === "join") this.auto.played();
    });
  }

  /** Called every minute. */
  tick(now?: number) {
    return this.auto.tick(now);
  }

  /** Wait for the backup of the stopped server, before the bot exits. */
  async settled() {
    await this.stopping;
  }

  private get kept() {
    return Number(this.config.get("mc.backups"));
  }

  /** Back up the world the server just saved. */
  private async backupStopped(world: string) {
    if (!this.kept) return;

    try {
      const refused = await this.worlds.backupStopped(world, this.kept);
      if (refused) this.logger.warn(refused);
      else this.tell(`Backed up the world ${world}`);
    } catch (error) {
      this.failed(world, error);
    }
  }

  /** Back up the running world, for when the server crashes. */
  private async backupRunning() {
    const { world } = this.server;
    try {
      const refused = await this.worlds.backup(world, AUTO_KEPT, true);
      if (!refused) {
        this.logger.log(`Backed up the running world ${world}`);
        return true;
      }
      this.logger.warn(refused);
      // Else it stopped, which makes its own backup
      if (this.server.online) this.tell(`Cannot back up the world ${world}: ${refused}`);
    } catch (error) {
      this.failed(world, error);
    }
    return false;
  }

  private failed(world: string, error: unknown) {
    this.logger.error(error, `Cannot back up the world ${world}`);
    this.tell(`Cannot back up the world ${world}, see the log of the bot`);
  }
}

export { AUTO_KEPT, ServerBackups };

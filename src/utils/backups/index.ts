import { config } from "../Config";
import { Database } from "../database/Database";
import { server } from "../mc-server/instance";
import { BackupMirror } from "./BackupMirror";

const CHECK_TIME = 5 * 60 * 1000;

/** Copy the backups to the folder of the settings from now on, if there is one. */
export function startBackupMirror() {
  const mirror = new BackupMirror({
    folder: () => config.get("backup.dir") as string | undefined,
    worldRoot: server.worldPath,
    worldsKept: () => Number(config.get("mc.backups")),
    database: () => Database.backups.list(),
  });
  void mirror.tick();
  setInterval(() => void mirror.tick(), CHECK_TIME).unref();
}

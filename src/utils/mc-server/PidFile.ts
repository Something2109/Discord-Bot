import fs from "node:fs";

/**
 * The pid of the running server, kept in a file to find the server
 * if the bot is killed without stopping it.
 */
class PidFile {
  constructor(readonly path: string) {}

  write(pid: number) {
    fs.writeFileSync(this.path, String(pid));
  }

  remove() {
    fs.rmSync(this.path, { force: true });
  }

  /** The pid in the file if it still runs, else the file is removed. */
  running(): number | undefined {
    if (!fs.existsSync(this.path)) return undefined;
    const pid = Number(fs.readFileSync(this.path, "utf8"));
    if (pid > 0) {
      try {
        process.kill(pid, 0);
        return pid;
      } catch (error) {
        // It runs, but as another user
        if ((error as NodeJS.ErrnoException).code === "EPERM") return pid;
      }
    }
    this.remove();
    return undefined;
  }
}

export { PidFile };

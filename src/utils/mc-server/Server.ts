import { ChildProcess, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { Updater } from "../Updater";
import { Logger } from "../Logger";
import { checkJava } from "./Java";
import { LogBuffer } from "./LogBuffer";
import { ServerEvent, parseLine } from "./LogParser";
import { readLines } from "./readLines";
import { ServerConfig } from "./ServerConfig";
import { ServerAnswers } from "./ServerAnswers";
import { isGuildId, parseWorldId } from "./world/worldId";
import { WorldVersions, worldJar } from "./worldJar";
import { SaveError, SaveWorld, WorldSave } from "./WorldSave";

/**
 * Server status.
 */
enum ServerStatus {
  Online,
  Offline,
  Starting,
  Stopping,
}

type PlayerInfo = {
  name: string;
  time: Date;
};

/** What the players write and do in the game. */
type GameEvent = Exclude<ServerEvent, { type: "done" | "saved" | "save-off" | "stopping" }>;

type ServerEvents = {
  /** After each change of the status or the players, like to refresh a panel. */
  change: [];
  /** What the players write and do. */
  game: [event: GameEvent];
  /** The world, once the server closed it cleanly. */
  stopped: [world: string];
};

/** The longest message a player can write in the game. */
const MAX_CHAT = 256;

/** The commands making the server write its world. */
const SAVES = /^(?:minecraft:)?(?:stop|save-\w+)\b/;

type Spawner = (command: string, args: string[], options: { cwd: string }) => ChildProcess;

/**
 * The Minecraft server, run by the bot as a child process.
 */
class Server extends EventEmitter<ServerEvents> {
  protected readonly Config: ServerConfig;
  protected logger = new Logger("MCS");
  /** What the server printed, and the commands sent to it. */
  readonly log = new LogBuffer();

  private state = ServerStatus.Offline;
  private process?: ChildProcess;
  private players = new Map<string, Date>();
  private idleTimer?: NodeJS.Timeout;
  private killTimer?: NodeJS.Timeout;
  private updateSender?: Updater;
  private exited?: Promise<void>;
  private readonly saving = new WorldSave((command) => this.write(command));
  /** Why a world cannot be started now, if it cannot. */
  public blocked?: (world: string) => string | undefined;
  private readonly answers = new ServerAnswers((command) => this.command(command));
  private resolveExit?: () => void;
  private worldId = "";
  /** The jar the next process runs. */
  private jarFile = "";
  /** How the version of each world is read and written, unused with the jar of the owner. */
  public worldVersion?: WorldVersions;
  /** Called with the world once its process is spawned. */
  public remember?: (id: string) => void;

  constructor(
    config = new ServerConfig(),
    private readonly spawner: Spawner = spawn
  ) {
    super();
    this.Config = config;
    this.logger.log(`Server in ${this.Config.Directory}, worlds in ${this.Config.WorldPath}`);
    const left = this.leftRunning();
    if (left) this.logger.warn(`The server of the last run is still running (pid ${left})`);
  }

  /**
   * Start the server with its world.
   * @returns Starting if it starts, else the status it was in.
   */
  async start(): Promise<ServerStatus> {
    const { state } = this;
    if (state !== ServerStatus.Offline) return state;
    const guildId = this.guildId;
    const blocked = guildId
      ? this.blocked?.(this.worldId)
      : `the world ${this.worldId || "(none)"} is not in a server, move it to a server first with world move`;
    if (blocked) {
      this.notify(`Cannot start the server: ${blocked}`);
      return state;
    }
    this.setState(ServerStatus.Starting);

    try {
      // Two servers on the same world would damage it
      const left = this.leftRunning();
      if (left) {
        throw new Error(
          `the server of the last run is still running (pid ${left}), stop it first, or delete ${this.pidFile} if it is not java`
        );
      }
      this.Config.prepare(guildId);
      // May download the jar, which takes a while
      const jar = await worldJar(this.Config.Jar, this.worldId, this.worldVersion);
      if (jar.version) await checkJava(this.Config.Java, jar.version, this.Config.Jar.info(jar.version)?.java);
      // Only once the version is downloaded and runs, so a failed start leaves the world as it was
      if (jar.toWrite) this.worldVersion?.set(this.worldId, jar.toWrite);
      this.jarFile = jar.file;
    } catch (error) {
      this.logger.error(error, "Cannot prepare the server");
      this.setState(ServerStatus.Offline, `Cannot start the server: ${(error as Error).message}`);
      return this.state;
    }

    // Stopped while preparing
    if (this.state !== ServerStatus.Starting) {
      this.setState(ServerStatus.Offline);
      return this.state;
    }

    this.spawnServer();
    return this.state;
  }

  /**
   * Ask the server to stop, and kill it if it takes too long.
   * @returns Stopping if it stops, else the status it was in.
   */
  async stop(): Promise<ServerStatus> {
    if (this.state === ServerStatus.Offline || this.state === ServerStatus.Stopping) return this.state;

    this.setState(ServerStatus.Stopping);
    this.clearIdleTimer();
    if (!this.process) return this.state; // Still preparing

    // The server saves its world as it stops
    this.saving.stop();
    this.write("stop");
    this.killTimer = setTimeout(() => {
      this.logger.warn(
        `Server did not stop in ${this.Config.StopTimeout} seconds, killing it`
      );
      this.process?.kill();
    }, this.Config.StopTimeout * 1000);
    return this.state;
  }

  /**
   * Stop the server and wait until it is closed, before the bot exits.
   */
  async shutdown() {
    if (!this.process) return;
    await this.stop();
    await this.exited;
  }

  get online() {
    return this.state === ServerStatus.Online;
  }

  async status(): Promise<ServerStatus> {
    return this.state;
  }

  /**
   * Run a command in the server console.
   * @returns False if the server is not running.
   */
  command(text: string): boolean {
    if (this.state !== ServerStatus.Online) return false;
    const command = text.replace(/^\//, "");
    if (SAVES.test(command)) this.saving.stop();
    const sent = this.write(command);
    if (sent) this.log.add(`> ${command}`);
    return sent;
  }

  /**
   * Run a command in the server console and wait for its answer.
   * @param answer All the answers it may have.
   */
  ask(command: string, answer: RegExp) {
    return this.answers.ask(command, answer);
  }

  /**
   * Show a message of Discord to the players, only as text.
   * @returns False if nobody could read it.
   */
  chat(author: string, text: string): boolean {
    if (this.state !== ServerStatus.Online || this.players.size === 0) return false;
    // § would change the colors of the line
    const clean = (value: string) => value.replaceAll("§", "").replace(/\s+/g, " ").trim();
    const shown = [...clean(text)].slice(0, MAX_CHAT).join("");
    if (!shown) return false;

    // Escaped, so the encoding java reads its input with does not matter
    const json = JSON.stringify({ text: `[Discord] ${clean(author)}: ${shown}` }).replace(
      /[^\x20-\x7e]/g,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
    );
    return this.write(`tellraw @a ${json}`);
  }

  /**
   * Run some work, like a copy, while the world is saved and does not change.
   */
  readonly whileSaved: SaveWorld = async (work) => {
    if (this.state !== ServerStatus.Online) {
      throw new SaveError("The server is not ready to save its world, try again once it is online or stopped");
    }
    return this.saving.run(work);
  };

  /**
   * The server jar, to see and change its version.
   */
  get jar() {
    return this.Config.Jar;
  }

  /**
   * The java program running the server.
   */
  get java() {
    return this.Config.Java;
  }

  /**
   * The id of the world the server loads.
   */
  get world(): string {
    return this.worldId;
  }

  /**
   * Change the world, only while the server is offline.
   */
  set world(id: string) {
    if (this.state === ServerStatus.Offline && this.worldId !== id) {
      this.worldId = id;
      this.logger.log(`Set the server's world to ${id}`);
    }
  }

  set updater(updater: Updater) {
    this.updateSender = updater;
  }

  /** The folder the server runs in for a guild, with its own files. */
  directoryOf(guildId: string) {
    return this.Config.serverDir(guildId);
  }

  /** The guild of the world, empty for a world not in a guild. */
  private get guildId() {
    const { guildId } = parseWorldId(this.worldId);
    return isGuildId(guildId) ? guildId : "";
  }

  /** The folder of the guild of the world, or the shared one for a world not in a guild. */
  get directory() {
    return this.guildId ? this.directoryOf(this.guildId) : this.Config.Directory;
  }

  /** A value of server.properties, undefined if it is not set. */
  property(key: string, guildId = this.guildId) {
    return guildId ? this.Config.readProperty(key, guildId) : this.Config.oldProperty(key);
  }

  /**
   * The folder holding the world folders.
   */
  get worldPath() {
    return this.Config.WorldPath;
  }

  /**
   * The folder of the world the server runs or is starting, if any.
   */
  get runningWorld(): string | undefined {
    return this.state === ServerStatus.Offline ? undefined : this.worldId;
  }

  /**
   * The players in the server, with the time they joined.
   */
  get playerList(): PlayerInfo[] {
    return [...this.players].map(([name, time]) => ({ name, time }));
  }

  /**
   * The address players connect to, if set.
   */
  get address() {
    return this.Config.Address;
  }

  private get pidFile() {
    return path.join(this.Config.Directory, "server.pid");
  }

  /**
   * The pid of the server started by a bot that was killed, if it still runs.
   */
  leftRunning(): number | undefined {
    if (this.process || !fs.existsSync(this.pidFile)) return undefined;
    const pid = Number(fs.readFileSync(this.pidFile, "utf8"));
    if (pid > 0) {
      try {
        process.kill(pid, 0);
        return pid;
      } catch (error) {
        // It runs, but as another user
        if ((error as NodeJS.ErrnoException).code === "EPERM") return pid;
      }
    }
    fs.rmSync(this.pidFile, { force: true });
    return undefined;
  }

  private spawnServer() {
    const world = parseWorldId(this.worldId);
    const child = this.spawner(this.Config.Java, this.Config.arguments(world, this.jarFile), {
      cwd: this.Config.serverDir(world.guildId),
    });
    this.process = child;
    // Kept while it runs, to find it if the bot is killed
    if (child.pid) fs.writeFileSync(this.pidFile, String(child.pid));
    try {
      this.remember?.(this.worldId);
    } catch (error) {
      this.logger.error(error, `Cannot remember ${this.worldId} as the last world`);
    }
    this.exited = new Promise((resolve) => (this.resolveExit = resolve));

    // Read whole lines: a chunk of output may end in the middle of one
    if (child.stdout) readLines(child.stdout, (line) => this.onLine(line));
    if (child.stderr) {
      readLines(child.stderr, (line) => {
        if (!line.trim()) return;
        this.log.add(line);
        this.logger.warn(`Server: ${line}`);
      });
    }
    // Written to just as it dies: without a listener, this stops the bot
    child.stdin?.on("error", (error) => this.logger.warn(`Cannot write to the server: ${error.message}`));
    // Emitted when java cannot be started, e.g. it is not installed.
    child.on("error", (error) => this.onError(child, error));
    child.on("close", (code, signal) => this.onClose(child, code, signal));
  }

  private onLine(line: string) {
    if (!line.trim()) return;
    this.log.add(line);
    this.logger.log(line);

    this.answers.read(line);
    const event = parseLine(line);
    switch (event?.type) {
      case "done":
        if (this.state !== ServerStatus.Starting) return;
        this.setState(ServerStatus.Online, "Server starts successfully");
        this.checkIdle();
        break;
      case "saved":
        this.saving.saved();
        break;
      case "save-off":
        this.saving.off();
        break;
      case "stopping":
        // Maybe by a player, not by the bot
        this.saving.stop();
        break;
      case "join":
        this.players.set(event.player, new Date());
        this.notify(`${event.player} joined the game`);
        this.checkIdle();
        this.emit("game", event);
        break;
      case "leave":
        this.players.delete(event.player);
        this.notify(`${event.player} left the game`);
        this.checkIdle();
        this.emit("game", event);
        break;
      case "chat":
        this.emit("game", event);
        break;
      case "death":
        // Another line may start like one, for something that is not a player
        if (this.players.has(event.player)) this.emit("game", event);
        break;
    }
  }

  private onClose(child: ChildProcess, code: number | null, signal: NodeJS.Signals | null) {
    if (this.process !== child) return;
    fs.rmSync(this.pidFile, { force: true });
    this.reset();

    if (code === 0) {
      this.logger.log("Server stopped");
      this.notify("Server stops successfully");
    } else {
      const reason = code !== null ? `exit code ${code}` : `signal ${signal}`;
      this.logger.warn(`Server stopped unexpectedly with ${reason}`);
      this.notify(`Server stops unexpectedly (${reason})`);
    }
    // A crash may leave a damaged world, which must not replace a good backup
    if (code === 0) this.emit("stopped", this.worldId);
  }

  private onError(child: ChildProcess, error: Error) {
    this.logger.error(error, "Server process error");
    if (this.process !== child) return;

    child.kill();
    this.reset();
    this.notify(`Server encounters error: ${error.message}`);
  }

  /**
   * Stop the server after some time without players.
   */
  private checkIdle() {
    const timeout = this.Config.TimeoutTime;
    if (this.state !== ServerStatus.Online || timeout <= 0) return;

    if (this.players.size > 0) {
      this.clearIdleTimer();
    } else if (!this.idleTimer) {
      this.notify(`Server has no player playing, close in ${timeout} minutes`);
      this.idleTimer = setTimeout(() => {
        this.idleTimer = undefined;
        this.notify("Server is stopping due to no player playing");
        this.stop();
      }, timeout * 60000);
    }
  }

  private clearIdleTimer() {
    clearTimeout(this.idleTimer);
    this.idleTimer = undefined;
  }

  private write(text: string): boolean {
    const stdin = this.process?.stdin;
    if (!stdin?.writable) return false;
    stdin.write(`${text}\n`);
    return true;
  }

  /** Change the status, and only then tell it: who listens reads the new one. */
  private setState(state: ServerStatus, description?: string) {
    this.state = state;
    if (description) this.updateSender?.send({ description });
    this.emit("change");
  }

  private notify(description: string) {
    this.setState(this.state, description);
  }

  /**
   * Forget the closed process, before telling it.
   */
  private reset() {
    this.process = undefined;
    this.state = ServerStatus.Offline;
    this.saving.stop();
    this.answers.stop();
    this.players.clear();
    this.clearIdleTimer();
    clearTimeout(this.killTimer);
    this.killTimer = undefined;
    this.resolveExit?.();
  }
}

export { GameEvent, Server, ServerStatus, PlayerInfo, Spawner };

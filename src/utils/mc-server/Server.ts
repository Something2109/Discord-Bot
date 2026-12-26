import { ChildProcess, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import path from "node:path";
import { Updater } from "../Updater";
import { Logger } from "../Logger";
import { IdleStop, MAX_DELAY } from "./IdleStop";
import { checkJava, realJava } from "./Java";
import { LogBuffer } from "./LogBuffer";
import { ServerEvent, parseLine } from "./LogParser";
import { PidFile } from "./PidFile";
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
type GameEvent = Exclude<ServerEvent, { type: "done" | "saved" | "save-off" | "stopping" | "crash" }>;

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
  private readonly idle = new IdleStop({
    minutes: () => this.Config.TimeoutTime,
    idle: () => this.state === ServerStatus.Online && this.players.size === 0,
    tell: (description) => this.notify(description),
    stop: () => void this.stop(),
  });
  private killTimer?: NodeJS.Timeout;
  private updateSender?: Pick<Updater, "send">;
  private exited?: Promise<void>;
  private readonly saving = new WorldSave((command) => this.write(command));
  /** Why a world cannot be started now, if it cannot. */
  public blocked?: (world: string) => string | undefined;
  private readonly answers = new ServerAnswers((command) => this.command(command));
  private resolveExit?: () => void;
  private readonly pidFile: PidFile;
  /** The bot exits: a server started now would be left running. */
  private closing = false;
  /** What the running process went through, to know if it leaves a good world. */
  private ready = false;
  private crashed = false;
  private worldId = "";
  /** The jar the next process runs, and the java running it. */
  private jarFile = "";
  private javaFile = "";
  /** How the version of each world is read and written, unused with the jar of the owner. */
  public worldVersion?: WorldVersions;
  /** Called with the world once its process is spawned. */
  public remember?: (id: string) => void;

  constructor(
    config = new ServerConfig(),
    private readonly spawner: Spawner = spawn,
    private readonly findJava = realJava
  ) {
    super();
    this.Config = config;
    this.pidFile = new PidFile(path.join(config.Directory, "server.pid"));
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
    if (state !== ServerStatus.Offline || this.closing) return state;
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
          `the server of the last run is still running (pid ${left}), stop it first, ` +
            `or delete ${this.pidFile.path} if it is not java`
        );
      }
      this.Config.prepare(guildId);
      // May download the jar, which takes a while
      const jar = await worldJar(this.Config.Jar, this.worldId, this.worldVersion);
      if (jar.version) await checkJava(this.Config.Java, jar.version, this.Config.Jar.info(jar.version)?.java);
      // Only once the version is downloaded and runs, so a failed start leaves the world as it was
      if (jar.toWrite) this.worldVersion?.set(this.worldId, jar.toWrite);
      this.jarFile = jar.file;
      this.javaFile = await this.findJava(this.Config.Java);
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

    try {
      this.spawnServer();
    } catch (error) {
      this.logger.error(error, "Cannot spawn the server");
      this.setState(ServerStatus.Offline, `Cannot start the server: ${(error as Error).message}`);
    }
    return this.state;
  }

  /**
   * Ask the server to stop, and kill it if it takes too long.
   * @returns Stopping if it stops, else the status it was in.
   */
  async stop(): Promise<ServerStatus> {
    if (this.state === ServerStatus.Offline || this.state === ServerStatus.Stopping) return this.state;

    this.setState(ServerStatus.Stopping);
    this.idle.clear();
    if (!this.process) return this.state; // Still preparing

    // The server saves its world as it stops
    this.saving.stop();
    this.write("stop");
    this.killTimer = setTimeout(() => {
      this.logger.warn(
        `Server did not stop in ${this.Config.StopTimeout} seconds, killing it`
      );
      this.process?.kill();
    }, Math.min(this.Config.StopTimeout * 1000, MAX_DELAY));
    return this.state;
  }

  /**
   * Stop the server and wait until it is closed, before the bot exits.
   */
  async shutdown() {
    this.closing = true;
    // Also stops a start still preparing, which has no process yet
    await this.stop();
    if (this.process) await this.exited;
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

  set updater(updater: Pick<Updater, "send">) {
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

  /** A value of the server.properties of a guild, undefined if it is not set. */
  property(key: string, guildId: string) {
    return this.Config.readProperty(key, guildId);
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

  /**
   * The pid of the server started by a bot that was killed, if it still runs.
   */
  leftRunning(): number | undefined {
    return this.process ? undefined : this.pidFile.running();
  }

  private spawnServer() {
    const world = parseWorldId(this.worldId);
    const child = this.spawner(this.javaFile, this.Config.arguments(world, this.jarFile), {
      cwd: this.Config.serverDir(world.guildId),
    });
    this.process = child;
    this.ready = false;
    this.crashed = false;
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

    // Once it is followed: neither must leave a running server the bot cannot stop
    try {
      if (child.pid) this.pidFile.write(child.pid);
    } catch (error) {
      this.logger.error(error, "Cannot keep the pid of the server, it will not be found if the bot is killed");
    }
    try {
      this.remember?.(this.worldId);
    } catch (error) {
      this.logger.error(error, `Cannot remember ${this.worldId} as the last world`);
    }
  }

  private onLine(line: string) {
    if (!line.trim()) return;
    this.log.add(line);
    this.logger.log(line);

    this.answers.read(line);
    const event = parseLine(line);
    switch (event?.type) {
      case "done":
        this.ready = true;
        if (this.state !== ServerStatus.Starting) return;
        this.setState(ServerStatus.Online, "Server starts successfully");
        this.idle.check();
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
      case "crash":
        this.crashed = true;
        break;
      case "join":
        this.players.set(event.player, new Date());
        this.notify(`${event.player} joined the game`);
        this.idle.check();
        this.emit("game", event);
        break;
      case "leave":
        this.players.delete(event.player);
        this.notify(`${event.player} left the game`);
        this.idle.check();
        this.emit("game", event);
        break;
      case "chat":
        this.emit("game", event);
        break;
      case "death":
      case "advancement":
        // Another line may start like one, for something that is not a player
        if (this.players.has(event.player)) this.emit("game", event);
        break;
    }
  }

  private onClose(child: ChildProcess, code: number | null, signal: NodeJS.Signals | null) {
    if (this.process !== child) return;
    const asked = this.state === ServerStatus.Stopping;
    this.reset();
    try {
      this.pidFile.remove();
    } catch (error) {
      // Harmless: its pid no longer runs, which the next start finds out
      this.logger.error(error, "Cannot remove the pid file of the stopped server");
    }

    // Minecraft also ends with 0 after a crash, or a world it cannot load
    if (code === 0 && this.crashed) {
      this.notify("Server stops after a crash, see its log");
    } else if (code === 0 && !this.ready && !asked) {
      this.notify("Server stops before it was ready, see its log");
    } else if (code === 0) {
      this.logger.log("Server stopped");
      this.notify("Server stops successfully");
    } else {
      const reason = code !== null ? `exit code ${code}` : `signal ${signal}`;
      this.logger.warn(`Server stopped unexpectedly with ${reason}`);
      this.notify(`Server stops unexpectedly (${reason})`);
    }
    // A crash may leave a damaged world, which must not replace a good backup
    if (code === 0 && this.ready && !this.crashed) this.emit("stopped", this.worldId);
  }

  private onError(child: ChildProcess, error: Error) {
    this.logger.error(error, "Server process error");
    if (this.process !== child) return;

    child.kill();
    this.reset();
    this.notify(`Server encounters error: ${error.message}`);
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
    this.idle.clear();
    clearTimeout(this.killTimer);
    this.killTimer = undefined;
    this.resolveExit?.();
  }
}

export { GameEvent, Server, ServerStatus, PlayerInfo, Spawner };

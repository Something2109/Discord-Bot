import fs from "node:fs";
import path from "node:path";
import { Config, config as botConfig } from "../Config";
import { ServerJar } from "./ServerJar";
import { WorldRef, isGuildId } from "./world/worldId";

const PROPERTIES = "server.properties";

/**
 * Read a property of a server.properties.
 * @returns The value, or undefined without the file or the property.
 */
function readPropertyIn(directory: string, key: string): string | undefined {
  const file = path.join(directory, PROPERTIES);
  if (!fs.existsSync(file)) return undefined;
  const line = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .find((text) => text.startsWith(`${key}=`));
  return line?.slice(key.length + 1);
}

/**
 * The settings of the Minecraft server. The folders are read once,
 * the others at each start, so "config set" changes them.
 */
class ServerConfig {
  /** The folder shared by every guild, holding the jars and the pid of the server. */
  public readonly Directory: string;
  public readonly Jar: ServerJar;
  /** The folder holding the folders of the guilds. */
  public readonly WorldPath: string;

  constructor(private readonly config: Config = botConfig) {
    let directory = path.resolve(String(config.get("mc.dir")));
    // A jar given in MC_DIR is used as it is, else the bot downloads them
    let customJar: string | undefined;
    if (directory.endsWith(".jar")) {
      customJar = directory;
      directory = path.dirname(directory);
    }
    this.Directory = directory;
    this.Jar = new ServerJar(this.Directory, fetch, customJar);
    this.WorldPath = path.resolve(String(config.get("mc.world_dir")));
  }

  /**
   * The folder the server runs in for a guild, with its own server.properties, whitelist and worlds.
   */
  serverDir(guildId: string): string {
    // The id becomes a path, so anything else could reach outside the worlds
    if (!isGuildId(guildId)) throw new Error(`"${guildId}" is not a guild id`);
    return path.join(this.WorldPath, guildId);
  }

  /** The java program, a path or a command of the PATH. */
  get Java() {
    return String(this.config.get("mc.java"));
  }

  /** The address players connect to, undefined if not set. */
  get Address() {
    return this.config.get("mc.address") as string | undefined;
  }

  /** Minutes without player before the server stops, 0 to never stop. */
  get TimeoutTime() {
    return Number(this.config.get("mc.timeout"));
  }

  /** Seconds to wait for the server to stop before killing it. */
  get StopTimeout() {
    return Number(this.config.get("mc.stop_timeout"));
  }

  /**
   * The arguments of java to start the server with a world and a jar.
   * The world is given with --universe and --world,
   * so the server finds it wherever the bot runs from.
   */
  arguments(world: WorldRef, jar: string): string[] {
    return [
      `-Xms${this.config.get("mc.init_memory")}M`,
      `-Xmx${this.config.get("mc.max_memory")}M`,
      // On Windows java writes in the code page of the system, which loses accents
      "-Dstdout.encoding=UTF-8",
      "-Dstderr.encoding=UTF-8",
      // The jar unpacks its libraries where it runs: one copy for every guild instead of one each
      `-DbundlerRepoDir=${this.Directory}`,
      "-jar",
      jar,
      ...(this.config.get("mc.gui") ? [] : ["--nogui"]),
      "--universe",
      this.serverDir(world.guildId),
      "--world",
      world.folder,
    ];
  }

  /**
   * Make the folders the server needs to start for a guild, with the accepted EULA.
   */
  prepare(guildId: string) {
    const directory = this.serverDir(guildId);
    fs.mkdirSync(this.Directory, { recursive: true });
    fs.mkdirSync(directory, { recursive: true });

    const eula = path.join(directory, "eula.txt");
    if (!fs.existsSync(eula) || !/eula=true/.test(fs.readFileSync(eula, "utf8"))) {
      fs.writeFileSync(eula, "eula=true\n");
    }
  }

  /**
   * Read a property of the server.properties of a guild.
   * @returns The value, or undefined without the file or the property.
   */
  readProperty(key: string, guildId: string): string | undefined {
    return readPropertyIn(this.serverDir(guildId), key);
  }

  /**
   * A property of the server.properties shared by every world before the guild folders.
   */
  oldProperty(key: string): string | undefined {
    return readPropertyIn(this.Directory, key);
  }

  /**
   * Write a property of the server.properties of a guild, keeping the others.
   */
  writeProperty(key: string, value: string, guildId: string) {
    const directory = this.serverDir(guildId);
    const file = path.join(directory, PROPERTIES);
    const lines = fs.existsSync(file)
      ? fs.readFileSync(file, "utf8").split(/\r?\n/)
      : [];
    const index = lines.findIndex((text) => text.startsWith(`${key}=`));
    const line = `${key}=${value.replaceAll("\\", "\\\\")}`;

    if (index >= 0) lines[index] = line;
    else lines.splice(lines[lines.length - 1] === "" ? lines.length - 1 : lines.length, 0, line);

    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(file, lines.join("\n").replace(/\n?$/, "\n"));
  }
}

export { ServerConfig };

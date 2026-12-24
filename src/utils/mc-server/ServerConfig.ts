import fs from "node:fs";
import path from "node:path";
import { Config, config as botConfig } from "../Config";
import { ServerJar } from "./ServerJar";

/**
 * The settings of the Minecraft server. The folders are read once,
 * the others at each start, so "config set" changes them.
 */
class ServerConfig {
  /** The folder the server runs in, holding the jar and server.properties. */
  public readonly Directory: string;
  public readonly Jar: ServerJar;
  /** The folder holding the world folders. */
  public readonly WorldPath: string;
  private worldName: string;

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
    this.worldName = this.readProperty("level-name") ?? "world";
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
   * The folder of the world the server loads.
   */
  get world(): string {
    return this.worldName;
  }

  set world(name: string) {
    this.worldName = name;
    // Remembered for the next start of the bot
    this.writeProperty("level-name", name);
  }

  /**
   * The arguments of java to start the server with the world.
   * The world is given with --universe and --world,
   * so the server finds it wherever the bot runs from.
   */
  arguments(world = this.worldName): string[] {
    return [
      `-Xms${this.config.get("mc.init_memory")}M`,
      `-Xmx${this.config.get("mc.max_memory")}M`,
      // On Windows java writes in the code page of the system, which loses accents
      "-Dstdout.encoding=UTF-8",
      "-Dstderr.encoding=UTF-8",
      "-jar",
      this.jarFile,
      ...(this.config.get("mc.gui") ? [] : ["--nogui"]),
      "--universe",
      this.WorldPath,
      "--world",
      world,
    ];
  }

  private get jarFile() {
    const file = this.Jar.file;
    if (!file) throw new Error("There is no server jar, install a version first");
    return file;
  }

  /**
   * Make what the server needs to start: its folders, the accepted EULA
   * and the jar, downloaded if missing.
   */
  async prepare() {
    fs.mkdirSync(this.Directory, { recursive: true });
    fs.mkdirSync(this.WorldPath, { recursive: true });

    const eula = path.join(this.Directory, "eula.txt");
    if (!fs.existsSync(eula) || !/eula=true/.test(fs.readFileSync(eula, "utf8"))) {
      fs.writeFileSync(eula, "eula=true\n");
    }

    await this.Jar.ensureCurrent();
  }

  /**
   * Read a property of server.properties.
   * @returns The value, or undefined without the file or the property.
   */
  readProperty(key: string): string | undefined {
    const file = path.join(this.Directory, "server.properties");
    if (!fs.existsSync(file)) return undefined;
    const line = fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .find((text) => text.startsWith(`${key}=`));
    return line?.slice(key.length + 1);
  }

  /**
   * Write a property of server.properties, keeping the others.
   */
  writeProperty(key: string, value: string) {
    const file = path.join(this.Directory, "server.properties");
    const lines = fs.existsSync(file)
      ? fs.readFileSync(file, "utf8").split(/\r?\n/)
      : [];
    const index = lines.findIndex((text) => text.startsWith(`${key}=`));
    const line = `${key}=${value.replaceAll("\\", "\\\\")}`;

    if (index >= 0) lines[index] = line;
    else lines.splice(lines[lines.length - 1] === "" ? lines.length - 1 : lines.length, 0, line);

    fs.mkdirSync(this.Directory, { recursive: true });
    fs.writeFileSync(file, lines.join("\n").replace(/\n?$/, "\n"));
  }
}

export { ServerConfig };

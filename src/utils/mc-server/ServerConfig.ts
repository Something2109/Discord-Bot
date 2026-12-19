import fs from "node:fs";
import path from "node:path";
import { ServerJar } from "./ServerJar";

/**
 * The settings of the Minecraft server, read from the env variables.
 */
class ServerConfig {
  /** The folder the server runs in, holding the jar and server.properties. */
  public readonly Directory: string;
  public readonly Jar: ServerJar;
  /** The java program, a path or a command of the PATH. */
  public readonly Java: string;
  /** The folder holding the world folders. */
  public readonly WorldPath: string;
  /** The address players connect to, undefined if not set. */
  public readonly Address?: string;
  /** Minutes without player before the server stops, 0 to never stop. */
  public readonly TimeoutTime: number;
  /** Seconds to wait for the server to stop before killing it. */
  public readonly StopTimeout: number;
  private readonly memory: string[];
  private readonly gui: boolean;
  private worldName: string;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    let directory = path.resolve(env.MC_DIR || path.join(".", "mc-server"));
    // A jar given in MC_DIR is used as it is, else the bot downloads them
    let customJar: string | undefined;
    if (directory.endsWith(".jar")) {
      customJar = directory;
      directory = path.dirname(directory);
    }
    this.Directory = directory;
    this.Jar = new ServerJar(this.Directory, fetch, customJar);
    this.Java = env.MC_JAVA || "java";
    this.WorldPath = path.resolve(env.MC_WORLD_DIR || "world");
    this.memory = [
      `-Xms${megabytes(env.MC_INIT_MEMORY, 2048)}M`,
      `-Xmx${megabytes(env.MC_MAX_MEMORY, 4096)}M`,
    ];
    this.gui = env.MC_GUI === "true";
    if (env.MC_ADDRESS) {
      this.Address = env.MC_PORT
        ? `${env.MC_ADDRESS}:${env.MC_PORT}`
        : env.MC_ADDRESS;
    }
    this.TimeoutTime = number(env.MC_TIMEOUT, 5);
    this.StopTimeout = number(env.MC_STOP_TIMEOUT, 60);
    this.worldName = this.readProperty("level-name") ?? "world";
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
      ...this.memory,
      "-jar",
      this.jarFile,
      ...(this.gui ? [] : ["--nogui"]),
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

    await this.Jar.ensure();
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

function megabytes(value: string | undefined, fallback: number) {
  return value && /^\d+$/.test(value) ? value : String(fallback);
}

function number(value: string | undefined, fallback: number) {
  const parsed = value ? parseFloat(value) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export { ServerConfig };

import path from "node:path";
import type { Surface } from "./command/Command";
import type { SettingInfo } from "./web/types";

/**
 * Where the changed settings are saved, so they outlive a restart.
 */
type SettingStore = {
  get(name: string): string | undefined;
  set(name: string, value: string): void;
  delete(name: string): void;
};

type Value = string | number | boolean | undefined;
type Source = SettingInfo["source"];

type Setting = {
  name: string;
  env: string;
  description: string;
  /** The value of a missing or bad setting. */
  fallback?: Value;
  /** The bot cannot start without it. */
  required?: boolean;
  /** Changed by "config set" without restarting, else only in .env. */
  live?: boolean;
  /**
   * Changed only from the console: the web token must not be enough
   * to run a program, copy the data to a place or make the bot ask an address of its choice.
   */
  consoleOnly?: boolean;
  secret?: boolean;
  /** @returns The value, or an Error saying what is wrong. */
  parse: (text: string) => Value | Error;
};

const text = (value: string) => value;

function minNumber(min: number, integer = false) {
  return (value: string) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < min || (integer && !Number.isInteger(parsed))) {
      return new Error(`needs ${integer ? "a whole number" : "a number"} of at least ${min}`);
    }
    return parsed;
  };
}

/** 4096, 4096M or 4G, in megabytes. */
function megabytes(value: string) {
  const match = /^(\d+)\s*([mg]?)b?$/i.exec(value.trim());
  if (!match || Number(match[1]) === 0) return new Error("needs a size like 4096, 4096M or 4G");
  return Number(match[1]) * (match[2].toLowerCase() === "g" ? 1024 : 1);
}

function boolean(value: string) {
  if (/^(true|yes|on|1)$/i.test(value)) return true;
  if (/^(false|no|off|0)$/i.test(value)) return false;
  return new Error("needs true or false");
}

function port(value: string) {
  const parsed = minNumber(1, true)(value);
  return typeof parsed === "number" && parsed > 65535 ? new Error("needs a port from 1 to 65535") : parsed;
}

/** Whole, as a service does not start in the folder of the bot. */
function fullPath(value: string) {
  return path.isAbsolute(value) ? value : new Error("needs a full path");
}

function webAddress(value: string) {
  return /^https?:\/\/[^\s/?#]+[^\s?#]*$/i.test(value) && URL.canParse(value)
    ? value
    : new Error("needs an address like http://localhost:5000/api");
}

const SETTINGS: Setting[] = [
  { name: "token", env: "TOKEN", description: "The Discord bot token", required: true, secret: true, parse: botToken },
  {
    name: "mc.dir",
    env: "MC_DIR",
    description: "The server folder, or your own .jar file",
    fallback: "mc-server",
    parse: text,
  },
  {
    name: "mc.world_dir",
    env: "MC_WORLD_DIR",
    description: "The folder holding the worlds",
    fallback: "world",
    parse: text,
  },
  {
    name: "mc.java",
    env: "MC_JAVA",
    description: "The java program running the server",
    fallback: "java",
    live: true,
    consoleOnly: true,
    parse: text,
  },
  {
    name: "mc.init_memory",
    env: "MC_INIT_MEMORY",
    description: "The memory the server starts with (MB)",
    fallback: 2048,
    live: true,
    parse: megabytes,
  },
  {
    name: "mc.max_memory",
    env: "MC_MAX_MEMORY",
    description: "The most memory the server takes (MB)",
    fallback: 4096,
    live: true,
    parse: megabytes,
  },
  {
    name: "mc.gui",
    env: "MC_GUI",
    description: "Show the window of the server",
    fallback: false,
    live: true,
    parse: boolean,
  },
  {
    name: "mc.timeout",
    env: "MC_TIMEOUT",
    description: "Minutes without player before the server stops, 0 to never",
    fallback: 5,
    live: true,
    parse: minNumber(0),
  },
  {
    name: "mc.stop_timeout",
    env: "MC_STOP_TIMEOUT",
    description: "Seconds to wait for the server to stop before killing it",
    fallback: 60,
    live: true,
    parse: minNumber(0),
  },
  {
    name: "mc.backups",
    env: "MC_BACKUPS",
    description: "Backups kept of each world, one is made when the server stops, 0 to only make them by hand",
    fallback: 5,
    live: true,
    parse: minNumber(0, true),
  },
  {
    name: "mc.backup_interval",
    env: "MC_BACKUP_INTERVAL",
    description: "Minutes between two backups while someone plays, 0 to only back up when the server stops",
    fallback: 30,
    live: true,
    parse: minNumber(0),
  },
  {
    name: "mc.address",
    env: "MC_ADDRESS",
    description: "The address players connect to, with the port if needed",
    live: true,
    parse: text,
  },
  {
    name: "backup.dir",
    env: "BACKUP_DIR",
    description: "A folder on another disk to also copy the backups to",
    live: true,
    consoleOnly: true,
    parse: fullPath,
  },
  {
    name: "pc.api",
    env: "PC_API",
    description: "The address of the API of PC Builder, for the pc commands",
    live: true,
    consoleOnly: true,
    parse: webAddress,
  },
  { name: "web.port", env: "WEB_PORT", description: "The port of the web panel, closed if not set", parse: port },
  { name: "web.token", env: "WEB_TOKEN", description: "The password of the web panel", secret: true, parse: webToken },
  {
    name: "web.host",
    env: "WEB_HOST",
    description: "The address the web panel listens on",
    fallback: "127.0.0.1",
    parse: text,
  },
];

/** A bot token starts with the bot id in base64. */
function botToken(value: string) {
  return /^\d{17,20}$/.test(applicationId(value)) ? value : new Error("is not a bot token");
}

function applicationId(token: string) {
  return Buffer.from(token.split(".")[0], "base64").toString();
}

function webToken(value: string) {
  return value.length < 12 ? new Error("needs at least 12 characters") : value;
}

/**
 * The settings of the bot: .env gives them, and the live ones can be
 * changed while the bot runs, saved in the store over the .env value.
 */
class Config {
  /** Set once the database is open. */
  store?: SettingStore;

  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  /** The value, from the store, then .env, then the fallback. */
  get(name: string): Value {
    return this.read(this.setting(name)).value;
  }

  /** The id of the bot, read from its token. */
  get applicationId() {
    return applicationId(String(this.get("token") ?? ""));
  }

  /**
   * Check .env once at the start.
   * @returns The errors stopping the bot and the warnings of bad values.
   */
  check() {
    const errors: string[] = [];
    const warnings: string[] = [];
    for (const setting of SETTINGS) {
      const raw = this.envText(setting);
      const parsed = raw === undefined ? undefined : setting.parse(raw);
      if (parsed instanceof Error) {
        (setting.required ? errors : warnings).push(
          `${setting.env} ${parsed.message}${setting.required ? "" : `, using ${show(setting, setting.fallback)}`}`
        );
      } else if (raw === undefined && setting.required) {
        errors.push(`${setting.env} is missing: ${setting.description}`);
      }
    }
    const memory = this.memoryProblem();
    if (memory) warnings.push(memory);
    return { errors, warnings };
  }

  /** True if the value of the setting is never shown, undefined if there is no such setting. */
  isSecret(name: string): boolean | undefined {
    const setting = SETTINGS.find((item) => item.name === name);
    return setting && !!setting.secret;
  }

  /** Every setting with its value and where it comes from. */
  list(): SettingInfo[] {
    return SETTINGS.map((setting) => {
      const { value, source } = this.read(setting);
      return {
        name: setting.name,
        description: setting.description,
        value: show(setting, value),
        source,
        live: !!setting.live,
        consoleOnly: !!setting.consoleOnly,
      };
    });
  }

  /**
   * Save a new value of a live setting.
   * @returns Why it is refused, if it is.
   */
  set(name: string, value: string, from: Surface = "cli"): string | undefined {
    const setting = SETTINGS.find((item) => item.name === name);
    if (!setting) return `There is no setting ${name}`;
    if (!setting.live) return `${name} is only read at the start, change ${setting.env} in .env and restart the bot`;
    if (setting.consoleOnly && from !== "cli") return consoleOnly(name);
    if (!this.store) return "The settings cannot be saved now";

    const parsed = setting.parse(value.trim());
    if (parsed instanceof Error) return `${name} ${parsed.message}`;

    const old = this.store.get(name);
    this.store.set(name, value.trim());
    const memory = this.memoryProblem();
    if (memory) {
      if (old === undefined) this.store.delete(name);
      else this.store.set(name, old);
      return memory;
    }
  }

  /**
   * Go back to the .env value.
   * @returns Why it is refused, if it is.
   */
  reset(name: string, from: Surface = "cli"): string | undefined {
    const setting = SETTINGS.find((item) => item.name === name);
    if (!setting?.live) return `There is no setting ${name} to reset`;
    if (setting.consoleOnly && from !== "cli") return consoleOnly(name);

    const old = this.store?.get(name);
    this.store?.delete(name);
    const memory = this.memoryProblem();
    if (memory && old !== undefined) {
      this.store?.set(name, old);
      return memory;
    }
  }

  private setting(name: string) {
    const setting = SETTINGS.find((item) => item.name === name);
    if (!setting) throw new Error(`There is no setting ${name}`);
    return setting;
  }

  private read(setting: Setting): { value: Value; source: Source } {
    const saved = setting.live ? this.store?.get(setting.name) : undefined;
    for (const [raw, source] of [[saved, "set"], [this.envText(setting), "env"]] as const) {
      if (raw === undefined) continue;
      const parsed = setting.parse(raw);
      if (!(parsed instanceof Error)) return { value: parsed, source };
    }
    return { value: setting.fallback, source: "default" };
  }

  private envText(setting: Setting) {
    let raw = this.env[setting.env]?.trim();
    // MC_PORT is kept for the old .env files
    if (raw && setting.env === "MC_ADDRESS" && this.env.MC_PORT) raw += `:${this.env.MC_PORT}`;
    return raw ? raw : undefined;
  }

  private memoryProblem() {
    const start = Number(this.get("mc.init_memory"));
    const max = Number(this.get("mc.max_memory"));
    if (start > max) return `The start memory (${start} MB) is more than the max memory (${max} MB)`;
  }
}

const consoleOnly = (name: string) => `${name} can be changed only from the console of the bot`;

function show(setting: Setting, value: Value) {
  if (value === undefined) return "not set";
  return setting.secret ? "(hidden)" : String(value);
}

/** The settings of the running bot. */
const config = new Config();

export { Config, config, SettingStore };

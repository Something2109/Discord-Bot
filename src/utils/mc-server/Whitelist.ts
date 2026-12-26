import fs from "node:fs";
import path from "node:path";
import type { WhitelistInfo } from "../web/types";
import type { Server } from "./Server";
import { AnswerError } from "./ServerAnswers";
import { isGuildId, parseWorldId } from "./world/worldId";

/** How a name is written in a reply, like to keep it from being read as formatting. */
type Show = (name: string) => string;

const NAME = /^[\w.]{1,16}$/;
const NOT_A_NAME = "This is not a player name: it needs 1 to 16 letters, digits, _ or .";
const CHANGE = /^whitelist (?:(on|off)|(add|remove) (\S+))$/;
const UNKNOWN = "That player does not exist";
const CHANGES = {
  add: { done: "Added", where: "to the whitelist", refused: "Player is already whitelisted" },
  remove: { done: "Removed", where: "from the whitelist", refused: "Player is not whitelisted" },
};

const isPlayerName = (text: string) => NAME.test(text);

/** The names in whitelist.json, written by the server at each change. */
function readNames(file: string): string[] {
  if (!fs.existsSync(file)) return [];
  const entries: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(entries)) throw new Error("not a list");
  return entries
    .map((entry: { name?: unknown } | null) => entry?.name)
    .filter((name): name is string => typeof name === "string")
    .sort((a, b) => a.localeCompare(b));
}

/**
 * The players allowed in the server, one list for each guild, shared by its worlds.
 * Read from the files of the guild folder, and only changed by the commands of the server.
 */
class Whitelist {
  /** The last value read for each guild. */
  private readonly enabled = new Map<string, boolean>();

  constructor(private readonly server: Pick<Server, "world" | "directoryOf" | "property" | "ask">) {}

  /** True for a console command changing the whitelist. */
  static changes(command: string) {
    return CHANGE.test(command);
  }

  info(guildId: string): WhitelistInfo {
    // The id becomes a folder name
    if (!isGuildId(guildId)) return { enabled: false, players: [], error: `${guildId || "Nothing"} is not a server` };

    try {
      const value = this.server.property("white-list", guildId);
      // The server empties the file before writing it again: the last value still holds
      if (value !== undefined) this.enabled.set(guildId, value === "true");
      const players = readNames(path.join(this.server.directoryOf(guildId), "whitelist.json"));
      return { enabled: this.enabled.get(guildId) ?? false, players };
    } catch (error) {
      const reason = `Cannot read the whitelist of the server: ${(error as Error).message}`;
      return { enabled: this.enabled.get(guildId) ?? false, players: [], error: reason };
    }
  }

  /** The list the server uses now, the one of the guild of its world. */
  private current() {
    return this.info(parseWorldId(this.server.world).guildId);
  }

  /** @returns What happened, to show to the user. */
  add(name: string, show?: Show) {
    return this.change("add", name, show);
  }

  /** @returns What happened, to show to the user. */
  remove(name: string, show?: Show) {
    return this.change("remove", name, show);
  }

  /** @returns What happened, to show to the user. */
  turn(on: boolean) {
    const state = on ? "on" : "off";
    return this.tell(async () => {
      const answer = new RegExp(`^Whitelist is (now|already) turned ${state}$`);
      const [, when] = await this.server.ask(`whitelist ${state}`, answer);
      const { players, error } = this.current();
      const empty = on && !error && players.length === 0;
      return `The whitelist is ${when} ${state}${empty ? ". It is empty: only the operators can join" : ""}`;
    });
  }

  /**
   * Run a console command changing the whitelist. Sent on its own, its answer
   * could be taken for the one of another change.
   * @returns What happened, or undefined for the other commands.
   */
  run(command: string, show?: Show): Promise<string> | undefined {
    const match = CHANGE.exec(command);
    if (!match) return undefined;
    const [, state, action, name] = match;
    return state ? this.turn(state === "on") : this.change(action as keyof typeof CHANGES, name, show);
  }

  private async change(action: keyof typeof CHANGES, name: string, show: Show = (text) => text) {
    // Anything else could be another command, or several players
    if (!isPlayerName(name)) return NOT_A_NAME;

    const { done, where, refused } = CHANGES[action];
    return this.tell(async () => {
      const success = `${done} (${name.replaceAll(".", "\\.")}) ${where}`;
      const answer = new RegExp(`^(?:${success}|${refused}|${UNKNOWN})$`, "i");
      const [text, player] = await this.server.ask(`whitelist ${action} ${name}`, answer);
      const { enabled, players } = this.current();
      if (player) {
        return `${done} ${show(player)} ${where}${enabled ? "" : ". The whitelist is off, so everyone can still join"}`;
      }

      const listed = players.some((item) => item.toLowerCase() === name.toLowerCase());
      if (action === "remove" && listed) {
        return `Minecraft no longer knows ${show(name)} by this name: remove the player with their new name`;
      }
      if (text === UNKNOWN) {
        const why = "Check the name, or try later if Mojang cannot be reached";
        return `Minecraft found no player named ${show(name)}. ${why}`;
      }
      return `${show(name)} is ${action === "add" ? "already" : "not"} in the whitelist`;
    });
  }

  private async tell(work: () => Promise<string>) {
    try {
      return await work();
    } catch (error) {
      if (error instanceof AnswerError) return error.message;
      throw error;
    }
  }
}

export { NOT_A_NAME, Whitelist, isPlayerName };

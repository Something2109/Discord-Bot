import fs from "node:fs";
import path from "node:path";
import type { WhitelistInfo } from "../web/types";
import type { Server } from "./Server";
import { AnswerError } from "./ServerAnswers";

const NAME = /^[\w.]{1,16}$/;
const UNKNOWN = "That player does not exist";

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
 * The players allowed in the server, one list for all its worlds.
 * Read from its files, and only changed by its own commands.
 */
class Whitelist {
  constructor(private readonly server: Pick<Server, "directory" | "property" | "ask">) {}

  info(): WhitelistInfo {
    const enabled = this.server.property("white-list") === "true";
    try {
      return { enabled, players: readNames(path.join(this.server.directory, "whitelist.json")) };
    } catch (error) {
      return { enabled, players: [], error: `Cannot read whitelist.json: ${(error as Error).message}` };
    }
  }

  /** @returns What happened, to show to the user. */
  add(name: string) {
    return this.change("add", name, "Added", "to the whitelist", {
      "Player is already whitelisted": `${name} is already in the whitelist`,
    });
  }

  /** @returns What happened, to show to the user. */
  remove(name: string) {
    return this.change("remove", name, "Removed", "from the whitelist", {
      "Player is not whitelisted": `${name} is not in the whitelist`,
    });
  }

  /** @returns What happened, to show to the user. */
  turn(on: boolean) {
    const state = on ? "on" : "off";
    return this.tell(async () => {
      const answer = new RegExp(`^Whitelist is (now|already) turned ${state}$`);
      const [, when] = await this.server.ask(`whitelist ${state}`, answer);
      const { players, error } = this.info();
      const empty = on && !error && players.length === 0;
      return `The whitelist is ${when} ${state}${empty ? ". It is empty: only the operators can join" : ""}`;
    });
  }

  private async change(
    action: "add" | "remove",
    name: string,
    done: string,
    where: string,
    refusals: Record<string, string>
  ) {
    // Anything else could be another command, or several players
    if (!NAME.test(name)) return "This is not a player name: it needs 1 to 16 letters, digits, _ or .";

    return this.tell(async () => {
      const success = `${done} (${name.replaceAll(".", "\\.")}) ${where}`;
      const answer = new RegExp(`^(?:${[success, ...Object.keys(refusals), UNKNOWN].join("|")})$`, "i");
      const [text, player] = await this.server.ask(`whitelist ${action} ${name}`, answer);
      if (!player) return refusals[text] ?? `Minecraft knows no player named ${name}`;

      const off = this.info().enabled ? "" : ". The whitelist is off, so everyone can still join";
      return `${done} ${player} ${where}${off}`;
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

export { Whitelist };

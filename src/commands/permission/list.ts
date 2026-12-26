import { defineCommand } from "../../utils/command/Command";
import { CommandRules } from "../../utils/command/Rules";
import { LIMITS } from "../../utils/Updater";
import { allCodes, describe } from "./_group";

const NOTE = "\n\n(set): a rule of this server, the others follow the wider code";

/** The lines in texts of at most this length, never cutting a line in two. */
function pagesOf(lines: string[], length: number): string[] {
  const pages: string[] = [];
  for (const line of lines) {
    const longer = `${pages[pages.length - 1]}\n${line}`;
    if (pages.length > 0 && longer.length <= length) pages[pages.length - 1] = longer;
    else pages.push(line);
  }
  return pages;
}

export default defineCommand<{ page?: number }>({
  name: "list",
  description: "Show the commands and what this server allows",
  options: [{ name: "page", description: "The page, on Discord only", type: "integer" }],
  guild: true,
  permission: "Administrator",
  run(context) {
    const set = new Set(CommandRules.store?.list(context.guildId).map((rule) => rule.code));
    const lines = allCodes().map(
      (code) => `${code}: ${describe(context, code)}${set.has(code) ? " (set)" : ""}`
    );
    if (context.source !== "discord") return { description: lines.join("\n") + NOTE };

    const pages = pagesOf(lines, LIMITS.description - NOTE.length);
    if (pages.length <= 1) return { description: lines.join("\n") + NOTE };
    const page = Math.min(Math.max(1, context.options.page ?? 1), pages.length);
    return {
      description: pages[page - 1] + NOTE,
      buttons: [
        { label: "◀", command: `permission list ${page - 1}`, disabled: page <= 1 },
        { label: "▶", command: `permission list ${page + 1}`, disabled: page >= pages.length },
      ],
    };
  },
});

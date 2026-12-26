import { AutocompleteQuery, Choice, defineCommand } from "../../utils/command/Command";
import { pcBuilder } from "../../utils/pc-builder";
import { PRODUCTS, PcBuilderError } from "../../utils/pc-builder/PcBuilder";
import { detailedSpecs } from "../../utils/pc-builder/specs";
import { cut } from "../../utils/Updater";
import { nameStyle, orWhyNot, partChoices, readPartValue } from "./_group";

/** Discord waits 3 seconds for the suggestions. */
const SUGGEST_TIMEOUT = 2000;

/** Discord refuses a message over 6000 characters, and a part has up to 8 groups. */
const MAX_GROUP = 600;

async function suggest({ typed }: AutocompleteQuery): Promise<Choice[]> {
  const q = typed.trim();
  if (!q) return [];
  try {
    return partChoices((await pcBuilder.search(q, { limit: 25, timeoutMs: SUGGEST_TIMEOUT })).parts);
  } catch (error) {
    if (!(error instanceof PcBuilderError)) throw error;
    return [{ name: error.message.slice(0, 100), value: q.slice(0, 100) }];
  }
}

export default defineCommand<{ part: string }>({
  name: "part",
  description: "Show the specifications of a PC part",
  options: [
    { name: "part", description: "Type a part of its name, then pick it", required: true, autocomplete: suggest },
  ],
  run: (context) =>
    orWhyNot(async () => {
      const style = nameStyle(context);
      const typed = context.options.part.trim();
      let wanted = readPartValue(typed);
      if (!wanted) {
        const { parts, total } = await pcBuilder.search(typed, { limit: 25 });
        const exact = parts.filter(({ name }) => name.toLowerCase() === typed.toLowerCase());
        const [only] = exact.length === 1 ? exact : parts;
        if (!only) return `No part has ${style(typed)} in its name`;
        if (total > 1 && exact.length !== 1) {
          return {
            description: `${total} parts have ${style(typed)} in their name, choose one:`,
            select: { placeholder: "See a part", command: "pc part", choices: partChoices(parts) },
          };
        }
        wanted = { product: only.part, id: only.id };
      }

      const part = await pcBuilder.part(wanted.product, wanted.id);
      const about: unknown[] = [PRODUCTS[part.part], part.brand, part.series];
      const specs = detailedSpecs(part);
      return {
        title: part.name,
        description: [
          about.filter(Boolean).map((text) => style(String(text))).join(" · "),
          ...(specs.length ? [] : ["No specification yet"]),
        ].join("\n"),
        // The page of its brand, which the catalog may not have
        url: typeof part.url === "string" && /^https?:\/\//.test(part.url) ? part.url : undefined,
        fields: specs.map(({ name, lines }) => ({ name, value: cut(lines.join("\n"), MAX_GROUP) })),
      };
    }),
});

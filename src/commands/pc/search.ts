import { defineCommand } from "../../utils/command/Command";
import { pcBuilder } from "../../utils/pc-builder";
import { PRODUCTS, isProduct } from "../../utils/pc-builder/PcBuilder";
import { summarySpecs } from "../../utils/pc-builder/specs";
import { nameStyle, orWhyNot, partChoices } from "./_group";

const PAGE_SIZE = 10;

/** The buttons of the pages repeat the name, and Discord limits what a button holds. */
const MAX_NAME = 50;

/** Stands for no product, for the buttons to give a page after it. */
const ALL = "all";

export default defineCommand<{ name: string; product?: string; page?: number }>({
  name: "search",
  description: "Search the PC parts by name",
  options: [
    { name: "name", description: "A part of the name, like 5600X or RTX 4070", required: true },
    {
      name: "product",
      description: "The kind of part, like cpu or ram, every kind if empty",
      autocomplete: ({ typed }) =>
        Object.entries(PRODUCTS)
          .filter(([value, name]) => `${value} ${name}`.toLowerCase().includes(typed.toLowerCase()))
          .map(([value, name]) => ({ name, value })),
    },
    { name: "page", description: "The page of the list", type: "integer" },
  ],
  run: (context) =>
    orWhyNot(async () => {
      const { options } = context;
      // A quote would end the name in the command of the buttons
      const name = options.name.replaceAll('"', " ").trim();
      if (!name) return "Type a part of the name to search";
      if (name.length > MAX_NAME) return `Search with at most ${MAX_NAME} characters`;

      const typed = options.product?.trim().toLowerCase() || ALL;
      if (typed !== ALL && !isProduct(typed)) {
        return `There is no product ${typed}. The products: ${Object.keys(PRODUCTS).join(", ")}`;
      }
      const product = typed === ALL ? undefined : typed;
      const page = Math.max(1, options.page ?? 1);
      const { parts, total } = await pcBuilder.search(name, { product, page, limit: PAGE_SIZE });
      const style = nameStyle(context);
      if (total === 0) return `No ${product ? PRODUCTS[product] : "part"} has ${style(name)} in its name`;

      const pages = Math.ceil(total / PAGE_SIZE);
      if (parts.length === 0) return `There are only ${pages} pages`;
      const command = (to: number) => `pc search "${name}" ${typed} ${to}`;
      return {
        description: `${total} found for ${style(name)}, page ${page} of ${pages}:`,
        fields: parts.map((part) => ({
          name: style(part.name),
          value: [PRODUCTS[part.part], ...summarySpecs(part)].join(" · "),
        })),
        buttons: [
          { label: "◀", command: command(page - 1), disabled: page <= 1 },
          { label: "▶", command: command(page + 1), disabled: page >= pages },
        ],
        select: { placeholder: "See a part", command: "pc part", choices: partChoices(parts), newMessage: true },
      };
    }),
});

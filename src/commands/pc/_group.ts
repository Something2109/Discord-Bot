import { escapeMarkdown } from "discord.js";
import { Context, Result, defineGroup } from "../../utils/command/Command";
import { Logger } from "../../utils/Logger";
import { PRODUCTS, Part, PcBuilderError, isProduct } from "../../utils/pc-builder/PcBuilder";

const logger = new Logger("PCB");

export default defineGroup({
  description: "Look up PC parts and builds of PC Builder",
  title: "PC Builder",
});

/** Do the work, telling who asked when PC Builder cannot answer. */
export async function orWhyNot(work: () => Promise<Result>): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof PcBuilderError)) throw error;
    if (error.cause) logger.error(error, "Cannot ask PC Builder");
    return error.message;
  }
}

/** How to write a name of the catalog, or of a user, where the command is used. */
export const nameStyle = ({ source }: Pick<Context, "source">) =>
  source === "discord" ? (name: string) => escapeMarkdown(name) : (name: string) => name;

/** What `pc part` takes to find the part again: the id, as a slug may be too long for a menu. */
export const partValue = ({ part, id }: Part) => `${part}/${id}`;

export function readPartValue(value: string) {
  const [product, id, ...rest] = value.trim().split("/");
  return isProduct(product) && id && rest.length === 0 ? { product, id } : undefined;
}

export const partChoices = (parts: Part[]) =>
  [...new Map(parts.map((part) => [partValue(part), part]))].map(([value, { name, part }]) => ({
    name: `${name} (${PRODUCTS[part]})`.slice(0, 100),
    value,
  }));

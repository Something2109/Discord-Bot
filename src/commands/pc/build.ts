import { time, TimestampStyles } from "discord.js";
import { defineCommand } from "../../utils/command/Command";
import { pcBuilder } from "../../utils/pc-builder";
import { Offers, PRODUCTS, Part, SharedBuild } from "../../utils/pc-builder/PcBuilder";
import { bestOffer, money, totalPrice } from "../../utils/pc-builder/prices";
import { shareId } from "../../utils/pc-builder/shareId";
import { cut } from "../../utils/Updater";
import { nameStyle, orWhyNot, partChoices } from "./_group";

/** Together under the 6000 characters of a Discord message, with a field for each of the 15 products. */
const MAX_PARTS = 250;
const MAX_ISSUES = 700;

/** The names with the price of one, those used several times once with how many. */
function names(parts: Part[], offers: Offers, style: (name: string) => string) {
  const counts = new Map<string, { name: string; count: number }>();
  for (const { id, name } of parts) counts.set(id, { name, count: (counts.get(id)?.count ?? 0) + 1 });
  return [...counts]
    .map(([id, { name, count }]) => {
      const best = bestOffer(offers[id]);
      const price = best ? ` · ${money(best.price)}${count > 1 ? " each" : ""}` : "";
      return `${count > 1 ? `${count} × ` : ""}${style(name)}${price}`;
    })
    .join("\n");
}

function priceField({ parts, missing, prices }: SharedBuild) {
  if (prices === undefined) return [];
  if (typeof prices === "string") return [{ name: "The prices could not be read", value: prices }];
  const { total, without } = totalPrice(parts, prices);
  if (total === 0) return [{ name: "💰 No price", value: "No shop is known to have these parts in stock" }];
  const left = without + missing;
  return [
    {
      name: `💰 ${left ? "At least " : ""}${money(total)}`,
      value:
        "With the cheapest shop having each part in stock" +
        (left ? `\n${left} of the parts have no price, so the real total is higher` : ""),
    },
  ];
}

function issueFields(issues: SharedBuild["issues"]) {
  if (typeof issues === "string") return [{ name: "The problems could not be checked", value: issues }];
  if (issues.length === 0) return [{ name: "✅ No problem found", value: "The parts work together" }];

  const errors = issues.filter(({ severity }) => severity === "error");
  const warnings = issues.filter(({ severity }) => severity !== "error");
  const field = (name: string, list: typeof issues) =>
    list.length === 0
      ? []
      : [
          {
            name: `${name} (${list.length})`,
            value: cut(list.map(({ message }) => `- ${message}`).join("\n"), MAX_ISSUES),
          },
        ];
  return [...field("❌ Problems", errors), ...field("⚠️ Not sure", warnings)];
}

export default defineCommand<{ link: string }>({
  name: "build",
  description: "Show a shared PC build, its price and its compatibility problems",
  options: [{ name: "link", description: "The link from the Share button of PC Builder", required: true }],
  run: (context) =>
    orWhyNot(async () => {
      const id = shareId(context.options.link);
      if (!id) return "This is not the link of a shared build, which ends like /build/shared/<id>";

      const build = await pcBuilder.sharedBuild(id);
      const { name, updatedAt, parts, missing, issues, prices } = build;
      const offers = typeof prices === "object" ? prices : {};
      const style = nameStyle(context);
      const products = [...new Set(parts.map(({ part }) => part))];
      const changed =
        context.source === "discord" ? time(updatedAt, TimestampStyles.RelativeTime) : updatedAt.toLocaleString();
      return {
        title: name,
        description:
          `Changed ${changed}` +
          (missing ? `\n${missing} of its parts left the catalog, so they are not shown or checked` : ""),
        fields: [
          ...products.map((product) => ({
            name: PRODUCTS[product],
            value: cut(names(parts.filter(({ part }) => part === product), offers, style), MAX_PARTS),
          })),
          ...priceField(build),
          ...issueFields(issues),
        ],
        select: {
          placeholder: "See a part",
          command: "pc part",
          choices: partChoices(parts).slice(0, 25),
          newMessage: true,
        },
      };
    }),
});

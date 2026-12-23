import { channelMention, roleMention } from "discord.js";
import { AutocompleteQuery, Choice, Context, defineGroup } from "../../../utils/command/Command";
import type { Target } from "../../../utils/web/types";

export default defineGroup({ description: "Choose the channels and roles not counted" });

/** A channel or role as shown where the command is used. */
export function showTarget({ kind, id, name, deleted }: Target, { source }: Pick<Context, "source">) {
  // The mention of a deleted one only shows as unknown
  if (source !== "discord" || deleted) return name;
  return kind === "channel" ? channelMention(id) : roleMention(id);
}

/** Suggest by name. The console completes what is typed, so it needs the names. */
export function suggestTargets(targets: Target[], { source, typed }: AutocompleteQuery): Choice[] {
  const isShared = (name: string) => targets.filter((item) => item.name === name).length > 1;
  return targets
    .filter(({ name }) => name.toLowerCase().includes(typed.toLowerCase()))
    .map(({ id, name }) => ({ name: isShared(name) ? `${name} (${id})` : name, value: source === "cli" ? name : id }));
}

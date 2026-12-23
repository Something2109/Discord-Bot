import { channelMention, roleMention } from "discord.js";
import { AutocompleteQuery, Choice, Context, defineGroup } from "../../../utils/command/Command";
import type { Target } from "../../../utils/web/types";

export default defineGroup({ description: "Choose the channels and roles not counted" });

/** A channel or role as shown where the command is used. */
export function showTarget({ kind, id, name }: Target, { source }: Pick<Context, "source">) {
  if (source !== "discord") return name;
  return kind === "channel" ? channelMention(id) : roleMention(id);
}

/** Suggest by name. The console completes what is typed, so it needs the names. */
export function suggestTargets(targets: Target[], { source, typed }: AutocompleteQuery): Choice[] {
  return targets
    .filter(({ name }) => name.toLowerCase().includes(typed.toLowerCase()))
    .map(({ id, name }) => ({ name, value: source === "cli" ? name : id }));
}

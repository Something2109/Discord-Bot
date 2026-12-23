import { AutocompleteQuery, Choice, defineGroup } from "../../utils/command/Command";
import { whitelist } from "../../utils/mc-server/instance";

export default defineGroup({
  description: "Manage who can join the Minecraft server",
  title: "Minecraft Whitelist",
});

export { whitelist };

/** The players in the whitelist containing what is typed. */
export function suggestPlayers({ typed }: AutocompleteQuery): Choice[] {
  return whitelist
    .info()
    .players.filter((name) => name.toLowerCase().includes(typed.toLowerCase()))
    .map((name) => ({ name, value: name }));
}

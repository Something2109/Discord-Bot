import { defineCommand } from "../../utils/command/Command";
import { nameStyle, whitelist } from "./_group";
import { listText } from "./_list";

export default defineCommand({
  name: "list",
  description: "Show the players in the whitelist, and if it is on",
  run: (context) => listText(whitelist.info(), nameStyle(context)),
});

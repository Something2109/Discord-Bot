import { defineCommand } from "../../utils/command/Command";
import { checkGuild } from "../mc-server/_group";
import { installVersion, suggestVersions } from "./_group";

export default defineCommand<{ version: string }>({
  name: "install",
  description: "Install a version of the Minecraft server",
  options: [
    {
      name: "version",
      description: "The version, like 1.21.4",
      required: true,
      autocomplete: suggestVersions,
    },
  ],
  permission: "ManageGuild",
  before: checkGuild,
  run: ({ options, source }) =>
    installVersion(options.version.trim(), source === "cli"),
});

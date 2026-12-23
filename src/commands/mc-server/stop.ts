import { PermissionFlagsBits } from "discord.js";
import { Context, defineCommand } from "../../utils/command/Command";
import { ServerStatus } from "../../utils/mc-server/Server";
import { checkGuild, sendUpdatesHere } from "../../utils/mc-server/checkGuild";
import { server, serverPanel } from "./_group";

const messages = {
  [ServerStatus.Online]: "Failed to stop server",
  [ServerStatus.Offline]: "Server has already stopped",
  [ServerStatus.Starting]: "Server is starting",
  [ServerStatus.Stopping]: "Server is stopping",
};

/**
 * On Discord, stopping a server with players needs Manage Server.
 */
async function mayStop(context: Context) {
  const refused = await checkGuild(context);
  if (refused) return refused;

  const { interaction } = context;
  if (
    interaction &&
    server.playerList.length > 0 &&
    !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
  ) {
    return "Players are in the server, only Manage Server can stop it now";
  }
}

export default defineCommand({
  name: "stop",
  description: "Stop the minecraft server",
  before: mayStop,
  async run(context) {
    sendUpdatesHere(context);
    return serverPanel.reply(messages[await server.stop()], context);
  },
});

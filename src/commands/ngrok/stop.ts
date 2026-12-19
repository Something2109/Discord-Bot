import { defineCommand } from "../../utils/command/Command";
import { Ngrok } from "../../utils/mc-server/Ngrok";
import { tunnelReply } from "./_group";

export default defineCommand({
  name: "stop",
  description: "Stop the tunnel",
  async run() {
    // The tunnel is returned when it is still running
    const tunnel = await Ngrok.stop();
    return tunnel
      ? tunnelReply("Cannot stop tunnel.", tunnel)
      : "Tunnel stops successfully.";
  },
});

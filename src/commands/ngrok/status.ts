import { defineCommand } from "../../utils/command/Command";
import { Ngrok } from "../../utils/mc-server/Ngrok";
import { tunnelReply } from "./_group";

export default defineCommand({
  name: "status",
  description: "Show the current tunnel with address.",
  async run() {
    const tunnel = await Ngrok.status();
    return tunnel ? tunnelReply("Tunnel:", tunnel) : "There's no tunnel running";
  },
});

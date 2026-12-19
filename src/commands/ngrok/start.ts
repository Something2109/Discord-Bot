import { defineCommand } from "../../utils/command/Command";
import { Ngrok } from "../../utils/mc-server/Ngrok";
import { tunnelReply } from "./_group";

export default defineCommand<{ addr: string }>({
  name: "start",
  description: "Start a tunnel with the specific address",
  options: [
    { name: "addr", description: "The address of the port", required: true },
  ],
  async run({ options: { addr } }) {
    const tunnel = await Ngrok.start(addr);

    if (!tunnel) return "Cannot start tunnel.";
    if (tunnel.config.addr !== addr)
      return tunnelReply("Another program is using tunnel right now", tunnel);
    return tunnelReply("Start tunnel successfully.", tunnel);
  },
});

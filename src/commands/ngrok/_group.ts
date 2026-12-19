import { Reply, defineGroup } from "../../utils/command/Command";
import { NgrokTunnel } from "../../utils/mc-server/Ngrok";

export default defineGroup({
  description: "Control the ngrok tunnel",
  title: "Ngrok",
});

/**
 * A reply showing a tunnel.
 */
export function tunnelReply(description: string, tunnel: NgrokTunnel): Reply {
  return {
    description,
    fields: [
      { name: "URL", value: tunnel.public_url },
      { name: "Address", value: tunnel.config.addr },
    ],
  };
}

import { defineCommand } from "../utils/command/Command";

export default defineCommand({
  name: "ping",
  description: "Replies with Pong!",
  run: () => "Pong!",
});

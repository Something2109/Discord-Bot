import { defineGroup } from "../../utils/command/Command";
import { PANEL_TITLE } from "../../utils/mc-server/instance";

export default defineGroup({
  description: "Control the Minecraft server",
  title: PANEL_TITLE,
});

export { playTimes, server, serverPanel, worlds } from "../../utils/mc-server/instance";

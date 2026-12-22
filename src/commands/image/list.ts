import { defineCommand } from "../../utils/command/Command";
import { images } from "../../utils/images/ImageStore";

export default defineCommand({
  name: "list",
  description: "Show the images of the bot",
  surfaces: ["cli", "web"],
  run() {
    const all = images.list();
    return all.length > 0
      ? all.join("\n")
      : `No image, add one with "image add" or in the folder ${images.folder}`;
  },
});

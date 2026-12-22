import fs from "node:fs";
import path from "node:path";
import { defineCommand } from "../../utils/command/Command";
import { images } from "../../utils/images/ImageStore";

export default defineCommand<{ file: string }>({
  name: "add",
  description: "Copy an image file of this computer into the bot",
  options: [{ name: "file", description: "The path of the image", required: true }],
  // Reads any path, so only for the console: the web panel uploads instead
  surfaces: ["cli"],
  run({ options: { file } }) {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return `There is no file ${file}`;

    const name = path.basename(file);
    return images.add(name, fs.readFileSync(file)) ?? `Added the image ${name}`;
  },
});

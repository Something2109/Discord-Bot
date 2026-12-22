import { defineCommand } from "../../utils/command/Command";
import { images } from "../../utils/images/ImageStore";

export default defineCommand<{ name: string }>({
  name: "delete",
  description: "Delete an image of the bot",
  options: [
    {
      name: "name",
      description: "The name of the image",
      required: true,
      autocomplete: ({ typed }) =>
        images
          .list()
          .filter((name) => name.includes(typed))
          .map((name) => ({ name, value: name })),
    },
  ],
  surfaces: ["cli", "web"],
  run({ options: { name } }) {
    return images.remove(name) ? `Deleted the image ${name}` : `There is no image named ${name}`;
  },
});

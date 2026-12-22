import { defineCommand } from "../../../utils/command/Command";
import { noGuildData, sentenceList, showReply } from "../_group";

export default defineCommand({
  name: "list",
  description: "Show the messages the bot answers a banned word with",
  guild: true,
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const all = sentences.all();
    if (all.length === 0) return "No message added, the default one is used.";

    return {
      title: "Banned word replies",
      description: all
        .map(
          (reply, i) =>
            `${i + 1}. ${showReply(reply)}` +
            (reply.words.length > 0 ? ` [${reply.words.join(", ")}]` : "")
        )
        .join("\n")
        .slice(0, 4000),
    };
  },
});

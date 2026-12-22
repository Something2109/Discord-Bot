import { defineCommand } from "../../../utils/command/Command";
import { matchReplies } from "../../../utils/replies/search";
import { noGuildData, sentenceList, showReply } from "../_group";

export default defineCommand<{ search?: string }>({
  name: "list",
  description: "Show the messages the bot answers a banned word with",
  options: [{ name: "search", description: "Only the messages containing this" }],
  guild: true,
  run(context) {
    const sentences = sentenceList(context);
    if (!sentences) return noGuildData;

    const all = sentences.all();
    if (all.length === 0) return "No message added, the default one is used.";

    const found = matchReplies(all, context.options.search ?? "");
    if (found.length === 0) return "No message contains that.";

    return {
      title: "Banned word replies",
      description: found
        .map(
          (reply) =>
            `${reply.number}. ${showReply(reply)}` +
            (reply.words.length > 0 ? ` [${reply.words.join(", ")}]` : "")
        )
        .join("\n")
        .slice(0, 4000),
    };
  },
});

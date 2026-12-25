import { Events, Message, userMention } from "discord.js";
import { images } from "../utils/images/ImageStore";
import { CustomClient } from "../utils/Client";
import { Database } from "../utils/database/Database";
import { chatText } from "../utils/mc-server/chatText";
import { chatBridge } from "../utils/mc-server/instance";
import { countWords } from "../utils/words/countWords";
import { planAnswer } from "../utils/words/planAnswer";
import { LIMITS, cut } from "../utils/Updater";

module.exports = {
  name: Events.MessageCreate,
  async execute(message: Message) {
    const guildData = Database.get(message.guild?.id);
    // Answering another bot could make the two answer each other forever
    if (!guildData || message.author.bot) return;

    // The notices of Discord are not people talking
    if (!message.system) {
      chatBridge.fromDiscord({
        guildId: guildData.id,
        channelId: message.channelId,
        author: message.member?.displayName ?? message.author.displayName,
        text: chatText(message),
      });
    }

    const { channel } = message;
    const parentId = channel.isThread() ? channel.parentId : undefined;
    const said = countWords(guildData, {
      text: message.content,
      userId: message.author.id,
      channelIds: [channel.id, ...(parentId ? [parentId] : [])],
      roleIds: [...(message.member?.roles.cache.keys() ?? [])],
    });
    if (said.length === 0) return;

    const plan = planAnswer(guildData, said, message.author.id);
    const reply = plan.replies[Math.floor(Math.random() * plan.replies.length)];
    // A deleted image leaves only the sentence
    const file = reply?.image ? images.path(reply.image) : undefined;
    const sentence = reply?.sentence || (file ? "" : plan.fallback ?? "");
    const mentions = plan.author ? `${message.author}` : plan.tagged.map(userMention).join(" ");
    const answer = {
      // The tags stay whole at the end, the sentence gives way
      content: sentence ? `${cut(sentence, Math.max(1, LIMITS.content - mentions.length - 2))}, ${mentions}` : mentions,
      // A saved message must not be able to ping everyone or a role
      allowedMentions: { users: plan.tagged, repliedUser: plan.author },
    };

    // Without the permission to attach files, the text is still sent
    await message
      .reply({ ...answer, files: file ? [file] : [] })
      .catch((error) => {
        (message.client as CustomClient).logger.error(error, "Cannot send the image");
        return message.reply(answer);
      });
  },
};

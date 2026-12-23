import { Events, Message, userMention } from "discord.js";
import { images } from "../utils/images/ImageStore";
import { CustomClient } from "../utils/Client";
import { Database } from "../utils/database/Database";
import { chatText } from "../utils/mc-server/chatText";
import { chatBridge } from "../utils/mc-server/instance";
import { countWords } from "../utils/words/countWords";

module.exports = {
  name: Events.MessageCreate,
  async execute(message: Message) {
    const guildData = Database.get(message.guild?.id);
    if (!guildData || message.author.id === message.client.user.id) return;

    // Other bots and the notices of Discord are not people talking
    if (!message.author.bot && !message.system) {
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
    // Counted every time, answered only by the chance of its words
    if (said.length === 0 || Math.random() * 100 >= guildData.wordRules.chanceOf(said)) return;

    // The users bound to a word are tagged in place of who said it,
    // with a reply of the word or none at all
    const bound = guildData.mentions.of(said);
    const reply = guildData.sentences.get(said, bound.length === 0);
    // A deleted image leaves only the sentence
    const file = reply?.image ? images.path(reply.image) : undefined;
    const fallback = file || bound.length > 0 ? "" : "Stop saying the banned word";
    const sentence = reply?.sentence || fallback;
    const tagged = bound.length > 0 ? bound : [message.author.id];
    const mentions = bound.length > 0 ? bound.map(userMention).join(" ") : `${message.author}`;
    const answer = {
      content: sentence ? `${sentence}, ${mentions}` : mentions,
      // A saved message must not be able to ping everyone or a role
      allowedMentions: { users: tagged, repliedUser: bound.length === 0 },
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

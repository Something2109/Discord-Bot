import { Events, Message } from "discord.js";
import { images } from "../utils/images/ImageStore";
import { CustomClient } from "../utils/Client";
import { Database } from "../utils/database/Database";

module.exports = {
  name: Events.MessageCreate,
  async execute(message: Message) {
    const guildData = Database.get(message.guild?.id);
    if (!guildData || message.author.id === message.client.user.id) return;

    const said = [
      ...message.content.toLowerCase().matchAll(guildData.words.bannedWords),
    ];
    if (said.length === 0) return;

    for (const word of said) {
      guildData.words.count(word[1], message.author.id);
    }

    const reply = guildData.sentences.get(said.map((word) => word[1]));
    // A deleted image leaves only the sentence
    const file = reply?.image ? images.path(reply.image) : undefined;
    const sentence = reply?.sentence || (file ? "" : "Stop saying the banned word");
    const answer = {
      content: sentence ? `${sentence}, ${message.author}` : `${message.author}`,
      // A saved message must not be able to ping everyone or a role
      allowedMentions: { users: [message.author.id], repliedUser: true },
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

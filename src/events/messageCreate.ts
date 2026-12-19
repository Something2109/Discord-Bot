import { Events, Message } from "discord.js";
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

    const sentence =
      guildData.sentences.get() ?? "Stop saying the banned word";
    await message.reply(`${sentence}, ${message.author}`);
  },
};

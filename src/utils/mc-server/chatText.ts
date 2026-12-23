import type { Message } from "discord.js";

/** A message as the game can show it: names for mentions, and a word for what is not text. */
export function chatText({ cleanContent, attachments, stickers }: Message): string {
  const files = [...attachments.values()].map(({ contentType }) =>
    contentType?.startsWith("image/") ? "[image]" : "[file]"
  );
  return [cleanContent, ...files, stickers.size > 0 ? "[sticker]" : ""].filter(Boolean).join(" ");
}

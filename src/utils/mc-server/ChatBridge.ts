import { RESTJSONErrorCodes } from "discord.js";
import { Logger } from "../Logger";
import type { ChatLinkStore } from "../database/ChatLinks";
import type { GameEvent, Server } from "./Server";

/** The longest message Discord takes. */
const MAX_MESSAGE = 2000;
/** How long the lines are gathered: Discord refuses many messages at once. */
const GATHER_TIME = 1000;

type BridgeOptions = {
  links: ChatLinkStore;
  server: Pick<Server, "world" | "chat">;
  /** True if the guild may use the world. */
  canUse: (guildId: string, world: string) => boolean;
  /** Send a text to a channel, without pinging anyone. */
  send: (channelId: string, text: string) => Promise<unknown>;
  /** The channel already told who joins and leaves, if any. */
  updatesChannel: () => string | undefined;
};

type DiscordChat = { guildId: string; channelId: string; author: string; text: string };

type Line = { text: string; world: string; type: GameEvent["type"] };

/**
 * Show the text as it was typed, leaving the links as they are, up to the first
 * character Discord could read as formatting.
 */
function escape(text: string) {
  const line = text.replace(/[\u2028\u2029]/g, " ");
  return line.replace(/https?:\/\/[^\s()<>[\]|*`\\]+|[\\*_~`|<>[\]]/g, (found) =>
    found.length > 1 ? found : `\\${found}`
  );
}

function show(event: GameEvent) {
  switch (event.type) {
    case "join":
      return `${escape(event.player)} joined the game`;
    case "leave":
      return `${escape(event.player)} left the game`;
    case "death":
    case "advancement":
      return escape(event.text);
    case "chat":
      return `**${escape(event.player)}**: ${escape(event.text)}`;
  }
}

/** Put the lines in as few messages as Discord allows. */
function pack(lines: string[]) {
  const messages: string[] = [];
  for (const line of lines) {
    const last = messages[messages.length - 1] as string | undefined;
    if (last !== undefined && last.length + 1 + line.length <= MAX_MESSAGE) {
      messages[messages.length - 1] = `${last}\n${line}`;
    } else {
      messages.push(line.slice(0, MAX_MESSAGE));
    }
  }
  return messages;
}

/**
 * Joins the chat of the Minecraft server and the linked Discord channels.
 */
class ChatBridge {
  private readonly logger = new Logger("MCC");
  private lines: Line[] = [];
  private timer?: NodeJS.Timeout;
  /** The messages being sent, one round after the other to keep their order. */
  private sending: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: BridgeOptions) {}

  /** Tell the linked channels what happened in the game, a moment later. */
  fromGame(event: GameEvent) {
    this.lines.push({ text: show(event), world: this.options.server.world, type: event.type });
    this.timer ??= setTimeout(() => void this.flush(), GATHER_TIME);
  }

  /** Send the gathered lines now. */
  flush() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const lines = this.lines;
    this.lines = [];
    if (lines.length > 0) {
      this.sending = this.sending
        .then(() =>
          Promise.all(
            this.options.links.list().map(({ guildId, channelId }) => this.deliver(guildId, channelId, lines))
          )
        )
        // A failed round must not stop the next ones
        .catch((error) => this.logger.error(error, "Cannot send the chat of the game"));
    }
    return this.sending;
  }

  /**
   * Show a message of a linked channel to the players.
   * @returns False if it is not for the game, or nobody could read it.
   */
  fromDiscord({ guildId, channelId, author, text }: DiscordChat): boolean {
    const { links, server, canUse } = this.options;
    if (links.get(guildId) !== channelId || !canUse(guildId, server.world)) return false;
    try {
      return server.chat(author, text);
    } catch (error) {
      this.logger.error(error, "Cannot send the message to the game");
      return false;
    }
  }

  private async deliver(guildId: string, channelId: string, lines: Line[]) {
    const { canUse, links, send, updatesChannel } = this.options;
    const told = updatesChannel() === channelId;
    const shown = lines.filter(
      ({ type, world }) => canUse(guildId, world) && !(told && (type === "join" || type === "leave"))
    );
    try {
      for (const text of pack(shown.map(({ text }) => text))) await send(channelId, text);
    } catch (error) {
      this.logger.error(error, `Cannot send the chat of the game to the channel ${channelId}`);
      if ((error as { code?: unknown }).code !== RESTJSONErrorCodes.UnknownChannel) return;
      // Another channel may have been linked meanwhile
      if (links.get(guildId) === channelId) links.remove(guildId);
    }
  }
}

export { ChatBridge };

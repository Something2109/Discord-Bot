import {
  APIEmbedField,
  BaseMessageOptions,
  Message,
  SendableChannels,
} from "discord.js";
import { Logger } from "./Logger";
import { Button } from "./command/Command";
import { buildRows } from "./command/Components";

const MaxFieldNumber = 25;

/** The lengths Discord takes: past them it refuses the whole message. */
const LIMITS = { content: 2000, title: 256, description: 4096, fieldName: 256, fieldValue: 1024 } as const;

/** The text cut to the length, ending with … when cut. */
function cut(text: string, length: number): string;
function cut(text: string | undefined, length: number): string | undefined;
function cut(text: string | undefined, length: number) {
  return text !== undefined && text.length > length ? `${text.slice(0, length - 1)}…` : text;
}
type MessageAPI = {
  title?: string;
  description: string;
  url?: string;
  field?: Array<APIEmbedField>;
  /** The rows of buttons and menus under the message. */
  components?: BaseMessageOptions["components"];
  /** Buttons running commands, turned into rows. */
  buttons?: Button[];
};

/**
 * The Updater class.
 * Contains the function declaring message
 * type and sending update to the channel set in it.
 */
class Updater {
  private static readonly logger = new Logger("UPD");
  private readonly title: string;
  private textChannel: SendableChannels | undefined;

  constructor(title: string) {
    this.title = title;
  }

  /**
   * Set the channel to update the new message to.
   */
  set channel(channel: SendableChannels) {
    this.textChannel = channel;
  }

  /** The guild of the channel, if it is in one. */
  get guildId(): string | undefined {
    return this.textChannel && "guildId" in this.textChannel ? this.textChannel.guildId ?? undefined : undefined;
  }

  get channelId(): string | undefined {
    return this.textChannel?.id;
  }

  /**
   * Create the message to send to the discord channel.
   * @param message The message to send.
   * @param url The optional url of the message.
   * @param showQueue The indicator to show the music queue in the message.
   * @returns The message object to send.
   */
  public message(message: MessageAPI): BaseMessageOptions {
    if (message.field && message.field.length > MaxFieldNumber) {
      const residual = message.field.length - (MaxFieldNumber - 1);
      message.field = message.field.slice(0, MaxFieldNumber);
      message.field[24] = {
        name: "And",
        value: `${residual} more...`,
      };
    }
    const embed = {
      color: 0x0099ff,
      // An empty title is refused by Discord
      title: cut(message.title ?? (this.title || undefined), LIMITS.title),
      url: message.url,
      description: cut(message.description, LIMITS.description),
      fields: message.field?.map((field) => ({
        ...field,
        name: cut(field.name, LIMITS.fieldName),
        value: cut(field.value, LIMITS.fieldValue),
      })),
    };
    return {
      embeds: [embed],
      components:
        message.components ??
        (message.buttons
          ? buildRows({ description: "", buttons: message.buttons })
          : []),
    };
  }

  /**
   * Send the message to the specified channel.
   * @param message The message to send.
   * @returns The message in Discord format.
   */
  async send(message: MessageAPI): Promise<Message | undefined> {
    try {
      return await this.textChannel?.send(this.message(message));
    } catch (error) {
      // Most often a missing permission in the channel: the update is
      // not worth stopping the caller for, so only log it.
      Updater.logger.error(error, `Cannot send the ${this.title} update`);
      return undefined;
    }
  }

  static field(name: string, value: string): APIEmbedField {
    return { name, value };
  }
}

export { LIMITS, Updater, cut };

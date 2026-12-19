import {
  APIEmbedField,
  BaseMessageOptions,
  Message,
  SendableChannels,
  TextBasedChannel,
} from "discord.js";
import { Logger } from "./Logger";
import { Button } from "./command/Command";
import { buildRows } from "./command/Components";

const MaxFieldNumber = 25;
interface MessageAPI {
  title?: string;
  description: string;
  url?: string;
  field?: Array<APIEmbedField>;
  /** The rows of buttons and menus under the message. */
  components?: BaseMessageOptions["components"];
  /** Buttons running commands, turned into rows. */
  buttons?: Button[];
}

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
      title: message.title ?? (this.title || undefined),
      url: message.url,
      description: message.description,
      fields: message.field,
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

export { Updater, MessageAPI };

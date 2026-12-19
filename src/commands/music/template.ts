import {
  ChatInputCommandInteraction,
  GuildMember,
  SendableChannels,
  VoiceBasedChannel,
} from "discord.js";
import { Updater } from "../../utils/Updater";
import { AudioInfo } from "../../utils/music/Player";
import { MusicManager } from "../../utils/music/MusicManager";
import {
  BaseExecutor,
  OptionExtraction,
} from "../../utils/controller/Executor";
import {
  InteractionType,
  DiscordCommandController,
} from "../../utils/controller/Discord";
import { CliCommandController } from "../../utils/controller/Console";

type MusicResult = string | AudioInfo[];

/**
 * Every music command runs on the session of one guild.
 */
type GuildOption = { guildId: string };

abstract class MusicSubcommand<
  Options extends OptionExtraction = {}
> extends BaseExecutor<Options & GuildOption, MusicResult> {
  /**
   * The music session of the guild.
   */
  protected music(guildId: string) {
    return MusicManager.get(guildId);
  }

  /**
   * The player of the guild.
   */
  protected player(guildId: string) {
    return this.music(guildId).player;
  }
}

class DiscordMusicController<
  Options extends OptionExtraction = {}
> extends DiscordCommandController<Options & GuildOption, MusicResult> {
  /**
   * Formats the replies. Each guild sends its updates
   * through the updater of its own session.
   */
  static readonly updater: Updater = new Updater("Music Player");

  constructor(executor: MusicSubcommand<Options>) {
    super(executor);
  }

  /**
   * Reply with an error if the command is not sent in a guild.
   */
  protected guildCheck(interaction: InteractionType) {
    if (!interaction.inGuild()) {
      return DiscordMusicController.updater.message({
        description: "The music player only works in a server",
      });
    }
    return undefined;
  }

  async preExecute(interaction: InteractionType) {
    const error = this.guildCheck(interaction);
    if (error) return error;

    if (interaction instanceof ChatInputCommandInteraction) {
      const music = MusicManager.get(interaction.guildId!);

      music.updater.channel = interaction.channel as SendableChannels;

      const member = interaction.member as GuildMember;
      const userVoiceChannel = member.voice.channel as VoiceBasedChannel;
      const status = music.connection.connect(userVoiceChannel);
      if (!status) {
        return DiscordMusicController.updater.message({
          description: "You need to join a voice channel to play the music",
        });
      }
      music.connection.subcribe = music.player.player;
    }

    return undefined;
  }

  async extractOptions(
    interaction: InteractionType
  ): Promise<Options & GuildOption> {
    const options = await this.extractMusicOptions(interaction);
    return { ...options, guildId: interaction.guildId! };
  }

  /**
   * Extract the options of the command, without the guild.
   */
  protected async extractMusicOptions(_: InteractionType): Promise<Options> {
    return {} as Options;
  }

  protected createAudio(audioList: AudioInfo[]) {
    return audioList.map((info, index) =>
      Updater.field(`${index + 1}. ${info.title}`, info.url)
    );
  }
}

class CliMusicController<
  Options extends OptionExtraction = {}
> extends CliCommandController<Options & GuildOption, MusicResult> {
  constructor(executor: MusicSubcommand<Options>) {
    super(executor);
  }

  help(): string {
    return [
      super.help(),
      "\t[guild id]: The first option, needed when the bot is in more than one voice channel",
    ].join("\n");
  }

  /**
   * Take the guild from the first option if it is a guild id
   * the bot is connected in, else use the only connected guild.
   * @param input The options, the guild id is removed from it.
   */
  private resolveGuild(input: string[]) {
    const connected = MusicManager.connectedGuilds;

    if (input[0] && connected.includes(input[0])) return input.shift();
    if (connected.length === 1) return connected[0];

    return undefined;
  }

  async execute(input: string[]) {
    const args = [...input];
    const guildId = this.resolveGuild(args);

    if (!guildId) {
      const connected = MusicManager.connectedGuilds;
      return connected.length === 0
        ? "The bot is not in any voice channel"
        : `Specify the guild id first, one of: ${connected.join(", ")}`;
    }

    const options = { ...(await this.extractMusicOptions(args)), guildId };
    const result = await this.executor.execute(options);
    return this.createReply(result, options);
  }

  /**
   * Extract the options of the command, without the guild.
   */
  protected async extractMusicOptions(_: string[]): Promise<Options> {
    return {} as Options;
  }

  async createReply(result: MusicResult, _: Options & GuildOption) {
    if (typeof result === "string") return result;

    return this.createAudio(result).join("\n");
  }

  protected createAudio(audioList: AudioInfo[]) {
    return audioList.map((info, index) => `\t${index + 1}. ${info.title}`);
  }
}

export {
  MusicSubcommand,
  DiscordMusicController,
  CliMusicController,
  GuildOption,
};

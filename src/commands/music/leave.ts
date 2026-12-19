import {
  CliMusicController,
  DiscordMusicController,
  MusicSubcommand,
  GuildOption,
} from "./template";
import { InteractionType } from "../../utils/controller/Discord";
import { MusicManager } from "../../utils/music/MusicManager";

class Executor extends MusicSubcommand {
  constructor() {
    super("leave", "Force the player to leave channel");
  }

  async execute({ guildId }: GuildOption) {
    MusicManager.destroy(guildId);
    return "Left the voice channel";
  }
}

class DiscordController extends DiscordMusicController {
  /**
   * Only check the guild, without joining the voice channel of the user.
   */
  async preExecute(interaction: InteractionType) {
    return this.guildCheck(interaction);
  }
}

const Exe = new Executor();
const Discord = new DiscordController(Exe);
const Cli = new CliMusicController(Exe);

export { Discord, Cli };

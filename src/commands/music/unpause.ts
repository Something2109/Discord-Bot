import {
  CliMusicController,
  DiscordMusicController,
  MusicSubcommand,
  GuildOption,
} from "./template";

class Executor extends MusicSubcommand {
  constructor() {
    super("unpause", "Unpause the player");
  }

  async execute({ guildId }: GuildOption) {
    return this.player(guildId).unpause()
      ? "Unpaused the player"
      : "Failed to unpause the player";
  }
}

const Exe = new Executor();
const Discord = new DiscordMusicController(Exe);
const Cli = new CliMusicController(Exe);

export { Discord, Cli };

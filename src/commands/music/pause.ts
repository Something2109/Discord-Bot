import {
  CliMusicController,
  DiscordMusicController,
  MusicSubcommand,
  GuildOption,
} from "./template";

class Executor extends MusicSubcommand {
  constructor() {
    super("pause", "Pause the player");
  }

  async execute({ guildId }: GuildOption) {
    return this.player(guildId).pause()
      ? "Paused the player"
      : "Failed to pause the player";
  }
}

const Exe = new Executor();
const Discord = new DiscordMusicController(Exe);
const Cli = new CliMusicController(Exe);

export { Discord, Cli };

import { PermissionFlagsBits } from "discord.js";
import { GuildContext, defineCommand } from "../../../utils/command/Command";
import type { AudioInfo } from "../../../utils/music/sources/MusicSource";
import { player } from "../_group";
import { noGuildData, playlists } from "./_group";

type SaveOptions = { name: string; link?: string; replace?: boolean };

/** On Discord, replacing a playlist of the server needs Manage Server. */
function mayReplace({ interaction }: GuildContext<SaveOptions>) {
  return !interaction || !!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
}

export default defineCommand<SaveOptions>({
  name: "save",
  description: "Save the song playing and the queue, or the songs of a link",
  options: [
    { name: "name", description: "The name of the playlist", required: true },
    {
      name: "link",
      description: "A YouTube, SoundCloud or audio file link, the song playing and the queue without it",
    },
    { name: "replace", description: "Replace the playlist using this name, needs Manage Server", type: "boolean" },
  ],
  guild: true,
  async before(context) {
    const { name, replace } = context.options;
    const saved = playlists(context);
    if (!saved) return noGuildData;
    if (saved.find(name) === undefined) return;
    if (!replace) return `There is already a playlist named ${name}, turn on replace to change it`;
    if (!mayReplace(context)) return "Only Manage Server can replace a playlist";
  },
  async run(context) {
    const { name, link, replace } = context.options;
    const saved = playlists(context);
    if (!saved) return noGuildData;

    const music = player(context);
    let songs: AudioInfo[];
    try {
      songs = link ? await music.find(link) : [...(music.current ? [music.current] : []), ...music.list];
    } catch (error) {
      return `Cannot read the songs: ${(error as Error).message}`;
    }

    // Someone else may have saved the name while the link was read
    const refused = saved.save(name, songs, replace && mayReplace(context));
    return refused ?? `Saved ${songs.length} songs in ${saved.find(name)}`;
  },
});

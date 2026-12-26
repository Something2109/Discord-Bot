import { defineGroup } from "../../../utils/command/Command";

export default defineGroup({ description: "Go on with the saved playlists when the queue ends" });

/** The songs autoplay takes, as told to the users. */
export const songsOf = (playlist: string) => (playlist ? `the playlist ${playlist}` : "all the saved playlists");

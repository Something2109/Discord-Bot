/**
 * What the panel API sends, shared by the server and the React app.
 * Only types: the app is built without the code of the bot.
 */
export interface Choice {
  name: string;
  value: string;
}

/** The reply of a command, or a plain text. */
export type PanelResult =
  | string
  | {
      description: string;
      fields?: { name: string; value: string }[];
      buttons?: {
        label: string;
        command: string;
        style?: string;
        disabled?: boolean;
        newMessage?: boolean;
      }[];
      select?: { placeholder: string; command: string; choices: Choice[] };
    };

export interface MusicInfo {
  connected: boolean;
  paused: boolean;
  looping: boolean;
  playing?: { title: string };
  queue: { title: string }[];
  queueLength: number;
  updatesChannel?: string;
}

export interface GuildInfo {
  id: string;
  name: string;
  icon?: string | null;
  memberCount: number;
  voice: { name: string; members: string[] }[];
}

export interface WordsInfo {
  words: { word?: string; count: number }[];
  replies: { id: number; sentence: string; image: string; words: string[] }[];
}

export interface PanelState {
  bot?: string;
  guilds: GuildInfo[];
  minecraft: PanelResult;
  music?: MusicInfo;
  images: string[];
  words?: WordsInfo;
}

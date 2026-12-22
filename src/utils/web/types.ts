/**
 * The shapes the bot shares with the React app of the panel.
 * Only types: the app is built without the code of the bot.
 */
export type Choice = { name: string; value: string };

export type ButtonStyle = "primary" | "secondary" | "success" | "danger";

/**
 * A button running a command when clicked, like "music skip".
 * The command runs as if the user who clicked had typed it.
 */
export type Button = {
  label: string;
  /** The command line to run, with its options: "mc-server start survival". */
  command: string;
  style?: ButtonStyle;
  disabled?: boolean;
  /**
   * Send the result as a new message instead of
   * replacing the message of the button.
   */
  newMessage?: boolean;
};

/**
 * A menu running a command with the chosen value as its last option.
 */
export type SelectMenu = {
  placeholder: string;
  /** The command line the value is added to: "mc-server start". */
  command: string;
  /** At most 25 choices are shown on Discord. */
  choices: Choice[];
  newMessage?: boolean;
};

/** The reply of a command. */
export type ReplyMessage = {
  description: string;
  title?: string;
  url?: string;
  fields?: { name: string; value: string }[];
  /** Buttons under the message, 5 per row. Shown as commands on the CLI. */
  buttons?: Button[];
  /** A menu under the message, shown as a command and its choices on the CLI. */
  select?: SelectMenu;
};

/** The reply of a command as sent to the panel, or a plain text. */
export type PanelResult = string | ReplyMessage;

export type MusicInfo = {
  connected: boolean;
  paused: boolean;
  looping: boolean;
  playing?: { title: string };
  queue: { title: string }[];
  queueLength: number;
  updatesChannel?: string;
};

export type VoiceChannelInfo = {
  id: string;
  name: string;
  members: string[];
};

export type GuildInfo = {
  id: string;
  name: string;
  icon?: string;
  memberCount: number;
  /** The voice channels with someone in them. */
  voice: VoiceChannelInfo[];
};

/** How often a user said a word, or a word was said. */
export type Ranking = {
  id?: string;
  word?: string;
  count: number;
};

/** What the bot answers a banned word with. */
export type ReplyInfo = {
  id: number;
  sentence: string;
  /** The name of the image, "" without one. */
  image: string;
  words: string[];
};

export type WordsInfo = {
  words: Ranking[];
  replies: ReplyInfo[];
};

export type PanelState = {
  bot?: string;
  guilds: GuildInfo[];
  minecraft: PanelResult;
  music?: MusicInfo;
  images: string[];
  words?: WordsInfo;
};

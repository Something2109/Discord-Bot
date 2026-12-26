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

export type SongInfo = {
  url: string;
  title: string;
  /** In seconds. */
  length?: number;
  /** The address of its cover, missing for a YouTube video as its link tells it. */
  picture?: string;
};

/** A saved playlist of a server. */
export type PlaylistInfo = {
  name: string;
  /** How many songs it has. */
  count: number;
  /** In seconds, of the songs with a known length. */
  length: number;
};

export type MusicInfo = {
  connected: boolean;
  paused: boolean;
  looping: boolean;
  playing?: SongInfo;
  /** How far the song playing is, in seconds. */
  position?: number;
  /** The id finds a song after the queue moved. */
  queue: (SongInfo & { id: number })[];
  voiceChannel?: string;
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

export type Period = "all" | "week" | "month";

/** A channel or a role whose messages are not counted in the word ranking. */
export type Exemption = { kind: "channel" | "role"; id: string };

/** A channel or a role with its name, like #general or @Mod. */
export type Target = Exemption & {
  name: string;
  /** True if it is saved but no longer in the server. */
  deleted?: boolean;
};

/** How a banned word is matched. */
export type WordOptions = {
  /** Also inside other words. */
  anywhere: boolean;
  /** Also stretched or split by symbols and spaces. */
  disguised: boolean;
  /** Also without its accents, or with digits and symbols for letters. */
  lookalike: boolean;
};

/** A banned word and how many times it was said. */
export type TrackedWord = WordOptions & { word: string; count: number };

/** What the bot answers a banned word with. */
export type ReplyInfo = {
  id: number;
  sentence: string;
  /** The name of the image, "" without one. */
  image: string;
  words: string[];
};

/** The first users of each period. */
export type Rankings = Record<Period, { id: string; name: string; count: number }[]>;

export type WordsInfo = {
  words: TrackedWord[];
  replies: ReplyInfo[];
  rankings: Rankings;
  /** In seconds, 0 for none. */
  cooldown: number;
  /** The channels and roles not counted. */
  exempt: Target[];
  /** The ones that can be added to them. */
  exemptable: Target[];
};

/**
 * ready: a world folder with a level.dat.
 * new: an empty folder, the server generates the world on its first start.
 */
export type WorldStatus = "ready" | "new";

export type WorldInfo = {
  /** The guild id and the folder, or the folder alone for a world not in a guild. */
  id: string;
  /** The guild the world is in, empty for none. */
  guild: string;
  folder: string;
  name: string;
  description: string;
  version?: string;
  /** What is wrong in its bot-world.json, if anything. */
  fileError?: string;
  status: WorldStatus;
  /** When the server last saved it, as text once sent to the panel. */
  modified?: string;
  /** True if the server runs this world now. */
  running: boolean;
  /** The newest first. */
  backups: BackupInfo[];
};

export type BackupInfo = {
  id: string;
  /** When it was made, as text once sent to the panel. */
  time: string;
  /** Made while the server ran, not by hand nor when it stopped. */
  auto: boolean;
};

export type SettingInfo = {
  name: string;
  description: string;
  value: string;
  source: "default" | "env" | "set";
  /** Changed without restarting the bot. */
  live: boolean;
  /** Changed only from the console of the bot, never from the panel. */
  consoleOnly: boolean;
};

export type ServerInfo = {
  /** True unless the server is stopped. */
  running: boolean;
  /** True if the jar is the one of the owner, never changed by the bot. */
  custom: boolean;
  /** The version being downloaded. */
  busy?: string;
  settings: SettingInfo[];
};

export type WhitelistInfo = {
  enabled: boolean;
  /** The names, sorted. */
  players: string[];
  /** Why the players cannot be read. */
  error?: string;
};

/** A version of the Minecraft server, downloaded or of Mojang. */
export type VersionInfo = {
  id: string;
  /** release, snapshot, old_beta or old_alpha. */
  type: string;
  /** Missing for a version stored by an older bot. */
  released?: string;
  /** Set when the jar is in the store of the bot. */
  downloaded?: {
    /** In bytes. */
    size: number;
    /** The major Java version it needs, like 21. */
    java?: number;
  };
};

/** The downloaded versions first, then the newest releases of Mojang. */
export type VersionList = {
  versions: VersionInfo[];
  /** Why the list of Mojang is missing, the downloaded versions still listed. */
  error?: string;
};

export type LogLine = { id: number; text: string };

/** The server log lines after the one asked for. */
export type LogChunk = {
  lines: LogLine[];
  /** The id of the newest line, 0 without any. */
  last: number;
};

/** How long a player played in the worlds of a server, in seconds. */
export type PlayerStats = Record<Period, number> & {
  player: string;
  /** As text, now or a minute ago for who plays. */
  lastOnline: string;
  online: boolean;
  /** How many times they died. */
  deaths: Record<Period, number>;
};

export type PanelState = {
  bot?: string;
  guilds: GuildInfo[];
  minecraft: PanelResult;
  music?: MusicInfo;
  /** The saved playlists of the chosen server. */
  playlists?: PlaylistInfo[];
  images: string[];
  words?: WordsInfo;
  server: ServerInfo;
  /** The whitelist of the chosen server. */
  whitelist?: WhitelistInfo;
  /** Who played in the worlds of the chosen server, the most first. */
  players?: PlayerStats[];
  worlds: WorldInfo[];
};

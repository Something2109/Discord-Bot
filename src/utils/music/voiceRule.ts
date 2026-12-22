type Listening = {
  /** The voice channel the bot is in, if any. */
  botChannel?: string;
  /** The voice channel of who asks, if any. */
  memberChannel?: string;
  /** How many people, bots not counted, are in the channel of the bot. */
  listeners: number;
  /** Who can move members may take the bot from its listeners. */
  canMove: boolean;
};

/**
 * Why the music cannot be controlled: someone else is listening
 * in another voice channel.
 */
export function voiceRefusal({ botChannel, memberChannel, listeners, canMove }: Listening) {
  if (!botChannel || botChannel === memberChannel || listeners === 0 || canMove) return undefined;
  return `Join <#${botChannel}> to control the music, people are listening there`;
}

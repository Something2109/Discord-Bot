/**
 * The id of a shared build, from its link or typed alone.
 * Only the id is taken: the bot never opens an address given by a user.
 */
export function shareId(text: string): string | undefined {
  return /^(?:\S*\/build\/shared\/)?([\w-]{22})(?:[/?#]\S*)?$/.exec(text.trim())?.[1];
}

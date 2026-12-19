/**
 * The information the bot keeps about a world folder.
 */
interface WorldRecord {
  folder: string;
  name: string;
  description: string;
  /** The guilds allowed to start the world. */
  guilds: string[];
}

/**
 * Where the world information is saved. The WorldService only talks to
 * this interface, so the storage can change without touching the rest.
 */
interface WorldRepository {
  all(): WorldRecord[];
  get(folder: string): WorldRecord | undefined;

  /**
   * Create or update the name and description of a world.
   */
  save(world: Omit<WorldRecord, "guilds">): void;

  /**
   * Remove the information of a world and the guilds allowed to use it.
   */
  remove(folder: string): void;

  /**
   * Move the information of a world to another folder name.
   * @returns False if there is no information for the old folder.
   */
  move(folder: string, newFolder: string): boolean;

  /**
   * Allow a guild to start a world. The world must be saved first.
   * @returns False if the guild was already allowed.
   */
  allow(guildId: string, folder: string): boolean;

  /**
   * @returns False if the guild was not allowed.
   */
  deny(guildId: string, folder: string): boolean;
}

export { WorldRecord, WorldRepository };

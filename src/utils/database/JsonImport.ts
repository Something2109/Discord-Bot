import fs from "node:fs";
import path from "node:path";
import { Logger } from "../Logger";
import { SqliteStore } from "./Store";

type JsonWordList = { word: string; list: { id: string; count: number }[] }[];
type JsonWorldList = { name: string; value: string }[];
type JsonSentenceList = string[];

const logger = new Logger("DTB");

function readJson<T>(file: string): T | undefined {
  if (!fs.existsSync(file)) return undefined;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * Import the data a guild saved in the old json files.
 */
function importGuild(store: SqliteStore, guildId: string, folder: string) {
  const words = readJson<JsonWordList>(path.join(folder, "banned-word.json"));
  const sentences = readJson<JsonSentenceList>(
    path.join(folder, "warning-sentence.json")
  );
  const worlds = readJson<JsonWorldList>(path.join(folder, "world.json"));

  const db = store.db;
  const addWord = db.prepare(
    "INSERT OR IGNORE INTO banned_word (guild_id, word) VALUES (?, ?)"
  );
  const addCount = db.prepare(
    `INSERT INTO word_count (guild_id, word, user_id, count) VALUES (?, ?, ?, ?)
     ON CONFLICT (guild_id, word, user_id) DO UPDATE SET count = count + excluded.count`
  );
  const addSentence = db.prepare(
    "INSERT OR IGNORE INTO reply (guild_id, sentence) VALUES (?, ?)"
  );
  const addWorld = db.prepare(
    "INSERT OR IGNORE INTO world_info (folder, name) VALUES (?, ?)"
  );
  const allowWorld = db.prepare(
    "INSERT OR IGNORE INTO world_access (guild_id, folder) VALUES (?, ?)"
  );

  store.addGuild(guildId);
  for (const { word, list } of words ?? []) {
    addWord.run(guildId, word);
    for (const { id, count } of list) addCount.run(guildId, word, id, count);
  }
  for (const sentence of sentences ?? []) addSentence.run(guildId, sentence);
  for (const { name, value } of worlds ?? []) {
    addWorld.run(value, name);
    allowWorld.run(guildId, value);
  }
}

/** The place of the folder of a guild in the backup, beside the one already there if any. */
function freePlace(backup: string, guildId: string) {
  let place = path.join(backup, guildId);
  for (let copy = 2; fs.existsSync(place); copy++) place = path.join(backup, `${guildId}-${copy}`);
  return place;
}

/**
 * Move the guild folders of the old json database into the sqlite file,
 * once: each imported folder is moved to "json-backup" to keep a copy. A folder
 * that cannot move is not imported, as the next start would add its counts again.
 * @param store The sqlite store.
 * @param basePath The database folder, where the guild folders are.
 */
function importJson(store: SqliteStore, basePath: string) {
  if (!fs.existsSync(basePath)) return;

  const backup = path.join(basePath, "json-backup");
  const folders = fs
    .readdirSync(basePath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name));

  for (const { name: guildId } of folders) {
    const folder = path.join(basePath, guildId);

    try {
      store.db.exec("BEGIN");
      importGuild(store, guildId, folder);
      fs.mkdirSync(backup, { recursive: true });
      fs.renameSync(folder, freePlace(backup, guildId));
      store.db.exec("COMMIT");
    } catch (error) {
      store.db.exec("ROLLBACK");
      logger.error(error, `Cannot import the json data of the guild ${guildId}`);
      continue;
    }

    logger.log(`Imported the json data of the guild ${guildId} into sqlite`);
  }
}

export { importJson };

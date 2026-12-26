import fs from "node:fs";
import path from "node:path";
import { isVersionName } from "../ServerJar";

export const WORLD_FILE = "bot-world.json";

export type WorldMeta = { version?: string; name?: string; description?: string };

const LIMITS = { name: 100, description: 1000 } as const;

/** A broken or odd file never throws: what is usable is returned, and `error` says what was dropped. */
export const readWorldFile = (worldDir: string): { meta: WorldMeta; error?: string } => {
  let raw: string;
  try {
    raw = fs.readFileSync(path.join(worldDir, WORLD_FILE), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { meta: {} };
    return { meta: {}, error: `${WORLD_FILE} cannot be read: ${(error as Error).message}` };
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { meta: {}, error: `${WORLD_FILE} is not valid JSON` };
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return { meta: {}, error: `${WORLD_FILE} is not an object` };
  }

  const fields = data as Record<string, unknown>;
  const meta: WorldMeta = {};
  const dropped: string[] = [];
  if (fields.version !== undefined) {
    if (typeof fields.version === "string" && isVersionName(fields.version)) meta.version = fields.version;
    else dropped.push("version");
  }
  for (const key of ["name", "description"] as const) {
    const value = fields[key];
    if (value === undefined) continue;
    if (typeof value === "string" && value.length <= LIMITS[key]) meta[key] = value;
    else dropped.push(key);
  }
  return dropped.length ? { meta, error: `${WORLD_FILE} has an invalid ${dropped.join(", ")}` } : { meta };
};

/** Why a value cannot be written: the file would be read back as broken, and the world could not start. */
export const tooLong = (change: Pick<WorldMeta, "name" | "description">): string | undefined => {
  const key = (["name", "description"] as const).find((name) => (change[name]?.length ?? 0) > LIMITS[name]);
  return key && `The ${key} of a world has at most ${LIMITS[key]} characters`;
};

export const writeWorldFile = (worldDir: string, change: WorldMeta): void => {
  const { meta } = readWorldFile(worldDir);
  fs.writeFileSync(path.join(worldDir, WORLD_FILE), `${JSON.stringify({ ...meta, ...change }, null, 2)}\n`);
};

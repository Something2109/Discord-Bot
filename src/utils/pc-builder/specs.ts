import type { Part } from "./PcBuilder";

/** The units of the numbers of the API, which gives them bare. */
const UNITS: Record<string, string> = {
  airflow: "CFM",
  bandwidth: "GB/s",
  base_frequency: "GHz",
  boost_frequency: "GHz",
  capacity: "GB",
  flow_rate: "L/h",
  fpi: "FPI",
  head_pressure: "m",
  height: "mm",
  L1_cache: "MB",
  L2_cache: "MB",
  L3_cache: "MB",
  length: "mm",
  max_cooler_height: "mm",
  max_psu_length: "mm",
  memory_size: "GB",
  minimum_psu: "W",
  noise: "dBA",
  read_speed: "MB/s",
  rotational_speed: "RPM",
  speed: "MHz",
  static_pressure: "mmH2O",
  tbw: "TB",
  tdp: "W",
  turbo_frequency: "GHz",
  voltage: "V",
  wattage: "W",
  width: "mm",
  write_speed: "MB/s",
};

/** Where the same name has another unit: by product in a summary, else by group of specifications. */
const OTHER_UNITS: Record<string, string> = {
  "fan.speed": "RPM",
  "fan_spec.speed": "RPM",
  "storage_cache.capacity": "MB",
};

/** What every part has, told apart from its specifications. */
const BASIC = new Set(["id", "part", "name", "slug", "brand", "series", "image_url"]);

const ACRONYMS = /\b(cpu|gpu|ram|ssd|hdd|psu|usb|pcie|tdp|tbw|rgb|fpi|rops|tmus)\b/gi;

const label = (key: string) => {
  const words = key.replaceAll("_", " ").replace(ACRONYMS, (word) => word.toUpperCase());
  return words[0].toUpperCase() + words.slice(1);
};

/** The known values of a group, like "Socket: AM4". */
function values(group: string, data: object): string[] {
  return Object.entries(data).flatMap(([key, value]) => {
    if (key === "id" || value === null || value === undefined || value === "") return [];
    const list = (Array.isArray(value) ? value : [value]).filter((item) => item !== null && typeof item !== "object");
    if (list.length === 0) return [];
    const unit = typeof list[0] === "number" ? OTHER_UNITS[`${group}.${key}`] ?? UNITS[key] : undefined;
    return [`${label(key)}: ${list.join(", ")}${unit ? ` ${unit}` : ""}`];
  });
}

/** The main specifications of a part of a list. */
export function summarySpecs(part: Part): string[] {
  return values(part.part, Object.fromEntries(Object.entries(part).filter(([key]) => !BASIC.has(key))));
}

/** Every specification of a part, by group: one line a value, or a row when the group has several. */
export function detailedSpecs(part: Part): { name: string; lines: string[] }[] {
  return Object.entries(part).flatMap(([group, data]) => {
    // The names of the brand and series again
    if (typeof data !== "object" || data === null || group.endsWith("Relation")) return [];
    const lines = Array.isArray(data)
      ? data.filter((row) => row && typeof row === "object").map((row) => values(group, row).join(" · "))
      : values(group, data);
    const known = lines.filter(Boolean);
    return known.length ? [{ name: label(group), lines: known }] : [];
  });
}

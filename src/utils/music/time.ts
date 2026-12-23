/**
 * Read a time like "90", "1:30" or "1:02:03".
 * @returns The seconds, or undefined if it is not a time.
 */
export function parseTime(text: string): number | undefined {
  const parts = text.trim().split(":");
  if (parts.length > 3 || !parts.every((part) => /^\d+$/.test(part))) return undefined;
  const [first, ...rest] = parts.map(Number);
  // Only the first part may pass 59: a song of an hour is also 75:00
  if (rest.some((part) => part > 59)) return undefined;
  return rest.reduce((total, part) => total * 60 + part, first);
}

/** "4:05" or "1:02:03" from seconds. */
export function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(Math.floor(seconds % 60)).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

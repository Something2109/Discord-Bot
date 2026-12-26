/** "4:05" or "1:02:03" from seconds, "" for an unknown length. */
export function duration(seconds?: number) {
  if (!seconds) return "";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(Math.floor(seconds % 60)).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** The picture YouTube has for the video of a youtu.be link, none for another source. */
export function thumbnail(url: string) {
  const video = /^https:\/\/youtu\.be\/([\w-]+)/.exec(url)?.[1];
  return video && `https://i.ytimg.com/vi/${video}/mqdefault.jpg`;
}

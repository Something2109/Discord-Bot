import { thumbnail } from "./song";

type SongArtProps = { url: string };

// The title next to it says what the picture is
export function SongArt({ url }: SongArtProps) {
  return <img className="art" src={thumbnail(url)} alt="" loading="lazy" />;
}

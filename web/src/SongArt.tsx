import { Icon } from "./Icon";
import { thumbnail } from "./song";

type SongArtProps = { url: string };

// The title next to it says what the picture is
export function SongArt({ url }: SongArtProps) {
  const picture = thumbnail(url);
  if (!picture) {
    return (
      <span className="art grid place-items-center text-muted">
        <Icon name="music" />
      </span>
    );
  }
  return <img className="art" src={picture} alt="" loading="lazy" />;
}

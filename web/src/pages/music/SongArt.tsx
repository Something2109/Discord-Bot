import type { SongInfo } from "../../../../src/utils/web/types";
import { Icon } from "../../components/Icon";
import { thumbnail } from "./song";

type SongArtProps = { song: SongInfo };

// The title next to it says what the picture is
export function SongArt({ song }: SongArtProps) {
  const picture = song.picture ?? thumbnail(song.url);
  if (!picture) {
    return (
      <span className="art grid place-items-center text-muted">
        <Icon name="music" />
      </span>
    );
  }
  return <img className="art" src={picture} alt="" loading="lazy" />;
}

import { useImage } from "../hooks/useImage";

type ThumbProps = { name: string };

export function Thumb({ name }: ThumbProps) {
  const { url, error } = useImage(name);

  if (error) return <span className="muted">Cannot show {name}: {error}</span>;
  if (!url) return <span className="muted">Loading {name}</span>;
  return <img className="thumb" src={url} alt={name} title={name} />;
}

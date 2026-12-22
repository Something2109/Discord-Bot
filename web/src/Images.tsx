import { useEffect, useRef, useState } from "react";
import { Request, useCommand, usePanel } from "./api";
import { Result } from "./Result";

// The token only goes in a header, so the images are fetched, not linked
const cache = new Map<string, Promise<string>>();
function load(request: Request, name: string) {
  let url = cache.get(name);
  if (!url) {
    url = request("images/" + encodeURIComponent(name))
      .then((response) => response.blob())
      .then((blob) => URL.createObjectURL(blob));
    url.catch(() => cache.delete(name));
    cache.set(name, url);
  }
  return url;
}

export function Thumb({ name }: { name: string }) {
  const { request } = usePanel();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    load(request, name).then(setUrl, () => setUrl(undefined));
  }, [request, name]);

  return <img className="thumb" src={url} alt={name} title={name} />;
}

export function Images({ images }: { images: string[] }) {
  const { request, run } = usePanel();
  const { result, setResult, busy, send } = useCommand();
  const input = useRef<HTMLInputElement>(null);

  const upload = async () => {
    const file = input.current?.files?.[0];
    if (!file) return;
    try {
      const response = await request("images?name=" + encodeURIComponent(file.name), {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: file,
      });
      setResult((await response.json()).result);
      input.current!.value = "";
      // Any command loads the state again, with the new image
      await run("image list");
    } catch (error) {
      setResult((error as Error).message || "The image is too big or cannot be sent");
    }
  };

  const remove = (name: string) => {
    if (!confirm(`Delete ${name}? Every server loses it.`)) return;
    cache.delete(name);
    send("image delete", name);
  };

  return (
    <section>
      <h2>Images</h2>
      {images.length === 0 && <p className="muted">No image.</p>}
      <table>
        <tbody>
          {images.map((name) => (
            <tr key={name}>
              <td><Thumb name={name} /></td>
              <td>{name}</td>
              <td>
                <button className="danger" disabled={busy} onClick={() => remove(name)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row">
        <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" />
        <button onClick={upload}>Upload</button>
      </div>
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}

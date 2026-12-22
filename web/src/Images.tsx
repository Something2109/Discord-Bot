import { useRef, useState } from "react";
import { COMMANDS } from "./commands";
import { usePanel } from "./panelContext";
import { Result } from "./Result";
import { Thumb } from "./Thumb";
import { useCommand } from "./useCommand";
import { forgetImage } from "./useImage";

type ImagesProps = { images: string[] };

export function Images({ images }: ImagesProps) {
  const { upload } = usePanel();
  const { result, setResult, busy, send } = useCommand();
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pending = busy || uploading;

  const add = async () => {
    const file = input.current?.files?.[0];
    if (!file) return setResult("Choose a file first.");

    setUploading(true);
    try {
      setResult(await upload(file));
      input.current!.value = "";
    } catch (error) {
      setResult((error as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const remove = (name: string) => {
    if (!confirm(`Delete ${name}? Every server loses it.`)) return;
    forgetImage(name);
    send(COMMANDS.image.remove, name);
  };

  return (
    <section>
      <h2>Images</h2>
      {images.length === 0 && <p className="muted">No image.</p>}
      <table>
        <tbody>
          {images.map((name) => (
            <tr key={name}>
              <td>
                <Thumb name={name} />
              </td>
              <td>{name}</td>
              <td>
                <button className="danger" disabled={pending} onClick={() => remove(name)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row">
        <input
          ref={input}
          type="file"
          aria-label="Image to upload"
          accept="image/png,image/jpeg,image/gif,image/webp"
          disabled={pending}
        />
        <button disabled={pending} onClick={add}>
          {uploading ? "Uploading" : "Upload"}
        </button>
      </div>
      <Result result={result} busy={pending} onCommand={send} />
    </section>
  );
}

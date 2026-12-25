import { useRef, useState } from "react";
import { COMMANDS } from "./commands";
import { DataTable } from "./DataTable";
import { usePanel } from "./panelContext";
import { Result } from "./Result";
import { columnsOf } from "./table";
import { Thumb } from "./Thumb";
import { useCommand } from "./useCommand";
import { forgetImage } from "./useImage";

type ImagesProps = { images: string[] };

const column = columnsOf<{ name: string }>();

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
      <DataTable
        label="images"
        data={images.map((name) => ({ name }))}
        columns={[
          column.display({ id: "preview", header: "Preview", cell: ({ row }) => <Thumb name={row.original.name} /> }),
          column.accessor("name", { header: "Name", enableSorting: true }),
          column.display({
            id: "delete",
            header: () => <span className="sr-only">Delete</span>,
            meta: { align: "right" },
            cell: ({ row: { original } }) => (
              <button className="danger" disabled={pending} onClick={() => remove(original.name)}>
                Delete
              </button>
            ),
          }),
        ]}
        rowId={(image) => image.name}
        empty="No image."
        searchText={(image) => image.name}
        pageSize={10}
      />
      <div className="row mt-4">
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

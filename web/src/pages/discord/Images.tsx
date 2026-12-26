import { useRef, useState } from "react";
import { actionsColumn } from "../../components/actionsColumn";
import { COMMANDS } from "../../api/commands";
import { CommandSection } from "../../components/CommandSection";
import { DataTable } from "../../components/DataTable";
import { usePanel } from "../../api/panelContext";
import { columnsOf } from "../../components/table";
import { Thumb } from "../../components/Thumb";
import { useCommand } from "../../hooks/useCommand";
import { forgetImage } from "../../hooks/useImage";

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
    <CommandSection title="Images" result={result} busy={pending} send={send}>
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
      <DataTable
        label="images"
        data={images.map((name) => ({ name }))}
        columns={[
          column.display({ id: "preview", header: "Preview", cell: ({ row }) => <Thumb name={row.original.name} /> }),
          column.accessor("name", { header: "Name", enableSorting: true }),
          actionsColumn<{ name: string }>("Delete", ({ name }) => (
            <button className="danger" disabled={pending} onClick={() => remove(name)}>
              Delete
            </button>
          )),
        ]}
        rowId={(image) => image.name}
        empty="No image."
        searchText={(image) => image.name}
        pageSize={10}
      />
    </CommandSection>
  );
}

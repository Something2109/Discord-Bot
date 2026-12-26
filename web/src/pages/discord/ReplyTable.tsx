import { FormEvent, useState } from "react";
import { COMMANDS } from "../../api/commands";
import { DataTable } from "../../components/DataTable";
import { ImageSelect } from "./ImageSelect";
import type { NumberedReply } from "./replies";
import { ReplyEditor } from "./ReplyEditor";
import { columnsOf } from "../../components/table";
import type { Send } from "../../hooks/useCommand";

type ReplyTableProps = {
  replies: NumberedReply[];
  images: string[];
  busy: boolean;
  isTicked: (id: number) => boolean;
  onTick: (id: number) => void;
  send: Send;
};

const column = columnsOf<NumberedReply>();

export function ReplyTable({ replies, images, busy, isTicked, onTick, send }: ReplyTableProps) {
  const [sentence, setSentence] = useState("");
  const [image, setImage] = useState("");

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!(await send(COMMANDS.reply.add, sentence.trim(), image))) return;
    setSentence("");
    setImage("");
  };

  const columns = [
    column.accessor("number", {
      header: "#",
      cell: ({ row: { original } }) => (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            aria-label={`Tick reply ${original.number}`}
            checked={isTicked(original.id)}
            onChange={() => onTick(original.id)}
          />
          <span className="muted">{original.number}</span>
        </label>
      ),
    }),
    column.display({
      id: "reply",
      header: "Reply",
      cell: ({ row: { original } }) => (
        <ReplyEditor
          // Drawn again when the reply changed on the server
          key={`${original.sentence}/${original.image}`}
          reply={original}
          images={images}
          busy={busy}
          send={send}
        />
      ),
    }),
    column.accessor((reply) => reply.words.join(", "), {
      id: "words",
      header: "Bound to",
      cell: ({ getValue }) => <span className="muted block max-w-56 text-sm">{getValue() || "Any word"}</span>,
    }),
  ];

  return (
    <>
      <form className="row mb-3" onSubmit={add}>
        <input
          className="grow"
          aria-label="New reply text"
          maxLength={150}
          placeholder="New reply text"
          value={sentence}
          disabled={busy}
          onChange={(e) => setSentence(e.target.value)}
        />
        <ImageSelect images={images} value={image} disabled={busy} onChange={setImage} />
        <button disabled={busy}>Add reply</button>
      </form>
      <DataTable
        label="replies"
        data={replies}
        columns={columns}
        rowId={(reply) => String(reply.id)}
        empty="No reply, the default one is used."
        searchText={(reply) => `${reply.sentence} ${reply.image} ${reply.words.join(" ")}`}
        pageSize={10}
      />
    </>
  );
}

import { FormEvent, useState } from "react";
import type { ReplyInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { DataTable } from "./DataTable";
import { ImageSelect } from "./ImageSelect";
import { ReplyEditor } from "./ReplyEditor";
import { columnsOf } from "./table";
import type { Send } from "./useCommand";

type ReplyTableProps = {
  replies: ReplyInfo[];
  images: string[];
  busy: boolean;
  isTicked: (id: number) => boolean;
  onTick: (id: number) => void;
  send: Send;
};

type Numbered = ReplyInfo & { number: number };
const column = columnsOf<Numbered>();

export function ReplyTable({ replies, images, busy, isTicked, onTick, send }: ReplyTableProps) {
  const [sentence, setSentence] = useState("");
  const [image, setImage] = useState("");
  // Numbered before a search, the commands take the numbers of the whole list
  const numbered = replies.map((reply, i) => ({ ...reply, number: i + 1 }));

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
          number={original.number}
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
        data={numbered}
        columns={columns}
        rowId={(reply) => String(reply.id)}
        empty="No reply, the default one is used."
        searchText={(reply) => `${reply.sentence} ${reply.image} ${reply.words.join(" ")}`}
        pageSize={10}
      />
    </>
  );
}

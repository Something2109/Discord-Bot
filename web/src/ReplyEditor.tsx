import { useState } from "react";
import type { ReplyInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { ImageSelect } from "./ImageSelect";
import { Thumb } from "./Thumb";
import type { Send } from "./useCommand";

type ReplyEditorProps = {
  reply: ReplyInfo;
  /** Its number in reply list, the one the commands take. */
  number: number;
  images: string[];
  busy: boolean;
  send: Send;
};

export function ReplyEditor({ reply, number, images, busy, send }: ReplyEditorProps) {
  const [sentence, setSentence] = useState(reply.sentence);
  const [image, setImage] = useState(reply.image);
  const changed = sentence.trim() !== reply.sentence || image !== reply.image;

  const save = () => send(COMMANDS.reply.edit, String(number), sentence.trim() || "none", image || "none");
  const remove = () => {
    if (confirm(`Delete reply ${number}?`)) send(COMMANDS.reply.remove, String(number));
  };

  return (
    <div className="row">
      <input
        className="grow"
        aria-label={"Text of reply " + number}
        maxLength={150}
        placeholder="No text"
        value={sentence}
        disabled={busy}
        onChange={(e) => setSentence(e.target.value)}
      />
      <ImageSelect images={images} value={image} disabled={busy} onChange={setImage} />
      {reply.image && <Thumb name={reply.image} />}
      <button disabled={busy || !changed} onClick={save}>
        Save
      </button>
      <button className="danger" disabled={busy} onClick={remove}>
        Delete
      </button>
    </div>
  );
}

import { useState } from "react";
import { COMMANDS } from "../../api/commands";
import { ImageSelect } from "./ImageSelect";
import type { NumberedReply } from "./replies";
import { Thumb } from "../../components/Thumb";
import type { Send } from "../../hooks/useCommand";

type ReplyEditorProps = {
  reply: NumberedReply;
  images: string[];
  busy: boolean;
  send: Send;
};

export function ReplyEditor({ reply, images, busy, send }: ReplyEditorProps) {
  const [sentence, setSentence] = useState(reply.sentence);
  const [image, setImage] = useState(reply.image);
  const { number } = reply;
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

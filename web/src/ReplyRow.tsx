import { useState } from "react";
import type { ReplyInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { ImageSelect } from "./ImageSelect";
import { Thumb } from "./Thumb";
import type { Send } from "./useCommand";

type ReplyRowProps = {
  reply: ReplyInfo;
  /** Its number in reply list, the one the commands take. */
  number: string;
  images: string[];
  busy: boolean;
  ticked: boolean;
  onTick: () => void;
  send: Send;
};

export function ReplyRow({ reply, number, images, busy, ticked, onTick, send }: ReplyRowProps) {
  const [sentence, setSentence] = useState(reply.sentence);
  const [image, setImage] = useState(reply.image);

  const save = () => send(COMMANDS.reply.edit, number, sentence.trim() || "none", image || "none");

  const remove = () => {
    if (confirm(`Delete reply ${number}?`)) send(COMMANDS.reply.remove, number);
  };

  return (
    <tr>
      <td>
        <label>
          <input type="checkbox" checked={ticked} onChange={onTick} /> {number}
        </label>
      </td>
      <td>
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
        </div>
        <div className="muted">{reply.words.length ? "Bound to " + reply.words.join(", ") : "Any word"}</div>
      </td>
      <td>
        <button disabled={busy} onClick={save}>
          Save
        </button>
        <button className="danger" disabled={busy} onClick={remove}>
          Delete
        </button>
      </td>
    </tr>
  );
}

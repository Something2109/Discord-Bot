import { FormEvent, useState } from "react";
import type { ReplyInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { ImageSelect } from "./ImageSelect";
import { ReplyRow } from "./ReplyRow";
import type { Send } from "./useCommand";

type ReplyListProps = {
  replies: ReplyInfo[];
  images: string[];
  busy: boolean;
  isTicked: (id: number) => boolean;
  onTick: (id: number) => void;
  send: Send;
};

export function ReplyList({ replies, images, busy, isTicked, onTick, send }: ReplyListProps) {
  const [sentence, setSentence] = useState("");
  const [image, setImage] = useState("");
  const [search, setSearch] = useState("");

  // Numbered before filtering, the commands take the numbers of the whole list
  const numbered = replies.map((reply, i) => ({ reply, number: String(i + 1) }));
  const lower = search.trim().toLowerCase();
  const found = numbered.filter(({ reply }) => `${reply.sentence} ${reply.image}`.toLowerCase().includes(lower));
  const hiddenTicked = replies.filter((reply) => isTicked(reply.id) && !found.some((item) => item.reply === reply));

  const add = async (event: FormEvent) => {
    event.preventDefault();
    await send(COMMANDS.reply.add, sentence.trim(), image);
    setSentence("");
    setImage("");
  };

  return (
    <>
      <h3>Replies</h3>
      {replies.length === 0 && <p className="muted">No reply, the default one is used.</p>}
      {replies.length > 0 && (
        <input
          type="search"
          aria-label="Search replies"
          placeholder="Search replies by text or image"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      {replies.length > 0 && found.length === 0 && <p className="muted">No reply matches.</p>}
      {hiddenTicked.length > 0 && (
        <p className="muted">{hiddenTicked.length} ticked reply(s) hidden by the search.</p>
      )}
      <table>
        <tbody>
          {found.map(({ reply, number }) => (
            <ReplyRow
              // Drawn again when the reply changed on the server
              key={`${reply.id}/${reply.sentence}/${reply.image}`}
              reply={reply}
              number={number}
              images={images}
              busy={busy}
              ticked={isTicked(reply.id)}
              onTick={() => onTick(reply.id)}
              send={send}
            />
          ))}
        </tbody>
      </table>
      <form className="row" onSubmit={add}>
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
    </>
  );
}

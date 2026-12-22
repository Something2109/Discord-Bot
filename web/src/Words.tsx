import { useState } from "react";
import type { WordsInfo } from "../../src/utils/web/types";
import { useCommand } from "./api";
import { Thumb } from "./Images";
import { Result } from "./Result";

type Send = ReturnType<typeof useCommand>["send"];
type Reply = WordsInfo["replies"][number];

/** A ticked list, forgetting what is gone. */
function useTicked<T>(all: T[]) {
  const [ticked, setTicked] = useState<T[]>([]);
  return {
    list: ticked.filter((item) => all.includes(item)),
    has: (item: T) => ticked.includes(item),
    toggle: (item: T) =>
      setTicked((old) => (old.includes(item) ? old.filter((other) => other !== item) : [...old, item])),
  };
}

function ImageSelect({ images, value, onChange }: { images: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">No image</option>
      {images.map((name) => (
        <option key={name} value={name}>{name}</option>
      ))}
    </select>
  );
}

function ReplyRow({ reply, number, images, ticked, onTick, send }: {
  reply: Reply;
  number: string;
  images: string[];
  ticked: boolean;
  onTick: () => void;
  send: Send;
}) {
  const [sentence, setSentence] = useState(reply.sentence);
  const [image, setImage] = useState(reply.image);

  return (
    <tr>
      <td>
        <label><input type="checkbox" checked={ticked} onChange={onTick} /> {number}</label>
      </td>
      <td>
        <div className="row">
          <input className="grow" maxLength={150} placeholder="No text" value={sentence} onChange={(e) => setSentence(e.target.value)} />
          <ImageSelect images={images} value={image} onChange={setImage} />
          {reply.image && <Thumb name={reply.image} />}
        </div>
        <div className="muted">{reply.words.length ? "Bound to " + reply.words.join(", ") : "Any word"}</div>
      </td>
      <td>
        <button onClick={() => send("word-ranking reply edit", number, sentence.trim() || "none", image || "none")}>Save</button>
        <button className="danger" onClick={() => confirm(`Delete reply ${number}?`) && send("word-ranking reply remove", number)}>
          Delete
        </button>
      </td>
    </tr>
  );
}

function Editor({ data, images }: { data: WordsInfo; images: string[] }) {
  const { result, setResult, busy, send } = useCommand();
  const [word, setWord] = useState("");
  const [sentence, setSentence] = useState("");
  const [image, setImage] = useState("");
  const words = useTicked(data.words.map((item) => item.word!));
  const replies = useTicked(data.replies.map((item) => item.id));

  const rename = (old: string) => {
    const next = prompt("New word for " + old, old)?.trim();
    if (next && next !== old) send("word-ranking word edit", old, next);
  };

  const bind = (action: "add" | "remove") => {
    // The commands take the numbers of reply list, not the ids
    const numbers = data.replies.flatMap((reply, i) => (replies.has(reply.id) ? [i + 1] : []));
    if (!words.list.length || (action === "add" && !numbers.length)) {
      return setResult("Tick the words and the replies first.");
    }
    send("word-ranking bound " + action, words.list.join(","), numbers.join(","));
  };

  return (
    <>
      <h3>Words</h3>
      {data.words.length === 0 && <p className="muted">No tracked word.</p>}
      <table>
        <tbody>
          {data.words.map((item) => (
            <tr key={item.word}>
              <td>
                <label>
                  <input type="checkbox" checked={words.has(item.word!)} onChange={() => words.toggle(item.word!)} /> {item.word}
                </label>
              </td>
              <td className="muted">said {item.count} times</td>
              <td>
                <button onClick={() => rename(item.word!)}>Rename</button>
                <button
                  className="danger"
                  onClick={() => confirm(`Delete ${item.word} and its counts?`) && send("word-ranking word remove", item.word!)}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (word.trim()) send("word-ranking word add", word.trim()).then(() => setWord(""));
        }}
      >
        <input placeholder="New word" value={word} onChange={(e) => setWord(e.target.value)} />
        <button disabled={busy}>Add word</button>
      </form>

      <h3>Replies</h3>
      {data.replies.length === 0 && <p className="muted">No reply, the default one is used.</p>}
      <table>
        <tbody>
          {data.replies.map((reply, i) => (
            <ReplyRow
              // Drawn again when the reply changed on the server
              key={`${reply.id}/${reply.sentence}/${reply.image}`}
              reply={reply}
              number={String(i + 1)}
              images={images}
              ticked={replies.has(reply.id)}
              onTick={() => replies.toggle(reply.id)}
              send={send}
            />
          ))}
        </tbody>
      </table>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          send("word-ranking reply add", sentence.trim(), image).then(() => {
            setSentence("");
            setImage("");
          });
        }}
      >
        <input className="grow" maxLength={150} placeholder="New reply text" value={sentence} onChange={(e) => setSentence(e.target.value)} />
        <ImageSelect images={images} value={image} onChange={setImage} />
        <button disabled={busy}>Add reply</button>
      </form>

      <h3>Binding</h3>
      <p className="muted">Tick words and replies above. Unbind with no reply ticked removes all of a word.</p>
      <div className="row">
        <button className="primary" disabled={busy} onClick={() => bind("add")}>Bind</button>
        <button disabled={busy} onClick={() => bind("remove")}>Unbind</button>
      </div>
      <Result result={result} busy={busy} onCommand={send} />
    </>
  );
}

export function Words({ data, images }: { data?: WordsInfo; images: string[] }) {
  return (
    <section>
      <h2>Word ranking</h2>
      {data ? <Editor data={data} images={images} /> : <p className="muted">Choose a server.</p>}
    </section>
  );
}

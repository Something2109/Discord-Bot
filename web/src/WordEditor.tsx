import type { WordsInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import { ReplyList } from "./ReplyList";
import { Result } from "./Result";
import { useCommand } from "./useCommand";
import { useTicked } from "./useTicked";
import { WordList } from "./WordList";

type WordEditorProps = { data: WordsInfo; images: string[] };

export function WordEditor({ data, images }: WordEditorProps) {
  const { result, setResult, busy, send } = useCommand();
  const words = useTicked(data.words.map((item) => item.word!));
  const replies = useTicked(data.replies.map((item) => item.id));

  const bind = (action: keyof typeof COMMANDS.bound) => {
    // The commands take the numbers of reply list, not the ids
    const numbers = data.replies.flatMap((reply, i) => (replies.has(reply.id) ? [i + 1] : []));
    if (!words.list.length || (action === "add" && !numbers.length)) {
      return setResult("Tick the words and the replies first.");
    }
    if (!numbers.length && !confirm(`Unbind every reply from ${words.list.join(", ")}?`)) return;
    send(COMMANDS.bound[action], words.list.join(","), numbers.join(","));
  };

  return (
    <>
      <WordList words={data.words} busy={busy} isTicked={words.has} onTick={words.toggle} send={send} />
      <ReplyList
        replies={data.replies}
        images={images}
        busy={busy}
        isTicked={replies.has}
        onTick={replies.toggle}
        send={send}
      />
      <h3>Binding</h3>
      <p className="muted">Tick words and replies above. Unbind with no reply ticked removes all of a word.</p>
      <div className="row">
        <button className="primary" disabled={busy} onClick={() => bind("add")}>
          Bind
        </button>
        <button disabled={busy} onClick={() => bind("remove")}>
          Unbind
        </button>
      </div>
      <Result result={result} busy={busy} onCommand={send} />
    </>
  );
}

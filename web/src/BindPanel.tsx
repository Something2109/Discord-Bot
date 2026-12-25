import type { ReplyInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

/** A ticked reply, with its number in reply list, the one the commands take. */
type TickedReply = Pick<ReplyInfo, "id" | "sentence" | "image"> & { number: number };

type BindPanelProps = {
  words: string[];
  replies: TickedReply[];
  busy: boolean;
  send: Send;
  onUntickWord: (word: string) => void;
  onUntickReply: (id: number) => void;
  onRefused: (reason: string) => void;
};

const CHIP = "flex max-w-full items-center gap-1 rounded-full border border-line bg-panel py-0.5 pr-1 pl-2.5 text-sm";
const UNTICK = "rounded-full border-0 bg-transparent px-1.5 py-0 text-muted hover:text-text";

export function BindPanel({ words, replies, busy, send, onUntickWord, onUntickReply, onRefused }: BindPanelProps) {
  const bind = (action: keyof typeof COMMANDS.bound) => {
    if (!words.length || (action === "add" && !replies.length)) {
      return onRefused("Tick the words and the replies first.");
    }
    if (!replies.length && !confirm(`Unbind every reply from ${words.join(", ")}?`)) return;
    send(COMMANDS.bound[action], words.join(","), replies.map((reply) => reply.number).join(","));
  };

  return (
    <aside
      aria-label="Binding"
      className="rounded-xl border border-line bg-raised/50 p-4 lg:sticky lg:top-20 lg:w-72 lg:shrink-0 lg:self-start"
    >
      <h3 className="mt-0">Binding</h3>
      <p className="muted mt-1 text-sm">
        Bind the ticked replies to the ticked words. Unbind with no reply removes all.
      </p>

      <h4 className="mt-3 mb-1.5 text-sm font-semibold">Words · {words.length}</h4>
      {words.length ? (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {words.map((word) => (
            <li key={word} className={CHIP}>
              <span className="truncate">{word}</span>
              <button className={UNTICK} aria-label={`Untick ${word}`} onClick={() => onUntickWord(word)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted text-sm">Tick words in the Words tab.</p>
      )}

      <h4 className="mt-3 mb-1.5 text-sm font-semibold">Replies · {replies.length}</h4>
      {replies.length ? (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {replies.map((reply) => (
            <li key={reply.id} className={CHIP} title={reply.sentence || reply.image}>
              <span className="muted">#{reply.number}</span>
              <span className="max-w-40 truncate">{reply.sentence || reply.image || "Empty"}</span>
              <button
                className={UNTICK}
                aria-label={`Untick reply ${reply.number}`}
                onClick={() => onUntickReply(reply.id)}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted text-sm">Tick replies in the Replies tab.</p>
      )}

      <div className="row mt-4">
        <button className="primary" disabled={busy} onClick={() => bind("add")}>
          Bind
        </button>
        <button disabled={busy} onClick={() => bind("remove")}>
          Unbind
        </button>
      </div>
    </aside>
  );
}

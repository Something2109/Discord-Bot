import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

type BindBarProps = {
  words: string[];
  /** The numbers of the ticked replies in reply list, the ones the commands take. */
  replies: number[];
  busy: boolean;
  send: Send;
  onRefused: (reason: string) => void;
};

export function BindBar({ words, replies, busy, send, onRefused }: BindBarProps) {
  const bind = (action: keyof typeof COMMANDS.bound) => {
    if (!words.length || (action === "add" && !replies.length)) {
      return onRefused("Tick the words and the replies first.");
    }
    if (!replies.length && !confirm(`Unbind every reply from ${words.join(", ")}?`)) return;
    send(COMMANDS.bound[action], words.join(","), replies.join(","));
  };

  return (
    <div className="row mt-4 rounded-lg border border-line bg-raised/50 p-3">
      <span className="grow text-sm">
        <strong>Binding</strong>{" "}
        <span className="muted">
          · {words.length} word{words.length === 1 ? "" : "s"} and {replies.length} repl
          {replies.length === 1 ? "y" : "ies"} ticked, in the Words and Replies tabs. Unbind with no reply removes all
          of a word.
        </span>
      </span>
      <button className="primary" disabled={busy} onClick={() => bind("add")}>
        Bind
      </button>
      <button disabled={busy} onClick={() => bind("remove")}>
        Unbind
      </button>
    </div>
  );
}

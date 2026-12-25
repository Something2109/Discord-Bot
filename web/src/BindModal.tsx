import { ReactNode, useEffect, useRef } from "react";
import type { ReplyInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

/** A ticked reply, with its number in reply list, the one the commands take. */
type TickedReply = Pick<ReplyInfo, "id" | "sentence" | "image"> & { number: number };

type BindModalProps = {
  open: boolean;
  onClose: () => void;
  words: string[];
  replies: TickedReply[];
  busy: boolean;
  send: Send;
  onUntickWord: (word: string) => void;
  onUntickReply: (id: number) => void;
  onRefused: (reason: string) => void;
  /** The reply of the bot, seen while the modal is open. */
  children: ReactNode;
};

const CHIP = "flex max-w-full items-center gap-1 rounded-full border border-line bg-raised py-0.5 pr-1 pl-2.5 text-sm";
const DIALOG = [
  "m-auto w-[min(34rem,calc(100%-2rem))] rounded-xl border border-line bg-panel p-5 text-text",
  "shadow-xl backdrop:bg-black/60",
].join(" ");
const UNTICK = "rounded-full border-0 bg-transparent px-1.5 py-0 text-muted hover:text-text";

export function BindModal(props: BindModalProps) {
  const { open, onClose, words, replies, busy, send, onUntickWord, onUntickReply, onRefused, children } = props;
  // Its own dialog: showModal gives the backdrop, Escape and the focus kept inside
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) element?.showModal();
    if (!open && element?.open) element.close();
  }, [open]);

  const bind = (action: keyof typeof COMMANDS.bound) => {
    if (!words.length || (action === "add" && !replies.length)) {
      return onRefused("Tick the words and the replies first.");
    }
    if (!replies.length && !confirm(`Unbind every reply from ${words.join(", ")}?`)) return;
    send(COMMANDS.bound[action], words.join(","), replies.map((reply) => reply.number).join(","));
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="binding-title"
      className={DIALOG}
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="binding-title" className="m-0">
          Binding
        </h2>
        <button aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      <p className="muted mt-1 text-sm">
        Bind the ticked replies to the ticked words. Unbind with no reply removes all of a word.
      </p>

      <h3 className="mt-4 mb-1.5">Words · {words.length}</h3>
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

      <h3 className="mt-4 mb-1.5">Replies · {replies.length}</h3>
      {replies.length ? (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {replies.map((reply) => (
            <li key={reply.id} className={CHIP} title={reply.sentence || reply.image}>
              <span className="muted">#{reply.number}</span>
              <span className="max-w-52 truncate">{reply.sentence || reply.image || "Empty"}</span>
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

      <div className="row mt-5 justify-end">
        <button disabled={busy} onClick={() => bind("remove")}>
          Unbind
        </button>
        <button className="primary" disabled={busy} onClick={() => bind("add")}>
          Bind
        </button>
      </div>
      <div className="mt-3">{children}</div>
    </dialog>
  );
}

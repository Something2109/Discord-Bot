import type { Choice } from "../command/Command";

type Reply = { sentence: string; image: string };

/** A reply in one line of a list. */
const showReply = ({ sentence, image }: Reply) =>
  [sentence, image && `(image: ${image})`].filter(Boolean).join(" ");

/** The comma separated values of an option, without repeats. */
const splitList = (text = "") => [
  ...new Set(text.split(",").map((item) => item.trim()).filter(Boolean)),
];

/**
 * The replies containing the text, or having it as number, with their number in reply list.
 */
function matchReplies<T extends Reply>(replies: T[], text: string) {
  const lower = text.trim().toLowerCase();
  return replies
    .map((reply, i) => ({ ...reply, number: i + 1 }))
    .filter((reply) => String(reply.number) === lower || showReply(reply).toLowerCase().includes(lower));
}

/** Suggest a reply number by the content of the reply. */
function suggestReplyNumber(replies: Reply[], typed: string): Choice[] {
  return matchReplies(replies, typed).map((reply) => ({
    name: `${reply.number}. ${showReply(reply)}`,
    value: String(reply.number),
  }));
}

/** Suggest the last number of a comma separated list by the content of its reply. */
function suggestReplyNumbers(replies: Reply[], typed: string): Choice[] {
  const at = typed.lastIndexOf(",") + 1;
  const chosen = splitList(typed.slice(0, at));
  const before = chosen.map((number) => `${number},`).join("");

  return suggestReplyNumber(replies, typed.slice(at))
    .filter(({ value }) => !chosen.includes(value))
    .map(({ name, value }) => ({
      name: before ? `${before} + ${name}` : name,
      value: before + value,
    }))
    .filter(({ value }) => value.length <= 100);
}

export { matchReplies, showReply, splitList, suggestReplyNumber, suggestReplyNumbers };

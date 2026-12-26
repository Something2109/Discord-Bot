import type { ReplyInfo } from "../../../../src/utils/web/types";

/** A reply with its number in the whole list, the one the commands take. */
export type NumberedReply = ReplyInfo & { number: number };

export const numberReplies = (replies: ReplyInfo[]): NumberedReply[] =>
  replies.map((reply, i) => ({ ...reply, number: i + 1 }));

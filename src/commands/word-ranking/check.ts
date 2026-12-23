import { userMention } from "discord.js";
import { defineCommand, GuildContext } from "../../utils/command/Command";
import { Database } from "../../utils/database/Database";
import type { CooldownTarget } from "../../utils/database/WordRules";
import { showReply } from "../../utils/replies/search";
import { planWords, WordPlan } from "../../utils/words/countWords";
import { planAnswer } from "../../utils/words/planAnswer";
import { isLanguage, Language, languageOption, readLanguage } from "../../utils/command/groupHelp";
import { noGuildData } from "./_group";

const TEXTS = {
  vi: {
    none: "Không có từ nào được theo dõi trong câu này.",
    title: "Bot sẽ làm gì",
    speaker: (user: string) => `Người nói: ${user}`,
    nobody: "Người nói: chưa chọn, không xét thời gian chờ của riêng ai",
    exempt: "Kênh hoặc role này được miễn: không đếm, không trả lời.",
    counted: (times: number) => `được đếm ${times} lần`,
    waiting: (user: string, left: string) => `không được đếm: ${user} vừa nói, còn chờ ${left}`,
    answered: "bot trả lời",
    silent: (scope: string, left: string) => `bot im: cooldown ${scope} còn ${left}`,
    scope: (scope: CooldownTarget) => scopeText(scope, "của server", "của", "của mọi từ của", "cho"),
    quiet: "Bot sẽ không trả lời.",
    chance: (percent: number) => `Tỉ lệ trả lời: ${percent}%`,
    replies: (list: string) => `Chọn ngẫu nhiên 1 trong: ${list}`,
    fallback: (sentence: string) => `Không có reply: câu mặc định "${sentence}"`,
    tagOnly: "Không có reply: chỉ tag",
    tagged: (users: string, author: boolean) => `Tag: ${users} (${author ? "người nói" : "người được gắn"})`,
    minutes: (m: number, s: number) => (s ? `${m} phút ${s} giây` : `${m} phút`),
    seconds: (s: number) => `${s} giây`,
  },
  en: {
    none: "No tracked word in this text.",
    title: "What the bot would do",
    speaker: (user: string) => `Said by: ${user}`,
    nobody: "Said by: nobody chosen, no wait of a user is checked",
    exempt: "This channel or role is exempt: not counted nor answered.",
    counted: (times: number) => `counted ${times} time${times > 1 ? "s" : ""}`,
    waiting: (user: string, left: string) => `not counted: ${user} just said it, ${left} left`,
    answered: "answered",
    silent: (scope: string, left: string) => `silent: the cooldown ${scope} has ${left} left`,
    scope: (scope: CooldownTarget) => scopeText(scope, "of the server", "of", "of every word of", "for"),
    quiet: "The bot would not answer.",
    chance: (percent: number) => `Chance of an answer: ${percent}%`,
    replies: (list: string) => `Picked at random from: ${list}`,
    fallback: (sentence: string) => `No reply: the default "${sentence}"`,
    tagOnly: "No reply: only the tags",
    tagged: (users: string, author: boolean) => `Tagged: ${users} (${author ? "the author" : "the users of the word"})`,
    minutes: (m: number, s: number) => (s ? `${m}m ${s}s` : `${m}m`),
    seconds: (s: number) => `${s}s`,
  },
};

function scopeText({ word, userId }: CooldownTarget, server: string, of: string, every: string, forUser: string) {
  if (word && userId) return `${of} ${word} ${forUser} ${userMention(userId)}`;
  if (word) return `${of} ${word}`;
  return userId ? `${every} ${userMention(userId)}` : server;
}

function duration(ms: number, texts: (typeof TEXTS)[Language]) {
  const total = Math.ceil(ms / 1000);
  return total >= 60 ? texts.minutes(Math.floor(total / 60), total % 60) : texts.seconds(total);
}

/** The channel the command is run in, with the one of its thread, and the roles of the user. */
function placeOf(context: GuildContext, userId: string) {
  const { interaction } = context;
  const channel = interaction?.channel;
  const parentId = channel?.isThread() ? channel.parentId : undefined;
  const member = context.client?.guilds.cache.get(context.guildId)?.members.cache.get(userId);
  return {
    channelIds: [interaction?.channelId, parentId].filter((id): id is string => Boolean(id)),
    roleIds: [...(member?.roles.cache.keys() ?? [])],
  };
}

export default defineCommand<{ text: string; user?: string; language?: string }>({
  name: "check",
  description: "Tell what the bot would do with a message and why, without counting it",
  options: [
    { name: "text", description: "The message to check", required: true },
    { name: "user", description: "Who would say it, you if empty", type: "user" },
    languageOption,
  ],
  guild: true,
  run(context) {
    const data = Database.get(context.guildId);
    if (!data) return noGuildData;
    const language = readLanguage(context.options.language);
    if (!isLanguage(language)) return language;
    const texts = TEXTS[language];

    const userId = context.options.user || context.interaction?.user.id || "";
    const plan = planWords(data, { text: context.options.text, userId, ...placeOf(context, userId) });
    if (plan.words.length === 0) return texts.none;

    const lines = [userId ? texts.speaker(userMention(userId)) : texts.nobody];
    if (plan.exempt) return { title: texts.title, description: [...lines, texts.exempt].join("\n") };

    const showWord = ({ word, times, answered, cooldown, countLeft, answerLeft }: WordPlan) => {
      if (times === 0) return `**${word}**: ${texts.waiting(userMention(userId), duration(countLeft, texts))}`;
      const answer = answered
        ? texts.answered
        : texts.silent(texts.scope(cooldown.scope), duration(answerLeft, texts));
      return `**${word}**: ${texts.counted(times)}, ${answer}`;
    };
    lines.push(...plan.words.map(showWord));

    const said = plan.words.filter(({ answered }) => answered).map(({ word }) => word);
    if (said.length === 0) lines.push("", texts.quiet);
    else {
      const answer = planAnswer(data, said, userId);
      // The numbers are the ones of reply list
      const numbers = new Map(data.sentences.all().map(({ id }, index) => [id, index + 1]));
      const replies = answer.replies.map((reply) => `${numbers.get(reply.id)}. ${showReply(reply)}`).join(", ");
      lines.push(
        "",
        texts.chance(data.chances.of(said, userId)),
        replies ? texts.replies(replies) : answer.fallback ? texts.fallback(answer.fallback) : texts.tagOnly,
        texts.tagged(answer.tagged.map(userMention).join(" "), answer.author)
      );
    }
    return { title: texts.title, description: lines.join("\n").slice(0, 4000) };
  },
});

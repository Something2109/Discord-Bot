import { Navigate, useParams } from "react-router";
import type { WordsInfo } from "../../src/utils/web/types";
import { BindBar } from "./BindBar";
import { RankingTable } from "./RankingTable";
import { ReplyTable } from "./ReplyTable";
import { Result } from "./Result";
import { Tabs } from "./Tabs";
import { useCommand } from "./useCommand";
import { useTicked } from "./useTicked";
import { WordLimits } from "./WordLimits";
import { WordTable } from "./WordTable";

const BASE = "/discord/words";
const TABS = [
  { to: `${BASE}/ranking`, label: "Ranking" },
  { to: `${BASE}/words`, label: "Words" },
  { to: `${BASE}/replies`, label: "Replies" },
  { to: `${BASE}/limits`, label: "Limits" },
] as const;

type WordsProps = { data?: WordsInfo; images: string[] };

export function Words({ data, images }: WordsProps) {
  const { tab } = useParams();
  // The words and the replies share the ticks and the command, kept while changing tab
  const { result, setResult, busy, send } = useCommand();
  const words = useTicked(data?.words.map((item) => item.word) ?? []);
  const replies = useTicked(data?.replies.map((item) => item.id) ?? []);

  if (!TABS.some((item) => item.to === `${BASE}/${tab}`)) return <Navigate to={TABS[0].to} replace />;

  const page = () => {
    if (!data) return <p className="muted">Choose a server.</p>;
    switch (tab) {
      case "ranking":
        return <RankingTable rankings={data.rankings} />;
      case "limits":
        return <WordLimits cooldown={data.cooldown} exempt={data.exempt} exemptable={data.exemptable} />;
      case "words":
        return <WordTable words={data.words} busy={busy} isTicked={words.has} onTick={words.toggle} send={send} />;
      default:
        return (
          <ReplyTable
            replies={data.replies}
            images={images}
            busy={busy}
            isTicked={replies.has}
            onTick={replies.toggle}
            send={send}
          />
        );
    }
  };
  const binding = data && (tab === "words" || tab === "replies");

  return (
    <section>
      <h2>Word ranking</h2>
      <Tabs label="Parts of the word ranking" tabs={TABS} />
      {page()}
      {binding && (
        <BindBar
          words={words.list}
          replies={data.replies.flatMap((reply, i) => (replies.has(reply.id) ? [i + 1] : []))}
          busy={busy}
          send={send}
          onRefused={setResult}
        />
      )}
      {binding && <Result result={result} busy={busy} onCommand={send} />}
    </section>
  );
}

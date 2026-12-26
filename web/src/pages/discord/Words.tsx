import { useState } from "react";
import { Navigate, useParams } from "react-router";
import type { WordsInfo } from "../../../../src/utils/web/types";
import { BindModal } from "./BindModal";
import { ChooseServer } from "../../components/ChooseServer";
import { RankingTable } from "./RankingTable";
import { numberReplies } from "./replies";
import { ReplyTable } from "./ReplyTable";
import { Result } from "../../components/Result";
import { Tabs } from "../../components/Tabs";
import { useCommand } from "../../hooks/useCommand";
import { useTicked } from "../../hooks/useTicked";
import { pathOf } from "../../layout/pages";
import { WordLimits } from "./WordLimits";
import { WordTable } from "./WordTable";

const BASE = pathOf("words");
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
  const [binding, setBinding] = useState(false);
  const numbered = numberReplies(data?.replies ?? []);
  const ticked = numbered.filter((reply) => replies.has(reply.id));

  if (!TABS.some((item) => item.to === `${BASE}/${tab}`)) return <Navigate to={TABS[0].to} replace />;

  const page = () => {
    if (!data) return <ChooseServer what="tracked words" />;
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
            replies={numbered}
            images={images}
            busy={busy}
            isTicked={replies.has}
            onTick={replies.toggle}
            send={send}
          />
        );
    }
  };
  const ticks = data && (tab === "words" || tab === "replies");
  const shown = binding && !!ticks;
  const reply = <Result result={result} busy={busy} onCommand={send} />;

  return (
    <section>
      <div className="row">
        <h2 className="grow">Word ranking</h2>
        {ticks && (
          <button aria-haspopup="dialog" onClick={() => setBinding(true)}>
            Binding · {words.list.length} word{words.list.length === 1 ? "" : "s"} · {ticked.length} repl
            {ticked.length === 1 ? "y" : "ies"}
          </button>
        )}
      </div>
      <Tabs label="Parts of the word ranking" tabs={TABS} />
      <div className="flex min-w-0 flex-1 flex-col">{page()}</div>
      {ticks && !shown && reply}
      {ticks && (
        <BindModal
          open={shown}
          onClose={() => setBinding(false)}
          words={words.list}
          replies={ticked}
          busy={busy}
          send={send}
          onUntickWord={words.toggle}
          onUntickReply={replies.toggle}
          onRefused={setResult}
        >
          {shown && reply}
        </BindModal>
      )}
    </section>
  );
}

import type { WordsInfo } from "../../src/utils/web/types";
import { Ranking } from "./Ranking";
import { WordEditor } from "./WordEditor";
import { WordLimits } from "./WordLimits";

type WordsProps = { data?: WordsInfo; images: string[] };

export function Words({ data, images }: WordsProps) {
  return (
    <section>
      <h2>Word ranking</h2>
      {data ? (
        <>
          <Ranking rankings={data.rankings} />
          <WordEditor data={data} images={images} />
          <WordLimits cooldown={data.cooldown} exempt={data.exempt} exemptable={data.exemptable} />
        </>
      ) : (
        <p className="muted">Choose a server.</p>
      )}
    </section>
  );
}

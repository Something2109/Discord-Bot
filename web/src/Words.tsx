import type { WordsInfo } from "../../src/utils/web/types";
import { WordEditor } from "./WordEditor";

type WordsProps = { data?: WordsInfo; images: string[] };

export function Words({ data, images }: WordsProps) {
  return (
    <section>
      <h2>Word ranking</h2>
      {data ? <WordEditor data={data} images={images} /> : <p className="muted">Choose a server.</p>}
    </section>
  );
}

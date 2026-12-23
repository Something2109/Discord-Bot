import { useState } from "react";
import type { Period, Rankings } from "../../src/utils/web/types";

type RankingProps = { rankings: Rankings };

const PERIODS: [Period, string][] = [
  ["week", "This week"],
  ["month", "This month"],
  ["all", "All time"],
];

export function Ranking({ rankings }: RankingProps) {
  const [period, setPeriod] = useState<Period>("all");
  const users = rankings[period];

  return (
    <>
      <h3>Ranking</h3>
      <div className="row" role="group" aria-label="Period">
        {PERIODS.map(([value, label]) => (
          <button
            key={value}
            className={value === period ? "primary" : undefined}
            aria-pressed={value === period}
            onClick={() => setPeriod(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {users.length === 0 && <p className="muted">Nobody said a tracked word.</p>}
      <ol className="songs">
        {users.map((user, i) => (
          <li key={user.id}>
            <span className="number muted">{i + 1}</span>
            <span className="title">{user.name}</span>
            <span>{user.count}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

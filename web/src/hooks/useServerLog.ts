import { useEffect, useState } from "react";
import type { LogLine } from "../../../src/utils/web/types";
import { usePanel } from "../api/panelContext";

const LIMIT = 500;

/** The lines of the server log, asked for again every 2 seconds. */
export function useServerLog() {
  const { log } = usePanel();
  const [lines, setLines] = useState<LogLine[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    let after = 0;
    let loading = false;
    let stopped = false;

    const load = async () => {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const chunk = await log(after);
        if (stopped) return;
        // A smaller id means the bot restarted, its lines replace the old ones
        const restarted = chunk.last < after;
        after = chunk.last;
        setLines((old) => [...(restarted ? [] : old ?? []), ...chunk.lines].slice(-LIMIT));
        setError("");
      } catch (failure) {
        if (!stopped) setError((failure as Error).message);
      } finally {
        loading = false;
      }
    };

    load();
    const timer = setInterval(load, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [log]);

  return { lines, error };
}

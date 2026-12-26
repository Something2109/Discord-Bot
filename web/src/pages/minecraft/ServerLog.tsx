import { useLayoutEffect, useRef } from "react";
import { ErrorText } from "../../components/ErrorText";
import { useServerLog } from "../../hooks/useServerLog";

export function ServerLog() {
  const { lines, error } = useServerLog();
  const box = useRef<HTMLPreElement>(null);
  // Follow the newest line, unless the reader scrolled up
  const follow = useRef(true);

  useLayoutEffect(() => {
    if (follow.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lines]);

  const scrolled = () => {
    const { scrollTop, scrollHeight, clientHeight } = box.current!;
    follow.current = scrollHeight - scrollTop - clientHeight < 8;
  };

  return (
    <>
      {error && <ErrorText>Cannot load the log: {error}</ErrorText>}
      {!lines && !error && <p className="muted">Loading the log</p>}
      {lines?.length === 0 && <p className="muted">The server has not printed anything since the bot started.</p>}
      {!!lines?.length && (
        <pre ref={box} onScroll={scrolled} tabIndex={0} aria-label="Server log">
          {lines.map((line) => line.text).join("\n")}
        </pre>
      )}
    </>
  );
}

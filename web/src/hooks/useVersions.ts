import { useEffect, useState } from "react";
import type { VersionList } from "../../../src/utils/web/types";
import { usePanel } from "../api/panelContext";

/**
 * The versions of the server, asked for again when the key changes, like once a version is downloaded.
 */
export function useVersions(key: string) {
  const { versions } = usePanel();
  const [list, setList] = useState<VersionList>();
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    versions()
      .then((next) => {
        if (stopped) return;
        setList(next);
        setError("");
      })
      .catch((failure: Error) => !stopped && setError(failure.message));
    return () => {
      stopped = true;
    };
  }, [versions, key]);

  return { list, error };
}

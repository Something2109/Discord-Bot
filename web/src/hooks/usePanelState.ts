import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PanelState } from "../../../src/utils/web/types";
import {
  createRequest,
  fetchImage,
  fetchLog,
  fetchState,
  fetchVersions,
  RequestError,
  sendCommand,
  uploadImage,
} from "../api/api";
import type { Panel } from "../api/panelContext";

/** What this browser keeps between visits. */
const STORED = { token: "panel-token", guild: "panel-guild" } as const;
const stored = (key: keyof typeof STORED) => localStorage.getItem(STORED[key]) ?? "";

/** Who is signed in, the chosen server, and the state of the bot, asked for again every 5 seconds. */
export function usePanelState() {
  const [token, setToken] = useState(() => stored("token"));
  const [guild, setGuild] = useState(() => stored("guild"));
  const [state, setState] = useState<PanelState>();
  const [refused, setRefused] = useState("");
  const [loadError, setLoadError] = useState("");
  // What is asked last, as an older answer may come after it
  const shown = useRef(guild);
  const asked = useRef(0);
  useLayoutEffect(() => {
    shown.current = guild;
  }, [guild]);

  const request = useMemo(
    () =>
      createRequest(token, (message) => {
        setState(undefined);
        setToken("");
        setRefused(message);
      }),
    [token]
  );

  const refresh = useCallback(async () => {
    // A command sent before the server changed ends with the refresh of the old one
    if (shown.current !== guild) return;
    const turn = ++asked.current;
    const late = () => shown.current !== guild || asked.current !== turn;
    try {
      const next = await fetchState(request, guild);
      if (late()) return;
      setState(next);
      setLoadError("");
      // Back to the saved server, once the bot is in it again or connected to Discord
      const saved = stored("guild");
      if (!guild && next.guilds.some((item) => item.id === saved)) setGuild(saved);
    } catch (failure) {
      if (late()) return;
      // The bot is not in the server: without it, the others can be chosen
      if (guild && failure instanceof RequestError && failure.status === 404) return setGuild("");
      // The last state stays shown, with why it is not updated
      setLoadError((failure as Error).message);
    }
  }, [request, guild]);

  useEffect(() => {
    if (!token) return;
    const load = () => !document.hidden && refresh();
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [token, refresh]);

  // Kept apart so the images are not fetched again when the server changes
  const reads = useMemo(
    () => ({
      image: (name: string) => fetchImage(request, name),
      log: (after: number) => fetchLog(request, after),
      versions: () => fetchVersions(request),
    }),
    [request]
  );

  const panel: Panel = useMemo(
    () => ({
      ...reads,
      async run(line, args) {
        const result = await sendCommand(request, line, args, guild);
        await refresh();
        return result;
      },
      async upload(file) {
        const result = await uploadImage(request, file);
        await refresh();
        return result;
      },
    }),
    [reads, request, guild, refresh]
  );

  const signIn = (value: string) => {
    localStorage.setItem(STORED.token, value);
    setRefused("");
    setToken(value);
  };
  const signOut = () => {
    localStorage.removeItem(STORED.token);
    setState(undefined);
    setToken("");
  };
  const chooseGuild = (id: string) => {
    localStorage.setItem(STORED.guild, id);
    setGuild(id);
  };

  return { signedIn: !!token, refused, guild, state, loadError, panel, signIn, signOut, chooseGuild };
}

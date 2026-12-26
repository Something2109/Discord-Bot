import type { LogChunk, PanelResult, PanelState, VersionList } from "../../../src/utils/web/types";

/** A call of the panel API with the token in a header, never in the address. */
export type Request = (path: string, init?: RequestInit) => Promise<Response>;

/** Why the bot refused a request, with the status of its answer. */
export class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function createRequest(token: string, onRefused: (message: string) => void): Request {
  return async (path, init = {}) => {
    const response = await fetch("/api/" + path, {
      ...init,
      headers: { authorization: "Bearer " + token, ...init.headers },
    });
    if (response.ok) return response;

    const data = await response.json().catch(() => ({}));
    const message = data.error || response.statusText || `Request failed (${response.status})`;
    if (response.status === 401 || response.status === 429) onRefused(message);
    throw new RequestError(message, response.status);
  };
}

export async function fetchState(request: Request, guild: string): Promise<PanelState> {
  const query = guild ? "?guild=" + encodeURIComponent(guild) : "";
  return (await request("state" + query)).json();
}

export async function sendCommand(
  request: Request,
  line: string,
  args: string[],
  guild: string
): Promise<PanelResult> {
  const response = await request("command", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ line, args, guild: guild || undefined }),
  });
  return (await response.json()).result;
}

export async function uploadImage(request: Request, file: File): Promise<string> {
  const response = await request("images?name=" + encodeURIComponent(file.name), {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: file,
  });
  return (await response.json()).result;
}

export async function fetchImage(request: Request, name: string): Promise<Blob> {
  return (await request("images/" + encodeURIComponent(name))).blob();
}

export async function fetchVersions(request: Request): Promise<VersionList> {
  return (await request("versions")).json();
}

export async function fetchLog(request: Request, after: number): Promise<LogChunk> {
  return (await request("log?after=" + after)).json();
}

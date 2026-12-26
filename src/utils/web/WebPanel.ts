import crypto from "node:crypto";
import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import { Result } from "../command/Command";
import { hideSecrets } from "../command/hideSecrets";
import type { LogChunk, VersionList } from "./types";
import { ImageStore } from "../images/ImageStore";

type PanelOptions = {
  token: string;
  /** The state shown on the page, for the chosen guild if any. */
  state: (guildId?: string) => Promise<unknown>;
  /** Run a command line of the web surface. */
  run: (line: string, guildId?: string, args?: string[]) => Promise<Result>;
  /** The server log lines after an id. */
  log: (after: number) => LogChunk;
  /** The versions of the Minecraft server, apart from the state as they may need Mojang. */
  versions: () => Promise<VersionList>;
  /** The images to show and upload. */
  images: ImageStore;
  /** True if the bot is in this guild. */
  knowsGuild: (guildId: string) => boolean;
  /** Told each command run, with the address of who ran it. */
  audit?: (message: string) => void;
  /** Told the errors kept from the page, since they may show the folders of the computer. */
  fail?: (error: unknown) => void;
};

/** Wrong tokens allowed from one address before it waits. */
const MAX_FAILURES = 5;
const LOCK_TIME = 60_000;

/**
 * Loopback, private ranges, link-local and the 100.64.0.0/10 range of Tailscale.
 */
function isLocalAddress(address = "") {
  const ip = address.replace(/^::ffff:/, "");
  if (ip === "::1" || /^f[cd]|^fe80:/i.test(ip)) return true;
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 127 ||
    a === 10 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

function sameToken(given: string, token: string) {
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(token).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * A control panel for the local network, running the commands of the bot
 * as its owner, behind a token.
 */
function createWebPanel({ token, state, run, log, versions, images, knowsGuild, audit, fail }: PanelOptions) {
  const app = express();
  app.disable("x-powered-by");
  const failures = new Map<string, { count: number; until: number }>();

  // The socket address, not a header anyone can set
  app.use((req, res, next) => {
    if (!isLocalAddress(req.socket.remoteAddress)) {
      res.status(403).send("Only open to the local network");
      return;
    }
    res.set({
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src https://cdn.discordapp.com https://i.ytimg.com blob:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
    });
    next();
  });

  // The React app, built by "npm run compile"
  const page = path.join(__dirname, "public");
  app.use(express.static(page, { cacheControl: false }));

  const api = express.Router();
  api.use((req: Request, res: Response, next: NextFunction) => {
    const ip = req.socket.remoteAddress ?? "";
    const failure = failures.get(ip);
    if (failure && failure.count >= MAX_FAILURES && Date.now() < failure.until) {
      res.status(429).json({ error: "Too many wrong tokens, wait a minute" });
      return;
    }
    // The token only travels in a header: another site cannot send it
    const given = req.get("authorization")?.replace(/^Bearer /, "") ?? "";
    if (sameToken(given, token)) {
      failures.delete(ip);
      return next();
    }
    const count = (failure && Date.now() < failure.until ? failure.count : 0) + 1;
    failures.set(ip, { count, until: Date.now() + LOCK_TIME });
    res.status(401).json({ error: "Wrong token" });
  });
  api.use(express.json({ limit: "4kb" }));

  /** The guild of the request, refused if the bot is not in it. */
  const guildOf = (value: unknown) =>
    typeof value === "string" && value ? value : undefined;

  api.get("/state", async (req, res, next) => {
    const guildId = guildOf(req.query.guild);
    if (guildId && !knowsGuild(guildId)) {
      res.status(404).json({ error: "The bot is not in this server" });
      return;
    }
    try {
      res.json(await state(guildId));
    } catch (error) {
      next(error);
    }
  });

  api.get("/log", (req, res) => {
    res.json(log(Number(req.query.after) || 0));
  });

  api.get("/versions", async (_req, res, next) => {
    try {
      res.json(await versions());
    } catch (error) {
      next(error);
    }
  });

  api.post("/command", async (req, res, next) => {
    const line = req.body?.line;
    const guildId = guildOf(req.body?.guild);
    const args: unknown = req.body?.args ?? [];
    if (typeof line !== "string" || !line.trim() || line.length > 300) {
      res.status(400).json({ error: "No command given" });
      return;
    }
    if (
      !Array.isArray(args) ||
      args.length > 5 ||
      args.some((arg) => typeof arg !== "string" || arg.length > 300)
    ) {
      res.status(400).json({ error: "Bad command values" });
      return;
    }
    if (guildId && !knowsGuild(guildId)) {
      res.status(404).json({ error: "The bot is not in this server" });
      return;
    }
    const shown = hideSecrets(line, args);
    const given = args.length ? ` with ${JSON.stringify(shown.args)}` : "";
    audit?.(`${req.socket.remoteAddress} ran "${shown.line}"${given}${guildId ? ` in ${guildId}` : ""}`);
    try {
      res.json({ result: await run(line, guildId, args) });
    } catch (error) {
      next(error);
    }
  });

  api.get("/images/:name", (req, res) => {
    const file = images.path(String(req.params.name));
    if (file) res.sendFile(file, { dotfiles: "allow" });
    else res.status(404).json({ error: "No image of that name" });
  });

  api.post(
    "/images",
    express.raw({ type: "application/octet-stream", limit: "8mb" }),
    (req, res) => {
      const name = String(req.query.name ?? "");
      const error = Buffer.isBuffer(req.body) ? images.add(name, req.body) : "No image given";
      if (error) {
        res.status(400).json({ error });
        return;
      }
      audit?.(`${req.socket.remoteAddress} uploaded the image ${name}`);
      res.json({ result: `Added the image ${name}` });
    }
  );

  app.use("/api", api);
  // Each page of the app has its own address, which reloads to the same app
  app.get(/^\/(?!api(\/|$))/, (_req, res) => res.sendFile(path.join(page, "index.html"), { dotfiles: "allow" }));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // A bad request, like a body too large, is the fault of the page and says nothing of the computer
    const status = (error as { status?: unknown })?.status;
    if (typeof status === "number" && status >= 400 && status < 500) {
      res.status(status).json({ error: error instanceof Error ? error.message : "Bad request" });
      return;
    }
    fail?.(error);
    res.status(500).json({ error: "The command failed, see the log of the bot" });
  });
  return app;
}

export { createWebPanel, isLocalAddress };

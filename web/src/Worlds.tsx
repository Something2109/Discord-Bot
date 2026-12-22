import type { GuildInfo, WorldInfo } from "../../src/utils/web/types";
import { Result } from "./Result";
import { useCommand } from "./useCommand";
import { WorldRow } from "./WorldRow";

type WorldsProps = {
  worlds: WorldInfo[];
  guilds: GuildInfo[];
  guild: string;
  serverRunning: boolean;
};

export function Worlds({ worlds, guilds, guild, serverRunning }: WorldsProps) {
  const { result, busy, send } = useCommand();

  return (
    <section>
      <h2>Worlds</h2>
      <p className="muted">
        Worlds are created and deleted from the bot console.
        {!guild && " Choose a server to change which worlds it can start."}
      </p>
      {worlds.length === 0 && <p className="muted">No world.</p>}
      <ul className="cards">
        {worlds.map((world) => (
          <WorldRow
            // Drawn again when the world changed on the bot
            key={`${world.folder}/${world.name}/${world.description}`}
            world={world}
            guilds={guilds}
            guild={guild}
            serverRunning={serverRunning}
            busy={busy}
            send={send}
          />
        ))}
      </ul>
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}

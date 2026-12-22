import type { GuildInfo } from "../../src/utils/web/types";

type DiscordProps = { guilds: GuildInfo[] };

export function Discord({ guilds }: DiscordProps) {
  return (
    <section>
      <h2>Discord</h2>
      {guilds.length === 0 && <p className="muted">The bot is in no server.</p>}
      {guilds.map((guild) => (
        <div key={guild.id}>
          <p>
            <span className="guild">
              {guild.icon && <img src={guild.icon} alt="" />}
              <strong>{guild.name}</strong>
              <span className="muted">{guild.memberCount} members</span>
            </span>
          </p>
          {guild.voice.length ? (
            <ul>
              {guild.voice.map((channel) => (
                <li key={channel.id}>
                  🔊 {channel.name}: {channel.members.join(", ")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nobody in voice</p>
          )}
        </div>
      ))}
    </section>
  );
}

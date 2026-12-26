import type { GuildInfo } from "../../../../src/utils/web/types";
import { DataTable } from "../../components/DataTable";
import { columnsOf } from "../../components/table";

type DiscordProps = { guilds: GuildInfo[] };

const column = columnsOf<GuildInfo>();
const columns = [
  column.accessor("name", {
    header: "Server",
    enableSorting: true,
    cell: ({ row: { original } }) => (
      <span className="guild">
        {original.icon && <img src={original.icon} alt="" />}
        <strong>{original.name}</strong>
      </span>
    ),
  }),
  column.accessor("memberCount", { header: "Members", enableSorting: true, meta: { align: "right" } }),
  column.display({
    id: "voice",
    header: "In voice",
    cell: ({ row: { original } }) =>
      original.voice.length ? (
        <ul className="m-0 list-none p-0 text-sm">
          {original.voice.map((channel) => (
            <li key={channel.id}>
              🔊 {channel.name}: <span className="muted">{channel.members.join(", ")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="muted">Nobody</span>
      ),
  }),
];

export function Discord({ guilds }: DiscordProps) {
  return (
    <section>
      <h2>Discord servers</h2>
      <DataTable
        label="Discord servers"
        data={guilds}
        columns={columns}
        rowId={(guild) => guild.id}
        empty="The bot is in no server."
      />
    </section>
  );
}

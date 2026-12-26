import type { SettingInfo } from "../../src/utils/web/types";
import { DataTable } from "./DataTable";
import { Result } from "./Result";
import { SettingValue } from "./SettingValue";
import { columnsOf } from "./table";
import { useCommand } from "./useCommand";

type SettingsProps = { settings: SettingInfo[] };

const SOURCES: Record<SettingInfo["source"], string> = { default: "Default", env: ".env", set: "Set here" };
const column = columnsOf<SettingInfo>();

const sourceText = ({ live, consoleOnly, source }: SettingInfo) => {
  if (!live) return "Only in .env";
  return consoleOnly ? "Only in the console" : SOURCES[source];
};

export function Settings({ settings }: SettingsProps) {
  const { result, busy, send } = useCommand();
  // The bot token and the panel itself are not settings of the server
  const minecraft = settings.filter((setting) => setting.name.startsWith("mc."));

  const columns = [
    column.accessor("name", {
      header: "Setting",
      cell: ({ row: { original } }) => (
        <div>
          <span className="font-mono text-sm">{original.name}</span>
          <div className="muted text-sm">{original.description}</div>
        </div>
      ),
    }),
    column.display({
      id: "value",
      header: "Value",
      cell: ({ row: { original } }) => (
        // Drawn again when the value changed on the bot
        <SettingValue key={original.value} setting={original} busy={busy} send={send} />
      ),
    }),
    column.accessor("source", {
      header: "From",
      cell: ({ row: { original } }) => (
        <span className="muted text-sm whitespace-nowrap">{sourceText(original)}</span>
      ),
    }),
  ];

  return (
    <section>
      <h2>Server settings</h2>
      <DataTable
        label="server settings"
        data={minecraft}
        columns={columns}
        rowId={(setting) => setting.name}
        empty="No setting of the server."
        searchText={(setting) => `${setting.name} ${setting.description}`}
      />
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}

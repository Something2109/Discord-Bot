import type { SettingInfo } from "../../src/utils/web/types";
import { Result } from "./Result";
import { SettingRow } from "./SettingRow";
import { useCommand } from "./useCommand";

type SettingsProps = { settings: SettingInfo[] };

export function Settings({ settings }: SettingsProps) {
  const { result, busy, send } = useCommand();
  // The bot token and the panel itself are not settings of the server
  const minecraft = settings.filter((setting) => setting.name.startsWith("mc."));

  return (
    <section>
      <h2>Server settings</h2>
      <table>
        <tbody>
          {minecraft.map((setting) => (
            // Drawn again when the value changed on the bot
            <SettingRow key={setting.name + "/" + setting.value} setting={setting} busy={busy} send={send} />
          ))}
        </tbody>
      </table>
      <Result result={result} busy={busy} onCommand={send} />
    </section>
  );
}

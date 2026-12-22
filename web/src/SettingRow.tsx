import { FormEvent, useState } from "react";
import type { SettingInfo } from "../../src/utils/web/types";
import { COMMANDS } from "./commands";
import type { Send } from "./useCommand";

type SettingRowProps = { setting: SettingInfo; busy: boolean; send: Send };

export function SettingRow({ setting, busy, send }: SettingRowProps) {
  const [value, setValue] = useState(setting.value === "not set" ? "" : setting.value);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) send(COMMANDS.config.set, setting.name, value.trim());
  };

  return (
    <tr>
      <td>
        {setting.name}
        <div className="muted">{setting.description}</div>
      </td>
      <td>
        {setting.live ? (
          <form className="row" onSubmit={save}>
            <input aria-label={setting.name} value={value} disabled={busy} onChange={(e) => setValue(e.target.value)} />
            <button disabled={busy}>Save</button>
            {setting.source === "set" && (
              <button type="button" disabled={busy} onClick={() => send(COMMANDS.config.reset, setting.name)}>
                Reset
              </button>
            )}
          </form>
        ) : (
          setting.value
        )}
      </td>
      <td className="muted">{setting.live ? setting.source : "Only in .env"}</td>
    </tr>
  );
}

import { FormEvent, useState } from "react";
import type { SettingInfo } from "../../../../src/utils/web/types";
import { COMMANDS } from "../../api/commands";
import type { Send } from "../../hooks/useCommand";

type SettingValueProps = { setting: SettingInfo; busy: boolean; send: Send };

export function SettingValue({ setting, busy, send }: SettingValueProps) {
  const [value, setValue] = useState(setting.value === "not set" ? "" : setting.value);
  if (!setting.live || setting.consoleOnly) return <span className="font-mono text-sm">{setting.value}</span>;

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) send(COMMANDS.config.set, setting.name, value.trim());
  };

  return (
    <form className="row" onSubmit={save}>
      <input
        className="w-40"
        aria-label={setting.name}
        value={value}
        disabled={busy}
        onChange={(e) => setValue(e.target.value)}
      />
      <button disabled={busy || value.trim() === setting.value}>Save</button>
      {setting.source === "set" && (
        <button type="button" disabled={busy} onClick={() => send(COMMANDS.config.reset, setting.name)}>
          Reset
        </button>
      )}
    </form>
  );
}

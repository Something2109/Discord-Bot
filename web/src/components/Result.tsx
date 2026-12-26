import type { Button, PanelResult } from "../../../src/utils/web/types";
import { Field } from "./Field";
import { Select } from "./Select";

const quote = (value: string) => (/[\s']/.test(value) ? JSON.stringify(value) : value);

type ResultProps = {
  result?: PanelResult;
  busy: boolean;
  onCommand: (line: string) => void;
};

/** The reply of a command, like on Discord: text, fields, buttons and menu. */
export function Result({ result, busy, onCommand }: ResultProps) {
  if (result === undefined) return null;
  if (typeof result === "string") return <p role="status">{result || "Done"}</p>;

  const { description, fields, buttons, select } = result;
  const press = ({ command, label, style }: Button) => {
    if (style === "danger" && !confirm(label + "?")) return;
    onCommand(command);
  };
  return (
    <>
      <p role="status">{description}</p>
      {!!fields?.length && (
        <dl className="fields">
          {fields.map((field, i) => (
            <Field key={i} {...field} />
          ))}
        </dl>
      )}
      <div className="row">
        {!!select?.choices.length && (
          <Select
            label={select.placeholder}
            none={select.placeholder}
            options={select.choices.map(({ name, value }) => ({ value, label: name }))}
            value=""
            disabled={busy}
            onChange={(value) => onCommand(select.command + " " + quote(value))}
          />
        )}
        {buttons?.map((button, i) => (
          <button
            key={i}
            className={button.style}
            disabled={busy || button.disabled}
            onClick={() => press(button)}
          >
            {button.label}
          </button>
        ))}
      </div>
    </>
  );
}

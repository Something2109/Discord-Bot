import type { Button, PanelResult } from "../../src/utils/web/types";
import { Field } from "./Field";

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
          <select
            aria-label={select.placeholder}
            value=""
            disabled={busy}
            onChange={(e) => onCommand(select.command + " " + quote(e.target.value))}
          >
            <option value="">{select.placeholder}</option>
            {select.choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.name}
              </option>
            ))}
          </select>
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

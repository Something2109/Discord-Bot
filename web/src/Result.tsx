import type { PanelResult } from "../../src/utils/web/types";

const quote = (value: string) => (/\s/.test(value) ? JSON.stringify(value) : value);

/** The reply of a command, like on Discord: text, fields, buttons and menu. */
export function Result({
  result,
  busy,
  onCommand,
}: {
  result?: PanelResult;
  busy?: boolean;
  onCommand: (line: string) => void;
}) {
  if (result === undefined) return null;
  if (typeof result === "string") return <p>{result || "Done"}</p>;

  const { description, fields, buttons, select } = result;
  return (
    <>
      <p>{description}</p>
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
            onClick={() => onCommand(button.command)}
          >
            {button.label}
          </button>
        ))}
      </div>
    </>
  );
}

export function Field({ name, value }: { name: string; value: string }) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </>
  );
}

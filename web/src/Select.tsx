type SelectProps = {
  /** Read by screen readers. */
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  /** The first choice, of no value. */
  none?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  title?: string;
  onChange: (value: string) => void;
};

export function Select({ label, options, none, onChange, ...rest }: SelectProps) {
  return (
    <select aria-label={label} onChange={(e) => onChange(e.target.value)} {...rest}>
      {none !== undefined && <option value="">{none}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

type FieldProps = { name: string; value: string };

export function Field({ name, value }: FieldProps) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </>
  );
}

type ImageSelectProps = {
  images: string[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

export function ImageSelect({ images, value, disabled, onChange }: ImageSelectProps) {
  return (
    <select aria-label="Image" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">No image</option>
      {images.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </select>
  );
}

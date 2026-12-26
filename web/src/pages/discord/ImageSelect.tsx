import { Select } from "../../components/Select";

type ImageSelectProps = {
  images: string[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
};

export function ImageSelect({ images, ...rest }: ImageSelectProps) {
  const options = images.map((name) => ({ value: name, label: name }));
  return <Select label="Image" none="No image" options={options} {...rest} />;
}

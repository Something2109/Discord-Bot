import { useState } from "react";

/** The ticked items of a list, forgetting what is gone. */
export function useTicked<T>(all: T[]) {
  const [ticked, setTicked] = useState<T[]>([]);
  const list = ticked.filter((item) => all.includes(item));
  const toggle = (item: T) =>
    setTicked((old) => (old.includes(item) ? old.filter((other) => other !== item) : [...old, item]));

  return { list, has: (item: T) => ticked.includes(item), toggle };
}

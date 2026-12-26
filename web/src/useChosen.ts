import { useState } from "react";

/** The chosen item of a list: the first one until another is chosen, or once the chosen one is gone. */
export function useChosen<T extends { id: string }>(items: T[], first: T | undefined = items[0]) {
  const [id, choose] = useState("");
  const chosen: T | undefined = items.find((item) => item.id === id) ?? first;
  return [chosen, choose] as const;
}

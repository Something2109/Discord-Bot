import { createContext, useContext } from "react";
import type { PanelResult } from "../../src/utils/web/types";

export type Panel = {
  /** Run a command of the bot for the chosen server, then load the state again. */
  run: (line: string, args: string[]) => Promise<PanelResult>;
  /** Add an image to the bot, then load the state again. */
  upload: (file: File) => Promise<string>;
  image: (name: string) => Promise<Blob>;
};

export const PanelContext = createContext<Panel>(null!);
export const usePanel = () => useContext(PanelContext);

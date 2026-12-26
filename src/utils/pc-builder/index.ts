import { config } from "../Config";
import { PcBuilder } from "./PcBuilder";

/** The PC Builder the bot is connected to. */
export const pcBuilder = new PcBuilder(() => config.get("pc.api") as string | undefined);

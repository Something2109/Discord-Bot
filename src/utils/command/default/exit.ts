import { defineCommand } from "../Command";
import ConsoleLineInterface from "../../logging/Console";

export default defineCommand({
  name: "exit",
  description: "Exit the command line and terminate the bot",
  surfaces: ["cli"],
  run() {
    setTimeout(() => ConsoleLineInterface.exit(), 1000);
    return "Exiting the program";
  },
});

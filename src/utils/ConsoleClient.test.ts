import assert from "node:assert/strict";
import { CommandRegistry } from "./command/Registry";
import { ConsoleClient } from "./ConsoleClient";

describe("ConsoleClient", () => {
  it("logs the lines, without the value of a secret setting", () => {
    const get = CommandRegistry.get;
    CommandRegistry.get = () => undefined;
    try {
      const console = new ConsoleClient({} as never);
      const logged: string[] = [];
      Object.assign(console.logger, { log: (line: string) => logged.push(line), print: () => {} });
      const log = (line: string) => {
        console.execute(line);
        return logged.pop()!;
      };

      assert.match(log("config set mc.timeout 10"), /"config set mc\.timeout 10"/);
      assert.match(log("music add my secret song"), /my secret song/);
      for (const line of [
        "config set web.token hunter2-hunter2",
        'config  set "token" "hunter2 hunter2"',
        // Typed wrong, it may still be the token
        "config set webtoken hunter2",
        "config set WEB_TOKEN=hunter2",
      ]) {
        const shown = log(line);
        assert.doesNotMatch(shown, /hunter2/, line);
        assert.match(shown, /config set .*\(hidden\)/, line);
      }
    } finally {
      CommandRegistry.get = get;
    }
  });
});

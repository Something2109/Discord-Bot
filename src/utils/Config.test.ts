import assert from "node:assert/strict";
import { Config, SettingStore } from "./Config";

const BOT_ID = "123456789012345678";
const TOKEN = `${Buffer.from(BOT_ID).toString("base64")}.abc.def`;

function memoryStore(): SettingStore & { rows: Map<string, string> } {
  const rows = new Map<string, string>();
  return {
    rows,
    get: (name) => rows.get(name),
    set: (name, value) => void rows.set(name, value),
    delete: (name) => void rows.delete(name),
  };
}

describe("Config", () => {
  it("stops on a missing or bad token and warns about the other bad values", () => {
    assert.match(new Config({}).check().errors.join(), /TOKEN is missing/);
    assert.match(new Config({ TOKEN: "nope" }).check().errors.join(), /TOKEN is not a bot token/);

    const { errors, warnings } = new Config({
      TOKEN,
      MC_MAX_MEMORY: "lots",
      MC_TIMEOUT: "-1",
      WEB_TOKEN: "short",
    }).check();
    assert.deepEqual(errors, []);
    assert.match(warnings.join("\n"), /MC_MAX_MEMORY needs a size .*, using 4096/);
    assert.match(warnings.join("\n"), /MC_TIMEOUT needs a number of at least 0, using 5/);
    assert.match(warnings.join("\n"), /WEB_TOKEN needs at least 12 characters, using not set/);
  });

  it("warns when the start memory is more than the max", () => {
    const config = new Config({ TOKEN, MC_INIT_MEMORY: "8G", MC_MAX_MEMORY: "4096" });
    assert.match(config.check().warnings.join(), /8192 MB\) is more than the max memory \(4096 MB/);
  });

  it("reads the values with their types, the bot id and the old MC_PORT", () => {
    const config = new Config({
      TOKEN,
      MC_MAX_MEMORY: "6g",
      MC_GUI: "yes",
      MC_ADDRESS: "mc.example.com",
      MC_PORT: "25570",
    });
    assert.equal(config.get("mc.max_memory"), 6144);
    assert.equal(config.get("mc.gui"), true);
    assert.equal(config.get("mc.timeout"), 5);
    assert.equal(config.get("mc.address"), "mc.example.com:25570");
    assert.equal(config.applicationId, BOT_ID);
    assert.throws(() => config.get("nothing"), /no setting nothing/);
  });

  it("keeps a set value over .env until it is reset", () => {
    const config = new Config({ TOKEN, MC_TIMEOUT: "10" });
    config.store = memoryStore();

    assert.equal(config.set("mc.timeout", " 0 "), undefined);
    assert.equal(config.get("mc.timeout"), 0);
    assert.equal(config.list().find((item) => item.name === "mc.timeout")?.source, "set");

    assert.equal(config.reset("mc.timeout"), undefined);
    assert.equal(config.get("mc.timeout"), 10);
    assert.equal(config.list().find((item) => item.name === "mc.timeout")?.source, "env");
  });

  it("checks a reset like a set", () => {
    const config = new Config({ TOKEN, MC_INIT_MEMORY: "2G", MC_MAX_MEMORY: "4G", MC_JAVA: "java17" });
    config.store = memoryStore();
    config.set("mc.init_memory", "512");
    config.set("mc.max_memory", "1024");

    assert.match(config.reset("mc.init_memory")!, /more than the max memory/);
    assert.equal(config.get("mc.init_memory"), 512);
    config.set("mc.java", "java21");
    assert.match(config.reset("mc.java", "web")!, /only from the console/);
    assert.equal(config.get("mc.java"), "java21");
    assert.equal(config.reset("mc.java"), undefined);
  });

  it("refuses unknown, start only and bad values, and a memory that does not fit", () => {
    const config = new Config({ TOKEN });
    const store = memoryStore();
    config.store = store;

    assert.match(config.set("nothing", "1")!, /no setting nothing/);
    assert.match(config.set("mc.dir", "x")!, /change MC_DIR in .env and restart/);
    assert.match(config.set("mc.gui", "maybe")!, /needs true or false/);

    assert.equal(config.set("mc.max_memory", "3G"), undefined);
    assert.match(config.set("mc.init_memory", "4G")!, /more than the max memory/);
    assert.equal(store.rows.has("mc.init_memory"), false);
    assert.match(config.set("mc.max_memory", "1024")!, /more than the max memory/);
    assert.equal(config.get("mc.max_memory"), 3072);
  });

  it("lets only the console change the program the server runs", () => {
    const config = new Config({ TOKEN });
    config.store = memoryStore();

    assert.match(config.set("mc.java", "C:/evil.exe", "web")!, /only from the console/);
    assert.equal(config.get("mc.java"), "java");
    assert.equal(config.set("mc.timeout", "10", "web"), undefined);
    assert.equal(config.set("mc.java", "C:/jdk/bin/java.exe", "cli"), undefined);
    assert.equal(config.get("mc.java"), "C:/jdk/bin/java.exe");
  });

  it("takes only a full path for the copies of the backups, only from the console", () => {
    const config = new Config({ TOKEN });
    config.store = memoryStore();
    assert.equal(config.get("backup.dir"), undefined);
    assert.match(config.set("backup.dir", "copies")!, /needs a full path/);
    assert.match(config.set("backup.dir", process.cwd(), "web")!, /only from the console/);
    assert.equal(config.set("backup.dir", process.cwd()), undefined);
    assert.equal(config.get("backup.dir"), process.cwd());
  });

  it("takes only a web address for PC Builder, only from the console", () => {
    const config = new Config({ TOKEN });
    config.store = memoryStore();
    for (const bad of ["localhost:5000", "file:///C:/", "http://", "http://a b", "http://localhost/api?x=1"]) {
      assert.match(config.set("pc.api", bad)!, /needs an address/, bad);
    }
    assert.match(config.set("pc.api", "http://localhost:5000/api", "web")!, /only from the console/);
    assert.equal(config.set("pc.api", "http://localhost:5000/api"), undefined);
    assert.equal(config.get("pc.api"), "http://localhost:5000/api");
  });

  it("listens only on this computer when WEB_HOST is not set", () => {
    assert.equal(new Config({ TOKEN }).get("web.host"), "127.0.0.1");
  });

  it("ignores a saved value made bad, and hides the secrets", () => {
    const config = new Config({ TOKEN, WEB_TOKEN: "a long web password" });
    config.store = memoryStore();
    config.store.set("mc.timeout", "soon");

    assert.equal(config.get("mc.timeout"), 5);
    const shown = Object.fromEntries(config.list().map((item) => [item.name, item.value]));
    assert.equal(shown["token"], "(hidden)");
    assert.equal(shown["web.token"], "(hidden)");
    assert.equal(shown["mc.address"], "not set");
  });
});

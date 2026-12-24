import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Config } from "../Config";
import { ServerConfig } from "./ServerConfig";

const G1 = "111111111111111111";
const configFrom = (env: NodeJS.ProcessEnv) => new ServerConfig(new Config(env));

describe("ServerConfig", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "server-config-"));
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("puts the java options before -jar and the server options after", () => {
    const config = configFrom({
      MC_DIR: path.join(root, "server"),
      MC_WORLD_DIR: path.join(root, "worlds"),
      MC_INIT_MEMORY: "1024",
    });

    assert.deepEqual(config.arguments({ guildId: G1, folder: "survival" }, "/jars/1.30.jar"), [
      "-Xms1024M",
      "-Xmx4096M",
      "-Dstdout.encoding=UTF-8",
      "-Dstderr.encoding=UTF-8",
      `-DbundlerRepoDir=${path.join(root, "server")}`,
      "-jar",
      "/jars/1.30.jar",
      "--nogui",
      "--universe",
      path.join(root, "worlds", G1),
      "--world",
      "survival",
    ]);
  });

  it("refuses a guild folder that is not a guild id", () => {
    const config = configFrom({ MC_DIR: root });
    assert.equal(config.serverDir(G1), path.join(config.WorldPath, G1));
    assert.throws(() => config.serverDir(".."), /not a guild id/);
    assert.throws(() => config.serverDir(""), /not a guild id/);
  });

  it("uses absolute folders, so the server finds the worlds", () => {
    const config = configFrom({ MC_DIR: "relative/server" });
    assert.ok(path.isAbsolute(config.Directory));
    assert.ok(path.isAbsolute(config.WorldPath));
    assert.ok(path.isAbsolute(configFrom({ MC_DIR: "own/paper.jar" }).Jar.customJar!));
  });

  it("reads the settings and falls back on bad values", () => {
    const config = configFrom({
      MC_DIR: root,
      MC_GUI: "true",
      MC_MAX_MEMORY: "lots",
      MC_TIMEOUT: "0",
      MC_STOP_TIMEOUT: "-3",
      MC_JAVA: "C:/java21/bin/java.exe",
      MC_ADDRESS: "mc.example.com",
      MC_PORT: "25570",
    });

    const args = config.arguments({ guildId: G1, folder: "survival" }, "server.jar");
    assert.ok(!args.includes("--nogui"));
    assert.ok(args.includes("-Xmx4096M"));
    assert.equal(config.TimeoutTime, 0);
    assert.equal(config.StopTimeout, 60);
    assert.equal(config.Java, "C:/java21/bin/java.exe");
    assert.equal(config.Address, "mc.example.com:25570");
    assert.equal(configFrom({ MC_DIR: root }).Address, undefined);
  });

  it("reads and writes the properties of a guild, keeping the other lines", () => {
    const config = configFrom({ MC_DIR: root, MC_WORLD_DIR: path.join(root, "worlds") });
    fs.writeFileSync(path.join(root, "server.properties"), "level-name=old\n");
    const file = path.join(config.serverDir(G1), "server.properties");
    assert.equal(config.readProperty("motd", G1), undefined);

    fs.mkdirSync(config.serverDir(G1), { recursive: true });
    fs.writeFileSync(file, "motd=Hello\npvp=true\n");
    config.writeProperty("pvp", "false", G1);
    config.writeProperty("white-list", "true", G1);
    assert.equal(fs.readFileSync(file, "utf8"), "motd=Hello\npvp=false\nwhite-list=true\n");
    assert.equal(config.readProperty("pvp", G1), "false");
    // The shared file of the older bot is read, never written
    assert.equal(config.oldProperty("level-name"), "old");
    assert.equal(fs.readFileSync(path.join(root, "server.properties"), "utf8"), "level-name=old\n");
  });

  it("prepares the folder of the guild and accepts the EULA there", () => {
    const config = configFrom({
      MC_DIR: path.join(root, "server"),
      MC_WORLD_DIR: path.join(root, "worlds"),
    });

    config.prepare(G1);
    assert.ok(fs.existsSync(config.Directory));
    assert.equal(fs.readFileSync(path.join(root, "worlds", G1, "eula.txt"), "utf8"), "eula=true\n");
    assert.ok(!fs.existsSync(path.join(config.Directory, "eula.txt")));
  });
});

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Config } from "../Config";
import { ServerConfig } from "./ServerConfig";

const configFrom = (env: NodeJS.ProcessEnv) => new ServerConfig(new Config(env));

/**
 * Store a version in the folder of a server, so nothing is downloaded.
 */
function storeVersion(directory: string) {
  const folder = path.join(directory, "versions", "1.30");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "server.jar"), "jar");
  const sha1 = crypto.createHash("sha1").update("jar").digest("hex");
  fs.writeFileSync(path.join(folder, "version.json"), JSON.stringify({ version: "1.30", sha1 }));
  fs.writeFileSync(path.join(directory, "current-version"), "1.30");
}

describe("ServerConfig", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "server-config-"));
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it("puts the java options before -jar and the server options after", () => {
    const config = configFrom({
      MC_DIR: path.join(root, "server", "paper.jar"),
      MC_WORLD_DIR: path.join(root, "worlds"),
      MC_INIT_MEMORY: "1024",
    });

    assert.deepEqual(config.arguments("survival"), [
      "-Xms1024M",
      "-Xmx4096M",
      "-Dstdout.encoding=UTF-8",
      "-Dstderr.encoding=UTF-8",
      "-jar",
      path.join(root, "server", "paper.jar"),
      "--nogui",
      "--universe",
      path.join(root, "worlds"),
      "--world",
      "survival",
    ]);
  });

  it("explains that there is no jar to run", () => {
    const config = configFrom({ MC_DIR: root });
    assert.throws(() => config.arguments(), /no server jar, install a version/);
  });

  it("uses absolute folders, so the server finds the worlds", () => {
    const config = configFrom({ MC_DIR: "relative/server" });
    assert.ok(path.isAbsolute(config.Directory));
    assert.ok(path.isAbsolute(config.WorldPath));
    assert.ok(path.isAbsolute(configFrom({ MC_DIR: "own/paper.jar" }).Jar.file!));
  });

  it("reads the settings and falls back on bad values", () => {
    storeVersion(root);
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

    assert.ok(!config.arguments().includes("--nogui"));
    assert.ok(config.arguments().includes("-Xmx4096M"));
    assert.equal(config.TimeoutTime, 0);
    assert.equal(config.StopTimeout, 60);
    assert.equal(config.Java, "C:/java21/bin/java.exe");
    assert.equal(config.Address, "mc.example.com:25570");
    assert.equal(configFrom({ MC_DIR: root }).Address, undefined);
  });

  it("remembers the world in server.properties, keeping the other lines", () => {
    fs.writeFileSync(
      path.join(root, "server.properties"),
      "motd=Hello\nlevel-name=old\npvp=false\n"
    );
    const config = configFrom({ MC_DIR: root });
    assert.equal(config.world, "old");

    config.world = "survival";
    assert.equal(
      fs.readFileSync(path.join(root, "server.properties"), "utf8"),
      "motd=Hello\nlevel-name=survival\npvp=false\n"
    );
    assert.equal(configFrom({ MC_DIR: root }).world, "survival");
  });

  it("prepares the folders and accepts the EULA", async () => {
    const config = configFrom({
      MC_DIR: path.join(root, "server"),
      MC_WORLD_DIR: path.join(root, "worlds"),
    });
    fs.mkdirSync(config.Directory);
    storeVersion(config.Directory);

    await config.prepare();
    assert.ok(fs.existsSync(config.WorldPath));
    assert.equal(
      fs.readFileSync(path.join(config.Directory, "eula.txt"), "utf8"),
      "eula=true\n"
    );
  });
});

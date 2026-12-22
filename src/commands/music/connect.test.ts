import assert from "node:assert/strict";
import { MusicManager } from "../../utils/music/MusicManager";
import connect from "./connect";

describe("music connect", () => {
  const channels = new Map<string, any>([
    ["voice", { id: "voice", guildId: "g-connect", name: "Lounge", isVoiceBased: () => true }],
    ["text", { id: "text", guildId: "g-connect", name: "chat", isVoiceBased: () => false }],
    ["other", { id: "other", guildId: "g2", name: "Elsewhere", isVoiceBased: () => true }],
  ]);
  const run = (channel: string) =>
    connect.run({ guildId: "g-connect", options: { channel }, client: { channels: { cache: channels } } } as any);

  afterEach(() => MusicManager.destroy("g-connect"));

  it("is only for the web panel and the console", () => {
    assert.deepEqual(connect.surfaces, ["web", "cli"]);
  });

  it("joins a voice channel of the server", async () => {
    const joined: string[] = [];
    const { connection } = MusicManager.get("g-connect");
    connection.connect = (channel) => joined.push(channel!.id) > 0;

    assert.equal(await run("voice"), "Joined Lounge");
    assert.deepEqual(joined, ["voice"]);
  });

  it("refuses a text channel, an unknown one and one of another server", async () => {
    for (const id of ["text", "nothing", "other"]) {
      assert.equal(await run(id), "No voice channel of this server has this id");
    }
    assert.equal(MusicManager.find("g-connect"), undefined);
  });
});

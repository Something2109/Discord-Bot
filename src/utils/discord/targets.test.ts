import assert from "node:assert/strict";
import { ChannelType, Client, Collection } from "discord.js";
import { findTarget, guildTargets, nameTargets } from "./targets";

describe("targets", () => {
  const guild = {
    id: "1",
    channels: {
      cache: new Collection<string, unknown>([
        ["11", { id: "11", name: "general", type: ChannelType.GuildText }],
        ["12", { id: "12", name: "Games", type: ChannelType.GuildCategory }],
        ["13", { id: "13", name: "a thread", type: ChannelType.PublicThread }],
        ["14", { id: "14", name: "Lounge", type: ChannelType.GuildVoice }],
        ["15", { id: "15", name: "lounge", type: ChannelType.GuildText }],
      ]),
    },
    roles: {
      cache: new Collection<string, unknown>([
        ["1", { id: "1", name: "@everyone" }],
        ["21", { id: "21", name: "Game Mod" }],
      ]),
    },
  };
  const client = { guilds: { cache: new Collection([["1", guild]]) } } as unknown as Client;
  const targets = guildTargets(client, "1");
  const id = (text: string) => {
    const found = findTarget(text, targets);
    return typeof found === "string" ? found : `${found.kind} ${found.id}`;
  };

  it("lists the channels and roles, not the categories, threads and everyone", () => {
    assert.deepEqual(targets.map((item) => item.id), ["11", "14", "15", "21"]);
    assert.deepEqual(guildTargets(client, "2"), []);
    assert.deepEqual(guildTargets(undefined, "1"), []);
  });

  it("finds one by mention, id or name", () => {
    assert.equal(id("<#11>"), "channel 11");
    assert.equal(id("<@&21>"), "role 21");
    assert.equal(id("21"), "role 21");
    assert.equal(id("#General"), "channel 11");
    assert.equal(id(" @game mod "), "role 21");
    assert.equal(id("general"), "channel 11");
  });

  it("says why none is found", () => {
    assert.equal(id("@general"), "There is no channel or role @general in this server");
    assert.equal(id("<#21>"), "There is no channel or role <#21> in this server");
    assert.equal(id("lounge"), "Several are named lounge, give the id: #Lounge 14, #lounge 15");
  });

  it("names what is saved, also once deleted", () => {
    assert.deepEqual(nameTargets([{ kind: "role", id: "21" }, { kind: "channel", id: "99" }], targets), [
      { kind: "role", id: "21", name: "@Game Mod" },
      { kind: "channel", id: "99", name: "deleted channel 99", deleted: true },
    ]);
  });
});

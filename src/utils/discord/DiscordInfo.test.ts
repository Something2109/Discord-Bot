import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { ChannelType, Client, Collection, Events } from "discord.js";
import { DiscordInfo } from "./DiscordInfo";

describe("DiscordInfo", () => {
  /** A client with only the caches the snapshot reads. */
  function fakeClient() {
    const client = new EventEmitter() as EventEmitter & Record<string, any>;
    const voiceStates = new Collection<string, any>([
      ["u1", { id: "u1", channelId: "v1", member: { displayName: "Steve" } }],
      ["u2", { id: "u2", channelId: "v1", member: null }],
    ]);
    const guild = {
      id: "g1",
      name: "Alpha",
      memberCount: 12,
      iconURL: () => "https://cdn.discordapp.com/icons/g1/a.png",
      client,
      voiceStates: { cache: voiceStates },
      channels: {
        cache: new Collection<string, any>([
          ["v1", { id: "v1", name: "Gaming", type: ChannelType.GuildVoice }],
          ["v2", { id: "v2", name: "Empty", type: ChannelType.GuildVoice }],
          ["t1", { id: "t1", name: "general", type: ChannelType.GuildText }],
        ]),
      },
    };
    client.guilds = { cache: new Collection([["g1", guild]]) };
    client.users = { cache: new Collection([["u2", { username: "alex", displayName: "alex" }]]) };
    client.channels = { cache: guild.channels.cache };
    return { client, guild };
  }

  it("describes the guilds and who is in voice, from the cache", () => {
    const { client } = fakeClient();
    const info = new DiscordInfo(client as unknown as Client);
    assert.deepEqual(info.guilds(), [
      {
        id: "g1",
        name: "Alpha",
        icon: "https://cdn.discordapp.com/icons/g1/a.png",
        memberCount: 12,
        voice: [{ id: "v1", name: "Gaming", members: ["Steve", "alex"] }],
      },
    ]);
    assert.equal(info.guildName("g1"), "Alpha");
    assert.equal(info.guildName("nope"), undefined);
    assert.equal(info.userName("g1", "u2"), "alex");
    assert.equal(info.userName("g1", "gone"), "gone");
    assert.equal(info.channelName("t1"), "general");
    assert.equal(info.channelName(undefined), undefined);
  });

  it("keeps the snapshot until an event or a minute", () => {
    const { client, guild } = fakeClient();
    const info = new DiscordInfo(client as unknown as Client);
    const first = info.guilds(1000);

    guild.name = "Renamed";
    assert.equal(info.guilds(2000), first);
    assert.equal(info.guilds(2000)[0].name, "Alpha");

    client.emit(Events.GuildUpdate);
    assert.equal(info.guilds(3000)[0].name, "Renamed");

    guild.name = "Later";
    assert.equal(info.guilds(3000 + 60_001)[0].name, "Later");
  });
});

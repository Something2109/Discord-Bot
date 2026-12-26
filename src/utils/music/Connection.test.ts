import assert from "node:assert/strict";
import { DiscordGatewayAdapterLibraryMethods as Adapter, getVoiceConnection } from "@discordjs/voice";
import { setTimeout as sleep } from "node:timers/promises";
import { PermissionFlagsBits, VoiceBasedChannel } from "discord.js";
import { Connection } from "./Connection";

const GUILD = "g-connection";

/** A voice channel whose gateway never answers, like Discord when the bot may not join. */
const voiceChannel = (allowed: bigint[], full = false, id = "voice", adapter = (_methods: Adapter) => {}) =>
  ({
    id,
    name: "Lounge",
    guildId: GUILD,
    full,
    guild: {
      members: { me: { id: "bot" } },
      voiceAdapterCreator: (methods: Adapter) => {
        adapter(methods);
        return { sendPayload: () => true, destroy: () => undefined };
      },
    },
    permissionsFor: () => ({ has: (permission: bigint) => allowed.includes(permission) }),
  }) as unknown as VoiceBasedChannel;

const ALL = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak];

describe("Connection", () => {
  afterEach(() => getVoiceConnection(GUILD)?.destroy());

  it("refuses a channel the bot may not connect or speak in, without trying to join", async () => {
    for (const missing of ALL) {
      const connection = new Connection(50);
      const refused = await connection.connect(voiceChannel(ALL.filter((permission) => permission !== missing)));
      assert.match(refused ?? "", /no permission/, String(missing));
      assert.equal(connection.connected, false);
      assert.equal(getVoiceConnection(GUILD), undefined);
    }
  });

  it("refuses a full channel unless the bot may move members", async () => {
    assert.match((await new Connection(50).connect(voiceChannel(ALL, true))) ?? "", /full/);
  });

  it("leaves and joins again after Discord destroyed the connection, like a kick", async () => {
    const connection = new Connection(50);
    let discord: Adapter | undefined;
    const joining = connection.connect(voiceChannel(ALL, false, "voice", (methods) => (discord = methods)));
    discord!.destroy();
    await joining;
    assert.doesNotThrow(() => connection.leave());
    assert.equal(connection.connected, false);

    void connection.connect(voiceChannel(ALL, false, "voice", (methods) => (discord = methods)));
    discord!.destroy();
    let joined = false;
    await connection.connect(voiceChannel(ALL, false, "voice", () => (joined = true)));
    assert.ok(joined, "a new connection is made");
  });

  it("keeps the channel joined last when an older join fails", async () => {
    const connection = new Connection(60);
    const older = connection.connect(voiceChannel(ALL, false, "a"));
    await sleep(30);
    const newer = connection.connect(voiceChannel(ALL, false, "b"));
    assert.match((await older) ?? "", /another voice channel/);
    assert.equal(connection.channelId, "b");
    await newer;
    assert.equal(connection.connected, false);
  });

  it("leaves when Discord never lets the bot in, instead of keeping the connection", async () => {
    const connection = new Connection(50);
    const refused = await connection.connect(voiceChannel(ALL));
    assert.match(refused ?? "", /Cannot connect to <#voice>/);
    assert.equal(connection.connected, false);
    assert.equal(getVoiceConnection(GUILD), undefined);
  });
});

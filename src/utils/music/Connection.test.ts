import assert from "node:assert/strict";
import { getVoiceConnection } from "@discordjs/voice";
import { PermissionFlagsBits, VoiceBasedChannel } from "discord.js";
import { Connection } from "./Connection";

const GUILD = "g-connection";

/** A voice channel whose gateway never answers, like Discord when the bot may not join. */
const voiceChannel = (allowed: bigint[], full = false) =>
  ({
    id: "voice",
    name: "Lounge",
    guildId: GUILD,
    full,
    guild: {
      members: { me: { id: "bot" } },
      voiceAdapterCreator: () => ({ sendPayload: () => true, destroy: () => undefined }),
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

  it("leaves when Discord never lets the bot in, instead of keeping the connection", async () => {
    const connection = new Connection(50);
    const refused = await connection.connect(voiceChannel(ALL));
    assert.match(refused ?? "", /Cannot connect to <#voice>/);
    assert.equal(connection.connected, false);
    assert.equal(getVoiceConnection(GUILD), undefined);
  });
});

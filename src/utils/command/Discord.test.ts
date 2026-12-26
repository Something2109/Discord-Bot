import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ApplicationCommandOptionType, PermissionFlagsBits, PermissionsBitField } from "discord.js";
import type { Group } from "./Command";
import { encodeId } from "./Components";
import { runComponent, render, runAutocomplete, runDiscordCommand } from "./Discord";
import { CommandRegistry } from "./Registry";
import { CommandRule, CommandRules } from "./Rules";

describe("Discord render", () => {
  it("sends a string as a plain message outside a group", () => {
    assert.deepEqual(render("Pong!"), { content: "Pong!", embeds: [], components: [] });
  });

  it("sends a string as an embed with the group title", () => {
    const message = render("Paused", "Music Player");
    assert.equal(message.embeds?.length, 1);
    assert.deepEqual(
      { ...(message.embeds![0] as object) },
      {
        color: 0x0099ff,
        title: "Music Player",
        url: undefined,
        description: "Paused",
        fields: undefined,
      }
    );
  });

  it("sends a reply as an embed, without an empty title", () => {
    const embed = render({
      description: "List",
      fields: [{ name: "1. Song", value: "https://youtu.be/x" }],
    }).embeds![0] as { title?: string; fields: unknown[] };
    assert.equal(embed.title, undefined);
    assert.deepEqual(embed.fields, [{ name: "1. Song", value: "https://youtu.be/x" }]);
  });

  it("cuts a text longer than Discord takes, saying so, instead of failing the reply", () => {
    const content = render("x".repeat(3000)).content!;
    assert.equal(content.length, 2000);
    assert.match(content, /…$/);

    const embed = render({
      title: "t".repeat(300),
      description: "d".repeat(5000),
      fields: [{ name: "n".repeat(300), value: "v".repeat(2000) }],
    }).embeds![0] as { title: string; description: string; fields: { name: string; value: string }[] };
    assert.equal(embed.title.length, 256);
    assert.equal(embed.description.length, 4096);
    assert.equal(embed.fields[0].name.length, 256);
    assert.equal(embed.fields[0].value.length, 1024);
  });

  it("keeps at most 25 fields and tells how many are left", () => {
    const fields = Array.from({ length: 30 }, (_, i) => ({
      name: `#${i}`,
      value: "v",
    }));
    const embed = render({ description: "Many", fields }, "Title").embeds![0] as {
      fields: { name: string; value: string }[];
    };
    assert.equal(embed.fields.length, 25);
    assert.deepEqual(embed.fields[24], { name: "And", value: "6 more..." });
  });
});

describe("Discord render with components", () => {
  it("adds the rows of the buttons under the embed", () => {
    const message = render({
      description: "Now playing",
      buttons: [{ label: "Skip", command: "music skip" }],
    });
    assert.equal(message.components?.length, 1);
  });

  it("clears the embeds and rows of a plain message", () => {
    assert.deepEqual(render("Done"), { content: "Done", embeds: [], components: [] });
  });
});

describe("runComponent", () => {
  let folder: string;
  const calls: { options: unknown; guildId?: string; source: string }[] = [];
  const sentMessages: unknown[] = [];

  before(() => {
    // A small group of commands, instead of the real ones of the bot
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "components-"));
    const group = path.join(folder, "panel");
    fs.mkdirSync(group);
    fs.writeFileSync(
      path.join(group, "_group.js"),
      'exports.default = { description: "Test panel", title: "Panel" };'
    );
    fs.writeFileSync(
      path.join(group, "add.js"),
      `exports.default = {
        name: "add",
        description: "Add",
        options: [
          { name: "amount", description: "", type: "integer", required: true },
          { name: "note", description: "" },
        ],
        run(context) {
          globalThis.__componentCalls.push({
            options: context.options, guildId: context.guildId, source: context.source,
          });
          return {
            description: "Added " + context.options.amount,
            buttons: [{ label: "Again", command: "panel add " + context.options.amount }],
          };
        },
      };`
    );
    fs.writeFileSync(
      path.join(group, "voice.js"),
      `exports.default = {
        name: "voice", description: "Needs voice",
        before: async (context) => {
          await new Promise((resolve) => setTimeout(resolve, globalThis.__slowCheck ?? 0));
          return context.options.ok ? undefined : "Join a voice channel first";
        },
        options: [{ name: "ok", description: "", type: "boolean" }],
        run: () => ({ description: "Played", onSent: (message) => globalThis.__sentMessages.push(message) }),
      };`
    );
    fs.writeFileSync(
      path.join(group, "admin.js"),
      `exports.default = {
        name: "admin", description: "Admin", permission: "ManageGuild", guild: true,
        options: [{ name: "secret", description: "", autocomplete: () => [{ name: "#hidden", value: "1" }] }],
        run: () => "Admin done",
      };`
    );
    fs.writeFileSync(
      path.join(group, "upload.js"),
      `exports.default = {
        name: "upload", description: "Upload",
        options: [{ name: "file", description: "The file", type: "attachment" }],
        run: (context) => "Got " + context.options.file,
      };`
    );
    (globalThis as any).__componentCalls = calls;
    (globalThis as any).__sentMessages = sentMessages;
    CommandRegistry.use(folder);
    CommandRegistry.initiate();
  });

  after(() => fs.rmSync(folder, { recursive: true, force: true }));
  beforeEach(() => (calls.length = 0));

  it("has a place for a file in the slash command, and gives its link to the command", async () => {
    const panel = CommandRegistry.get("panel", "discord") as Group;
    const commands = panel.commands.filter(({ name }) => name === "upload");
    const json = (CommandRegistry as any).slashCommand({ ...panel, commands }).toJSON();
    assert.equal(json.options[0].options[0].type, ApplicationCommandOptionType.Attachment);

    const replies: any[] = [];
    const url = "https://cdn.discordapp.com/attachments/1/2/song.mp3?ex=1";
    await runDiscordCommand({
      commandName: "panel",
      guildId: "g1",
      client: {},
      deferReply: async () => {},
      editReply: async (message: unknown) => replies.push(message),
      options: {
        getSubcommandGroup: () => null,
        getSubcommand: () => "upload",
        getAttachment: (name: string) => (name === "file" ? { url } : null),
      },
    } as any);
    assert.equal(replies[0].embeds[0].description, `Got ${url}`);
  });

  /**
   * A fake button or menu interaction recording what the bot answers.
   */
  function click(
    customId: string,
    options: { value?: string; permissions?: bigint; guildId?: string | null; roles?: string[] } = {}
  ) {
    const log: { type: string; message: any }[] = [];
    const guildId = options.guildId === undefined ? "g1" : options.guildId;
    const interaction = {
      customId,
      guildId,
      client: {},
      user: { displayName: "Steve" },
      values: options.value !== undefined ? [options.value] : [],
      deferred: false,
      replied: false,
      memberPermissions: new PermissionsBitField(options.permissions ?? 0n),
      member: { roles: options.roles ?? [] },
      inGuild: () => guildId !== null,
      isStringSelectMenu: () => options.value !== undefined,
      reply: async (message: any) => log.push({ type: "reply", message }),
      deferUpdate: async () => log.push({ type: "deferUpdate", message: undefined }),
      deferReply: async () => log.push({ type: "deferReply", message: undefined }),
      followUp: async (message: any) => {
        log.push({ type: "followUp", message });
        return { id: "message-2" };
      },
      editReply: async (message: any) => {
        log.push({ type: "editReply", message });
        return { id: "message-1" };
      },
    };
    return { interaction: interaction as never, log };
  }

  it("runs the command of a button and replaces its message", async () => {
    const { interaction, log } = click(encodeId(0, "panel add 3"));
    assert.equal(await runComponent(interaction), true);

    assert.deepEqual(calls, [{ options: { amount: 3 }, guildId: "g1", source: "discord" }]);
    assert.deepEqual(log.map((entry) => entry.type), ["deferUpdate", "editReply"]);
    const edited = log[1].message;
    assert.equal(edited.content, null);
    assert.equal(edited.embeds[0].title, "Panel");
    assert.equal(edited.embeds[0].description, "Added 3");
    assert.equal(edited.components.length, 1);
  });

  it("adds the chosen value of a menu to the command", async () => {
    const { interaction } = click(encodeId(0, "panel add 5"), { value: "big order" });
    await runComponent(interaction);
    assert.deepEqual(calls[0].options, { amount: 5, note: "big order" });
  });

  it("sends a new message when the button asks for it", async () => {
    const { interaction, log } = click(encodeId(0, "panel add 1", true));
    await runComponent(interaction);
    assert.deepEqual(log.map((entry) => entry.type), ["deferReply", "editReply"]);
  });

  it("explains privately why it cannot run", async () => {
    const cases: [string, Parameters<typeof click>[1], RegExp][] = [
      ["panel admin", {}, /ManageGuild permission/],
      ["panel admin", { permissions: PermissionFlagsBits.ManageGuild, guildId: null }, /only works in a server/],
      ["panel add many", {}, /must be an integer/],
      ["panel gone", {}, /does not exist anymore/],
    ];
    for (const [line, options, reason] of cases) {
      const { interaction, log } = click(encodeId(0, line), options);
      await runComponent(interaction);
      assert.equal(log.length, 1, line);
      assert.equal(log[0].type, "reply");
      assert.match(log[0].message.content, reason);
      assert.equal(log[0].message.flags, 64); // Ephemeral
    }
    assert.equal(calls.length, 0);

    const { interaction, log } = click(encodeId(0, "panel admin"), {
      permissions: PermissionFlagsBits.ManageGuild,
    });
    await runComponent(interaction);
    assert.equal(log[1].message.embeds[0].description, "Admin done");
  });

  it("tells a refusing check only to the user who clicked", async () => {
    const { interaction, log } = click(encodeId(0, "panel voice"));
    await runComponent(interaction);
    assert.deepEqual(log.map((entry) => entry.type), ["reply"]);
    assert.equal(log[0].message.flags, 64);
    assert.equal(log[0].message.embeds[0].description, "Join a voice channel first");
  });

  it("answers in time when the check is slow, like joining a voice channel", async () => {
    (globalThis as any).__slowCheck = 40;
    try {
      const run = async (line: string, newMessage = false) => {
        const { interaction, log } = click(encodeId(0, line, newMessage));
        await runComponent(interaction, 5);
        return log;
      };
      const refused = await run("panel voice");
      assert.deepEqual(refused.map((entry) => entry.type), ["deferUpdate", "followUp"]);
      assert.equal(refused[1].message.flags, 64);
      assert.deepEqual((await run("panel voice true")).map((entry) => entry.type), ["deferUpdate", "editReply"]);
      assert.deepEqual((await run("panel voice true", true)).map((entry) => entry.type), ["deferUpdate", "followUp"]);
    } finally {
      delete (globalThis as any).__slowCheck;
    }
  });

  it("gives the edited message to the reply asking for it", async () => {
    sentMessages.length = 0;
    const { interaction } = click(encodeId(0, "panel voice true"));
    await runComponent(interaction);
    assert.deepEqual(sentMessages, [{ id: "message-1" }]);
  });

  it("follows the rules of the guild: turned off, or limited to roles", async () => {
    let rules: CommandRule[] = [{ code: "panel.add", enabled: false }];
    CommandRules.store = { list: () => rules, change() {}, delete() {}, byCode: () => [], removeExcept: () => [] };
    try {
      const answer = async (line: string, options: Parameters<typeof click>[1] = {}) => {
        const { interaction, log } = click(encodeId(0, line), options);
        await runComponent(interaction);
        return log[0].type === "reply" ? log[0].message.content : log[1].message.embeds[0].description;
      };
      assert.match(await answer("panel add 1"), /panel.add is turned off in this server/);

      // The roles replace the ManageGuild permission of the command
      rules = [{ code: "panel.*", roles: ["dj"] }];
      assert.equal(await answer("panel admin", { roles: ["dj"] }), "Admin done");
      assert.match(
        await answer("panel admin", { permissions: PermissionFlagsBits.ManageGuild }),
        /needs one of the roles <@&dj>/
      );
      assert.equal(await answer("panel admin", { permissions: PermissionFlagsBits.Administrator }), "Admin done");
    } finally {
      CommandRules.store = undefined;
    }
  });

  it("suggests values only to who can run the command", async () => {
    const suggested = async (permissions: bigint) => {
      let choices: unknown;
      await runAutocomplete({
        commandName: "panel",
        guildId: "g1",
        client: {},
        memberPermissions: new PermissionsBitField(permissions),
        member: { roles: [] },
        inGuild: () => true,
        options: {
          getSubcommandGroup: () => null,
          getSubcommand: () => "admin",
          getFocused: () => ({ name: "secret", value: "" }),
          get: () => null,
        },
        respond: async (given: unknown) => (choices = given),
      } as never);
      return choices;
    };
    assert.deepEqual(await suggested(0n), []);
    assert.deepEqual(await suggested(PermissionFlagsBits.ManageGuild), [{ name: "#hidden", value: "1" }]);
  });

  it("leaves the components made by something else", async () => {
    const { interaction, log } = click("pagination-next");
    assert.equal(await runComponent(interaction), false);
    assert.deepEqual(log, []);
  });
});

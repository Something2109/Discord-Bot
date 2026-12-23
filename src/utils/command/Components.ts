import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle as DiscordButtonStyle,
  MessageActionRowComponentBuilder,
  StringSelectMenuBuilder,
} from "discord.js";
import { Button, ButtonStyle, Reply } from "./Command";

/**
 * The custom id of a button or menu: "cmd|<mode>|<index>|<command line>".
 * The mode is u to update the message, n to send a new one.
 * The index keeps the ids of a message unique, Discord refuses duplicates.
 */
const PREFIX = "cmd";
const MAX_ID_LENGTH = 100;
const MAX_ROWS = 5;
const BUTTONS_PER_ROW = 5;

type ComponentAction = {
  command: string;
  newMessage: boolean;
};

function encodeId(index: number, command: string, newMessage = false) {
  const id = `${PREFIX}|${newMessage ? "n" : "u"}|${index}|${command}`;
  if (id.length > MAX_ID_LENGTH) {
    throw new Error(
      `The command "${command}" is too long for a button, Discord allows ${MAX_ID_LENGTH} characters`
    );
  }
  return id;
}

/**
 * Read the command of a custom id made by the bot.
 * @returns The action, or undefined for an id of something else.
 */
function decodeId(id: string): ComponentAction | undefined {
  const match = id.match(/^cmd\|([un])\|\d+\|(.+)$/s);
  return match ? { command: match[2], newMessage: match[1] === "n" } : undefined;
}

/**
 * Add a chosen value to the command line, quoted if it has spaces or single quotes.
 */
function withValue(command: string, value: string) {
  return `${command} ${/[\s']/.test(value) ? `"${value}"` : value}`;
}

const styles: Record<ButtonStyle, DiscordButtonStyle> = {
  primary: DiscordButtonStyle.Primary,
  secondary: DiscordButtonStyle.Secondary,
  success: DiscordButtonStyle.Success,
  danger: DiscordButtonStyle.Danger,
};

/**
 * Build the Discord rows of the buttons and menu of a reply:
 * the menu on the first row, then the buttons, 5 per row, 5 rows at most.
 */
function buildRows(reply: Reply) {
  const rows: ActionRowBuilder<MessageActionRowComponentBuilder>[] = [];
  let index = 0;

  if (reply.select && reply.select.choices.length > 0) {
    const { placeholder, command, choices, newMessage } = reply.select;
    const menu = new StringSelectMenuBuilder()
      .setCustomId(encodeId(index++, command, newMessage))
      .setPlaceholder(placeholder.slice(0, 150))
      .addOptions(
        choices.slice(0, 25).map(({ name, value }) => ({
          label: name.slice(0, 100),
          value: value.slice(0, 100),
        }))
      );
    rows.push(new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(menu));
  }

  const buttons = (reply.buttons ?? []).slice(
    0,
    (MAX_ROWS - rows.length) * BUTTONS_PER_ROW
  );
  for (let start = 0; start < buttons.length; start += BUTTONS_PER_ROW) {
    const row = new ActionRowBuilder<MessageActionRowComponentBuilder>();
    for (const button of buttons.slice(start, start + BUTTONS_PER_ROW)) {
      row.addComponents(buildButton(button, index++));
    }
    rows.push(row);
  }
  return rows;
}

function buildButton(button: Button, index: number) {
  return new ButtonBuilder()
    .setCustomId(encodeId(index, button.command, button.newMessage))
    .setLabel(button.label.slice(0, 80))
    .setStyle(styles[button.style ?? "secondary"])
    .setDisabled(button.disabled ?? false);
}

/**
 * The buttons and menu of a reply as console lines: the commands to type.
 */
function componentsText(reply: Reply): string[] {
  const lines: string[] = [];
  const buttons = (reply.buttons ?? []).filter((button) => !button.disabled);
  if (buttons.length > 0) {
    lines.push(
      `\t${buttons.map(({ label, command }) => `[${label}: ${command}]`).join(" ")}`
    );
  }
  if (reply.select && reply.select.choices.length > 0) {
    const { placeholder, command, choices } = reply.select;
    lines.push(`\t${placeholder}: ${command} <choice>`);
    lines.push(
      ...choices.map(({ name, value }) =>
        name === value ? `\t\t${value}` : `\t\t${value}: ${name}`
      )
    );
  }
  return lines;
}

export {
  buildRows,
  componentsText,
  decodeId,
  encodeId,
  withValue,
};

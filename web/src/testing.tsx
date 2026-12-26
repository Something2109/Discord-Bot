/** The page the tests of the components draw in. Import it before React. */
import type { ReactNode } from "react";
import type { Root } from "react-dom/client";
import type { PanelResult } from "../../src/utils/web/types";
import type { Panel } from "./api/panelContext";

type Page = { window: Window & typeof globalThis };
const { JSDOM } = require("jsdom") as { JSDOM: new (html: string, options: object) => Page };

const { window: page } = new JSDOM("<!doctype html><body></body>", {
  url: "http://localhost/",
  // Else the page counts as hidden, and loads nothing
  pretendToBeVisual: true,
});
const GLOBALS = {
  window: page,
  document: page.document,
  navigator: page.navigator,
  location: page.location,
  localStorage: page.localStorage,
  FormData: page.FormData,
  HTMLElement: page.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
};
for (const [name, value] of Object.entries(GLOBALS)) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

// jsdom has dialogs, but cannot open them
Object.assign(page.HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    this.open = true;
  },
  close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new page.Event("close"));
  },
});

// React looks for the page when it is loaded
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { PanelContext } = require("./api/panelContext") as typeof import("./api/panelContext");

let root: Root | undefined;

/** Draw in an empty page, or again in the same one. */
export async function draw(content: ReactNode) {
  if (!root) {
    const element = document.createElement("div");
    document.body.replaceChildren(element);
    root = createRoot(element);
  }
  await act(async () => root!.render(content));
}

/** Draw a section with a panel whose calls are the given ones. */
export const drawIn = (panel: Partial<Panel>, content: ReactNode) =>
  draw(<PanelContext.Provider value={panel as Panel}>{content}</PanelContext.Provider>);

/** Remove what is drawn, with its timers. */
export async function clear() {
  await act(async () => root?.unmount());
  root = undefined;
  localStorage.clear();
}

/** Let the pending answers come and be drawn. */
export const settle = (time = 0) => act(() => new Promise<void>((resolve) => setTimeout(resolve, time)));

export const text = () => document.body.textContent ?? "";
export const alerts = () => [...document.querySelectorAll("[role=alert]")].map((item) => item.textContent);

/** The only button with this text or label. */
export function button(name: string) {
  const found = [...document.querySelectorAll("button")].filter(
    (item) => (item.getAttribute("aria-label") ?? item.textContent)?.trim() === name
  );
  if (found.length !== 1) throw new Error(`${found.length} buttons are named ${name}`);
  return found[0];
}

/** The input or menu with this label. */
export function field<T extends HTMLElement = HTMLInputElement>(label: string) {
  const found = document.querySelector<T>(`[aria-label="${label}"]`);
  if (!found) throw new Error(`Nothing is labelled ${label}`);
  return found;
}

/** The only checkbox in a label with this text. */
export function box(label: string) {
  const found = [...document.querySelectorAll("label")].filter((item) => item.textContent?.trim() === label);
  if (found.length !== 1) throw new Error(`${found.length} boxes are labelled ${label}`);
  return found[0].querySelector("input")!;
}

/** A bot that keeps the commands sent to it, and gives the next reply, or the last one again. */
export function fakeBot(...replies: (PanelResult | Error)[]) {
  const sent: string[][] = [];
  const run = async (line: string, args: string[]): Promise<PanelResult> => {
    sent.push([line, ...args]);
    const reply = (replies.length > 1 ? replies.shift() : replies[0]) ?? "Done";
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { sent, run };
}

export const click = (element: HTMLElement) => act(async () => element.click());

/** Type in an input, or choose in a menu, as React sees it. */
export function fill(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const type = element.tagName === "SELECT" ? page.HTMLSelectElement : page.HTMLInputElement;
  return act(async () => {
    Object.getOwnPropertyDescriptor(type.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new page.Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
}

/** Answer the next questions of the page, and keep what they asked. */
export function answer(yes: boolean) {
  const asked: string[] = [];
  globalThis.confirm = (question) => {
    asked.push(question ?? "");
    return yes;
  };
  return asked;
}

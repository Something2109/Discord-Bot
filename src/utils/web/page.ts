/**
 * The page of the panel. It keeps the token in the browser, shows the replies
 * of the commands like Discord does (fields, buttons, menu), and only builds
 * the page with textContent, never with HTML from the bot.
 */
export const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bot panel</title>
<style>
  :root { color-scheme: light dark; --line: #8884; --soft: #8881; }
  body { font: 15px system-ui, sans-serif; max-width: 860px; margin: 1.5rem auto; padding: 0 1rem; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; }
  h1 { font-size: 1.25rem; margin: 0; }
  h2 { font-size: 1rem; margin: 0 0 .6rem; }
  section { border: 1px solid var(--line); border-radius: 8px; padding: 1rem; margin-bottom: 1rem; }
  .muted { opacity: .65; }
  .row { display: flex; gap: .5rem; flex-wrap: wrap; align-items: center; }
  .fields { display: grid; grid-template-columns: max-content 1fr; gap: .3rem 1rem; margin: .6rem 0; }
  .fields dt { opacity: .7; } .fields dd { margin: 0; white-space: pre-wrap; }
  button, select, input { font: inherit; padding: .35rem .7rem; border-radius: 6px; border: 1px solid var(--line); background: var(--soft); color: inherit; }
  button { cursor: pointer; } button:disabled { opacity: .45; cursor: default; }
  button.danger { border-color: #d55; } button.success { border-color: #3a5; } button.primary { border-color: #58f; }
  input[name=line] { flex: 1; min-width: 12rem; }
  pre { white-space: pre-wrap; background: var(--soft); padding: .7rem; border-radius: 6px; max-height: 18rem; overflow: auto; margin: .7rem 0 0; }
  .guild { display: inline-flex; align-items: center; gap: .4rem; }
  .guild img { width: 22px; height: 22px; border-radius: 50%; }
  ul { margin: .3rem 0; padding-left: 1.2rem; }
  .hidden { display: none; }
</style>
</head>
<body>
<header>
  <h1>Bot panel <span id="bot" class="muted"></span></h1>
  <select id="guild" title="The Discord server the commands act on"></select>
</header>

<section id="login" class="hidden">
  <form class="row" id="login-form">
    <input name="token" type="password" placeholder="Token (WEB_TOKEN)" required autocomplete="current-password">
    <button>Open</button>
  </form>
  <p id="login-error" class="muted"></p>
</section>

<div id="panel" class="hidden">
  <section><h2>Minecraft server</h2><div id="minecraft"></div></section>
  <section><h2>Music</h2><div id="music"></div></section>
  <section><h2>Discord</h2><div id="discord"></div></section>
  <section>
    <h2>Command</h2>
    <form class="row" id="command-form">
      <input name="line" placeholder="Like: world list, mc-version current, music list" autocomplete="off">
      <button>Run</button>
    </form>
    <div id="result"></div>
  </section>
</div>

<script>
const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
let token = localStorage.getItem("panel-token") || "";
let guild = localStorage.getItem("panel-guild") || "";
let busy = false;

async function call(path, body) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 429) { showLogin(data.error); throw new Error(data.error); }
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

function showLogin(message = "") {
  $("login-error").textContent = message;
  $("login").classList.remove("hidden");
  $("panel").classList.add("hidden");
}

const quote = (value) => (/\\s/.test(value) ? JSON.stringify(value) : value);

/** Show the reply of a command, its buttons and menu running more commands in the same place. */
function renderResult(target, result) {
  if (typeof result === "string") { target.replaceChildren(el("p", { textContent: result || "Done" })); return; }
  const nodes = [el("p", { textContent: result.description || "" })];
  if (result.fields?.length) {
    nodes.push(el("dl", { className: "fields" }, ...result.fields.flatMap((field) => [
      el("dt", { textContent: field.name }), el("dd", { textContent: field.value }),
    ])));
  }
  const row = el("div", { className: "row" });
  if (result.select?.choices?.length) {
    const select = el("select", {}, el("option", { textContent: result.select.placeholder, value: "" }),
      ...result.select.choices.map((choice) => el("option", { textContent: choice.name, value: choice.value })));
    select.onchange = () => select.value && run(result.select.command + " " + quote(select.value), target);
    row.append(select);
  }
  for (const button of result.buttons || []) {
    const node = el("button", { textContent: button.label, className: button.style || "", disabled: !!button.disabled });
    node.onclick = () => run(button.command, button.newMessage ? $("result") : target);
    row.append(node);
  }
  if (row.children.length) nodes.push(row);
  target.replaceChildren(...nodes);
}

async function run(line, target = $("result")) {
  busy = true;
  target.querySelectorAll("button, select").forEach((node) => (node.disabled = true));
  try {
    const { result } = await call("command", { line, guild: guild || undefined });
    renderResult(target, result);
  } catch (error) {
    target.replaceChildren(el("p", { textContent: line + ": " + error.message }));
  } finally {
    busy = false;
  }
}

function renderMusic(music) {
  if (!guild) return $("music").replaceChildren(el("p", { className: "muted", textContent: "Choose a server." }));
  if (!music) return $("music").replaceChildren(el("p", { className: "muted", textContent: "Nothing played in this server since the bot started." }));
  const lines = [
    ["Voice", music.connected ? "Connected" : "Not connected"],
    [music.paused ? "Paused" : "Playing", music.playing ? music.playing.title : "Nothing"],
    ["Loop", music.looping ? "On" : "Off"],
    ["Queue", music.queueLength + " songs"],
    ["Updates sent to", music.updatesChannel ? "#" + music.updatesChannel : "No channel"],
  ];
  const buttons = [
    music.paused ? ["▶ Resume", "music unpause"] : ["⏸ Pause", "music pause"],
    ["⏭ Skip", "music skip"], ["⏹ Stop", "music stop", "danger"],
    music.looping ? ["🔁 Loop on", "music unloop", "primary"] : ["🔁 Loop off", "music loop"],
    ["📃 Queue", "music list"],
  ];
  $("music").replaceChildren(
    el("dl", { className: "fields" }, ...lines.flatMap(([name, value]) => [el("dt", { textContent: name }), el("dd", { textContent: value })])),
    music.queue.length ? el("ul", {}, ...music.queue.map((song) => el("li", { textContent: song.title }))) : "",
    el("div", { className: "row" }, ...buttons.map(([label, line, style]) => {
      const node = el("button", { textContent: label, className: style || "", disabled: !music.playing && line !== "music list" });
      node.onclick = () => run(line);
      return node;
    })),
  );
}

function renderDiscord(guilds) {
  $("discord").replaceChildren(...guilds.map((item) => el("div", {},
    el("p", {}, el("span", { className: "guild" },
      item.icon ? el("img", { src: item.icon, alt: "" }) : "",
      el("strong", { textContent: item.name }),
      el("span", { className: "muted", textContent: item.memberCount + " members" }))),
    item.voice.length
      ? el("ul", {}, ...item.voice.map((channel) => el("li", { textContent: "🔊 " + channel.name + ": " + channel.members.join(", ") })))
      : el("p", { className: "muted", textContent: "Nobody in voice" }),
  )));
}

function renderGuilds(guilds) {
  const select = $("guild");
  select.replaceChildren(el("option", { value: "", textContent: "No server" }),
    ...guilds.map((item) => el("option", { value: item.id, textContent: item.name })));
  if (!guilds.some((item) => item.id === guild)) guild = "";
  select.value = guild;
}

async function refresh() {
  if (busy) return;
  const state = await call("state" + (guild ? "?guild=" + encodeURIComponent(guild) : ""));
  $("bot").textContent = state.bot ? "· " + state.bot : "";
  if (document.activeElement !== $("guild")) renderGuilds(state.guilds);
  if (!$("minecraft").contains(document.activeElement)) renderResult($("minecraft"), state.minecraft);
  renderMusic(state.music);
  renderDiscord(state.guilds);
  $("login").classList.add("hidden");
  $("panel").classList.remove("hidden");
}

$("login-form").onsubmit = (event) => {
  event.preventDefault();
  token = event.target.token.value;
  localStorage.setItem("panel-token", token);
  refresh().catch(() => {});
};
$("guild").onchange = () => {
  guild = $("guild").value;
  localStorage.setItem("panel-guild", guild);
  refresh().catch(() => {});
};
$("command-form").onsubmit = (event) => {
  event.preventDefault();
  const line = event.target.line.value.trim();
  if (line) run(line);
};

if (token) refresh().catch(() => showLogin()); else showLogin();
setInterval(() => !document.hidden && !$("panel").classList.contains("hidden") && refresh().catch(() => {}), 5000);
</script>
</body>
</html>
`;

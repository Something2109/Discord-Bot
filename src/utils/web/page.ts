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
  h3 { font-size: .95rem; margin: .9rem 0 .3rem; }
  table { border-collapse: collapse; width: 100%; } td { padding: .25rem .4rem; border-top: 1px solid var(--line); vertical-align: middle; }
  .thumb { max-width: 90px; max-height: 60px; vertical-align: middle; border-radius: 4px; }
  .grow { flex: 1; min-width: 12rem; }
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
  <section><h2>Word ranking</h2><div id="words"></div><div id="words-result"></div></section>
  <section><h2>Images</h2><div id="images"></div><div id="images-result"></div></section>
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

async function run(line, target = $("result"), args) {
  busy = true;
  target.querySelectorAll("button, select").forEach((node) => (node.disabled = true));
  try {
    const { result } = await call("command", { line, args, guild: guild || undefined });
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

const note = (text) => el("p", { className: "muted", textContent: text });
function button(label, onclick, style = "") {
  return el("button", { textContent: label, className: style, type: "button", onclick });
}

/** Run a command with its values, then show the new state. */
async function change(target, line, ...args) {
  await run(line, target, args);
  drawn = {};
  await refresh().catch(() => {});
}

// The token only goes in a header, so the images are fetched, not linked
const thumbs = new Map();
function thumb(name) {
  const img = el("img", { className: "thumb", alt: name, title: name });
  if (!thumbs.has(name)) {
    thumbs.set(name, fetch("/api/images/" + encodeURIComponent(name), { headers: { authorization: "Bearer " + token } })
      .then((response) => (response.ok ? response.blob() : Promise.reject()))
      .then((blob) => URL.createObjectURL(blob)));
  }
  thumbs.get(name).then((url) => (img.src = url), () => thumbs.delete(name));
  return img;
}

const imageSelect = (images, value, empty) => el("select", {},
  el("option", { value: "", textContent: empty }),
  ...images.map((name) => el("option", { value: name, textContent: name, selected: name === value })));

/** Only drawn again when the data changed, to keep what is typed and ticked. */
let drawn = {};
function changed(section, data) {
  const text = JSON.stringify(data);
  if (drawn[section] === text || (drawn[section] && $(section).contains(document.activeElement))) return false;
  drawn[section] = text;
  return true;
}

function renderWords(data, images) {
  if (!changed("words", [guild, data, images])) return;
  if (!data) return $("words").replaceChildren(note("Choose a server."));
  const result = $("words-result");

  const newWord = el("input", { placeholder: "New word" });
  const words = el("table", {}, ...data.words.map(({ word, count }) => el("tr", {},
    el("td", {}, el("label", {}, el("input", { type: "checkbox", name: "word", value: word }), " " + word)),
    el("td", { className: "muted", textContent: "said " + count + " times" }),
    el("td", {},
      button("Rename", () => {
        const next = prompt("New word for " + word, word);
        if (next && next.trim() !== word) change(result, "word-ranking word edit", word, next.trim());
      }),
      button("Delete", () => confirm("Delete " + word + " and its counts?") && change(result, "word-ranking word remove", word), "danger")),
  )));

  const replies = el("table", {}, ...data.replies.map((reply, i) => {
    const number = String(i + 1);
    const text = el("input", { value: reply.sentence, maxLength: 150, className: "grow", placeholder: "No text" });
    const image = imageSelect(images, reply.image, "No image");
    return el("tr", {},
      el("td", {}, el("label", {}, el("input", { type: "checkbox", name: "reply", value: number }), " " + number)),
      el("td", {}, el("div", { className: "row" }, text, image, reply.image ? thumb(reply.image) : ""),
        el("div", { className: "muted", textContent: reply.words.length ? "Bound to " + reply.words.join(", ") : "Any word" })),
      el("td", {},
        button("Save", () => change(result, "word-ranking reply edit", number, text.value.trim() || "none", image.value || "none")),
        button("Delete", () => confirm("Delete reply " + number + "?") && change(result, "word-ranking reply remove", number), "danger")),
    );
  }));

  const newText = el("input", { placeholder: "New reply text", maxLength: 150, className: "grow" });
  const newImage = imageSelect(images, "", "No image");
  const ticked = (name) => [...$("words").querySelectorAll("input[name=" + name + "]:checked")].map((node) => node.value);
  const bind = (action) => {
    const chosen = ticked("word").join(",");
    const numbers = ticked("reply").join(",");
    if (!chosen || (action === "add" && !numbers)) return result.replaceChildren(note("Tick the words and the replies first."));
    change(result, "word-ranking bound " + action, chosen, numbers);
  };

  $("words").replaceChildren(
    el("h3", { textContent: "Words" }),
    data.words.length ? words : note("No tracked word."),
    el("div", { className: "row" }, newWord,
      button("Add word", () => newWord.value.trim() && change(result, "word-ranking word add", newWord.value.trim()))),
    el("h3", { textContent: "Replies" }),
    data.replies.length ? replies : note("No reply, the default one is used."),
    el("div", { className: "row" }, newText, newImage,
      button("Add reply", () => change(result, "word-ranking reply add", newText.value.trim(), newImage.value))),
    el("h3", { textContent: "Binding" }),
    note("Tick words and replies above. Unbind with no reply ticked removes all of a word."),
    el("div", { className: "row" }, button("Bind", () => bind("add"), "primary"), button("Unbind", () => bind("remove"))),
  );
}

function renderImages(images) {
  if (!changed("images", images)) return;
  const result = $("images-result");
  const file = el("input", { type: "file", accept: "image/png,image/jpeg,image/gif,image/webp" });
  const upload = async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    const response = await fetch("/api/images?name=" + encodeURIComponent(chosen.name), {
      method: "POST",
      headers: { authorization: "Bearer " + token, "content-type": "application/octet-stream" },
      body: chosen,
    });
    const data = await response.json().catch(() => ({}));
    result.replaceChildren(note(data.result || data.error || "The image is too big or cannot be sent"));
    file.value = "";
    file.blur();
    await refresh().catch(() => {});
  };
  $("images").replaceChildren(
    images.length
      ? el("table", {}, ...images.map((name) => el("tr", {},
          el("td", {}, thumb(name)),
          el("td", { textContent: name }),
          el("td", {}, button("Delete", () => {
            if (!confirm("Delete " + name + "? Every server loses it.")) return;
            thumbs.delete(name);
            change(result, "image delete", name);
          }, "danger")),
        )))
      : note("No image."),
    el("div", { className: "row" }, file, button("Upload", upload)),
  );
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
  renderWords(state.words, state.images);
  renderImages(state.images);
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

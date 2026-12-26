import type { GroupHelp } from "../../utils/command/groupHelp";

export const MC_SERVER_HELP: GroupHelp = {
  overview: {
    vi: [
      "Bot chạy một server Minecraft trên máy của chủ bot. Mỗi lúc chỉ chạy **một** world.",
      "",
      "**Bắt đầu**: `/mc-server status` hiện một bảng có nút bật, tắt và chọn world,",
      "kèm địa chỉ để vào. Bảng tự cập nhật khi server bật, tắt, hay có người vào hoặc ra.",
      "",
      "**World của từng server Discord**: mỗi server Discord chỉ bật được các world đã được cho phép (xem `/world " +
        "help`).",
      "Khi server Minecraft đang chạy world của server Discord khác, các lệnh ở đây bị từ chối cho đến khi nó tắt.",
      "",
      "**Tự động**:",
      "- Không còn ai chơi một thời gian thì server tự tắt (mặc định 5 phút, đổi bằng `config set mc.timeout`).",
      "- Tắt đúng cách thì bot tự sao lưu world vừa chạy.",
      "- Bot tắt thì server cũng được tắt trước, để world được lưu.",
      "",
      "Nhóm liên quan: `/world` (các world và bản sao lưu), `/mc-whitelist` (ai được vào), `/mc-version` (phiên bản).",
    ].join("\n"),
    en: [
      "The bot runs a Minecraft server on the computer of its owner, **one** world at a time.",
      "",
      "**To start**: `/mc-server status` shows a panel with buttons to start, stop and choose the world,",
      "with the address to join. It keeps itself up to date as the server starts, stops and players join or leave.",
      "",
      "**The worlds of each Discord server**: a Discord server only starts the worlds it is allowed (see `/world " +
        "help`).",
      "While the Minecraft server runs a world of another Discord server, these commands are refused until it stops.",
      "",
      "**By itself**:",
      "- With no player for some time, the server stops (5 minutes by default, `config set mc.timeout`).",
      "- A clean stop backs up the world it ran.",
      "- When the bot exits, it stops the server first so the world is saved.",
      "",
      "Related: `/world` (the worlds and their backups), `/mc-whitelist` (who joins), `/mc-version` (the version).",
    ].join("\n"),
  },
  topics: {
    start: {
      summary: { vi: "Bật, tắt và xem trạng thái server", en: "Start, stop and see the server" },
      commands: ["start", "stop", "status", "list"],
      details: {
        vi: [
          "- `start [world]`: bật server với world đã chọn.",
          "  Bỏ trống `world` thì bot chọn lại world chạy lần trước, nếu server Discord này vẫn được dùng nó;",
          "  không thì world đầu tiên server Discord này được dùng.",
          "- `stop`: tắt server và lưu world. **Đang có người chơi** thì chỉ người có Manage Server mới tắt được.",
          "- `status`: bảng trạng thái có nút, địa chỉ để vào, world đang chạy và người đang chơi.",
          "- `list`: những người đang chơi.",
          "",
          "Server cần một lúc để bật hoặc tắt. Trong lúc đó `start` và `stop` chỉ báo trạng thái;",
          "server đang tắt thì đợi tắt xong rồi mới bật lại được.",
          "",
          "Trên Discord chỉ chọn được world của server Discord này. Trong console chọn được mọi world.",
        ].join("\n"),
        en: [
          "- `start [world]`: starts the server with that world.",
          "  With no `world`, the bot takes the world it ran last, if this Discord server may still use it;",
          "  otherwise the first world this Discord server may use.",
          "- `stop`: stops the server and saves the world. **With players in it**, only Manage Server can stop it.",
          "- `status`: the panel with buttons, the address to join, the world running and the players.",
          "- `list`: the players in the game.",
          "",
          "The server takes a while to start or stop. Meanwhile `start` and `stop` only tell where it is;",
          "a server stopping must finish before it starts again.",
          "",
          "On Discord only the worlds of this Discord server can be chosen. The console chooses any world.",
        ].join("\n"),
      },
    },
    stats: {
      summary: { vi: "Xem ai chơi nhiều nhất", en: "See who played the most" },
      details: {
        vi: [
          "- `stats`: 10 người chơi nhiều nhất tuần này (từ thứ Hai), tháng này và từ trước đến nay, " +
            "và ai chết nhiều nhất.",
          "- `stats player:<tên>`: giờ chơi, thứ hạng, lần cuối online và số lần chết của một người.",
          "",
          "Chỉ tính các world của server Discord này, từ khi bot có lệnh này.",
          "Tính theo tên trong game: ai đổi tên thì được tính như người mới.",
        ].join("\n"),
        en: [
          "- `stats`: the 10 who played the most this week (from Monday), this month and of all time, " +
            "and who died the most.",
          "- `stats player:<name>`: the play time, the rank, the last time online and the deaths of a player.",
          "",
          "Only the worlds of this Discord server count, since the bot has this command.",
          "The times go by the name in the game: a player with a new name counts as a new one.",
        ].join("\n"),
      },
    },
    chat: {
      summary: { vi: "Nối chat trong game với một kênh", en: "Share the chat of the game with a channel" },
      details: {
        vi: [
          "`/mc-server chat enabled:true` trong một kênh để nối chat của game với kênh đó. Cần Manage Server.",
          "",
          "- Kênh thấy những gì người chơi viết, ai vào, ai ra, ai chết và ai đạt thành tựu.",
          "- Ai viết được trong kênh thì nói chuyện được với người chơi, kể cả người không có trong whitelist.",
          "- Chỉ hoạt động khi server Minecraft đang chạy một world của server Discord này.",
          "- Mỗi server Discord nối được một kênh. Chạy lại trong kênh khác là chuyển sang kênh đó.",
          "- `enabled:false` để ngừng nối.",
          "",
          "Bot cần quyền xem kênh và gửi tin nhắn trong kênh đó.",
        ].join("\n"),
        en: [
          "`/mc-server chat enabled:true` in a channel shares the chat of the game with it. Needs Manage Server.",
          "",
          "- The channel sees what the players write, who joins, leaves, dies and makes an advancement.",
          "- Everyone who can write in the channel talks to the players, even out of the whitelist.",
          "- It works only while the Minecraft server runs a world of this Discord server.",
          "- Each Discord server shares with one channel. Running it in another channel moves it there.",
          "- `enabled:false` stops sharing.",
          "",
          "The bot needs to see the channel and send messages in it.",
        ].join("\n"),
      },
    },
    console: {
      summary: { vi: "Chạy lệnh và xem log của server", en: "Run commands and read the log of the server" },
      commands: ["cmd", "log"],
      details: {
        vi: [
          "- `cmd command:<lệnh>`: chạy một lệnh trong console của server, như `whitelist add Steve`.",
          "- `log [lines]`: xem các dòng cuối của log server, mặc định 30 dòng. Chỉ trong console và web panel.",
          "",
          "**Trên Discord**, `cmd` cần Manage Server, chỉ chạy khi server đang chạy world của server Discord này,",
          "và chỉ cho phép: `list`, `say`, `whitelist add/remove/list`, `time set/query`, `weather`.",
          "Console của server có quyền op, nên các lệnh khác chỉ chạy được từ console và web panel.",
        ].join("\n"),
        en: [
          "- `cmd command:<command>`: runs a command in the console of the server, like `whitelist add Steve`.",
          "- `log [lines]`: the last lines of the log of the server, 30 by default. Only the console and web panel.",
          "",
          "**On Discord**, `cmd` needs Manage Server, works only while the server runs a world of this Discord server,",
          "and allows only `list`, `say`, `whitelist add/remove/list`, `time set/query` and `weather`.",
          "The console of the server runs as op, so the others only run from the console and the web panel.",
        ].join("\n"),
      },
    },
  },
};

import type { GroupHelp } from "../../utils/command/groupHelp";

export const MC_VERSION_HELP: GroupHelp = {
  overview: {
    vi: [
      "Xem và đổi phiên bản của từng world Minecraft. Bot tải server chính thức từ danh sách phiên bản của Mojang.",
      "",
      "Mỗi world có phiên bản riêng, ghi trong `bot-world.json` của nó. World chưa có phiên bản thì lấy bản phát " +
        "hành mới nhất khi bật lần đầu, rồi giữ nguyên bản đó.",
      "",
      "- `current [world]`: phiên bản của world, bản phát hành mới nhất, và phiên bản Java tìm thấy so với Java " +
        "cần có.",
      "- `list [snapshots]`: 20 phiên bản mới nhất. `snapshots:true` tính cả snapshot và pre-release.",
      "- `install version:<phiên bản> [world]`: đặt world lên một phiên bản, như `1.21.4`.",
      "- `update [world]`: đặt world lên bản phát hành mới nhất.",
      "",
      "Không có `world` thì là world vừa được bật gần nhất ở server Discord này, hoặc world duy nhất của nó.",
      "",
      "**Quy tắc**:",
      "- `install` và `update` cần Manage Server, và không chạy khi server Minecraft **đang chạy** world đó,",
      "  khi đang tải một phiên bản, hoặc khi bot dùng jar riêng của chủ bot.",
      "- Trên Discord chỉ lên được bản mới hơn. Về bản cũ hơn chỉ làm được từ console,",
      "  vì Minecraft không mở được world đã lưu bằng bản mới hơn.",
      "- Mỗi phiên bản cần một phiên bản Java đủ mới. `current` cho biết máy có đủ không.",
      "",
      "**Chỉ trong console**: `cached` xem các bản đã tải về (dùng lại không cần tải), `remove` xoá một bản " +
        "cho nhẹ ổ. World còn dùng bản đã xoá sẽ tải lại nó khi bật.",
    ].join("\n"),
    en: [
      "See and change the version of each Minecraft world. The bot downloads the official server from Mojang.",
      "",
      "Each world has its own version, kept in its `bot-world.json`. A world without one gets the latest release on " +
        "its first start, and keeps it from then.",
      "",
      "- `current [world]`: the version of the world, the latest release, and the Java found against the one " +
        "needed.",
      "- `list [snapshots]`: the 20 newest versions. `snapshots:true` counts the snapshots and pre-releases.",
      "- `install version:<version> [world]`: puts the world on a version, like `1.21.4`.",
      "- `update [world]`: puts the world on the latest release.",
      "",
      "Without `world`, it is the world last started from this Discord server, or its only world.",
      "",
      "**Rules**:",
      "- `install` and `update` need Manage Server, and are refused while the Minecraft server **runs** that",
      "  world, while a version is downloaded, or with a jar of the bot owner.",
      "- On Discord a version can only go up. Going back to an older one is only done from the console,",
      "  since Minecraft cannot load a world saved by a newer version.",
      "- Each version needs a recent enough Java. `current` tells if this computer has it.",
      "",
      "**Console only**: `cached` lists the downloaded versions (used again without download), `remove` deletes " +
        "one. A world still on it downloads it again at its next start.",
    ].join("\n"),
  },
};

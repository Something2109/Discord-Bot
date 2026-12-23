import type { GroupHelp } from "../../utils/command/groupHelp";

export const MC_VERSION_HELP: GroupHelp = {
  overview: {
    vi: [
      "Xem và đổi phiên bản của server Minecraft. Bot tải server chính thức từ danh sách phiên bản của Mojang.",
      "",
      "- `current`: phiên bản đang cài, bản phát hành mới nhất, và phiên bản Java tìm thấy so với Java cần có.",
      "- `list [snapshots]`: 20 phiên bản mới nhất. `snapshots:true` tính cả snapshot và pre-release.",
      "- `install version:<phiên bản>`: cài một phiên bản, như `1.21.4`.",
      "- `update`: cài bản phát hành mới nhất.",
      "",
      "**Quy tắc**:",
      "- `install` và `update` cần Manage Server, và chỉ chạy khi server Minecraft **đang tắt**.",
      "- Trên Discord chỉ lên được bản mới hơn. Về bản cũ hơn chỉ làm được từ console,",
      "  vì Minecraft không mở được world đã lưu bằng bản mới hơn.",
      "- Mỗi phiên bản cần một phiên bản Java đủ mới. `current` cho biết máy có đủ không.",
      "- Chưa có server nào thì bot tự tải bản phát hành mới nhất khi bật lần đầu.",
      "",
      "**Chỉ trong console**: `cached` xem các bản đã tải về (cài lại không cần tải), `remove` xoá một bản cho nhẹ ổ.",
    ].join("\n"),
    en: [
      "See and change the version of the Minecraft server. The bot downloads the official server from Mojang.",
      "",
      "- `current`: the version installed, the latest release, and the Java found against the one needed.",
      "- `list [snapshots]`: the 20 newest versions. `snapshots:true` counts the snapshots and pre-releases.",
      "- `install version:<version>`: installs a version, like `1.21.4`.",
      "- `update`: installs the latest release.",
      "",
      "**Rules**:",
      "- `install` and `update` need Manage Server, and only run while the Minecraft server is **stopped**.",
      "- On Discord a version can only go up. Going back to an older one is only done from the console,",
      "  since Minecraft cannot load a world saved by a newer version.",
      "- Each version needs a recent enough Java. `current` tells if this computer has it.",
      "- With no server yet, the bot downloads the latest release on the first start.",
      "",
      "**Console only**: `cached` lists the downloaded versions (installed again without download), `remove` deletes " +
        "one.",
    ].join("\n"),
  },
};

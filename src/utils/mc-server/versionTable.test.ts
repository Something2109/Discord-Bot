import assert from "node:assert/strict";
import { versionTable } from "./versionTable";

const release = (id: string, releaseTime: string) => ({ id, type: "release", url: "", releaseTime });
const jar = (version: string, releaseTime?: string, more = {}) => ({
  version,
  sha1: "",
  size: 50,
  releaseTime,
  ...more,
});

describe("versionTable", () => {
  it("puts the downloaded versions first, newest release first, then the newest releases not downloaded", async () => {
    const table = await versionTable({
      cached: [
        jar("1.20.1", "2023-06-12T00:00:00Z", { java: 17 }),
        jar("1.21.4", "2024-12-03T00:00:00Z", { java: 21 }),
      ],
      versions: async () => [
        release("1.21.5", "2025-03-25T00:00:00Z"),
        release("1.21.4", "2024-12-03T00:00:00Z"),
        release("1.21.3", "2024-10-23T00:00:00Z"),
      ],
    });
    assert.deepEqual(
      table.versions.map((version) => [version.id, version.downloaded?.java]),
      [
        ["1.21.4", 21],
        ["1.20.1", 17],
        ["1.21.5", undefined],
        ["1.21.3", undefined],
      ]
    );
    assert.equal(table.versions[0].released, "2024-12-03T00:00:00Z");
    assert.equal(table.error, undefined);
  });

  it("lists at most 20 releases not downloaded", async () => {
    const releases = Array.from({ length: 30 }, (_, i) => release(`1.${30 - i}`, `20${String(50 - i)}-01-01`));
    const table = await versionTable({ cached: [], versions: async () => releases });
    assert.equal(table.versions.length, 20);
    assert.equal(table.versions[0].id, "1.30");
  });

  it("still lists the downloaded versions, with why, when Mojang cannot be reached", async () => {
    const table = await versionTable({
      cached: [jar("1.21.4"), jar("24w14a", "2024-04-03T00:00:00Z", { type: "snapshot" })],
      versions: async () => {
        throw new Error("getaddrinfo ENOTFOUND piston-meta.mojang.com");
      },
    });
    // A version stored by an older bot has no date, and goes last
    assert.deepEqual(table.versions.map((version) => [version.id, version.type]), [
      ["24w14a", "snapshot"],
      ["1.21.4", "release"],
    ]);
    assert.match(table.error ?? "", /Cannot reach Mojang: getaddrinfo ENOTFOUND/);
  });
});

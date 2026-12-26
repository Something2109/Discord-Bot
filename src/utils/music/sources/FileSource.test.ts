import assert from "node:assert/strict";
import http from "node:http";
import { AddressInfo } from "node:net";
import { FileSource } from "./FileSource";
import { openFile } from "./publicFile";

/** A silent WAV file of so many seconds, with a title and an artist when given. */
function wav(seconds: number, title = "", artist = "") {
  const chunk = (id: string, content: Buffer) => {
    const size = Buffer.alloc(4);
    size.writeUInt32LE(content.length);
    return Buffer.concat([Buffer.from(id), size, content, Buffer.alloc(content.length % 2)]);
  };
  const format = Buffer.alloc(16);
  format.writeUInt16LE(1, 0);
  format.writeUInt16LE(1, 2);
  format.writeUInt32LE(8000, 4);
  format.writeUInt32LE(16000, 8);
  format.writeUInt16LE(2, 12);
  format.writeUInt16LE(16, 14);
  const tags = Buffer.concat([
    Buffer.from("INFO"),
    ...(title ? [chunk("INAM", Buffer.from(title))] : []),
    ...(artist ? [chunk("IART", Buffer.from(artist))] : []),
  ]);
  const silence = chunk("data", Buffer.alloc(16000 * seconds));
  const parts = [Buffer.from("WAVE"), chunk("fmt ", format), chunk("LIST", tags), silence];
  return chunk("RIFF", Buffer.concat(parts));
}

describe("FileSource", function () {
  this.timeout(10_000);
  let server: http.Server;
  let base: string;
  let closed: number;
  const source = new FileSource((link) => openFile(link, () => true));

  before((done) => {
    server = http.createServer((req, res) => {
      res.on("close", () => closed++);
      if (req.url === "/tagged.wav") return res.end(wav(3, "Bài A", "Ann"));
      if (req.url?.startsWith("/My%20song")) return res.end(wav(2));
      if (req.url === "/page.mp3") return res.end("<html>not a song</html>");
      // A playlist sending FFmpeg to an address of the network
      if (req.url === "/evil.mp3") return res.end(`#EXTM3U\n#EXTINF:5,\n${base}/inside\n#EXT-X-ENDLIST\n`);
      if (req.url === "/cut.wav") {
        const file = wav(60);
        res.writeHead(200, { "content-length": file.length });
        return res.write(file.subarray(0, 200_000), () => setTimeout(() => res.destroy(), 100));
      }
      // Like a radio, that never ends
      if (req.url === "/radio.wav") {
        res.write(wav(60).subarray(0, 100_000));
        const sending = setInterval(() => res.write(Buffer.alloc(16_000)), 20);
        return res.on("close", () => clearInterval(sending));
      }
      res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1", () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });
  beforeEach(() => (closed = 0));

  const play = async (file: string, start?: number) => {
    const { stream, opus } = await source.stream({ url: `${base}/${file}`, title: "" }, start);
    assert.equal(opus, true);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
  };

  it("takes the links of audio files only", () => {
    for (const link of [
      "https://example.com/song.mp3",
      " http://example.com/a/b.OGG?token=1.2#t ",
      "https://cdn.discordapp.com/attachments/1/2/voice.m4a?ex=1",
    ]) {
      assert.equal(source.handles(link), true, link);
    }
    for (const link of [
      "https://example.com/", "https://example.com/?file=a.mp3", "ftp://example.com/a.mp3", "file:///C:/a.mp3",
      "song.mp3", "never gonna.mp3", "https://example.com/a.exe",
    ]) {
      assert.equal(source.handles(link), false, link);
    }
  });

  it("finds the title, the artist and the whole length in the file", async () => {
    const url = `${base}/tagged.wav`;
    assert.deepEqual(await source.find(` ${url} `), [{ url, title: "Ann - Bài A", length: 3 }]);
  });

  it("names a file without a title after the file", async () => {
    const [song] = await source.find(`${base}/My%20song_1.wav?x=1`);
    assert.equal(song.title, "My song_1");
    assert.equal(song.length, 2);
  });

  it("refuses what is not audio, and opens no address written in the file", async () => {
    await assert.rejects(source.find(`${base}/page.mp3`), /not an audio file/);
    await assert.rejects(source.find(`${base}/evil.mp3`), /not an audio file/);
    await assert.rejects(source.find(`${base}/gone.mp3`), /404/);
  });

  it("takes a radio without a length, and stops reading it", async () => {
    const radio = new FileSource((link) => openFile(link, () => true), 1500);
    const [song] = await radio.find(`${base}/radio.wav`);
    assert.deepEqual(song, { url: `${base}/radio.wav`, title: "radio" });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(closed, 1);
  });

  it("plays the file as Opus, from the second of a seek", async () => {
    const whole = await play("tagged.wav");
    // The first bytes of a WebM file
    assert.equal(whole.subarray(0, 4).toString("hex"), "1a45dfa3");
    const rest = await play("tagged.wav", 2);
    assert.ok(rest.length > 0 && rest.length < whole.length, `${rest.length} of ${whole.length}`);
  });

  it("fails when the connection is cut, instead of ending as if the song was over", async () => {
    await assert.rejects(play("cut.wav"), /cut/);
  });

  it("closes the connection of a song no longer read, like a skip", async () => {
    const { stream } = await source.stream({ url: `${base}/radio.wav`, title: "" });
    stream.destroy();
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(closed, 1);
  });
});

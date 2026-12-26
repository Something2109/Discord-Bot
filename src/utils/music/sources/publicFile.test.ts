import assert from "node:assert/strict";
import http from "node:http";
import { AddressInfo } from "node:net";
import { isPublicAddress, openFile } from "./publicFile";

describe("publicFile", () => {
  let server: http.Server;
  let base: string;
  let asked: string[];

  before((done) => {
    server = http.createServer((req, res) => {
      asked.push(`${req.headers.host} ${req.url}`);
      const to = req.url?.match(/^\/to\/(.*)/)?.[1];
      if (to) res.writeHead(302, { location: decodeURIComponent(to) }).end();
      else if (req.url === "/loop") res.writeHead(302, { location: "/loop" }).end();
      else if (req.url === "/file") res.end("content");
      else res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1", () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });
  after(() => server.close());
  beforeEach(() => (asked = []));

  /** Only this address of the computer, as if it was on the internet. */
  const here = (address: string) => address === "127.0.0.1";
  const read = async (link: string) => {
    let text = "";
    for await (const chunk of await openFile(link, here)) text += chunk;
    return text;
  };

  it("knows the addresses of the internet from those of a home or this computer", () => {
    for (const address of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1"]) {
      assert.equal(isPublicAddress(address), true, address);
    }
    for (const address of [
      "127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.20", "169.254.169.254", "100.101.102.103", "0.0.0.0",
      "224.0.0.1", "255.255.255.255", "::1", "fd7a:115c::1", "::ffff:127.0.0.1", "2001:4860::8888", "nothing",
    ]) {
      assert.equal(isPublicAddress(address), false, address);
    }
  });

  it("refuses this computer and the home network, however the address is written", async () => {
    const { port } = new URL(base);
    for (const host of ["127.0.0.1", "localhost", "2130706433", "0x7f.1", "[::1]", "[::ffff:127.0.0.1]"]) {
      await assert.rejects(openFile(`http://${host}:${port}/file`), /not on the internet/, host);
    }
    assert.deepEqual(asked, []);
  });

  it("reads a file, following where it moved", async () => {
    assert.equal(await read(`${base}/file`), "content");
    assert.equal(await read(`${base}/to/%2Ffile`), "content");
  });

  it("refuses a link that moves to a private address or to another protocol", async () => {
    const { port } = new URL(base);
    const inside = encodeURIComponent(`http://127.0.0.2:${port}/file`);
    await assert.rejects(read(`${base}/to/${inside}`), /not on the internet/);
    await assert.rejects(read(`${base}/to/${encodeURIComponent("file:///C:/secret")}`), /not a web link/);
    assert.ok(asked.every((item) => item.startsWith("127.0.0.1:")));
  });

  it("gives up on a link moving in circles, and says what the server answered", async () => {
    await assert.rejects(read(`${base}/loop`), /too many times/);
    assert.ok(asked.length < 10);
    await assert.rejects(read(`${base}/gone`), /404/);
  });
});

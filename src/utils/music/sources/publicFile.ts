import dns from "node:dns";
import http, { IncomingMessage } from "node:http";
import https from "node:https";
import { BlockList, isIP, LookupFunction } from "node:net";

const MAX_REDIRECTS = 5;
/** How long a server has to answer, in milliseconds. */
const ANSWER_TIME = 10_000;

/** This computer, the home network, Tailscale, and what is not the address of one computer. */
const PRIVATE = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  PRIVATE.addSubnet(network, prefix);
}

/**
 * True for an IPv4 address of the internet. IPv6 is always refused: the devices
 * of a home have public addresses there, which nothing tells from the others.
 */
function isPublicAddress(address: string): boolean {
  return isIP(address) === 4 && !PRIVATE.check(address);
}

const refused = (host: string) => new Error(`${host} is not on the internet`);

/** Ask for one address, connecting only to the one checked: asking the name again could give another. */
function request(url: URL, isAllowed: (address: string) => boolean): Promise<IncomingMessage> {
  const lookup: LookupFunction = (host, options, callback) =>
    dns.lookup(host, { family: 4, all: true }, (error, addresses) => {
      if (error) return callback(error, "");
      if (!addresses.length || !addresses.every(({ address }) => isAllowed(address))) {
        return callback(refused(host), "");
      }
      if (options.all) callback(null, addresses);
      else callback(null, addresses[0].address, 4);
    });

  return new Promise((resolve, reject) => {
    if (!/^https?:$/.test(url.protocol)) return reject(new Error(`${url.protocol} is not a web link`));
    // An address is connected to without any lookup
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) && !isAllowed(host)) return reject(refused(host));

    const { get } = url.protocol === "https:" ? https : http;
    const headers = { "user-agent": "Mozilla/5.0 (compatible; music player)", "accept-encoding": "identity" };
    const asking = get(url, { lookup, headers, agent: false }, (response) => {
      // A song is read as slowly as it plays
      asking.setTimeout(0);
      resolve(response);
    });
    asking.setTimeout(ANSWER_TIME, () => asking.destroy(new Error(`${host} does not answer`)));
    asking.on("error", reject);
  });
}

/**
 * Read a file of the internet for someone else: never one of this computer or its network,
 * which the link, its name or a redirect could lead to.
 * @param isAllowed Which addresses may be read, others in the tests.
 * @throws Why the file cannot be read.
 */
async function openFile(link: string, isAllowed = isPublicAddress): Promise<IncomingMessage> {
  let url = new URL(link);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const response = await request(url, isAllowed);
    const { statusCode = 0, headers } = response;
    if (statusCode === 200) return response;

    response.on("error", () => {});
    response.destroy();
    if (statusCode < 300 || statusCode >= 400 || !headers.location) {
      throw new Error(`${url.hostname} answered ${statusCode}`);
    }
    url = new URL(headers.location, url);
  }
  throw new Error("The link moves too many times");
}

export { isPublicAddress, openFile };

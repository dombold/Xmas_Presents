// Fetches a wishlist link's page to find its preview picture. Runs on the server with a URL a
// family member pasted, so it's locked down against reaching anything but the public internet:
// - http(s) on the default ports only;
// - every DNS answer is checked inside the connection's own lookup (so a hostname can't switch to
//   a private address between the check and the connect), redirects included;
// - at most 3 redirects, 5 s overall, and only the first 1 MB of the page is read.
// Any failure just means no picture.
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import zlib from "node:zlib";
import { findPreviewImage } from "./previewImage";

const TIMEOUT_MS = 5_000;
const MAX_BYTES = 1_000_000;
const MAX_REDIRECTS = 3;

const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3], // multicast + reserved
] as const) {
  blocked.addSubnet(addr, prefix, "ipv4");
}
for (const [addr, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
] as const) {
  blocked.addSubnet(addr, prefix, "ipv6");
}

/** True for loopback, private, link-local and other non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  const family = net.isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) return blocked.check(address, "ipv6");
  return true;
}

/** dns.lookup that refuses non-public addresses; used as the socket's own lookup. */
const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = (addresses as dns.LookupAddress[]).filter((a) => !isPrivateAddress(a.address));
    if (list.length === 0 || list.length !== (addresses as dns.LookupAddress[]).length) {
      return callback(new Error("Blocked address"), "", 0);
    }
    if (options.all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

type Page = { html: string; finalUrl: string };

function requestOnce(url: URL, deadline: number): Promise<{ status: number; location?: string; page?: Page }> {
  return new Promise((resolve, reject) => {
    if ((url.protocol !== "http:" && url.protocol !== "https:") || (url.port && url.port !== "80" && url.port !== "443")) {
      return reject(new Error("Unsupported URL"));
    }
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateAddress(url.hostname.replace(/^\[|\]$/g, ""))) {
      return reject(new Error("Blocked address"));
    }
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: Math.max(1, deadline - Date.now()),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; FamilyPresentsLinkPreview/1.0)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "Accept-Language": "en-AU,en;q=0.9",
          "Accept-Encoding": "gzip, deflate, br",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ status, location: res.headers.location });
        }
        const type = String(res.headers["content-type"] ?? "");
        if (status !== 200 || !/html/i.test(type)) {
          res.resume();
          return resolve({ status });
        }
        const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
        const stream =
          encoding === "gzip"
            ? res.pipe(zlib.createGunzip())
            : encoding === "deflate"
              ? res.pipe(zlib.createInflate())
              : encoding === "br"
                ? res.pipe(zlib.createBrotliDecompress())
                : res;
        const chunks: Buffer[] = [];
        let size = 0;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          req.destroy();
          resolve({ status, page: { html: Buffer.concat(chunks).toString("utf8"), finalUrl: url.toString() } });
        };
        stream.on("data", (c: Buffer) => {
          chunks.push(c);
          size += c.length;
          // The preview tags are near the top; stop reading once we have plenty.
          if (size >= MAX_BYTES) finish();
        });
        stream.on("end", finish);
        stream.on("error", (e) => (done ? undefined : reject(e)));
      },
    );
    req.on("timeout", () => req.destroy(new Error("Timed out")));
    req.on("error", reject);
    req.end();
  });
}

/** The preview picture for a product link (absolute https URL), or null if there isn't one or anything goes wrong. */
export async function fetchPreviewImage(link: string): Promise<string | null> {
  const deadline = Date.now() + TIMEOUT_MS;
  try {
    let url = new URL(link);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (Date.now() >= deadline) return null;
      const res = await requestOnce(url, deadline);
      if (res.location) {
        url = new URL(res.location, url);
        continue;
      }
      return res.page ? findPreviewImage(res.page.html, res.page.finalUrl) : null;
    }
    return null;
  } catch {
    return null;
  }
}

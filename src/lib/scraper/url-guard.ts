import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

// Everything that is not a public internet address (loopback, private,
// link-local incl. cloud metadata, carrier NAT, multicast and reserved).
// BlockList also matches IPv4 addresses written as IPv6 (::ffff:127.0.0.1).
const NON_PUBLIC_ADDRESSES = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  NON_PUBLIC_ADDRESSES.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  NON_PUBLIC_ADDRESSES.addSubnet(network, prefix, "ipv6");
}

const INTERNAL_HOSTNAME = /(^|\.)(localhost|local|internal)$/;

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 0) return false;
  return !NON_PUBLIC_ADDRESSES.check(address, version === 6 ? "ipv6" : "ipv4");
}

/**
 * Returns the normalized URL when it may be fetched, or null when it is not
 * HTTP(S) or points to an internal address.
 */
export async function getSafeUrl(url: string): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(parsed.protocol)) return null;

  // URL keeps the brackets around an IPv6 host and a trailing root dot
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(hostname)) {
    return isPublicAddress(hostname) ? parsed.toString() : null;
  }
  if (INTERNAL_HOSTNAME.test(hostname)) return null;

  try {
    const addresses = await lookup(hostname, { all: true });
    if (addresses.some(({ address }) => !isPublicAddress(address))) return null;
  } catch {
    // Unknown host: let the fetch itself fail with a network error
  }
  return parsed.toString();
}

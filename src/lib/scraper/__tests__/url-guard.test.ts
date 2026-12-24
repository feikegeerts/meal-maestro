const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));

vi.mock("node:dns/promises", () => ({ default: { lookup }, lookup }));

import { getSafeUrl } from "../url-guard";

describe("getSafeUrl", () => {
  beforeEach(() => {
    lookup.mockReset().mockResolvedValue([{ address: "93.184.215.14", family: 4 }]);
  });

  it("accepts public hosts and addresses", async () => {
    expect(await getSafeUrl("https://example.com/recept")).toBe(
      "https://example.com/recept"
    );
    expect(await getSafeUrl("http://93.184.215.14/")).toBe("http://93.184.215.14/");
    expect(await getSafeUrl("http://[2606:2800:21f::1]/")).not.toBeNull();
  });

  it("does not mistake a public name for an internal one", async () => {
    expect(await getSafeUrl("https://www.localfood.nl/")).not.toBeNull();
    expect(await getSafeUrl("https://10.recepten.nl/")).not.toBeNull();
  });

  it.each([
    "http://localhost:3000/",
    "http://app.localhost/",
    "http://nas.local/",
    "http://metadata.google.internal/",
    "http://localhost./",
    "http://127.0.0.1/",
    "http://2130706433/", // 127.0.0.1 as one number
    "http://0.0.0.0/",
    "http://10.0.0.1/",
    "http://172.16.0.1/",
    "http://192.168.1.1/",
    "http://100.64.0.1/",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00::1]/",
    "http://[fe80::1]/",
    "ftp://example.com/",
    "file:///etc/passwd",
    "geen url",
  ])("blocks %s", async (url) => {
    expect(await getSafeUrl(url)).toBeNull();
  });

  it("blocks a host when any of its addresses is internal", async () => {
    lookup.mockResolvedValue([
      { address: "93.184.215.14", family: 4 },
      { address: "fd00::1", family: 6 },
    ]);
    expect(await getSafeUrl("https://rebind.example.com/")).toBeNull();
  });

  it("leaves an unknown host to the fetch", async () => {
    lookup.mockRejectedValue(new Error("ENOTFOUND"));
    expect(await getSafeUrl("https://bestaat-niet.example/")).toBe(
      "https://bestaat-niet.example/"
    );
  });
});

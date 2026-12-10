import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BlockedAddressError, createPinnedFetch } from "@/lib/net/pinned-fetch";
import { isPrivateAddress } from "@/lib/net/safe-fetch";

let server: Server;
let port = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === "/gzip") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-encoding": "gzip" });
      res.end(gzipSync("<h1>Grüße</h1>"));
    } else if (req.url === "/weiter") {
      res.writeHead(302, { location: "/ziel" });
      res.end();
    } else {
      res.writeHead(200, { "content-type": "text/html", "x-test": "1" });
      res.end("<p>ok</p>");
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("DNS-gebundener Abruf", () => {
  it("lehnt Hostnamen ab, die beim Verbinden auf private Adressen zeigen (Rebinding-Schutz)", async () => {
    const pinned = createPinnedFetch(isPrivateAddress);
    await expect(pinned(`http://localhost:${port}/`)).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(pinned(`http://127.0.0.1:${port}/`)).rejects.toBeInstanceOf(BlockedAddressError);
  });

  it("liefert eine Response mit Status, Kopfzeilen und entpacktem Inhalt", async () => {
    const open = createPinnedFetch(() => false);
    const res = await open(`http://localhost:${port}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-test")).toBe("1");
    expect(await res.text()).toBe("<p>ok</p>");
    const gz = await open(`http://localhost:${port}/gzip`);
    expect(gz.headers.get("content-encoding")).toBeNull();
    expect(await gz.text()).toBe("<h1>Grüße</h1>");
  });

  it("folgt Weiterleitungen nicht selbst", async () => {
    const res = await createPinnedFetch(() => false)(`http://localhost:${port}/weiter`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/ziel");
  });
});

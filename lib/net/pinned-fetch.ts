import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

/**
 * fetch-ähnlicher Abruf, der die DNS-Prüfung **beim Verbindungsaufbau** macht (Schutz vor
 * DNS-Rebinding): Die IP, mit der wirklich verbunden wird, stammt aus derselben Auflösung, die
 * geprüft wurde. Eine zweite, manipulierte Antwort des DNS-Servers kann so nicht mehr auf eine
 * interne Adresse umlenken.
 *
 * Bewusst ohne zusätzliche Bibliothek (node:http/https). Folgt keinen Weiterleitungen –
 * das erledigt fetchPage selbst, Schritt für Schritt geprüft.
 */

export type AddressCheck = (ip: string) => boolean;

export class BlockedAddressError extends Error {
  constructor(readonly hostname: string) {
    super(`Die Seite ${hostname} zeigt auf eine private Adresse.`);
    this.name = "BlockedAddressError";
  }
}

/** lookup-Funktion für node:http, die private Ziele ablehnt. */
export function guardedLookup(isBlocked: AddressCheck): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses: LookupAddress[]) => {
      if (error) return callback(error, "", 4);
      if (addresses.length === 0 || addresses.some((a) => isBlocked(a.address))) {
        return callback(Object.assign(new BlockedAddressError(hostname), { code: "EBLOCKED" }), "", 4);
      }
      if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
      callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

function decode(res: IncomingMessage): Readable {
  switch ((res.headers["content-encoding"] ?? "").toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return res.pipe(createGunzip());
    case "deflate":
      return res.pipe(createInflate());
    case "br":
      return res.pipe(createBrotliDecompress());
    default:
      return res;
  }
}

export function createPinnedFetch(isBlocked: AddressCheck): typeof fetch {
  const lookup = guardedLookup(isBlocked);
  return ((input: string | URL | Request, init: RequestInit = {}) =>
    new Promise<Response>((resolve, reject) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (isIP(host) && isBlocked(host)) return reject(new BlockedAddressError(host));
      const headers = Object.fromEntries(new Headers(init.headers).entries());
      headers["accept-encoding"] ??= "gzip, deflate, br";
      const request = (url.protocol === "https:" ? httpsRequest : httpRequest)(
        url,
        { method: init.method ?? "GET", headers, lookup, signal: init.signal ?? undefined },
        (res) => {
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (value === undefined) continue;
            for (const v of Array.isArray(value) ? value : [value]) responseHeaders.append(key, v);
          }
          // Inhalt ist bereits entpackt
          responseHeaders.delete("content-encoding");
          const status = res.statusCode ?? 500;
          const noBody = status === 204 || status === 304 || (status >= 300 && status < 400);
          if (noBody) res.resume();
          const body = noBody ? null : (Readable.toWeb(decode(res)) as ReadableStream<Uint8Array>);
          resolve(new Response(body, { status, statusText: res.statusMessage, headers: responseHeaders }));
        },
      );
      request.on("error", reject);
      request.end();
    })) as typeof fetch;
}

import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { fetchSource } from "../supabase/functions/_shared/collectors/fetch";
const nativeFetch = globalThis.fetch;
const content = Buffer.from("0123456789".repeat(1000));
let server: Server;
afterEach(() => {
  vi.unstubAllGlobals();
  server.closeAllConnections();
  server.close();
});
async function downloadFromStallingServer({ etags }: { etags: string[] }) {
  const ranges: (string | undefined)[] = [];
  server = createServer((request, response) => {
    const { range } = request.headers;
    const etag = etags[Math.min(ranges.length, etags.length - 1)] ?? "";
    const isFirst = ranges.length === 0;
    ranges.push(range);
    const canResume = range && request.headers["if-range"] === etag;
    const start = canResume ? Number(range.match(/\d+/)?.[0]) : 0;
    response.writeHead(canResume ? 206 : 200, {
      etag,
      "content-length": content.length - start,
      ...(canResume && {
        "content-range": `bytes ${start}-${content.length - 1}/${content.length}`,
      }),
    });
    if (isFirst) response.write(content.subarray(0, 4000));
    else response.end(content.subarray(start));
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = z.object({ port: z.number() }).parse(server.address());
  vi.stubGlobal("fetch", (_: string, init: RequestInit) =>
    nativeFetch(`http://127.0.0.1:${port}/`, init),
  );
  const bytes = await fetchSource({
    url: "https://data.assemblee-nationale.fr/test.zip",
    allowedHosts: ["data.assemblee-nationale.fr"],
    attemptMs: 200,
    timeoutMs: 5000,
  });
  return { ranges, bytes };
}
it("resumes a stalled download from the received bytes", async () => {
  const { ranges, bytes } = await downloadFromStallingServer({
    etags: ['"a"'],
  });
  expect(ranges).toEqual([undefined, "bytes=4000-"]);
  expect(Buffer.from(bytes).equals(content)).toBe(true);
});
it("restarts instead of mixing two versions when the file changed", async () => {
  const { bytes } = await downloadFromStallingServer({ etags: ['"a"', '"b"'] });
  expect(Buffer.from(bytes).equals(content)).toBe(true);
});

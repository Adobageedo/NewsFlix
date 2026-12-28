import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import type handler from "../../api/admin.ts";

const entrypoint = process.argv[2];
if (!entrypoint) throw Error("Missing compiled entrypoint");
const imported: unknown = await import(pathToFileURL(entrypoint).href);
const { default: handleAdmin } = z
  .object({
    default: z.custom<typeof handler>(
      (value: unknown) => typeof value === "function",
    ),
  })
  .parse(imported);
const server = createServer((request, response) => {
  void handleAdmin(request, response).catch(() => {
    response.statusCode = 500;
    response.end();
  });
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Missing HTTP port");
  const response = await fetch(`http://127.0.0.1:${address.port}/api/admin`, {
    method: "POST",
  });
  assert.equal(response.status, 401);
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body: unknown = await response.json();
  z.object({
    kind: z.literal("error"),
    code: z.literal("unauthenticated"),
  }).parse(body);
} finally {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

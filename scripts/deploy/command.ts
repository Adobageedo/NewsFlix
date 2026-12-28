import { spawn } from "node:child_process";
import { resolve } from "node:path";
import type { RunCommand } from "./types.ts";
function getChunkText(chunk: unknown) {
  if (typeof chunk === "string") return chunk;
  if (Buffer.isBuffer(chunk)) return chunk.toString("utf8");
  return "";
}
/** Runs the pinned CLI without a shell, keeping captured values out of the terminal. */
export function createVercelCommand({
  root,
  environment,
}: {
  root: string;
  environment: NodeJS.ProcessEnv;
}): RunCommand {
  const cli = resolve(root, "node_modules/vercel/dist/vc.js");
  return ({ args, input, isInteractive = false }) =>
    new Promise((resolveResult, reject) => {
      const child = spawn(process.execPath, [cli, ...args], {
        cwd: root,
        env: environment,
        stdio: isInteractive ? "inherit" : ["pipe", "pipe", "pipe"],
        shell: false,
      });
      let stdout = "";
      child.stdout?.on("data", (chunk: unknown) => {
        stdout += getChunkText(chunk);
        if (stdout.length > 4_000_000) {
          child.kill();
          reject(Error("La réponse Vercel dépasse la taille maximale."));
        }
      });
      child.stderr?.on("data", () => {});
      child.once("error", () =>
        reject(
          Error("Impossible de lancer le CLI Vercel local. Exécutez npm ci."),
        ),
      );
      child.once("close", (status) =>
        resolveResult({ status: status ?? 1, stdout }),
      );
      child.stdin?.on("error", () => {});
      child.stdin?.end(input);
    });
}

import { fetchSource } from "../../supabase/functions/_shared/collectors/fetch.ts";
import { auditOfficialArchive } from "../../supabase/functions/_shared/collectors/audit.ts";
import type { OfficialSource } from "../../supabase/functions/_shared/collectors/sources.ts";
import { z } from "zod";
import { assertInstanceOf } from "../../supabase/functions/_shared/contracts/utils.ts";

/** Checks every source and rejects the whole activation if any source fails validation. */
export async function checkOfficialSources({
  sources,
  report,
  download = fetchSource,
}: {
  sources: OfficialSource[];
  report: (message: string) => void;
  download?: typeof fetchSource;
}) {
  const results = [];
  const failures: string[] = [];
  for (const source of sources) {
    report(`Vérification : ${source.name}`);
    try {
      const bytes = await download({
        url: source.url,
        allowedHosts: [new URL(source.url).hostname],
        maxBytes: 60_000_000,
        timeoutMs: 120000,
      });
      const result = await auditOfficialArchive({ bytes, source });
      report(JSON.stringify({ source: source.name, ...result }));
      results.push({ source, result });
    } catch (error) {
      assertInstanceOf(error, Error);
      const detail =
        error instanceof z.ZodError
          ? error.issues
              .slice(0, 5)
              .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
              .join("; ")
          : error.message;
      failures.push(`${source.name} : ${detail}`);
    }
  }
  if (failures.length) throw Error(failures.join(" | "));
  return results;
}

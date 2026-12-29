import { fetchSource } from "../../supabase/functions/_shared/collectors/fetch.ts";
import { auditOfficialArchive } from "../../supabase/functions/_shared/collectors/audit.ts";
import type { OfficialSource } from "../../supabase/functions/_shared/collectors/sources.ts";
import { z } from "zod";
import { assertInstanceOf } from "../../supabase/functions/_shared/contracts/utils.ts";

/** Downloads and validates all sources without changing remote configuration. */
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
  for (const source of sources) {
    report(`Vérification : ${source.name}`);
    const bytes = await download({
      url: source.url,
      allowedHosts: [new URL(source.url).hostname],
      maxBytes: 60_000_000,
    });
    const result = await auditOfficialArchive({ bytes, source }).catch(
      (error) => {
        assertInstanceOf(error, Error);
        const detail =
          error instanceof z.ZodError
            ? error.issues
                .slice(0, 5)
                .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
                .join("; ")
            : error.message;
        throw Error(`${source.name} : ${detail}`);
      },
    );
    report(JSON.stringify({ source: source.name, ...result }));
    results.push({ source, result });
  }
  return results;
}

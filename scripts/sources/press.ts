import { fetchSource } from "../../supabase/functions/_shared/collectors/fetch.ts";
import { parseFeed } from "../../supabase/functions/_shared/collectors.ts";
import type { PressSource } from "../../supabase/functions/_shared/collectors/press.ts";
import { assertInstanceOf } from "../../supabase/functions/_shared/contracts/utils.ts";
async function checkPressSource({
  source,
  download,
}: {
  source: PressSource;
  download: typeof fetchSource;
}) {
  try {
    const bytes = await download({
      url: source.url,
      allowedHosts: [new URL(source.url).hostname],
      timeoutMs: 20000,
    });
    const entries = parseFeed(new TextDecoder().decode(bytes));
    if (!entries.some((entry) => entry.content)) throw Error("empty_feed");
    return { source, isValid: true, detail: `${entries.length} articles` };
  } catch (error) {
    assertInstanceOf(error, Error);
    return { source, isValid: false, detail: error.message.slice(0, 200) };
  }
}
/** Keeps readable feeds and reports the others, so one unavailable publisher does not block the rest. */
export async function selectPressSources({
  sources,
  report,
  download = fetchSource,
}: {
  sources: PressSource[];
  report: (message: string) => void;
  download?: typeof fetchSource;
}) {
  const results = await Promise.all(
    sources.map((source) => checkPressSource({ source, download })),
  );
  for (const { source, isValid, detail } of results)
    report(`${isValid ? "OK" : "IGNORÉ"} ${source.name} : ${detail}`);
  const valid = results.filter((result) => result.isValid);
  if (!valid.length) throw Error("Aucun flux de presse lisible.");
  return valid.map((result) => result.source);
}

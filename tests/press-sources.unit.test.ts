import { expect, it, vi } from "vitest";
import { selectPressSources } from "../scripts/sources/press";
it("ignores an unavailable feed without blocking the others", async () => {
  const sources = [
    { name: "A", url: "https://a.example/rss" },
    { name: "B", url: "https://b.example/rss" },
  ];
  const report = vi.fn();
  const selected = await selectPressSources({
    sources,
    report,
    download: async ({ url }) => {
      if (url.includes("b.example")) throw Error("source_http_404");
      return new TextEncoder().encode(
        "<rss><channel><item><title>T</title><link>https://a.example/1</link><description>Texte</description></item></channel></rss>",
      );
    },
  });
  expect(selected).toEqual([sources[0]]);
  expect(report).toHaveBeenCalledWith("IGNORÉ B : source_http_404");
});

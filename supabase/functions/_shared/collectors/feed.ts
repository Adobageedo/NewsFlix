import { XMLParser } from "fast-xml-parser";
import { FeedSchema } from "./schemas.ts";
import { getCanonicalUrl } from "../domain.ts";
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  processEntities: false,
});
/** Parses RSS or Atom entries without fetching their original articles. */
export function parseFeed(xml: string) {
  const feed = FeedSchema.parse(parser.parse(xml));
  const entries = feed.rss?.channel.item ?? feed.feed?.entry ?? [];
  return entries.map((item) => {
    const link =
      typeof item.link === "string"
        ? item.link
        : item.link.find(
            (link) => !link["@_rel"] || link["@_rel"] === "alternate",
          )?.["@_href"];
    if (!link) throw Error("held:feed_link_missing");
    return {
      url: getCanonicalUrl(link),
      title: item.title,
      content: item.description ?? item.summary ?? "",
      date: item.pubDate ?? item.updated ?? null,
      author: item["dc:creator"] ?? item.author?.name ?? null,
    };
  });
}
/** Extracts explicit legislative references from the collected text. */
export function extractMeasureRefs(text: string) {
  return [
    ...new Set(text.match(/(?:PION|PRJL|TEXTE|AMEND)[A-Z0-9_-]{6,}/g) ?? []),
  ];
}

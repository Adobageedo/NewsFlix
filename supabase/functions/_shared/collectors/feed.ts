import { XMLParser } from "fast-xml-parser";
import { FeedSchema } from "./schemas.ts";
import { getCanonicalUrl } from "../domain.ts";
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  processEntities: false,
});
const namedEntities: Record<string, string> = {
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  amp: "&",
};
function decodeEntities(text: string) {
  return text.replace(
    /&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]+));/gi,
    (...match) => {
      const [entity, decimal, hexadecimal, name] = match;
      if (name) return namedEntities[name.toLowerCase()] ?? entity;
      const code = decimal ? Number(decimal) : parseInt(hexadecimal, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    },
  );
}
function getPlainText(html: string) {
  const text = html
    .replace(/<\/(?:p|div|li|h\d)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(text)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n\s*/g, "\n")
    .trim();
}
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
    const html = decodeEntities(item.description ?? item.summary ?? "");
    return {
      url: getCanonicalUrl(decodeEntities(link)),
      title: decodeEntities(item.title),
      content: getPlainText(html),
      measureRefs: extractMeasureRefs(html),
      date: item.pubDate ?? item.updated ?? null,
      author: item["dc:creator"] ?? item.author?.name ?? null,
    };
  });
}
/** Extracts explicit legislative references and links to official scrutiny pages. */
export function extractMeasureRefs(text: string) {
  const links = text.matchAll(
    /https:\/\/www\.assemblee-nationale\.fr\/dyn\/(\d{1,3})\/scrutins\/(\d{1,6})(?!\d)/g,
  );
  return [
    ...new Set([
      ...(text.match(/(?:PION|PRJL|TEXTE|AMEND)[A-Z0-9_-]{6,}/g) ?? []),
      ...[...links].map(
        ([, legislature, number]) => `VTANR5L${legislature}V${number}`,
      ),
    ]),
  ];
}

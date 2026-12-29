import { RecentArticlesSchema } from "../contracts/schemas.ts";
import type { RecentArticle, Store } from "../contracts/types.ts";
const dayMs = 86_400_000;
const maxGapDays = 2;
const minCorpusSize = 50;
// Calibrated on 588 real articles: a word found nowhere else counts for 1, a common word for almost 0.
const minScore = 4.2;
const minSharedTitleWords = 3;
const commonWords = new Set(
  "alors apres avant avec avoir cette comme contre dans depuis deux dont elle entre etre faire fait leur leurs mais meme moins nous plus pour quand quel quelle sans selon sera sont sous tout tous toute trois vers votre vous aussi autre autres encore ainsi lundi mardi mercredi jeudi vendredi samedi dimanche".split(
    " ",
  ),
);
function getWords(text: string) {
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3 && !commonWords.has(word));
  return new Set(words.map((word) => word.replace(/(?:es|s|x|e)$/, "")));
}
function indexArticles(articles: RecentArticle[]) {
  const indexed = articles.map((article) => ({
    ...article,
    published: Date.parse(article.date ?? ""),
    titleWords: getWords(article.title),
    words: getWords(`${article.title} ${article.excerpt}`),
  }));
  const frequencies = new Map<string, number>();
  for (const { words } of indexed)
    for (const word of words)
      frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
  return { indexed, frequencies };
}
/** Finds articles from other publishers on the subject of each article that cites an official vote. */
export function findRelatedArticles(articles: RecentArticle[]) {
  const anchorIds = new Set(
    articles.filter((item) => item.measureRefs.length).map((item) => item.id),
  );
  if (!anchorIds.size || articles.length < minCorpusSize) return [];
  const { indexed, frequencies } = indexArticles(articles);
  const getWeight = (word: string) =>
    1 - Math.log(frequencies.get(word) ?? 1) / Math.log(indexed.length);
  const candidates = indexed.filter((item) => !anchorIds.has(item.id));
  return indexed
    .filter((item) => anchorIds.has(item.id))
    .flatMap((anchor) =>
      candidates.flatMap((candidate) => {
        const gap = Math.abs(candidate.published - anchor.published) / dayMs;
        // An unknown date gives NaN, which must not pass.
        if (candidate.origin === anchor.origin || !(gap <= maxGapDays))
          return [];
        const shared = [...candidate.words].filter((word) =>
          anchor.words.has(word),
        );
        const titleCount = shared.filter((word) =>
          candidate.titleWords.has(word),
        ).length;
        const score = shared.reduce((sum, word) => sum + getWeight(word), 0);
        if (titleCount < minSharedTitleWords || score < minScore) return [];
        return [{ anchorId: anchor.id, articleId: candidate.id, score }];
      }),
    )
    .sort((left, right) => right.score - left.score);
}
/** Links recent press coverage to the articles that cite an official vote. */
export async function linkRelatedArticles(store: Store) {
  const articles = RecentArticlesSchema.parse(
    await store.rpc({ name: "recent_articles", args: {} }),
  );
  const links = findRelatedArticles(articles);
  if (links.length)
    await store.rpc({ name: "link_articles", args: { p_links: links } });
}

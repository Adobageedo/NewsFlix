import { expect, it } from "vitest";
import { findRelatedArticles } from "../supabase/functions/_shared/pipeline/related";
import type { RecentArticle } from "../supabase/functions/_shared/contracts/types";
const date = "2026-12-17T13:00:00+01:00";
function createArticle(input: Partial<RecentArticle>): RecentArticle {
  return {
    id: "article",
    origin: "Le Journal",
    title: "",
    excerpt: "",
    date,
    measureRefs: [],
    ...input,
  };
}
const corpus = Array.from({ length: 100 }, (_, index) =>
  createArticle({
    id: `other-${index}`,
    title: `Assemblée nationale projet sujet${index}`,
  }),
);
const anchor = createArticle({
  id: "lcp",
  origin: "LCP",
  title: "Logement : le projet de loi sur les passoires énergétiques adopté",
  excerpt: "Les députés ont voté la rénovation urbaine et le marché locatif.",
  measureRefs: ["VTANR5L17V1"],
});
const related = createArticle({
  id: "related",
  title: "Passoires énergétiques : le marché locatif relancé",
  excerpt: "Le logement et la rénovation urbaine au cœur du texte.",
});
function getLinkedIds(...articles: RecentArticle[]) {
  return findRelatedArticles([...corpus, anchor, ...articles]).map(
    ({ anchorId, articleId }) => [anchorId, articleId],
  );
}
it("links another publisher covering the same subject", () => {
  expect(getLinkedIds(related)).toEqual([["lcp", "related"]]);
});
it("rejects shared political vocabulary, distant dates and unknown dates", () => {
  expect(
    getLinkedIds(
      createArticle({ title: "Assemblée nationale : le projet de loi adopté" }),
      { ...related, date: "2026-12-21T13:00:00+01:00" },
      { ...related, date: null },
    ),
  ).toEqual([]);
});
it("ignores the same publisher and articles citing another vote", () => {
  expect(getLinkedIds({ ...related, origin: "LCP" })).toEqual([]);
  expect(getLinkedIds({ ...related, measureRefs: ["VTANR5L17V2"] })).toEqual(
    [],
  );
});

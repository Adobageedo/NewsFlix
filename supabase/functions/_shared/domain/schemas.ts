import { z } from "zod";
export const Evidence = z.object({
  versionId: z.string().uuid(),
  quote: z.string().min(12),
  author: z.string().min(1).nullable(),
});
export const Argument = z.object({
  actor: z.string(),
  scope: z.enum(["individual", "group"]),
  groupId: z.string().optional(),
  position: z.string(),
  detail: z.string(),
  nuance: z.string(),
  evidence: Evidence,
  collectiveEvidence: Evidence.optional(),
});
export const Article = z.object({
  id: z.string(),
  media: z.string(),
  date: z.string(),
  author: z.string().nullable(),
  kind: z.enum(["reported_fact", "analysis", "opinion", "quoted_statement"]),
  access: z.enum(["full", "preview", "unavailable"]),
  angle: z.string(),
  summary: z.string(),
  url: z.string().url(),
  origin: z.string(),
  evidence: Evidence,
});
export const Counts = z.object({
  for: z.number().int().nonnegative(),
  against: z.number().int().nonnegative(),
  abstain: z.number().int().nonnegative(),
  nonVoting: z.number().int().nonnegative(),
});
export const Group = Counts.extend({
  id: z.string(),
  name: z.string(),
  size: z.number().int().nonnegative(),
  nonAttached: z.boolean().default(false),
  arguments: z.array(Argument),
  members: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      groupAtVote: z.string(),
      party: z.string().nullable(),
      vote: z.enum(["for", "against", "abstain", "nonVoting"]),
      position: z.string(),
      arguments: z.array(Argument),
      source: z.string().url(),
    }),
  ),
});
export const Dossier = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
  category: z.string(),
  date: z.string(),
  title: z.string().min(5).max(110),
  intro: z.string().max(190),
  context: z.string().max(2400),
  illustration: z.enum(["housing", "water", "clothes", "care"]),
  articles: z.array(Article).min(2),
  arguments: z.array(Argument),
  relation: z.object({
    kind: z.enum(["direct", "neighbor", "historical", "none"]),
    chamber: z.string(),
    legislature: z.number().int(),
    dossierId: z.string(),
    textId: z.string(),
    textVersion: z.string(),
    measureId: z.string(),
    stage: z.string(),
    justification: z.string(),
    evidence: Evidence,
  }),
  vote: z
    .object({
      number: z.string(),
      date: z.string(),
      scope: z.string(),
      meaning: z.string(),
      legalEffect: z.string(),
      officialUrl: z.string().url(),
      totals: Counts,
      groups: z.array(Group),
      corrections: z.array(
        z.object({ text: z.string(), source: z.string().url() }),
      ),
    })
    .nullable(),
  sources: z.array(
    z.object({
      id: z.string().uuid(),
      hash: z.string(),
      url: z.string().url(),
    }),
  ),
});

/** The editorial part requested from the model; official records and sources are assembled by the server. */
export const DossierDraft = Dossier.omit({
  id: true,
  revision: true,
  vote: true,
  sources: true,
}).extend({ relation: Dossier.shape.relation.optional() });

export type Dossier = z.infer<typeof Dossier>;

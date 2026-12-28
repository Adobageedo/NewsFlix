import { z } from "zod";
const text = z.union([z.string(), z.number()]).transform(String);
const count = z.coerce.number().int().nonnegative();
const listOf = <SCHEMA extends z.ZodTypeAny>(schema: SCHEMA) =>
  z.preprocess((value) => {
    if (value == null) return [];
    if (Array.isArray(value)) return value;
    return [value];
  }, z.array(schema));
const voter = z.object({ acteurRef: z.string(), mandatRef: z.string() });
const nominalVotes = z.object({ votant: listOf(voter) });
const rawGroup = z.object({
  organeRef: z.string(),
  nombreMembresGroupe: count,
  vote: z.object({
    decompteVoix: z.object({
      pour: count.default(0),
      contre: count.default(0),
      abstention: count.default(0),
      nonVotant: count.default(0),
    }),
    decompteNominatif: z
      .object({
        pours: nominalVotes.optional(),
        contres: nominalVotes.optional(),
        abstentions: nominalVotes.optional(),
        nonVotants: nominalVotes.optional(),
      })
      .default({}),
  }),
});
export const RawScrutinSchema = z
  .object({
    uid: z.string(),
    numero: text,
    legislature: count,
    dateScrutin: z.string(),
    titre: z.string(),
    objet: z.object({ referenceLegislative: z.string().optional() }).optional(),
    syntheseVote: z.object({
      decompte: z.object({ pour: count, contre: count, abstention: count }),
    }),
    ventilationVotes: z
      .object({
        organe: z.object({ groupes: z.object({ groupe: listOf(rawGroup) }) }),
      })
      .optional(),
  })
  .passthrough();
const uid = z.union([
  z.string(),
  z.object({ "#text": z.string() }).transform((value) => value["#text"]),
]);
const mandate = z.object({
  uid: z.string(),
  legislature: count.default(0),
  dateDebut: z.string(),
  dateFin: z.string().nullable().default(null),
  organes: z.object({ organeRef: listOf(z.string()) }).optional(),
});
export const RawActorSchema = z
  .object({
    uid,
    etatCivil: z.object({
      ident: z.object({ prenom: z.string(), nom: z.string() }),
    }),
    mandats: z.object({ mandat: listOf(mandate) }).optional(),
  })
  .passthrough();
export const OfficialRecordSchema = z
  .object({
    uid: z.union([z.string(), z.object({ "#text": z.string() })]),
    etatCivil: z.unknown().optional(),
  })
  .passthrough();
const atomText = z.union([
  text,
  z.object({ "#text": text }).transform((value) => value["#text"]),
]);
const feedLink = z.union([
  z.string(),
  listOf(z.object({ "@_href": z.string(), "@_rel": z.string().optional() })),
]);
const feedItem = z.object({
  link: feedLink,
  title: atomText,
  description: atomText.optional(),
  summary: atomText.optional(),
  pubDate: text.optional(),
  updated: text.optional(),
  "dc:creator": text.optional(),
  author: z.object({ name: text }).optional(),
});
export const FeedSchema = z.object({
  rss: z.object({ channel: z.object({ item: listOf(feedItem) }) }).optional(),
  feed: z.object({ entry: listOf(feedItem) }).optional(),
});
export const ArchiveEnvelopeSchema = z
  .object({
    scrutin: z.unknown().optional(),
    scrutins: z.object({ scrutin: z.unknown() }).optional(),
    acteur: z.unknown().optional(),
    organe: z.unknown().optional(),
    document: z.unknown().optional(),
  })
  .passthrough();

import { z } from "zod";
const text = z.union([z.string(), z.number()]).transform(String);
const count = z
  .union([z.number(), z.string().regex(/^[0-9]+$/)])
  .pipe(z.coerce.number().int().nonnegative());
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
    decompteVoix: z.union([
      z.object({
        pour: count,
        contre: count,
        abstention: count,
        nonVotant: count,
      }),
      z
        .object({
          pour: count,
          contre: count,
          abstentions: count,
          nonVotants: count,
        })
        .transform(({ pour, contre, abstentions, nonVotants }) => ({
          pour,
          contre,
          abstention: abstentions,
          nonVotant: nonVotants,
        })),
    ]),
    decompteNominatif: z
      .object({
        pours: nominalVotes.nullish(),
        contres: nominalVotes.nullish(),
        abstentions: nominalVotes.nullish(),
        nonVotants: nominalVotes.nullish(),
      })
      .nullish()
      .transform((value) => value ?? {}),
  }),
});
const rectifiedVoters = listOf(
  z.object({ votant: listOf(z.object({ acteurRef: z.string() })) }).nullable(),
).transform((entries) => entries.flatMap((entry) => entry?.votant ?? []));
export const RawScrutinSchema = z
  .object({
    uid: z.string(),
    numero: text,
    legislature: count,
    dateScrutin: z.string().date(),
    titre: z.string(),
    objet: z
      .object({
        referenceLegislative: z.string().nullish(),
        dossierLegislatif: z.object({ dossierRef: z.string() }).nullish(),
      })
      .nullish(),
    miseAuPoint: z
      .object({
        pours: rectifiedVoters,
        contres: rectifiedVoters,
        abstentions: rectifiedVoters,
        nonVotants: rectifiedVoters,
        nonVotantsVolontaires: rectifiedVoters,
      })
      .nullish(),
    syntheseVote: z.object({
      decompte: z.union([
        z.object({ pour: count, contre: count, abstention: count }),
        z
          .object({ pour: count, contre: count, abstentions: count })
          .transform(({ pour, contre, abstentions }) => ({
            pour,
            contre,
            abstention: abstentions,
          })),
      ]),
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
  legislature: count.nullish().transform((value) => value ?? 0),
  dateDebut: z.string().date(),
  dateFin: z.string().date().nullable().default(null),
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

import { z } from "zod";

const officialHosts = new Set([
  "data.assemblee-nationale.fr",
  "www.assemblee-nationale.fr",
  "data.senat.fr",
  "www.senat.fr",
  "www.legifrance.gouv.fr",
]);
export const officialSourceSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    url: z
      .string()
      .url()
      .max(2000)
      .refine((value) => {
        const url = new URL(value);
        return (
          url.protocol === "https:" &&
          officialHosts.has(url.hostname) &&
          !url.port &&
          !url.username &&
          !url.password &&
          !url.hash
        );
      }, "Une URL HTTPS officielle sans identifiants est requise."),
    format: z.enum(["scrutins", "official_json", "official_archive"]),
    legislature: z.number().int().positive(),
    intervalSeconds: z.number().int().min(900).max(604800).default(900),
  })
  .strict();
export const officialManifestSchema = z
  .object({
    sources: z.array(officialSourceSchema).min(1).max(20),
  })
  .strict()
  .superRefine(({ sources }, context) => {
    if (new Set(sources.map((source) => source.url)).size !== sources.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "URL de source dupliquée.",
      });
  });
export type OfficialSource = z.infer<typeof officialSourceSchema>;

// Candidate endpoints are checked before any remote configuration is changed.
export const defaultOfficialManifest = officialManifestSchema.parse({
  sources: [
    {
      name: "Assemblée nationale : scrutins, XVIIe législature",
      url: "https://data.assemblee-nationale.fr/static/openData/repository/17/loi/scrutins/Scrutins.json.zip",
      format: "scrutins",
      legislature: 17,
      intervalSeconds: 900,
    },
    {
      name: "Assemblée nationale : élus et organes actifs, XVIIe législature",
      url: "https://data.assemblee-nationale.fr/static/openData/repository/17/amo/deputes_actifs_mandats_actifs_organes_divises/AMO10_deputes_actifs_mandats_actifs_organes_divises.json.zip",
      format: "official_json",
      legislature: 17,
      intervalSeconds: 86400,
    },
  ],
});

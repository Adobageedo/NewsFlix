import { expect, it, vi } from "vitest";
import { strToU8, zipSync } from "fflate";
import { checkOfficialSources } from "../scripts/sources/check";
import { auditOfficialArchive } from "../supabase/functions/_shared/collectors/audit";
import { officialSourceSchema } from "../supabase/functions/_shared/collectors/sources";
import { parseOfficialArchive } from "../supabase/functions/_shared/collectors/archives";

const source = officialSourceSchema.parse({
  name: "Synthetic scrutiny archive",
  url: "https://data.assemblee-nationale.fr/synthetic.zip",
  format: "scrutins",
  legislature: 17,
});
const scrutin = {
  uid: "VTANTEST",
  numero: "1",
  legislature: "17",
  dateScrutin: "2025-01-01",
  titre: "Vote synthétique",
  syntheseVote: { decompte: { pour: 2, contre: 1, abstention: 0 } },
};
it("validates every page, not just the first file, before enabling a source", async () => {
  const files = Object.fromEntries(
    Array.from({ length: 20 }, (_, index) => [
      `${index}.json`,
      strToU8(JSON.stringify({ scrutin })),
    ]),
  );
  const bytes = zipSync({
    ...files,
    "z.json": strToU8(
      JSON.stringify({ scrutin: { ...scrutin, legislature: 16 } }),
    ),
  });
  await expect(auditOfficialArchive({ bytes, source })).rejects.toThrow(
    "wrong_legislature",
  );
});
it("checks all sources but rejects the overall check when any source fails", async () => {
  const download = vi.fn(async () =>
    zipSync({ "broken.json": strToU8("broken") }),
  );
  await expect(
    checkOfficialSources({
      sources: [
        source,
        { ...source, url: "https://data.assemblee-nationale.fr/other.zip" },
      ],
      download,
      report: () => {},
    }),
  ).rejects.toThrow();
  expect(download).toHaveBeenCalledTimes(2);
});
it("keeps uninterpreted XML archives distinct from parsed parliamentary records", async () => {
  const bytes = zipSync({
    "session.xml": strToU8("<session>Source synthétique</session>"),
  });
  const result = await auditOfficialArchive({
    bytes,
    source: { ...source, format: "official_archive" },
  });
  expect(result.mode).toBe("archive_only");
  expect(result.counts).toEqual({
    scrutin: 0,
    inconsistentScrutin: 0,
    actor: 0,
    group: 0,
    organ: 0,
  });
  expect(result.hash).toMatch(/^[a-f0-9]{64}$/);
});

it("keeps explicitly dated historical groups in an actor archive", async () => {
  const files = {
    "deport/DPTRTEST.json": strToU8('{"deport":{"nonInterprete":true}}'),
    "pays/GOPTEST.json": strToU8('{"pays":{"nonInterprete":true}}'),
    "organe/PO16.json": strToU8(
      JSON.stringify({
        organe: {
          uid: "PO16",
          codeType: "GP",
          libelle: "Groupe synthétique historique",
          legislature: "16",
          viMoDe: { dateDebut: "2022-06-22", dateFin: "2024-06-09" },
        },
      }),
    ),
    "acteur/PA.json": strToU8(
      JSON.stringify({
        acteur: {
          uid: "PATEST",
          etatCivil: { ident: { prenom: "Personne", nom: "Synthétique" } },
          mandats: {
            mandat: {
              uid: "PMTEST",
              legislature: "16",
              dateDebut: "2022-06-22",
              dateFin: "2024-06-09",
              organes: { organeRef: "PO16" },
            },
          },
        },
      }),
    ),
  };
  const bytes = zipSync(files);
  const result = await auditOfficialArchive({
    bytes,
    source: { ...source, format: "official_json" },
  });
  expect(result.counts).toEqual({
    scrutin: 0,
    inconsistentScrutin: 0,
    actor: 1,
    group: 1,
    organ: 0,
  });
  expect(result.unparsedFiles).toBe(2);
  expect(parseOfficialArchive(bytes)).toHaveLength(2);
  await expect(
    auditOfficialArchive({
      bytes: zipSync({ ...files, "unknown.json": strToU8('{"unknown":true}') }),
      source: { ...source, format: "official_json" },
    }),
  ).rejects.toThrow("uid");
});

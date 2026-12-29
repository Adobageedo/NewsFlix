import { expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { readOfficialArchivePage } from "../supabase/functions/_shared/collectors/archivePage";

it("does not parse an invalid record outside the current bounded page", () => {
  const files = Object.fromEntries(
    Array.from({ length: 100 }, (_, index) => [
      `${String(index + 1).padStart(3, "0")}.json`,
      strToU8(JSON.stringify({ scrutin: { uid: String(index) } })),
    ]),
  );
  const bytes = zipSync({ ...files, "000.json": strToU8("invalid JSON") });
  const first = readOfficialArchivePage({
    bytes,
    format: "scrutins",
    cursor: { file: 0, record: 0 },
  });
  expect(first.records).toHaveLength(100);
  expect(first.next).toEqual({ file: 100, record: 0 });
  if (!first.next) throw Error("Missing continuation");
  expect(() =>
    readOfficialArchivePage({
      bytes,
      format: "scrutins",
      cursor: first.next ?? { file: 0, record: 0 },
    }),
  ).toThrow();
});

it("resumes inside a combined JSON file and imports organ records before actors", () => {
  const values = Array.from({ length: 125 }, (_, index) => ({
    uid: `PA${index}`,
  }));
  const bytes = zipSync({
    "json/acteur/PA.json": strToU8(JSON.stringify({ acteur: values })),
    "json/organe/PO.json": strToU8(
      JSON.stringify({ organe: { uid: "PO", codeType: "GP" } }),
    ),
  });
  const first = readOfficialArchivePage({
    bytes,
    format: "official_json",
    cursor: { file: 0, record: 0 },
  });
  expect(first.records).toEqual([{ uid: "PO", codeType: "GP" }]);
  expect(first.next).toEqual({ file: 1, record: 0 });
  const second = readOfficialArchivePage({
    bytes,
    format: "official_json",
    cursor: { file: 1, record: 0 },
  });
  expect(second.records).toEqual(values.slice(0, 100));
  expect(second.next).toEqual({ file: 1, record: 100 });
  const third = readOfficialArchivePage({
    bytes,
    format: "official_json",
    cursor: { file: 1, record: 100 },
  });
  expect(third.records).toEqual(values.slice(100));
  expect(third.next).toBeNull();
});

it("keeps only political groups among scanned organs", () => {
  const files = Object.fromEntries(
    Array.from({ length: 150 }, (_, index) => [
      `json/organe/PO${index}.json`,
      strToU8(
        JSON.stringify({
          organe: { uid: `PO${index}`, codeType: index === 3 ? "GP" : "ORG" },
        }),
      ),
    ]),
  );
  const page = readOfficialArchivePage({
    bytes: zipSync({
      ...files,
      "json/acteur/PA1.json": strToU8(
        JSON.stringify({ acteur: { uid: "PA1" } }),
      ),
    }),
    format: "official_json",
    cursor: { file: 0, record: 0 },
    onlyPoliticalGroups: true,
  });
  expect(page.records).toEqual([{ uid: "PO3", codeType: "GP" }]);
  expect(page.next).toEqual({ file: 150, record: 0 });
});

it("rejects overlarge declared ZIP entries without expanding them", () => {
  const bytes = zipSync({ "test.json": strToU8("{}") }, { level: 0 });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 0; offset < bytes.length - 28; offset++) {
    if (view.getUint32(offset, true) === 0x02014b50) {
      view.setUint32(offset + 24, 4_000_001, true);
      break;
    }
  }
  expect(() =>
    readOfficialArchivePage({
      bytes,
      format: "scrutins",
      cursor: { file: 0, record: 0 },
    }),
  ).toThrow("archive_entry_too_large");
});

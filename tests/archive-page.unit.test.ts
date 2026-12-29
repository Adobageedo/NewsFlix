import { expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { readOfficialArchivePage } from "../supabase/functions/_shared/collectors/archivePage";

it("does not parse an invalid record outside the current bounded page", () => {
  const files = Object.fromEntries(
    Array.from({ length: 20 }, (_, index) => [
      `${String(index + 1).padStart(2, "0")}.json`,
      strToU8(JSON.stringify({ scrutin: { uid: String(index) } })),
    ]),
  );
  const bytes = zipSync({ ...files, "00.json": strToU8("invalid JSON") });
  const first = readOfficialArchivePage({
    bytes,
    format: "scrutins",
    cursor: { file: 0, record: 0 },
  });
  expect(first.records).toHaveLength(20);
  expect(first.next).toEqual({ file: 20, record: 0 });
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
  const values = Array.from({ length: 25 }, (_, index) => ({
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
  expect(first.records[0]).toEqual({ uid: "PO", codeType: "GP" });
  expect(first.next).toEqual({ file: 1, record: 19 });
  const second = readOfficialArchivePage({
    bytes,
    format: "official_json",
    cursor: { file: 1, record: 19 },
  });
  expect(second.records).toEqual(values.slice(19));
  expect(second.next).toBeNull();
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

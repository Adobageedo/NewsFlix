import { it, expect } from "vitest";
import { parseManualDocument } from "../supabase/functions/worker/jobs/manual";
const encode = (value: string) => new TextEncoder().encode(value);
it("extracts supplied text without inventing article authors or parliamentary attribution", () => {
  expect(
    parseManualDocument({
      format: "text",
      bytes: encode("Une intervention documentée."),
    }),
  ).toBe("Une intervention documentée.");
  expect(
    parseManualDocument({
      format: "json",
      bytes: encode(
        '{"content":"Un amendement documenté.","author":"untrusted"}',
      ),
    }),
  ).toBe("Un amendement documenté.");
  expect(
    parseManualDocument({
      format: "xml",
      bytes: encode(
        "<document><content>Un texte documenté.</content></document>",
      ),
    }),
  ).toBe("Un texte documenté.");
});
it("holds ambiguous JSON/XML structures instead of flattening them into invented prose", () => {
  expect(() =>
    parseManualDocument({
      format: "json",
      bytes: encode('{"unexpected":"not a document"}'),
    }),
  ).toThrow();
  expect(() =>
    parseManualDocument({
      format: "xml",
      bytes: encode("<unknown>not a document</unknown>"),
    }),
  ).toThrow();
  expect(() =>
    parseManualDocument({ format: "zip", bytes: new Uint8Array() }),
  ).toThrow("official_import_kind");
});

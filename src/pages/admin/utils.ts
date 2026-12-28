import type { ImportRecord } from "../../../supabase/functions/admin/types";
/** The supported format indicated by a filename extension, or null. */
export function getFileFormat(filename: string): ImportRecord["format"] | null {
  const extension = filename.toLowerCase().split(".").at(-1);
  switch (extension) {
    case "json":
      return "json";
    case "xml":
      return "xml";
    case "txt":
      return "text";
    case "zip":
      return "zip";
    default:
      return null;
  }
}
/** Metadata for the uploaded official source, without trusting form field types. */
export function getUploadMetadata({
  form,
  file,
}: {
  form: FormData;
  file: File;
}) {
  const author = form.get("author");
  const refs = form.get("measureRefs");
  return {
    action: "create",
    filename: file.name,
    kind: form.get("kind"),
    format: getFileFormat(file.name),
    size: file.size,
    sourceUrl: form.get("sourceUrl"),
    author: typeof author === "string" && author.trim() ? author.trim() : null,
    measureRefs:
      typeof refs === "string" ? refs.split(/[\s,]+/).filter(Boolean) : [],
  };
}

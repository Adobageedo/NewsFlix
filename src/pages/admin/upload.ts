import type { BrowserBackend } from "../../lib/backend";
import type {
  AdminRequest,
  AdminResponse,
} from "../../../supabase/functions/admin/types";
import { requestAdmin } from "./api";
/** Stores a file using its scoped upload token, then atomically queues its import. */
export async function uploadImport({
  backend,
  accessToken,
  request,
  file,
}: {
  backend: BrowserBackend;
  accessToken: string;
  request: Extract<AdminRequest, { action: "create" }>;
  file: File;
}): Promise<AdminResponse> {
  const created = await requestAdmin({ backend, accessToken, request });
  if (created.kind !== "created") return created;
  const { upload } = created;
  const { error } = await backend.client.storage
    .from("prisme-imports")
    .uploadToSignedUrl(upload.path, upload.token, file, {
      contentType: file.type || "application/octet-stream",
    });
  if (error)
    return {
      kind: "error",
      code: "upload_failed",
      message: "Le fichier n’a pas pu être déposé. Aucun import n’a été lancé.",
    };
  return requestAdmin({
    backend,
    accessToken,
    request: { action: "queue", importId: created.import.id },
  });
}

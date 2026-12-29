import type { AdminRequest, AdminResponse, AdminServices } from "./types.ts";
import { isSupportedImport } from "./utils.ts";

/** The administrative operation's public response with no database or authentication details. */
export async function performAdminAction({
  request,
  userId,
  importId,
  services,
}: {
  request: AdminRequest;
  userId: string;
  importId: string;
  services: AdminServices;
}): Promise<AdminResponse> {
  switch (request.action) {
    case "fetch_sources": {
      if (!request.assembly && !request.press)
        return {
          kind: "error",
          code: "empty_selection",
          message:
            "Sélectionnez les données de l’Assemblée ou les articles de journaux.",
        };
      return {
        kind: "fetch_requested",
        result: await services.fetchSources({
          userId,
          assembly: request.assembly,
          press: request.press,
        }),
      };
    }
    case "generate_today":
      return {
        kind: "generation_requested",
        result: await services.generateToday(userId),
      };
    case "overview":
      return { kind: "overview", overview: await services.getOverview(userId) };
    case "create": {
      if (!isSupportedImport(request)) {
        return {
          kind: "error",
          code: "unsupported_import",
          message:
            "Vérifiez l’extension du fichier et les références législatives.",
        };
      }
      const record = await services.createImport({ userId, importId, request });
      const upload = await services.signUpload(record.path);
      return { kind: "created", import: record, upload };
    }
    case "queue": {
      const isQueued = await services.queueImport({
        userId,
        importId: request.importId,
      });
      if (!isQueued)
        return {
          kind: "error",
          code: "import_conflict",
          message:
            "Le fichier est absent ou cet import ne peut plus être mis en file.",
        };
      return { kind: "queued", importId: request.importId };
    }
    case "retry": {
      const isRetried = await services.retryImport({
        userId,
        importId: request.importId,
      });
      if (!isRetried)
        return {
          kind: "error",
          code: "import_conflict",
          message: "Cet import ne peut pas être relancé dans son état actuel.",
        };
      return { kind: "retried", importId: request.importId };
    }
  }
}

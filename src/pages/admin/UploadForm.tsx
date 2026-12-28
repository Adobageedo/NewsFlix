import { useState } from "react";
import type { BrowserBackend } from "../../lib/backend";
import { createImportRequestSchema } from "../../../supabase/functions/admin/schemas";
import { Button } from "../../components/ui/Button";
import { Notice } from "../../components/ui/Notice";
import { importKinds } from "./constants";
import { getUploadMetadata } from "./utils";
import { uploadImport } from "./upload";
type UploadState =
  | { status: "idle" }
  | { status: "uploading" }
  | { status: "queued" }
  | { status: "error"; message: string };
/** A private official-source upload that queues processing without bypassing publication gates. */
export function UploadForm({
  backend,
  accessToken,
  onQueued,
}: {
  backend: BrowserBackend;
  accessToken: string;
  onQueued: () => void;
}) {
  const [state, setState] = useState<UploadState>({ status: "idle" });
  return (
    <section className="admin-panel">
      <h2>Ajouter une source officielle</h2>
      <p>
        JSON, XML ou TXT jusqu’à 4 Mo, archives ZIP jusqu’à 20 Mo. Pour un PDF,
        fournissez un export texte vérifiable. Le fichier sera traité en
        arrière-plan.
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const file = data.get("file");
          if (!(file instanceof File) || !file.size) {
            setState({
              status: "error",
              message: "Sélectionnez un fichier non vide.",
            });
            return;
          }
          const parsed = createImportRequestSchema.safeParse(
            getUploadMetadata({ form: data, file }),
          );
          if (!parsed.success) {
            setState({
              status: "error",
              message: parsed.error.issues
                .map((issue) => issue.message)
                .join(" "),
            });
            return;
          }
          setState({ status: "uploading" });
          const result = await uploadImport({
            backend,
            accessToken,
            request: parsed.data,
            file,
          }).catch(
            () =>
              ({
                kind: "error",
                message: "Le dépôt a été interrompu. Réessayez.",
              }) as const,
          );
          if (result.kind === "error") {
            setState({ status: "error", message: result.message });
            return;
          }
          if (result.kind !== "queued") {
            setState({
              status: "error",
              message: "Le dépôt n’a pas été confirmé par le serveur.",
            });
            return;
          }
          setState({ status: "queued" });
          form.reset();
          onQueued();
        }}
      >
        <UploadFields />
        <Button
          variant="solid"
          type="submit"
          disabled={state.status === "uploading"}
        >
          {state.status === "uploading"
            ? "Dépôt en cours…"
            : "Déposer et lancer l’import"}
        </Button>
      </form>
      {state.status === "queued" && (
        <Notice variant="success">
          Fichier déposé, import en file. La publication dépend des contrôles et
          des autres sources disponibles.
        </Notice>
      )}
      {state.status === "error" && (
        <Notice variant="error">{state.message}</Notice>
      )}
    </section>
  );
}

function UploadFields() {
  return (
    <>
      <label>
        Type de document
        <select name="kind" defaultValue="debate">
          {Object.entries(importKinds).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Fichier
        <input name="file" type="file" accept=".json,.xml,.txt,.zip" required />
      </label>
      <label>
        URL de la source officielle
        <input
          name="sourceUrl"
          type="url"
          placeholder="https://www.assemblee-nationale.fr/…"
          required
        />
      </label>
      <label>
        Auteur ou intervenant, si établi par la source
        <input name="author" maxLength={200} autoComplete="off" />
      </label>
      <label>
        Références législatives exactes
        <input
          name="measureRefs"
          placeholder="Identifiants du texte, de l’article ou de l’amendement"
          aria-describedby="measure-help"
        />
      </label>
      <p id="measure-help" className="muted">
        Séparez les identifiants par des virgules. Les références sont
        obligatoires pour les débats, amendements et textes. Les archives de
        scrutins et d’élus utilisent leurs identifiants officiels.
      </p>
    </>
  );
}

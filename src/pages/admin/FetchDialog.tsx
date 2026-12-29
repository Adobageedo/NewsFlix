import { useState, type RefObject } from "react";
import type { AdminOverview } from "../../../supabase/functions/admin/types";
import { Button } from "../../components/ui/Button";
import { Notice } from "../../components/ui/Notice";
import { FetchChoices, type FetchSelection } from "./FetchChoices";
const all = { assembly: true, press: true };
/** The two source families selected for a manual collection request. */
export function FetchDialog({
  dialogRef,
  inventory,
  busy,
  error,
  onFetch,
}: {
  dialogRef: RefObject<HTMLDialogElement>;
  inventory: NonNullable<AdminOverview["inventory"]>;
  busy: boolean;
  error: string | null;
  onFetch: (selection: FetchSelection) => Promise<void>;
}) {
  const [selection, setSelection] = useState<FetchSelection>(all);
  const count =
    (selection.assembly ? inventory.assemblySources : 0) +
    (selection.press ? inventory.pressSources : 0);
  return (
    <dialog
      ref={dialogRef}
      className="admin-panel admin-dialog"
      aria-labelledby="fetch-dialog-title"
      onClose={() => setSelection(all)}
    >
      <h2 id="fetch-dialog-title">Forcer une actualisation</h2>
      <p>
        Vérifier maintenant les sources activées, sans attendre la prochaine
        collecte planifiée.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void onFetch(selection);
        }}
      >
        <FetchChoices
          selection={selection}
          onChange={setSelection}
          inventory={inventory}
          busy={busy}
        />
        {!count && (
          <Notice variant="error">
            Aucune source active dans cette sélection. Configurer les flux
            souhaités avant de lancer une collecte.
          </Notice>
        )}
        {error && <Notice variant="error">{error}</Notice>}
        <div className="admin-actions">
          <Button type="submit" variant="solid" disabled={busy || count === 0}>
            {busy ? "Mise en file…" : "Lancer le fetch"}
          </Button>
          <Button onClick={() => dialogRef.current?.close()}>Annuler</Button>
        </div>
      </form>
    </dialog>
  );
}

import { FormattedNumber } from "react-intl";
import type {
  AdminOverview,
  AdminRequest,
} from "../../../supabase/functions/admin/types";
export type FetchSelection = Pick<
  Extract<AdminRequest, { action: "fetch_sources" }>,
  "assembly" | "press"
>;

/** All configured Assembly sources and newspaper feeds selectable for a manual refresh. */
export function FetchChoices({
  selection,
  onChange,
  inventory,
  busy,
}: {
  selection: FetchSelection;
  onChange: (value: FetchSelection) => void;
  inventory: NonNullable<AdminOverview["inventory"]>;
  busy: boolean;
}) {
  return (
    <fieldset disabled={busy} className="admin-choices">
      <legend>Sources à récupérer</legend>
      <label>
        <input
          type="checkbox"
          checked={selection.assembly && selection.press}
          onChange={(event) =>
            onChange({
              assembly: event.currentTarget.checked,
              press: event.currentTarget.checked,
            })
          }
        />
        Tout sélectionner
      </label>
      <label>
        <input
          type="checkbox"
          checked={selection.assembly}
          onChange={(event) =>
            onChange({ ...selection, assembly: event.currentTarget.checked })
          }
        />
        Toutes les données de l’Assemblée nationale
      </label>
      <p>
        <FormattedNumber value={inventory.assemblySources} /> sources
        officielles actives : scrutins, élus et autres archives configurées.
      </p>
      <label>
        <input
          type="checkbox"
          checked={selection.press}
          onChange={(event) =>
            onChange({ ...selection, press: event.currentTarget.checked })
          }
        />
        Tous les articles des journaux configurés
      </label>
      <p>
        <FormattedNumber value={inventory.pressSources} /> flux de presse
        actifs. Les flux RSS fournissent les extraits autorisés par les
        éditeurs.
      </p>
    </fieldset>
  );
}

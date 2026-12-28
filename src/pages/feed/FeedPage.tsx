import type { SupabaseClient } from "@supabase/supabase-js";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { PublishedDossier, ReferenceDossier } from "./DossierCard";
import { useFeed } from "./useFeed";
import { references } from "./reference";
function ConnectedFeed({ client }: { client: SupabaseClient }) {
  const { state, load } = useFeed(client);
  return (
    <>
      {state.items.map((dossier) => (
        <PublishedDossier key={dossier.id} dossier={dossier} />
      ))}
      {state.status === "loading" && (
        <p role="status">Chargement des dossiers…</p>
      )}
      {state.status === "error" && (
        <Notice variant="error">
          Le service est indisponible. Vos dossiers déjà chargés restent
          visibles.{" "}
          <Button onClick={() => void load(state.cursor)}>Réessayer</Button>
        </Notice>
      )}
      {state.status === "ready" && !state.items.length && (
        <p>
          Aucun dossier publié pour le moment. Les sujets incomplets restent en
          préparation.
        </p>
      )}
      {state.status === "ready" && state.hasMore && (
        <Button onClick={() => void load(state.cursor)}>
          Charger les dossiers suivants ↓
        </Button>
      )}
    </>
  );
}
/** The continuous public feed, with explicit configuration and reference states. */
export function FeedPage({
  client,
  isReferenceMode,
}: {
  client: SupabaseClient | null;
  isReferenceMode: boolean;
}) {
  return (
    <main id="feed">
      <div className="hero">
        <div className="eyebrow">
          <span>LE FIL DES QUESTIONS PUBLIQUES</span>
          <span>POLITIQUE · SOCIÉTÉ</span>
        </div>
        <h1>
          Voir les faits.
          <br />
          <em>Comprendre les choix.</em>
        </h1>
        <p>
          L’actualité, les regards des médias et les votes des élus.
          <br />
          Des sources pour vous faire votre propre idée.
        </p>
      </div>
      {isReferenceMode && (
        <Notice>
          Mode référence historique : données de test fournies, non vérifiées et
          non publiées comme actualité.
        </Notice>
      )}
      <div className="feed-label">
        <h2>À comprendre</h2>
        <span>Des dossiers qui prennent le temps d’expliquer ↓</span>
      </div>
      {isReferenceMode &&
        references.map((dossier) => (
          <ReferenceDossier key={dossier.id} dossier={dossier} />
        ))}
      {!isReferenceMode && client && <ConnectedFeed client={client} />}{" "}
      {!isReferenceMode && !client && (
        <Notice>
          Le fil n’est pas encore connecté. Configurez l’URL Supabase et la clé
          publique pour consulter les dossiers publiés.
        </Notice>
      )}
      <section id="about" className="about">
        <span className="eyebrow">NOTRE DÉMARCHE</span>
        <h2>Des angles, pas des étiquettes.</h2>
        <p>
          Prisme relie une question concrète à ses sources et aux décisions
          parlementaires. Un vote ne révèle pas, à lui seul, les motivations
          d’un élu. Une analyse n’est pas un fait, et un groupe n’est pas
          toujours unanime.
        </p>
        <p>
          Les contrôles automatiques réduisent les erreurs détectables ; ils ne
          constituent pas une garantie absolue de vérité. Les sources corrigées
          peuvent entraîner le retrait d’un dossier.
        </p>
      </section>
    </main>
  );
}

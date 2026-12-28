import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { BrowserBackend } from "../../lib/backend";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { LoginForm } from "./LoginForm";
import { AdminWorkspace } from "./AdminWorkspace";
type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; session: Session }
  | { status: "error" };
function AdminSession({ backend }: { backend: BrowserBackend }) {
  const [auth, setAuth] = useState<AuthState>({ status: "loading" });
  useEffect(() => {
    let isMounted = true;
    const { data } = backend.client.auth.onAuthStateChange(
      (_event, session) => {
        if (!isMounted) return;
        setAuth(
          session ? { status: "signedIn", session } : { status: "signedOut" },
        );
      },
    );
    void backend.client.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setAuth({ status: "error" });
          return;
        }
        const { session } = data;
        setAuth(
          session ? { status: "signedIn", session } : { status: "signedOut" },
        );
      })
      .catch(() => {
        if (isMounted) setAuth({ status: "error" });
      });
    return () => {
      isMounted = false;
      data.subscription.unsubscribe();
    };
  }, [backend]);
  if (auth.status === "loading")
    return <p role="status">Vérification de la session…</p>;
  if (auth.status === "error")
    return (
      <Notice variant="error">
        Impossible de vérifier la session. Rechargez la page pour réessayer.
      </Notice>
    );
  if (auth.status === "signedOut") return <LoginForm backend={backend} />;
  return (
    <>
      <div className="admin-actions">
        <span>{auth.session.user.email}</span>
        <Button onClick={() => void backend.client.auth.signOut()}>
          Se déconnecter
        </Button>
      </div>
      <AdminWorkspace
        backend={backend}
        accessToken={auth.session.access_token}
      />
    </>
  );
}
/** An administration route with explicit configuration, authentication and authorization states. */
export function AdminPage({ backend }: { backend: BrowserBackend | null }) {
  return (
    <main id="admin" className="admin-page">
      <div className="hero">
        <span className="eyebrow">ESPACE ADMIN</span>
        <h1>
          Les sources,
          <br />
          <em>au même endroit.</em>
        </h1>
        <p>
          Déposez des débats, amendements, textes et archives officielles.
          Retrouvez ensuite leurs traitements et les motifs de mise en attente.
        </p>
      </div>
      {backend ? (
        <AdminSession backend={backend} />
      ) : (
        <Notice>
          L’espace admin nécessite la connexion Supabase. Configurez l’URL du
          projet et sa clé publique pour activer la connexion sécurisée.
        </Notice>
      )}
    </main>
  );
}

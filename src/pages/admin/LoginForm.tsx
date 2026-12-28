import { useState, type FormEvent } from "react";
import type { BrowserBackend } from "../../lib/backend";
import { Button } from "../../components/ui/Button";
import { Notice } from "../../components/ui/Notice";
type LoginState = { status: "idle" | "sending" | "sent" | "error" };
async function sendLoginLink({
  backend,
  email,
  redirectTo,
}: {
  backend: BrowserBackend;
  email: string;
  redirectTo: string;
}) {
  const { error } = await backend.client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
  });
  return !error;
}
/** A passwordless sign-in limited to existing Supabase accounts. */
export function LoginForm({ backend }: { backend: BrowserBackend }) {
  const [state, setState] = useState<LoginState>({ status: "idle" });
  return (
    <section className="admin-panel">
      <h2>Se connecter</h2>
      <p>Utilisez l’adresse du compte autorisé à administrer Prisme.</p>
      <form
        onSubmit={async (event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const email = new FormData(event.currentTarget).get("email");
          if (typeof email !== "string") return;
          setState({ status: "sending" });
          const hasSent = await sendLoginLink({
            backend,
            email,
            redirectTo: window.location.origin + "/admin",
          }).catch(() => false);
          setState({ status: hasSent ? "sent" : "error" });
        }}
      >
        <label>
          Adresse e-mail
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <Button
          type="submit"
          variant="solid"
          disabled={state.status === "sending"}
        >
          Recevoir un lien de connexion
        </Button>
      </form>
      {state.status === "sent" && (
        <Notice variant="success">
          Si ce compte est autorisé, un lien de connexion vous sera envoyé.
        </Notice>
      )}
      {state.status === "error" && (
        <Notice variant="error">
          Connexion indisponible. Vérifiez la configuration Supabase Auth et
          réessayez.
        </Notice>
      )}
    </section>
  );
}

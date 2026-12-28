import { useState, type FormEvent } from "react";
import type { BrowserBackend } from "../../lib/backend";
import { Button } from "../../components/ui/Button";
import { Notice } from "../../components/ui/Notice";
type LoginState =
  { status: "idle" | "signingIn" } | { status: "error"; message: string };
async function signInWithPassword({
  backend,
  email,
  password,
}: {
  backend: BrowserBackend;
  email: string;
  password: string;
}) {
  const { error } = await backend.client.auth.signInWithPassword({
    email,
    password,
  });
  if (!error) return null;
  if (error.status === 400 || error.status === 401)
    return "Adresse e-mail ou mot de passe incorrect.";
  if (error.status === 429)
    return "Trop de tentatives de connexion. Réessayez dans quelques minutes.";
  return "Le service de connexion est indisponible. Réessayez ultérieurement.";
}
/** An email/password sign-in using an existing Supabase account. */
export function LoginForm({ backend }: { backend: BrowserBackend }) {
  const [state, setState] = useState<LoginState>({ status: "idle" });
  return (
    <section className="admin-panel">
      <h2>Se connecter</h2>
      <p>
        Utilisez l’adresse e-mail et le mot de passe du compte autorisé à
        administrer Prisme.
      </p>
      <form
        onSubmit={async (event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const email = data.get("email");
          const password = data.get("password");
          if (typeof email !== "string" || typeof password !== "string") return;
          setState({ status: "signingIn" });
          const message = await signInWithPassword({
            backend,
            email: email.trim(),
            password,
          }).catch(
            () =>
              "Le service de connexion est indisponible. Réessayez ultérieurement.",
          );
          if (message) {
            setState({ status: "error", message });
            return;
          }
          form.reset();
          setState({ status: "idle" });
        }}
      >
        <label>
          Adresse e-mail
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Mot de passe
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <Button
          type="submit"
          variant="solid"
          disabled={state.status === "signingIn"}
        >
          {state.status === "signingIn" ? "Connexion…" : "Se connecter"}
        </Button>
      </form>
      {state.status === "error" && (
        <Notice variant="error">{state.message}</Notice>
      )}
    </section>
  );
}

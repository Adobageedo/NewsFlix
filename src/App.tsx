import { lazy, Suspense } from "react";
import { IntlProvider } from "react-intl";
import { createBrowserBackend } from "./lib/backend";
import { FeedPage } from "./pages/feed/FeedPage";
const AdminPage = lazy(() =>
  import("./pages/admin/AdminPage").then((module) => ({
    default: module.AdminPage,
  })),
);
const backend = createBrowserBackend({
  url: import.meta.env.VITE_SUPABASE_URL,
  publicKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  adminPath: import.meta.env.PROD ? "/api/admin" : undefined,
});
const isReferenceMode =
  import.meta.env.VITE_REFERENCE_MODE === "true" && !import.meta.env.PROD;
/** The localized public feed and the separately authenticated administration route. */
export default function App() {
  const isAdminRoute = window.location.pathname.replace(/\/$/, "") === "/admin";
  return (
    <IntlProvider locale="fr" defaultLocale="fr" timeZone="Europe/Paris">
      <a className="skip" href={isAdminRoute ? "#admin" : "#feed"}>
        Aller au contenu
      </a>
      <header className="masthead">
        <a href="/" aria-label="Prisme, accueil" className="brand">
          <span aria-hidden="true">◭</span> prisme
          <span className="brand-dot">.</span>
        </a>
        <span className="masthead-note">L’ACTUALITÉ A PLUSIEURS ANGLES</span>
        <a href={isAdminRoute ? "/" : "/#about"} className="about-link">
          {isAdminRoute ? "Retour au fil" : "Notre démarche"} ↗
        </a>
      </header>
      {isAdminRoute ? (
        <Suspense fallback={<p role="status">Chargement de l’espace admin…</p>}>
          <AdminPage backend={backend} />
        </Suspense>
      ) : (
        <FeedPage
          client={backend?.client ?? null}
          isReferenceMode={isReferenceMode}
        />
      )}
      <footer className="site-footer">
        <span className="brand">prisme.</span>
        <a href="/admin">Administration</a>
        <span>Comprendre avant de prendre position.</span>
      </footer>
    </IntlProvider>
  );
}

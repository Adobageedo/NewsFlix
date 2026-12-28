import type { ReactNode } from "react";
/** A status message announced according to its severity. */
export function Notice({
  children,
  variant = "info",
}: {
  children: ReactNode;
  variant?: "info" | "error" | "success";
}) {
  return (
    <aside
      className={`notice notice-${variant}`}
      role={variant === "error" ? "alert" : "status"}
    >
      {children}
    </aside>
  );
}

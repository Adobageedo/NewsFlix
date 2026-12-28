import { useState, type ReactNode } from "react";
/** An accessible disclosure retaining its expanded state for the browser session. */
export function Disclosure({
  disclosureId,
  title,
  children,
}: {
  disclosureId: string;
  title: string;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(
    () => sessionStorage.getItem(disclosureId) === "open",
  );
  return (
    <details
      open={isOpen}
      onToggle={(event) => {
        const { open } = event.currentTarget;
        setIsOpen(open);
        sessionStorage.setItem(disclosureId, open ? "open" : "closed");
      }}
    >
      <summary>
        {title}
        <span aria-hidden="true">↗</span>
      </summary>
      <div className="disclosed">{children}</div>
    </details>
  );
}

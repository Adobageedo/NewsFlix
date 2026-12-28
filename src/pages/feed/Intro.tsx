import { useEffect, useRef, useState } from "react";
function exceedsLineBudget({
  element,
  text,
}: {
  element: HTMLParagraphElement;
  text: string;
}) {
  const measured = document.createElement("p");
  measured.className = "intro";
  measured.textContent = text;
  const { width, lineHeight } = getComputedStyle(element);
  Object.assign(measured.style, {
    position: "absolute",
    visibility: "hidden",
    width,
  });
  element.after(measured);
  const isTooLong = measured.scrollHeight > parseFloat(lineHeight) * 5 + 1;
  measured.remove();
  return isTooLong;
}
/** A measured mobile introduction retaining its full text in the dossier disclosure. */
export function Intro({ text }: { text: string }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [isTooLong, setIsTooLong] = useState(false);
  useEffect(() => {
    const element = paragraph.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setIsTooLong(exceedsLineBudget({ element, text })),
    );
    observer.observe(element);
    setIsTooLong(exceedsLineBudget({ element, text }));
    return () => observer.disconnect();
  }, [text]);
  return (
    <p ref={paragraph} className="intro" data-lines-valid={!isTooLong}>
      {isTooLong
        ? "Les éléments de contexte et les sources sont disponibles dans « Comprendre le sujet »."
        : text}
    </p>
  );
}

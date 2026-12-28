import type { ComponentProps } from "react";
type ButtonProps = Omit<ComponentProps<"button">, "className"> & {
  variant?: "outline" | "solid";
};
/** A button styled with the shared action variants. */
export function Button({
  variant = "outline",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button {...props} type={type} className={`button button-${variant}`} />
  );
}

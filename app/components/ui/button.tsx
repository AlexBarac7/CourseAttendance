import type { ComponentProps } from "react";
import styles from "./ui.module.css";

export function Button({ variant = "primary", ...props }: ComponentProps<"button"> & {
  variant?: "primary" | "secondary";
}) {
  return <button className={variant === "primary" ? styles.primary : styles.secondary} {...props} />;
}

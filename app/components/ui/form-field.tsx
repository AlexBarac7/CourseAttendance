import styles from "./ui.module.css";

export function FormField({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className={styles.field}><label htmlFor={id}>{label}</label>{children}</div>;
}

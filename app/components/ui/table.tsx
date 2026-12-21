import styles from "./ui.module.css";

export function Table({ label, columns, children }: {
  label: string; columns: string[]; children: React.ReactNode;
}) {
  return (
    <table aria-label={label} className={styles.table}>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  );
}

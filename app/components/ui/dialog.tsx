"use client";
import { useRef } from "react";
import { Menu, X } from "lucide-react";
import styles from "./ui.module.css";

export function Dialog({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className={styles.toggle} aria-label={label} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        <Menu />
      </button>
      <dialog
        ref={ref}
        aria-label={label}
        className={styles.drawer}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) ref.current?.close();
        }}
      >
        <button aria-label="Închide" className={styles.dismiss} onClick={() => ref.current?.close()}><X /></button>
        {children}
      </dialog>
    </>
  );
}
